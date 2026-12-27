import { parseIdeaTask, sortIdeas } from "./parser.js";

const STORAGE_KEYS = {
  ENDPOINT: "z2a_endpoint_url",
  SECRET: "z2a_secret_key",
  CACHE: "z2a_cached_items_v1",
  SYNCED_AT: "z2a_synced_at",
  SORT: "z2a_sort_mode",
};

const PREVIEW_TASKS = [
  {
    id: "demo-1",
    rawTitle: "[Z2A] Auto-sort Gmail receipts into a monthly tax tracker | 8m | 2",
    notes: "Hook: Stop manually hunting PDF invoices every tax season.\nBuild: 1) Pull all receipt emails from Gmail via Antigravity. 2) Extract vendor, date & total into a clean CSV. 3) Generate a private local monthly summary dashboard.",
    updated: "2026-12-27T07:00:00.000Z",
  },
  {
    id: "demo-2",
    rawTitle: "[Z2A] Turn messy meeting voice memos into clean follow-up emails | 6m | 1",
    notes: "Hook: Drop raw voice memo audio into a folder and get ready-to-send client recaps.\nBuild: 1) Transcribe & extract action items. 2) Draft clean follow-up emails per attendee. 3) Save as a reusable 1-click Skill.",
    updated: "2026-12-27T06:30:00.000Z",
  },
  {
    id: "demo-3",
    rawTitle: "[Z2A] Build a personal price-drop monitor that emails you deals | 11m | 4",
    notes: "Hook: Track 15 product pages without paying for tracker extensions.\nBuild: 1) Use real browser automation to scrape live prices. 2) Compare against target prices in a local JSON log. 3) Trigger a Gmail alert on drops.",
    updated: "2026-12-27T05:15:00.000Z",
  },
  {
    id: "demo-4",
    rawTitle: "[Z2A] Batch-rename & organize 500 messy download folder files | 7m | 2",
    notes: "Hook: Turn a chaotic Downloads folder into date-sorted folders in 60 seconds.\nBuild: 1) Inspect PDFs/images locally. 2) Rename by content + date. 3) Package into a reusable weekly cleaner Skill.",
    updated: "2026-12-26T22:00:00.000Z",
  },
  {
    id: "demo-5",
    rawTitle: "[Z2A] Build a Gemini-connected Android PWA with zero servers | 14m | 5",
    notes: "Hook: Control your own custom phone app by talking to Gemini for $0/mo.\nBuild: 1) Use Google Tasks + 30-line Apps Script bridge. 2) Generate clean PWA + Android icons. 3) Push to GitHub Pages and install on Android Chrome.",
    updated: "2026-12-26T18:40:00.000Z",
  },
  {
    id: "demo-6",
    rawTitle: "[Z2A] Auto-generate weekly YouTube competitor research briefs | 9m | 3",
    notes: "Hook: Spot breakout videos in your niche automatically every Sunday.\nBuild: 1) Open 10 channel pages in the browser. 2) Compare view velocity vs subscriber ratio. 3) Output a sortable offline opportunity board.",
    updated: "2026-12-26T14:20:00.000Z",
  },
];

// DOM Elements
const els = {
  list: document.getElementById("idea-list"),
  emptyState: document.getElementById("empty-state"),
  ideaCount: document.getElementById("idea-count"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
  noticeBanner: document.getElementById("notice-banner"),
  noticeText: document.getElementById("notice-text"),
  noticeAction: document.getElementById("notice-action"),
  refreshBtn: document.getElementById("refresh-btn"),
  settingsBtn: document.getElementById("settings-btn"),
  sortRecent: document.getElementById("sort-recent"),
  sortMinutes: document.getElementById("sort-minutes"),
  sortRating: document.getElementById("sort-rating"),
  settingsBackdrop: document.getElementById("settings-backdrop"),
  settingsSheet: document.getElementById("settings-sheet"),
  closeSettingsBtn: document.getElementById("close-settings-btn"),
  settingsForm: document.getElementById("settings-form"),
  endpointInput: document.getElementById("endpoint-input"),
  secretInput: document.getElementById("secret-input"),
  settingsFeedback: document.getElementById("settings-feedback"),
  saveSettingsBtn: document.getElementById("save-settings-btn"),
  demoModeBtn: document.getElementById("demo-mode-btn"),
  copyRuleBtn: document.getElementById("copy-rule-btn"),
  geminiRuleText: document.getElementById("gemini-rule-text"),
  detailBackdrop: document.getElementById("detail-backdrop"),
  detailSheet: document.getElementById("detail-sheet"),
  closeDetailBtn: document.getElementById("close-detail-btn"),
  copyDetailBtn: document.getElementById("copy-detail-btn"),
  detailTitle: document.getElementById("detail-title"),
  detailMeta: document.getElementById("detail-meta"),
  detailDescription: document.getElementById("detail-description"),
  toast: document.getElementById("toast"),
  ptrIndicator: document.getElementById("ptr-indicator"),
};

// App State
const state = {
  items: [],
  activeDetailIdea: null,
  sortMode: loadSortMode(),
  endpoint: localStorage.getItem(STORAGE_KEYS.ENDPOINT) || "",
  secret: localStorage.getItem(STORAGE_KEYS.SECRET) || "",
  syncedAt: localStorage.getItem(STORAGE_KEYS.SYNCED_AT) || "",
  isSyncing: false,
  toastTimer: null,
};

function isConfigured() {
  return Boolean(state.endpoint.trim());
}

function loadSortMode() {
  const saved = localStorage.getItem(STORAGE_KEYS.SORT);
  const valid = ["recent", "minutes-asc", "minutes-desc", "rating-asc", "rating-desc"];
  return valid.includes(saved) ? saved : "recent";
}

function saveSortMode(mode) {
  state.sortMode = mode;
  localStorage.setItem(STORAGE_KEYS.SORT, mode);
}

// ==========================================================================
// Rendering
// ==========================================================================

function renderSortPills() {
  const pills = [els.sortRecent, els.sortMinutes, els.sortRating];
  pills.forEach((btn) => btn.classList.remove("is-active"));

  const minDir = els.sortMinutes.querySelector(".sort-dir");
  const rateDir = els.sortRating.querySelector(".sort-dir");
  minDir.textContent = "";
  rateDir.textContent = "";

  if (state.sortMode === "recent") {
    els.sortRecent.classList.add("is-active");
  } else if (state.sortMode === "minutes-asc") {
    els.sortMinutes.classList.add("is-active");
    minDir.textContent = "↑";
  } else if (state.sortMode === "minutes-desc") {
    els.sortMinutes.classList.add("is-active");
    minDir.textContent = "↓";
  } else if (state.sortMode === "rating-asc") {
    els.sortRating.classList.add("is-active");
    rateDir.textContent = "↑";
  } else if (state.sortMode === "rating-desc") {
    els.sortRating.classList.add("is-active");
    rateDir.textContent = "↓";
  }
}

function renderStatus(statusType, message) {
  els.statusDot.classList.remove("is-live", "is-error");
  if (statusType === "live") {
    els.statusDot.classList.add("is-live");
  } else if (statusType === "error") {
    els.statusDot.classList.add("is-error");
  }
  els.statusText.textContent = message;
}

function showNotice(message, actionLabel, isError = false, onAction = null) {
  els.noticeText.textContent = message;
  els.noticeAction.textContent = actionLabel;
  els.noticeBanner.classList.toggle("is-error", isError);
  els.noticeBanner.hidden = false;
  els.noticeAction.onclick = onAction || (() => openSettings());
}

function hideNotice() {
  els.noticeBanner.hidden = true;
}

function renderSkeletons(count = 4) {
  els.emptyState.hidden = true;
  els.list.innerHTML = Array.from({ length: count })
    .map(
      () => `
      <li class="skeleton-card" aria-hidden="true">
        <div class="skeleton-line w-75"></div>
        <div class="skeleton-row">
          <div class="skeleton-line skeleton-pill"></div>
          <div class="skeleton-line skeleton-stars"></div>
        </div>
      </li>`
    )
    .join("");
}

function createStarSvg(filled) {
  return `<svg class="star-svg ${filled ? "is-filled" : "is-empty"}" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.957a1 1 0 00.95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.368 2.448a1 1 0 00-.364 1.118l1.287 3.957c.3.921-.755 1.688-1.54 1.118l-3.368-2.448a1 1 0 00-1.176 0l-3.368 2.448c-.784.57-1.838-.197-1.539-1.118l1.287-3.957a1 1 0 00-.364-1.118L2.063 9.384c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 00.95-.69l1.286-3.957z"/>
  </svg>`;
}

function renderStars(rating) {
  if (rating === null || rating === undefined) {
    return `<span class="rating-empty" aria-label="No difficulty rating">—</span>`;
  }
  const svgs = Array.from({ length: 5 }, (_, i) => createStarSvg(i < rating)).join("");
  return `<div class="stars" aria-label="Difficulty ${rating} out of 5">${svgs}</div>`;
}

function renderIdeas() {
  renderSortPills();

  const sorted = sortIdeas(state.items, state.sortMode);
  els.ideaCount.textContent = String(sorted.length);

  if (sorted.length === 0) {
    els.list.innerHTML = "";
    els.emptyState.hidden = false;
    return;
  }

  els.emptyState.hidden = true;
  const fragment = document.createDocumentFragment();

  sorted.forEach((idea, index) => {
    const li = document.createElement("li");
    li.className = idea.description ? "idea-card has-notes" : "idea-card";
    li.style.animationDelay = `${Math.min(index * 24, 180)}ms`;
    li.setAttribute("role", "button");
    li.setAttribute("tabindex", "0");
    li.setAttribute("aria-label", `View build details for ${idea.title}`);

    const titleRow = document.createElement("div");
    titleRow.className = "idea-title-row";

    const titleEl = document.createElement("h2");
    titleEl.className = "idea-title";
    titleEl.textContent = idea.title;

    const chevronHtml = `<svg class="idea-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="7.5 4.5 13 10 7.5 15.5"/></svg>`;

    titleRow.appendChild(titleEl);
    titleRow.insertAdjacentHTML("beforeend", chevronHtml);

    const metaEl = document.createElement("div");
    metaEl.className = "idea-meta";
    metaEl.innerHTML = `${renderLengthPill(idea.minutesLabel)}${renderStars(idea.rating)}`;

    li.appendChild(titleRow);
    li.appendChild(metaEl);

    li.addEventListener("click", () => openDetail(idea));
    li.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openDetail(idea);
      }
    });

    fragment.appendChild(li);
  });

  els.list.innerHTML = "";
  els.list.appendChild(fragment);
}

function renderLengthPill(minutesLabel) {
  return minutesLabel
    ? `<span class="length-pill" aria-label="Estimated render length ${escapeHtml(minutesLabel)}">
         <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
           <circle cx="12" cy="12" r="9"/>
           <polyline points="12 7 12 12 15.5 14"/>
         </svg>
         <span>${escapeHtml(minutesLabel)}</span>
       </span>`
    : `<span class="length-pill is-empty" aria-label="Estimated length not set">
         <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
           <circle cx="12" cy="12" r="9"/>
           <polyline points="12 7 12 12 15.5 14"/>
         </svg>
         <span>—</span>
       </span>`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatSyncTime(iso) {
  if (!iso) return "Synced";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Synced";
  return `Synced ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

function showToast(msg) {
  clearTimeout(state.toastTimer);
  els.toast.textContent = msg;
  els.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2200);
}

// ==========================================================================
// Data Fetching & Cache
// ==========================================================================

function loadCachedItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function saveCachedItems(items, syncedAt) {
  try {
    localStorage.setItem(STORAGE_KEYS.CACHE, JSON.stringify(items));
    localStorage.setItem(STORAGE_KEYS.SYNCED_AT, syncedAt);
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchFromAppsScript(endpoint, secret) {
  const url = new URL(endpoint);
  if (secret) {
    url.searchParams.set("key", secret);
  }
  url.searchParams.set("_t", String(Date.now()));

  // Plain GET with no custom headers or cache directives avoids CORS preflight on Apps Script redirects
  const res = await fetch(url.toString());

  if (!res.ok) {
    throw new Error(`Sync failed (HTTP ${res.status})`);
  }

  const data = await res.json();
  if (!data || data.ok !== true) {
    throw new Error(data?.error || "Invalid response from Apps Script");
  }

  const rawItems = Array.isArray(data.items) ? data.items : [];
  return rawItems.map((task, idx) => parseIdeaTask(task, idx));
}

async function syncIdeas({ silent = false } = {}) {
  if (!isConfigured()) {
    state.items = PREVIEW_TASKS.map((t, idx) => parseIdeaTask(t, idx));
    renderStatus("preview", "Preview mode");
    showNotice("Showing sample ideas. Connect your Google Tasks bridge to sync with Gemini.", "Connect");
    renderIdeas();
    return;
  }

  if (state.isSyncing) return;
  state.isSyncing = true;
  els.refreshBtn.classList.add("is-spinning");

  if (!silent && state.items.length === 0) {
    renderSkeletons(4);
  }
  renderStatus("live", "Syncing…");

  try {
    const freshItems = await fetchFromAppsScript(state.endpoint, state.secret);
    const nowIso = new Date().toISOString();
    state.items = freshItems;
    state.syncedAt = nowIso;
    saveCachedItems(freshItems, nowIso);
    hideNotice();
    renderStatus("live", formatSyncTime(nowIso));
    renderIdeas();
    if (!silent) {
      showToast("Up to date");
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not reach Google Tasks";
    renderStatus("error", state.syncedAt ? `Offline · ${formatSyncTime(state.syncedAt)}` : "Sync error");
    showNotice(message, "Settings", true, () => openSettings());
    if (state.items.length === 0) {
      renderIdeas();
    }
  } finally {
    state.isSyncing = false;
    els.refreshBtn.classList.remove("is-spinning");
  }
}

// ==========================================================================
// Sort Interactions
// ==========================================================================

els.sortRecent.addEventListener("click", () => {
  saveSortMode("recent");
  renderIdeas();
});

els.sortMinutes.addEventListener("click", () => {
  const next = state.sortMode === "minutes-asc" ? "minutes-desc" : "minutes-asc";
  saveSortMode(next);
  renderIdeas();
});

els.sortRating.addEventListener("click", () => {
  const next = state.sortMode === "rating-asc" ? "rating-desc" : "rating-asc";
  saveSortMode(next);
  renderIdeas();
});

els.refreshBtn.addEventListener("click", () => {
  if (!isConfigured()) {
    showToast("Connect Google Tasks in Settings to sync");
    return;
  }
  syncIdeas({ silent: false });
});

// ==========================================================================
// Settings Bottom Sheet
// ==========================================================================

function openSettings() {
  els.endpointInput.value = state.endpoint;
  els.secretInput.value = state.secret;
  els.settingsFeedback.hidden = true;
  els.settingsBackdrop.hidden = false;
  els.settingsSheet.hidden = false;

  requestAnimationFrame(() => {
    els.settingsBackdrop.classList.add("is-open");
    els.settingsSheet.classList.add("is-open");
  });
}

function closeSettings() {
  els.settingsBackdrop.classList.remove("is-open");
  els.settingsSheet.classList.remove("is-open");
  setTimeout(() => {
    els.settingsBackdrop.hidden = true;
    els.settingsSheet.hidden = true;
  }, 260);
}

els.settingsBtn.addEventListener("click", openSettings);
els.closeSettingsBtn.addEventListener("click", closeSettings);
els.settingsBackdrop.addEventListener("click", closeSettings);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!els.settingsSheet.hidden) closeSettings();
    if (!els.detailSheet.hidden) closeDetail();
  }
});

// ==========================================================================
// Idea Detail Bottom Sheet
// ==========================================================================

function openDetail(idea) {
  state.activeDetailIdea = idea;
  els.detailTitle.textContent = idea.title;
  els.detailMeta.innerHTML = `${renderLengthPill(idea.minutesLabel)}${renderStars(idea.rating)}`;

  if (idea.description) {
    els.detailDescription.textContent = idea.description;
    els.detailDescription.classList.remove("is-empty");
  } else {
    els.detailDescription.textContent =
      "No build description yet. Ask Gemini to add a short build plan to this task's notes in Google Tasks.";
    els.detailDescription.classList.add("is-empty");
  }

  els.copyDetailBtn.textContent = "Copy";
  els.detailBackdrop.hidden = false;
  els.detailSheet.hidden = false;

  requestAnimationFrame(() => {
    els.detailBackdrop.classList.add("is-open");
    els.detailSheet.classList.add("is-open");
  });
}

function closeDetail() {
  els.detailBackdrop.classList.remove("is-open");
  els.detailSheet.classList.remove("is-open");
  setTimeout(() => {
    els.detailBackdrop.hidden = true;
    els.detailSheet.hidden = true;
    state.activeDetailIdea = null;
  }, 260);
}

els.closeDetailBtn.addEventListener("click", closeDetail);
els.detailBackdrop.addEventListener("click", closeDetail);

els.copyDetailBtn.addEventListener("click", async () => {
  const idea = state.activeDetailIdea;
  if (!idea) return;
  const metaParts = [];
  if (idea.minutesLabel) metaParts.push(idea.minutesLabel);
  if (idea.rating) metaParts.push(`${idea.rating}/5 ★`);
  const summary = [
    idea.title,
    metaParts.length ? metaParts.join(" · ") : "",
    idea.description ? `\n${idea.description}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    await navigator.clipboard.writeText(summary);
    els.copyDetailBtn.textContent = "Copied";
    setTimeout(() => {
      els.copyDetailBtn.textContent = "Copy";
    }, 1800);
  } catch {
    showToast("Could not copy to clipboard");
  }
});

els.settingsForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const endpoint = els.endpointInput.value.trim();
  const secret = els.secretInput.value.trim();

  if (!endpoint) {
    els.settingsFeedback.textContent = "Please paste your Google Apps Script Web App URL.";
    els.settingsFeedback.hidden = false;
    return;
  }

  try {
    const parsedUrl = new URL(endpoint);
    if (parsedUrl.protocol !== "https:") {
      throw new Error("URL must start with https://");
    }
  } catch {
    els.settingsFeedback.textContent = "Please enter a valid https:// URL.";
    els.settingsFeedback.hidden = false;
    return;
  }

  els.settingsFeedback.hidden = true;
  els.saveSettingsBtn.disabled = true;
  els.saveSettingsBtn.textContent = "Testing connection…";

  try {
    const testedItems = await fetchFromAppsScript(endpoint, secret);
    const nowIso = new Date().toISOString();

    state.endpoint = endpoint;
    state.secret = secret;
    state.items = testedItems;
    state.syncedAt = nowIso;

    localStorage.setItem(STORAGE_KEYS.ENDPOINT, endpoint);
    localStorage.setItem(STORAGE_KEYS.SECRET, secret);
    saveCachedItems(testedItems, nowIso);

    hideNotice();
    renderStatus("live", formatSyncTime(nowIso));
    renderIdeas();
    closeSettings();
    showToast(`Connected · ${testedItems.length} idea${testedItems.length === 1 ? "" : "s"}`);
  } catch (err) {
    els.settingsFeedback.textContent =
      err instanceof Error ? err.message : "Could not connect. Check URL, secret key, and deployment access.";
    els.settingsFeedback.hidden = false;
  } finally {
    els.saveSettingsBtn.disabled = false;
    els.saveSettingsBtn.textContent = "Save & Sync";
  }
});

els.demoModeBtn.addEventListener("click", () => {
  state.endpoint = "";
  state.secret = "";
  localStorage.removeItem(STORAGE_KEYS.ENDPOINT);
  localStorage.removeItem(STORAGE_KEYS.SECRET);
  localStorage.removeItem(STORAGE_KEYS.CACHE);
  localStorage.removeItem(STORAGE_KEYS.SYNCED_AT);
  closeSettings();
  syncIdeas({ silent: true });
  showToast("Switched to preview mode");
});

els.copyRuleBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(els.geminiRuleText.textContent.trim());
    els.copyRuleBtn.textContent = "Copied";
    setTimeout(() => {
      els.copyRuleBtn.textContent = "Copy";
    }, 1800);
  } catch {
    showToast("Select and copy the instruction text");
  }
});

// ==========================================================================
// Pull-to-Refresh (Android Touch)
// ==========================================================================

let ptrStartY = 0;
let ptrPulling = false;
const PTR_THRESHOLD = 72;

window.addEventListener(
  "touchstart",
  (e) => {
    if (window.scrollY === 0 && !state.isSyncing && els.settingsSheet.hidden && els.detailSheet.hidden) {
      ptrStartY = e.touches[0].clientY;
      ptrPulling = true;
    }
  },
  { passive: true }
);

window.addEventListener(
  "touchmove",
  (e) => {
    if (!ptrPulling) return;
    const dy = e.touches[0].clientY - ptrStartY;
    if (dy > 12) {
      const clamped = Math.min(dy * 0.45, 58);
      els.ptrIndicator.classList.add("is-visible");
      els.ptrIndicator.style.transform = `translate(-50%, ${clamped - 44}px)`;
    } else if (dy < 0) {
      ptrPulling = false;
      els.ptrIndicator.classList.remove("is-visible");
    }
  },
  { passive: true }
);

window.addEventListener(
  "touchend",
  async (e) => {
    if (!ptrPulling) return;
    ptrPulling = false;
    const dy = e.changedTouches[0].clientY - ptrStartY;

    if (dy >= PTR_THRESHOLD && isConfigured()) {
      els.ptrIndicator.classList.add("is-refreshing");
      els.ptrIndicator.style.transform = "translate(-50%, 10px)";
      await syncIdeas({ silent: true });
      els.ptrIndicator.classList.remove("is-refreshing", "is-visible");
      els.ptrIndicator.style.transform = "translate(-50%, -48px)";
      showToast("Synced");
    } else {
      els.ptrIndicator.classList.remove("is-visible");
      els.ptrIndicator.style.transform = "translate(-50%, -48px)";
    }
  },
  { passive: true }
);

// Auto-refresh when returning to the app on Android
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && isConfigured()) {
    syncIdeas({ silent: true });
  }
});

// ==========================================================================
// Service Worker & Initial Boot
// ==========================================================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Non-fatal if opened via file://
    });
  });
}

function boot() {
  if (isConfigured()) {
    const cached = loadCachedItems();
    if (cached) {
      state.items = cached;
      renderStatus("live", formatSyncTime(state.syncedAt));
      renderIdeas();
    } else {
      renderSkeletons(4);
    }
    syncIdeas({ silent: true });
  } else {
    syncIdeas({ silent: true });
  }
}

boot();
