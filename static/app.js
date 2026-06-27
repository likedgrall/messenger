const enc = new TextEncoder();
const dec = new TextDecoder();

const AVATAR_GRADIENTS = [
  ["#0b7a75", "#7bdcb5"],
  ["#2563eb", "#22d3ee"],
  ["#7c3aed", "#f472b6"],
  ["#dc2626", "#fb923c"],
  ["#059669", "#facc15"],
  ["#0f172a", "#64748b"],
  ["#be123c", "#fda4af"],
  ["#6d28d9", "#a7f3d0"],
  ["#111827", "#38bdf8"],
  ["#312e81", "#c084fc"],
  ["#7f1d1d", "#f97316"],
  ["#14532d", "#84cc16"],
  ["#1e293b", "#f8fafc"],
  ["#831843", "#fb7185"],
  ["#164e63", "#67e8f9"],
  ["#422006", "#facc15"],
];

const DEFAULT_PROFILE_VISIBILITY = {
  name: true,
  avatar: true,
  description: true,
  status: true,
};
const DEFAULT_PRIVACY_SETTINGS = {
  profileVisibility: {
    avatar: "everyone",
    description: "everyone",
    birthday: "everyone",
    status: "everyone",
    lastSeen: "everyone",
  },
  activity: {
    hideOnline: false,
  },
  messages: {
    whoCanWrite: "everyone",
    messageRequests: false,
    blockedUsers: [],
    autoDelete: "never",
  },
  media: {
    previewMedia: true,
    noLongFileCache: false,
  },
  sessions: {
    autoLogout: "never",
    requirePasswordOnRestore: false,
    noPersistentSession: false,
  },
  localSecurity: {
    autoLockOnHidden: false,
  },
};

const SESSION_STORAGE_KEY = "privateMessenger.session";
const PASSWORD_STORAGE_KEY = "privateMessenger.password";
const UI_LANGUAGE_STORAGE_KEY = "privateMessenger.uiLanguage";
const CHAT_THEME_STORAGE_KEY = "privateMessenger.chatTheme";
const UI_SCALE_STORAGE_KEY = "privateMessenger.uiScale";
const UI_LANGUAGE_OPTIONS = [
  { value: "ru", label: "Русский" },
  { value: "en", label: "Английский" },
  { value: "be", label: "Белорусский" },
  { value: "zh", label: "Китайский" },
];
const CHAT_THEME_OPTIONS = [
  { value: "violet-pink", label: "Домашний вайб" },
  { value: "blue-cyan", label: "Веселая зима" },
  { value: "green-moss", label: "Животный мир" },
  { value: "blue-violet", label: "Фруктовый пляж" },
  { value: "orange-yellow", label: "Математическое увлечение" },
];
const CHAT_THEME_TRANSITION_MS = 300;
const UI_SCALE_OPTIONS = [
  50, 60, 70, 80, 90, 100, 110, 120,
  130, 140, 150, 160, 170, 180, 190, 200,
];
const UI_SCALE_VISIBLE_MARKS = [
  { scale: 50, position: 0 },
  { scale: 100, position: 50 },
  { scale: 200, position: 100 },
];
const MAX_VOICE_SECONDS = 120;
const VOICE_BUFFER_SIZE = 4096;
const VOICE_WAVEFORM_BARS = 58;
const TYPING_IDLE_MS = 1800;
const TYPING_SEND_INTERVAL_MS = 1200;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const FILE_UPLOAD_CHUNK_BYTES = 1024 * 1024;
const MESSAGE_PAGE_SIZE = 50;
const MESSAGE_REACTIONS = ["❤️", "👍", "👎", "🔥", "😮"];
const NOTIFICATION_SOUND_URL = "/static/sounds/notification.wav";
const CRYPTO_WORKER_URL = "/static/crypto-worker.js";

const state = {
  token: null,
  userId: null,
  username: null,
  publicKey: null,
  privateKey: null,
  profile: null,
  profilePassword: null,
  timer: null,
  socket: null,
  socketFallback: false,
  socketManualClose: false,
  activeChatId: null,
  chats: new Map(),
  chatKeys: new Map(),
  fileData: new Map(),
  messages: [],
  messagePages: new Map(),
  pins: [],
  typingPeers: new Map(),
};

let cryptoWorker = null;
let cryptoWorkerTaskId = 0;
const cryptoWorkerTasks = new Map();
let cryptoWorkerUnavailable = false;
const managedObjectUrls = new Set();

const els = {
  loadingPanel: document.querySelector("#loadingPanel"),
  authPanel: document.querySelector("#authPanel"),
  messengerPanel: document.querySelector("#messengerPanel"),
  registerForm: document.querySelector("#registerForm"),
  loginForm: document.querySelector("#loginForm"),
  authStatus: document.querySelector("#authStatus"),
  chatStatus: document.querySelector("#chatStatus"),
  profileAvatar: document.querySelector("#profileAvatar"),
  profileSidebarStatusDot: document.querySelector("#profileSidebarStatusDot"),
  profileButton: document.querySelector("#profileButton"),
  profileModal: document.querySelector("#profileModal"),
  profileCloseButton: document.querySelector("#profileCloseButton"),
  profileView: document.querySelector("#profileView"),
  profileEditor: document.querySelector("#profileEditor"),
  openProfileEditorButton: document.querySelector("#openProfileEditorButton"),
  backToProfileViewButton: document.querySelector("#backToProfileViewButton"),
  profileModalAvatar: document.querySelector("#profileModalAvatar"),
  profileModalName: document.querySelector("#profileModalName"),
  profileEditorDemoAvatar: document.querySelector("#profileEditorDemoAvatar"),
  profileEditorDemoStatusDot: document.querySelector("#profileEditorDemoStatusDot"),
  profileEditorDemoName: document.querySelector("#profileEditorDemoName"),
  profileEditorDemoUsername: document.querySelector("#profileEditorDemoUsername"),
  profileEditorDemoDescription: document.querySelector("#profileEditorDemoDescription"),
  profileInfoUsername: document.querySelector("#profileInfoUsername"),
  profileBirthdayRow: document.querySelector("#profileBirthdayRow"),
  profileBirthdayText: document.querySelector("#profileBirthdayText"),
  profileDescriptionRow: document.querySelector("#profileDescriptionRow"),
  profilePreviewDescription: document.querySelector("#profilePreviewDescription"),
  profileStatusDot: document.querySelector("#profileStatusDot"),
  profileDisplayNameInput: document.querySelector("#profileDisplayNameInput"),
  profileBirthdayInput: document.querySelector("#profileBirthdayInput"),
  profileDescription: document.querySelector("#profileDescription"),
  profileDescriptionCounter: document.querySelector("#profileDescriptionCounter"),
  profileTabs: document.querySelectorAll(".profileTab"),
  profilePanels: document.querySelectorAll(".profileTabPanel"),
  gradientGrid: document.querySelector("#gradientGrid"),
  avatarColorStart: document.querySelector("#avatarColorStart"),
  avatarColorEnd: document.querySelector("#avatarColorEnd"),
  applyManualGradientButton: document.querySelector("#applyManualGradientButton"),
  avatarFile: document.querySelector("#avatarFile"),
  photoCropper: document.querySelector("#photoCropper"),
  photoCropCanvas: document.querySelector("#photoCropCanvas"),
  avatarZoom: document.querySelector("#avatarZoom"),
  avatarOffsetX: document.querySelector("#avatarOffsetX"),
  avatarOffsetY: document.querySelector("#avatarOffsetY"),
  avatarRotate: document.querySelector("#avatarRotate"),
  applyPhotoCropButton: document.querySelector("#applyPhotoCropButton"),
  removePhotoButton: document.querySelector("#removePhotoButton"),
  presenceChoices: document.querySelectorAll(".presenceChoice"),
  shapeChoices: document.querySelectorAll(".shapeChoice"),
  savePresetButton: document.querySelector("#savePresetButton"),
  profilePresets: document.querySelector("#profilePresets"),
  undoProfileButton: document.querySelector("#undoProfileButton"),
  saveProfileButton: document.querySelector("#saveProfileButton"),
  profileName: document.querySelector("#profileName"),
  profileUsername: document.querySelector("#profileUsername"),
  searchForm: document.querySelector("#searchForm"),
  searchInput: document.querySelector("#searchInput"),
  searchResult: document.querySelector("#searchResult"),
  chatList: document.querySelector("#chatList"),
  chatHeader: document.querySelector("#chatHeader"),
  chatAvatar: document.querySelector("#chatAvatar"),
  chat: document.querySelector(".chat"),
  composerNotice: document.querySelector("#composerNotice"),
  messageForm: document.querySelector("#messageForm"),
  messageText: document.querySelector("#messageText"),
  attachButton: document.querySelector("#attachButton"),
  voiceButton: document.querySelector("#voiceButton"),
  messages: document.querySelector("#messages"),
  messageContextMenu: document.querySelector("#messageContextMenu"),
  settingsButton: document.querySelector("#settingsButton"),
  settingsModal: document.querySelector("#settingsModal"),
  settingsCloseButton: document.querySelector("#settingsCloseButton"),
  settingsProfileButton: document.querySelector("#settingsProfileButton"),
  settingsRows: document.querySelectorAll(".settingsRow"),
  settingsDetail: document.querySelector("#settingsDetail"),
  settingsBackButton: document.querySelector("#settingsBackButton"),
  settingsDetailCloseButton: document.querySelector("#settingsDetailCloseButton"),
  settingsDetailTitle: document.querySelector("#settingsDetailTitle"),
  settingsDetailDescription: document.querySelector("#settingsDetailDescription"),
  settingsDetailBody: document.querySelector("#settingsDetailBody"),
  peerProfileModal: document.querySelector("#peerProfileModal"),
  peerProfileCloseButton: document.querySelector("#peerProfileCloseButton"),
  peerProfileAvatar: document.querySelector("#peerProfileAvatar"),
  peerProfileStatusDot: document.querySelector("#peerProfileStatusDot"),
  peerProfileName: document.querySelector("#peerProfileName"),
  peerProfileUsernameRow: document.querySelector("#peerProfileUsernameRow"),
  peerProfileUsername: document.querySelector("#peerProfileUsername"),
  peerProfileDescriptionRow: document.querySelector("#peerProfileDescriptionRow"),
  peerProfileDescription: document.querySelector("#peerProfileDescription"),
  peerProfileBirthdayRow: document.querySelector("#peerProfileBirthdayRow"),
  peerProfileBirthday: document.querySelector("#peerProfileBirthday"),
  peerProfileStatusRow: document.querySelector("#peerProfileStatusRow"),
  peerProfileStatus: document.querySelector("#peerProfileStatus"),
  peerShared: document.querySelector("#peerShared"),
  peerSharedTabs: document.querySelector("#peerSharedTabs"),
  peerSharedMedia: document.querySelector("#peerSharedMedia"),
  peerSharedFiles: document.querySelector("#peerSharedFiles"),
  peerSharedVoices: document.querySelector("#peerSharedVoices"),
  peerSharedLinks: document.querySelector("#peerSharedLinks"),
  logoutButton: document.querySelector("#logoutButton"),
};

let contextMessage = null;
let contextChat = null;
let editingMessage = null;
let pendingDeleteMessage = null;
let pendingDeleteMessages = [];
let pendingPinMessage = null;
let replyingMessage = null;
let selectionMode = false;
let pendingForwardMessages = [];
const pendingReactionAnimationKeys = new Set();
const selectedMessageIds = new Set();
let lastActiveChatRenderSignature = "";
let pendingActiveChatRender = false;
let typingStopTimer = null;
let lastTypingSentAt = 0;
let isThemeTransitioning = false;
let voiceStream = null;
let voiceStartedAt = 0;
let voiceTimer = null;
let voiceCancelled = false;
let voiceStopping = false;
let voiceAudioContext = null;
let voiceSource = null;
let voiceProcessor = null;
let voiceSilenceGain = null;
let voiceSamples = [];
let voiceSampleRate = 44100;
let voiceWaveformLevels = [];
let searchTimer = null;
let draftFiles = [];
const pendingUploads = new Map();
const mobileLayoutQuery = window.matchMedia("(max-width: 820px)");
let mobileChatOpen = false;
let messageLongPressTimer = null;
let messageLongPressStart = null;
let messageLongPressTriggered = false;
let suppressMessageContextDismissal = false;
let mobileContextMessagePreview = null;
let chatLongPressTimer = null;
let chatLongPressStart = null;
let chatLongPressTriggered = false;
let suppressChatContextDismissal = false;
let ignoreNextChatItemClick = false;
const chatSearch = {
  active: false,
  query: "",
  filtersOpen: false,
  period: "all",
  dateFrom: "",
  dateTo: "",
  type: "all",
  currentMessageId: null,
};
let notificationAudio = null;
let notificationSoundUnlocked = false;
let profileDraft = null;
let profileOpenSnapshot = null;
const profileCrop = {
  image: null,
  dataUrl: "",
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  rotate: 0,
};
const readReceiptStates = new Map();
let previousPinnedCount = 0;
const filePicker = document.createElement("input");
filePicker.type = "file";
filePicker.multiple = true;
filePicker.hidden = true;
document.body.append(filePicker);

const attachmentDraftPanel = document.createElement("div");
attachmentDraftPanel.className = "attachmentDraftPanel hidden";
els.messageForm.before(attachmentDraftPanel);

const chatSearchPanel = document.createElement("div");
chatSearchPanel.className = "chatSearchPanel hidden";
chatSearchPanel.innerHTML = `
  <div class="chatSearchNavigation">
    <button class="chatSearchStepButton" id="chatSearchPreviousButton" type="button" title="Более новое сообщение" disabled><i class="fa-solid fa-chevron-up"></i></button>
    <span class="chatSearchCounter" id="chatSearchCounter">Сообщений: 0</span>
    <button class="chatSearchStepButton" id="chatSearchNextButton" type="button" title="Более старое сообщение" disabled><i class="fa-solid fa-chevron-down"></i></button>
  </div>
  <div class="chatSearchBox">
    <i class="fa-solid fa-magnifying-glass"></i>
    <input id="chatSearchInput" type="search" placeholder="Поиск по сообщениям" autocomplete="off" />
  </div>
  <button class="chatSearchFilterButton" id="chatSearchFilterButton" type="button" title="Фильтры поиска">
    <i class="fa-solid fa-sliders"></i>
  </button>
  <div class="chatSearchFiltersPopover hidden" id="chatSearchFiltersPopover" role="dialog" aria-modal="true" aria-label="Фильтры поиска">
    <section class="chatSearchFiltersDialog">
      <button class="modalClose chatSearchFiltersClose" type="button" data-chat-search-filter-action="close" title="Закрыть"><i class="fa-solid fa-xmark"></i></button>
      <div>
        <h3>Фильтры поиска</h3>
        <p>Уточните, какие сообщения искать.</p>
      </div>
      <label class="chatSearchFilterField">
        <span>Период</span>
        <select id="chatSearchPeriod">
          <option value="all">За всё время</option>
          <option value="today">Сегодня</option>
          <option value="week">Последние 7 дней</option>
          <option value="month">Последние 30 дней</option>
          <option value="custom">Указать даты</option>
        </select>
      </label>
      <div class="chatSearchDateRange hidden" id="chatSearchDateRange">
        <label class="chatSearchFilterField"><span>С</span><input id="chatSearchDateFrom" type="date" /></label>
        <label class="chatSearchFilterField"><span>По</span><input id="chatSearchDateTo" type="date" /></label>
      </div>
      <div class="chatSearchFilterTypes" aria-label="Тип сообщений">
        <button type="button" data-chat-search-type="all" class="active">Все</button>
        <button type="button" data-chat-search-type="media">Только медиа</button>
        <button type="button" data-chat-search-type="files">Только файлы</button>
        <button type="button" data-chat-search-type="links">Только ссылки</button>
        <button type="button" data-chat-search-type="voice">Только голосовые</button>
      </div>
      <div class="chatSearchFilterActions">
        <button class="secondary" type="button" data-chat-search-filter-action="reset">Сбросить</button>
        <button type="button" data-chat-search-filter-action="apply">Показать</button>
      </div>
    </section>
  </div>
`;
els.messageForm.before(chatSearchPanel);
const chatSearchInput = chatSearchPanel.querySelector("#chatSearchInput");
const chatSearchCounter = chatSearchPanel.querySelector("#chatSearchCounter");
const chatSearchPreviousButton = chatSearchPanel.querySelector("#chatSearchPreviousButton");
const chatSearchNextButton = chatSearchPanel.querySelector("#chatSearchNextButton");
const chatSearchFilterButton = chatSearchPanel.querySelector("#chatSearchFilterButton");
const chatSearchFiltersPopover = chatSearchPanel.querySelector("#chatSearchFiltersPopover");
const chatSearchPeriod = chatSearchPanel.querySelector("#chatSearchPeriod");
const chatSearchDateRange = chatSearchPanel.querySelector("#chatSearchDateRange");
const chatSearchDateFrom = chatSearchPanel.querySelector("#chatSearchDateFrom");
const chatSearchDateTo = chatSearchPanel.querySelector("#chatSearchDateTo");

// The filter dialog must escape the chat's clipped layout and cover the messenger viewport.
document.body.append(chatSearchFiltersPopover);

const reactionMenu = document.createElement("div");
reactionMenu.className = "reactionMenu";
reactionMenu.innerHTML = MESSAGE_REACTIONS
  .map((reaction) => `<button type="button" data-reaction="${reaction}" title="Реакция ${reaction}">${reaction}</button>`)
  .join("");
els.messageContextMenu.prepend(reactionMenu);
const selectContextButton = els.messageContextMenu.querySelector('[data-action="select"]');
if (selectContextButton) {
  els.messageContextMenu.append(selectContextButton);
}
const messageContextSheet = document.createElement("div");
messageContextSheet.className = "messageContextSheet";
while (els.messageContextMenu.firstChild) {
  messageContextSheet.append(els.messageContextMenu.firstChild);
}
els.messageContextMenu.append(messageContextSheet);

const pinnedPanel = document.createElement("div");
pinnedPanel.className = "pinnedPanel hidden";
els.chatHeader.after(pinnedPanel);

const selectionPanel = document.createElement("div");
selectionPanel.className = "selectionPanel hidden";
selectionPanel.innerHTML = `
  <span class="selectionPanelText">Выбрано: 0</span>
  <div class="selectionPanelActions">
    <button class="selectionForwardButton" type="button" data-action="forward-selected"><i class="fa-solid fa-share"></i><span>Переслать</span></button>
    <button class="selectionDeleteButton" type="button" data-action="delete-selected"><i class="fa-solid fa-trash"></i><span>Удалить</span></button>
  </div>
`;
pinnedPanel.after(selectionPanel);

const pinnedListPanel = document.createElement("section");
pinnedListPanel.className = "pinnedListPanel hidden";
pinnedListPanel.innerHTML = `
  <div class="pinnedListSheet">
    <header class="pinnedListHeader">
      <div>
        <h2>Закрепленные сообщения</h2>
        <p>Все закрепы текущего диалога</p>
      </div>
      <button type="button" data-action="close-pinned-list" title="Закрыть"><i class="fa-solid fa-xmark"></i></button>
    </header>
    <div class="pinnedList" id="pinnedList"></div>
  </div>
`;
document.querySelector(".chat")?.append(pinnedListPanel);
const pinnedList = pinnedListPanel.querySelector("#pinnedList");

const chatContextMenu = document.createElement("div");
chatContextMenu.className = "chatContextMenu hidden";
chatContextMenu.innerHTML = `
  <button type="button" data-action="pin-chat"><i class="fa-solid fa-thumbtack"></i><span>Закрепить чат</span></button>
  <button type="button" data-action="mute-chat"><i class="fa-regular fa-bell-slash"></i><span>Отключить уведомления</span></button>
  <button type="button" data-action="delete-chat-self"><i class="fa-solid fa-eye-slash"></i><span>Удалить чат у себя</span></button>
  <button class="dangerChatAction" type="button" data-action="delete-chat-all"><i class="fa-solid fa-trash"></i><span>Удалить чат у обоих</span></button>
`;
document.body.append(chatContextMenu);
const chatContextSheet = document.createElement("div");
chatContextSheet.className = "chatContextSheet";
while (chatContextMenu.firstChild) {
  chatContextSheet.append(chatContextMenu.firstChild);
}
chatContextMenu.append(chatContextSheet);

function getNotificationAudio() {
  if (!notificationAudio) {
    notificationAudio = new Audio(NOTIFICATION_SOUND_URL);
    notificationAudio.preload = "auto";
    notificationAudio.volume = 0.72;
  }
  return notificationAudio;
}

function unlockNotificationSound() {
  if (notificationSoundUnlocked) return;
  const audio = getNotificationAudio();
  const wasMuted = audio.muted;
  audio.muted = true;
  audio.currentTime = 0;
  audio.play()
    .then(() => {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = wasMuted;
      notificationSoundUnlocked = true;
    })
    .catch(() => {
      audio.muted = wasMuted;
    });
}

function playMessageNotification() {
  const audio = getNotificationAudio();
  audio.muted = false;
  audio.currentTime = 0;
  audio.play().catch(() => {});
}

document.addEventListener("pointerdown", unlockNotificationSound, { once: true, capture: true });
document.addEventListener("keydown", unlockNotificationSound, { once: true, capture: true });

const deleteConfirmPanel = document.createElement("div");
deleteConfirmPanel.className = "deleteConfirmPanel hidden";
deleteConfirmPanel.innerHTML = `
  <div class="deleteConfirmCard">
    <div class="deleteConfirmText">
      <strong>Удалить сообщение?</strong>
      <p>Это действие нельзя будет отменить.</p>
    </div>
    <button class="secondary" type="button" data-action="cancel-delete">Отмена</button>
    <button type="button" data-action="confirm-delete">Удалить</button>
  </div>
`;
els.messengerPanel.append(deleteConfirmPanel);
const deleteConfirmText = deleteConfirmPanel.querySelector(".deleteConfirmText");
deleteConfirmText.querySelector("strong").textContent = "Удаление сообщения";
deleteConfirmText.querySelector("p").textContent = "Вы уверены, что хотите удалить сообщение?";
const deleteEverywhere = document.createElement("label");
deleteEverywhere.className = "deleteEverywhere";
deleteEverywhere.innerHTML = `
  <label><input type="radio" name="deleteScope" value="self" /><span>Удалить у себя</span></label>
  <label><input type="radio" name="deleteScope" value="all" checked /><span>Удалить у всех</span></label>
`;
deleteConfirmText.after(deleteEverywhere);
deleteConfirmPanel.querySelector('[data-action="confirm-delete"]').classList.add("dangerButton");

const pinConfirmPanel = document.createElement("div");
pinConfirmPanel.className = "pinConfirmPanel hidden";
pinConfirmPanel.innerHTML = `
  <div class="pinConfirmCard">
    <div class="pinConfirmText">
      <strong>Закрепить сообщение</strong>
      <p>Выберите, кому будет виден закреп в этом диалоге.</p>
    </div>
    <label class="pinScopeChoice">
      <input type="checkbox" name="pinScope" value="all" checked />
      <span>Закрепить для всех</span>
    </label>
    <label class="pinScopeChoice">
      <input type="checkbox" name="pinScope" value="self" />
      <span>Только для себя</span>
    </label>
    <button type="button" data-action="confirm-pin">Закрепить</button>
    <button class="secondary" type="button" data-action="cancel-pin">Отменить</button>
  </div>
`;
els.messengerPanel.append(pinConfirmPanel);
pinConfirmPanel.querySelector('[data-action="confirm-pin"]').classList.add("dangerButton");

const toastStack = document.createElement("div");
toastStack.className = "toastStack";
toastStack.setAttribute("aria-live", "polite");
toastStack.setAttribute("aria-atomic", "false");

const versionUpdateNotice = document.createElement("aside");
versionUpdateNotice.className = "versionUpdateNotice hidden";
versionUpdateNotice.setAttribute("role", "status");
versionUpdateNotice.innerHTML = `
  <i class="fa-solid fa-arrow-rotate-right" aria-hidden="true"></i>
  <div><strong>Доступна новая версия приложения</strong><span>Обновите страницу, когда будет удобно.</span></div>
  <button class="secondary" type="button" data-version-action="later">Позже</button>
  <button type="button" data-version-action="reload">Обновить</button>
`;
document.body.append(versionUpdateNotice);

window.addEventListener("messenger:version-update", () => {
  versionUpdateNotice.classList.remove("hidden");
});

versionUpdateNotice.addEventListener("click", (event) => {
  const button = event.target.closest("[data-version-action]");
  if (!button) return;
  if (button.dataset.versionAction === "later") {
    window.MessengerVersionCheck?.dismiss();
    versionUpdateNotice.classList.add("hidden");
    return;
  }
  window.MessengerVersionCheck?.acceptCurrentVersion();
  window.location.reload();
});

const imageViewer = document.createElement("div");
imageViewer.className = "imageViewer hidden";
imageViewer.innerHTML = `
  <button class="imageViewerClose" type="button" title="Закрыть"><i class="fa-solid fa-xmark"></i></button>
  <img alt="" />
  <video controls playsinline></video>
  <a class="imageViewerDownload" href="#" download title="Скачать"><i class="fa-solid fa-download"></i></a>
`;
document.body.append(imageViewer);
const imageViewerImg = imageViewer.querySelector("img");
const imageViewerVideo = imageViewer.querySelector("video");
const imageViewerDownload = imageViewer.querySelector(".imageViewerDownload");

function closeImageViewer() {
  imageViewer.classList.add("hidden");
  imageViewerImg.removeAttribute("src");
  imageViewerImg.classList.add("hidden");
  imageViewerVideo.pause();
  imageViewerVideo.removeAttribute("src");
  imageViewerVideo.load();
  imageViewerVideo.classList.add("hidden");
  imageViewerDownload.removeAttribute("href");
  imageViewerDownload.removeAttribute("download");
}

function openImageViewer(file) {
  openMediaViewer(file);
}

function openMediaViewer(file) {
  const isVideo = isVideoFile(file);
  const sourceUrl = fileDisplayUrl(file);
  const downloadUrl = fileDownloadUrl(file);
  imageViewerImg.classList.toggle("hidden", isVideo);
  imageViewerVideo.classList.toggle("hidden", !isVideo);
  if (isVideo) {
    imageViewerImg.removeAttribute("src");
    imageViewerVideo.src = sourceUrl;
    imageViewerVideo.setAttribute("aria-label", file.name || "Видео");
  } else {
    imageViewerVideo.pause();
    imageViewerVideo.removeAttribute("src");
    imageViewerVideo.load();
    imageViewerImg.src = sourceUrl;
    imageViewerImg.alt = file.name || "Изображение";
  }
  imageViewerDownload.href = downloadUrl;
  imageViewerDownload.download = file.name || (isVideo ? "video" : "image");
  imageViewer.classList.remove("hidden");
}

imageViewer.addEventListener("click", (event) => {
  if (event.target === imageViewer || event.target.closest(".imageViewerClose")) {
    closeImageViewer();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !imageViewer.classList.contains("hidden")) {
    closeImageViewer();
  }
});

function showScreen(screen) {
  els.loadingPanel.classList.toggle("hidden", screen !== "loading");
  els.authPanel.classList.toggle("hidden", screen !== "auth");
  els.messengerPanel.classList.toggle("hidden", screen !== "messenger");
}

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

async function sha256Base64(value) {
  return bytesToBase64(await crypto.subtle.digest("SHA-256", enc.encode(value)));
}

async function authSecret(password) {
  return sha256Base64(`messenger-auth-v1:${password}`);
}

async function deriveAesKey(password, salt) {
  const material = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function encryptWithPassword(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(data)));
  return { alg: "PBKDF2-SHA256/AES-GCM", salt: bytesToBase64(salt), iv: bytesToBase64(iv), ciphertext: bytesToBase64(ciphertext) };
}

async function decryptWithPassword(box, password) {
  const key = await deriveAesKey(password, base64ToBytes(box.salt));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(box.iv) }, key, base64ToBytes(box.ciphertext));
  return JSON.parse(dec.decode(plain));
}

async function generateKeys() {
  return crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey", "deriveBits"]);
}

async function exportPublicKey(key) {
  return crypto.subtle.exportKey("jwk", key);
}

async function encryptPrivateKey(privateKey, password) {
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", privateKey);
  return encryptWithPassword({ pkcs8: bytesToBase64(pkcs8) }, password);
}

async function decryptPrivateKey(box, password) {
  const payload = await decryptWithPassword(box, password);
  return crypto.subtle.importKey(
    "pkcs8",
    base64ToBytes(payload.pkcs8),
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey", "deriveBits"],
  );
}

async function importPublicKey(jwk) {
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, []);
}

async function conversationKey(privateKey, peerPublicJwk, conversationId) {
  if (!conversationId) throw new Error("Conversation id is required for chat key");
  const cacheKey = `${conversationId}:${peerPublicJwk.x || ""}:${peerPublicJwk.y || ""}`;
  const cached = state.chatKeys.get(cacheKey);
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
  state.chatKeys.set(cacheKey, key);
  return key;
}

async function encryptPayload(payload, privateKey, peerPublicJwk, conversationId) {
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

async function decryptPayload(box, privateKey, peerPublicJwk, options = {}) {
  const key = await conversationKey(privateKey, peerPublicJwk, box.conversation_id || options.conversationId);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(box.iv) }, key, base64ToBytes(box.ciphertext));
  const value = dec.decode(plain);
  try {
    return JSON.parse(value);
  } catch (_error) {
    return { text: value };
  }
}

function dataUrlToBytes(dataUrl) {
  const separator = dataUrl.indexOf(",");
  if (separator < 0) throw new Error("Invalid file data");
  return base64ToBytes(dataUrl.slice(separator + 1));
}

function bytesToDataUrl(bytes, mimeType) {
  return `data:${mimeType || "application/octet-stream"};base64,${bytesToBase64(bytes)}`;
}

function dataUrlToBlob(dataUrl, fallbackMimeType = "application/octet-stream") {
  const separator = dataUrl.indexOf(",");
  if (separator < 0) throw new Error("Invalid file data");
  const header = dataUrl.slice(0, separator);
  const mimeType = /data:([^;,]+)/i.exec(header)?.[1] || fallbackMimeType;
  return new Blob([dataUrlToBytes(dataUrl)], { type: mimeType });
}

function createManagedObjectUrl(blob) {
  const objectUrl = URL.createObjectURL(blob);
  managedObjectUrls.add(objectUrl);
  return objectUrl;
}

function revokeManagedObjectUrl(objectUrl) {
  if (!objectUrl || !managedObjectUrls.has(objectUrl)) return;
  URL.revokeObjectURL(objectUrl);
  managedObjectUrls.delete(objectUrl);
}

function clearManagedObjectUrls() {
  for (const objectUrl of managedObjectUrls) {
    URL.revokeObjectURL(objectUrl);
  }
  managedObjectUrls.clear();
}

function fileDisplayUrl(file) {
  return file?.objectUrl || file?.dataUrl || "";
}

function fileDownloadUrl(file) {
  return file?.objectUrl || file?.dataUrl || "#";
}

function clearFileDataCache() {
  const activeObjectUrls = new Set([
    ...state.messages.map((message) => message.payload?.file?.objectUrl).filter(Boolean),
    ...draftFiles.map((file) => file.objectUrl).filter(Boolean),
  ]);
  for (const objectUrl of state.fileData.values()) {
    if (activeObjectUrls.has(objectUrl)) continue;
    revokeManagedObjectUrl(objectUrl);
  }
  state.fileData.clear();
}

async function encryptFileData(file, privateKey, peerPublicJwk, conversationId, fileId) {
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

async function encryptFileDataBytes(file, privateKey, peerPublicJwk, conversationId, fileId) {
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

async function loadEncryptedFile(file, privateKey, peerPublicJwk, conversationId) {
  const cached = state.fileData.get(file.id);
  if (cached) return cached;
  const stored = await api(`/api/files/${encodeURIComponent(file.id)}`);
  const objectUrl = await decryptFileDataMaybeWorker(stored, file, privateKey, peerPublicJwk, conversationId);
  if (!privacySettings().media.noLongFileCache) {
    state.fileData.set(file.id, objectUrl);
  }
  return objectUrl;
}

function getCryptoWorker() {
  if (cryptoWorkerUnavailable || typeof Worker === "undefined") return null;
  if (cryptoWorker) return cryptoWorker;
  try {
    cryptoWorker = new Worker(CRYPTO_WORKER_URL);
    cryptoWorker.addEventListener("message", (event) => {
      const { id, ok, result, error } = event.data || {};
      const task = cryptoWorkerTasks.get(id);
      if (!task) return;
      cryptoWorkerTasks.delete(id);
      if (ok) {
        task.resolve(result);
      } else {
        task.reject(new Error(error || "Crypto worker failed"));
      }
    });
    cryptoWorker.addEventListener("error", (error) => {
      cryptoWorkerUnavailable = true;
      for (const task of cryptoWorkerTasks.values()) {
        task.reject(error instanceof Error ? error : new Error("Crypto worker failed"));
      }
      cryptoWorkerTasks.clear();
      cryptoWorker?.terminate();
      cryptoWorker = null;
    });
    return cryptoWorker;
  } catch (error) {
    console.warn("Crypto worker unavailable", error);
    cryptoWorkerUnavailable = true;
    return null;
  }
}

function runCryptoWorker(type, payload) {
  const worker = getCryptoWorker();
  if (!worker) return Promise.reject(new Error("Crypto worker unavailable"));
  const id = `${Date.now()}:${++cryptoWorkerTaskId}`;
  return new Promise((resolve, reject) => {
    cryptoWorkerTasks.set(id, { resolve, reject });
    try {
      worker.postMessage({ id, type, payload });
    } catch (error) {
      cryptoWorkerTasks.delete(id);
      reject(error);
    }
  });
}

function markCryptoWorkerUnavailable(error) {
  if (cryptoWorkerUnavailable) return;
  cryptoWorkerUnavailable = true;
  console.warn("Crypto worker disabled, using main thread crypto", error);
  for (const task of cryptoWorkerTasks.values()) {
    task.reject(error instanceof Error ? error : new Error("Crypto worker disabled"));
  }
  cryptoWorker?.terminate();
  cryptoWorker = null;
  cryptoWorkerTasks.clear();
}

function shutdownCryptoWorker() {
  for (const task of cryptoWorkerTasks.values()) {
    task.reject(new Error("Crypto worker stopped"));
  }
  cryptoWorker?.terminate();
  cryptoWorker = null;
  cryptoWorkerTasks.clear();
  cryptoWorkerUnavailable = false;
}

function shouldDisableCryptoWorker(error) {
  return (
    error?.message === "Crypto worker unavailable"
    || error?.name === "DataCloneError"
    || /could not be cloned|failed to execute 'postMessage'/i.test(error?.message || "")
  );
}

async function encryptPayloadMaybeWorker(payload, privateKey, peerPublicJwk, conversationId) {
  try {
    return await runCryptoWorker("encryptPayload", { payload, privateKey, peerPublicJwk, conversationId });
  } catch (error) {
    if (shouldDisableCryptoWorker(error)) markCryptoWorkerUnavailable(error);
    return encryptPayload(payload, privateKey, peerPublicJwk, conversationId);
  }
}

async function decryptPayloadMaybeWorker(box, privateKey, peerPublicJwk, options = {}) {
  try {
    return await runCryptoWorker("decryptPayload", { box, privateKey, peerPublicJwk, options });
  } catch (error) {
    if (shouldDisableCryptoWorker(error)) markCryptoWorkerUnavailable(error);
    return decryptPayload(box, privateKey, peerPublicJwk, options);
  }
}

async function encryptFileDataMaybeWorker(file, privateKey, peerPublicJwk, conversationId, fileId) {
  try {
    return await runCryptoWorker("encryptFileData", { file, privateKey, peerPublicJwk, conversationId, fileId });
  } catch (error) {
    if (shouldDisableCryptoWorker(error)) markCryptoWorkerUnavailable(error);
    return encryptFileData(file, privateKey, peerPublicJwk, conversationId, fileId);
  }
}

async function encryptFileDataBytesMaybeWorker(file, privateKey, peerPublicJwk, conversationId, fileId) {
  try {
    return await runCryptoWorker("encryptFileDataBytes", { file, privateKey, peerPublicJwk, conversationId, fileId });
  } catch (error) {
    if (shouldDisableCryptoWorker(error)) markCryptoWorkerUnavailable(error);
    return encryptFileDataBytes(file, privateKey, peerPublicJwk, conversationId, fileId);
  }
}

async function decryptFileDataMaybeWorker(stored, file, privateKey, peerPublicJwk, conversationId) {
  try {
    const result = await runCryptoWorker("decryptFileData", { stored, file, privateKey, peerPublicJwk, conversationId });
    return createManagedObjectUrl(new Blob([result.bytes], { type: result.mimeType || file.mimeType || "application/octet-stream" }));
  } catch (error) {
    if (shouldDisableCryptoWorker(error)) markCryptoWorkerUnavailable(error);
    const key = await conversationKey(privateKey, peerPublicJwk, conversationId);
    const additionalData = enc.encode(`file:${conversationId}:${file.id}`);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(stored.iv), additionalData },
      key,
      base64ToBytes(stored.ciphertext),
    );
    return createManagedObjectUrl(new Blob([plain], { type: file.mimeType || "application/octet-stream" }));
  }
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function saveLocalSession(password) {
  if (privacySettings().sessions.noPersistentSession) {
    clearLocalSession();
    return;
  }
  localStorage.setItem(
    SESSION_STORAGE_KEY,
    JSON.stringify({ token: state.token, username: state.username }),
  );
  sessionStorage.setItem(PASSWORD_STORAGE_KEY, password);
}

function clearLocalSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
  sessionStorage.removeItem(PASSWORD_STORAGE_KEY);
}

function getLocalSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || "null");
  } catch (_error) {
    return null;
  }
}

function randomGradientAvatar() {
  const pair = AVATAR_GRADIENTS[crypto.getRandomValues(new Uint32Array(1))[0] % AVATAR_GRADIENTS.length];
  return { type: "gradient", colors: pair };
}

function cloneProfile(profile) {
  return JSON.parse(JSON.stringify(profile || {}));
}

function normalizeVisibility(visibility) {
  return { ...DEFAULT_PROFILE_VISIBILITY, ...(visibility || {}) };
}

function normalizePrivacySettings(privacy) {
  privacy = privacy || {};
  return {
    profileVisibility: { ...DEFAULT_PRIVACY_SETTINGS.profileVisibility, ...(privacy.profileVisibility || {}) },
    activity: { ...DEFAULT_PRIVACY_SETTINGS.activity, ...(privacy.activity || {}) },
    messages: { ...DEFAULT_PRIVACY_SETTINGS.messages, ...(privacy.messages || {}) },
    media: { ...DEFAULT_PRIVACY_SETTINGS.media, ...(privacy.media || {}) },
    sessions: { ...DEFAULT_PRIVACY_SETTINGS.sessions, ...(privacy.sessions || {}) },
    localSecurity: { ...DEFAULT_PRIVACY_SETTINGS.localSecurity, ...(privacy.localSecurity || {}) },
  };
}

function normalizeProfile(profile) {
  profile = profile || {};
  const { firstName, lastName, ...rest } = profile;
  const legacyName = `${firstName || ""} ${lastName || ""}`.trim();
  return {
    ...rest,
    displayName: rest.displayName || legacyName,
    description: rest.description || "",
    birthday: rest.birthday || "",
    avatar: rest.avatar || randomGradientAvatar(),
    avatarShape: rest.avatarShape === "rounded" ? "rounded" : "circle",
    presenceMode: rest.presenceMode === "dnd" ? "dnd" : "online",
    visibility: normalizeVisibility(rest.visibility),
    privacy: normalizePrivacySettings(rest.privacy),
    presets: Array.isArray(rest.presets) ? rest.presets.slice(0, 8) : [],
  };
}

function displayName() {
  return state.profile?.displayName?.trim() || state.username;
}

function activeProfile() {
  return profileDraft || state.profile || normalizeProfile({});
}

function privacySettings() {
  return normalizePrivacySettings(state.profile?.privacy);
}

function publicOwnProfileFields() {
  const profile = state.profile || normalizeProfile({});
  const visibility = normalizeVisibility(profile.visibility);
  const publicProfile = publicProfileFromProfile(profile);
  return {
    senderUsername: state.username,
    senderName: publicProfile.displayName || state.username,
    senderAvatar: publicProfile.avatar || null,
    senderAvatarShape: publicProfile.avatarShape || "circle",
    senderPresenceMode: publicProfile.presenceMode || null,
    senderDescription: publicProfile.description || "",
  };
}

function publicProfileFromProfile(profile) {
  profile = normalizeProfile(profile);
  const visibility = normalizeVisibility(profile.visibility);
  const privacy = normalizePrivacySettings(profile.privacy);
  const isVisible = (key) => privacy.profileVisibility[key] !== "nobody";
  return {
    displayName: visibility.name ? (profile.displayName?.trim() || "") : "",
    avatar: visibility.avatar && isVisible("avatar") ? profile.avatar : null,
    avatarShape: visibility.avatar && isVisible("avatar") ? profile.avatarShape : "circle",
    presenceMode: visibility.status && isVisible("status") ? profile.presenceMode : null,
    description: visibility.description && isVisible("description") ? profile.description?.trim() || "" : "",
    birthday: isVisible("birthday") ? profile.birthday || "" : "",
    privacy: {
      hideOnline: Boolean(privacy.activity.hideOnline),
      hideLastSeen: privacy.profileVisibility.lastSeen === "nobody",
    },
  };
}

function applyPublicProfileToChat(chat, publicProfile) {
  if (!publicProfile || typeof publicProfile !== "object") return chat;
  return {
    ...chat,
    displayName: publicProfile.displayName !== undefined ? publicProfile.displayName : chat.displayName,
    avatar: publicProfile.avatar !== undefined ? publicProfile.avatar : chat.avatar,
    avatarShape: publicProfile.avatarShape || chat.avatarShape,
    presenceMode: publicProfile.presenceMode !== undefined ? publicProfile.presenceMode : chat.presenceMode,
    description: publicProfile.description !== undefined ? publicProfile.description : chat.description,
    birthday: publicProfile.birthday !== undefined ? publicProfile.birthday : chat.birthday,
  };
}

function formatBirthday(value) {
  if (!value) return "";
  const [year, month, day] = String(value).split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(year, month - 1, day).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function peerStatusText(chat) {
  if (chat?.presenceMode === "dnd") return "Не беспокоить";
  if (chat?.presenceMode === "online") return "В сети";
  return "";
}

function showToast(message, error = false) {
  if (!message) return;
  if (!toastStack.isConnected) {
    document.querySelector(".chat")?.append(toastStack);
  }
  const hasPinned = !pinnedPanel.classList.contains("hidden");
  toastStack.classList.toggle("withPinned", hasPinned);
  const toast = document.createElement("div");
  toast.className = `toast ${error ? "error" : ""}`;
  toast.innerHTML = `
    <span class="toastIcon"><i class="fa-solid ${error ? "fa-circle-exclamation" : "fa-circle-info"}"></i></span>
    <span>${escapeHtml(message)}</span>
  `;
  toastStack.append(toast);
  requestAnimationFrame(() => toast.classList.add("visible"));
  setTimeout(() => {
    toast.classList.remove("visible");
    toast.addEventListener("transitionend", () => toast.remove(), { once: true });
  }, error ? 4200 : 2600);
}

function setStatus(el, message, error = false) {
  if (el === els.chatStatus) {
    el.textContent = "";
    el.classList.remove("error");
    if (!error && /^(Шифрую|Завершаю|Запись запускается|Отправляю)/i.test(message || "")) {
      return;
    }
    showToast(message, error);
    return;
  }
  el.textContent = message || "";
  el.classList.toggle("error", error);
}

function showAnimatedElement(el, appearClass = "isAppearing") {
  if (!el) return;
  el._motionToken = (el._motionToken || 0) + 1;
  const motionToken = el._motionToken;
  el.classList.remove("hidden", "isClosing", "isHiding");
  el.classList.remove(appearClass);
  requestAnimationFrame(() => {
    if (el._motionToken !== motionToken) return;
    el.classList.add(appearClass);
  });
}

function hideAnimatedElement(el, duration = 180, hideClass = "isHiding", afterHide = null) {
  if (!el || el.classList.contains("hidden")) {
    afterHide?.();
    return;
  }
  el.classList.remove("isAppearing");
  el.classList.add(hideClass);
  const motionToken = (el._motionToken || 0) + 1;
  el._motionToken = motionToken;
  window.setTimeout(() => {
    if (el._motionToken !== motionToken) return;
    el.classList.add("hidden");
    el.classList.remove(hideClass);
    afterHide?.();
  }, duration);
}

function showComposerNotice(html) {
  const shouldAnimate = els.composerNotice.classList.contains("hidden") || els.composerNotice.classList.contains("isHiding");
  els.composerNotice.innerHTML = html;
  if (shouldAnimate) {
    showAnimatedElement(els.composerNotice);
  } else {
    els.composerNotice.classList.remove("isHiding");
  }
}

function hideComposerNotice() {
  hideAnimatedElement(els.composerNotice, 180, "isHiding", () => {
    els.composerNotice.innerHTML = "";
  });
}

function showSearchResult() {
  showAnimatedElement(els.searchResult);
}

function hideSearchResult() {
  hideAnimatedElement(els.searchResult, 170, "isHiding", () => {
    els.searchResult.innerHTML = "";
  });
}

function hideMessageContextMenu() {
  if (els.messageContextMenu.classList.contains("hidden")) {
    clearMobileContextTarget();
    contextMessage = null;
    return;
  }
  const closeDuration = els.messageContextMenu.classList.contains("mobileSheet") ? 180 : 140;
  hideAnimatedElement(els.messageContextMenu, closeDuration, "isHiding", () => {
    els.messageContextMenu.classList.remove("mobileSheet");
    clearMobileContextTarget();
    contextMessage = null;
  });
}

function clearMobileContextTarget() {
  mobileContextMessagePreview?.remove();
  mobileContextMessagePreview = null;
  els.chat?.classList.remove("mobileContextBlurred");
}

function setMobileContextTarget(messageId) {
  clearMobileContextTarget();
  const source = els.messages.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`);
  if (!source) return;
  const rect = source.getBoundingClientRect();
  const preview = source.cloneNode(true);
  preview.classList.add("mobileContextMessagePreview");
  preview.style.setProperty("--context-preview-left", `${rect.left}px`);
  preview.style.setProperty("--context-preview-top", `${rect.top}px`);
  preview.style.setProperty("--context-preview-width", `${rect.width}px`);
  els.messageContextMenu.append(preview);
  mobileContextMessagePreview = preview;
  els.chat?.classList.add("mobileContextBlurred");
}

function hideChatContextMenu() {
  if (chatContextMenu.classList.contains("hidden")) {
    els.messengerPanel.classList.remove("mobileChatContextBlurred");
    contextChat = null;
    return;
  }
  const closeDuration = chatContextMenu.classList.contains("mobileSheet") ? 180 : 140;
  hideAnimatedElement(chatContextMenu, closeDuration, "isHiding", () => {
    chatContextMenu.classList.remove("mobileSheet");
    els.messengerPanel.classList.remove("mobileChatContextBlurred");
    contextChat = null;
  });
}

function showChatContextMenu(event, chat, options = {}) {
  event.preventDefault();
  hideMessageContextMenu();
  contextChat = chat;
  const mobileSheet = Boolean(options.mobileSheet && mobileLayoutQuery.matches);
  chatContextMenu.classList.toggle("mobileSheet", mobileSheet);
  els.messengerPanel.classList.toggle("mobileChatContextBlurred", mobileSheet);
  const pinButton = chatContextMenu.querySelector('[data-action="pin-chat"], [data-action="unpin-chat"]');
  if (pinButton) {
    const pinned = Boolean(chat.pinnedAt);
    pinButton.dataset.action = pinned ? "unpin-chat" : "pin-chat";
    pinButton.querySelector("span").textContent = pinned ? "Открепить чат" : "Закрепить чат";
  }
  const muteButton = chatContextMenu.querySelector('[data-action="mute-chat"], [data-action="unmute-chat"]');
  if (muteButton) {
    const muted = Boolean(chat.mutedAt);
    muteButton.dataset.action = muted ? "unmute-chat" : "mute-chat";
    muteButton.querySelector("span").textContent = muted ? "Включить уведомления" : "Отключить уведомления";
    muteButton.querySelector("i").className = muted ? "fa-regular fa-bell" : "fa-regular fa-bell-slash";
  }
  showAnimatedElement(chatContextMenu);
  if (mobileSheet) {
    chatContextMenu.style.left = "0";
    chatContextMenu.style.top = "0";
    return;
  }
  const rect = chatContextMenu.getBoundingClientRect();
  const x = Math.min(event.clientX, window.innerWidth - rect.width - 8);
  const y = Math.min(event.clientY, window.innerHeight - rect.height - 8);
  chatContextMenu.style.left = `${Math.max(8, x)}px`;
  chatContextMenu.style.top = `${Math.max(8, y)}px`;
}

function clearChatLongPress() {
  if (chatLongPressTimer) {
    window.clearTimeout(chatLongPressTimer);
    chatLongPressTimer = null;
  }
  chatLongPressStart = null;
}

function bindMobileChatLongPress(chatItem, chat) {
  chatItem.addEventListener("pointerdown", (event) => {
    if (!mobileLayoutQuery.matches || event.pointerType === "mouse" || event.button !== 0) return;
    clearChatLongPress();
    chatLongPressTriggered = false;
    chatLongPressStart = { x: event.clientX, y: event.clientY };
    chatLongPressTimer = window.setTimeout(() => {
      chatLongPressTimer = null;
      chatLongPressTriggered = true;
      ignoreNextChatItemClick = true;
      suppressChatContextDismissal = true;
      showChatContextMenu(event, chat, { mobileSheet: true });
    }, 500);
  });
  chatItem.addEventListener("pointermove", (event) => {
    if (!chatLongPressStart) return;
    if (Math.hypot(event.clientX - chatLongPressStart.x, event.clientY - chatLongPressStart.y) > 12) {
      clearChatLongPress();
    }
  });
  chatItem.addEventListener("pointerup", () => {
    clearChatLongPress();
    if (!chatLongPressTriggered) return;
    chatLongPressTriggered = false;
  });
  chatItem.addEventListener("pointercancel", () => {
    clearChatLongPress();
    chatLongPressTriggered = false;
    ignoreNextChatItemClick = false;
    suppressChatContextDismissal = false;
  });
}

function selectedMessages() {
  return state.messages.filter((message) => selectedMessageIds.has(message.id));
}

function updateChatOverlayOffset() {
  const chatNode = document.querySelector(".chat");
  const headerHeight = els.chatHeader?.offsetHeight || 78;
  const pinnedHeight = pinnedPanel.classList.contains("hidden") ? 0 : pinnedPanel.offsetHeight;
  const selectionShouldReserveSpace = selectionMode && selectedMessageIds.size > 0;
  const selectionHeight = selectionShouldReserveSpace ? selectionPanel.offsetHeight : 0;
  chatNode?.style.setProperty("--chat-header-height", `${headerHeight}px`);
  chatNode?.style.setProperty("--pinned-panel-height", `${pinnedHeight}px`);
  chatNode?.style.setProperty("--chat-overlays-height", `${pinnedHeight + selectionHeight}px`);
}

function clearMessageSelection() {
  selectionMode = false;
  selectedMessageIds.clear();
  renderSelectionPanel();
  renderActiveChatWhenUseful({ force: true, preserveScroll: true });
}

function renderSelectionPanel() {
  const count = selectedMessageIds.size;
  const shouldShow = selectionMode && count > 0;
  if (shouldShow) {
    if (selectionPanel.classList.contains("hidden") || selectionPanel.classList.contains("isHiding")) {
      showAnimatedElement(selectionPanel);
    }
  } else {
    hideAnimatedElement(selectionPanel, 180);
  }
  selectionPanel.classList.toggle("afterPinned", !pinnedPanel.classList.contains("hidden"));
  selectionPanel.querySelector(".selectionPanelText").textContent = `Выбрано: ${count}`;
  requestAnimationFrame(updateChatOverlayOffset);
}

function toggleMessageSelection(message, forceSelected = null) {
  if (!message?.id) return;
  selectionMode = true;
  const shouldSelect = forceSelected ?? !selectedMessageIds.has(message.id);
  if (shouldSelect) {
    selectedMessageIds.add(message.id);
  } else {
    selectedMessageIds.delete(message.id);
  }
  if (!selectedMessageIds.size) {
    selectionMode = false;
  }
  renderSelectionPanel();
  renderActiveChatWhenUseful({ force: true, preserveScroll: true });
}

function showMessageContextMenu(event, message, options = {}) {
  event.preventDefault();
  hideChatContextMenu();
  contextMessage = message;
  const mobileSheet = Boolean(options.mobileSheet && mobileLayoutQuery.matches);
  els.messageContextMenu.classList.toggle("mobileSheet", mobileSheet);
  if (mobileSheet) {
    setMobileContextTarget(message.id);
  } else {
    clearMobileContextTarget();
  }
  const isOwnMessage = message.direction === "out";
  ["edit", "delete"].forEach((action) => {
    const button = els.messageContextMenu.querySelector(`[data-action="${action}"]`);
    if (button) {
      button.classList.toggle("hidden", !isOwnMessage);
    }
  });
  const pinButton = els.messageContextMenu.querySelector('[data-action="pin"], [data-action="unpin"]');
  if (pinButton) {
    pinButton.classList.toggle("hidden", !isOwnMessage);
    const isPinned = pinsForMessage(message).length > 0;
    pinButton.dataset.action = isPinned ? "unpin" : "pin";
    pinButton.querySelector("span:last-child").textContent = isPinned ? "Открепить" : "Закрепить";
  }
  showAnimatedElement(els.messageContextMenu);
  if (mobileSheet) {
    els.messageContextMenu.style.left = "0";
    els.messageContextMenu.style.top = "0";
    return;
  }
  const rect = els.messageContextMenu.getBoundingClientRect();
  const x = Math.min(event.clientX, window.innerWidth - rect.width - 8);
  const y = Math.min(event.clientY, window.innerHeight - rect.height - 8);
  els.messageContextMenu.style.left = `${Math.max(8, x)}px`;
  els.messageContextMenu.style.top = `${Math.max(8, y)}px`;
}

function clearMessageLongPress() {
  if (messageLongPressTimer) {
    window.clearTimeout(messageLongPressTimer);
    messageLongPressTimer = null;
  }
  messageLongPressStart = null;
}

function bindMobileMessageLongPress(bubble, message) {
  bubble.addEventListener("pointerdown", (event) => {
    if (!mobileLayoutQuery.matches || event.pointerType === "mouse" || event.button !== 0) return;
    clearMessageLongPress();
    messageLongPressTriggered = false;
    messageLongPressStart = { x: event.clientX, y: event.clientY };
    messageLongPressTimer = window.setTimeout(() => {
      messageLongPressTimer = null;
      messageLongPressTriggered = true;
      showMessageContextMenu(event, message, { mobileSheet: true });
    }, 500);
  });

  bubble.addEventListener("pointermove", (event) => {
    if (!messageLongPressStart) return;
    const moved = Math.hypot(event.clientX - messageLongPressStart.x, event.clientY - messageLongPressStart.y);
    if (moved > 12) clearMessageLongPress();
  });

  bubble.addEventListener("pointerup", () => {
    clearMessageLongPress();
    if (!messageLongPressTriggered) return;
    suppressMessageContextDismissal = true;
    messageLongPressTriggered = false;
    window.setTimeout(() => {
      suppressMessageContextDismissal = false;
    }, 0);
  });
  bubble.addEventListener("pointercancel", () => {
    clearMessageLongPress();
    messageLongPressTriggered = false;
  });
}

function resizeMessageInput() {
  els.messageText.style.height = "auto";
  els.messageText.style.height = `${Math.min(els.messageText.scrollHeight, 120)}px`;
}

function clearComposerMode() {
  editingMessage = null;
  pendingDeleteMessage = null;
  replyingMessage = null;
  draftFiles.forEach((file) => revokeManagedObjectUrl(file.objectUrl));
  draftFiles = [];
  renderAttachmentDrafts();
  hideComposerNotice();
  hideDeleteConfirm();
}

function renderAttachmentDrafts() {
  if (!draftFiles.length) {
    attachmentDraftPanel.classList.add("hidden");
    attachmentDraftPanel.innerHTML = "";
    return;
  }

  attachmentDraftPanel.classList.remove("hidden");
  attachmentDraftPanel.innerHTML = `
    <div class="draftHeader">
      <strong>Вложения</strong>
      <span>${draftFiles.length}</span>
    </div>
    <div class="draftList">
      ${draftFiles.map((item) => {
        const isImage = isImageFile(item);
        const previewUrl = fileDisplayUrl(item);
        const preview = isImage
          ? `<img src="${escapeHtml(previewUrl)}" alt="${escapeHtml(item.name)}" />`
          : `<span class="draftFileIcon"><i class="fa-solid fa-file"></i></span>`;
        return `
          <article class="draftItem">
            ${preview}
            <div>
              <strong>${escapeHtml(item.name)}</strong>
              <span>${escapeHtml(formatFileSize(item.size))}</span>
            </div>
            <button type="button" data-draft-id="${item.id}" title="Убрать файл">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function skeletonLine(className, extraStyle = "") {
  return `<span class="skeletonBlock ${className}" ${extraStyle ? `style="${extraStyle}"` : ""}></span>`;
}

function chatSkeletonHtml(count = 7) {
  return `
    <div class="chatSkeletonList" aria-hidden="true">
      ${Array.from({ length: count }, (_, index) => `
        <article class="chatSkeletonItem">
          ${skeletonLine("chatSkeletonAvatar")}
          ${skeletonLine("chatSkeletonName", `width:${48 + ((index * 13) % 24)}%`)}
          ${skeletonLine("chatSkeletonTime")}
          ${skeletonLine("chatSkeletonPreview", `width:${62 + ((index * 17) % 22)}%`)}
        </article>
      `).join("")}
    </div>
  `;
}

function searchSkeletonHtml(count = 3) {
  return `
    <div class="searchSkeletonList" aria-hidden="true">
      ${Array.from({ length: count }, (_, index) => `
        <article class="chatSkeletonItem">
          ${skeletonLine("chatSkeletonAvatar")}
          ${skeletonLine("chatSkeletonName", `width:${50 + ((index * 13) % 20)}%`)}
          ${skeletonLine("chatSkeletonPreview", `width:${56 + ((index * 17) % 22)}%`)}
        </article>
      `).join("")}
    </div>
  `;
}

function messageSkeletonHtml(count = 8) {
  const widths = [310, 230, 360, 190, 330, 270, 220, 340];
  const heights = [58, 46, 72, 44, 220, 54, 68, 48];
  return `
    <div class="messageSkeletonList" aria-hidden="true">
      ${Array.from({ length: count }, (_, index) => {
        const direction = index % 3 === 1 ? "out" : "in";
        const isMedia = index === 4;
        return `
          <div class="messageSkeletonRow ${direction}">
            <div class="messageSkeletonBubble ${isMedia ? "mediaSkeletonBubble" : ""}" style="--skeleton-width:${widths[index % widths.length]}px;--skeleton-height:${heights[index % heights.length]}px"></div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function settingsSkeletonHtml(count = 5) {
  return `
    <div class="settingsSkeletonList" aria-hidden="true">
      ${Array.from({ length: count }, (_, index) => `
        <section class="settingsSkeletonCard">
          ${skeletonLine("settingsSkeletonTitle", `width:${38 + ((index * 11) % 22)}%`)}
          ${skeletonLine("settingsSkeletonText", `width:${58 + ((index * 9) % 26)}%`)}
        </section>
      `).join("")}
    </div>
  `;
}

function profileSkeletonHtml() {
  return `
    <div class="profileSkeletonBody" aria-hidden="true">
      <div class="profileSkeletonHeader">
        ${skeletonLine("profileSkeletonAvatar")}
        ${skeletonLine("profileSkeletonName")}
      </div>
      <section class="profileSkeletonCard">
        ${skeletonLine("profileSkeletonLine", "width:62%")}
        ${skeletonLine("profileSkeletonLine", "width:48%")}
        ${skeletonLine("profileSkeletonLine", "width:78%")}
      </section>
      <section class="profileSkeletonCard">
        ${skeletonLine("profileSkeletonLine", "width:44%")}
        ${skeletonLine("profileSkeletonLine", "width:72%")}
      </section>
    </div>
  `;
}

function hideDeleteConfirm() {
  pendingDeleteMessage = null;
  pendingDeleteMessages = [];
  deleteConfirmPanel.classList.add("hidden");
}

function hidePinConfirm() {
  pendingPinMessage = null;
  pinConfirmPanel.classList.add("hidden");
}

function showPinConfirm(message) {
  pendingPinMessage = message;
  pinConfirmPanel.querySelectorAll('input[name="pinScope"]').forEach((input) => {
    input.checked = input.value === "all";
  });
  pinConfirmPanel.classList.remove("hidden");
}

function isVoicePlaybackActive() {
  return [...els.messages.querySelectorAll("audio")].some((audio) => !audio.paused && !audio.ended);
}

function pauseMessagePolling() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

function resumeMessagePolling(refresh = true) {
  if (!state.token || state.timer) return;
  if (refresh) loadMessages();
  state.timer = setInterval(loadMessages, 3000);
}

function enablePollingFallback(refresh = true) {
  state.socketFallback = true;
  resumeMessagePolling(refresh);
}

function disablePollingFallback() {
  state.socketFallback = false;
  pauseMessagePolling();
}

function isChatSocketConnected() {
  return Boolean(state.socket?.connected && !state.socketFallback);
}

async function refreshMessagesIfSocketUnavailable(options = {}) {
  if (isChatSocketConnected()) return;
  await loadMessages(options);
}

function disconnectChatSocket() {
  state.socketManualClose = true;
  stopTyping();
  if (state.socket) {
    state.socket.disconnect();
    state.socket = null;
  }
}

function emitTyping(eventName) {
  const chat = state.chats.get(state.activeChatId);
  if (!state.socket?.connected || !chat?.conversationId) return;
  state.socket.emit(eventName, { conversation_id: chat.conversationId });
}

function sendTypingStarted() {
  const nowMs = Date.now();
  if (nowMs - lastTypingSentAt < TYPING_SEND_INTERVAL_MS) return;
  lastTypingSentAt = nowMs;
  emitTyping("chat:typing_started");
}

function scheduleTypingStop() {
  clearTimeout(typingStopTimer);
  typingStopTimer = setTimeout(() => {
    emitTyping("chat:typing_stopped");
    lastTypingSentAt = 0;
  }, TYPING_IDLE_MS);
}

function stopTyping() {
  clearTimeout(typingStopTimer);
  typingStopTimer = null;
  emitTyping("chat:typing_stopped");
  lastTypingSentAt = 0;
}

function connectChatSocket() {
  if (!state.token || state.socket?.connected) return;
  if (typeof io !== "function") {
    enablePollingFallback(true);
    return;
  }
  state.socketManualClose = false;
  state.socket = io({
    auth: { token: state.token },
    transports: ["websocket", "polling"],
    reconnection: true,
  });
  registerSocketHandlers(state.socket);
}

function registerSocketHandlers(socket) {
  socket.on("connect", () => {
    disablePollingFallback();
    setStatus(els.chatStatus, "");
  });
  socket.on("connect_error", () => {
    enablePollingFallback(true);
  });
  socket.on("disconnect", () => {
    if (!state.socketManualClose) {
      enablePollingFallback(true);
    }
  });
  socket.on("chat:message_created", ({ message }) => {
    if (!message) return;
    let nextMessage = message;
    const mutedChat = state.chats.get(message.peer_id)?.mutedAt;
    const shouldPlayNotification = message.direction === "in" && !mutedChat;
    const shouldReadImmediately = message.direction === "in" && message.peer_id === state.activeChatId && !message.read_at;
    if (shouldReadImmediately) {
      const optimisticReadAt = Math.floor(Date.now() / 1000);
      nextMessage = { ...message, read_at: optimisticReadAt };
      api("/api/messages/read", {
        method: "POST",
        body: JSON.stringify({ peer_id: message.peer_id }),
      }).then((result) => {
        if (!result.read_at) return;
        let updatedMessage = null;
        state.messages = state.messages.map((item) => (
          item.id === message.id ? (updatedMessage = { ...item, read_at: result.read_at }) : item
        ));
        renderChatList();
        if (updatedMessage && !patchMessageMeta(updatedMessage)) {
          renderActiveChatWhenUseful({ preserveScroll: true });
        }
      }).catch(() => {
        let updatedMessage = null;
        state.messages = state.messages.map((item) => (
          item.id === message.id ? (updatedMessage = { ...item, read_at: null }) : item
        ));
        renderChatList();
        if (updatedMessage && !patchMessageMeta(updatedMessage)) {
          renderActiveChatWhenUseful({ preserveScroll: true });
        }
      });
    }
    upsertSocketMessage(nextMessage, { stickToBottom: message.peer_id === state.activeChatId })
      .then(() => {
        if (shouldPlayNotification) playMessageNotification();
      })
      .catch((error) => {
        setStatus(els.chatStatus, error.message, true);
      });
  });
  socket.on("chat:message_updated", ({ message }) => {
    if (!message) return;
    upsertSocketMessage(message).catch((error) => {
      setStatus(els.chatStatus, error.message, true);
    });
  });
  socket.on("chat:message_deleted", (event) => {
    state.messages = state.messages.filter((message) => message.id !== event.message_id);
    selectedMessageIds.delete(event.message_id);
    if (!selectedMessageIds.size) selectionMode = false;
    renderSelectionPanel();
    refreshChatPreview(event.peer_id);
    renderChatList();
    renderActiveChatWhenUseful({ preserveScroll: true });
  });
  socket.on("chat:conversation_deleted", (event) => {
    removeChatLocally(event.peer_id, event.conversation_id);
    setStatus(els.chatStatus, "Чат удален у обоих");
  });
  socket.on("chat:reaction_changed", (event) => {
    let updatedMessage = null;
    state.messages = state.messages.map((message) => {
      if (message.id !== event.message_id) return message;
      const reactions = (message.reactions || []).filter((reaction) => reaction.user_id !== event.reaction?.user_id);
      if (!event.removed && event.reaction) {
        pendingReactionAnimationKeys.add(reactionAnimationKey(message.id, event.reaction));
        reactions.push(event.reaction);
      }
      updatedMessage = { ...message, reactions };
      return updatedMessage;
    });
    if (!updatedMessage || !patchMessageReactions(updatedMessage)) {
      renderActiveChatWhenUseful({ preserveScroll: true });
    }
  });
  socket.on("chat:messages_read", (event) => {
    const changedMessages = [];
    state.messages = state.messages.map((message) => {
      if (
        message.peer_id === event.peer_id
        && !message.read_at
        && (message.direction === "out" || event.reader_id === state.userId)
      ) {
        const updatedMessage = { ...message, read_at: event.read_at };
        changedMessages.push(updatedMessage);
        return updatedMessage;
      }
      return message;
    });
    renderChatList();
    if (!changedMessages.every((message) => patchMessageMeta(message))) {
      renderActiveChatWhenUseful({ preserveScroll: true });
    }
  });
  socket.on("chat:voice_listened", (event) => {
    state.messages = state.messages.map((message) => {
      if (message.id !== event.message_id) return message;
      return {
        ...message,
        voice_listened_by_me: event.listener_id === state.userId ? true : message.voice_listened_by_me,
        voice_listened_by_peer: event.listener_id === message.peer_id ? true : message.voice_listened_by_peer,
      };
    });
    renderActiveChatWhenUseful({ preserveScroll: true });
  });
  socket.on("chat:presence_changed", (event) => {
    const chat = state.chats.get(event.user_id);
    if (!chat) return;
    ensureChat(applyPublicProfileToChat({
      ...chat,
      presence: event.presence || chat.presence,
    }, event.public_profile || {}));
    renderChatList();
    renderActiveChatWhenUseful({ force: true, preserveScroll: true });
  });
  socket.on("chat:typing_started", (event) => {
    const chat = [...state.chats.values()].find((item) => item.conversationId === event.conversation_id || item.userId === event.user_id);
    if (!chat) return;
    state.typingPeers.set(chat.userId, Date.now() + TYPING_IDLE_MS);
    renderActiveChatWhenUseful({ force: true, preserveScroll: true });
    setTimeout(() => {
      const expiresAt = state.typingPeers.get(chat.userId) || 0;
      if (expiresAt <= Date.now()) {
        state.typingPeers.delete(chat.userId);
        renderActiveChatWhenUseful({ force: true, preserveScroll: true });
      }
    }, TYPING_IDLE_MS + 80);
  });
  socket.on("chat:typing_stopped", (event) => {
    const chat = [...state.chats.values()].find((item) => item.conversationId === event.conversation_id || item.userId === event.user_id);
    if (!chat) return;
    state.typingPeers.delete(chat.userId);
    renderActiveChatWhenUseful({ force: true, preserveScroll: true });
  });
}

function isMessagesNearBottom() {
  return els.messages.scrollHeight - els.messages.scrollTop - els.messages.clientHeight < 80;
}

function hasSelectionInsideMessages() {
  const selection = window.getSelection?.();
  if (!selection || selection.isCollapsed || !selection.toString().trim()) return false;
  const containsNode = (node) => node && (els.messages === node || els.messages.contains(node));
  return containsNode(selection.anchorNode) || containsNode(selection.focusNode);
}

function messageSignaturePayload(message) {
  const payload = message.payload || {};
  if (payload.type === "file") {
    return [
      payload.type,
      payload.text || "",
      payload.edited ? 1 : 0,
      payload.file?.id || "",
      payload.file?.name || "",
      payload.file?.size || 0,
      payload.file?.loadError ? 1 : 0,
      payload.upload?.status || "",
      payload.upload?.progress || 0,
    ].join("|");
  }
  if (payload.type === "voice") {
    return [payload.type, payload.voice?.duration || 0, payload.edited ? 1 : 0].join("|");
  }
  return [payload.type || "text", payload.text || "", payload.edited ? 1 : 0].join("|");
}

function activeChatRenderSignature() {
  const chatId = state.activeChatId || "";
  const messages = state.messages
    .filter((message) => message.peer_id === chatId)
    .map((message) => {
      const reactions = (message.reactions || [])
        .map((reaction) => `${reaction.user_id}:${reaction.reaction}:${reaction.created_at || ""}`)
        .sort()
        .join(",");
      return [
        message.id,
        message.created_at,
        message.read_at || "",
        message.deleted_at || "",
        messageSignaturePayload(message),
        message.voice_listened_by_me ? 1 : 0,
        message.voice_listened_by_peer ? 1 : 0,
        reactions,
      ].join("~");
    })
    .join(";");
  const pins = (state.pins || [])
    .filter((pin) => pin.peer_id === chatId || state.messages.some((message) => message.id === pin.message_id && message.peer_id === chatId))
    .map((pin) => `${pin.id}:${pin.message_id}:${pin.scope || ""}:${pin.created_at || ""}`)
    .sort()
    .join(";");
  const search = chatSearch.active
    ? `search:${chatSearch.query}:${chatSearch.period}:${chatSearch.dateFrom}:${chatSearch.dateTo}:${chatSearch.type}`
    : "";
  return `${chatId}::${messages}::${pins}::${search}`;
}

function renderActiveChatWhenUseful(options = {}) {
  const signature = activeChatRenderSignature();
  if (!options.force && signature === lastActiveChatRenderSignature) return;
  if (!options.force && hasSelectionInsideMessages()) {
    pendingActiveChatRender = true;
    return;
  }
  renderActiveChat(options);
}

async function markChatRead(peerId) {
  if (!peerId) return;
  const result = await api("/api/messages/read", {
    method: "POST",
    body: JSON.stringify({ peer_id: peerId }),
  });
  if (result.read_at) {
    state.messages = state.messages.map((message) => (
      message.peer_id === peerId && message.direction === "in" && !message.read_at
        ? { ...message, read_at: result.read_at }
        : message
    ));
    renderChatList();
  }
}

function reactionAnimationKey(messageId, reaction) {
  return `${messageId}:${reaction.user_id}:${reaction.reaction}`;
}

function animateReactionRemoval(messageId, reaction) {
  const reactionButton = [...els.messages.querySelectorAll("[data-message-reaction]")]
    .find((button) => button.dataset.messageId === messageId && button.dataset.messageReaction === reaction);
  if (!reactionButton) return Promise.resolve();
  const reactionGroup = reactionButton.closest(".messageReactions");
  const isLastReaction = reactionGroup?.querySelectorAll(".messageReaction").length <= 1;
  reactionButton.classList.add("removing");
  if (isLastReaction) {
    reactionGroup?.classList.add("removing");
  }
  return new Promise((resolve) => setTimeout(resolve, isLastReaction ? 320 : 240));
}

async function setMessageReaction(message, reaction) {
  const result = await api(`/api/messages/${message.id}/reaction`, {
    method: "POST",
    body: JSON.stringify({ reaction }),
  });
  if (result.removed) {
    await animateReactionRemoval(message.id, reaction);
  }
  if (!result.removed && result.reaction) {
    pendingReactionAnimationKeys.add(reactionAnimationKey(message.id, result.reaction));
  }
  state.messages = state.messages.map((item) => {
    if (item.id !== message.id) return item;
    const ownRemoved = (item.reactions || []).filter((entry) => entry.user_id !== state.userId);
    const reactions = result.removed ? ownRemoved : [...ownRemoved, result.reaction];
    return { ...item, reactions };
  });
  const updatedMessage = state.messages.find((item) => item.id === message.id);
  if (!updatedMessage || !patchMessageReactions(updatedMessage)) {
    renderActiveChat({ preserveScroll: true });
  }
}

function animateMessageRemoval(messageId) {
  const node = els.messages.querySelector(`[data-message-id="${messageId}"]`);
  if (!node) return Promise.resolve();
  node.classList.add("deleting");
  return new Promise((resolve) => setTimeout(resolve, 220));
}

function animateMessagesRemoval(messages) {
  let animated = false;
  messages.forEach((message) => {
    const node = els.messages.querySelector(`[data-message-id="${message.id}"]`);
    if (!node) return;
    animated = true;
    node.classList.add("deleting");
  });
  return new Promise((resolve) => setTimeout(resolve, animated ? 220 : 0));
}

async function deleteSingleMessageWithAnimation(message, deleteScope) {
  await animateMessageRemoval(message.id);
  await api(`/api/messages/${message.id}`, {
    method: "DELETE",
    body: JSON.stringify({ scope: deleteScope }),
  });
  state.messages = state.messages.filter((item) => item.id !== message.id);
  refreshChatPreview(message.peer_id);
}

async function deleteMultipleMessagesWithAnimation(messages, deleteScope) {
  await animateMessagesRemoval(messages);
  await Promise.all(messages.map((message) => api(`/api/messages/${message.id}`, {
    method: "DELETE",
    body: JSON.stringify({ scope: deleteScope }),
  })));
  const deletedIds = new Set(messages.map((message) => message.id));
  const affectedPeers = new Set(messages.map((message) => message.peer_id));
  state.messages = state.messages.filter((item) => !deletedIds.has(item.id));
  affectedPeers.forEach((peerId) => refreshChatPreview(peerId));
}

function messagePreviewText(message) {
  if (!message?.payload) return "";
  return chatPreviewText(message.payload);
}

function reactionAvatar(reaction, message) {
  if (reaction.user_id === state.userId) return state.profile?.avatar;
  const chat = state.chats.get(message.peer_id);
  if (message.direction === "in" && message.payload?.senderAvatar) return message.payload.senderAvatar;
  return chat?.avatar || null;
}

function renderMessageReactions(message) {
  if (!message.reactions?.length) return "";
  let hasNewReaction = false;
  const reactionsHtml = message.reactions.map((reaction) => {
    const key = reactionAnimationKey(message.id, reaction);
    const animate = pendingReactionAnimationKeys.delete(key);
    hasNewReaction = hasNewReaction || animate;
    return `
      <button class="messageReaction${animate ? " new" : ""}" type="button" data-message-reaction="${escapeHtml(reaction.reaction)}" data-message-id="${message.id}" ${reaction.user_id === state.userId ? "" : "disabled"}>
        <span class="reactionEmoji">${escapeHtml(reaction.reaction)}</span>
        ${avatarHtml(reactionAvatar(reaction, message), "reactionAvatar")}
      </button>
    `;
  }).join("");
  return `
    <div class="messageReactions${hasNewReaction ? " new" : ""}">
      ${reactionsHtml}
    </div>
  `;
}

function createMessageMeta(message) {
  const meta = document.createElement("time");
  meta.className = "messageMeta";
  meta.innerHTML = `<span>${timeOnly(message.created_at)}${message.payload.edited ? " · изменено" : ""}</span>${readReceiptHtml(message)}`;
  return meta;
}

function patchMessageMeta(message) {
  if (message.peer_id !== state.activeChatId) return false;
  const meta = els.messages.querySelector(`[data-message-id="${CSS.escape(String(message.id))}"] .messageMeta`);
  if (!meta) return false;
  meta.replaceWith(createMessageMeta(message));
  lastActiveChatRenderSignature = activeChatRenderSignature();
  pendingActiveChatRender = false;
  return true;
}

function createMessageReactions(message) {
  const html = renderMessageReactions(message);
  if (!html) return null;
  const template = document.createElement("template");
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

function patchMessageReactions(message) {
  if (message.peer_id !== state.activeChatId) return false;
  const bubble = els.messages.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`);
  const messageMain = bubble?.querySelector(".messageMain");
  if (!bubble || !messageMain) return false;

  const wasNearBottom = isMessagesNearBottom();
  const previousScrollHeight = els.messages.scrollHeight;
  const previousBubbleTop = bubble.getBoundingClientRect().top;
  const previousMessagesTop = els.messages.getBoundingClientRect().top;
  const meta = messageMain.querySelector(".messageMeta") || createMessageMeta(message);
  const existingBottom = messageMain.querySelector(".messageBottom");
  const reactions = createMessageReactions(message);
  const isMedia = bubble.classList.contains("bubble--media");

  if (reactions) {
    const bottom = document.createElement("div");
    bottom.className = "messageBottom";
    bottom.append(reactions);
    if (isMedia) {
      messageMain.append(meta, bottom);
    } else {
      messageMain.classList.add("messageMain--with-reactions");
      bottom.append(meta);
      messageMain.append(bottom);
    }
  } else {
    messageMain.classList.remove("messageMain--with-reactions");
    messageMain.append(meta);
  }
  existingBottom?.remove();

  const heightDelta = els.messages.scrollHeight - previousScrollHeight;
  if (wasNearBottom) {
    els.messages.scrollTop = els.messages.scrollHeight;
  } else if (previousBubbleTop < previousMessagesTop && heightDelta) {
    els.messages.scrollTop += heightDelta;
  }
  lastActiveChatRenderSignature = activeChatRenderSignature();
  pendingActiveChatRender = false;
  return true;
}

function pinnedPreview(message) {
  if (!message?.payload) return { text: "", muted: true };
  if (message.payload.type === "voice") {
    return { text: "Голосовое сообщение", muted: true };
  }
  if (message.payload.type === "file") {
    if (message.payload.text) return { text: message.payload.text, muted: false };
    if (isImageFile(message.payload.file)) return { text: "Изображение", muted: true };
    if (isVideoFile(message.payload.file)) return { text: "Видео", muted: true };
    return { text: "Файл", muted: true };
  }
  return { text: message.payload.text || "", muted: false };
}

function clippedPinnedText(message, limit = 42) {
  const preview = pinnedPreview(message).text || "Сообщение";
  return preview.length > limit ? `${preview.slice(0, limit).trim()}...` : preview;
}

function pinAuthorName(pin) {
  if (pin.pinned_by === state.userId) return displayName();
  const chat = state.chats.get(pin.peer_id);
  return chatTitle(chat) || "Собеседник";
}

function pinsForMessage(message) {
  if (!message) return [];
  return state.pins.filter((pin) => pin.peer_id === message.peer_id && pin.message_id === message.id);
}

async function savePinnedMessage(message, scope) {
  const result = await api(`/api/messages/${message.id}/pin`, {
    method: "POST",
    body: JSON.stringify({ scope }),
  });
  if (!state.pins.some((pin) => pin.id === result.pin.id)) {
    state.pins = [...state.pins, { ...result.pin, peer_id: message.peer_id }];
  }
  renderPinnedPanel();
  renderActiveChat({ preserveScroll: true });
}

async function removePinnedMessage(pinId) {
  await api(`/api/pins/${pinId}`, { method: "DELETE" });
  state.pins = state.pins.filter((pin) => pin.id !== pinId);
  renderPinnedPanel();
  renderActiveChat({ preserveScroll: true });
}

async function removePinsForMessage(message) {
  const pins = pinsForMessage(message);
  for (const pin of pins) {
    await api(`/api/pins/${pin.id}`, { method: "DELETE" });
  }
  state.pins = state.pins.filter((pin) => !(pin.peer_id === message.peer_id && pin.message_id === message.id));
  renderPinnedPanel();
  renderActiveChat({ preserveScroll: true });
}

function startForwardSelectedMessages() {
  pendingForwardMessages = selectedMessages();
  if (!pendingForwardMessages.length) return;
  clearMessageSelection();
  setStatus(els.chatStatus, `Выберите чат для пересылки (${pendingForwardMessages.length})`);
}

async function forwardPendingMessagesToChat(chat) {
  if (!pendingForwardMessages.length || !chat) return false;
  const targetChat = await ensureDirectConversation(chat);
  const messages = [...pendingForwardMessages];
  pendingForwardMessages = [];
  setStatus(els.chatStatus, "Пересылаю выбранные сообщения...");
  for (const message of messages) {
    const payload = message.payload || {};
    const base = {
      ...publicOwnProfileFields(),
      recipientUsername: targetChat.username,
      recipientName: targetChat.displayName,
    };
    if (payload.type === "voice" && payload.voice?.dataUrl) {
      await sendEncryptedMessage(targetChat, {
        type: "voice",
        voice: payload.voice,
        ...base,
      });
    } else if (payload.type === "file" && fileDisplayUrl(payload.file)) {
      await sendEncryptedFile(targetChat, {
        type: "file",
        text: payload.text || "",
        ...base,
      }, payload.file);
    } else {
      await sendEncryptedMessage(targetChat, {
        text: messagePreviewText(message),
        ...base,
      });
    }
  }
  await refreshMessagesIfSocketUnavailable({ preserveScroll: false, stickToBottom: true });
  setStatus(els.chatStatus, messages.length === 1 ? "Сообщение переслано" : `Переслано сообщений: ${messages.length}`);
  return true;
}

function renderPinnedPanel() {
  const chat = state.chats.get(state.activeChatId);
  if (!chat) {
    previousPinnedCount = 0;
    pinnedPanel.classList.add("hidden");
    pinnedPanel.innerHTML = "";
    renderSelectionPanel();
    return;
  }

  const chatPins = state.pins.filter((item) => item.peer_id === chat.userId);
  const pin = [...chatPins].sort((a, b) => a.created_at - b.created_at).at(-1);
  const message = state.messages.find((item) => item.id === pin?.message_id && item.peer_id === chat.userId);
  if (!message) {
    previousPinnedCount = 0;
    pinnedPanel.classList.add("hidden");
    pinnedPanel.innerHTML = "";
    renderSelectionPanel();
    return;
  }

  const preview = pinnedPreview(message);
  const shouldAnimate = chatPins.length > previousPinnedCount;
  const segmentCount = Math.min(chatPins.length, 4);
  pinnedPanel.classList.remove("hidden");
  pinnedPanel.classList.toggle("pinAppearing", shouldAnimate);
  pinnedPanel.dataset.messageId = message.id;
  pinnedPanel.dataset.pinId = pin.id;
  pinnedPanel.classList.toggle("hasMultiple", chatPins.length > 1);
  pinnedPanel.innerHTML = `
    <span class="pinnedStripe ${shouldAnimate ? "animateSegments" : ""}">${Array.from({ length: segmentCount }, () => "<i></i>").join("")}</span>
    <span class="pinnedIcon"><i class="fa-solid fa-thumbtack"></i></span>
    <span class="pinnedText">
      <strong>Закрепленное сообщение${chatPins.length > 1 ? ` ${chatPins.length}` : ""}</strong>
      <span class="${preview.muted ? "muted" : ""}">${escapeHtml(preview.text || "Сообщение")}</span>
    </span>
    ${chatPins.length > 1
      ? '<button class="pinnedListButton" type="button" title="Все закрепленные сообщения"><i class="fa-solid fa-list"></i></button>'
      : '<button class="pinnedClose" type="button" title="Убрать закреп"><i class="fa-solid fa-xmark"></i></button>'}
  `;
  previousPinnedCount = chatPins.length;
  if (shouldAnimate) {
    window.setTimeout(() => pinnedPanel.classList.remove("pinAppearing"), 420);
  }
  renderSelectionPanel();
}

function jumpToMessage(messageId, highlightClass = "pinnedTarget", highlightDuration = 1000) {
  if (!messageId) return;
  const bubble = els.messages.querySelector(`[data-message-id="${messageId}"]`);
  if (!bubble) return;
  const messagesRect = els.messages.getBoundingClientRect();
  const bubbleRect = bubble.getBoundingClientRect();
  const isVisible = bubbleRect.top >= messagesRect.top + 24 && bubbleRect.bottom <= messagesRect.bottom - 24;
  if (!isVisible) {
    const targetTop = els.messages.scrollTop + bubbleRect.top - messagesRect.top - (els.messages.clientHeight / 2) + (bubbleRect.height / 2);
    els.messages.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
  }
  bubble.classList.remove(highlightClass);
  window.setTimeout(() => {
    bubble.classList.add(highlightClass);
    if (highlightDuration > 0) {
      setTimeout(() => bubble.classList.remove(highlightClass), highlightDuration);
    }
  }, isVisible ? 120 : 420);
}

function jumpToPinnedMessage() {
  jumpToMessage(pinnedPanel.dataset.messageId);
}

function openPinnedList() {
  const chat = state.chats.get(state.activeChatId);
  if (!chat) return;
  const chatPins = state.pins
    .filter((pin) => pin.peer_id === chat.userId)
    .sort((a, b) => b.created_at - a.created_at);

  pinnedList.innerHTML = "";
  if (!chatPins.length) {
    pinnedList.innerHTML = '<div class="emptyPinnedList"><i class="fa-solid fa-thumbtack"></i><strong>Закрепов пока нет</strong></div>';
  } else {
    for (const pin of chatPins) {
      const message = state.messages.find((item) => item.id === pin.message_id && item.peer_id === chat.userId);
      if (!message) continue;
      const preview = pinnedPreview(message);
      const item = document.createElement("button");
      item.type = "button";
      item.className = "pinnedListItem";
      item.dataset.messageId = message.id;
      item.dataset.pinId = pin.id;
      item.innerHTML = `
        <span class="pinnedListIcon"><i class="fa-solid fa-thumbtack"></i></span>
        <span class="pinnedListText">
          <strong>${escapeHtml(pinAuthorName(pin))}</strong>
          <span class="${preview.muted ? "muted" : ""}">${escapeHtml(preview.text || "Сообщение")}</span>
        </span>
        <time>${timeOnly(pin.created_at)}</time>
        <span class="pinnedListRemove" title="Убрать закреп"><i class="fa-solid fa-xmark"></i></span>
      `;
      pinnedList.append(item);
    }
  }
  pinnedListPanel.classList.remove("closing", "hidden");
}

function closePinnedList() {
  if (pinnedListPanel.classList.contains("hidden")) return;
  pinnedListPanel.classList.add("closing");
  window.setTimeout(() => {
    pinnedListPanel.classList.add("hidden");
    pinnedListPanel.classList.remove("closing");
  }, 220);
}

function closePinnedListAndJump(messageId) {
  closePinnedList();
  window.setTimeout(() => jumpToMessage(messageId), 170);
}

function closePinnedListImmediately() {
  pinnedListPanel.classList.add("hidden");
  pinnedListPanel.classList.remove("closing");
}

function messageAuthorName(message) {
  if (!message) return "";
  if (message.direction === "out") return "Вы";
  return message.payload?.senderName || "Собеседник";
}

function replyPayload(message) {
  if (!message) return null;
  return {
    messageId: message.id,
    author: messageAuthorName(message),
    preview: messagePreviewText(message),
  };
}

function startReplyMessage(message) {
  replyingMessage = message;
  editingMessage = null;
  els.messageText.focus();
  showComposerNotice(`
    <div class="replyComposerPreview">
      <strong>Ответ ${escapeHtml(messageAuthorName(message))}</strong>
      <p>${escapeHtml(messagePreviewText(message))}</p>
    </div>
    <button type="button" data-action="cancel-reply" title="Отмена"><i class="fa-solid fa-xmark"></i></button>
  `);
}

function startEditMessage(message) {
  editingMessage = message;
  replyingMessage = null;
  els.messageText.value = message.payload?.text || "";
  resizeMessageInput();
  els.messageText.focus();
  showComposerNotice(`
    <div>
      <strong>Изменение сообщения</strong>
      <p>${escapeHtml(message.payload?.text || "")}</p>
    </div>
    <button type="button" data-action="cancel-edit"><i class="fa-solid fa-xmark"></i></button>
  `);
}

function showDeleteConfirm(message) {
  pendingDeleteMessage = message;
  pendingDeleteMessages = message ? [message] : [];
  deleteConfirmText.querySelector("strong").textContent = "Удаление сообщения";
  deleteConfirmText.querySelector("p").textContent = "Вы точно хотите удалить 1 сообщение?";
  deleteConfirmPanel.querySelector('input[name="deleteScope"][value="all"]').checked = true;
  deleteConfirmPanel.classList.remove("hidden");
}

function showDeleteSelectedConfirm() {
  const messages = selectedMessages();
  if (!messages.length) return;
  pendingDeleteMessage = null;
  pendingDeleteMessages = messages;
  deleteConfirmText.querySelector("strong").textContent = "Удаление сообщений";
  deleteConfirmText.querySelector("p").textContent = `Вы точно хотите удалить ${messages.length} сообщений?`;
  deleteConfirmPanel.querySelector('input[name="deleteScope"][value="all"]').checked = true;
  deleteConfirmPanel.classList.remove("hidden");
}

function timeOnly(ts) {
  return new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(new Date(ts * 1000));
}

function dayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function dayOnly(date) {
  const now = new Date();
  const options = date.getFullYear() === now.getFullYear()
    ? { day: "numeric", month: "long" }
    : { day: "numeric", month: "long", year: "numeric" };
  return new Intl.DateTimeFormat("ru-RU", options).format(date);
}

function relativeLastSeen(secondsAgo) {
  if (secondsAgo < 60) return "только что";
  const minutes = Math.floor(secondsAgo / 60);
  if (minutes < 60) return `${minutes} мин назад`;
  const hours = Math.floor(minutes / 60);
  return `${hours} ч назад`;
}

function formatDuration(seconds) {
  const value = Math.max(0, Math.floor(seconds));
  const minutes = String(Math.floor(value / 60)).padStart(2, "0");
  const rest = String(value % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

function isImageFile(file) {
  if (!file) return false;
  const mimeType = file.mimeType || file.type || "";
  const name = file.name || "";
  return mimeType.startsWith("image/") || /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(name);
}

function isVideoFile(file) {
  if (!file) return false;
  const mimeType = file.mimeType || file.type || "";
  const name = file.name || "";
  return mimeType.startsWith("video/") || /\.(3g2|3gp|3gp2|3gpp|asf|avi|divx|dv|f4v|flv|m1v|m2t|m2ts|m2v|m4v|mjpeg|mjpg|mkv|mod|mov|mp4|mpe|mpeg|mpg|mts|mxf|ogm|ogv|qt|rm|rmvb|ts|vob|webm|wmv)$/i.test(name);
}

function chatPreviewText(payload) {
  if (!payload) return "";
  if (payload.type === "voice") return "Голосовое сообщение";
  if (payload.type === "file") {
    if (isImageFile(payload.file)) return "Изображение";
    if (isVideoFile(payload.file)) return "Видео";
    return "Файл";
  }
  return String(payload.text || "").trim();
}

function extractLinks(text) {
  return [...String(text || "").matchAll(/https?:\/\/[^\s<>"']+/gi)].map((match) => match[0].replace(/[),.;!?]+$/, ""));
}

function fileMessageLabel(file, caption = "") {
  if (caption) return caption;
  if (isImageFile(file)) return "Изображение";
  if (isVideoFile(file)) return "Видео";
  return "Файл";
}

function mediaAspectRatioStyle(file) {
  const width = Number(file?.width);
  const height = Number(file?.height);
  if (width > 0 && height > 0) {
    return `style="--media-aspect-ratio:${width} / ${height}"`;
  }
  return `style="--media-aspect-ratio:${isVideoFile(file) ? "16 / 9" : "4 / 3"}"`;
}

function readReceiptHtml(message) {
  if (message.direction !== "out") return "";
  const isRead = Boolean(message.read_at);
  const previousState = readReceiptStates.get(message.id);
  const shouldAnimate = isRead && previousState === "sent";
  if (isRead) {
    readReceiptStates.set(message.id, "read");
  } else if (!previousState) {
    readReceiptStates.set(message.id, "sent");
  }
  const stableRead = isRead || previousState === "read";
  return `
    <span class="readReceipt ${stableRead ? "read" : ""} ${shouldAnimate ? "justRead" : ""}" title="${stableRead ? "Прочитано" : "Отправлено"}" aria-label="${stableRead ? "Прочитано" : "Отправлено"}">
      <span class="checkMark checkFirst"></span>
      <span class="checkMark checkSecond"></span>
    </span>
  `;
}

function chatListReadReceiptHtml(message) {
  if (message?.direction !== "out") return "";
  const isRead = Boolean(message.read_at);
  return `
    <span class="readReceipt ${isRead ? "read" : ""}" aria-label="${isRead ? "Прочитано" : "Отправлено"}">
      <span class="checkMark checkFirst"></span>
      <span class="checkMark checkSecond"></span>
    </span>
  `;
}

function voiceWaveformHtml(waveform = 1) {
  if (Array.isArray(waveform)) {
    const bars = normalizeVoiceWaveform(waveform);
    return bars.map((height) => `<span style="height:${Math.round(height)}px"></span>`).join("");
  }
  const bars = [];
  for (let index = 0; index < VOICE_WAVEFORM_BARS; index += 1) {
    const height = 8 + ((index * 17 + seed * 11) % 22);
    bars.push(`<span style="height:${height}px"></span>`);
  }
  return bars.join("");
}

function normalizeVoiceWaveform(waveform) {
  const values = waveform.map((value) => Math.max(5, Math.min(32, Number(value) || 5)));
  if (values.length === VOICE_WAVEFORM_BARS) return values;
  if (values.length > VOICE_WAVEFORM_BARS) return values.slice(values.length - VOICE_WAVEFORM_BARS);
  return [...Array(VOICE_WAVEFORM_BARS - values.length).fill(5), ...values];
}

function voiceLevelFromSamples(samples, start = 0, end = samples.length) {
  const length = Math.max(1, end - start);
  let sum = 0;
  for (let index = start; index < end; index += 1) {
    const sample = samples[index] || 0;
    sum += sample * sample;
  }
  const rms = Math.sqrt(sum / length);
  const normalized = Math.max(0, Math.min(1, Math.pow(rms * 8, 0.72)));
  return 5 + normalized * 27;
}

function pushVoiceWaveformLevel(samples) {
  voiceWaveformLevels.push(voiceLevelFromSamples(samples));
  if (voiceWaveformLevels.length > VOICE_WAVEFORM_BARS) {
    voiceWaveformLevels = voiceWaveformLevels.slice(-VOICE_WAVEFORM_BARS);
  }
}

function samplesToVoiceWaveform(samples) {
  if (!samples.length) return Array(VOICE_WAVEFORM_BARS).fill(5);
  const bars = [];
  for (let index = 0; index < VOICE_WAVEFORM_BARS; index += 1) {
    const start = Math.floor((samples.length * index) / VOICE_WAVEFORM_BARS);
    const end = Math.floor((samples.length * (index + 1)) / VOICE_WAVEFORM_BARS);
    bars.push(voiceLevelFromSamples(samples, start, end));
  }
  return bars;
}

function shouldShowVoiceUnlistenedDot(message) {
  if (message.direction === "out") return !message.voice_listened_by_peer;
  return !message.voice_listened_by_me;
}

async function markVoiceListened(message) {
  if (!message?.id || message.voice_listened_by_me) return;
  await api(`/api/messages/${message.id}/voice-listened`, { method: "POST" });
  state.messages = state.messages.map((item) => (
    item.id === message.id ? { ...item, voice_listened_by_me: true } : item
  ));
}

function updateVoicePlaybackProgress(content, audio) {
  const bars = [...content.querySelectorAll(".voiceWaveform span")];
  const duration = audio.duration || Number(content.dataset.voiceDuration) || 0;
  const progress = duration > 0 ? Math.max(0, Math.min(1, audio.currentTime / duration)) : 0;
  const activeCount = Math.floor(progress * bars.length);
  bars.forEach((bar, index) => {
    bar.classList.toggle("played", index < activeCount);
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(reader.error || new Error("File read failed")));
    reader.readAsDataURL(file);
  });
}

async function objectUrlToDataUrl(objectUrl) {
  const response = await fetch(objectUrl);
  if (!response.ok) throw new Error("File read failed");
  return fileToDataUrl(await response.blob());
}

async function fileForEncryption(file) {
  if (file?.dataUrl) return file;
  if (!file?.objectUrl) throw new Error("Не удалось прочитать файл для шифрования");
  return { ...file, dataUrl: await objectUrlToDataUrl(file.objectUrl) };
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(reader.error || new Error("Audio read failed")));
    reader.readAsDataURL(blob);
  });
}

function mediaDimensionsFromUrl(file) {
  const sourceUrl = fileDisplayUrl(file);
  if (!sourceUrl || (!isImageFile(file) && !isVideoFile(file))) {
    return Promise.resolve({});
  }
  return new Promise((resolve) => {
    if (isVideoFile(file)) {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;
      video.onloadedmetadata = () => resolve({
        width: video.videoWidth || null,
        height: video.videoHeight || null,
      });
      video.onerror = () => resolve({});
      video.src = sourceUrl;
      return;
    }
    const image = new Image();
    image.onload = () => resolve({
      width: image.naturalWidth || null,
      height: image.naturalHeight || null,
    });
    image.onerror = () => resolve({});
    image.src = sourceUrl;
  });
}

function mergeVoiceSamples(chunks) {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function encodeWav(samples, sampleRate) {
  const bytesPerSample = 2;
  const blockAlign = bytesPerSample;
  const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample);
  const view = new DataView(buffer);

  function writeString(offset, value) {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  }

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * bytesPerSample, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * bytesPerSample, true);

  let offset = 44;
  for (const sample of samples) {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += bytesPerSample;
  }

  return new Blob([view], { type: "audio/wav" });
}

function presenceInfo(presence) {
  if (presence?.online) {
    return { text: "в сети", online: true };
  }
  if (presence?.last_seen) {
    const seenAt = new Date(presence.last_seen * 1000);
    const now = new Date();
    const secondsAgo = Math.max(0, Math.floor((now - seenAt) / 1000));
    const fiveHours = 5 * 60 * 60;
    const todayStart = dayStart(now);
    const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
    const seenDayStart = dayStart(seenAt);

    if (secondsAgo < fiveHours) {
      return { text: `был в сети ${relativeLastSeen(secondsAgo)}`, online: false };
    }
    if (seenDayStart === todayStart) {
      return { text: `был в сети в ${timeOnly(presence.last_seen)}`, online: false };
    }
    if (seenDayStart === yesterdayStart) {
      return { text: `был вчера в ${timeOnly(presence.last_seen)}`, online: false };
    }
    return { text: `был в сети ${dayOnly(seenAt)}`, online: false };
  }
  return { text: "был в сети недавно", online: false };
}

function avatarShapeClass(shape) {
  return shape === "rounded" ? "avatarRounded" : "";
}

function applyAvatar(el, avatar, shape = "circle") {
  el.style.backgroundImage = "";
  el.style.background = "";
  el.classList.toggle("avatarRounded", shape === "rounded");
  if (avatar?.type === "photo" && avatar.dataUrl) {
    el.style.backgroundImage = `url("${avatar.dataUrl}")`;
    return;
  }
  const colors = avatar?.colors || AVATAR_GRADIENTS[0];
  el.style.background = `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`;
}

function avatarHtml(avatar, className = "", shape = "circle", presenceMode = null) {
  const classes = `avatar ${className} ${avatarShapeClass(shape)}`.trim();
  const status = presenceMode ? `<span class="avatarStatusDot ${presenceMode === "dnd" ? "dnd" : ""}"></span>` : "";
  if (avatar?.type === "photo" && avatar.dataUrl) {
    return `<span class="avatarWrap ${status ? "withStatus" : ""}"><span class="${classes}" style="background-image:url('${avatar.dataUrl.replaceAll("'", "%27")}')"></span>${status}</span>`;
  }
  const colors = avatar?.colors || AVATAR_GRADIENTS[0];
  return `<span class="avatarWrap ${status ? "withStatus" : ""}"><span class="${classes}" style="background:linear-gradient(135deg, ${colors[0]}, ${colors[1]})"></span>${status}</span>`;
}

function ensureChat(chat) {
  if (!chat?.userId) return;
  const existing = state.chats.get(chat.userId) || {};
  const next = { ...existing };
  Object.entries(chat).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      next[key] = value;
    }
  });
  state.chats.set(chat.userId, next);
}

function refreshChatPreview(peerId) {
  const chat = state.chats.get(peerId);
  if (!chat) return;
  const latest = state.messages
    .filter((message) => message.peer_id === peerId)
    .sort((a, b) => b.created_at - a.created_at)[0];
  if (!latest) {
    state.chats.set(peerId, { ...chat, lastText: "", lastAt: 0 });
    return;
  }
  const payload = latest.payload || {};
  ensureChat({
    userId: peerId,
    lastText: chatPreviewText(payload),
    lastAt: latest.created_at,
  });
}

function applyChatSettings(settings = []) {
  settings.forEach((setting) => {
    const chat = state.chats.get(setting.peer_id);
    if (!chat) return;
    state.chats.set(setting.peer_id, {
      ...chat,
      hiddenAt: setting.hidden_at || null,
      pinnedAt: setting.pinned_at || null,
      mutedAt: setting.muted_at || null,
    });
  });
}

function removeChatLocally(peerId, conversationId = null) {
  const targetPeerId = peerId || [...state.chats.values()].find((chat) => chat.conversationId === conversationId)?.userId;
  if (!targetPeerId) return;
  state.chats.delete(targetPeerId);
  state.messagePages.delete(targetPeerId);
  state.messages = state.messages.filter((message) => message.peer_id !== targetPeerId && message.conversation_id !== conversationId);
  state.pins = state.pins.filter((pin) => pin.peer_id !== targetPeerId && pin.conversation_id !== conversationId);
  if (state.activeChatId === targetPeerId) {
    closeChatSearch({ render: false });
    state.activeChatId = null;
    selectionMode = false;
    selectedMessageIds.clear();
    clearComposerMode();
  }
  renderChatList();
  renderPinnedPanel();
  renderActiveChat({ preserveScroll: false });
}

async function setChatPinned(chat, pinned) {
  if (!chat?.conversationId) return;
  const result = await api(`/api/conversations/${chat.conversationId}/settings`, {
    method: "POST",
    body: JSON.stringify({ pinned }),
  });
  const existing = state.chats.get(chat.userId);
  if (existing) {
    state.chats.set(chat.userId, {
      ...existing,
      pinnedAt: result.pinned_at || null,
    });
  }
  renderChatList();
}

async function setChatMuted(chat, muted) {
  if (!chat?.conversationId) return;
  const result = await api(`/api/conversations/${chat.conversationId}/settings`, {
    method: "POST",
    body: JSON.stringify({ muted }),
  });
  const existing = state.chats.get(chat.userId);
  if (existing) {
    state.chats.set(chat.userId, {
      ...existing,
      mutedAt: result.muted_at || null,
    });
  }
  renderChatList();
}

async function deleteChat(chat, scope) {
  if (!chat?.conversationId) return;
  await api(`/api/conversations/${chat.conversationId}`, {
    method: "DELETE",
    body: JSON.stringify({ scope }),
  });
  removeChatLocally(chat.userId, chat.conversationId);
}

function unreadCountForChat(peerId) {
  return state.messages.filter((message) => (
    message.peer_id === peerId && message.direction === "in" && !message.read_at
  )).length;
}

function chatSearchLabelForMessage(message) {
  const payload = message.payload || {};
  if (payload.type === "voice") return "голосовое voice audio";
  if (payload.type === "file") {
    const file = payload.file || {};
    const labels = ["файл file attachment", file.name || "", file.mimeType || "", payload.text || ""];
    if (isImageFile(file)) labels.push("изображение картинка фото image photo");
    if (isVideoFile(file)) labels.push("видео video");
    return labels.join(" ");
  }
  return payload.text || "";
}

function messageHasSearchLink(message) {
  return /(?:https?:\/\/|www\.)\S+/i.test(chatSearchLabelForMessage(message));
}

function messageMatchesChatSearchType(message) {
  const payload = message.payload || {};
  const file = payload.file || {};
  const isMedia = payload.type === "file" && (isImageFile(file) || isVideoFile(file));
  if (chatSearch.type === "media") return isMedia;
  if (chatSearch.type === "files") return payload.type === "file" && !isMedia;
  if (chatSearch.type === "links") return messageHasSearchLink(message);
  if (chatSearch.type === "voice") return payload.type === "voice";
  return true;
}

function messageTimestampMs(value) {
  const timestamp = Number(value) || 0;
  // The API stores timestamps in seconds, while optimistic client messages use milliseconds.
  return timestamp > 0 && timestamp < 100_000_000_000 ? timestamp * 1000 : timestamp;
}

function messageMatchesChatSearchPeriod(message) {
  if (chatSearch.period === "all") return true;
  const createdAt = messageTimestampMs(message.created_at);
  if (!createdAt) return false;
  const now = new Date();
  if (chatSearch.period === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return createdAt >= start;
  }
  if (chatSearch.period === "week") return createdAt >= Date.now() - 7 * 24 * 60 * 60 * 1000;
  if (chatSearch.period === "month") return createdAt >= Date.now() - 30 * 24 * 60 * 60 * 1000;
  if (chatSearch.period === "custom") {
    const from = chatSearch.dateFrom ? new Date(`${chatSearch.dateFrom}T00:00:00`).getTime() : 0;
    const to = chatSearch.dateTo ? new Date(`${chatSearch.dateTo}T23:59:59.999`).getTime() : Infinity;
    return createdAt >= from && createdAt <= to;
  }
  return true;
}

function hasChatSearchCriteria() {
  return Boolean(
    chatSearch.query.trim()
    || chatSearch.type !== "all"
    || chatSearch.period !== "all",
  );
}

function getChatSearchMatches(messages) {
  if (!chatSearch.active || !hasChatSearchCriteria()) return [];
  const query = chatSearch.query.trim().toLowerCase();
  return messages
    .filter((message) => (
      (!query || chatSearchLabelForMessage(message).toLowerCase().includes(query))
      && messageMatchesChatSearchType(message)
      && messageMatchesChatSearchPeriod(message)
    ))
    .sort((a, b) => b.created_at - a.created_at);
}

function syncChatSearchResult(matches) {
  const index = matches.findIndex((message) => message.id === chatSearch.currentMessageId);
  if (index >= 0) return index;
  chatSearch.currentMessageId = matches[0]?.id || null;
  return matches.length ? 0 : -1;
}

function updateChatSearchPanel(total, matches) {
  chatSearchPanel.classList.toggle("hidden", !chatSearch.active);
  els.chat?.classList.toggle("chatSearchMode", chatSearch.active);
  els.messageForm.classList.toggle("hidden", chatSearch.active);
  chatSearchFiltersPopover.classList.toggle("hidden", !chatSearch.filtersOpen);
  chatSearchFilterButton.classList.toggle(
    "active",
    chatSearch.type !== "all" || chatSearch.period !== "all",
  );
  if (chatSearch.active) {
    attachmentDraftPanel.classList.add("hidden");
    const index = syncChatSearchResult(matches);
    chatSearchCounter.textContent = hasChatSearchCriteria()
      ? (matches.length ? `${index + 1} из ${matches.length}` : "Ничего не найдено")
      : `Сообщений: ${total}`;
    chatSearchPreviousButton.disabled = index <= 0;
    chatSearchNextButton.disabled = index < 0 || index >= matches.length - 1;
  } else {
    renderAttachmentDrafts();
  }
}

function openChatSearch() {
  if (!state.activeChatId) return;
  chatSearch.active = true;
  chatSearch.query = "";
  chatSearch.filtersOpen = false;
  chatSearch.currentMessageId = null;
  chatSearchInput.value = "";
  renderActiveChat({ preserveScroll: true });
  requestAnimationFrame(() => chatSearchInput.focus());
}

function closeChatSearch(options = {}) {
  const wasActive = chatSearch.active;
  chatSearch.active = false;
  chatSearch.query = "";
  chatSearch.filtersOpen = false;
  chatSearch.currentMessageId = null;
  chatSearchInput.value = "";
  chatSearchPanel.classList.add("hidden");
  chatSearchFiltersPopover.classList.add("hidden");
  els.chat?.classList.remove("chatSearchMode");
  els.messageForm.classList.remove("hidden");
  renderAttachmentDrafts();
  if (wasActive && options.render !== false) {
    renderActiveChat({ preserveScroll: true });
  }
}

function toggleChatSearchFilters() {
  if (!chatSearch.active) return;
  chatSearch.filtersOpen = !chatSearch.filtersOpen;
  if (chatSearch.filtersOpen) syncChatSearchFilterControls();
  chatSearchFiltersPopover.classList.toggle("hidden", !chatSearch.filtersOpen);
}

function syncChatSearchFilterControls() {
  chatSearchPeriod.value = chatSearch.period;
  chatSearchDateFrom.value = chatSearch.dateFrom;
  chatSearchDateTo.value = chatSearch.dateTo;
  chatSearchDateRange.classList.toggle("hidden", chatSearch.period !== "custom");
  chatSearchFiltersPopover.dataset.selectedType = chatSearch.type;
  chatSearchFiltersPopover.querySelectorAll("[data-chat-search-type]").forEach((button) => {
    button.classList.toggle("active", button.dataset.chatSearchType === chatSearch.type);
  });
}

function applyChatSearchFilters() {
  chatSearch.period = chatSearchPeriod.value;
  chatSearch.dateFrom = chatSearchDateFrom.value;
  chatSearch.dateTo = chatSearchDateTo.value;
  chatSearch.type = chatSearchFiltersPopover.dataset.selectedType || "all";
  chatSearch.currentMessageId = null;
  chatSearch.filtersOpen = false;
  renderActiveChat({ preserveScroll: true, focusSearchResult: true, force: true });
}

function resetChatSearchFilters() {
  chatSearch.period = "all";
  chatSearch.dateFrom = "";
  chatSearch.dateTo = "";
  chatSearch.type = "all";
  chatSearch.currentMessageId = null;
  syncChatSearchFilterControls();
  chatSearch.filtersOpen = false;
  renderActiveChat({ preserveScroll: true, focusSearchResult: true, force: true });
}

function moveChatSearchResult(direction) {
  const chat = state.chats.get(state.activeChatId);
  if (!chat) return;
  const matches = getChatSearchMatches(state.messages.filter((message) => message.peer_id === chat.userId));
  const index = syncChatSearchResult(matches);
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= matches.length) return;
  chatSearch.currentMessageId = matches[nextIndex].id;
  renderActiveChat({ preserveScroll: true, focusSearchResult: true, force: true });
}

function chatTitle(chat) {
  return chat?.displayName || (chat?.username ? `@${chat.username}` : "Собеседник");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function renderOwnProfile() {
  const profile = activeProfile();
  const name = profile.displayName?.trim() || state.username;
  els.profileName.textContent = name;
  els.profileUsername.textContent = `@${state.username}`;
  applyAvatar(els.profileAvatar, profile.avatar, profile.avatarShape);
  els.profileSidebarStatusDot.classList.toggle("dnd", profile.presenceMode === "dnd");
  els.profileModalName.textContent = name;
  els.profileInfoUsername.textContent = `@${state.username}`;
  const birthdayText = formatBirthday(profile.birthday);
  els.profileBirthdayRow.classList.toggle("hidden", !birthdayText);
  els.profileBirthdayText.textContent = birthdayText;
  els.profileDescriptionRow.classList.toggle("hidden", !profile.description?.trim());
  els.profilePreviewDescription.textContent = profile.description || "";
  els.profileDisplayNameInput.value = profile.displayName || "";
  els.profileBirthdayInput.value = profile.birthday || "";
  els.profileDescription.value = profile.description || "";
  els.profileDescriptionCounter.textContent = `${els.profileDescription.value.length}/180`;
  applyAvatar(els.profileModalAvatar, profile.avatar, profile.avatarShape);
  applyAvatar(els.profileEditorDemoAvatar, profile.avatar, profile.avatarShape);
  els.profileStatusDot.classList.toggle("dnd", profile.presenceMode === "dnd");
  els.profileEditorDemoStatusDot.classList.toggle("dnd", profile.presenceMode === "dnd");
  els.profileEditorDemoName.textContent = name;
  els.profileEditorDemoUsername.textContent = `@${state.username}`;
  els.profileEditorDemoDescription.textContent = profile.description || "Описание не указано";
  els.avatarColorStart.value = profile.avatar?.colors?.[0] || AVATAR_GRADIENTS[0][0];
  els.avatarColorEnd.value = profile.avatar?.colors?.[1] || AVATAR_GRADIENTS[0][1];
  els.presenceChoices.forEach((button) => {
    button.classList.toggle("active", button.dataset.presenceMode === profile.presenceMode);
  });
  els.shapeChoices.forEach((button) => {
    button.classList.toggle("active", button.dataset.avatarShape === profile.avatarShape);
  });
  renderGradientPicker();
  renderProfilePresets();
}

function openMessenger() {
  showScreen("messenger");
  mobileChatOpen = false;
  syncMobileChatView();
  renderOwnProfile();
  renderGradientPicker();
  els.chatList.innerHTML = chatSkeletonHtml();
  renderActiveChat();
  pauseMessagePolling();
  loadMessages({ preserveScroll: false, stickToBottom: true })
    .finally(connectChatSocket);
}

async function lookup(username) {
  return api("/api/users/lookup", {
    method: "POST",
    body: JSON.stringify({ username }),
  });
}

async function searchUsers(query) {
  return api("/api/users/search", {
    method: "POST",
    body: JSON.stringify({ query }),
  });
}

async function startChat(peer) {
  ensureChat(applyPublicProfileToChat({
    userId: peer.user_id || peer.userId,
    username: peer.username,
    conversationId: peer.conversation_id || peer.conversationId,
    publicKey: peer.public_key || peer.publicKey,
    presence: peer.presence,
  }, peer.public_profile || {}));
  closeChatSearch({ render: false });
  state.activeChatId = peer.user_id || peer.userId;
  hideSearchResult();
  els.searchInput.value = "";
  renderChatList();
  renderActiveChat({ loading: true });
  openActiveChatOnMobile();
  ensureChatMessagesLoaded(state.activeChatId).catch((error) => setStatus(els.chatStatus, error.message, true));
  if (pendingForwardMessages.length) {
    try {
      await forwardPendingMessagesToChat(state.chats.get(state.activeChatId));
    } catch (error) {
      pendingForwardMessages = [];
      setStatus(els.chatStatus, error.message, true);
    }
  }
}

function syncMobileChatView() {
  const shouldShowChat = mobileLayoutQuery.matches && mobileChatOpen;
  els.messengerPanel.classList.toggle("mobileChatOpen", shouldShowChat);
}

function openActiveChatOnMobile() {
  if (!mobileLayoutQuery.matches || !state.activeChatId) return;
  mobileChatOpen = true;
  syncMobileChatView();
}

function returnToMobileChatList() {
  if (!mobileLayoutQuery.matches) return;
  closeChatSearch({ render: false });
  mobileChatOpen = false;
  syncMobileChatView();
}

mobileLayoutQuery.addEventListener("change", () => {
  mobileChatOpen = false;
  syncMobileChatView();
});

function hasChatWithPeer(peer) {
  const peerId = peer?.user_id || peer?.userId;
  const peerUsername = peer?.username?.toLowerCase();
  return [...state.chats.values()].some((chat) => (
    (peerId && chat.userId === peerId)
    || (peerUsername && chat.username?.toLowerCase() === peerUsername)
  ));
}

function searchableNewUsers(users) {
  return (users || []).filter((peer) => !hasChatWithPeer(peer));
}

function renderSearchResults(users) {
  const newUsers = searchableNewUsers(users);
  els.searchResult.innerHTML = "";
  showSearchResult();
  if (!newUsers.length) {
    els.searchResult.textContent = "Новых пользователей не найдено";
    return;
  }

  newUsers.forEach((peer) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "foundUser";
    const publicProfile = peer.public_profile || {};
    button.innerHTML = `${avatarHtml(publicProfile.avatar, "avatarSmall", publicProfile.avatarShape, publicProfile.presenceMode)}<strong>${escapeHtml(publicProfile.displayName || `@${peer.username}`)}</strong><span>@${escapeHtml(peer.username)}</span>`;
    button.addEventListener("click", () => startChat(peer));
    els.searchResult.append(button);
  });
}

async function ensureDirectConversation(chat) {
  if (chat.conversationId) return chat;
  const result = await api("/api/conversations/direct", {
    method: "POST",
    body: JSON.stringify({ recipient_username: chat.username }),
  });
  ensureChat({
    userId: chat.userId,
    username: chat.username,
    displayName: chat.displayName,
    conversationId: result.conversation_id,
    publicKey: result.peer_public_key || chat.publicKey,
    presence: result.peer_presence || chat.presence,
    avatar: chat.avatar,
  });
  ensureChat(applyPublicProfileToChat(state.chats.get(chat.userId), result.peer_public_profile || {}));
  return state.chats.get(chat.userId);
}

async function saveEncryptedProfile() {
  const encryptedProfile = await encryptWithPassword(state.profile, state.profilePassword);
  await api("/api/profile", {
    method: "POST",
    body: JSON.stringify({
      encrypted_profile: encryptedProfile,
      public_profile: publicProfileFromProfile(state.profile),
    }),
  });
}

async function persistProfileDraftNow() {
  if (!profileDraft) return;
  state.profile = normalizeProfile(profileDraft);
  try {
    await saveEncryptedProfile();
    profileDraft = cloneProfile(state.profile);
    profileOpenSnapshot = cloneProfile(state.profile);
    renderOwnProfile();
    renderChatList();
    renderActiveChat({ preserveScroll: true });
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  }
}

function updateProfileDraft(patch, _save = true) {
  profileDraft = normalizeProfile({ ...activeProfile(), ...patch });
  renderOwnProfile();
  renderChatList();
  renderActiveChat({ preserveScroll: true });
}

function currentAvatarPresetLabel(profile) {
  if (profile.avatar?.type === "photo") return "Фото";
  const colors = profile.avatar?.colors || AVATAR_GRADIENTS[0];
  return colors.join(" + ");
}

function renderProfilePresets() {
  const profile = activeProfile();
  els.profilePresets.innerHTML = "";
  if (!profile.presets?.length) {
    els.profilePresets.innerHTML = '<p class="emptyPresetText">Пока нет сохраненных пресетов.</p>';
    return;
  }
  profile.presets.forEach((preset, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "profilePreset";
    button.innerHTML = `
      ${avatarHtml(preset.avatar, "", preset.avatarShape, preset.presenceMode)}
      <span><strong>${escapeHtml(preset.name || `Пресет ${index + 1}`)}</strong><small>${escapeHtml(currentAvatarPresetLabel(preset))}</small></span>
      <i class="fa-solid fa-wand-magic-sparkles"></i>
    `;
    button.addEventListener("click", () => {
      updateProfileDraft({
        avatar: preset.avatar,
        avatarShape: preset.avatarShape,
        presenceMode: preset.presenceMode,
        visibility: normalizeVisibility(preset.visibility),
      });
    });
    els.profilePresets.append(button);
  });
}

function renderGradientPicker() {
  els.gradientGrid.innerHTML = "";
  const profile = activeProfile();
  AVATAR_GRADIENTS.forEach((colors) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gradientChoice";
    if (profile.avatar?.type === "gradient" && profile.avatar.colors?.[0] === colors[0] && profile.avatar.colors?.[1] === colors[1]) {
      button.classList.add("active");
    }
    button.style.background = `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`;
    button.title = "Выбрать градиент";
    button.addEventListener("click", () => {
      updateProfileDraft({ avatar: { type: "gradient", colors } });
    });
    els.gradientGrid.append(button);
  });
}

function readPhotoAsAvatar(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Выберите изображение"));
      return;
    }

    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext("2d");
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
        resolve({ type: "photo", dataUrl: canvas.toDataURL("image/jpeg", 0.82) });
      };
      img.onerror = () => reject(new Error("Не удалось прочитать изображение"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
    reader.readAsDataURL(file);
  });
}

function resetPhotoCropper() {
  profileCrop.image = null;
  profileCrop.dataUrl = "";
  profileCrop.scale = 1;
  profileCrop.offsetX = 0;
  profileCrop.offsetY = 0;
  profileCrop.rotate = 0;
  els.avatarZoom.value = "1";
  els.avatarOffsetX.value = "0";
  els.avatarOffsetY.value = "0";
  els.avatarRotate.value = "0";
  els.photoCropper.classList.add("hidden");
}

function drawPhotoCropper() {
  if (!profileCrop.image) return;
  const canvas = els.photoCropCanvas;
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.fillStyle = "#12233a";
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2 + profileCrop.offsetX, size / 2 + profileCrop.offsetY);
  ctx.rotate((profileCrop.rotate * Math.PI) / 180);
  const side = Math.min(profileCrop.image.width, profileCrop.image.height);
  const drawSize = size * profileCrop.scale;
  ctx.drawImage(
    profileCrop.image,
    (profileCrop.image.width - side) / 2,
    (profileCrop.image.height - side) / 2,
    side,
    side,
    -drawSize / 2,
    -drawSize / 2,
    drawSize,
    drawSize,
  );
  ctx.restore();
}

function loadPhotoForCropper(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Выберите изображение"));
      return;
    }
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        profileCrop.image = img;
        profileCrop.dataUrl = String(reader.result || "");
        profileCrop.scale = 1;
        profileCrop.offsetX = 0;
        profileCrop.offsetY = 0;
        profileCrop.rotate = 0;
        els.avatarZoom.value = "1";
        els.avatarOffsetX.value = "0";
        els.avatarOffsetY.value = "0";
        els.avatarRotate.value = "0";
        els.photoCropper.classList.remove("hidden");
        drawPhotoCropper();
        resolve();
      };
      img.onerror = () => reject(new Error("Не удалось прочитать изображение"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
    reader.readAsDataURL(file);
  });
}

function croppedPhotoAvatar() {
  if (!profileCrop.image) throw new Error("Сначала загрузите фото");
  drawPhotoCropper();
  return { type: "photo", dataUrl: els.photoCropCanvas.toDataURL("image/jpeg", 0.86) };
}

els.registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus(els.authStatus, "Проверка регистрации");
  const form = new FormData(event.currentTarget);
  const password = form.get("password");
  const keys = await generateKeys();
  const publicKey = await exportPublicKey(keys.publicKey);
  const encryptedPrivateKey = await encryptPrivateKey(keys.privateKey, password);
  const profile = {
    displayName: form.get("displayName").trim(),
    description: "",
    birthday: "",
    avatar: randomGradientAvatar(),
    avatarShape: "circle",
    presenceMode: "online",
    visibility: { ...DEFAULT_PROFILE_VISIBILITY },
    privacy: normalizePrivacySettings(),
    presets: [],
  };
  const encryptedProfile = await encryptWithPassword(profile, password);

  try {
    const result = await api("/api/register", {
      method: "POST",
      body: JSON.stringify({
        username: form.get("username"),
        auth_secret: await authSecret(password),
        public_key: publicKey,
        encrypted_private_key: encryptedPrivateKey,
        encrypted_profile: encryptedProfile,
        public_profile: publicProfileFromProfile(profile),
      }),
    });
    Object.assign(state, {
      token: result.token,
      userId: result.user_id,
      username: form.get("username"),
      publicKey,
      privateKey: keys.privateKey,
      profile,
      profilePassword: password,
      socket: null,
      socketFallback: false,
      socketManualClose: false,
      activeChatId: null,
      chats: new Map(),
      chatKeys: new Map(),
      fileData: new Map(),
      messages: [],
      pins: [],
      typingPeers: new Map(),
    });
    saveLocalSession(password);
    openMessenger();
  } catch (error) {
    setStatus(els.authStatus, error.message, true);
  }
});

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus(els.authStatus, "Вход в мессенджер");
  const form = new FormData(event.currentTarget);
  const password = form.get("password");

  try {
    const result = await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ username: form.get("username"), auth_secret: await authSecret(password) }),
    });
    const profile = normalizeProfile(await decryptWithPassword(result.encrypted_profile, password));
    Object.assign(state, {
      token: result.token,
      userId: result.user_id,
      username: form.get("username"),
      publicKey: result.public_key,
      privateKey: await decryptPrivateKey(result.encrypted_private_key, password),
      profile,
      profilePassword: password,
      socket: null,
      socketFallback: false,
      socketManualClose: false,
      activeChatId: null,
      chats: new Map(),
      chatKeys: new Map(),
      fileData: new Map(),
      messages: [],
      pins: [],
      typingPeers: new Map(),
    });
    saveLocalSession(password);
    await saveEncryptedProfile();
    openMessenger();
  } catch (error) {
    setStatus(els.authStatus, error.message, true);
  }
});

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.remove("active"));
    button.classList.add("active");
    els.registerForm.classList.toggle("hidden", button.dataset.tab !== "register");
    els.loginForm.classList.toggle("hidden", button.dataset.tab !== "login");
    setStatus(els.authStatus, "");
  });
});

function openProfileModal() {
  profileDraft = normalizeProfile(cloneProfile(state.profile));
  profileOpenSnapshot = cloneProfile(profileDraft);
  resetPhotoCropper();
  showProfileView();
  renderOwnProfile();
  showAnimatedElement(els.profileModal);
}

function closeProfileModal() {
  hideAnimatedElement(els.profileModal, 220, "isClosing", () => {
    profileDraft = null;
    profileOpenSnapshot = null;
    resetPhotoCropper();
    renderOwnProfile();
    renderChatList();
    renderActiveChat({ preserveScroll: true });
  });
}

function switchProfileMode(showEl, hideEl) {
  if (!showEl || !hideEl || showEl === hideEl) return;
  if (!showEl.classList.contains("hidden")) {
    hideEl.classList.add("hidden");
    return;
  }
  hideAnimatedElement(hideEl, 170, "isHiding", () => {
    showAnimatedElement(showEl, "panelAppearing");
  });
}

function showProfileView() {
  switchProfileMode(els.profileView, els.profileEditor);
}

function showProfileEditor() {
  switchProfileMode(els.profileEditor, els.profileView);
}

els.profileButton.addEventListener("click", openProfileModal);
els.profileCloseButton.addEventListener("click", closeProfileModal);
els.profileModal.addEventListener("click", (event) => {
  if (event.target === els.profileModal) {
    closeProfileModal();
  }
});
els.openProfileEditorButton.addEventListener("click", showProfileEditor);
els.backToProfileViewButton.addEventListener("click", showProfileView);

function openSettingsModal() {
  closeSettingsDetail();
  showAnimatedElement(els.settingsModal);
}

function closeSettingsModal() {
  hideAnimatedElement(els.settingsModal, 220, "isClosing", () => {
    closeSettingsDetail();
  });
}

els.settingsButton.addEventListener("click", openSettingsModal);
els.settingsCloseButton.addEventListener("click", closeSettingsModal);
els.settingsModal.addEventListener("click", (event) => {
  if (event.target === els.settingsModal) {
    closeSettingsModal();
  }
});

function openSettingsDetail(button) {
  const section = button.dataset.settingsSection;
  if (section === "profile") {
    closeSettingsModal();
    openProfileModal();
    showProfileEditor();
    return;
  }

  els.settingsDetailTitle.textContent = button.dataset.settingsTitle || "Раздел";
  els.settingsDetailDescription.textContent = button.dataset.settingsDescription || "";
  els.settingsDetailBody.innerHTML = settingsSkeletonHtml(section === "appearance" ? 6 : 4);
  els.settingsDetail.classList.remove("hidden");
  requestAnimationFrame(() => renderSettingsDetailContent(button));
}

function renderSettingsDetailContent(button) {
  const section = button.dataset.settingsSection;
  if (section === "privacy") {
    renderPrivacySettings();
  } else if (section === "appearance") {
    renderAppearanceSettings();
  } else {
    renderSettingsPlaceholder(button);
  }
}

function renderSettingsPlaceholder(button) {
  els.settingsDetailBody.innerHTML = `
    <div class="settingsPlaceholder">
      <i class="${button.querySelector("i")?.className || "fa-solid fa-gear"}"></i>
      <strong>${escapeHtml(button.dataset.settingsTitle || "Раздел")}</strong>
      <p>Шаблон раздела готов. Здесь можно разместить настройки этого блока.</p>
    </div>
  `;
}

function currentUiLanguage() {
  const saved = localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
  return UI_LANGUAGE_OPTIONS.some((language) => language.value === saved) ? saved : "ru";
}

function currentChatTheme() {
  const saved = localStorage.getItem(CHAT_THEME_STORAGE_KEY);
  return CHAT_THEME_OPTIONS.some((theme) => theme.value === saved) ? saved : "violet-pink";
}

function applyChatTheme(theme) {
  const nextTheme = CHAT_THEME_OPTIONS.some((item) => item.value === theme) ? theme : "violet-pink";
  document.documentElement.dataset.chatTheme = nextTheme;
}

applyChatTheme(currentChatTheme());

function currentUiScale() {
  const saved = Number(localStorage.getItem(UI_SCALE_STORAGE_KEY));
  return UI_SCALE_OPTIONS.includes(saved) ? saved : 100;
}

function applyUiScale(scale) {
  const nextScale = UI_SCALE_OPTIONS.includes(Number(scale)) ? Number(scale) : 100;
  document.documentElement.style.setProperty("--message-scale", String(nextScale / 100));
}

applyUiScale(currentUiScale());

function scaleToSliderPosition(scale) {
  const nextScale = UI_SCALE_OPTIONS.includes(Number(scale)) ? Number(scale) : 100;
  return nextScale <= 100 ? nextScale - 50 : 50 + (nextScale - 100) / 2;
}

function nearestScaleFromSlider(value) {
  const position = Number(value);
  return UI_SCALE_OPTIONS.reduce((nearest, scale) => (
    Math.abs(scaleToSliderPosition(scale) - position) < Math.abs(scaleToSliderPosition(nearest) - position) ? scale : nearest
  ), UI_SCALE_OPTIONS[0]);
}

function renderAppearanceSettings() {
  const currentLanguage = currentUiLanguage();
  const currentTheme = currentChatTheme();
  const currentScale = currentUiScale();
  els.settingsDetailBody.innerHTML = `
    <section class="settingsChoiceBlock">
      <span>Выбор языка</span>
      <label class="settingsLanguageSelect">
        <select id="settingsLanguageSelect" aria-label="Выбор языка">
          ${UI_LANGUAGE_OPTIONS.map((language) => `
            <option value="${language.value}" ${language.value === currentLanguage ? "selected" : ""}>${escapeHtml(language.label)}</option>
          `).join("")}
        </select>
        <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
      </label>
    </section>
    <section class="settingsScaleBlock">
      <div class="settingsScaleHeader">
        <span>Масштаб сообщений и чатов</span>
        <strong id="settingsScaleValue">${currentScale}%</strong>
      </div>
      <input id="settingsScaleRange" type="range" min="0" max="100" step="1" value="${scaleToSliderPosition(currentScale)}" />
      <div class="settingsScaleMarks">
        ${UI_SCALE_VISIBLE_MARKS.map((mark) => `
          <span style="left:${mark.position}%">${mark.scale}%</span>
        `).join("")}
      </div>
    </section>
    <section class="settingsThemeSection">
      <div class="settingsThemeTitle">
        <strong>Заготовки чатов</strong>
        <span>Единый цвет кнопок, акцентов и градиента сообщений</span>
      </div>
      <div class="settingsThemeGrid">
        ${CHAT_THEME_OPTIONS.map((theme) => `
          <button class="settingsThemePreset ${theme.value === currentTheme ? "active" : ""}" type="button" data-chat-theme-value="${theme.value}">
            <span class="settingsThemePreview" data-preview-theme="${theme.value}">
              <i></i>
              <b></b>
            </span>
            <span>${escapeHtml(theme.label)}</span>
          </button>
        `).join("")}
      </div>
    </section>
  `;

  els.settingsDetailBody.querySelector("#settingsLanguageSelect")?.addEventListener("change", (event) => {
    localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, event.target.value);
  });
  const scaleRange = els.settingsDetailBody.querySelector("#settingsScaleRange");
  const scaleValue = els.settingsDetailBody.querySelector("#settingsScaleValue");
  scaleRange?.addEventListener("input", () => {
    const scale = nearestScaleFromSlider(scaleRange.value);
    scaleRange.value = String(scaleToSliderPosition(scale));
    localStorage.setItem(UI_SCALE_STORAGE_KEY, String(scale));
    applyUiScale(scale);
    if (scaleValue) scaleValue.textContent = `${scale}%`;
  });
  els.settingsDetailBody.querySelectorAll("[data-chat-theme-value]").forEach((button) => {
    button.addEventListener("click", () => {
      if (isThemeTransitioning) return;
      const theme = button.dataset.chatThemeValue;
      if (theme === currentChatTheme()) return;
      isThemeTransitioning = true;
      localStorage.setItem(CHAT_THEME_STORAGE_KEY, theme);
      applyChatTheme(theme);
      els.settingsDetailBody.querySelectorAll(".settingsThemePreset").forEach((preset) => {
        preset.classList.toggle("active", preset === button);
      });
      setTimeout(() => {
        isThemeTransitioning = false;
      }, CHAT_THEME_TRANSITION_MS);
    });
  });
}

function settingsSwitch(id, label, checked) {
  return `
    <label class="settingsSwitchRow">
      <span>${escapeHtml(label)}</span>
      <input id="${id}" type="checkbox" ${checked ? "checked" : ""} />
      <i aria-hidden="true"></i>
    </label>
  `;
}

function settingsSelect(id, label, value, options) {
  return `
    <label class="settingsField">
      <span>${escapeHtml(label)}</span>
      <select id="${id}">
        ${options.map((option) => `<option value="${option.value}" ${option.value === value ? "selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}
      </select>
    </label>
  `;
}

function settingsAccordion(title, subtitle, content) {
  return `
    <section class="settingsAccordion">
      <button class="settingsAccordionButton" type="button">
        <span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle)}</small></span>
        <i class="fa-solid fa-chevron-down"></i>
      </button>
      <div class="settingsAccordionPanel">
        <div>${content}</div>
      </div>
    </section>
  `;
}

function privacyValue(path) {
  return path.split(".").reduce((value, key) => value?.[key], normalizePrivacySettings(state.profile?.privacy));
}

async function setPrivacyValue(path, value) {
  const privacy = normalizePrivacySettings(state.profile?.privacy);
  const keys = path.split(".");
  let target = privacy;
  keys.slice(0, -1).forEach((key) => {
    target[key] = { ...(target[key] || {}) };
    target = target[key];
  });
  target[keys[keys.length - 1]] = value;
  state.profile = normalizeProfile({ ...state.profile, privacy });
  renderOwnProfile();
  renderChatList();
  renderActiveChat({ preserveScroll: true });
  try {
    await saveEncryptedProfile();
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  }
}

function bindPrivacyControls() {
  els.settingsDetailBody.querySelectorAll("[data-privacy-path]").forEach((control) => {
    control.addEventListener("change", () => {
      const value = control.type === "checkbox" ? control.checked : control.value;
      setPrivacyValue(control.dataset.privacyPath, value);
    });
  });
  els.settingsDetailBody.querySelectorAll(".settingsAccordionButton").forEach((button) => {
    button.addEventListener("click", () => {
      button.closest(".settingsAccordion")?.classList.toggle("open");
    });
  });
  els.settingsDetailBody.querySelector("[data-action='clear-file-cache']")?.addEventListener("click", () => {
    clearFileDataCache();
    setStatus(els.chatStatus, "Кеш файлов очищен");
  });
  els.settingsDetailBody.querySelector("[data-action='clear-saved-session']")?.addEventListener("click", () => {
    clearLocalSession();
    setStatus(els.chatStatus, "Сохраненная сессия очищена");
  });
  els.settingsDetailBody.querySelector("[data-action='clear-local-data']")?.addEventListener("click", () => {
    clearFileDataCache();
    clearLocalSession();
    setStatus(els.chatStatus, "Локальные данные очищены");
  });
  els.settingsDetailBody.querySelector("[data-action='lock-interface']")?.addEventListener("click", () => {
    clearLocalSession();
    clearFileDataCache();
    draftFiles.forEach((file) => revokeManagedObjectUrl(file.objectUrl));
    draftFiles = [];
    shutdownCryptoWorker();
    showScreen("auth");
    setStatus(els.authStatus, "Интерфейс заблокирован. Войдите снова.");
  });
  els.settingsDetailBody.querySelector("[data-action='end-other-sessions']")?.addEventListener("click", () => {
    setStatus(els.chatStatus, "Управление другими сессиями пока недоступно на сервере");
  });
}

function renderPrivacySettings() {
  const privacy = normalizePrivacySettings(state.profile?.privacy);
  const visibilityOptions = [
    { value: "everyone", label: "Все" },
    { value: "contacts", label: "Только собеседники" },
    { value: "nobody", label: "Никто" },
  ];
  const writerOptions = [
    { value: "everyone", label: "Все" },
    { value: "chats", label: "Только мои чаты" },
    { value: "requests", label: "Новые через запрос" },
  ];
  const autoDeleteOptions = [
    { value: "never", label: "Никогда" },
    { value: "24h", label: "24 часа" },
    { value: "7d", label: "7 дней" },
    { value: "30d", label: "30 дней" },
  ];
  const autoLogoutOptions = [
    { value: "never", label: "Никогда" },
    { value: "15m", label: "15 минут" },
    { value: "1h", label: "1 час" },
    { value: "1d", label: "1 день" },
  ];
  els.settingsDetailBody.innerHTML = [
    settingsAccordion("Видимость профиля", "Кто видит публичные данные", `
      ${settingsSelect("privacyAvatar", "Аватар", privacy.profileVisibility.avatar, visibilityOptions)}
      ${settingsSelect("privacyDescription", "Описание", privacy.profileVisibility.description, visibilityOptions)}
      ${settingsSelect("privacyBirthday", "День рождения", privacy.profileVisibility.birthday, visibilityOptions)}
      ${settingsSelect("privacyStatus", "Статус", privacy.profileVisibility.status, visibilityOptions)}
      ${settingsSelect("privacyLastSeen", "Был в сети", privacy.profileVisibility.lastSeen, visibilityOptions)}
    `),
    settingsAccordion("Онлайн и активность", "Управление онлайном", `
      ${settingsSwitch("privacyHideOnline", "Скрыть онлайн", privacy.activity.hideOnline)}
    `),
    settingsAccordion("Сообщения", "Кто пишет и как долго живут сообщения", `
      ${settingsSelect("privacyWhoCanWrite", "Кто может писать", privacy.messages.whoCanWrite, writerOptions)}
      ${settingsSwitch("privacyMessageRequests", "Запросы на переписку от новых пользователей", privacy.messages.messageRequests)}
      <button class="settingsActionButton" type="button" disabled>Заблокированные пользователи (${privacy.messages.blockedUsers.length})</button>
      ${settingsSelect("privacyAutoDelete", "Автоудаление сообщений", privacy.messages.autoDelete, autoDeleteOptions)}
    `),
    settingsAccordion("Сессии и устройства", "Входы и автоблокировка", `
      <button class="settingsActionButton" type="button" disabled>Текущие активные сессии</button>
      <button class="settingsActionButton" type="button" data-action="end-other-sessions">Завершить все другие сессии</button>
      ${settingsSelect("privacyAutoLogout", "Автовыход после бездействия", privacy.sessions.autoLogout, autoLogoutOptions)}
      ${settingsSwitch("privacyRequirePassword", "Требовать пароль при восстановлении вкладки", privacy.sessions.requirePasswordOnRestore)}
      ${settingsSwitch("privacyNoPersistentSession", "Не сохранять сессию после закрытия браузера", privacy.sessions.noPersistentSession)}
    `),
  ].join("");
  const pathMap = {
    privacyAvatar: "profileVisibility.avatar",
    privacyDescription: "profileVisibility.description",
    privacyBirthday: "profileVisibility.birthday",
    privacyStatus: "profileVisibility.status",
    privacyLastSeen: "profileVisibility.lastSeen",
    privacyHideOnline: "activity.hideOnline",
    privacyWhoCanWrite: "messages.whoCanWrite",
    privacyMessageRequests: "messages.messageRequests",
    privacyAutoDelete: "messages.autoDelete",
    privacyAutoLogout: "sessions.autoLogout",
    privacyRequirePassword: "sessions.requirePasswordOnRestore",
    privacyNoPersistentSession: "sessions.noPersistentSession",
  };
  Object.entries(pathMap).forEach(([id, path]) => {
    els.settingsDetailBody.querySelector(`#${id}`)?.setAttribute("data-privacy-path", path);
  });
  bindPrivacyControls();
}

function closeSettingsDetail() {
  els.settingsDetail.classList.add("hidden");
}

els.settingsRows.forEach((button) => {
  button.addEventListener("click", () => openSettingsDetail(button));
});
els.settingsBackButton.addEventListener("click", closeSettingsDetail);
els.settingsDetailCloseButton.addEventListener("click", closeSettingsModal);

function openPeerProfileModal(chat) {
  if (!chat) return;
  els.peerProfileName.textContent = "";
  els.peerProfileAvatar.removeAttribute("style");
  els.peerProfileAvatar.textContent = "";
  els.peerProfileStatusDot.classList.add("hidden");
  els.peerProfileInfo.querySelector(".peerProfileSkeleton")?.remove();
  [...els.peerProfileInfo.children].forEach((row) => row.classList.add("hidden"));
  els.peerProfileInfo.insertAdjacentHTML("beforeend", `<div class="peerProfileSkeleton">${profileSkeletonHtml()}</div>`);
  els.peerShared.classList.add("hidden");
  showAnimatedElement(els.peerProfileModal);
  requestAnimationFrame(() => renderPeerProfileContent(chat));
}

function renderPeerProfileContent(chat) {
  els.peerProfileInfo.querySelector(".peerProfileSkeleton")?.remove();
  applyAvatar(els.peerProfileAvatar, chat.avatar, chat.avatarShape);
  els.peerProfileStatusDot.classList.toggle("dnd", chat.presenceMode === "dnd");
  els.peerProfileStatusDot.classList.toggle("hidden", !chat.presenceMode);
  els.peerProfileName.textContent = chatTitle(chat);
  els.peerProfileUsernameRow.classList.toggle("hidden", !chat.username);
  els.peerProfileUsername.textContent = chat.username ? `@${chat.username}` : "";
  els.peerProfileDescriptionRow.classList.toggle("hidden", !chat.description?.trim());
  els.peerProfileDescription.textContent = chat.description || "";
  const birthdayText = formatBirthday(chat.birthday);
  els.peerProfileBirthdayRow.classList.toggle("hidden", !birthdayText);
  els.peerProfileBirthday.textContent = birthdayText;
  const statusText = peerStatusText(chat);
  els.peerProfileStatusRow.classList.toggle("hidden", !statusText);
  els.peerProfileStatus.textContent = statusText;
  renderPeerShared(chat);
}

function sharedSourceMessages(chat) {
  return state.messages.filter((message) => message.peer_id === chat.userId);
}

function collectPeerShared(chat) {
  const shared = { media: [], files: [], voices: [], links: [] };
  for (const message of sharedSourceMessages(chat)) {
    const payload = message.payload || {};
    if (payload.type === "file" && payload.file) {
      const file = payload.file;
      const item = { message, file };
      if (isImageFile(file) || isVideoFile(file)) {
        shared.media.push(item);
      } else {
        shared.files.push(item);
      }
      extractLinks(payload.text).forEach((url) => shared.links.push({ message, url }));
    } else if (payload.type === "voice" && payload.voice) {
      shared.voices.push({ message, voice: payload.voice });
    } else {
      extractLinks(payload.text).forEach((url) => shared.links.push({ message, url }));
    }
  }
  return shared;
}

function renderPeerSharedCategory(section, items, renderer, active) {
  const shouldShow = items.length && active;
  section.classList.toggle("hidden", !shouldShow);
  section.classList.toggle("panelAppearing", shouldShow);
  const list = section.querySelector(".peerSharedList");
  list.innerHTML = "";
  items.slice().reverse().forEach((item) => list.append(renderer(item)));
}

function sharedFileItem({ file }) {
  const node = document.createElement("a");
  node.className = "peerSharedItem";
  const sourceUrl = fileDownloadUrl(file);
  node.href = sourceUrl;
  node.download = file.name || "file";
  node.innerHTML = `
    <span class="peerSharedIcon"><i class="fa-solid ${isImageFile(file) ? "fa-image" : isVideoFile(file) ? "fa-video" : "fa-file"}"></i></span>
    <span><strong>${escapeHtml(file.name || "Файл")}</strong><small>${escapeHtml(formatFileSize(file.size || 0))}</small></span>
  `;
  if (!fileDisplayUrl(file)) node.removeAttribute("href");
  return node;
}

function sharedMediaItem({ file }) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "peerSharedItem";
  node.innerHTML = `
    <span class="peerSharedIcon"><i class="fa-solid ${isVideoFile(file) ? "fa-video" : "fa-image"}"></i></span>
    <span><strong>${escapeHtml(file.name || (isVideoFile(file) ? "Видео" : "Изображение"))}</strong><small>${escapeHtml(formatFileSize(file.size || 0))}</small></span>
  `;
  if (fileDisplayUrl(file) && (isImageFile(file) || isVideoFile(file))) {
    node.addEventListener("click", () => openMediaViewer(file));
  }
  return node;
}

function sharedVoiceItem({ voice }) {
  const node = document.createElement("div");
  node.className = "peerSharedItem";
  node.innerHTML = `
    <span class="peerSharedIcon"><i class="fa-solid fa-microphone"></i></span>
    <span><strong>Голосовое сообщение</strong><small>${escapeHtml(formatDuration(voice.duration || 0))}</small></span>
  `;
  return node;
}

function sharedLinkItem({ url }) {
  const node = document.createElement("a");
  node.className = "peerSharedItem";
  node.href = url;
  node.target = "_blank";
  node.rel = "noopener noreferrer";
  node.innerHTML = `
    <span class="peerSharedIcon"><i class="fa-solid fa-link"></i></span>
    <span><strong>${escapeHtml(url)}</strong><small>Открыть ссылку</small></span>
  `;
  return node;
}

function renderPeerShared(chat) {
  const shared = collectPeerShared(chat);
  const categories = [
    { key: "media", label: "Медиа", section: els.peerSharedMedia, items: shared.media, renderer: sharedMediaItem },
    { key: "files", label: "Файлы", section: els.peerSharedFiles, items: shared.files, renderer: sharedFileItem },
    { key: "voices", label: "Голосовые", section: els.peerSharedVoices, items: shared.voices, renderer: sharedVoiceItem },
    { key: "links", label: "Ссылки", section: els.peerSharedLinks, items: shared.links, renderer: sharedLinkItem },
  ].filter((category) => category.items.length);

  els.peerShared.classList.toggle("hidden", !categories.length);
  els.peerSharedTabs.innerHTML = "";
  if (!categories.length) {
    [els.peerSharedMedia, els.peerSharedFiles, els.peerSharedVoices, els.peerSharedLinks].forEach((section) => {
      section.classList.add("hidden");
      section.querySelector(".peerSharedList").innerHTML = "";
    });
    return;
  }

  const activateCategory = (key) => {
    categories.forEach((category) => {
      const active = category.key === key;
      renderPeerSharedCategory(category.section, category.items, category.renderer, active);
      els.peerSharedTabs.querySelector(`[data-shared-category="${category.key}"]`)?.classList.toggle("active", active);
    });
  };

  categories.forEach((category, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `peerSharedTab ${index === 0 ? "active" : ""}`;
    button.dataset.sharedCategory = category.key;
    button.textContent = category.label;
    button.addEventListener("click", () => activateCategory(category.key));
    els.peerSharedTabs.append(button);
  });
  activateCategory(categories[0].key);
}

function closePeerProfileModal() {
  hideAnimatedElement(els.peerProfileModal, 220, "isClosing");
}

els.peerProfileCloseButton.addEventListener("click", closePeerProfileModal);
els.peerProfileModal.addEventListener("click", (event) => {
  if (event.target === els.peerProfileModal) {
    closePeerProfileModal();
  }
});

els.profileTabs.forEach((button) => {
  button.addEventListener("click", () => {
    els.profileTabs.forEach((tab) => tab.classList.toggle("active", tab === button));
    els.profilePanels.forEach((panel) => {
      const isActive = panel.dataset.profilePanel === button.dataset.profileTab;
      panel.classList.toggle("hidden", !isActive);
      panel.classList.toggle("panelAppearing", isActive);
    });
  });
});

els.profileDisplayNameInput.addEventListener("input", () => {
  updateProfileDraft({ displayName: els.profileDisplayNameInput.value.slice(0, 48) });
});

els.profileBirthdayInput.addEventListener("input", () => {
  updateProfileDraft({ birthday: els.profileBirthdayInput.value });
});

els.profileDescription.addEventListener("input", () => {
  updateProfileDraft({ description: els.profileDescription.value.slice(0, 180) });
});

els.profileDescription.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    persistProfileDraftNow();
  }
});

els.profileInfoUsername.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(state.username);
    setStatus(els.chatStatus, "Username скопирован");
  } catch (_error) {
    setStatus(els.chatStatus, "Не удалось скопировать username", true);
  }
});

els.applyManualGradientButton.addEventListener("click", () => {
  updateProfileDraft({
    avatar: { type: "gradient", colors: [els.avatarColorStart.value, els.avatarColorEnd.value] },
  });
});

els.avatarFile.addEventListener("change", async () => {
  const file = els.avatarFile.files?.[0];
  if (!file) return;
  try {
    await loadPhotoForCropper(file);
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  } finally {
    els.avatarFile.value = "";
  }
});

for (const input of [els.avatarZoom, els.avatarOffsetX, els.avatarOffsetY, els.avatarRotate]) {
  input.addEventListener("input", () => {
    profileCrop.scale = Number(els.avatarZoom.value);
    profileCrop.offsetX = Number(els.avatarOffsetX.value);
    profileCrop.offsetY = Number(els.avatarOffsetY.value);
    profileCrop.rotate = Number(els.avatarRotate.value);
    drawPhotoCropper();
  });
}

els.applyPhotoCropButton.addEventListener("click", () => {
  try {
    updateProfileDraft({ avatar: croppedPhotoAvatar() });
    resetPhotoCropper();
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  }
});

els.removePhotoButton.addEventListener("click", () => {
  const colors = activeProfile().avatar?.colors || AVATAR_GRADIENTS[0];
  updateProfileDraft({ avatar: { type: "gradient", colors } });
  resetPhotoCropper();
});

els.presenceChoices.forEach((button) => {
  button.addEventListener("click", () => {
    updateProfileDraft({ presenceMode: button.dataset.presenceMode });
  });
});

els.shapeChoices.forEach((button) => {
  button.addEventListener("click", () => {
    updateProfileDraft({ avatarShape: button.dataset.avatarShape });
  });
});

els.savePresetButton.addEventListener("click", () => {
  const profile = activeProfile();
  const preset = {
    name: `${profile.avatarShape === "rounded" ? "Квадрат" : "Круг"} · ${profile.presenceMode === "dnd" ? "Не беспокоить" : "В сети"}`,
    avatar: cloneProfile(profile.avatar),
    avatarShape: profile.avatarShape,
    presenceMode: profile.presenceMode,
    visibility: normalizeVisibility(profile.visibility),
  };
  updateProfileDraft({ presets: [preset, ...(profile.presets || [])].slice(0, 8) });
});

els.undoProfileButton.addEventListener("click", () => {
  if (!profileOpenSnapshot) return;
  updateProfileDraft(cloneProfile(profileOpenSnapshot), false);
});

els.saveProfileButton.addEventListener("click", () => {
  persistProfileDraftNow();
});

els.searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = els.searchInput.value.trim();
  if (!username) return;

  try {
    setStatus(els.chatStatus, "");
    els.searchResult.innerHTML = searchSkeletonHtml(2);
    showSearchResult();
    const peer = await lookup(username);
    if (hasChatWithPeer(peer)) {
      els.searchResult.textContent = "Этот чат уже есть в списке";
      showSearchResult();
      return;
    }
    els.searchResult.innerHTML = "";
    showSearchResult();
    const button = document.createElement("button");
    button.type = "button";
    button.className = "foundUser";
    button.innerHTML = `${avatarHtml(null, "avatarSmall")}<strong>@${peer.username}</strong><span>Открыть чат</span>`;
    button.addEventListener("click", () => startChat(peer));
    els.searchResult.append(button);
  } catch (error) {
    els.searchResult.textContent = error.message;
    showSearchResult();
  }
});

els.searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  const query = els.searchInput.value.trim();
  if (query.length < 2) {
    hideSearchResult();
    return;
  }

  searchTimer = setTimeout(async () => {
    try {
      els.searchResult.innerHTML = searchSkeletonHtml(3);
      showSearchResult();
      const result = await searchUsers(query);
      if (els.searchInput.value.trim() !== query) return;
      renderSearchResults(result.users || []);
    } catch (error) {
      els.searchResult.textContent = error.message;
      showSearchResult();
    }
  }, 220);
});

async function sendEncryptedMessage(chat, payload) {
  const securedChat = await ensureDirectConversation(chat);
  const box = await encryptPayloadMaybeWorker(payload, state.privateKey, securedChat.publicKey, securedChat.conversationId);
  await api("/api/messages/send", {
    method: "POST",
    body: JSON.stringify({ conversation_id: securedChat.conversationId, box }),
  });
}

async function sendEncryptedFile(chat, payload, file, options = {}) {
  const securedChat = await ensureDirectConversation(chat);
  options.onProgress?.(18);
  if (options.signal?.aborted) throw new DOMException("Upload canceled", "AbortError");
  const encryptionFile = await fileForEncryption(file);
  const fileId = options.fileId || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
  const messagePayload = {
    ...payload,
    file: {
      id: fileId,
      name: file.name,
      mimeType: file.mimeType,
      size: file.size,
      width: file.width || null,
      height: file.height || null,
    },
  };
  options.onProgress?.(34);
  const [messageBox, fileBox] = await Promise.all([
    encryptPayloadMaybeWorker(messagePayload, state.privateKey, securedChat.publicKey, securedChat.conversationId),
    encryptFileDataMaybeWorker(encryptionFile, state.privateKey, securedChat.publicKey, securedChat.conversationId, fileId),
  ]);
  options.onProgress?.(72);
  if (options.signal?.aborted) throw new DOMException("Upload canceled", "AbortError");
  const result = await api("/api/files/send", {
    method: "POST",
    signal: options.signal,
    body: JSON.stringify({
      file_id: fileId,
      conversation_id: securedChat.conversationId,
      message_box: messageBox,
      file_iv: fileBox.iv,
      file_ciphertext: fileBox.ciphertext,
    }),
  });
  options.onProgress?.(96);
  if (!privacySettings().media.noLongFileCache) {
    state.fileData.set(fileId, file.objectUrl || file.dataUrl);
  }
  return { ...result, fileId };
}

async function uploadEncryptedFileChunks(uploadId, ciphertextBytes, options = {}) {
  let uploaded = 0;
  while (uploaded < ciphertextBytes.length) {
    if (options.signal?.aborted) throw new DOMException("Upload canceled", "AbortError");
    const chunk = ciphertextBytes.slice(uploaded, Math.min(uploaded + FILE_UPLOAD_CHUNK_BYTES, ciphertextBytes.length));
    const headers = { "Content-Type": "application/octet-stream" };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    const res = await fetch(`/api/files/upload/${encodeURIComponent(uploadId)}/chunk?offset=${uploaded}`, {
      method: "POST",
      headers,
      body: chunk,
      signal: options.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Chunk upload failed");
    uploaded = data.received_size ?? (uploaded + chunk.length);
    options.onChunkProgress?.(uploaded, ciphertextBytes.length);
  }
}

async function cancelChunkUpload(uploadId) {
  if (!uploadId) return;
  try {
    await api(`/api/files/upload/${encodeURIComponent(uploadId)}`, { method: "DELETE" });
  } catch (_error) {
    // Best-effort cleanup only.
  }
}

async function sendEncryptedFileChunked(chat, payload, file, options = {}) {
  const securedChat = await ensureDirectConversation(chat);
  options.onProgress?.(14);
  if (options.signal?.aborted) throw new DOMException("Upload canceled", "AbortError");
  const encryptionFile = await fileForEncryption(file);
  const fileId = options.fileId || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
  const messagePayload = {
    ...payload,
    file: {
      id: fileId,
      name: file.name,
      mimeType: file.mimeType,
      size: file.size,
      width: file.width || null,
      height: file.height || null,
    },
  };
  const messageBox = await encryptPayloadMaybeWorker(messagePayload, state.privateKey, securedChat.publicKey, securedChat.conversationId);
  options.onProgress?.(26);
  const fileBox = await encryptFileDataBytesMaybeWorker(encryptionFile, state.privateKey, securedChat.publicKey, securedChat.conversationId, fileId);
  options.onProgress?.(42);
  if (options.signal?.aborted) throw new DOMException("Upload canceled", "AbortError");
  const upload = await api("/api/files/upload/start", {
    method: "POST",
    signal: options.signal,
    body: JSON.stringify({
      file_id: fileId,
      conversation_id: securedChat.conversationId,
      message_box: messageBox,
      file_iv: fileBox.iv,
      encrypted_size: fileBox.ciphertextBytes.length,
    }),
  });
  options.onUploadId?.(upload.upload_id);
  await uploadEncryptedFileChunks(upload.upload_id, fileBox.ciphertextBytes, {
    signal: options.signal,
    onChunkProgress: (uploaded, total) => {
      options.onProgress?.(42 + Math.round((uploaded / total) * 52));
    },
  });
  const result = await api(`/api/files/upload/${encodeURIComponent(upload.upload_id)}/finish`, {
    method: "POST",
    signal: options.signal,
  });
  options.onProgress?.(98);
  if (!privacySettings().media.noLongFileCache) {
    state.fileData.set(fileId, file.objectUrl || file.dataUrl);
  }
  return { ...result, fileId };
}

async function addDraftFiles(files) {
  if (editingMessage) {
    editingMessage = null;
    hideComposerNotice();
  }

  const accepted = [];
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      setStatus(els.chatStatus, `Файл слишком большой. Максимум ${formatFileSize(MAX_FILE_BYTES)}`, true);
      continue;
    }
    const preparedFile = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      objectUrl: createManagedObjectUrl(file),
      dataUrl: await fileToDataUrl(file),
    };
    Object.assign(preparedFile, await mediaDimensionsFromUrl(preparedFile));
    accepted.push(preparedFile);
  }

  if (!accepted.length) return;
  draftFiles = [...draftFiles, ...accepted];
  renderAttachmentDrafts();
  els.messageText.focus();
}

async function sendDraftFiles(chat, caption, files = draftFiles, replyToMessage = replyingMessage) {
  for (const [index, file] of files.entries()) {
    const payload = {
      type: "file",
      text: index === 0 ? caption : "",
      replyTo: replyPayload(replyToMessage),
      ...publicOwnProfileFields(),
      recipientUsername: chat.username,
      recipientName: chat.displayName,
    };
    if (isVideoFile(file)) {
      await sendOptimisticVideoFile(chat, payload, file);
    } else {
      await sendEncryptedFile(chat, payload, file);
    }
  }
}

function updatePendingUpload(localId, patch) {
  state.messages = state.messages.map((message) => {
    if (message.id !== localId) return message;
    return {
      ...message,
      payload: {
        ...message.payload,
        upload: {
          ...(message.payload.upload || {}),
          ...patch,
        },
      },
    };
  });
  const uploadBubble = els.messages?.querySelector(`[data-message-id="${CSS.escape(localId)}"]`);
  const progressOverlay = uploadBubble?.querySelector(".uploadProgressOverlay");
  const progress = Number(patch.progress);
  if (progressOverlay && Number.isFinite(progress)) {
    progressOverlay.style.setProperty("--upload-progress", `${Math.max(0, Math.min(100, progress)) * 3.6}deg`);
  }
  if (progressOverlay && Object.keys(patch).every((key) => key === "progress" || key === "status")) {
    const mediaContent = uploadBubble.querySelector(".imageMessage");
    if (mediaContent && patch.status) {
      mediaContent.classList.toggle("uploadingMedia", patch.status !== "sent");
    }
    return;
  }
  renderActiveChatWhenUseful({ force: true, preserveScroll: true, stickToBottom: isMessagesNearBottom() });
}

function removePendingUpload(localId) {
  const pending = pendingUploads.get(localId);
  if (pending?.uploadId) cancelChunkUpload(pending.uploadId);
  pendingUploads.delete(localId);
  const pendingMessage = state.messages.find((message) => message.id === localId);
  const objectUrl = pendingMessage?.payload?.file?.objectUrl;
  if (objectUrl && ![...state.fileData.values()].includes(objectUrl)) {
    revokeManagedObjectUrl(objectUrl);
  }
  state.messages = state.messages.filter((message) => message.id !== localId);
  renderChatList();
  renderActiveChatWhenUseful({ force: true, preserveScroll: true });
}

async function sendOptimisticVideoFile(chat, payload, file) {
  const localId = `pending-${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`}`;
  const fileId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  const controller = new AbortController();
  const createdAt = nowSeconds();
  pendingUploads.set(localId, { controller, uploadId: null });
  const optimisticMessage = {
    id: localId,
    conversation_id: chat.conversationId || "",
    direction: "out",
    peer_id: chat.userId,
    created_at: createdAt,
    read_at: null,
    reactions: [],
    voice_listened_by_me: false,
    voice_listened_by_peer: false,
    payload: {
      ...payload,
      file: {
        id: fileId,
        name: file.name,
        mimeType: file.mimeType,
        size: file.size,
        width: file.width || null,
        height: file.height || null,
        objectUrl: file.objectUrl,
        dataUrl: file.dataUrl,
      },
      upload: {
        status: "uploading",
        progress: 8,
      },
    },
  };
  state.messages.push(optimisticMessage);
  ensureChat({ userId: chat.userId, lastText: "Видео", lastAt: createdAt });
  renderChatList();
  if (!patchActiveChatMessage(optimisticMessage, { wasNearBottom: true, stickToBottom: true })) {
    renderActiveChatWhenUseful({ force: true, preserveScroll: false, stickToBottom: true });
  }
  try {
    const result = await sendEncryptedFileChunked(chat, payload, file, {
      fileId,
      signal: controller.signal,
      onProgress: (progress) => updatePendingUpload(localId, { progress }),
      onUploadId: (uploadId) => {
        const pending = pendingUploads.get(localId);
        if (pending) pending.uploadId = uploadId;
      },
    });
    updatePendingUpload(localId, { progress: 100, status: "sent" });
    window.setTimeout(() => {
      if (isChatSocketConnected() && state.messages.some((message) => message.id === localId)) return;
      pendingUploads.delete(localId);
      removePendingUpload(localId);
      refreshMessagesIfSocketUnavailable({ preserveScroll: true, stickToBottom: true }).catch(() => {});
    }, 220);
    return result;
  } catch (error) {
    if (error.name === "AbortError") {
      removePendingUpload(localId);
      setStatus(els.chatStatus, "Отправка видео отменена");
      return null;
    }
    updatePendingUpload(localId, { status: "error", progress: 0 });
    throw error;
  }
}

async function sendFileMessage(file) {
  const chat = state.chats.get(state.activeChatId);
  if (!chat) {
    setStatus(els.chatStatus, "Сначала выберите чат", true);
    return;
  }
  if (voiceAudioContext) {
    setStatus(els.chatStatus, "Сначала завершите или отмените запись", true);
    return;
  }
  if (file.size > MAX_FILE_BYTES) {
    setStatus(els.chatStatus, `Файл слишком большой. Максимум ${formatFileSize(MAX_FILE_BYTES)}`, true);
    return;
  }

  try {
    setStatus(els.chatStatus, "Шифрую файл...");
    const dataUrl = await fileToDataUrl(file);
    const preparedFile = {
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      dataUrl,
    };
    const payload = {
      type: "file",
      text: "",
      replyTo: replyPayload(replyingMessage),
      ...publicOwnProfileFields(),
      recipientUsername: chat.username,
      recipientName: chat.displayName,
    };
    if (isVideoFile(preparedFile)) {
      await sendOptimisticVideoFile(chat, payload, preparedFile);
    } else {
      await sendEncryptedFile(chat, payload, preparedFile);
    }
    clearComposerMode();
    setStatus(els.chatStatus, "");
    await refreshMessagesIfSocketUnavailable({ preserveScroll: false, stickToBottom: true });
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  }
}

function updateVoiceNotice() {
  const elapsed = (Date.now() - voiceStartedAt) / 1000;
  if (elapsed >= MAX_VOICE_SECONDS && voiceAudioContext && !voiceStopping) {
    stopVoiceRecording();
    return;
  }
  showComposerNotice(`
    <div>
      <strong>Идет запись голосового</strong>
      <p><span class="recordingDot"></span>${formatDuration(elapsed)}</p>
      <div class="recordingWaveform">${voiceWaveformHtml(voiceWaveformLevels)}</div>
    </div>
    <button type="button" data-action="cancel-voice" title="Отменить"><i class="fa-solid fa-xmark"></i></button>
  `);
}

function resetVoiceRecorder() {
  clearInterval(voiceTimer);
  voiceTimer = null;
  voiceStartedAt = 0;
  voiceCancelled = false;
  voiceStopping = false;
  if (voiceProcessor) {
    voiceProcessor.disconnect();
    voiceProcessor.onaudioprocess = null;
    voiceProcessor = null;
  }
  if (voiceSource) {
    voiceSource.disconnect();
    voiceSource = null;
  }
  if (voiceSilenceGain) {
    voiceSilenceGain.disconnect();
    voiceSilenceGain = null;
  }
  if (voiceAudioContext) {
    voiceAudioContext.close().catch(() => {});
    voiceAudioContext = null;
  }
  voiceSamples = [];
  voiceWaveformLevels = [];
  voiceSampleRate = 44100;
  if (voiceStream) {
    voiceStream.getTracks().forEach((track) => track.stop());
    voiceStream = null;
  }
  els.voiceButton.classList.remove("recording");
  els.voiceButton.innerHTML = '<i class="fa-solid fa-microphone"></i>';
}

async function startVoiceRecording() {
  const chat = state.chats.get(state.activeChatId);
  if (!chat) {
    setStatus(els.chatStatus, "Сначала выберите чат", true);
    return;
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!navigator.mediaDevices?.getUserMedia || !AudioContextClass) {
    setStatus(els.chatStatus, "Запись голоса не поддерживается этим браузером", true);
    return;
  }

  try {
    voiceStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: true,
      },
    });
    voiceAudioContext = new AudioContextClass();
    await voiceAudioContext.resume();
    voiceSampleRate = voiceAudioContext.sampleRate;
    voiceSource = voiceAudioContext.createMediaStreamSource(voiceStream);
    voiceProcessor = voiceAudioContext.createScriptProcessor(VOICE_BUFFER_SIZE, 1, 1);
    voiceSilenceGain = voiceAudioContext.createGain();
    voiceSilenceGain.gain.value = 0;
    voiceSamples = [];
    voiceWaveformLevels = [];
    voiceCancelled = false;
    voiceStopping = false;
    voiceProcessor.onaudioprocess = (event) => {
      if (voiceCancelled || voiceStopping) return;
      const input = event.inputBuffer.getChannelData(0);
      voiceSamples.push(new Float32Array(input));
      pushVoiceWaveformLevel(input);
    };
    voiceSource.connect(voiceProcessor);
    voiceProcessor.connect(voiceSilenceGain);
    voiceSilenceGain.connect(voiceAudioContext.destination);
    voiceStartedAt = Date.now();
    els.voiceButton.classList.add("recording");
    els.voiceButton.innerHTML = '<i class="fa-solid fa-stop"></i>';
    updateVoiceNotice();
    voiceTimer = setInterval(updateVoiceNotice, 120);
    setStatus(els.chatStatus, "");
  } catch (_error) {
    resetVoiceRecorder();
    setStatus(els.chatStatus, "Не удалось получить доступ к микрофону", true);
  }
}

function stopVoiceRecording() {
  if (!voiceAudioContext || voiceStopping) return;
  voiceStopping = true;
  clearInterval(voiceTimer);
  voiceTimer = null;
  sendRecordedVoice(state.chats.get(state.activeChatId)).catch((error) => setStatus(els.chatStatus, error.message, true));
}

function cancelVoiceRecording() {
  voiceCancelled = true;
  voiceStopping = true;
  resetVoiceRecorder();
  if (replyingMessage) {
    startReplyMessage(replyingMessage);
  } else {
    hideComposerNotice();
  }
  setStatus(els.chatStatus, "Запись отменена");
}

async function sendRecordedVoice(chat) {
  if (!chat) {
    resetVoiceRecorder();
    clearComposerMode();
    return;
  }
  const samples = mergeVoiceSamples(voiceSamples);
  const sampleRate = voiceSampleRate;
  const duration = samples.length / sampleRate;
  const waveform = samplesToVoiceWaveform(samples);
  clearInterval(voiceTimer);
  voiceTimer = null;
  resetVoiceRecorder();
  showComposerNotice(`
    <div>
      <strong>Отправляю голосовое</strong>
      <p>${formatDuration(duration)}</p>
    </div>
  `);

  if (!samples.length || duration < 0.2) {
    clearComposerMode();
    setStatus(els.chatStatus, "Запись пустая", true);
    return;
  }

  const mimeType = "audio/wav";
  const audioBlob = encodeWav(samples, sampleRate);
  const dataUrl = await blobToDataUrl(audioBlob);
  const payload = {
    type: "voice",
    text: "",
    replyTo: replyPayload(replyingMessage),
    voice: { dataUrl, mimeType, duration: Math.round(duration), waveform },
    ...publicOwnProfileFields(),
    recipientUsername: chat.username,
    recipientName: chat.displayName,
  };
  await sendEncryptedMessage(chat, payload);
  clearComposerMode();
  setStatus(els.chatStatus, "");
  await refreshMessagesIfSocketUnavailable({ preserveScroll: false, stickToBottom: true });
}

els.messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const chat = state.chats.get(state.activeChatId);
  const text = els.messageText.value.trim();
  if (voiceAudioContext) {
    setStatus(els.chatStatus, "Сначала завершите или отмените запись", true);
    return;
  }
  if (!chat) return;
  if (!text && !draftFiles.length) return;

  try {
    stopTyping();
    if (draftFiles.length) {
      const filesToSend = [...draftFiles];
      const replyToMessage = replyingMessage;
      const shouldSendInBackground = filesToSend.every(isVideoFile);
      if (shouldSendInBackground) {
        els.messageText.value = "";
        resizeMessageInput();
        clearComposerMode();
        setStatus(els.chatStatus, "");
        sendDraftFiles(chat, text, filesToSend, replyToMessage)
          .then(() => {
            setStatus(els.chatStatus, "");
          })
          .catch((error) => {
            setStatus(els.chatStatus, error.message, true);
          });
        return;
      }

      setStatus(els.chatStatus, "Шифрую вложения...");
      await sendDraftFiles(chat, text, filesToSend, replyToMessage);
      els.messageText.value = "";
      resizeMessageInput();
      clearComposerMode();
      setStatus(els.chatStatus, "");
      await refreshMessagesIfSocketUnavailable({ preserveScroll: false, stickToBottom: true });
      return;
    }

    setStatus(els.chatStatus, "Шифрую сообщение...");
    if (editingMessage) {
      const payload = {
        ...editingMessage.payload,
        text,
        edited: true,
      };
      const securedChat = await ensureDirectConversation(chat);
      const box = await encryptPayloadMaybeWorker(
        payload,
        state.privateKey,
        editingMessage.peer_public_key || securedChat.publicKey,
        editingMessage.conversation_id || securedChat.conversationId,
      );
      await api(`/api/messages/${editingMessage.id}/edit`, {
        method: "POST",
        body: JSON.stringify({ box }),
      });
      els.messageText.value = "";
      resizeMessageInput();
      clearComposerMode();
      setStatus(els.chatStatus, "Сообщение изменено");
      await refreshMessagesIfSocketUnavailable({ preserveScroll: false, stickToBottom: true });
      return;
    }

    const payload = {
      text,
      replyTo: replyPayload(replyingMessage),
      ...publicOwnProfileFields(),
      recipientUsername: chat.username,
      recipientName: chat.displayName,
    };
    await sendEncryptedMessage(chat, payload);
    els.messageText.value = "";
    resizeMessageInput();
    setStatus(els.chatStatus, "");
    await refreshMessagesIfSocketUnavailable({ preserveScroll: false, stickToBottom: true });
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  }
});

els.messageText.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    els.messageForm.requestSubmit();
  }
});

els.messageText.addEventListener("input", () => {
  resizeMessageInput();
  if (!els.messageText.value.trim()) {
    stopTyping();
    return;
  }
  sendTypingStarted();
  scheduleTypingStop();
});

chatSearchInput.addEventListener("input", () => {
  chatSearch.query = chatSearchInput.value;
  chatSearch.currentMessageId = null;
  renderActiveChat({ preserveScroll: true, focusSearchResult: true, force: true });
});

chatSearchInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    closeChatSearch();
  }
});

chatSearchFilterButton.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  toggleChatSearchFilters();
});

chatSearchPreviousButton.addEventListener("click", () => moveChatSearchResult(-1));
chatSearchNextButton.addEventListener("click", () => moveChatSearchResult(1));

chatSearchPeriod.addEventListener("change", () => {
  chatSearchDateRange.classList.toggle("hidden", chatSearchPeriod.value !== "custom");
});

chatSearchFiltersPopover.addEventListener("click", (event) => {
  if (event.target === chatSearchFiltersPopover) {
    chatSearch.filtersOpen = false;
    chatSearchFiltersPopover.classList.add("hidden");
    return;
  }
  const typeButton = event.target.closest("[data-chat-search-type]");
  if (typeButton) {
    chatSearchFiltersPopover.dataset.selectedType = typeButton.dataset.chatSearchType;
    chatSearchFiltersPopover.querySelectorAll("[data-chat-search-type]").forEach((button) => {
      button.classList.toggle("active", button === typeButton);
    });
    return;
  }
  const actionButton = event.target.closest("[data-chat-search-filter-action]");
  if (!actionButton) return;
  const { chatSearchFilterAction: action } = actionButton.dataset;
  if (action === "close") {
    chatSearch.filtersOpen = false;
    chatSearchFiltersPopover.classList.add("hidden");
  } else if (action === "reset") {
    resetChatSearchFilters();
  } else if (action === "apply") {
    applyChatSearchFilters();
  }
});

els.attachButton.addEventListener("click", () => {
  const chat = state.chats.get(state.activeChatId);
  if (!chat) {
    setStatus(els.chatStatus, "Сначала выберите чат", true);
    return;
  }
  filePicker.click();
});

filePicker.addEventListener("change", async () => {
  const files = [...(filePicker.files || [])];
  filePicker.value = "";
  if (!files.length) return;
  await addDraftFiles(files);
});

attachmentDraftPanel.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-draft-id]");
  if (!button) return;
  draftFiles = draftFiles.filter((item) => {
    const shouldRemove = item.id === button.dataset.draftId;
    if (shouldRemove) revokeManagedObjectUrl(item.objectUrl);
    return !shouldRemove;
  });
  renderAttachmentDrafts();
});

pinnedPanel.addEventListener("click", async (event) => {
  const listButton = event.target.closest(".pinnedListButton");
  if (listButton) {
    openPinnedList();
    return;
  }
  const closeButton = event.target.closest(".pinnedClose");
  if (closeButton) {
    const pinId = pinnedPanel.dataset.pinId;
    if (!pinId) return;
    try {
      await removePinnedMessage(pinId);
    } catch (error) {
      setStatus(els.chatStatus, error.message, true);
    }
    return;
  }
  jumpToPinnedMessage();
});

selectionPanel.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "delete-selected") {
    showDeleteSelectedConfirm();
    return;
  }
  if (action === "forward-selected") {
    startForwardSelectedMessages();
  }
});

pinnedListPanel.addEventListener("click", (event) => {
  const closeButton = event.target.closest('[data-action="close-pinned-list"]');
  if (closeButton) {
    closePinnedList();
    return;
  }
  const item = event.target.closest(".pinnedListItem");
  if (!item) return;
  const removeButton = event.target.closest(".pinnedListRemove");
  if (removeButton) {
    const pinId = item.dataset.pinId;
    if (!pinId) return;
    removePinnedMessage(pinId)
      .then(() => openPinnedList())
      .catch((error) => setStatus(els.chatStatus, error.message, true));
    return;
  }
  const messageId = item.dataset.messageId;
  closePinnedListAndJump(messageId);
});

els.voiceButton.addEventListener("click", () => {
  if (voiceAudioContext) {
    stopVoiceRecording();
  } else {
    startVoiceRecording();
  }
});

async function decryptMessageItem(item) {
  const peerPublic = item.peer_public_key;
  const payload = await decryptPayloadMaybeWorker(item.box, state.privateKey, peerPublic, {
    conversationId: item.conversation_id,
  });
  if (payload.type === "file" && payload.file?.id) {
    if (isImageFile(payload.file) || isVideoFile(payload.file)) {
      payload.file.lazy = true;
    } else {
      try {
        payload.file.objectUrl = await loadEncryptedFile(
          payload.file,
          state.privateKey,
          peerPublic,
          item.conversation_id,
        );
      } catch (_error) {
        payload.file.loadError = true;
      }
    }
  }
  const peerUsername = item.direction === "out" ? payload.recipientUsername : payload.senderUsername;
  const peerName = item.direction === "out" ? payload.recipientName : payload.senderName;
  ensureChat(applyPublicProfileToChat({
    userId: item.peer_id,
    username: peerUsername || item.peer_id,
    displayName: peerName,
    conversationId: item.conversation_id,
    publicKey: item.peer_public_key,
    presence: item.peer_presence,
    avatar: item.direction === "out" ? undefined : payload.senderAvatar,
    avatarShape: item.direction === "out" ? undefined : payload.senderAvatarShape,
    presenceMode: item.direction === "out" ? undefined : payload.senderPresenceMode,
    description: item.direction === "out" ? undefined : payload.senderDescription,
    lastText: chatPreviewText(payload),
    lastAt: item.created_at,
  }, item.peer_public_profile || {}));
  return { ...item, payload, peerUsername, peerName };
}

function cleanupEmptyMessageGroup(node) {
  const group = node?.closest?.(".messageGroup");
  if (group && !group.querySelector(".bubble")) {
    group.remove();
  }
}

function removeRenderedMessageNode(messageId) {
  const node = els.messages.querySelector(`[data-message-id="${CSS.escape(String(messageId))}"]`);
  if (!node) return false;
  const group = node.closest(".messageGroup");
  node.remove();
  if (group && !group.querySelector(".bubble")) {
    group.remove();
  }
  return true;
}

function patchActiveChatMessage(message, options = {}) {
  const chat = state.chats.get(state.activeChatId);
  if (!chat || message.peer_id !== chat.userId || chatSearch.active) return false;

  const wasNearBottom = options.wasNearBottom ?? isMessagesNearBottom();
  const previousScrollHeight = els.messages.scrollHeight;
  const activeMessages = state.messages.filter((item) => item.peer_id === chat.userId);
  const messageIndex = activeMessages.findIndex((item) => item.id === message.id);
  const nextMessage = activeMessages[messageIndex + 1];
  const existingNode = els.messages.querySelector(`[data-message-id="${CSS.escape(String(message.id))}"]`);
  const shouldStickToBottom = Boolean(options.stickToBottom || wasNearBottom);

  for (const removedId of options.removedMessageIds || []) {
    removeRenderedMessageNode(removedId);
  }

  if (existingNode) {
    const nextNode = createMessageBubble(message);
    existingNode.replaceWith(nextNode);
    cleanupEmptyMessageGroup(existingNode);
  } else {
    if (nextMessage) return false;
    const directionClass = message.direction === "out" ? "out" : "in";
    let group = els.messages.lastElementChild?.classList?.contains("messageGroup")
      && els.messages.lastElementChild.classList.contains(directionClass)
      ? els.messages.lastElementChild
      : null;
    if (!group) {
      group = document.createElement("section");
      group.className = `messageGroup ${directionClass}`;
      els.messages.append(group);
    }
    group.append(createMessageBubble(message));
  }

  updateChatSearchPanel(activeMessages.length, getChatSearchMatches(activeMessages));
  if (shouldStickToBottom) {
    els.messages.scrollTop = els.messages.scrollHeight;
  } else {
    els.messages.scrollTop += els.messages.scrollHeight - previousScrollHeight;
  }
  lastActiveChatRenderSignature = activeChatRenderSignature();
  pendingActiveChatRender = false;
  return true;
}

let lazyMediaObserver = null;

function isLazyPreviewMedia(message) {
  const file = message?.payload?.file;
  return message?.payload?.type === "file"
    && file?.id
    && !fileDisplayUrl(file)
    && !file.loadError
    && privacySettings().media.previewMedia
    && (isImageFile(file) || isVideoFile(file));
}

function getLazyMediaObserver() {
  if (lazyMediaObserver) return lazyMediaObserver;
  lazyMediaObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      lazyMediaObserver.unobserve(entry.target);
      const messageId = entry.target.dataset.lazyMediaMessageId;
      loadVisibleMessageMedia(messageId).catch((error) => {
        setStatus(els.chatStatus, error.message || "Не удалось загрузить медиа", true);
      });
    });
  }, {
    root: els.messages,
    rootMargin: "260px 0px",
    threshold: 0.01,
  });
  return lazyMediaObserver;
}

function observeLazyMediaBubble(bubble, message) {
  if (!isLazyPreviewMedia(message)) return;
  const placeholder = bubble.querySelector("[data-lazy-media-message-id]");
  if (!placeholder) return;
  if (!("IntersectionObserver" in window)) {
    loadVisibleMessageMedia(message.id).catch((error) => {
      setStatus(els.chatStatus, error.message || "Не удалось загрузить медиа", true);
    });
    return;
  }
  getLazyMediaObserver().observe(placeholder);
}

async function loadVisibleMessageMedia(messageId) {
  if (!messageId) return;
  let targetMessage = state.messages.find((message) => message.id === messageId);
  if (!isLazyPreviewMedia(targetMessage)) return;
  const file = targetMessage.payload.file;
  const bubble = els.messages.querySelector(`[data-message-id="${CSS.escape(String(messageId))}"]`);
  bubble?.querySelector(".mediaLazyPlaceholder")?.classList.add("loading");
  try {
    const objectUrl = await loadEncryptedFile(
      file,
      state.privateKey,
      targetMessage.peer_public_key,
      targetMessage.conversation_id,
    );
    let updatedMessage = null;
    state.messages = state.messages.map((message) => {
      if (message.id !== messageId) return message;
      updatedMessage = {
        ...message,
        payload: {
          ...message.payload,
          file: {
            ...message.payload.file,
            objectUrl,
            lazy: false,
            loadError: false,
          },
        },
      };
      return updatedMessage;
    });
    if (updatedMessage && !patchActiveChatMessage(updatedMessage, { wasNearBottom: isMessagesNearBottom() })) {
      renderActiveChatWhenUseful({ preserveScroll: true });
    }
  } catch (_error) {
    state.messages = state.messages.map((message) => {
      if (message.id !== messageId) return message;
      return {
        ...message,
        payload: {
          ...message.payload,
          file: {
            ...message.payload.file,
            lazy: false,
            loadError: true,
          },
        },
      };
    });
    targetMessage = state.messages.find((message) => message.id === messageId);
    if (targetMessage && !patchActiveChatMessage(targetMessage, { wasNearBottom: isMessagesNearBottom() })) {
      renderActiveChatWhenUseful({ preserveScroll: true });
    }
  }
}

async function upsertSocketMessage(item, options = {}) {
  const wasNearBottom = isMessagesNearBottom();
  const message = await decryptMessageItem(item);
  const deliveredFileId = message.payload?.file?.id;
  const removedMessageIds = [];
  if (deliveredFileId) {
    state.messages = state.messages.filter((existing) => {
      const shouldRemove = existing.payload?.upload && existing.payload?.file?.id === deliveredFileId;
      if (shouldRemove) removedMessageIds.push(existing.id);
      return !shouldRemove;
    });
    for (const [localId] of pendingUploads) {
      if (!state.messages.some((existing) => existing.id === localId)) {
        pendingUploads.delete(localId);
      }
    }
  }
  const index = state.messages.findIndex((existing) => existing.id === message.id);
  if (index >= 0) {
    state.messages[index] = message;
  } else {
    state.messages.push(message);
  }
  state.messages.sort((a, b) => a.created_at - b.created_at);
  renderChatList();
  if (!patchActiveChatMessage(message, {
    removedMessageIds,
    wasNearBottom,
    stickToBottom: Boolean(options.stickToBottom),
  })) {
    renderActiveChatWhenUseful({
      preserveScroll: !options.stickToBottom,
      stickToBottom: Boolean(options.stickToBottom || wasNearBottom),
    });
  }
}

function updateMessagePagination(result, options = {}) {
  const peerId = result.pagination?.peer_id || options.peerId;
  if (!peerId) return;
  const existing = state.messagePages.get(peerId) || {};
  state.messagePages.set(peerId, {
    ...existing,
    hasMore: Boolean(result.pagination?.has_more),
    oldestAt: result.pagination?.oldest_at ?? existing.oldestAt ?? null,
    loaded: true,
    loading: false,
  });
}

function mergeLoadedMessages(decrypted, options = {}) {
  const pendingMessages = state.messages.filter((message) => message.payload?.upload);
  const deliveredFileIds = new Set(decrypted.map((message) => message.payload?.file?.id).filter(Boolean));
  let baseMessages = state.messages;
  if (options.peerId && !options.before) {
    baseMessages = state.messages.filter((message) => message.peer_id !== options.peerId);
  }
  const byId = new Map();
  [...baseMessages, ...decrypted, ...pendingMessages.filter((message) => !deliveredFileIds.has(message.payload?.file?.id))]
    .forEach((message) => {
      byId.set(message.id, message);
    });
  state.messages = [...byId.values()].sort((a, b) => a.created_at - b.created_at);
}

function messagesPageFor(peerId) {
  return state.messagePages.get(peerId) || {
    hasMore: true,
    oldestAt: null,
    loaded: false,
    loading: false,
  };
}

async function ensureChatMessagesLoaded(peerId) {
  if (!peerId) return;
  const page = messagesPageFor(peerId);
  if (page.loaded || page.loading) return;
  state.messagePages.set(peerId, { ...page, loading: true });
  try {
    await loadMessages({ peerId, preserveScroll: false, stickToBottom: true });
  } finally {
    const latest = messagesPageFor(peerId);
    state.messagePages.set(peerId, { ...latest, loading: false });
  }
}

async function loadOlderMessages(peerId) {
  if (!peerId || chatSearch.active) return;
  const page = messagesPageFor(peerId);
  if (!page.loaded || !page.hasMore || page.loading || !page.oldestAt) return;
  const previousScrollHeight = els.messages.scrollHeight;
  const previousScrollTop = els.messages.scrollTop;
  state.messagePages.set(peerId, { ...page, loading: true });
  try {
    await loadMessages({
      peerId,
      before: page.oldestAt,
      preserveScroll: true,
      prepend: true,
    });
    requestAnimationFrame(() => {
      els.messages.scrollTop = els.messages.scrollHeight - previousScrollHeight + previousScrollTop;
    });
  } finally {
    const latest = messagesPageFor(peerId);
    state.messagePages.set(peerId, { ...latest, loading: false });
  }
}

async function loadMessages(options = {}) {
  if (!state.token) return;
  const keepCurrentPlayer = isVoicePlaybackActive();
  const knownReactionKeys = new Set(
    state.messages.flatMap((message) => (
      (message.reactions || []).map((reaction) => reactionAnimationKey(message.id, reaction))
    )),
  );
  const shouldDetectNewReactions = state.messages.length > 0;
  try {
    const params = new URLSearchParams();
    params.set("limit", String(options.limit || MESSAGE_PAGE_SIZE));
    if (options.peerId) params.set("peer_id", options.peerId);
    if (options.before) params.set("before", String(options.before));
    const result = await api(`/api/messages?${params.toString()}`);
    const decrypted = [];
    for (const item of result.messages) {
      try {
        decrypted.push(await decryptMessageItem(item));
      } catch (_error) {
        decrypted.push({ ...item, payload: { text: "[не удалось расшифровать]" } });
      }
    }
    mergeLoadedMessages(decrypted, options);
    updateMessagePagination(result, options);
    if (shouldDetectNewReactions) {
      state.messages.forEach((message) => {
        (message.reactions || []).forEach((reaction) => {
          const key = reactionAnimationKey(message.id, reaction);
          if (!knownReactionKeys.has(key)) {
            pendingReactionAnimationKeys.add(key);
          }
        });
      });
    }
    state.pins = result.pins || [];
    applyChatSettings(result.chat_settings || []);
    renderChatList();
    if (!keepCurrentPlayer && !isVoicePlaybackActive()) {
      renderActiveChatWhenUseful({
        preserveScroll: options.preserveScroll !== false,
        stickToBottom: Boolean(options.stickToBottom),
      });
    }
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  }
}

function renderChatList() {
  const chats = [...state.chats.values()].sort((a, b) => {
    const pinnedDiff = Number(Boolean(b.pinnedAt)) - Number(Boolean(a.pinnedAt));
    if (pinnedDiff) return pinnedDiff;
    if (a.pinnedAt || b.pinnedAt) return (b.pinnedAt || 0) - (a.pinnedAt || 0);
    return (b.lastAt || 0) - (a.lastAt || 0);
  });
  els.chatList.innerHTML = "";
  if (!chats.length) {
    const empty = document.createElement("div");
    empty.className = "emptyList";
    empty.innerHTML = `
      <span><i class="fa-regular fa-comment-dots"></i></span>
      <strong>Диалогов пока нет</strong>
      <p>Найдите пользователя сверху, чтобы начать защищенный чат.</p>
    `;
    els.chatList.append(empty);
    return;
  }

  for (const chat of chats) {
    const unreadCount = unreadCountForChat(chat.userId);
    const latestMessage = state.messages
      .filter((message) => message.peer_id === chat.userId)
      .sort((a, b) => b.created_at - a.created_at)[0];
    const latestAt = latestMessage?.created_at || chat.lastAt;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `chatItem ${chat.userId === state.activeChatId ? "active" : ""} ${chat.pinnedAt ? "pinned" : ""}`;
    button.innerHTML = `
      ${avatarHtml(chat.avatar, "avatarSmall", chat.avatarShape, chat.presenceMode)}
      <span class="chatNameLine">
        <strong>${escapeHtml(chatTitle(chat))}</strong>
        ${chat.mutedAt ? '<i class="fa-regular fa-bell-slash chatMutedIcon" aria-label="Уведомления отключены"></i>' : ""}
      </span>
      ${latestAt ? `<span class="chatLastMeta">${chatListReadReceiptHtml(latestMessage)}<time>${timeOnly(latestAt)}</time></span>` : ""}
      <span class="chatPreviewLine">
        <span class="chatPreviewText">${chat.lastText ? escapeHtml(chat.lastText) : "Чат открыт"}</span>
      </span>
      ${unreadCount ? `<span class="chatUnreadBadge">${unreadCount > 99 ? "99+" : unreadCount}</span>` : ""}
      ${chat.pinnedAt ? '<span class="chatPinnedIcon" aria-hidden="true"><i class="fa-solid fa-thumbtack"></i></span>' : ""}
    `;
    button.addEventListener("contextmenu", (event) => showChatContextMenu(event, chat));
    bindMobileChatLongPress(button, chat);
    button.addEventListener("click", async () => {
      if (ignoreNextChatItemClick) {
        ignoreNextChatItemClick = false;
        return;
      }
      hideChatContextMenu();
      if (state.activeChatId !== chat.userId) {
        closeChatSearch({ render: false });
        selectionMode = false;
        selectedMessageIds.clear();
      }
      state.activeChatId = chat.userId;
      renderChatList();
      renderActiveChat({ loading: !messagesPageFor(chat.userId).loaded });
      openActiveChatOnMobile();
      ensureChatMessagesLoaded(chat.userId).catch((error) => setStatus(els.chatStatus, error.message, true));
      if (pendingForwardMessages.length) {
        try {
          await forwardPendingMessagesToChat(chat);
        } catch (error) {
          pendingForwardMessages = [];
          setStatus(els.chatStatus, error.message, true);
        }
      }
    });
    els.chatList.append(button);
  }
}

function createMessageBubble(message) {
  const bubble = document.createElement("article");
  const isSelected = selectedMessageIds.has(message.id);
  const isSearchTarget = chatSearch.active && chatSearch.currentMessageId === message.id;
  bubble.className = `bubble ${selectionMode ? "selectable" : ""} ${isSelected ? "selected" : ""} ${isSearchTarget ? "searchTarget" : ""}`;
  bubble.dataset.messageId = message.id;
  bubble.addEventListener("contextmenu", (event) => showMessageContextMenu(event, message));
  bindMobileMessageLongPress(bubble, message);
  bubble.addEventListener("dblclick", (event) => {
    event.preventDefault();
    toggleMessageSelection(message);
  });
  if (selectionMode) {
    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = `messageSelectToggle ${isSelected ? "checked" : ""}`;
    selectButton.title = isSelected ? "Снять выбор" : "Выбрать сообщение";
    selectButton.innerHTML = isSelected ? '<i class="fa-solid fa-check"></i>' : "";
    selectButton.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleMessageSelection(message);
    });
    bubble.append(selectButton);
  }
  const bubbleInner = document.createElement("div");
  bubbleInner.className = "bubbleInner";
  bubble.append(bubbleInner);
  if (message.payload.replyTo) {
    const reply = document.createElement("div");
    reply.className = "replyInMessage";
    reply.innerHTML = `
      <strong>${escapeHtml(message.payload.replyTo.author || "Сообщение")}</strong>
      <span>${escapeHtml(message.payload.replyTo.preview || "")}</span>
    `;
    bubbleInner.append(reply);
  }
  const messageMain = document.createElement("div");
  messageMain.className = "messageMain";
  const content = document.createElement("div");
  content.className = "messageContent";
  const filePayload = message.payload.file;
  const isPreviewMedia = message.payload.type === "file"
    && filePayload
    && privacySettings().media.previewMedia
    && (isImageFile(filePayload) || isVideoFile(filePayload));
  if (message.payload.type === "voice" && message.payload.voice?.dataUrl) {
    const voice = message.payload.voice;
    const duration = voice.duration || 0;
    const hasUnlistenedDot = shouldShowVoiceUnlistenedDot(message);
    content.classList.add("voiceMessage");
    content.dataset.voiceDuration = String(duration);
    content.innerHTML = `
      <button class="voicePlayButton" type="button" title="Прослушать"><i class="fa-solid fa-play"></i></button>
      <div class="voiceBody">
        <div class="voiceWaveform">${voiceWaveformHtml(voice.waveform || Math.round(duration))}</div>
        <div class="voiceInfo"><span>${formatDuration(duration)}</span>${hasUnlistenedDot ? '<i class="voiceUnlistenedDot" aria-hidden="true"></i>' : ""}</div>
      </div>
      <audio preload="metadata" src="${escapeHtml(voice.dataUrl)}"></audio>
    `;
    const voiceAudio = content.querySelector("audio");
    const voiceButton = content.querySelector(".voicePlayButton");
    const voiceIcon = voiceButton.querySelector("i");
    voiceButton.addEventListener("click", () => {
      if (voiceAudio.paused) {
        voiceAudio.play().catch(() => setStatus(els.chatStatus, "Не удалось воспроизвести голосовое сообщение", true));
      } else {
        voiceAudio.pause();
      }
    });
    voiceAudio.addEventListener("play", () => {
      voiceIcon.className = "fa-solid fa-pause";
      content.classList.add("playing");
      markVoiceListened(message).catch(() => {});
      if (message.direction === "in") {
        content.querySelector(".voiceUnlistenedDot")?.remove();
        message.voice_listened_by_me = true;
      }
      updateVoicePlaybackProgress(content, voiceAudio);
    });
    voiceAudio.addEventListener("timeupdate", () => {
      updateVoicePlaybackProgress(content, voiceAudio);
    });
    voiceAudio.addEventListener("pause", () => {
      voiceIcon.className = "fa-solid fa-play";
      content.classList.remove("playing");
      updateVoicePlaybackProgress(content, voiceAudio);
    });
    voiceAudio.addEventListener("ended", () => {
      voiceAudio.currentTime = 0;
      voiceIcon.className = "fa-solid fa-play";
      content.classList.remove("playing");
      updateVoicePlaybackProgress(content, voiceAudio);
    });
    voiceAudio.addEventListener("error", () => {
      setStatus(els.chatStatus, "Не удалось воспроизвести голосовое сообщение", true);
    });
  } else if (message.payload.type === "file" && isPreviewMedia) {
    const file = message.payload.file;
    const caption = message.payload.text || "";
    const upload = message.payload.upload;
    const uploadProgress = Math.max(0, Math.min(100, Number(upload?.progress || 0)));
    const sourceUrl = fileDisplayUrl(file);
    content.classList.add("imageMessage");
    content.classList.toggle("videoMessage", isVideoFile(file));
    content.classList.toggle("uploadingMedia", Boolean(upload && upload.status !== "sent"));
    content.classList.toggle("lazyMediaMessage", Boolean(!sourceUrl && !file.loadError));
    bubble.classList.add("bubble--media");
    messageMain.classList.add("messageMain--media");
    messageMain.classList.toggle("messageMain--caption", Boolean(caption));
    if (sourceUrl) {
      const previewTag = upload ? "div" : "button";
      content.innerHTML = `
        <${previewTag} class="imagePreviewButton" ${mediaAspectRatioStyle(file)} ${upload ? "" : `type="button" title="${isVideoFile(file) ? "Открыть видео" : "Открыть изображение"}"`}>
          ${
            isVideoFile(file)
              ? upload
                ? `<video src="${escapeHtml(sourceUrl)}" preload="metadata" muted playsinline></video><span class="uploadProgressOverlay" style="--upload-progress:${uploadProgress * 3.6}deg"><span class="uploadProgressRing"></span><button class="uploadCancelButton" type="button" data-cancel-upload="${escapeHtml(message.id)}" title="Отменить отправку"><i class="fa-solid fa-xmark"></i></button></span>`
                : `<video src="${escapeHtml(sourceUrl)}" preload="metadata" muted playsinline></video><span class="videoPlayOverlay"><i class="fa-solid fa-play"></i></span>`
              : `<img src="${escapeHtml(sourceUrl)}" alt="${escapeHtml(file.name || "Изображение")}" loading="lazy" />`
          }
          ${caption ? `<span class="imageCaption">${escapeHtml(caption)}</span>` : ""}
        </${previewTag}>
      `;
      if (!upload) {
        content.querySelector(".imagePreviewButton").addEventListener("click", () => openMediaViewer(file));
      }
    } else if (file.loadError) {
      content.innerHTML = `
        <div class="imagePreviewButton mediaLazyPlaceholder mediaLazyPlaceholder--error" ${mediaAspectRatioStyle(file)}>
          <span class="mediaLazyLoader"><span>✕</span></span>
          ${caption ? `<span class="imageCaption">${escapeHtml(caption)}</span>` : ""}
        </div>
      `;
    } else {
      content.innerHTML = `
        <div class="imagePreviewButton mediaLazyPlaceholder mediaSkeletonPreview" ${mediaAspectRatioStyle(file)} data-lazy-media-message-id="${escapeHtml(message.id)}">
          ${caption ? `<span class="imageCaption">${escapeHtml(caption)}</span>` : ""}
        </div>
      `;
    }
  } else if (message.payload.type === "file" && fileDisplayUrl(message.payload.file)) {
    const file = message.payload.file;
    const sourceUrl = fileDownloadUrl(file);
    content.classList.add("fileMessage");
    content.innerHTML = `
      <span class="fileIcon"><i class="fa-solid fa-file"></i></span>
      <span class="fileDetails">
        <strong>${escapeHtml(file.name || "Файл")}</strong>
        <span>${escapeHtml(formatFileSize(file.size || 0))}</span>
      </span>
      <a class="fileDownloadButton" href="${escapeHtml(sourceUrl)}" download="${escapeHtml(file.name || "file")}" title="Скачать">
        <i class="fa-solid fa-download"></i>
      </a>
    `;
    if (message.payload.text) {
      content.insertAdjacentHTML("beforeend", `<p class="fileCaption">${escapeHtml(message.payload.text)}</p>`);
    }
    content.addEventListener("click", (event) => {
      if (event.target.closest(".fileDownloadButton")) return;
      const opened = window.open(sourceUrl, "_blank", "noopener,noreferrer");
      if (!opened) {
        setStatus(els.chatStatus, "Не удалось открыть файл. Разрешите всплывающие окна.", true);
      }
    });
  } else if (message.payload.type === "file") {
    content.classList.add("fileMessage");
    content.innerHTML = `
      <span class="fileIcon"><i class="fa-solid fa-file-circle-exclamation"></i></span>
      <span class="fileDetails">
        <strong>${escapeHtml(message.payload.file?.name || "Файл")}</strong>
        <span>Не удалось загрузить зашифрованный файл</span>
      </span>
    `;
  } else {
    content.textContent = message.payload.text || "";
  }
  const meta = createMessageMeta(message);
  const reactionsHtml = renderMessageReactions(message);
  if (reactionsHtml) {
    const bottom = document.createElement("div");
    bottom.className = "messageBottom";
    bottom.insertAdjacentHTML("beforeend", reactionsHtml);
    if (isPreviewMedia) {
      messageMain.append(content, meta, bottom);
    } else {
      messageMain.classList.add("messageMain--with-reactions");
      bottom.append(meta);
      messageMain.append(content, bottom);
    }
  } else {
    messageMain.append(content, meta);
  }
  bubbleInner.append(messageMain);
  observeLazyMediaBubble(bubble, message);
  return bubble;
}

function renderActiveChat(options = {}) {
  const chat = state.chats.get(state.activeChatId);
  const shouldPreserveScroll = options.preserveScroll && chat;
  const previousScrollTop = els.messages.scrollTop;
  const shouldStickToBottom = options.stickToBottom || !shouldPreserveScroll;
  els.messages.innerHTML = "";
  els.messageForm.classList.toggle("disabled", !chat);
  els.messageText.disabled = !chat;

  if (!chat) {
    closeChatSearch({ render: false });
    els.chatAvatar.classList.add("hidden");
    renderPinnedPanel();
    els.chatHeader.classList.remove("clickable");
    els.chatHeader.onclick = null;
    els.chatHeader.innerHTML = '<div class="avatar avatarHeader hidden" id="chatAvatar"></div>';
    els.chatAvatar = document.querySelector("#chatAvatar");
    els.messages.innerHTML = '<div class="emptyChatState"><i class="fa-regular fa-comments"></i><h2>Выберите чат</h2><p>Найдите пользователя слева или откройте сохраненный диалог.</p></div>';
    lastActiveChatRenderSignature = activeChatRenderSignature();
    pendingActiveChatRender = false;
    return;
  }

  const presence = presenceInfo(chat.presence);
  const isTyping = (state.typingPeers.get(chat.userId) || 0) > Date.now();
  const presenceText = isTyping ? "печатает..." : presence.text;
  const customPresence = chat.presenceMode === "dnd" ? " · не беспокоить" : "";
  els.chatHeader.classList.add("clickable");
  els.chatHeader.innerHTML = `
    <button class="chatHeaderBackButton" type="button" title="К списку чатов" data-mobile-chat-back>
      <i class="fa-solid fa-arrow-left"></i>
    </button>
    <div class="chatHeaderIdentity">
      ${avatarHtml(chat.avatar, "avatarHeader", chat.avatarShape, chat.presenceMode)}
      <div>
        <h2>${escapeHtml(chatTitle(chat))}</h2>
        <p class="${presence.online || isTyping ? "presenceOnline" : ""}">${presenceText}${isTyping ? "" : customPresence}</p>
      </div>
    </div>
    <button class="chatHeaderSearchButton ${chatSearch.active ? "active" : ""}" type="button" title="${chatSearch.active ? "Закрыть поиск" : "Поиск по чату"}" data-chat-search-trigger data-mobile-profile-action="chat-search">
      <i class="fa-solid ${chatSearch.active ? "fa-xmark" : "fa-magnifying-glass"}"></i>
    </button>
  `;
  els.chatAvatar = els.chatHeader.querySelector(".avatarHeader") || els.chatHeader.querySelector(".avatar");
  els.chatHeader.onclick = () => openPeerProfileModal(chat);
  els.chatHeader.querySelector("[data-chat-search-trigger]")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (chatSearch.active) {
      closeChatSearch();
    } else {
      openChatSearch();
    }
  });
  els.chatHeader.querySelector("[data-mobile-chat-back]")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    returnToMobileChatList();
  });
  const chatMessages = state.messages.filter((message) => message.peer_id === chat.userId);
  if (options.loading && !chatMessages.length) {
    els.messages.innerHTML = messageSkeletonHtml();
    lastActiveChatRenderSignature = "";
    pendingActiveChatRender = false;
    return;
  }
  const searchMatches = getChatSearchMatches(chatMessages);
  updateChatSearchPanel(chatMessages.length, searchMatches);
  renderPinnedPanel();
  const globalPins = state.pins.filter((pin) => pin.peer_id === chat.userId && pin.scope === "all");
  const timeline = [
    ...chatMessages.map((message) => ({ type: "message", at: message.created_at, message })),
    ...globalPins.map((pin) => ({ type: "pin", at: pin.created_at, pin })),
  ].sort((a, b) => a.at - b.at || (a.type === "message" ? -1 : 1));
  let currentGroup = null;
  let previousSender = null;

  for (const event of timeline) {
    if (event.type === "pin") {
      const pin = event.pin;
      const pinnedMessage = state.messages.find((item) => item.id === pin.message_id && item.peer_id === chat.userId);
      if (!pinnedMessage) continue;
      const system = document.createElement("button");
      system.type = "button";
      system.className = "pinSystemMessage";
      system.dataset.messageId = pinnedMessage.id;
      system.innerHTML = `
        <span><i class="fa-solid fa-thumbtack"></i></span>
        <p><strong>${escapeHtml(pinAuthorName(pin))}</strong> закрепил сообщение <em>${escapeHtml(clippedPinnedText(pinnedMessage))}</em></p>
      `;
      system.addEventListener("click", () => {
        pinnedPanel.dataset.messageId = pinnedMessage.id;
        jumpToPinnedMessage();
      });
      els.messages.append(system);
      currentGroup = null;
      previousSender = null;
      continue;
    }

    const message = event.message;
    const senderKey = message.direction === "out" ? state.userId : message.peer_id;
    if (senderKey !== previousSender) {
      currentGroup = document.createElement("section");
      currentGroup.className = `messageGroup ${message.direction === "out" ? "out" : "in"}`;

      els.messages.append(currentGroup);
      previousSender = senderKey;
    }

    currentGroup.append(createMessageBubble(message));
  }

  if (chatMessages.some((message) => message.direction === "in" && !message.read_at)) {
    markChatRead(chat.userId).catch(() => {});
  }

  if (shouldStickToBottom) {
    els.messages.scrollTop = els.messages.scrollHeight;
  } else if (shouldPreserveScroll) {
    els.messages.scrollTop = previousScrollTop;
    requestAnimationFrame(() => {
      els.messages.scrollTop = previousScrollTop;
    });
  } else {
    els.messages.scrollTop = previousScrollTop;
  }
  if (options.focusSearchResult && chatSearch.currentMessageId) {
    requestAnimationFrame(() => jumpToMessage(chatSearch.currentMessageId, "searchTarget", 0));
  }
  lastActiveChatRenderSignature = activeChatRenderSignature();
  pendingActiveChatRender = false;
}

document.addEventListener("selectionchange", () => {
  if (!pendingActiveChatRender || hasSelectionInsideMessages()) return;
  requestAnimationFrame(() => {
    if (pendingActiveChatRender && !hasSelectionInsideMessages()) {
      renderActiveChatWhenUseful({ preserveScroll: true, force: true });
    }
  });
});

els.messages.addEventListener("scroll", () => {
  if (els.messages.scrollTop > 90) return;
  loadOlderMessages(state.activeChatId).catch((error) => setStatus(els.chatStatus, error.message, true));
});

els.messages.addEventListener("click", async (event) => {
  const cancelUploadButton = event.target.closest("[data-cancel-upload]");
  if (cancelUploadButton) {
    event.preventDefault();
    event.stopPropagation();
    const localId = cancelUploadButton.dataset.cancelUpload;
    pendingUploads.get(localId)?.controller?.abort();
    removePendingUpload(localId);
    setStatus(els.chatStatus, "Отправка видео отменена");
    return;
  }

  const reactionButton = event.target.closest("[data-message-reaction]");
  if (!reactionButton || reactionButton.disabled) return;
  const message = state.messages.find((item) => item.id === reactionButton.dataset.messageId);
  if (!message) return;
  try {
    await setMessageReaction(message, reactionButton.dataset.messageReaction);
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  }
});

els.logoutButton.addEventListener("click", () => {
  clearInterval(state.timer);
  disconnectChatSocket();
  shutdownCryptoWorker();
  if (voiceAudioContext) {
    cancelVoiceRecording();
  }
  api("/api/logout", { method: "POST" }).catch(() => {});
  clearLocalSession();
  clearManagedObjectUrls();
  readReceiptStates.clear();
  Object.assign(state, {
    token: null,
    userId: null,
    username: null,
    publicKey: null,
    privateKey: null,
    profile: null,
    profilePassword: null,
    timer: null,
    socket: null,
    socketFallback: false,
    socketManualClose: false,
    activeChatId: null,
    chats: new Map(),
    chatKeys: new Map(),
    fileData: new Map(),
    messages: [],
    pins: [],
    typingPeers: new Map(),
  });
  pendingPinMessage = null;
  pendingForwardMessages = [];
  pendingActiveChatRender = false;
  lastActiveChatRenderSignature = "";
  pendingReactionAnimationKeys.clear();
  els.messages.innerHTML = "";
  els.chatList.innerHTML = "";
  showScreen("auth");
});

els.messageContextMenu.addEventListener("click", async (event) => {
  if (event.target === els.messageContextMenu && els.messageContextMenu.classList.contains("mobileSheet")) {
    hideMessageContextMenu();
    return;
  }
  const reactionButton = event.target.closest("[data-reaction]");
  if (reactionButton && contextMessage) {
    const message = contextMessage;
    hideMessageContextMenu();
    try {
      await setMessageReaction(message, reactionButton.dataset.reaction);
    } catch (error) {
      setStatus(els.chatStatus, error.message, true);
    }
    return;
  }

  const button = event.target.closest("button");
  if (!button || !contextMessage) return;
  const action = button.dataset.action;
  const text = contextMessage.payload?.text || "";

  if (action === "copy") {
    if (contextMessage.payload?.type === "voice") {
      setStatus(els.chatStatus, "У голосового сообщения нет текста для копирования");
      hideMessageContextMenu();
      return;
    }
    const copyText = contextMessage.payload?.type === "file" ? contextMessage.payload.file?.name || "Файл" : text;
    try {
      await navigator.clipboard.writeText(copyText);
      setStatus(els.chatStatus, "Сообщение скопировано");
    } catch (_error) {
      setStatus(els.chatStatus, "Не удалось скопировать сообщение", true);
    }
  } else if (action === "edit") {
    if (contextMessage.payload?.type === "voice" || contextMessage.payload?.type === "file") {
      setStatus(els.chatStatus, "Голосовые сообщения пока нельзя изменять", true);
      hideMessageContextMenu();
      return;
    }
    if (contextMessage.direction !== "out") {
      setStatus(els.chatStatus, "Можно изменять только свои сообщения", true);
      hideMessageContextMenu();
      return;
    }
    startEditMessage(contextMessage);
  } else if (action === "reply") {
    startReplyMessage(contextMessage);
  } else if (action === "select") {
    toggleMessageSelection(contextMessage, true);
  } else if (action === "pin") {
    showPinConfirm(contextMessage);
  } else if (action === "unpin") {
    removePinsForMessage(contextMessage).catch((error) => setStatus(els.chatStatus, error.message, true));
  } else if (action === "delete") {
    showDeleteConfirm(contextMessage);
  } else {
    const labels = {
      reply: "Ответ на сообщение",
      pin: "Закрепление сообщения",
    };
    setStatus(els.chatStatus, `${labels[action]} будет подключено следующим шагом`);
  }
  hideMessageContextMenu();
});

chatContextMenu.addEventListener("click", async (event) => {
  if (event.target === chatContextMenu && chatContextMenu.classList.contains("mobileSheet")) {
    hideChatContextMenu();
    return;
  }
  const button = event.target.closest("button");
  if (!button || !contextChat) return;
  const chat = contextChat;
  const action = button.dataset.action;
  hideChatContextMenu();
  try {
    if (action === "pin-chat") {
      await setChatPinned(chat, true);
      setStatus(els.chatStatus, "Чат закреплен");
    } else if (action === "unpin-chat") {
      await setChatPinned(chat, false);
      setStatus(els.chatStatus, "Чат откреплен");
    } else if (action === "mute-chat") {
      await setChatMuted(chat, true);
      setStatus(els.chatStatus, "Уведомления отключены");
    } else if (action === "unmute-chat") {
      await setChatMuted(chat, false);
      setStatus(els.chatStatus, "Уведомления включены");
    } else if (action === "delete-chat-self") {
      await deleteChat(chat, "self");
      setStatus(els.chatStatus, "Чат удален из списка");
    } else if (action === "delete-chat-all") {
      if (!window.confirm(`Удалить чат с ${chatTitle(chat)} у обоих?`)) return;
      await deleteChat(chat, "all");
      setStatus(els.chatStatus, "Чат удален у обоих");
    }
  } catch (error) {
    setStatus(els.chatStatus, error.message, true);
  }
});

els.composerNotice.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset.action;

  if (action === "cancel-edit" || action === "cancel-reply") {
    clearComposerMode();
    return;
  }

  if (action === "cancel-voice") {
    cancelVoiceRecording();
    return;
  }

  if (false) {
    try {
      await api(`/api/messages/${pendingDeleteMessage.id}`, { method: "DELETE" });
      clearComposerMode();
      setStatus(els.chatStatus, "Сообщение удалено");
      await loadMessages();
    } catch (error) {
      setStatus(els.chatStatus, error.message, true);
    }
  }
});

deleteConfirmPanel.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  const scopeInput = event.target.closest('input[name="deleteScope"]');
  if (scopeInput) {
    deleteConfirmPanel.querySelectorAll('input[name="deleteScope"]').forEach((input) => {
      input.checked = input === scopeInput;
    });
    return;
  }
  if (event.target === deleteConfirmPanel || button?.dataset.action === "cancel-delete") {
    hideDeleteConfirm();
    return;
  }
  if (!button || button.dataset.action !== "confirm-delete" || !pendingDeleteMessages.length) return;

  const messages = [...pendingDeleteMessages];
  const deleteScope = deleteConfirmPanel.querySelector('input[name="deleteScope"]:checked')?.value || "all";
  try {
    if (messages.length === 1) {
      await deleteSingleMessageWithAnimation(messages[0], deleteScope);
    } else {
      await deleteMultipleMessagesWithAnimation(messages, deleteScope);
    }
    clearMessageSelection();
    hideDeleteConfirm();
    renderChatList();
    renderPinnedPanel();
    renderActiveChat({ preserveScroll: true });
    setStatus(els.chatStatus, messages.length === 1 ? "Сообщение удалено" : `Удалено сообщений: ${messages.length}`);
  } catch (error) {
    hideDeleteConfirm();
    renderActiveChat();
    setStatus(els.chatStatus, error.message, true);
  }
});

pinConfirmPanel.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  const scopeInput = event.target.closest('input[name="pinScope"]');
  if (scopeInput) {
    pinConfirmPanel.querySelectorAll('input[name="pinScope"]').forEach((input) => {
      input.checked = input === scopeInput;
    });
    return;
  }
  if (event.target === pinConfirmPanel || button?.dataset.action === "cancel-pin") {
    hidePinConfirm();
    return;
  }
  if (!button || !pendingPinMessage) return;
  const action = button.dataset.action;
  if (action !== "confirm-pin") return;

  try {
    const message = pendingPinMessage;
    const scope = pinConfirmPanel.querySelector('input[name="pinScope"]:checked')?.value || "all";
    hidePinConfirm();
    await savePinnedMessage(message, scope);
  } catch (error) {
    hidePinConfirm();
    setStatus(els.chatStatus, error.message, true);
  }
});

document.addEventListener("click", (event) => {
  if (suppressMessageContextDismissal) {
    suppressMessageContextDismissal = false;
  } else if (!els.messageContextMenu.contains(event.target)) {
    hideMessageContextMenu();
  }
  if (suppressChatContextDismissal) {
    suppressChatContextDismissal = false;
  } else if (!chatContextMenu.contains(event.target)) {
    hideChatContextMenu();
  }
  if (chatSearch.filtersOpen && !chatSearchPanel.contains(event.target) && !chatSearchFiltersPopover.contains(event.target)) {
    chatSearch.filtersOpen = false;
    chatSearchFiltersPopover.classList.add("hidden");
  }
});

document.addEventListener(
  "play",
  (event) => {
    if (event.target?.tagName === "AUDIO" && els.messages.contains(event.target)) {
      pauseMessagePolling();
    }
  },
  true,
);

document.addEventListener(
  "pause",
  (event) => {
    if (event.target?.tagName === "AUDIO" && els.messages.contains(event.target) && !isVoicePlaybackActive()) {
      if (state.socketFallback) resumeMessagePolling(true);
    }
  },
  true,
);

document.addEventListener(
  "ended",
  (event) => {
    if (event.target?.tagName === "AUDIO" && els.messages.contains(event.target)) {
      if (state.socketFallback) resumeMessagePolling(true);
    }
  },
  true,
);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    hideMessageContextMenu();
    hideChatContextMenu();
  }
});

async function restoreSession() {
  const saved = getLocalSession();
  const password = sessionStorage.getItem(PASSWORD_STORAGE_KEY);
  if (!saved?.token || !saved?.username || !password) {
    showScreen("auth");
    return;
  }

  try {
    Object.assign(state, { token: saved.token, username: saved.username });
    const result = await api("/api/session");
    const profile = normalizeProfile(await decryptWithPassword(result.encrypted_profile, password));
    Object.assign(state, {
      userId: result.user_id,
      publicKey: result.public_key,
      privateKey: await decryptPrivateKey(result.encrypted_private_key, password),
      profile,
      profilePassword: password,
      socket: null,
      socketFallback: false,
      socketManualClose: false,
      activeChatId: null,
      chats: new Map(),
      chatKeys: new Map(),
      fileData: new Map(),
      messages: [],
      pins: [],
      typingPeers: new Map(),
    });
    await saveEncryptedProfile();
    openMessenger();
  } catch (_error) {
    clearLocalSession();
    clearManagedObjectUrls();
    shutdownCryptoWorker();
    Object.assign(state, {
      token: null,
      userId: null,
      username: null,
      publicKey: null,
      privateKey: null,
      profile: null,
      profilePassword: null,
      socket: null,
      socketFallback: false,
      socketManualClose: false,
      activeChatId: null,
      chats: new Map(),
      chatKeys: new Map(),
      fileData: new Map(),
      messages: [],
      pins: [],
      typingPeers: new Map(),
    });
    showScreen("auth");
  }
}

restoreSession();

