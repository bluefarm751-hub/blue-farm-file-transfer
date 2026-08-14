// =====================================
// BLUE FARM FILE TRANSFER - APP LOGIC
// =====================================

let CURRENT_USER = null; // { id, name }
let currentReplyTo = null; // { text, fromName } or null

// =====================================
// LOGIN
// =====================================

function showLoginError(msg) {
  const el = document.getElementById("loginError");
  if (!el) return;
  el.textContent = msg;
  el.style.display = msg ? "block" : "none";
  const box = document.getElementById("loginBox");
  if (box && msg) {
    box.classList.remove("shake");
    void box.offsetWidth; // restart animation
    box.classList.add("shake");
  }
}

function setLoginLoading(loading) {
  const btn = document.getElementById("loginBtn");
  const text = document.getElementById("loginBtnText");
  const spinner = document.getElementById("loginBtnSpinner");
  if (!btn) return;
  btn.disabled = loading;
  if (text) text.style.display = loading ? "none" : "inline";
  if (spinner) spinner.style.display = loading ? "inline-block" : "none";
}

function showLoginTransition() {
  const el = document.getElementById("loginLoadingScreen");
  if (el) {
    el.style.display = "flex";
    el.classList.remove("hide");
  }
}

function hideLoginTransition() {
  const el = document.getElementById("loginLoadingScreen");
  if (el) {
    el.classList.add("hide");
    setTimeout(function () { el.style.display = "none"; }, 400);
  }
}

async function performLogin() {
  const idInput = document.getElementById("userIdInput");
  const passInput = document.getElementById("passwordInput");
  const id = idInput.value.trim();
  const password = passInput.value;

  showLoginError("");

  if (!id || !password) {
    showLoginError("Please enter both ID and password.");
    return;
  }

  setLoginLoading(true);
  showLoginTransition();
  const startedAt = Date.now();

  try {
    const res = await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, password })
    });
    const data = await res.json();

    // Keep the full loading screen visible for at least a short moment so it never just flashes
    const elapsed = Date.now() - startedAt;
    if (elapsed < 550) await new Promise(r => setTimeout(r, 550 - elapsed));

    setLoginLoading(false);

    if (data.success) {
      const user = { id: data.id, name: data.name };
      localStorage.setItem("bf_user", JSON.stringify(user));
      document.getElementById("loginOverlay").style.display = "none";
      document.body.classList.remove("login-active");
      initApp(user);
      hideLoginTransition();
    } else {
      hideLoginTransition();
      showLoginError(data.message || "Invalid ID or password.");
      passInput.value = "";
      passInput.focus();
    }
  } catch (err) {
    setLoginLoading(false);
    hideLoginTransition();
    showLoginError("Could not reach the server. Please try again.");
    console.error(err);
  }
}

function checkLogin() {
  const stored = localStorage.getItem("bf_user");
  if (stored) {
    try {
      const user = JSON.parse(stored);
      if (user && user.id) {
        document.getElementById("loginOverlay").style.display = "none";
        document.body.classList.remove("login-active");
        initApp(user);
        return;
      }
    } catch (e) { /* fall through to login screen */ }
  }
  document.getElementById("loginOverlay").style.display = "flex";
  document.body.classList.add("login-active");
}

function setupLoginForm() {
  const loginBtn = document.getElementById("loginBtn");
  const passInput = document.getElementById("passwordInput");
  const idInput = document.getElementById("userIdInput");
  if (loginBtn) loginBtn.addEventListener("click", performLogin);
  if (passInput) passInput.addEventListener("keydown", e => { if (e.key === "Enter") performLogin(); });
  if (idInput) idInput.addEventListener("keydown", e => { if (e.key === "Enter") document.getElementById("passwordInput").focus(); });
}

function setupLogout() {
  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", function () {
      localStorage.removeItem("bf_user");
      location.reload();
    });
  }
}

// =====================================
// APP INITIALIZATION
// =====================================

function initApp(user) {
  CURRENT_USER = user;

  document.getElementById("appContainer").style.display = "grid";
  const nameDisplay = document.getElementById("currentUserDisplay");
  if (nameDisplay) nameDisplay.textContent = user.name + " (" + user.id + ")";
  const settingsName = document.getElementById("settingsUserName");
  const settingsId = document.getElementById("settingsUserId");
  if (settingsName) settingsName.textContent = user.name;
  if (settingsId) settingsId.textContent = "ID: " + user.id;

  // Load initial data
  loadInbox();
  loadOutbox();
  startNotificationCheck();
  updateClockAndDate();
  setInterval(updateClockAndDate, 1000);

  // Setup event listeners for voice and file upload
  setupVoiceRecorder();
  setupFileUpload();
  setupSendAll();
  loadRecipients();
  setupRingToggle();
  setupChangePassword();
}

window.addEventListener("DOMContentLoaded", function () {
  setupLoginForm();
  setupLogout();

  // Show the real page (app or login) right away — never hide it behind the loader
  checkLogin();

  // Small cow + spinner shows briefly as a cosmetic touch, then fades — never blocks the page
  const loadingScreen = document.getElementById("loadingScreen");
  setTimeout(function () {
    if (loadingScreen) {
      loadingScreen.classList.add("hide");
      setTimeout(function () { loadingScreen.style.display = "none"; }, 450);
    }
  }, 400);
});

// =====================================
// CLOCK
// =====================================

function updateClockAndDate() {
  const now = new Date();
  const clock = document.getElementById("clock");
  const date = document.getElementById("date");
  if (clock) {
    clock.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  }
  if (date) {
    date.textContent = now.toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" });
  }
}

// =====================================
// NAVIGATION
// =====================================

function setActive(button) {
  document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
  if (button) button.classList.add("active");
}

function hideAllPages() {
  document.querySelectorAll(".page-view").forEach(p => (p.style.display = "none"));
}

function showDashboard(button) {
  setActive(button);
  hideAllPages();
  document.getElementById("dashboardView").style.display = "block";
}

function showInbox(button) {
  setActive(button);
  hideAllPages();
  document.getElementById("inboxView").style.display = "block";
  loadInbox();
  const notif = document.getElementById("inboxNotification");
  if (notif) {
    notif.textContent = "";
    notif.style.display = "none";
  }
}

function showOutbox(button) {
  setActive(button);
  hideAllPages();
  document.getElementById("outboxView").style.display = "block";
  loadOutbox();
}

function showSendFile(button) {
  setActive(button);
  hideAllPages();
  document.getElementById("sendView").style.display = "block";
  // Reload recipients if list is empty (e.g. failed on initial load)
  if (ALL_USERS.length === 0) {
    loadRecipients();
  }
}

function showSettings(button) {
  setActive(button);
  hideAllPages();
  document.getElementById("settingsView").style.display = "block";
}

function showAbout(button) {
  setActive(button);
  hideAllPages();
  document.getElementById("aboutView").style.display = "block";
}

// =====================================
// POPUP
// =====================================

function showSuccessPopup(title, message, icon) {
  const popup = document.getElementById("customPopup");
  const popupIcon = document.getElementById("popupIcon");
  const popupTitle = document.getElementById("popupTitle");
  const popupMessage = document.getElementById("popupMessage");
  const popupButtons = document.getElementById("popupButtons");
  const popupYes = document.getElementById("popupYes");

  if (popupIcon) popupIcon.textContent = icon || "✅";
  if (popupTitle) popupTitle.textContent = title;
  if (popupMessage) popupMessage.textContent = message;
  if (popupButtons) popupButtons.style.display = "none";

  if (popup) {
    popup.style.display = "flex";
    popup.classList.add("show");
  }

  clearTimeout(window._popupTimeout);
  window._popupTimeout = setTimeout(function () {
    if (popup) {
      popup.classList.remove("show");
      popup.style.display = "none";
    }
  }, 2200);

  if (popupYes) {
    popupYes.onclick = function () {
      if (popup) {
        popup.classList.remove("show");
        popup.style.display = "none";
      }
    };
  }
}

function showConfirmPopup(title, message, icon, onConfirm) {
  const popup = document.getElementById("customPopup");
  const popupIcon = document.getElementById("popupIcon");
  const popupTitle = document.getElementById("popupTitle");
  const popupMessage = document.getElementById("popupMessage");
  const popupButtons = document.getElementById("popupButtons");
  const popupYes = document.getElementById("popupYes");
  const popupNo = document.getElementById("popupNo");

  clearTimeout(window._popupTimeout);

  if (popupIcon) popupIcon.textContent = icon || "⚠️";
  if (popupTitle) popupTitle.textContent = title;
  if (popupMessage) popupMessage.textContent = message;
  if (popupButtons) popupButtons.style.display = "flex";

  if (popup) {
    popup.style.display = "flex";
    popup.classList.add("show");
  }

  function close() {
    if (popup) {
      popup.classList.remove("show");
      popup.style.display = "none";
    }
    if (popupButtons) popupButtons.style.display = "none";
  }

  if (popupYes) {
    popupYes.textContent = "Yes, Delete";
    popupYes.onclick = function () {
      close();
      if (onConfirm) onConfirm();
    };
  }
  if (popupNo) {
    popupNo.textContent = "Cancel";
    popupNo.onclick = close;
  }
}

// =====================================
// INBOX / OUTBOX RENDERING
// =====================================

function renderItemsInto(items, listEl, emptyEl, deleteAllEl, isInbox) {
  if (!listEl) return;
  listEl.innerHTML = "";

  if (items.length === 0) {
    if (emptyEl) emptyEl.style.display = "block";
    if (deleteAllEl) deleteAllEl.style.display = "none";
    return;
  }

  if (emptyEl) emptyEl.style.display = "none";
  if (deleteAllEl) deleteAllEl.style.display = "block";

  items.sort((a, b) => new Date(b.date) - new Date(a.date));

  items.forEach(function (item, index) {
    const div = document.createElement("div");
    div.className = "inbox-item";
    div.style.animationDelay = (index * 0.04) + "s";

    const fromLabel = isInbox
      ? `<span class="from-tag">From: ${escapeHtml(item.fromName || item.from || "Unknown")}</span>`
      : `<span class="from-tag">To: ${escapeHtml(item.toName || "Everyone")}</span>`;
    const deleteAction = item.type === "message"
      ? `deleteMessage('${item.id}')`
      : `deleteFile('${encodeURIComponent(item.name)}')`;

    let contentHTML = "";
    let actionsHTML = "";

    if (item.type === "message") {
      const replyHTML = item.replyTo ? `<div class="quoted-reply">↪ ${escapeHtml(item.replyTo)}</div>` : "";
      contentHTML = `
        <div class="item-content">
          <strong>💬 Message</strong>
          ${fromLabel}
          ${replyHTML}
          <small class="message-text">${escapeHtml(item.message)}</small>
          <small class="item-time">🕒 ${new Date(item.date).toLocaleString()}</small>
        </div>
      `;
      const replyBtn = isInbox ? `<button class="reply-btn" onclick="replyToMessage('${escapeAttr(item.message)}', '${escapeAttr(item.fromName || item.from || "")}')">↩ Reply</button>` : "";
      actionsHTML = `
        <div class="item-actions">
          ${replyBtn}
          <button class="delete-btn" onclick="${deleteAction}">🗑 Delete</button>
        </div>
      `;
    } else if (item.type === "file") {
      contentHTML = `
        <div class="item-content">
          <strong>📄 ${escapeHtml(item.originalName)}</strong>
          ${fromLabel}
          <small class="item-time">🕒 ${new Date(item.date).toLocaleString()}</small>
        </div>
      `;
      actionsHTML = `
        <div class="item-actions">
          <button class="view-btn" onclick="viewFile('${encodeURIComponent(item.name)}')">👁 View</button>
          <button class="download-btn" onclick="downloadFile('${encodeURIComponent(item.name)}')">⬇ Download</button>
          <button class="print-btn" onclick="printFile('${encodeURIComponent(item.name)}')">🖨 Print</button>
          <button class="delete-btn" onclick="${deleteAction}">🗑 Delete</button>
        </div>
      `;
    } else if (item.type === "voice") {
      contentHTML = `
        <div class="item-content">
          <strong>🎤 Voice Message</strong>
          ${fromLabel}
          <small class="item-time">🕒 ${new Date(item.date).toLocaleString()}</small>
        </div>
      `;
      actionsHTML = `
        <div class="item-actions">
          <button class="play-btn" onclick="playVoice('${encodeURIComponent(item.name)}', this)">▶ Play</button>
          <button class="delete-btn" onclick="${deleteAction}">🗑 Delete</button>
        </div>
      `;
    }

    div.innerHTML = contentHTML + actionsHTML;
    listEl.appendChild(div);
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

function escapeAttr(str) {
  return String(str == null ? "" : str).replace(/'/g, "&#39;").replace(/"/g, "&quot;");
}

async function loadInbox() {
  if (!CURRENT_USER) return;
  try {
    const response = await fetch("/inbox?userId=" + encodeURIComponent(CURRENT_USER.id) + "&nocache=" + Date.now(), { cache: "no-store" });
    if (!response.ok) return;
    const items = await response.json();
    renderItemsInto(
      items,
      document.getElementById("inboxList"),
      document.getElementById("emptyText"),
      document.getElementById("deleteAllBtn"),
      true
    );
    updateInboxBadge(items.length);
  } catch (error) {
    console.log("Load inbox error:", error);
  }
}

async function loadOutbox() {
  if (!CURRENT_USER) return;
  try {
    const response = await fetch("/outbox?userId=" + encodeURIComponent(CURRENT_USER.id) + "&nocache=" + Date.now(), { cache: "no-store" });
    if (!response.ok) return;
    const items = await response.json();
    renderItemsInto(
      items,
      document.getElementById("outboxList"),
      document.getElementById("emptyTextOutbox"),
      document.getElementById("deleteAllBtnOutbox"),
      false
    );
  } catch (error) {
    console.log("Load outbox error:", error);
  }
}

function updateInboxBadge(count) {
  const notif = document.getElementById("inboxNotification");
  const inboxView = document.getElementById("inboxView");
  const isInboxOpen = inboxView && inboxView.style.display !== "none";
  if (!notif) return;
  if (count > 0 && !isInboxOpen) {
    notif.textContent = String(count);
    notif.style.display = "inline-block";
  } else {
    notif.textContent = "";
    notif.style.display = "none";
  }
}

let lastKnownInboxIds = null;
function startNotificationCheck() {
  setInterval(async function () {
    if (!CURRENT_USER) return;
    try {
      const response = await fetch("/inbox?userId=" + encodeURIComponent(CURRENT_USER.id) + "&nocache=" + Date.now());
      if (!response.ok) return;
      const items = await response.json();
      const currentIds = items.map(item => item.id || item.name || item.message);

      if (lastKnownInboxIds !== null) {
        const isNew = currentIds.some(id => !lastKnownInboxIds.includes(id));
        const inboxView = document.getElementById("inboxView");
        const isInboxOpen = inboxView && inboxView.style.display !== "none";
        if (isNew) {
          ringNotification();
          if (!isInboxOpen) {
            showSuccessPopup("New Item Received!", "Something new has arrived in your Inbox.", "📥");
          } else {
            loadInbox();
          }
        }
        // Note: the open Inbox list is no longer auto-reloaded here — only the
        // badge count updates quietly in the background. Use the Delete All
        // area / re-opening the tab to see the latest list.
      }
      lastKnownInboxIds = currentIds;
      updateInboxBadge(items.length);
    } catch (error) {
      console.log("Notification check error:", error);
    }
  }, 10000);
}

// =====================================
// NOTIFICATION RING (PC + Mobile)
// =====================================

let audioCtx = null;
let ringEnabled = localStorage.getItem("bf_ring") !== "off";

function ensureAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

// Mobile browsers only allow sound after a user gesture — unlock on first tap.
document.addEventListener("pointerdown", function unlockAudio() {
  ensureAudioContext();
  document.removeEventListener("pointerdown", unlockAudio);
});

function playRingTone(times) {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const count = times || 2;
  for (let i = 0; i < count; i++) {
    const start = ctx.currentTime + i * 0.42;
    [880, 1174].forEach(function (freq, idx) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, start + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.28, start + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + idx * 0.16 + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start + idx * 0.16);
      osc.stop(start + idx * 0.16 + 0.26);
    });
  }
}

function ringNotification() {
  if (!ringEnabled) return;
  playRingTone(2);
  if (navigator.vibrate) {
    try { navigator.vibrate([200, 100, 200]); } catch (e) { /* ignore */ }
  }
  const bell = document.getElementById("ringIcon");
  if (bell) {
    bell.classList.remove("ringing");
    void bell.offsetWidth;
    bell.classList.add("ringing");
    setTimeout(function () { bell.classList.remove("ringing"); }, 1400);
  }
}

function setupRingToggle() {
  const btn = document.getElementById("ringToggleBtn");
  if (!btn) return;
  function paint() {
    const icon = document.getElementById("ringIcon");
    if (icon) icon.textContent = ringEnabled ? "🔔" : "🔕";
    btn.classList.toggle("muted", !ringEnabled);
    btn.title = ringEnabled ? "Notification ring is ON" : "Notification ring is OFF";
  }
  paint();
  btn.addEventListener("click", function () {
    ringEnabled = !ringEnabled;
    localStorage.setItem("bf_ring", ringEnabled ? "on" : "off");
    paint();
    if (ringEnabled) ringNotification();
    showSuccessPopup(
      ringEnabled ? "Ring On" : "Ring Off",
      ringEnabled ? "You will hear a ring for new items." : "New items will arrive silently.",
      ringEnabled ? "🔔" : "🔕"
    );
  });
}

// =====================================
// REPLY
// =====================================

function replyToMessage(originalText, fromName) {
  currentReplyTo = { text: originalText, fromName: fromName };
  const banner = document.getElementById("replyBanner");
  const bannerName = document.getElementById("replyBannerName");
  const bannerText = document.getElementById("replyBannerText");
  if (bannerName) bannerName.textContent = fromName || "sender";
  if (bannerText) bannerText.textContent = originalText.length > 140 ? originalText.slice(0, 140) + "…" : originalText;
  if (banner) banner.style.display = "flex";

  showSendFile(document.querySelector(".nav-send"));
  const input = document.getElementById("messageInput");
  if (input) input.focus();
}

document.addEventListener("DOMContentLoaded", function () {
  const cancelReplyBtn = document.getElementById("cancelReplyBtn");
  if (cancelReplyBtn) {
    cancelReplyBtn.addEventListener("click", function () {
      currentReplyTo = null;
      const banner = document.getElementById("replyBanner");
      if (banner) banner.style.display = "none";
    });
  }
});


// =====================================
// RECIPIENTS (send to a selected ID only)
// =====================================

let ALL_USERS = [];

async function fetchWithRetry(url, options, retries) {
  const maxRetries = retries || 3;
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(url, options);
      if (res.ok) return res;
      if (i === maxRetries - 1) return res; // return last response even if not ok
    } catch (err) {
      if (i === maxRetries - 1) throw err;
      // Wait before retrying (exponential backoff: 300ms, 600ms, 1200ms)
      await new Promise(r => setTimeout(r, 300 * Math.pow(2, i)));
    }
  }
}

function renderRecipientOptions() {
  const select = document.getElementById("recipientSelect");
  if (!select) return;
  const saved = localStorage.getItem("bf_last_recipient") || "";
  select.innerHTML = '<option value="">👥 Everyone</option>';
  ALL_USERS.filter(u => u.id !== (CURRENT_USER && CURRENT_USER.id)).forEach(function (u) {
    const opt = document.createElement("option");
    opt.value = u.id;
    opt.textContent = u.name + " (" + u.id + ")";
    select.appendChild(opt);
  });
  if (saved && ALL_USERS.some(u => u.id === saved)) select.value = saved;
  updateRecipientHint();
}

async function loadRecipients() {
  const select = document.getElementById("recipientSelect");
  if (!select) return;

  // Show loading state
  if (ALL_USERS.length === 0) {
    select.innerHTML = '<option value="">👥 Everyone (loading users…)</option>';
  }

  try {
    const res = await fetchWithRetry("/users?nocache=" + Date.now(), {
      cache: "no-store",
      headers: { "Accept": "application/json" }
    }, 3);
    if (!res || !res.ok) {
      console.warn("Failed to load users, status:", res && res.status);
      // Keep at least Everyone option — but also try again in a few seconds
      renderRecipientOptions();
      setTimeout(loadRecipients, 3000);
      return;
    }
    const users = await res.json();
    if (Array.isArray(users) && users.length > 0) {
      ALL_USERS = users;
    }
  } catch (e) {
    console.log("Load users error:", e);
    // Retry after 3 seconds
    setTimeout(loadRecipients, 3000);
    // Still render whatever we have
    renderRecipientOptions();
    return;
  }

  renderRecipientOptions();

  // Attach change listener once
  if (!select.dataset.listenerAttached) {
    select.addEventListener("change", function () {
      localStorage.setItem("bf_last_recipient", select.value);
      updateRecipientHint();
    });
    select.dataset.listenerAttached = "true";
  }
}

function updateRecipientHint() {
  const select = document.getElementById("recipientSelect");
  const hint = document.getElementById("recipientHint");
  if (!select || !hint) return;
  hint.textContent = select.value
    ? "Only this ID will receive it"
    : "Everyone will receive it";
}

function selectedRecipient() {
  const select = document.getElementById("recipientSelect");
  return select ? select.value : "";
}

// =====================================
// SEND: PROGRESS HELPERS (shared, animated)
// =====================================

function openSendingProgress(title, label) {
  const sendingProgress = document.getElementById("sendingProgress");
  const sendingTitle = document.getElementById("sendingTitle");
  const sendingFileName = document.getElementById("sendingFileName");
  if (sendingTitle) sendingTitle.textContent = title;
  if (sendingFileName) sendingFileName.textContent = label;
  if (sendingProgress) {
    sendingProgress.style.display = "flex";
    sendingProgress.classList.add("show");
  }
  updateSendProgress(0);
}

function closeSendingProgress() {
  const sendingProgress = document.getElementById("sendingProgress");
  if (sendingProgress) {
    sendingProgress.classList.remove("show");
    sendingProgress.style.display = "none";
  }
}

function updateSendProgress(percent) {
  const bar = document.getElementById("progressBar");
  const pct = document.getElementById("sendingPercentage");
  if (bar) bar.style.width = percent + "%";
  if (pct) pct.textContent = percent + "%";
}

function doUpload(formData, { title, label, onSuccess, successTitle, successMsg, successIcon, errorTitle }) {
  openSendingProgress(title, label);

  const xhr = new XMLHttpRequest();
  xhr.open("POST", "/upload", true);

  xhr.upload.addEventListener("progress", function (event) {
    if (event.lengthComputable) {
      updateSendProgress(Math.round((event.loaded / event.total) * 100));
    } else {
      updateSendProgress(60);
    }
  });

  xhr.onload = function () {
    if (xhr.status === 200) {
      updateSendProgress(100);
      const sendingStatus = document.getElementById("sendingStatus");
      if (sendingStatus) sendingStatus.textContent = "✓ Sent!";
      setTimeout(function () {
        closeSendingProgress();
        loadInbox();
        loadOutbox();
        if (onSuccess) onSuccess();
        showSuccessPopup(successTitle, successMsg, successIcon);
      }, 700);
    } else {
      closeSendingProgress();
      showSuccessPopup(errorTitle || "Send Error", "The item could not be sent. Please try again.", "❌");
    }
  };

  xhr.onerror = function () {
    closeSendingProgress();
    showSuccessPopup("Connection Error", "Could not reach the server.", "❌");
  };

  xhr.send(formData);
}

// =====================================
// ONE SEND BUTTON (message + voice + file together)
// =====================================

let selectedFileList = [];

function setupSendAll() {
  const sendAllBtn = document.getElementById("sendAllBtn");
  if (sendAllBtn) sendAllBtn.addEventListener("click", sendEverything);
}

function resetComposer() {
  const messageInput = document.getElementById("messageInput");
  if (messageInput) messageInput.value = "";

  currentReplyTo = null;
  const banner = document.getElementById("replyBanner");
  if (banner) banner.style.display = "none";

  audioBlob = null;
  audioChunks = [];
  const voiceChip = document.getElementById("voiceChip");
  if (voiceChip) voiceChip.style.display = "none";

  selectedFileList = [];
  const fileInput = document.getElementById("fileInput");
  if (fileInput) fileInput.value = "";
  const filesChip = document.getElementById("filesChip");
  if (filesChip) filesChip.style.display = "none";
}

function sendEverything() {
  if (isRecording()) {
    showSuccessPopup("Still Recording", "Please stop the recording first, then press Send.", "🎤");
    return;
  }

  const messageInput = document.getElementById("messageInput");
  const message = messageInput ? messageInput.value.trim() : "";
  const hasVoice = !!audioBlob;
  const hasFiles = selectedFileList.length > 0;

  if (!message && !hasVoice && !hasFiles) {
    showSuccessPopup("Nothing to Send", "Write a message, record a voice note, or attach a file first.", "⚠️");
    return;
  }

  const to = selectedRecipient();
  const formData = new FormData();
  if (message) {
    formData.append("message", message);
    if (currentReplyTo) formData.append("replyTo", currentReplyTo.text);
  }
  if (hasVoice) formData.append("voice", audioBlob, "voice-message" + voiceFileExtension());
  if (hasFiles) for (const file of selectedFileList) formData.append("files", file);
  formData.append("userId", CURRENT_USER.id);
  formData.append("to", to);

  const parts = [];
  if (message) parts.push("message");
  if (hasVoice) parts.push("voice note");
  if (hasFiles) parts.push(selectedFileList.length + " file(s)");

  const toLabel = to
    ? (ALL_USERS.find(u => u.id === to) || { name: to }).name
    : "Everyone";

  doUpload(formData, {
    title: "Sending",
    label: parts.join(" + ") + " → " + toLabel,
    successTitle: "Sent!",
    successMsg: "Delivered to " + toLabel + ".",
    successIcon: "📤",
    errorTitle: "Send Failed",
    onSuccess: resetComposer
  });
}

// =====================================
// FILE ATTACHMENT
// =====================================

function setupFileUpload() {
  const fileInput = document.getElementById("fileInput");
  const attachBtn = document.getElementById("attachBtn");
  const clearFilesBtn = document.getElementById("clearFilesBtn");
  const selectedFiles = document.getElementById("selectedFiles");
  const filesChip = document.getElementById("filesChip");

  if (!fileInput) return;

  if (attachBtn) attachBtn.addEventListener("click", function () { fileInput.click(); });

  fileInput.addEventListener("change", function () {
    selectedFileList = Array.from(fileInput.files || []);
    if (selectedFileList.length === 0) {
      if (filesChip) filesChip.style.display = "none";
      return;
    }
    if (selectedFiles) {
      selectedFiles.textContent = selectedFileList.length === 1
        ? selectedFileList[0].name
        : selectedFileList.length + " files selected";
    }
    if (filesChip) filesChip.style.display = "inline-flex";
  });

  if (clearFilesBtn) {
    clearFilesBtn.addEventListener("click", function () {
      selectedFileList = [];
      fileInput.value = "";
      if (filesChip) filesChip.style.display = "none";
    });
  }
}

// =====================================
// DOWNLOAD / PRINT / PLAY
// =====================================

function downloadFile(name) {
  const a = document.createElement("a");
  a.href = "/download/" + name;
  a.download = "";
  document.body.appendChild(a);
  a.click();
  a.remove();
  showSuccessPopup("Download Started", "Your file is downloading.", "⬇️");
}

function viewFile(name) {
  window.open("/view/" + name, "_blank");
}

function printFile(name) {
  const win = window.open("/print/" + name, "_blank");
  if (win) {
    win.onload = function () {
      try { win.focus(); win.print(); } catch (e) { /* ignore */ }
    };
  }
}

let currentlyPlayingName = null;
let currentlyPlayingBtn = null;

function resetPlayButton() {
  if (currentlyPlayingBtn) {
    currentlyPlayingBtn.textContent = currentlyPlayingBtn.dataset.idle || "▶ Play";
    if (currentlyPlayingBtn.id === "playBtn") currentlyPlayingBtn.title = "Play";
  }
  currentlyPlayingName = null;
  currentlyPlayingBtn = null;
}

function playVoice(name, btn) {
  const player = document.getElementById("voicePlayer");
  if (!player) return;

  // Pressing Play again on the same voice message that's already playing -> stop it
  if (currentlyPlayingName === name) {
    player.pause();
    player.currentTime = 0;
    resetPlayButton();
    return;
  }

  // Switching to a different voice message while one is playing -> stop the old one first
  if (currentlyPlayingBtn) resetPlayButton();

  player.src = "/voice/" + name;
  player.play().then(function () {
    currentlyPlayingName = name;
    currentlyPlayingBtn = btn;
    if (btn) btn.textContent = "⏸ Stop";
    player.onended = resetPlayButton;
  }).catch(function (err) {
    console.error(err);
    showSuccessPopup("Playback Error", "Could not play this voice message.", "⚠️");
  });
}

// =====================================
// DELETE
// =====================================

function openDeleteProgress(label) {
  const deleteProgress = document.getElementById("deleteProgress");
  const deleteFileName = document.getElementById("deleteFileName");
  if (deleteFileName) deleteFileName.textContent = label;
  if (deleteProgress) {
    deleteProgress.style.display = "flex";
    deleteProgress.classList.add("show");
  }
  const bar = document.getElementById("deleteProgressBar");
  const pct = document.getElementById("deletePercentage");
  if (bar) bar.style.width = "0%";
  if (pct) pct.textContent = "0%";
}

function animateDeleteProgress(cb) {
  const bar = document.getElementById("deleteProgressBar");
  const pct = document.getElementById("deletePercentage");
  let p = 0;
  const timer = setInterval(function () {
    p += 20;
    if (p >= 100) p = 100;
    if (bar) bar.style.width = p + "%";
    if (pct) pct.textContent = p + "%";
    if (p >= 100) {
      clearInterval(timer);
      if (cb) cb();
    }
  }, 90);
}

function closeDeleteProgress() {
  const deleteProgress = document.getElementById("deleteProgress");
  if (deleteProgress) {
    deleteProgress.classList.remove("show");
    deleteProgress.style.display = "none";
  }
}

function deleteFile(name) {
  showConfirmPopup("Delete this item?", "Are you sure you want to delete this file? This cannot be undone.", "🗑️", async function () {
    openDeleteProgress(decodeURIComponent(name));
    try {
      const res = await fetch("/delete/" + name, { method: "DELETE" });
      const data = await res.json();
      animateDeleteProgress(function () {
        closeDeleteProgress();
        loadInbox();
        loadOutbox();
        if (data.success) {
          showSuccessPopup("File Deleted!", "File removed successfully.", "🗑️");
        } else {
          showSuccessPopup("Delete Failed", "Could not delete this file.", "❌");
        }
      });
    } catch (error) {
      closeDeleteProgress();
      showSuccessPopup("Delete Failed", "Could not reach the server.", "❌");
    }
  });
}

function deleteMessage(id) {
  showConfirmPopup("Delete this message?", "Are you sure you want to delete this message? This cannot be undone.", "🗑️", async function () {
    openDeleteProgress("Message");
    try {
      const res = await fetch("/delete-item/" + id, { method: "DELETE" });
      const data = await res.json();
      animateDeleteProgress(function () {
        closeDeleteProgress();
        loadInbox();
        loadOutbox();
        if (data.success) {
          showSuccessPopup("Message Deleted!", "Message removed successfully.", "🗑️");
        } else {
          showSuccessPopup("Delete Failed", "Could not delete this message.", "❌");
        }
      });
    } catch (error) {
      closeDeleteProgress();
      showSuccessPopup("Delete Failed", "Could not reach the server.", "❌");
    }
  });
}

function deleteAllFiles() {
  showConfirmPopup("Delete everything?", "Are you sure you want to delete ALL items? This cannot be undone.", "🗑️", async function () {
    openDeleteProgress("All items");
    try {
      const res = await fetch("/delete-all?userId=" + encodeURIComponent(CURRENT_USER.id), { method: "DELETE" });
      const data = await res.json();
      animateDeleteProgress(function () {
        closeDeleteProgress();
        loadInbox();
        loadOutbox();
        showSuccessPopup("All Deleted!", "All items removed.", "🗑️");
      });
    } catch (error) {
      closeDeleteProgress();
      showSuccessPopup("Delete Failed", "Could not reach the server.", "❌");
    }
  });
}

// =====================================
// VOICE RECORDER (single mic toggle button)
// =====================================

let mediaRecorder = null;
let audioChunks = [];
let audioBlob = null;
let recTimerInterval = null;

function isRecording() {
  return !!(mediaRecorder && mediaRecorder.state === "recording");
}

function voiceFileExtension() {
  const type = (audioBlob && audioBlob.type) || "";
  if (type.includes("mp4")) return ".mp4";
  if (type.includes("ogg")) return ".ogg";
  if (type.includes("wav")) return ".wav";
  return ".webm";
}

function startRecTimer() {
  const timer = document.getElementById("recTimer");
  const indicator = document.getElementById("recIndicator");
  let seconds = 0;
  if (indicator) indicator.style.display = "inline-flex";
  if (timer) timer.textContent = "0:00";
  clearInterval(recTimerInterval);
  recTimerInterval = setInterval(function () {
    seconds++;
    if (timer) timer.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }, 1000);
}

function stopRecTimer() {
  clearInterval(recTimerInterval);
  const indicator = document.getElementById("recIndicator");
  if (indicator) indicator.style.display = "none";
}

function setupVoiceRecorder() {
  const micBtn = document.getElementById("micBtn");
  const playBtn = document.getElementById("playBtn");
  const deleteBtn = document.getElementById("deleteVoiceBtn");
  const voiceChip = document.getElementById("voiceChip");
  const voiceStatus = document.getElementById("voiceStatus");
  const player = document.getElementById("voicePlayer");

  if (!micBtn) return;

  let recordedMimeType = "audio/webm";

  function pickSupportedMimeType() {
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/ogg;codecs=opus",
      "audio/ogg"
    ];
    if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
    for (const type of candidates) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return "";
  }

  function getMicrophone() {
    if (!window.isSecureContext) return Promise.reject(new Error("INSECURE_CONTEXT"));
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error("UNSUPPORTED"));
    return navigator.mediaDevices.getUserMedia({ audio: true });
  }

  async function startRecording() {
    if (typeof MediaRecorder === "undefined") {
      showSuccessPopup("Voice Not Supported", "This browser can't record audio. Please update your browser.", "⚠️");
      return;
    }
    const stream = await getMicrophone();
    recordedMimeType = pickSupportedMimeType();
    mediaRecorder = recordedMimeType ? new MediaRecorder(stream, { mimeType: recordedMimeType }) : new MediaRecorder(stream);
    audioChunks = [];

    mediaRecorder.ondataavailable = function (event) {
      if (event.data && event.data.size > 0) audioChunks.push(event.data);
    };

    mediaRecorder.onstop = function () {
      audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || recordedMimeType || "audio/webm" });
      if (voiceStatus) voiceStatus.textContent = "Voice note ready";
      if (voiceChip) voiceChip.style.display = "inline-flex";
      stream.getTracks().forEach(t => t.stop());
      micBtn.classList.remove("recording");
      micBtn.textContent = "🎤";
      stopRecTimer();
    };

    mediaRecorder.start();
    micBtn.classList.add("recording");
    micBtn.textContent = "⏹";
    if (voiceChip) voiceChip.style.display = "none";
    startRecTimer();
  }

  micBtn.addEventListener("click", async function () {
    if (isRecording()) {
      mediaRecorder.stop();
      return;
    }
    try {
      await startRecording();
    } catch (err) {
      console.error(err);
      micBtn.classList.remove("recording");
      micBtn.textContent = "🎤";
      stopRecTimer();
      if (err && err.message === "INSECURE_CONTEXT") {
        showSuccessPopup("Voice Needs HTTPS", "Voice recording only works over a secure (https) or localhost connection.", "⚠️");
      } else if (err && err.message === "UNSUPPORTED") {
        showSuccessPopup("Voice Not Supported", "This browser doesn't support microphone recording.", "⚠️");
      } else if (err && err.name === "NotAllowedError") {
        showSuccessPopup("Microphone Blocked", "Please allow microphone access in your browser settings.", "🎤");
      } else if (err && err.name === "NotFoundError") {
        showSuccessPopup("No Microphone Found", "No microphone was detected on this device.", "🎤");
      } else {
        showSuccessPopup("Microphone Error", "Cannot access microphone. Please allow microphone access.", "⚠️");
      }
    }
  });

  if (playBtn) {
    const COMPOSER_PREVIEW_ID = "__composer_preview__";
    playBtn.addEventListener("click", function () {
      if (!audioBlob || !player) return;

      // Already playing this preview -> pressing again stops it
      if (currentlyPlayingName === COMPOSER_PREVIEW_ID) {
        player.pause();
        player.currentTime = 0;
        resetPlayButton();
        return;
      }

      // Something else (inbox/outbox item) is playing -> stop it first
      if (currentlyPlayingBtn) resetPlayButton();

      player.src = URL.createObjectURL(audioBlob);
      player.play().then(function () {
        currentlyPlayingName = COMPOSER_PREVIEW_ID;
        currentlyPlayingBtn = playBtn;
        playBtn.textContent = "⏹";
        playBtn.title = "Stop";
        player.onended = resetPlayButton;
      }).catch(function (err) { console.error(err); });
    });
  }

  if (deleteBtn) {
    deleteBtn.addEventListener("click", function () {
      if (currentlyPlayingBtn === playBtn) {
        player.pause();
        player.currentTime = 0;
        resetPlayButton();
      }
      audioBlob = null;
      audioChunks = [];
      if (voiceChip) voiceChip.style.display = "none";
    });
  }
}

// =====================================
// CHANGE PASSWORD
// =====================================

function setupChangePassword() {
  const openBtn = document.getElementById("changePasscodeBtn");
  const modal = document.getElementById("changePasswordModal");
  const submitBtn = document.getElementById("submitPasswordChange");
  const cancelBtn = document.getElementById("cancelPasswordChange");
  const oldInput = document.getElementById("oldPasswordInput");
  const newInput = document.getElementById("newPasswordInput");
  const confirmInput = document.getElementById("confirmPasswordInput");
  const errorEl = document.getElementById("changePasswordError");

  if (!openBtn || !modal) return;

  function closeModal() {
    modal.classList.remove("show");
    modal.style.display = "none";
    oldInput.value = "";
    newInput.value = "";
    confirmInput.value = "";
    errorEl.textContent = "";
    errorEl.style.display = "none";
  }

  openBtn.addEventListener("click", function () {
    modal.style.display = "flex";
    modal.classList.add("show");
    oldInput.focus();
  });

  cancelBtn.addEventListener("click", closeModal);

  submitBtn.addEventListener("click", async function () {
    const oldPassword = oldInput.value;
    const newPassword = newInput.value;
    const confirmPassword = confirmInput.value;

    errorEl.style.display = "none";

    if (!oldPassword || !newPassword || !confirmPassword) {
      errorEl.textContent = "Please fill all fields.";
      errorEl.style.display = "block";
      return;
    }
    if (newPassword !== confirmPassword) {
      errorEl.textContent = "New passwords do not match.";
      errorEl.style.display = "block";
      return;
    }

    submitBtn.disabled = true;
    try {
      const res = await fetch("/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: CURRENT_USER.id, oldPassword, newPassword })
      });
      const data = await res.json();
      submitBtn.disabled = false;

      if (data.success) {
        closeModal();
        showSuccessPopup("Password Updated!", "Your password has been changed.", "🔒");
      } else {
        errorEl.textContent = data.message || "Could not update password.";
        errorEl.style.display = "block";
      }
    } catch (err) {
      submitBtn.disabled = false;
      errorEl.textContent = "Could not reach the server.";
      errorEl.style.display = "block";
    }
  });
}

// =====================================
// PWA INSTALL BUTTON
// =====================================

let deferredInstallPrompt = null;

window.addEventListener("beforeinstallprompt", function (event) {
  event.preventDefault();
  deferredInstallPrompt = event;
  const installBtn = document.getElementById("installBtn");
  if (installBtn) installBtn.style.display = "flex";
});

document.addEventListener("DOMContentLoaded", function () {
  const installBtn = document.getElementById("installBtn");
  if (!installBtn) return;

  installBtn.addEventListener("click", async function () {
    if (!deferredInstallPrompt) {
      showSuccessPopup("Install", "On iPhone/iPad: tap Share, then \"Add to Home Screen\". On Android/Desktop Chrome: open the browser menu and choose \"Install App\".", "📲");
      return;
    }
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installBtn.style.display = "none";
    if (choice && choice.outcome === "accepted") {
      showSuccessPopup("Installed!", "Blue Farm File Transfer has been added to your device.", "📲");
    }
  });
});

window.addEventListener("appinstalled", function () {
  const installBtn = document.getElementById("installBtn");
  if (installBtn) installBtn.style.display = "none";
  deferredInstallPrompt = null;
});

window.addEventListener("error", function (event) {
  console.error("JavaScript Error:", event.error || event.message);
});
