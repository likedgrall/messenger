const enc = new TextEncoder();
const dec = new TextDecoder();
const chatKeys = new Map();

function bytesToBase64(bytes) {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (let index = 0; index < view.length; index += 0x8000) {
    binary += String.fromCharCode(...view.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

function dataUrlToBytes(dataUrl) {
  const separator = dataUrl.indexOf(",");
  if (separator < 0) throw new Error("Invalid file data");
  return base64ToBytes(dataUrl.slice(separator + 1));
}

function bytesToDataUrl(bytes, mimeType) {
  return `data:${mimeType || "application/octet-stream"};base64,${bytesToBase64(bytes)}`;
}

async function importPublicKey(jwk) {
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, []);
}

async function conversationKey(privateKey, peerPublicJwk, conversationId) {
  if (!conversationId) throw new Error("Conversation id is required for chat key");
  const cacheKey = `${conversationId}:${peerPublicJwk.x || ""}:${peerPublicJwk.y || ""}`;
  const cached = chatKeys.get(cacheKey);
  if (cached) return cached;

  const publicKey = await importPublicKey(peerPublicJwk);
  const secret = await crypto.subtle.deriveBits({ name: "ECDH", public: publicKey }, privateKey, 256);
  const material = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: enc.encode("private-messenger-chat-key-v2"),
      info: enc.encode(`conversation:${conversationId}`),
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  chatKeys.set(cacheKey, key);
  return key;
}

async function encryptPayload({ payload, privateKey, peerPublicJwk, conversationId }) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await conversationKey(privateKey, peerPublicJwk, conversationId);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(payload)));
  return {
    alg: "ECDH-P256/HKDF-SHA256/AES-GCM:chat-v2",
    conversation_id: conversationId,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
  };
}

async function decryptPayload({ box, privateKey, peerPublicJwk, options = {} }) {
  const key = await conversationKey(privateKey, peerPublicJwk, box.conversation_id || options.conversationId);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(box.iv) }, key, base64ToBytes(box.ciphertext));
  const value = dec.decode(plain);
  try {
    return JSON.parse(value);
  } catch (_error) {
    return { text: value };
  }
}

async function encryptFileData({ file, privateKey, peerPublicJwk, conversationId, fileId }) {
  const key = await conversationKey(privateKey, peerPublicJwk, conversationId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = enc.encode(`file:${conversationId}:${fileId}`);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    key,
    dataUrlToBytes(file.dataUrl),
  );
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(ciphertext) };
}

async function encryptFileDataBytes({ file, privateKey, peerPublicJwk, conversationId, fileId }) {
  const key = await conversationKey(privateKey, peerPublicJwk, conversationId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = enc.encode(`file:${conversationId}:${fileId}`);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    key,
    dataUrlToBytes(file.dataUrl),
  );
  return { iv: bytesToBase64(iv), ciphertextBytes: new Uint8Array(ciphertext) };
}

async function decryptFileData({ stored, file, privateKey, peerPublicJwk, conversationId }) {
  const key = await conversationKey(privateKey, peerPublicJwk, conversationId);
  const additionalData = enc.encode(`file:${conversationId}:${file.id}`);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(stored.iv), additionalData },
    key,
    base64ToBytes(stored.ciphertext),
  );
  return { mimeType: file.mimeType, bytes: new Uint8Array(plain) };
}

const handlers = {
  encryptPayload,
  decryptPayload,
  encryptFileData,
  encryptFileDataBytes,
  decryptFileData,
};

self.addEventListener("message", async (event) => {
  const { id, type, payload } = event.data || {};
  try {
    const handler = handlers[type];
    if (!handler) throw new Error(`Unknown crypto worker task: ${type}`);
    const result = await handler(payload || {});
    const transfer = [];
    if (result?.ciphertextBytes?.buffer) transfer.push(result.ciphertextBytes.buffer);
    if (result?.bytes?.buffer) transfer.push(result.bytes.buffer);
    self.postMessage({ id, ok: true, result }, transfer);
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      error: error?.message || "Crypto worker failed",
    });
  }
});
