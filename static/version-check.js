(() => {
  "use strict";

  const STORAGE_KEY = "messenger.app-version";
  const CHECK_INTERVAL_MS = 5 * 60 * 1000;
  let latestVersionId = null;
  let notifiedVersionId = null;

  function versionId(version) {
    return [version?.version || "unknown", version?.build || "", version?.commit || ""].join("|");
  }

  function storedVersionId() {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      console.warn("Version storage is unavailable", error);
      return null;
    }
  }

  function saveVersionId(id) {
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch (error) {
      console.warn("Unable to save the application version", error);
    }
  }

  async function check() {
    try {
      const response = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Version request failed with ${response.status}`);
      const version = await response.json();
      const currentId = versionId(version);
      if (!currentId || currentId === "unknown||") throw new Error("Invalid version payload");

      latestVersionId = currentId;
      const savedId = storedVersionId();
      if (!savedId) {
        saveVersionId(currentId);
        return version;
      }
      if (savedId !== currentId && notifiedVersionId !== currentId) {
        notifiedVersionId = currentId;
        window.dispatchEvent(new CustomEvent("messenger:version-update", { detail: version }));
      }
      return version;
    } catch (error) {
      console.warn("Unable to check the application version", error);
      return null;
    }
  }

  window.MessengerVersionCheck = {
    check,
    dismiss() {
      notifiedVersionId = latestVersionId;
    },
    acceptCurrentVersion() {
      if (latestVersionId) saveVersionId(latestVersionId);
    },
  };

  function start() {
    check();
    window.setInterval(check, CHECK_INTERVAL_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
