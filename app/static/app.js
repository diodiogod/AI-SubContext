const STORAGE_KEY = "ai-subcontext-settings";
const MODEL_HISTORY_KEY = "ai-subcontext-model-history";
const MODEL_CALL_STATS_KEY = "ai-subcontext-model-call-stats";
const LANGUAGE_TIPS_HISTORY_KEY = "ai-subcontext-language-tips-history";
const CONSOLE_SCROLL_STATE_KEY = "ai-subcontext-console-scroll-state";
const CONSOLE_UI_STATE_KEY = "ai-subcontext-console-ui-state";
const MAX_MODEL_HISTORY = 10;
const MAX_LANGUAGE_TIPS_HISTORY = 20;
const LANGUAGE_TIPS_TARGET_SETUP = "setup";
const LANGUAGE_TIPS_TARGET_MAIN = "context-main";
const form = document.getElementById("job-form");
const jobsEl = document.getElementById("jobs");
const refreshBtn = document.getElementById("refresh-btn");
const clearFinishedBtn = document.getElementById("clear-finished-btn");
const jobsSearchEl = document.getElementById("jobs-search");
const jobsFilterButtons = [...document.querySelectorAll("[data-jobs-filter]")];
const jobsResultSummaryEl = document.getElementById("jobs-result-summary");
const jobsSyncStatusEl = document.getElementById("jobs-sync-status");
const jobsEvidenceToggle = document.getElementById("jobs-evidence-toggle");
const jobsSortEl = document.getElementById("jobs-sort");
const consoleToastEl = document.getElementById("console-toast");
const confirmDialog = document.getElementById("confirm-dialog");
const confirmDialogTitle = document.getElementById("confirm-dialog-title");
const confirmDialogMessage = document.getElementById("confirm-dialog-message");
const confirmDialogCancel = document.getElementById("confirm-dialog-cancel");
const confirmDialogSubmit = document.getElementById("confirm-dialog-submit");
const activeJobCard = document.getElementById("active-job-card");
const dialog = document.getElementById("context-dialog");
const contextDialogTitle = document.getElementById("context-dialog-title");
const contextDialogBody = document.getElementById("context-dialog-body");
const detailDialog = document.getElementById("detail-dialog");
const detailDialogTitle = document.getElementById("detail-dialog-title");
const detailDialogBody = document.getElementById("detail-dialog-body");
const visionEvidenceDialog = document.getElementById("vision-evidence-dialog");
const visionEvidenceDialogTitle = document.getElementById("vision-evidence-dialog-title");
const visionEvidenceDialogBody = document.getElementById("vision-evidence-dialog-body");
const visionEvidencePrev = document.getElementById("vision-evidence-prev");
const visionEvidenceNext = document.getElementById("vision-evidence-next");
const logDialog = document.getElementById("log-dialog");
const logDialogTitle = document.getElementById("log-dialog-title");
const logDialogBody = document.getElementById("log-dialog-body");
const reviewDialog = document.getElementById("review-dialog");
const reviewDialogTitle = document.getElementById("review-dialog-title");
const reviewDialogBody = document.getElementById("review-dialog-body");
const snapshotDialog = document.getElementById("snapshot-dialog");
const snapshotDialogTitle = document.getElementById("snapshot-dialog-title");
const snapshotDialogBody = document.getElementById("snapshot-dialog-body");
const saveContextBtn = document.getElementById("save-context-btn");
const generateContextBtn = document.getElementById("generate-context-btn");
const saveSnapshotBtn = document.getElementById("save-snapshot-btn");
const generateSnapshotBtn = document.getElementById("generate-snapshot-btn");
const fileInput = document.getElementById("file");
const translatedFileInput = document.getElementById("translated_file");
const videoFileInput = document.getElementById("video_file");
const localVideoPathInput = document.getElementById("local_video_path");
const pickLocalVideoBtn = document.getElementById("pick-local-video-btn");
const dropLocalVideoBtn = document.getElementById("drop-local-video-btn");
const clearLocalVideoBtn = document.getElementById("clear-local-video-btn");
const dropZone = document.getElementById("drop-zone");
const translatedDropZone = document.getElementById("translated-drop-zone");
const videoDropZone = document.getElementById("video-file-picker");
const selectedFile = document.getElementById("selected-file");
const selectedTranslatedFile = document.getElementById("selected-translated-file");
const selectedVideoFile = document.getElementById("selected-video-file");
const selectedLocalVideo = document.getElementById("selected-local-video");
const reuseVisualContextOption = document.getElementById("reuse-visual-context-option");
const reuseVisualContextInput = document.getElementById("reuse_visual_context");
const reuseVisualContextTitle = document.getElementById("reuse-visual-context-title");
const reuseVisualContextNote = document.getElementById("reuse-visual-context-note");
const referenceTracksCard = document.querySelector(".reference-tracks-card");
const referenceTracksEl = document.getElementById("reference-tracks");
const addReferenceTrackBtn = document.getElementById("add-reference-track-btn");
const apiKeyInput = document.getElementById("api_key");
const apiKeyVisibilityBtn = document.getElementById("api-key-visibility");
const modelInput = document.getElementById("model");
const modelHistory = document.getElementById("model-history");
const modelSelect = document.getElementById("model-select");
const loadModelsBtn = document.getElementById("load-models-btn");
const modelListStatus = document.getElementById("model-list-status");
const testConnectionBtn = document.getElementById("test-connection-btn");
const reviewExistingBtn = document.getElementById("review-existing-btn");
const connectionTestResult = document.getElementById("connection-test-result");
const initialCardStrategyInput = document.getElementById("initial_card_strategy");
const initialCardMaxCharsInput = document.getElementById("initial_card_max_chars");
const initialCardEstimate = document.getElementById("initial-card-estimate");
const adaptiveVisionInput = document.getElementById("adaptive_vision");
const visualSceneContextInput = document.getElementById("visual_scene_context");
const visionControls = document.getElementById("vision-controls");
const sceneVisionControls = document.getElementById("scene-vision-controls");
const adaptiveVisionControls = document.getElementById("adaptive-vision-controls");
const visionReadiness = document.getElementById("vision-readiness");
const resetPromptLabBtn = document.getElementById("reset-prompt-lab-btn");
const formReloadStatus = document.getElementById("form-reload-status");
const consoleTabButtons = [...document.querySelectorAll("[data-console-tab]")];
const consoleTabPanels = [...document.querySelectorAll("[data-console-panel]")];

for (const helpDot of document.querySelectorAll(".info-dot[title]")) {
  helpDot.tabIndex = 0;
  helpDot.setAttribute("role", "note");
  helpDot.setAttribute("aria-label", `Help: ${helpDot.title}`);
}

let editingJobId = null;
let openLogJobId = null;
let openReviewJobId = null;
let openReviewFilter = "all";
let openSnapshotJobId = null;
let openSnapshotBatchIndex = null;
let remoteModelOptions = [];
const reviewDrafts = new Map();
const reviewInstructionDrafts = new Map();
const contextEditorDrafts = new Map();
const contextEditorBaselines = new Map();
const contextLanguageTipsDrafts = new Map();
let referenceTrackCounter = 0;
let initialCardEstimateToken = 0;
let sourceSubtitleTextStats = null;
let runtimeDefaults = {};
let createJobInFlight = false;
let reusableVideoSource = null;
let reusableVisualContextSource = null;
let reusableVisualContextVideoChanged = false;
const expandedContextHistory = new Set();
const collapsedJobAuxiliary = new Set();
const expandedActiveContext = new Set();
const expandedJobMoreActions = new Set();
let activeJobRenderSignature = "";
const renderedContextSnapshots = new Map();
const modelCallParserState = new Map();
const modelCallRenderedState = new Map();
const modelCallAnimation = { jobId: null, rafId: null };
const logDialogTabs = new Map();
const logDialogReadingState = new Map();
const visionRailScrollState = new Map();
const visionRailNavigationState = new WeakMap();
const visionRailWheelState = new WeakMap();
const seenVisionFrameIds = new Set();
const jobCardRenderSignatures = new Map();
const VIDEO_FILE_EXTENSIONS = new Set(["mp4", "mkv", "webm", "mov", "avi", "m4v", "ts"]);
const jobsById = new Map();
const fullJobsById = new Map();
const reviewJobsById = new Map();
let openVisionEvidenceJobId = null;
let openVisionEvidenceFrameId = null;
let consoleScrollRestorePending = true;
let consoleScrollSaveFrame = null;
let consoleUiRestorePending = true;
let consoleUiSaveFrame = null;
let consoleScrollRestoreAttempts = 0;
let currentJobs = [];
let currentJobsFilter = "all";
let currentJobsSearch = "";
let currentJobsSort = "recent";
let selectedJobsLibraryId = "";
let openModernJobMenuId = "";
let openModernInspectorMenu = "";
let lastJobsPayload = "";
let jobsFetchSequence = 0;
let jobsFetchController = null;
let jobsFetchInFlight = false;
let jobsConnectionFailed = false;
let consoleToastTimer = null;
let pendingConfirmationResolve = null;
const pendingJobActions = new Set();

function setJobsSyncStatus(message, tone = "live") {
  if (!jobsSyncStatusEl) return;
  jobsSyncStatusEl.textContent = message;
  jobsSyncStatusEl.dataset.tone = tone;
  window.dispatchEvent(new CustomEvent("subtitle-studio:connection-status", { detail: { message, tone } }));
}

function showConsoleToast(message, tone = "info") {
  if (!consoleToastEl) return;
  consoleToastEl.textContent = message;
  consoleToastEl.dataset.tone = tone;
  consoleToastEl.setAttribute("role", tone === "error" ? "alert" : "status");
  consoleToastEl.setAttribute("aria-live", tone === "error" ? "assertive" : "polite");
  consoleToastEl.hidden = false;
  if (consoleToastTimer !== null) window.clearTimeout(consoleToastTimer);
  consoleToastTimer = window.setTimeout(() => {
    consoleToastEl.hidden = true;
    consoleToastTimer = null;
  }, 5200);
}

function requestConfirmation({ title, message, confirmLabel = "Continue", tone = "danger" }) {
  if (!confirmDialog || !confirmDialogTitle || !confirmDialogMessage || !confirmDialogSubmit) {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  if (pendingConfirmationResolve) return Promise.resolve(false);
  confirmDialogTitle.textContent = title;
  confirmDialogMessage.textContent = message;
  confirmDialogSubmit.textContent = confirmLabel;
  confirmDialogSubmit.classList.toggle("danger", tone === "danger");
  confirmDialogSubmit.classList.toggle("warn", tone === "warning");
  confirmDialog.dataset.tone = tone;
  confirmDialog.showModal();
  requestAnimationFrame(() => confirmDialogCancel?.focus());
  return new Promise(resolve => {
    pendingConfirmationResolve = resolve;
  });
}

function settleConfirmation(confirmed) {
  const resolve = pendingConfirmationResolve;
  pendingConfirmationResolve = null;
  if (confirmDialog?.open) confirmDialog.close(confirmed ? "confirm" : "cancel");
  resolve?.(confirmed);
}

function readModelCallStats() {
  const raw = localStorage.getItem(MODEL_CALL_STATS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

let modelCallStats = readModelCallStats();

function organizeConsoleWorkflowLayout() {
  if (!form || form.classList.contains("workflow-columns-ready")) return;
  // Keep the logical 1 → 2 → 3 DOM order for keyboard and screen-reader users.
  // CSS grid places the four existing sections into the two-column workspace.
  form.classList.add("workflow-columns-ready");
}

function writeModelCallStats() {
  localStorage.setItem(MODEL_CALL_STATS_KEY, JSON.stringify(modelCallStats));
}

function readScrollState(storageKey) {
  const raw = sessionStorage.getItem(storageKey);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function writeScrollState(storageKey, state) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  } catch (_) {
    // The app remains usable when private browsing or storage quotas block UI persistence.
  }
}

function readSessionState(storageKey) {
  const raw = sessionStorage.getItem(storageKey);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function writeSessionState(storageKey, state) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  } catch (_) {
    // Keep the live workflow usable even if browser UI-state persistence is unavailable.
  }
}

function parseStoredNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseStoredPositiveNumber(value) {
  const numeric = parseStoredNumber(value);
  return numeric !== null && numeric > 0 ? numeric : null;
}

function saveConsoleScrollState() {
  writeScrollState(CONSOLE_SCROLL_STATE_KEY, {
    scrollTop: window.scrollY || 0,
  });
}

function scheduleConsoleScrollSave() {
  if (consoleScrollSaveFrame !== null) return;
  consoleScrollSaveFrame = requestAnimationFrame(() => {
    consoleScrollSaveFrame = null;
    saveConsoleScrollState();
  });
}

function restoreConsoleScrollState() {
  const state = readScrollState(CONSOLE_SCROLL_STATE_KEY);
  if (!state) return;
  const targetTop = Math.max(0, Number(state.scrollTop || 0));
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const appliedTop = Math.min(targetTop, maxScroll);
  window.scrollTo({ top: appliedTop, behavior: "auto" });
  const closeEnough = Math.abs(window.scrollY - appliedTop) <= 2;
  const canFullyRestore = targetTop <= maxScroll;
  if (closeEnough && canFullyRestore) {
    consoleScrollRestorePending = false;
    consoleScrollRestoreAttempts = 0;
    return;
  }
  if (!consoleScrollRestorePending) {
    consoleScrollRestorePending = true;
  }
  if (consoleScrollRestoreAttempts >= 24) {
    consoleScrollRestorePending = false;
    consoleScrollRestoreAttempts = 0;
    return;
  }
  consoleScrollRestoreAttempts += 1;
  requestAnimationFrame(() => restoreConsoleScrollState());
}

function serializeFormDraft() {
  const draft = {};
  for (const element of form.elements) {
    if (!element.id || element.type === "file" || element.tagName === "BUTTON" || element.dataset.transient === "true") continue;
    draft[element.id] = element.type === "checkbox" ? element.checked : element.value;
  }
  return draft;
}

function serializeReferenceTrackDraft() {
  if (!referenceTracksEl) return [];
  return [...referenceTracksEl.querySelectorAll(".reference-track-row")].map(row => ({
    language: row.querySelector("[data-reference-language]")?.value || "",
    fileName: row.querySelector("[data-reference-file]")?.files?.[0]?.name || "",
  }));
}

function captureConsoleUiState() {
  return {
    tabId: [...consoleTabButtons].find(button => button.classList.contains("active"))?.dataset.consoleTab || "runtime",
    scrollTop: window.scrollY || 0,
    formDraft: serializeFormDraft(),
    referenceTracks: serializeReferenceTrackDraft(),
    editingJobId,
    openLogJobId,
    openReviewJobId,
    openReviewFilter,
    openSnapshotJobId,
    openSnapshotBatchIndex,
    currentJobsFilter,
    currentJobsSearch,
    collapsedJobAuxiliary: [...collapsedJobAuxiliary],
    expandedActiveContext: [...expandedActiveContext],
    expandedJobMoreActions: [...expandedJobMoreActions],
  };
}

function saveConsoleUiState() {
  writeSessionState(CONSOLE_UI_STATE_KEY, captureConsoleUiState());
}

function scheduleConsoleUiSave() {
  if (consoleUiSaveFrame !== null) return;
  consoleUiSaveFrame = requestAnimationFrame(() => {
    consoleUiSaveFrame = null;
    saveConsoleUiState();
  });
}

function restoreConsoleUiState() {
  if (!consoleUiRestorePending) return;
  consoleUiRestorePending = false;
  const state = readSessionState(CONSOLE_UI_STATE_KEY);
  if (!state) return;

  if (state.formDraft && typeof state.formDraft === "object") {
    for (const [key, value] of Object.entries(state.formDraft)) {
      const field = document.getElementById(key);
      if (!field || field.type === "file") continue;
      if (field.type === "checkbox") {
        field.checked = Boolean(value);
      } else {
        field.value = value ?? "";
      }
    }
  }

  if (Array.isArray(state.referenceTracks) && referenceTracksEl) {
    resetReferenceTrackRows();
    for (const rowState of state.referenceTracks) {
      const row = addReferenceTrackRow(rowState?.language || "");
      const label = row?.querySelector("[data-reference-file-name]");
      if (label && rowState?.fileName) {
        label.textContent = `${rowState.fileName} (restore file manually)`;
      }
    }
  }

  if (typeof state.tabId === "string") {
    setConsoleTab(state.tabId);
  }
  openLogJobId = state.openLogJobId || null;
  openReviewJobId = state.openReviewJobId || null;
  openReviewFilter = state.openReviewFilter || "all";
  openSnapshotJobId = state.openSnapshotJobId || null;
  openSnapshotBatchIndex = parseStoredPositiveNumber(state.openSnapshotBatchIndex);
  editingJobId = state.editingJobId || null;
  currentJobsFilter = ["all", "active", "completed", "attention"].includes(state.currentJobsFilter)
    ? state.currentJobsFilter
    : "all";
  currentJobsSearch = String(state.currentJobsSearch || "");
  if (jobsSearchEl) jobsSearchEl.value = currentJobsSearch;
  collapsedJobAuxiliary.clear();
  for (const id of Array.isArray(state.collapsedJobAuxiliary) ? state.collapsedJobAuxiliary : []) collapsedJobAuxiliary.add(String(id));
  expandedActiveContext.clear();
  for (const id of Array.isArray(state.expandedActiveContext) ? state.expandedActiveContext : []) expandedActiveContext.add(String(id));
  expandedJobMoreActions.clear();
  for (const id of Array.isArray(state.expandedJobMoreActions) ? state.expandedJobMoreActions : []) expandedJobMoreActions.add(String(id));
}

function modelCallSignature(job) {
  const model = String(job?.settings?.model || "unknown").trim() || "unknown";
  const batchSize = Math.max(1, Number(job?.settings?.batch_size || 0) || 0);
  return `${model}::b${batchSize}`;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function formatMediaTime(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(Number(milliseconds || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function updateVisionRailFocus(rail) {
  if (!rail) return;
  const frames = [...rail.querySelectorAll(".vision-frame")];
  if (!frames.length) return;
  const railRect = rail.getBoundingClientRect();
  const focusCenter = railRect.left + (railRect.width / 2);
  const focusRange = Math.max(railRect.width * 0.52, 180);

  for (const frame of frames) {
    // Use the untransformed layout position so scaling a focused frame cannot
    // change the next focus calculation and make the carousel pulse or jitter.
    const frameCenter = railRect.left + frame.offsetLeft - rail.scrollLeft + (frame.offsetWidth / 2);
    const distance = Math.abs(frameCenter - focusCenter);
    const focus = Math.max(0, 1 - (distance / focusRange));
    const opacity = 0.4 + (0.6 * focus);
    const scale = 0.68 + (0.44 * focus);
    frame.style.setProperty("--frame-opacity", opacity.toFixed(2));
    frame.style.setProperty("--frame-scale", scale.toFixed(3));
    frame.style.setProperty("--frame-z", String(Math.round(focus * 10)));
  }
}

function scrollVisionRail(rail, direction) {
  if (!rail || !direction) return;
  const now = performance.now();
  const previous = visionRailNavigationState.get(rail) || { direction: 0, streak: 0, at: 0 };
  const continues = previous.direction === direction && now - previous.at < 850;
  const streak = continues ? Math.min(previous.streak + 1, 15) : 1;
  visionRailNavigationState.set(rail, { direction, streak, at: now });
  const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
  const baseDistance = Math.max(280, rail.clientWidth * 0.52);
  const acceleration = 1 + (Math.log2(streak + 1) * 0.9);
  const target = Math.max(0, Math.min(maxScroll, rail.scrollLeft + (direction * baseDistance * acceleration)));
  rail.scrollTo({ left: target, behavior: "smooth" });
  window.setTimeout(() => {
    rememberVisionRailScroll(rail);
    scheduleVisionRailFocus(rail);
  }, 220);
}

function scheduleVisionRailFocus(rail) {
  if (!rail || rail.dataset.focusFramePending === "true") return;
  rail.dataset.focusFramePending = "true";
  requestAnimationFrame(() => {
    rail.dataset.focusFramePending = "false";
    updateVisionRailFocus(rail);
  });
}

function rememberVisionRailScroll(rail) {
  const railKey = rail?.dataset?.visionRailKey;
  if (!railKey) return;
  const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
  const isLive = rail.dataset.visionLive === "true";
  visionRailScrollState.set(railKey, {
    scrollLeft: rail.scrollLeft,
    followLatest: isLive && maxScroll - rail.scrollLeft <= 24,
  });
}

function captureVisionRailScrolls(root = document) {
  for (const rail of root.querySelectorAll(".vision-rail")) {
    rememberVisionRailScroll(rail);
  }
}

function refreshVisionRails(root = document) {
  for (const rail of root.querySelectorAll(".vision-rail")) {
    const railKey = rail.dataset.visionRailKey;
    if (railKey) {
      const saved = visionRailScrollState.get(railKey);
      const isLive = rail.dataset.visionLive === "true";
      if (saved) {
        const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
        rail.scrollLeft = isLive && saved.followLatest
          ? maxScroll
          : Math.min(saved.scrollLeft, maxScroll);
      } else {
        rail.scrollLeft = Math.max(0, rail.scrollWidth - rail.clientWidth);
        visionRailScrollState.set(railKey, {
          scrollLeft: rail.scrollLeft,
          followLatest: isLive,
        });
      }
    }
    updateVisionRailFocus(rail);
  }
}

function renderVisionTimeline(job, compact = false, location = "timeline") {
  const frames = Array.isArray(job?.visual_frames) ? job.visual_frames : [];
  if (!frames.length) return "";
  const totalFrameCount = Math.max(frames.length, Number(job?.visual_frame_count || 0));
  const ordered = [...frames].sort((a, b) => {
    const timeDelta = Number(a.timestamp_ms || 0) - Number(b.timestamp_ms || 0);
    return timeDelta || Number(a.batch_index || 0) - Number(b.batch_index || 0);
  });
  const visible = compact ? ordered.slice(-24) : ordered.slice(-80);
  const newestId = visible[visible.length - 1]?.id;
  const isLive = job?.status === "processing" || job?.status === "queued";
  const stats = job?.vision_stats || {};
  return `
    <section class="vision-timeline ${compact ? "compact" : "expanded"}">
      <div class="vision-timeline-head">
        <div>
          <div class="mini-eyebrow">Visual Evidence</div>
          <div class="job-meta">${escapeHtml(String(totalFrameCount))} frame${totalFrameCount === 1 ? "" : "s"} collected for scene guides and targeted evidence</div>
        </div>
        <div class="vision-timeline-stats">
          <span title="Calls: number of batches that triggered one multimodal follow-up request with screenshots.">Calls ${escapeHtml(String(stats.clarification_requests || 0))}</span>
          ${stats.scene_cards_total ? `<span title="Timestamped visual scene guides prepared before translation.">Scene guides ${escapeHtml(String(stats.scene_cards_created || 0))}/${escapeHtml(String(stats.scene_cards_total))}</span>` : ""}
          <span title="Approved: model-reported visual doubts that passed the app's category, line, question, and per-batch limit checks.">Approved ${escapeHtml(String(stats.doubts_approved || 0))}</span>
          <span title="Revised: subtitle lines whose provisional translation was changed after the model inspected the requested screenshots.">Revised ${escapeHtml(String(stats.lines_revised || 0))}</span>
          ${stats.clarification_failures ? `<span class="failed">Failed ${escapeHtml(String(stats.clarification_failures))}</span>` : ""}
          ${totalFrameCount > visible.length ? `<span class="vision-more">+${escapeHtml(String(totalFrameCount - visible.length))} earlier</span>` : ""}
          <button type="button" class="vision-rail-control" data-vision-scroll="-1" title="Previous evidence · repeated clicks accelerate" aria-label="Previous screenshots">‹</button>
          <button type="button" class="vision-rail-control" data-vision-scroll="1" title="Next evidence · repeated clicks accelerate" aria-label="Next screenshots">›</button>
        </div>
      </div>
      <div class="vision-rail" data-vision-rail-key="${escapeHtml(`${job.id}:${location}`)}" data-vision-live="${isLive ? "true" : "false"}">
        ${visible.map((frame, index) => {
          const frameId = String(frame.id || "");
          const isNew = frameId && !seenVisionFrameIds.has(`${job.id}:${frameId}`);
          if (frameId) seenVisionFrameIds.add(`${job.id}:${frameId}`);
          const age = visible.length - index - 1;
          const cappedAge = Math.min(age, 8);
          const frameOpacity = Math.max(0.48, 1 - cappedAge * 0.055).toFixed(2);
          const positions = Array.isArray(frame.related_positions) ? frame.related_positions : [];
          const categories = Array.isArray(frame.categories) ? frame.categories : [];
          const revised = Array.isArray(frame.revised_positions) ? frame.revised_positions : [];
          const isSceneFrame = frame.status === "scene"
            || (Array.isArray(frame.categories) && frame.categories.includes("scene_context"))
            || frameId.startsWith("b-");
          const positionLabel = positions.length
            ? (isSceneFrame
              ? `Lines ${Number(positions[0]) + 1}-${Number(positions[positions.length - 1]) + 1}`
              : `Lines ${positions.map(position => Number(position) + 1).join(", ")}`)
            : "";
          const title = [
            isSceneFrame ? `Scene ${frame.batch_index || "?"}` : `Batch ${frame.batch_index || "?"}`,
            `Time ${formatMediaTime(frame.timestamp_ms)}`,
            positionLabel,
            categories.length ? categories.join(", ") : "",
          ].filter(Boolean).join(" · ");
          return `
            <button
              type="button"
              class="vision-frame ${frame.status === "failed" ? "failed" : ""} ${frame.status === "pending" ? "pending" : ""} ${isSceneFrame ? "scene-frame" : ""} ${revised.length ? "revised" : ""} ${frameId === newestId ? "latest" : ""} ${isNew ? "is-new" : ""}"
              style="--frame-shrink:${cappedAge * 6}px;--frame-opacity:${frameOpacity}"
              data-vision-frame="${escapeHtml(frameId)}"
              data-vision-job="${escapeHtml(job.id)}"
              title="${escapeHtml(title)}"
            >
              <img src="/api/jobs/${encodeURIComponent(job.id)}/vision/frames/${encodeURIComponent(frameId)}" alt="Visual evidence at ${escapeHtml(formatMediaTime(frame.timestamp_ms))}" loading="lazy" />
              <span class="vision-frame-shade"></span>
              <span class="vision-frame-time">${escapeHtml(formatMediaTime(frame.timestamp_ms))}</span>
              <span class="vision-frame-batch">${isSceneFrame ? "SCENE" : `B${escapeHtml(String(frame.batch_index || "?"))}`}</span>
              ${frame.status === "pending" ? `<span class="vision-frame-pending">analyzing</span>` : ""}
              ${revised.length ? `<span class="vision-frame-result">revised</span>` : ""}
            </button>
          `;
        }).join("")}
      </div>
    </section>
  `;
}

async function openVisionEvidence(jobId, frameId) {
  let job = fullJobsById.get(jobId);
  if (!job) {
    try {
      job = await fetchFullJob(jobId);
    } catch (_) {
      setFormReloadStatus("Could not open visual evidence", "The full job record could not be loaded. Try Refresh and open the frame again.", "warn");
      return;
    }
  }
  let frame = (job?.visual_frames || []).find(item => String(item.id) === String(frameId));
  if (job && !frame) {
    try {
      job = await fetchFullJob(jobId);
      frame = (job?.visual_frames || []).find(item => String(item.id) === String(frameId));
    } catch (_) {
      setFormReloadStatus("Could not refresh visual evidence", "The frame list changed while the job was running. Try opening it again after the next refresh.", "warn");
      return;
    }
  }
  if (!job || !frame || !visionEvidenceDialog || !visionEvidenceDialogBody) {
    showConsoleToast("That visual frame is no longer available.", "warning");
    return;
  }
  const details = Array.isArray(frame.details) ? frame.details : [];
  const isSceneFrame = frame.status === "scene"
    || (Array.isArray(frame.categories) && frame.categories.includes("scene_context"))
    || String(frame.id || "").startsWith("b-");
  const sceneGuide = (job.visual_scene_contexts || []).find(
    item => Array.isArray(item.frame_ids) && item.frame_ids.includes(frameId)
  );
  const imageUrl = `/api/jobs/${encodeURIComponent(jobId)}/vision/frames/${encodeURIComponent(frameId)}`;
  const orderedFrames = [...(job.visual_frames || [])].sort((a, b) => {
    const timeDelta = Number(a.timestamp_ms || 0) - Number(b.timestamp_ms || 0);
    return timeDelta || Number(a.batch_index || 0) - Number(b.batch_index || 0);
  });
  const frameIndex = orderedFrames.findIndex(item => String(item.id) === String(frameId));
  openVisionEvidenceJobId = jobId;
  openVisionEvidenceFrameId = frameId;
  if (visionEvidencePrev) {
    visionEvidencePrev.disabled = frameIndex <= 0;
    visionEvidencePrev.title = frameIndex <= 0 ? "This is the first visual frame." : "Open the previous visual frame.";
  }
  if (visionEvidenceNext) {
    visionEvidenceNext.disabled = frameIndex < 0 || frameIndex >= orderedFrames.length - 1;
    visionEvidenceNext.title = frameIndex >= orderedFrames.length - 1
      ? "This is the latest visual frame."
      : "Open the next visual frame.";
  }
  visionEvidenceDialogTitle.textContent = `${sceneGuide ? `Scene ${sceneGuide.scene_index || "?"}` : `Batch ${frame.batch_index || "?"}`} · ${formatMediaTime(frame.timestamp_ms)}`;
  visionEvidenceDialogBody.innerHTML = `
    <div class="vision-evidence-layout">
      <figure class="vision-evidence-image">
        <img src="${imageUrl}" alt="Visual evidence at ${escapeHtml(formatMediaTime(frame.timestamp_ms))}" />
        <figcaption>
          <span>${escapeHtml(job.video_filename || "Source video")}</span>
          <span>${escapeHtml(frame.status || "used")}</span>
        </figcaption>
      </figure>
      <section class="vision-evidence-copy">
        <div class="job-facts">
          <span class="job-fact">Batch ${escapeHtml(String(frame.batch_index || "?"))}</span>
          <span class="job-fact">Time ${escapeHtml(formatMediaTime(frame.timestamp_ms))}</span>
          ${sceneGuide
            ? `<span class="job-fact">Lines ${escapeHtml(String(Number(sceneGuide.start_position || 0) + 1))}-${escapeHtml(String(Number(sceneGuide.end_position || 0) + 1))}</span>`
            : `<span class="job-fact">${escapeHtml(String(details.length))} doubt${details.length === 1 ? "" : "s"}</span>
               <span class="job-fact">${escapeHtml(String((frame.revised_positions || []).length))} revised</span>`}
        </div>
        ${sceneGuide ? `
          <article class="vision-evidence-detail scene-guide-detail">
            <div class="vision-evidence-detail-head">
              <span class="log-badge info">scene guide</span>
              <span class="log-batch">Scene ${escapeHtml(String(sceneGuide.scene_index || "?"))}</span>
            </div>
            <div class="vision-evidence-field">
              <span>Visual summary</span>
              <strong>${escapeHtml(sceneGuide.summary || "No summary returned.")}</strong>
            </div>
            ${sceneGuide.setting ? `<div class="vision-evidence-field"><span>Setting</span><strong>${escapeHtml(sceneGuide.setting)}</strong></div>` : ""}
            ${(sceneGuide.visible_characters || []).length ? `<div class="vision-evidence-field"><span>Visible people</span><strong>${escapeHtml(sceneGuide.visible_characters.join(" · "))}</strong></div>` : ""}
            ${(sceneGuide.actions || []).length ? `<div class="vision-evidence-field"><span>Visible actions</span><strong>${escapeHtml(sceneGuide.actions.join(" · "))}</strong></div>` : ""}
            ${(sceneGuide.uncertainties || []).length ? `<div class="vision-evidence-field"><span>Still uncertain</span><strong>${escapeHtml(sceneGuide.uncertainties.join(" · "))}</strong></div>` : ""}
          </article>
        ` : details.length ? details.map(detail => `
          <article class="vision-evidence-detail ${detail.revised ? "revised" : ""}">
            <div class="vision-evidence-detail-head">
              <span class="log-badge info">${escapeHtml(detail.category || "visual")}</span>
              <span class="log-batch">Line ${escapeHtml(String(Number(detail.position || 0) + 1))}</span>
              <span class="log-time">${escapeHtml(detail.confidence || "unknown")} confidence</span>
            </div>
            <div class="vision-evidence-field">
              <span>Source subtitle</span>
              <strong>${escapeHtml(detail.source_text || "Not recorded")}</strong>
            </div>
            <div class="vision-evidence-field">
              <span>Model doubt</span>
              <strong>${escapeHtml(detail.question || "Question was not recorded for this older frame.")}</strong>
            </div>
            ${detail.alternative_translation ? `
              <div class="vision-evidence-field">
                <span>Alternative considered</span>
                <strong>${escapeHtml(detail.alternative_translation)}</strong>
              </div>
            ` : ""}
            ${detail.translation_impact ? `
              <div class="vision-evidence-field">
                <span>Why vision mattered</span>
                <strong>${escapeHtml(detail.translation_impact)}</strong>
              </div>
            ` : ""}
            <div class="vision-evidence-field">
              <span>Visual response</span>
              <strong>${escapeHtml(detail.answer || (frame.status === "pending" ? "The visual request is still running." : "No visual answer was returned."))}</strong>
            </div>
            <div class="vision-translation-compare">
              <div>
                <span>Before vision</span>
                <strong>${escapeHtml(detail.provisional_translation || "Not recorded")}</strong>
              </div>
              <div class="${detail.revised ? "changed" : ""}">
                <span>After vision</span>
                <strong>${escapeHtml(detail.final_translation || detail.provisional_translation || "Not recorded")}</strong>
              </div>
            </div>
          </article>
        `).join("") : isSceneFrame ? `
          <p class="job-meta">${
            frame.status === "pending"
              ? "This frame sequence is being analyzed for a visual scene guide."
              : "The visual scene guide was not available for this frame."
          }</p>
        ` : `
          <p class="job-meta">This frame was recorded before detailed visual evidence history was added.</p>
        `}
      </section>
    </div>
  `;
  if (!visionEvidenceDialog.open) visionEvidenceDialog.showModal();
  visionEvidenceDialogBody.scrollTop = 0;
}

function navigateVisionEvidence(offset) {
  const job = fullJobsById.get(openVisionEvidenceJobId) || jobsById.get(openVisionEvidenceJobId);
  if (!job || !openVisionEvidenceFrameId) return;
  const orderedFrames = [...(job.visual_frames || [])].sort((a, b) => {
    const timeDelta = Number(a.timestamp_ms || 0) - Number(b.timestamp_ms || 0);
    return timeDelta || Number(a.batch_index || 0) - Number(b.batch_index || 0);
  });
  const currentIndex = orderedFrames.findIndex(item => String(item.id) === String(openVisionEvidenceFrameId));
  const target = orderedFrames[currentIndex + offset];
  if (target) void openVisionEvidence(job.id, target.id);
}

function addModelCallDuration(job, seconds) {
  const duration = Number(seconds);
  if (!Number.isFinite(duration) || duration <= 0) return;
  const signature = modelCallSignature(job);
  const bucket = modelCallStats[signature] || { samples: [] };
  const samples = Array.isArray(bucket.samples) ? bucket.samples : [];
  samples.push(Math.max(1, Math.min(900, Math.round(duration))));
  bucket.samples = samples.slice(-40);
  modelCallStats[signature] = bucket;
  writeModelCallStats();
}

function learnModelCallDurations(job) {
  const logs = Array.isArray(job?.logs) ? job.logs : [];
  if (!logs.length) return;
  const state = modelCallParserState.get(job.id) || { seenKeys: [], pendingByBatch: {} };
  const pendingByBatch = state.pendingByBatch || {};
  const seenKeys = new Set(Array.isArray(state.seenKeys) ? state.seenKeys : []);
  const startPattern = /Submitting batch to model|Retrying batch with stricter translation instruction|Starting batch /;
  const endPattern = /Validation after attempt|Model request timed out after/;

  for (const entry of logs) {
    const entryKey = `${entry?.timestamp || ""}|${entry?.batch_index ?? ""}|${entry?.message || ""}`;
    if (seenKeys.has(entryKey)) continue;
    seenKeys.add(entryKey);
    const batch = Number(entry?.batch_index);
    if (!Number.isFinite(batch) || batch <= 0) continue;
    const message = String(entry?.message || "");
    const timeMs = Date.parse(String(entry?.timestamp || ""));
    if (!Number.isFinite(timeMs)) continue;

    if (startPattern.test(message)) {
      const queue = Array.isArray(pendingByBatch[batch]) ? pendingByBatch[batch] : [];
      queue.push(timeMs);
      pendingByBatch[batch] = queue;
      continue;
    }

    if (endPattern.test(message)) {
      const queue = Array.isArray(pendingByBatch[batch]) ? pendingByBatch[batch] : [];
      if (queue.length) {
        const startMs = queue.shift();
        if (Number.isFinite(startMs) && timeMs > startMs) {
          addModelCallDuration(job, (timeMs - startMs) / 1000);
        }
        pendingByBatch[batch] = queue;
      }
    }
  }

  modelCallParserState.set(job.id, { seenKeys: [...seenKeys].slice(-120), pendingByBatch });
}

const PROMPT_FIELD_IDS = [
  "prompt_translation_system",
  "prompt_translation_strict_retry",
  "prompt_initial_context_system",
  "prompt_full_context_refresh_system",
  "prompt_batch_context_refresh_system",
  "prompt_line_revision_system",
];

const RUNTIME_DEFAULT_FIELD_IDS = [
  "max_completion_tokens",
  "request_timeout_seconds",
  ...PROMPT_FIELD_IDS,
];

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function emptySessionContext() {
  return {
    movie_title: "",
    media_type: "Movie",
    source_language: "",
    target_language: "",
    premise: "",
    tone: "",
    scene_context: "",
    style_notes: [],
    characters: [],
    glossary: [],
    unresolved_ambiguities: [],
  };
}

function normalizeContextInput(context) {
  const base = { ...emptySessionContext(), ...(context || {}) };
  return {
    ...base,
    style_notes: Array.isArray(base.style_notes) ? base.style_notes.filter(Boolean) : [],
    unresolved_ambiguities: Array.isArray(base.unresolved_ambiguities) ? base.unresolved_ambiguities.filter(Boolean) : [],
    characters: Array.isArray(base.characters) ? base.characters.map(item => ({
      name: item?.name || "",
      role: item?.role || "",
      aliases: Array.isArray(item?.aliases) ? item.aliases.filter(Boolean) : [],
      gender: item?.gender || "unknown",
    })) : [],
    glossary: Array.isArray(base.glossary) ? base.glossary.map(item => ({
      term: item?.term || "",
      meaning: item?.meaning || "",
      keep: Boolean(item?.keep),
    })) : [],
  };
}

function splitListText(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map(item => item.trim())
    .filter(Boolean);
}

function extractSubtitleTextFromSrt(content) {
  return String(content || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map(line => line.trim())
    .filter(line => line && !/^\d+$/.test(line) && !/^\d{2}:\d{2}:\d{2},\d{3}\s+-->\s+\d{2}:\d{2}:\d{2},\d{3}$/.test(line))
    .join("\n")
    .trim();
}

function estimateTokensFromChars(charCount) {
  const numeric = Number(charCount) || 0;
  return Math.max(0, Math.round(numeric / 4));
}

async function refreshInitialCardEstimate() {
  if (!initialCardEstimate) return;
  const currentToken = ++initialCardEstimateToken;
  const file = fileInput.files && fileInput.files[0];
  if (!file) {
    sourceSubtitleTextStats = null;
    initialCardEstimate.textContent = "Initial card input estimate appears after you load a source subtitle.";
    initialCardEstimate.style.color = "var(--muted)";
    return;
  }

  if (!sourceSubtitleTextStats || sourceSubtitleTextStats.name !== file.name || sourceSubtitleTextStats.size !== file.size || sourceSubtitleTextStats.lastModified !== file.lastModified) {
    const content = await file.text();
    if (currentToken !== initialCardEstimateToken) return;
    const cleaned = extractSubtitleTextFromSrt(content);
    sourceSubtitleTextStats = {
      name: file.name,
      size: file.size,
      lastModified: file.lastModified,
      cleanedChars: cleaned.length,
      estimatedTokens: estimateTokensFromChars(cleaned.length),
    };
  }

  const stats = sourceSubtitleTextStats;
  const strategy = String(initialCardStrategyInput?.value || "auto");
  const maxChars = Math.max(2000, Number(initialCardMaxCharsInput?.value || 24000) || 24000);
  if (!stats) {
    initialCardEstimate.textContent = "Initial card input estimate appears after you load a source subtitle.";
    initialCardEstimate.style.color = "var(--muted)";
    return;
  }

  const fullChars = stats.cleanedChars;
  const fullTokens = stats.estimatedTokens;
  let summary = `Cleaned subtitle text: ~${fullChars.toLocaleString()} chars (~${fullTokens.toLocaleString()} tokens). `;
  if (strategy === "whole") {
    summary += "Whole subtitle mode will send all cleaned subtitle text.";
  } else if (strategy === "sample") {
    summary += `Distributed sample mode will cap input near ${maxChars.toLocaleString()} chars (~${estimateTokensFromChars(maxChars).toLocaleString()} tokens).`;
  } else if (fullChars <= maxChars) {
    summary += "Auto mode will send the whole cleaned subtitle text.";
  } else {
    summary += `Auto mode will sample the subtitle down to about ${maxChars.toLocaleString()} chars (~${estimateTokensFromChars(maxChars).toLocaleString()} tokens).`;
  }

  initialCardEstimate.textContent = summary;
  initialCardEstimate.style.color = (strategy === "whole" && fullChars > maxChars * 1.5) ? "var(--accent-2)" : "var(--muted)";
}

function scopeDraftKey(scope, jobId, batchIndex = "") {
  return `${scope}:${jobId}:${batchIndex}`;
}

function normalizeModelName(value) {
  return String(value || "").trim();
}

function normalizeLanguageTip(value) {
  return String(value || "").trim();
}

function readLanguageTipsHistory() {
  const raw = localStorage.getItem(LANGUAGE_TIPS_HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeLanguageTip).filter(Boolean) : [];
  } catch (_) {
    return [];
  }
}

function writeLanguageTipsHistory(entries) {
  const unique = [];
  const seen = new Set();
  for (const entry of entries) {
    const tip = normalizeLanguageTip(entry);
    if (!tip || seen.has(tip)) continue;
    seen.add(tip);
    unique.push(tip);
    if (unique.length >= MAX_LANGUAGE_TIPS_HISTORY) break;
  }
  localStorage.setItem(LANGUAGE_TIPS_HISTORY_KEY, JSON.stringify(unique));
  renderLanguageTipsHistoryMenu(LANGUAGE_TIPS_TARGET_SETUP, document);
  renderLanguageTipsHistoryMenu(LANGUAGE_TIPS_TARGET_MAIN, contextDialogBody || document);
  return unique;
}

function rememberLanguageTip(value) {
  const tip = normalizeLanguageTip(value);
  if (!tip) return;
  const history = [tip, ...readLanguageTipsHistory().filter(entry => entry !== tip)];
  writeLanguageTipsHistory(history);
}

function forgetLanguageTip(value) {
  const tip = normalizeLanguageTip(value);
  if (!tip) return;
  writeLanguageTipsHistory(readLanguageTipsHistory().filter(entry => entry !== tip));
}

function renderLanguageTipsHistoryMenu(target, root = document) {
  const menu = root.querySelector(`[data-tips-history-menu="${target}"]`);
  if (!menu) return;
  const history = readLanguageTipsHistory();
  if (!history.length) {
    menu.innerHTML = `<div class="tips-history-empty">No saved tips yet.</div>`;
    return;
  }
  menu.innerHTML = history.map(tip => `
    <div class="tips-history-item">
      <button
        type="button"
        class="tips-history-apply"
        data-tips-history-apply="${escapeHtml(target)}"
        data-tip-value="${escapeHtml(tip)}"
        title="${escapeHtml(tip)}"
      >${escapeHtml(tip)}</button>
      <button
        type="button"
        class="tips-history-delete"
        data-tips-history-delete="${escapeHtml(target)}"
        data-tip-value="${escapeHtml(tip)}"
        title="Delete this tip from history"
        aria-label="Delete tip"
      >×</button>
    </div>
  `).join("");
}

function closeLanguageTipsMenus() {
  for (const menu of document.querySelectorAll("[data-tips-history-menu]")) {
    menu.classList.remove("open");
  }
  for (const toggle of document.querySelectorAll("[data-tips-history-toggle]")) {
    toggle.setAttribute("aria-expanded", "false");
  }
}

function rootForTipsTarget(target) {
  return target === LANGUAGE_TIPS_TARGET_MAIN ? (contextDialogBody || document) : document;
}

function setLanguageTipsInputValue(target, value) {
  const root = rootForTipsTarget(target);
  const input = root.querySelector(`[data-tips-input="${target}"]`);
  if (!input) return;
  input.value = normalizeLanguageTip(value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
}

function toggleLanguageTipsMenu(target) {
  const root = rootForTipsTarget(target);
  const menu = root.querySelector(`[data-tips-history-menu="${target}"]`);
  const toggle = root.querySelector(`[data-tips-history-toggle="${target}"]`);
  if (!menu || !toggle) return;
  const nextOpen = !menu.classList.contains("open");
  closeLanguageTipsMenus();
  if (nextOpen) {
    renderLanguageTipsHistoryMenu(target, root);
    menu.classList.add("open");
    toggle.setAttribute("aria-expanded", "true");
  }
}

function readModelHistory() {
  const raw = localStorage.getItem(MODEL_HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeModelName).filter(Boolean) : [];
  } catch (_) {
    return [];
  }
}

function writeModelHistory(models) {
  const unique = [];
  const seen = new Set();
  for (const model of models) {
    const name = normalizeModelName(model);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    unique.push(name);
    if (unique.length >= MAX_MODEL_HISTORY) break;
  }
  localStorage.setItem(MODEL_HISTORY_KEY, JSON.stringify(unique));
  renderModelHistory(unique);
  return unique;
}

function renderModelHistory(models = readModelHistory()) {
  if (!modelHistory) return;
  const current = normalizeModelName(modelInput?.value);
  const combined = [];
  const seen = new Set();
  for (const model of [current, ...remoteModelOptions, ...models]) {
    const name = normalizeModelName(model);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    combined.push(name);
    if (combined.length >= MAX_MODEL_HISTORY) break;
  }
  modelHistory.innerHTML = combined.map(model => `<option value="${escapeHtml(model)}"></option>`).join("");
}

function renderModelSelect(models = remoteModelOptions) {
  if (!modelSelect) return;
  const current = normalizeModelName(modelInput?.value);
  if (!models.length) {
    modelSelect.innerHTML = `<option value="">Load models to choose one</option>`;
    modelSelect.value = "";
    return;
  }
  const options = [`<option value="">Choose a fetched model</option>`];
  const seen = new Set();
  for (const model of models) {
    const name = normalizeModelName(model);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    options.push(`<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`);
  }
  modelSelect.innerHTML = options.join("");
  modelSelect.value = seen.has(current) ? current : "";
}

function rememberModel(model) {
  const name = normalizeModelName(model);
  if (!name) return;
  const history = [name, ...readModelHistory().filter(entry => entry !== name)];
  writeModelHistory(history);
}

function setModelListStatus(message, ok = true) {
  if (!modelListStatus) return;
  modelListStatus.textContent = message || "";
  modelListStatus.dataset.tone = /loading/i.test(message || "") ? "pending" : ok ? "success" : "error";
  modelListStatus.style.color = ok ? "var(--ok)" : "var(--danger)";
}

function clearFormReloadStatus() {
  if (!formReloadStatus) return;
  formReloadStatus.hidden = true;
  formReloadStatus.classList.remove("warn");
  formReloadStatus.innerHTML = "";
}

function setFormReloadStatus(title, detail = "", tone = "info") {
  if (!formReloadStatus) return;
  formReloadStatus.hidden = false;
  formReloadStatus.classList.toggle("warn", tone === "warn");
  formReloadStatus.innerHTML = `
    <strong>${escapeHtml(title || "")}</strong>
    ${detail ? `<span>${escapeHtml(detail)}</span>` : ""}
  `;
}

function readStoredSettings() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

async function fetchRuntimeDefaults() {
  try {
    const response = await fetch("/api/runtime/defaults");
    if (!response.ok) return;
    runtimeDefaults = await response.json();
    delete runtimeDefaults.legacy_prompt_fingerprints;
  } catch (_) {
    runtimeDefaults = {};
  }
}

function applyRuntimeDefaults(force = false) {
  for (const fieldId of RUNTIME_DEFAULT_FIELD_IDS) {
    const field = document.getElementById(fieldId);
    if (!field || !(fieldId in runtimeDefaults)) continue;
    const nextValue = runtimeDefaults[fieldId];
    const isCheckbox = field.type === "checkbox";
    const hasValue = isCheckbox ? field.checked : String(field.value || "").trim().length > 0;
    if (!force && hasValue) continue;
    if (isCheckbox) {
      field.checked = Boolean(nextValue);
    } else {
      field.value = nextValue;
    }
  }
}

function resetPromptLabDefaults() {
  if (!Object.keys(runtimeDefaults).length) return;
  for (const fieldId of RUNTIME_DEFAULT_FIELD_IDS) {
    const field = document.getElementById(fieldId);
    if (!field || !(fieldId in runtimeDefaults)) continue;
    field.value = runtimeDefaults[fieldId];
  }
  saveSettings();
  void refreshInitialCardEstimate();
}

function setConsoleTab(tabId) {
  for (const button of consoleTabButtons) {
    const active = button.dataset.consoleTab === tabId;
    button.classList.toggle("active", active);
    button.classList.toggle("ghost", !active);
    button.setAttribute("aria-selected", active ? "true" : "false");
  }
  for (const panel of consoleTabPanels) {
    const active = panel.dataset.consolePanel === tabId;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  }
  scheduleConsoleUiSave();
}

function loadSettings() {
  const settings = readStoredSettings();
  for (const [key, value] of Object.entries(settings)) {
    const field = document.getElementById(key);
    if (!field) continue;
    if (field.type === "checkbox") {
      field.checked = Boolean(value);
    } else {
      field.value = value;
    }
  }
  if (settings.model) {
    rememberModel(settings.model);
  }
  updateVisionControls();
  scheduleConsoleUiSave();
}

function saveSettings() {
  const payload = { ...readStoredSettings() };
  for (const element of form.elements) {
    if (!element.id || element.type === "file" || element.tagName === "BUTTON" || element.dataset.transient === "true") continue;
    payload[element.id] = element.type === "checkbox" ? element.checked : element.value;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  if (payload.model) {
    rememberModel(payload.model);
  }
  scheduleConsoleUiSave();
}

async function responseErrorDetail(response, fallbackMessage) {
  try {
    const data = await response.json();
    if (data && typeof data === "object") {
      if (typeof data.detail === "string" && data.detail.trim()) return data.detail.trim();
      if (Array.isArray(data.detail) && data.detail.length) return fallbackMessage;
      if (typeof data.message === "string" && data.message.trim()) return data.message.trim();
    }
  } catch (_) {
    // Fall through to plain text
  }
  try {
    const text = await response.text();
    if (text && text.trim()) return text.trim();
  } catch (_) {
    // Ignore and return fallback
  }
  return fallbackMessage;
}

function formatFileSize(bytes) {
  const size = Number(bytes) || 0;
  if (size >= 1024 ** 3) return `${(size / (1024 ** 3)).toFixed(1)} GB`;
  if (size >= 1024 ** 2) return `${(size / (1024 ** 2)).toFixed(1)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} bytes`;
}

function postFormDataWithProgress(url, data, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(event.loaded, event.total);
      }
    });
    request.addEventListener("load", () => {
      const headers = new Headers();
      const contentType = request.getResponseHeader("Content-Type");
      if (contentType) headers.set("Content-Type", contentType);
      resolve(new Response(request.responseText, {
        status: request.status,
        statusText: request.statusText,
        headers,
      }));
    });
    request.addEventListener("error", () => reject(new Error("Could not reach the subtitle server.")));
    request.addEventListener("abort", () => reject(new Error("Job upload was cancelled.")));
    request.send(data);
  });
}

function collectSettingsPayload() {
  const payload = { ...runtimeDefaults, ...readStoredSettings() };
  for (const element of form.elements) {
    if (!element.id || element.type === "file" || element.tagName === "BUTTON" || element.dataset.transient === "true") continue;
    payload[element.id] = element.type === "checkbox" ? element.checked : element.value;
  }
  return payload;
}

function collectRuntimeOverridePayload() {
  const merged = { ...runtimeDefaults, ...readStoredSettings() };
  const payload = {};
  for (const fieldId of RUNTIME_DEFAULT_FIELD_IDS) {
    if (fieldId in merged) {
      payload[fieldId] = merged[fieldId];
    }
  }
  return payload;
}

function updateSelectedFileLabel() {
  const file = fileInput.files && fileInput.files[0];
  selectedFile.textContent = file ? file.name : "No file selected";
  if (file) delete selectedFile.dataset.tone;
  if (!file) {
    sourceSubtitleTextStats = null;
  }
  void refreshInitialCardEstimate();
}

function updateReusableVisualContextOption() {
  const count = Number(reusableVisualContextSource?.count || 0);
  if (reuseVisualContextOption) reuseVisualContextOption.hidden = count <= 0;
  if (reuseVisualContextTitle && count > 0) {
    reuseVisualContextTitle.textContent = `Reuse ${count} completed scene guide${count === 1 ? "" : "s"}`;
  }
  if (reuseVisualContextNote) {
    reuseVisualContextNote.textContent = reusableVisualContextVideoChanged && count > 0
      ? "The video selection changed. Keep this enabled only if it is the same cut and timing."
      : "Translation restarts from line 1; the existing visual analysis is not regenerated.";
  }
}

function clearReusableVisualContext() {
  reusableVisualContextSource = null;
  reusableVisualContextVideoChanged = false;
  if (reuseVisualContextInput) reuseVisualContextInput.checked = false;
  updateReusableVisualContextOption();
}

function acceptSelectedSourceFile() {
  clearReusableVisualContext();
  updateSelectedFileLabel();
}

function updateSelectedTranslatedFileLabel() {
  const file = translatedFileInput.files && translatedFileInput.files[0];
  selectedTranslatedFile.innerHTML = file ? escapeHtml(file.name) : `Optional second <code>.srt</code>`;
  form?.classList.toggle("is-review-ready", Boolean(file));
  if (reviewExistingBtn) {
    reviewExistingBtn.setAttribute("aria-describedby", "selected-translated-file");
    reviewExistingBtn.title = file
      ? `Review ${file.name} against the selected source subtitle.`
      : "Select a translated subtitle above to review an existing translation.";
  }
}

function updateSelectedVideoFileLabel() {
  const file = videoFileInput?.files && videoFileInput.files[0];
  if (selectedVideoFile) {
    selectedVideoFile.textContent = file
      ? `${file.name} (${formatFileSize(file.size)} workspace copy)`
      : "Fallback for remote setups; this duplicates the video.";
  }
  const localPath = localVideoPathInput?.value.trim() || "";
  if (selectedLocalVideo) {
    if (localPath) {
      selectedLocalVideo.textContent = `${localPath} · original file, no copy`;
      selectedLocalVideo.classList.add("ready");
    } else if (reusableVideoSource?.filename) {
      selectedLocalVideo.textContent = `${reusableVideoSource.filename} · reused from the previous job, no upload`;
      selectedLocalVideo.classList.add("ready");
    } else {
      selectedLocalVideo.textContent = "No local video selected.";
      selectedLocalVideo.classList.remove("ready");
    }
  }
  if (clearLocalVideoBtn) clearLocalVideoBtn.hidden = !localPath && !reusableVideoSource;
  updateVisionControls();
}

function acceptSelectedVideo() {
  const file = videoFileInput?.files && videoFileInput.files[0];
  if (file) {
    reusableVideoSource = null;
    reusableVisualContextVideoChanged = Boolean(reusableVisualContextSource);
    if (localVideoPathInput) localVideoPathInput.value = "";
  }
  if (file && visualSceneContextInput && adaptiveVisionInput) {
    if (!visualSceneContextInput.checked && !adaptiveVisionInput.checked) {
      visualSceneContextInput.checked = true;
    }
    saveSettings();
  }
  updateReusableVisualContextOption();
  updateSelectedVideoFileLabel();
}

function acceptLocalVideoPath() {
  const localPath = localVideoPathInput?.value.trim() || "";
  if (localPath) {
    reusableVideoSource = null;
    reusableVisualContextVideoChanged = Boolean(reusableVisualContextSource);
    if (videoFileInput) videoFileInput.value = "";
    if (visualSceneContextInput && adaptiveVisionInput) {
      if (!visualSceneContextInput.checked && !adaptiveVisionInput.checked) {
        visualSceneContextInput.checked = true;
      }
      saveSettings();
    }
  }
  updateReusableVisualContextOption();
  updateSelectedVideoFileLabel();
}

async function requestLocalVideoPath(endpoint, button, waitingLabel) {
  if (!button) return;
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = waitingLabel;
  try {
    const response = await fetch(endpoint, { method: "POST" });
    if (!response.ok) {
      alert(await responseErrorDetail(response, "Could not open local video selection."));
      return;
    }
    const payload = await response.json();
    if (payload.cancelled) return;
    if (localVideoPathInput) localVideoPathInput.value = payload.path || "";
    acceptLocalVideoPath();
  } catch (error) {
    alert(error?.message || "Could not open local video selection.");
  } finally {
    button.disabled = false;
    button.textContent = originalLabel;
  }
}

async function pickLocalVideo() {
  await requestLocalVideoPath("/api/local-video/pick", pickLocalVideoBtn, "Opening...");
}

async function dropLocalVideo() {
  await requestLocalVideoPath("/api/local-video/drop", dropLocalVideoBtn, "Waiting for Drop...");
}

function clearLocalVideo() {
  reusableVideoSource = null;
  reusableVisualContextVideoChanged = Boolean(reusableVisualContextSource);
  if (localVideoPathInput) localVideoPathInput.value = "";
  updateReusableVisualContextOption();
  updateSelectedVideoFileLabel();
}

function updateVisionControls() {
  const sceneEnabled = Boolean(visualSceneContextInput?.checked);
  const adaptiveEnabled = Boolean(adaptiveVisionInput?.checked);
  const enabled = sceneEnabled || adaptiveEnabled;
  if (visionControls) visionControls.hidden = !enabled;
  if (sceneVisionControls) sceneVisionControls.hidden = !sceneEnabled;
  if (adaptiveVisionControls) adaptiveVisionControls.hidden = !adaptiveEnabled;
  if (!visionReadiness) return;
  const video = videoFileInput?.files && videoFileInput.files[0];
  const localPath = localVideoPathInput?.value.trim() || "";
  if (!enabled) {
    visionReadiness.textContent = "";
  } else if (!video && !localPath && !reusableVideoSource) {
    visionReadiness.textContent = "Select a source video to use the visual features.";
  } else {
    const modes = [
      sceneEnabled ? "scene guides before translation" : "",
      adaptiveEnabled ? "evidence-based doubt resolution during translation" : "",
    ].filter(Boolean);
    const videoName = localPath.split(/[\\/]/).pop()
      || video?.name
      || reusableVideoSource?.filename
      || "Stored source video";
    visionReadiness.textContent = `${videoName} ready for ${modes.join(" and ")}.`;
  }
}

function renderReferenceTrackEmptyState() {
  if (!referenceTracksEl) return;
  const hasRows = referenceTracksEl.querySelector(".reference-track-row");
  const emptyState = referenceTracksEl.querySelector(".reference-track-empty");
  if (hasRows) {
    emptyState?.remove();
    return;
  }
  if (!emptyState) {
    referenceTracksEl.innerHTML = `<div class="reference-track-empty">Drop supporting .srt files here or click Add.</div>`;
  }
}

function updateReferenceTrackLabel(row) {
  if (!row) return;
  const fileInputEl = row.querySelector("[data-reference-file]");
  const valueEl = row.querySelector("[data-reference-file-name]");
  const file = fileInputEl?.files && fileInputEl.files[0];
  if (!valueEl) return;
  valueEl.textContent = file ? file.name : "Choose supporting .srt";
}

function addReferenceTrackRow(language = "") {
  if (!referenceTracksEl) return;
  referenceTracksEl.querySelector(".reference-track-empty")?.remove();
  const trackId = `reference-track-${referenceTrackCounter++}`;
  referenceTracksEl.insertAdjacentHTML("beforeend", `
    <div class="reference-track-row" data-reference-row="${escapeHtml(trackId)}">
      <label>
        <span class="label-row">Language</span>
        <input type="text" data-reference-language value="${escapeHtml(language)}" placeholder="es, fr, ja..." />
      </label>
      <label class="secondary-file reference-track-picker" data-reference-picker="true" title="Optional supporting subtitle file used only as aligned context during translation.">
        <input type="file" class="visually-hidden-file" data-reference-file accept=".srt" />
        <span class="secondary-file-label">Reference Subtitle</span>
        <span class="secondary-file-value" data-reference-file-name>Choose supporting .srt</span>
      </label>
      <div class="reference-track-actions">
        <button type="button" class="ghost small" data-reference-remove="true">Remove</button>
      </div>
    </div>
  `);
  const row = referenceTracksEl.lastElementChild;
  const input = row?.querySelector("[data-reference-file]");
  const picker = row?.querySelector("[data-reference-picker]");
  if (picker && input) {
    bindDropZone(picker, input);
  }
  renderReferenceTrackEmptyState();
  scheduleConsoleUiSave();
  return row;
}

function removeReferenceTrackRow(button) {
  const row = button?.closest(".reference-track-row");
  if (!row) return;
  row.remove();
  renderReferenceTrackEmptyState();
  scheduleConsoleUiSave();
}

function collectReferenceTracks() {
  if (!referenceTracksEl) return [];
  const rows = [...referenceTracksEl.querySelectorAll(".reference-track-row")];
  const tracks = [];
  for (const row of rows) {
    const language = row.querySelector("[data-reference-language]")?.value?.trim() || "";
    const file = row.querySelector("[data-reference-file]")?.files?.[0] || null;
    if (!language && !file) continue;
    if (!language || !file) {
      alert("Each reference track needs both a language code and a subtitle file.");
      return null;
    }
    tracks.push({ language, file });
  }
  return tracks;
}

function resetReferenceTrackRows() {
  if (!referenceTracksEl) return;
  referenceTracksEl.innerHTML = "";
  renderReferenceTrackEmptyState();
  scheduleConsoleUiSave();
}

function emptyReferenceTrackRows() {
  if (!referenceTracksEl) return [];
  return [...referenceTracksEl.querySelectorAll(".reference-track-row")]
    .filter(row => !(row.querySelector("[data-reference-file]")?.files?.[0]));
}

function attachReferenceFileToRow(row, file) {
  if (!row || !file) return;
  const input = row.querySelector("[data-reference-file]");
  if (!input) return;
  setInputFile(input, file);
  updateReferenceTrackLabel(row);
}

function addReferenceTracksFromFiles(files) {
  const droppedFiles = [...(files || [])];
  if (!droppedFiles.length) return;
  const invalid = droppedFiles.filter(file => !String(file?.name || "").toLowerCase().endsWith(".srt"));
  if (invalid.length) {
    alert("Only .srt files are supported.");
    return;
  }

  const availableRows = emptyReferenceTrackRows();
  let firstCreatedOrFilledRow = null;
  for (const file of droppedFiles) {
    const row = availableRows.shift() || addReferenceTrackRow();
    attachReferenceFileToRow(row, file);
    if (!firstCreatedOrFilledRow) {
      firstCreatedOrFilledRow = row;
    }
  }

  const languageInput = firstCreatedOrFilledRow?.querySelector("[data-reference-language]");
  if (languageInput && !String(languageInput.value || "").trim()) {
    languageInput.focus();
  }
}

function statusBadge(status) {
  return `<span class="badge ${status}">${status}</span>`;
}

function formatProgress(value) {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : 0;
  const bounded = Math.max(0, Math.min(100, numeric));
  return `${Math.round(bounded)}%`;
}

function jobProgressAttributes(job, translatedCount = jobTranslatedCount(job), sourceCount = jobSourceCount(job)) {
  const numericProgress = Math.max(0, Math.min(100, Number(job?.progress || 0)));
  const roundedProgress = Math.round(numericProgress);
  const status = String(job?.status || "saved").replaceAll("_", " ");
  const lineSummary = sourceCount > 0
    ? `${translatedCount} of ${sourceCount} lines translated`
    : "No source lines available";
  const valueText = `${lineSummary}, ${roundedProgress}% complete, ${status}`;
  return `role="progressbar" aria-label="Translation progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${roundedProgress}" aria-valuetext="${escapeHtml(valueText)}"`;
}

function formatDuration(seconds) {
  const numeric = Math.max(0, Math.round(Number(seconds) || 0));
  if (!numeric) return "";
  const hours = Math.floor(numeric / 3600);
  const minutes = Math.floor((numeric % 3600) / 60);
  const secs = numeric % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  if (minutes > 0) return `${minutes}m ${String(secs).padStart(2, "0")}s`;
  return `${secs}s`;
}

function jobEtaSeconds(job) {
  if (!job || job.status !== "processing") return null;
  const completionAtMs = job.estimated_completion_at ? Date.parse(String(job.estimated_completion_at)) : NaN;
  if (Number.isFinite(completionAtMs)) {
    return Math.max(0, Math.round((completionAtMs - Date.now()) / 1000));
  }
  const eta = Number(job.eta_seconds);
  return Number.isFinite(eta) && eta > 0 ? eta : null;
}

function formatJobEta(job) {
  const eta = jobEtaSeconds(job);
  if (eta === null) return "Calculating after first batch";
  if (eta <= 0) return "Finishing";
  return formatDuration(eta);
}

function currentRequestTimeoutInfo(job) {
  const configuredTimeout = Math.max(15, Number(job?.settings?.request_timeout_seconds || 120));
  const callProgress = currentModelCallProgress(job);
  if (!callProgress || job?.status !== "processing") {
    return {
      configuredTimeout,
      label: `${configuredTimeout}s`,
      detail: "Configured per-request timeout for this job.",
    };
  }
  const startedAtMs = Number(callProgress.startedAtMs || Date.now());
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
  const remainingSeconds = Math.max(0, configuredTimeout - elapsedSeconds);
  return {
    configuredTimeout,
    startedAtMs,
    elapsedSeconds,
    remainingSeconds,
    label: `${formatDuration(elapsedSeconds) || "0s"} / ${configuredTimeout}s`,
    detail: `${formatDuration(remainingSeconds) || "0s"} until this active request reaches the configured timeout.`,
  };
}

function timeoutInfoAttrs(timeoutInfo) {
  if (!timeoutInfo?.startedAtMs) return "";
  return ` data-live-timeout="true" data-timeout-started-ms="${escapeHtml(String(timeoutInfo.startedAtMs))}" data-timeout-seconds="${escapeHtml(String(timeoutInfo.configuredTimeout))}"`;
}

function updateLiveTimeoutDisplays() {
  const nodes = document.querySelectorAll("[data-live-timeout='true']");
  for (const node of nodes) {
    const startedAtMs = Number(node.dataset.timeoutStartedMs || 0);
    const configuredTimeout = Math.max(15, Number(node.dataset.timeoutSeconds || 120));
    if (!Number.isFinite(startedAtMs) || startedAtMs <= 0) continue;
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
    const remainingSeconds = Math.max(0, configuredTimeout - elapsedSeconds);
    node.textContent = `${formatDuration(elapsedSeconds) || "0s"} / ${configuredTimeout}s`;
    node.title = `${formatDuration(remainingSeconds) || "0s"} until this active request reaches the configured timeout.`;
  }
}

function renderEtaPill(job) {
  if (!job || job.status !== "processing") return "";
  return `
    <div class="eta-pill" title="Adaptive ETA based on completed batch timing. It recalibrates after each finished batch.">
      <span>ETA</span>
      <strong>${escapeHtml(formatJobEta(job))}</strong>
    </div>
  `;
}

function latestTimeoutWarning(job) {
  if (!job || job.status === "completed" || job.status === "cancelled") return "";
  const logs = Array.isArray(job?.logs) ? job.logs : [];
  const timeoutLog = [...logs].reverse().find(entry => String(entry?.message || "").includes("Model request timed out after"));
  if (!timeoutLog) return "";
  const timeoutBatch = hasBatchIndex(timeoutLog.batch_index) ? Number(timeoutLog.batch_index) : null;
  const completedBatch = Number(job.current_batch || 0);
  if (timeoutBatch !== null && Number.isFinite(timeoutBatch) && completedBatch >= timeoutBatch) {
    return "";
  }
  const batch = hasBatchIndex(timeoutLog.batch_index) ? `Batch ${Number(timeoutLog.batch_index)}` : "A model request";
  const configuredTimeout = Math.max(15, Number(job?.settings?.request_timeout_seconds || 120));
  return `${batch} hit the ${configuredTimeout}s request timeout. The model server may still be generating that abandoned request; if retries stall, cancel it in the model server. You can raise Request Timeout in Prompt Lab > Safety Controls.`;
}

function runtimeActivity(job) {
  if (!job || job.status !== "processing") return null;
  const logs = Array.isArray(job.logs) ? job.logs : [];
  const latest = logs[logs.length - 1] || null;
  const message = String(latest?.message || job.message || "Processing");
  const lowered = message.toLowerCase();
  let label = "Working";
  let tone = "active";

  if (lowered.includes("retry") || lowered.includes("splitting batch")) {
    label = "Retrying";
    tone = "retry";
  } else if (lowered.includes("visual clarification") || lowered.includes("frame")) {
    label = "Vision";
    tone = "vision";
  } else if (lowered.includes("validation")) {
    label = "Validating";
    tone = "validating";
  } else if (lowered.includes("submitting") || lowered.includes("prompt size")) {
    label = "Model generating";
    tone = "generating";
  } else if (lowered.includes("starting batch")) {
    label = "Preparing batch";
  } else if (lowered.includes("finished batch")) {
    label = "Advancing";
  }

  return {
    label,
    tone,
    message,
    batch: hasBatchIndex(latest?.batch_index) ? Number(latest.batch_index) : null,
  };
}

function renderRuntimeActivity(job, compact = false) {
  const activity = runtimeActivity(job);
  if (!activity) return "";
  return `
    <div class="runtime-activity ${escapeHtml(activity.tone)} ${compact ? "compact" : ""}" title="${escapeHtml(activity.message)}">
      <span class="runtime-activity-dot" aria-hidden="true"></span>
      <strong>${escapeHtml(activity.label)}</strong>
      ${activity.batch ? `<span>Batch ${escapeHtml(String(activity.batch))}</span>` : ""}
      <span class="runtime-activity-message">${escapeHtml(activity.message)}</span>
    </div>
  `;
}

function currentModelCallProgress(job) {
  if (!job || job.status !== "processing") return null;
  const totalBatches = Math.max(0, Number(job.total_batches || 0));
  const currentBatch = Math.max(0, Number(job.current_batch || 0));
  const activeBatch = totalBatches ? Math.min(totalBatches, currentBatch + 1) : currentBatch + 1;
  const logs = Array.isArray(job.logs) ? job.logs : [];
  const batchLogs = logs.filter(item => Number(item?.batch_index) === activeBatch);
  const latestStart = [...batchLogs].reverse().find(item => {
    const text = String(item?.message || "");
    return text.includes("Submitting batch to model")
      || text.includes("Retrying batch with stricter translation instruction")
      || text.includes("Starting batch ");
  });
  const timeoutSeconds = Math.max(15, Number(job?.settings?.request_timeout_seconds || 120));
  const startedAtMs = latestStart?.timestamp ? Date.parse(String(latestStart.timestamp)) : NaN;
  const elapsedSeconds = Number.isFinite(startedAtMs)
    ? Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000))
    : 0;
  const signature = modelCallSignature(job);
  const samples = Array.isArray(modelCallStats?.[signature]?.samples) ? modelCallStats[signature].samples : [];
  const learnedExpectedSeconds = samples.length ? Math.max(4, median(samples)) : null;
  const defaultExpectedSeconds = Math.max(8, Math.min(45, timeoutSeconds * 0.35));
  const expectedSeconds = learnedExpectedSeconds || defaultExpectedSeconds;
  const ratio = expectedSeconds > 0 ? (elapsedSeconds / expectedSeconds) : 0;
  let estimatedPercent = modelCallPercentFromRatio(ratio);
  if (!Number.isFinite(startedAtMs)) {
    estimatedPercent = 8;
  }
  estimatedPercent = Math.max(8, Math.min(94, estimatedPercent));
  const callKey = `${activeBatch}:${Number.isFinite(startedAtMs) ? Math.floor(startedAtMs) : 0}`;
  return {
    percent: estimatedPercent,
    startedAtMs: Number.isFinite(startedAtMs) ? startedAtMs : Date.now(),
    expectedSeconds,
    callKey,
  };
}

function modelCallPercentFromRatio(ratio) {
  let estimatedPercent = 8;
  if (ratio <= 1) {
    estimatedPercent = 8 + ratio * 77;
  } else {
    estimatedPercent = 85 + Math.min(9, (ratio - 1) * 18);
  }
  return estimatedPercent;
}

function stopModelCallAnimation() {
  if (modelCallAnimation.rafId !== null) {
    cancelAnimationFrame(modelCallAnimation.rafId);
    modelCallAnimation.rafId = null;
  }
  modelCallAnimation.jobId = null;
}

function animateCurrentModelCallBar(job) {
  if (!job || !activeJobCard) return;
  const bar = activeJobCard.querySelector(".js-model-call-progress-bar");
  if (!bar) {
    stopModelCallAnimation();
    modelCallRenderedState.delete(job.id);
    return;
  }
  const target = Math.max(0, Math.min(100, Number(bar.dataset.targetPercent || 0) || 0));
  const startedAtMs = Math.max(0, Number(bar.dataset.startedAtMs || Date.now()) || Date.now());
  const expectedSeconds = Math.max(1, Number(bar.dataset.expectedSeconds || 15) || 15);
  const callKey = String(bar.dataset.callKey || "");
  const previous = modelCallRenderedState.get(job.id);
  const isNewCall = !previous || previous.callKey !== callKey;
  const start = isNewCall
    ? Math.max(4, Math.min(18, target * 0.35))
    : Math.max(0, Math.min(100, Number(previous.percent) || 0));

  bar.style.width = `${start}%`;
  const progressTrack = bar.parentElement;
  const updateAccessibleProgress = percent => {
    if (!progressTrack) return;
    const rounded = Math.max(0, Math.min(100, Math.round(percent)));
    if (progressTrack.dataset.accessiblePercent === String(rounded)) return;
    progressTrack.dataset.accessiblePercent = String(rounded);
    progressTrack.setAttribute("aria-valuenow", String(rounded));
    progressTrack.setAttribute("aria-valuetext", `Model call in progress, approximately ${rounded}% complete`);
  };
  updateAccessibleProgress(start);
  modelCallRenderedState.set(job.id, { percent: start, callKey });

  stopModelCallAnimation();
  modelCallAnimation.jobId = job.id;

  const tick = () => {
    if (modelCallAnimation.jobId !== job.id) return;
    if (!bar.isConnected) {
      stopModelCallAnimation();
      return;
    }
    const elapsedSeconds = Math.max(0, (Date.now() - startedAtMs) / 1000);
    const ratio = expectedSeconds > 0 ? (elapsedSeconds / expectedSeconds) : 0;
    const computedTarget = Math.max(8, Math.min(94, modelCallPercentFromRatio(ratio)));
    const state = modelCallRenderedState.get(job.id) || { percent: start, callKey };
    const current = Number(state.percent ?? start);
    const next = current + (computedTarget - current) * 0.08;
    const clamped = Math.max(0, Math.min(94, next));
    bar.style.width = `${clamped}%`;
    updateAccessibleProgress(clamped);
    modelCallRenderedState.set(job.id, { percent: clamped, callKey });
    modelCallAnimation.rafId = requestAnimationFrame(tick);
  };
  modelCallAnimation.rafId = requestAnimationFrame(tick);
}

function formatTimestamp(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function formatConfidence(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "0%";
  return `${Math.round(Math.max(0, Math.min(1, numeric)) * 100)}%`;
}

function referenceTrackQuality(track, primaryTotal = 0) {
  const matched = Math.max(0, Number(track?.matched_lines || 0));
  const average = Math.max(0, Math.min(1, Number(track?.average_confidence || 0)));
  const coverage = primaryTotal > 0 ? matched / primaryTotal : 0;
  if (primaryTotal > 0 && (coverage < 0.55 || average < 0.5)) return "weak";
  if (primaryTotal > 0 && (coverage < 0.8 || average < 0.68)) return "mixed";
  return "strong";
}

function renderReferenceTrackSummary(track, compact = false, primaryTotal = 0) {
  if (!track) return "";
  const language = String(track.language || "").trim() || "ref";
  const filename = String(track.filename || "reference.srt").trim() || "reference.srt";
  const matched = Number(track.matched_lines || 0);
  const total = Number(track.total_lines || 0);
  const average = formatConfidence(track.average_confidence);
  const mode = String(track.alignment_mode || "timestamp");
  const primaryCount = Math.max(0, Number(primaryTotal || 0));
  const unmatchedPrimary = primaryCount > 0 ? Math.max(0, primaryCount - matched) : 0;
  const coverage = primaryCount > 0 ? `${Math.round((matched / primaryCount) * 100)}%` : "n/a";
  const lineDelta = primaryCount > 0 ? total - primaryCount : 0;
  const quality = referenceTrackQuality(track, primaryCount);
  const qualityLabel = quality === "strong" ? "Strong" : (quality === "mixed" ? "Check" : "Weak");
  const summaryTitle = [
    `${matched}/${primaryCount || "?"} primary source lines received aligned reference text.`,
    `${total} reference subtitle lines loaded.`,
    lineDelta ? `Reference has ${Math.abs(lineDelta)} ${lineDelta > 0 ? "more" : "fewer"} line(s) than the primary source.` : "Reference line count is close to the primary source.",
    `Alignment mode: ${mode}. Average confidence: ${average}.`,
  ].join(" ");
  return `
    <div class="reference-track-summary ${compact ? "compact" : ""} ${quality}" title="${escapeHtml(summaryTitle)}">
      <div class="reference-track-summary-head">
        <span class="job-fact">${escapeHtml(language)}</span>
        <span class="job-meta">${escapeHtml(filename)}</span>
      </div>
      <div class="reference-track-summary-meta">
        <span class="job-fact">Primary ${escapeHtml(String(matched))}/${escapeHtml(String(primaryCount || "?"))}</span>
        <span class="job-fact">Coverage ${escapeHtml(coverage)}</span>
        <span class="job-fact">Ref lines ${escapeHtml(String(total))}${lineDelta ? escapeHtml(` (${lineDelta > 0 ? "+" : ""}${lineDelta})`) : ""}</span>
        <span class="job-fact">Avg ${escapeHtml(average)}</span>
        <span class="job-fact">${escapeHtml(mode)}</span>
        <span class="job-fact">Quality ${escapeHtml(qualityLabel)}</span>
      </div>
      ${!compact && primaryCount > 0 && unmatchedPrimary ? `
        <div class="reference-track-note">
          ${escapeHtml(String(unmatchedPrimary))} primary line(s) have no confident reference match. Extra reference lines are skipped or grouped by timestamp.
        </div>
      ` : ""}
    </div>
  `;
}

function hasBatchIndex(value) {
  return value !== null && value !== undefined && value !== "";
}

function tooltipTag(label, tooltip, className = "inline-badge") {
  return `<span class="${className} tooltip-tag" title="${escapeHtml(tooltip)}">${escapeHtml(label)}</span>`;
}

function validationStat(jobId, label, value, className, tooltip, filter) {
  const numeric = Number(value || 0);
  return `
    <button
      type="button"
      class="validation-stat ${className}"
      title="${escapeHtml(tooltip)}"
      data-action="review-lines"
      data-id="${escapeHtml(jobId)}"
      data-filter="${escapeHtml(filter)}"
      ${numeric <= 0 ? "disabled" : ""}
    >
      <span class="validation-stat-label">${escapeHtml(label)}</span>
      <strong>${escapeHtml(String(numeric))}</strong>
    </button>
  `;
}

function metricStat(label, value, className, tooltip) {
  return `
    <div class="validation-stat ${className}" title="${escapeHtml(tooltip)}">
      <span class="validation-stat-label">${escapeHtml(label)}</span>
      <strong>${escapeHtml(String(value))}</strong>
    </div>
  `;
}

function detailButton(title, body) {
  return `
    <button
      type="button"
      class="tile-link"
      data-detail-trigger="true"
      data-detail-title="${escapeHtml(title)}"
      data-detail-body="${escapeHtml(body)}"
    >
      View details
    </button>
  `;
}

function shouldShowCharacterDetail(role, aliases) {
  const aliasText = aliases.join(", ");
  return role.length > 240 || aliases.length > 6 || aliasText.length > 120;
}

function shouldShowGlossaryDetail(meaning, keep) {
  return meaning.length > 240 || (keep && meaning.length > 210);
}

function cloneSnapshot(snapshot) {
  return snapshot ? JSON.parse(JSON.stringify(snapshot)) : null;
}

function snapshotValueSignature(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return JSON.stringify(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function buildNamedEntryMap(items, keyName) {
  const map = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const key = String(item?.[keyName] || "").trim().toLowerCase();
    if (!key) continue;
    map.set(key, snapshotValueSignature(item));
  }
  return map;
}

function diffSessionSnapshot(previousSnapshot, currentSnapshot) {
  const changedFields = new Set();
  const changedCharacters = new Set();
  const changedGlossary = new Set();
  if (!previousSnapshot || !currentSnapshot) {
    return { changedFields, changedCharacters, changedGlossary, hasChanges: false };
  }

  for (const field of ["premise", "tone", "scene_context", "style_notes", "unresolved_ambiguities"]) {
    if (snapshotValueSignature(previousSnapshot[field]) !== snapshotValueSignature(currentSnapshot[field])) {
      changedFields.add(field);
    }
  }

  const previousCharacters = buildNamedEntryMap(previousSnapshot.characters, "name");
  const currentCharacters = buildNamedEntryMap(currentSnapshot.characters, "name");
  for (const [key, value] of currentCharacters.entries()) {
    if (previousCharacters.get(key) !== value) {
      changedCharacters.add(key);
    }
  }
  if (changedCharacters.size) {
    changedFields.add("characters");
  }

  const previousGlossary = buildNamedEntryMap(previousSnapshot.glossary, "term");
  const currentGlossary = buildNamedEntryMap(currentSnapshot.glossary, "term");
  for (const [key, value] of currentGlossary.entries()) {
    if (previousGlossary.get(key) !== value) {
      changedGlossary.add(key);
    }
  }
  if (changedGlossary.size) {
    changedFields.add("glossary");
  }

  return {
    changedFields,
    changedCharacters,
    changedGlossary,
    hasChanges: changedFields.size > 0,
  };
}

function updateClassName(baseClass, active) {
  return active ? `${baseClass} is-updated` : baseClass;
}

function renderSessionSnapshot(snapshot, compact = false, delta = null) {
  if (!snapshot) return "";

  const characters = (snapshot.characters || []).slice(0, compact ? 6 : 12);
  const glossary = (snapshot.glossary || []).slice(0, compact ? 4 : 8);
  const styleNotes = (snapshot.style_notes || []).slice(0, compact ? 4 : 8);
  const ambiguities = snapshot.unresolved_ambiguities || [];
  const changedFields = delta?.changedFields || new Set();
  const changedCharacters = delta?.changedCharacters || new Set();
  const changedGlossary = delta?.changedGlossary || new Set();

  return `
    <div class="${updateClassName("context-card", Boolean(delta?.hasChanges))}">
      ${snapshot.premise ? `
        <div class="${updateClassName("tile", changedFields.has("premise"))}">
          <div class="mini-eyebrow">Whole Movie Premise</div>
          <p>${escapeHtml(snapshot.premise)}</p>
        </div>
      ` : ""}

      ${snapshot.tone ? `
        <div class="${updateClassName("tile", changedFields.has("tone"))}">
          <div class="mini-eyebrow">Tone</div>
          <p>${escapeHtml(snapshot.tone)}</p>
        </div>
      ` : ""}

      ${snapshot.scene_context ? `
        <div class="${updateClassName("scene", changedFields.has("scene_context"))}">
          <div class="mini-eyebrow">Scene</div>
          <div>${escapeHtml(snapshot.scene_context)}</div>
        </div>
      ` : ""}

      ${styleNotes.length ? `
        <div class="${updateClassName("tile", changedFields.has("style_notes"))}">
          <div class="mini-eyebrow">Style Notes</div>
          <ul>${styleNotes.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
        </div>
      ` : ""}

      ${characters.length ? `
        <div class="${changedFields.has("characters") ? "context-section is-updated" : "context-section"}">
          <div class="mini-eyebrow">Characters</div>
          <div class="grid grid-characters">
            ${characters.map(character => {
              const name = character.name || "Unnamed";
              const role = character.role || "No role summary yet.";
              const aliases = Array.isArray(character.aliases) ? character.aliases.filter(Boolean) : [];
              const characterKey = String(name).trim().toLowerCase();
              const showDetail = shouldShowCharacterDetail(role, aliases);
              const detailBody = [
                role,
                aliases.length ? `Aliases: ${aliases.join(", ")}` : "Aliases: none",
              ].join("\n\n");
              return `
              <div class="${updateClassName("tile tile-fixed", changedCharacters.has(characterKey))}">
                <h4>
                  <span class="tile-title-text">${escapeHtml(name)}</span>
                  ${character.gender && character.gender !== "unknown" ? tooltipTag(character.gender.toUpperCase(), "Character metadata inferred from the active scene context.") : ""}
                </h4>
                <p class="tile-copy">${escapeHtml(role)}</p>
                ${aliases.length ? `<div class="chip-row">${aliases.map(alias => tooltipTag(alias, "Known alias for this character.", "chip")).join("")}</div>` : ""}
                ${showDetail ? `<div class="tile-actions">${detailButton(`${name} Details`, detailBody)}</div>` : ""}
              </div>
            `;
            }).join("")}
          </div>
        </div>
      ` : ""}

      ${glossary.length ? `
        <div class="${changedFields.has("glossary") ? "context-section is-updated" : "context-section"}">
          <div class="mini-eyebrow">Glossary</div>
          <div class="grid grid-glossary">
            ${glossary.map(entry => {
              const term = entry.term || "Untitled term";
              const meaning = entry.meaning || "No glossary note yet.";
              const glossaryKey = String(term).trim().toLowerCase();
              const showDetail = shouldShowGlossaryDetail(meaning, Boolean(entry.keep));
              const detailBody = meaning;
              return `
              <div class="${updateClassName("tile tile-fixed", changedGlossary.has(glossaryKey))}">
                <h4>
                  <span class="tile-title-text">${escapeHtml(term)}</span>
                  ${entry.keep ? tooltipTag("Keep", "Preserve this term as written during translation.") : ""}
                </h4>
                <p class="tile-copy">${escapeHtml(meaning)}</p>
                ${showDetail ? `<div class="tile-actions">${detailButton(`${term} Glossary Note`, detailBody)}</div>` : ""}
              </div>
            `;
            }).join("")}
          </div>
        </div>
      ` : ""}

      ${ambiguities.length ? `
        <div class="${updateClassName("tile", changedFields.has("unresolved_ambiguities"))}">
          <div class="mini-eyebrow">Ambiguities</div>
          <ul>${ambiguities.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
        </div>
      ` : ""}
    </div>
  `;
}

function renderCharacterEditorRow(scope, character, index) {
  return `
    <article class="editor-item" data-editor-row="character">
      <div class="editor-item-head">
        <span class="job-fact">Character ${escapeHtml(String(index + 1))}</span>
        <button type="button" class="ghost small" data-context-remove="character" data-context-scope="${escapeHtml(scope)}">Remove</button>
      </div>
      <div class="field-grid field-grid-primary context-mini-grid">
        <label>
          <span class="label-row">Name</span>
          <input type="text" data-context-character="name" value="${escapeHtml(character.name || "")}" />
        </label>
        <label>
          <span class="label-row">Gender</span>
          <select data-context-character="gender">
            ${["unknown", "f", "m", "neutral"].map(value => `<option value="${escapeHtml(value)}" ${character.gender === value ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}
          </select>
        </label>
        <label class="field-span-full">
          <span class="label-row">Role</span>
          <textarea data-context-character="role">${escapeHtml(character.role || "")}</textarea>
        </label>
        <label class="field-span-full">
          <span class="label-row">Aliases</span>
          <input type="text" data-context-character="aliases" value="${escapeHtml((character.aliases || []).join(", "))}" placeholder="comma separated aliases" />
        </label>
      </div>
    </article>
  `;
}

function renderGlossaryEditorRow(scope, entry, index) {
  return `
    <article class="editor-item" data-editor-row="glossary">
      <div class="editor-item-head">
        <span class="job-fact">Glossary ${escapeHtml(String(index + 1))}</span>
        <button type="button" class="ghost small" data-context-remove="glossary" data-context-scope="${escapeHtml(scope)}">Remove</button>
      </div>
      <div class="field-grid field-grid-primary context-mini-grid">
        <label>
          <span class="label-row">Term</span>
          <input type="text" data-context-glossary="term" value="${escapeHtml(entry.term || "")}" />
        </label>
        <label class="checkbox editor-inline-check">
          <input type="checkbox" data-context-glossary="keep" ${entry.keep ? "checked" : ""} />
          <span>Keep as written</span>
        </label>
        <label class="field-span-full">
          <span class="label-row">Meaning</span>
          <textarea data-context-glossary="meaning">${escapeHtml(entry.meaning || "")}</textarea>
        </label>
      </div>
    </article>
  `;
}

function renderContextEditor(scope, context, options = {}) {
  const normalized = normalizeContextInput(context);
  const languageTips = String(options.targetLanguageTips || "");
  const previewId = `context-preview-${scope}`;
  return `
    ${options.meta || ""}
    <div class="context-editor-grid">
      <section class="context-editor-form">
        <div class="field-grid field-grid-primary">
          <input type="hidden" data-context-field="movie_title" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.movie_title || "")}" />
          <input type="hidden" data-context-field="media_type" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.media_type || "Movie")}" />
          <input type="hidden" data-context-field="source_language" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.source_language || "")}" />
          <input type="hidden" data-context-field="target_language" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.target_language || "")}" />
          ${scope === "main" ? `
            <label class="field-span-full">
              <span class="label-row">Target Language Tips</span>
              <div class="tips-history" data-tips-history-root="${escapeHtml(LANGUAGE_TIPS_TARGET_MAIN)}">
                <div class="tips-history-input-row">
                  <input
                    type="text"
                    data-context-language-tips
                    data-context-scope="${escapeHtml(scope)}"
                    data-tips-input="${escapeHtml(LANGUAGE_TIPS_TARGET_MAIN)}"
                    value="${escapeHtml(languageTips)}"
                    placeholder="Optional language-specific tips"
                    title="Optional guidance about local target-language usage and register. Example: pt-BR only, avoid 'tu', avoid Portugal Portuguese forms."
                  />
                  <button
                    type="button"
                    class="ghost small tips-history-toggle"
                    data-tips-history-toggle="${escapeHtml(LANGUAGE_TIPS_TARGET_MAIN)}"
                    aria-expanded="false"
                    title="Open saved language tips"
                  >History</button>
                </div>
                <div class="tips-history-menu" data-tips-history-menu="${escapeHtml(LANGUAGE_TIPS_TARGET_MAIN)}"></div>
              </div>
            </label>
          ` : ""}
          <label class="field-span-full">
            <span class="label-row">Whole Movie Premise</span>
            <textarea data-context-field="premise" data-context-scope="${escapeHtml(scope)}">${escapeHtml(normalized.premise)}</textarea>
          </label>
          <label>
            <span class="label-row">Tone</span>
            <input type="text" data-context-field="tone" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.tone)}" />
          </label>
          <label class="field-span-full">
            <span class="label-row">Scene Context</span>
            <textarea data-context-field="scene_context" data-context-scope="${escapeHtml(scope)}">${escapeHtml(normalized.scene_context)}</textarea>
          </label>
          <label class="field-span-full">
            <span class="label-row">Style Notes</span>
            <textarea data-context-field="style_notes" data-context-scope="${escapeHtml(scope)}" placeholder="One note per line">${escapeHtml(normalized.style_notes.join("\n"))}</textarea>
          </label>
          <label class="field-span-full">
            <span class="label-row">Ambiguities</span>
            <textarea data-context-field="unresolved_ambiguities" data-context-scope="${escapeHtml(scope)}" placeholder="One ambiguity per line">${escapeHtml(normalized.unresolved_ambiguities.join("\n"))}</textarea>
          </label>
        </div>
        <section class="editor-section">
          <div class="editor-section-head">
            <div class="mini-eyebrow">Characters</div>
            <button type="button" class="ghost small" data-context-add="character" data-context-scope="${escapeHtml(scope)}">Add Character</button>
          </div>
          <div class="editor-list" data-context-list="character" data-context-scope="${escapeHtml(scope)}">
            ${normalized.characters.length ? normalized.characters.map((character, index) => renderCharacterEditorRow(scope, character, index)).join("") : `<p class="job-meta">No characters yet.</p>`}
          </div>
        </section>
        <section class="editor-section">
          <div class="editor-section-head">
            <div class="mini-eyebrow">Glossary</div>
            <button type="button" class="ghost small" data-context-add="glossary" data-context-scope="${escapeHtml(scope)}">Add Term</button>
          </div>
          <div class="editor-list" data-context-list="glossary" data-context-scope="${escapeHtml(scope)}">
            ${normalized.glossary.length ? normalized.glossary.map((entry, index) => renderGlossaryEditorRow(scope, entry, index)).join("") : `<p class="job-meta">No glossary terms yet.</p>`}
          </div>
        </section>
      </section>
      <section class="context-editor-preview">
        <div class="mini-eyebrow">Live Preview</div>
        <div id="${escapeHtml(previewId)}" class="snapshot-preview">
          ${renderSessionSnapshot(normalized)}
        </div>
      </section>
    </div>
  `;
}

function updateContextEditorCounts(scope, root) {
  for (const [kind, section, label] of [["character", "characters", "Characters"], ["glossary", "terminology", "Terminology"]]) {
    const rows = root.querySelectorAll(`[data-context-list="${kind}"][data-context-scope="${scope}"] [data-editor-row]`);
    const tab = root.querySelector(`[data-context-editor-tab="${section}"]`);
    if (tab) tab.textContent = `${label} · ${rows.length}`;
    rows.forEach((row, index) => {
      const ordinal = row.querySelector(".editor-item-head .job-fact");
      if (ordinal) ordinal.textContent = `${kind === "character" ? "Character" : "Glossary"} ${index + 1}`;
    });
  }
}

function contextDraftFingerprint(context) {
  const canonicalize = value => typeof value === "string" ? value.trim()
    : Array.isArray(value) ? value.map(canonicalize)
      : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalize(value[key])])) : value;
  return JSON.stringify(canonicalize(normalizeContextInput(context)));
}

function rememberContextDraft(scope, root) {
  const key = scope === "snapshot" ? snapshotDraftKey(openSnapshotJobId, openSnapshotBatchIndex) : scopeDraftKey("main", editingJobId);
  const baseline = contextEditorBaselines.get(key);
  const draft = normalizeContextInput(readContextEditor(scope, root));
  if (baseline && contextDraftFingerprint(draft) === contextDraftFingerprint(baseline.context)) contextEditorDrafts.delete(key);
  else contextEditorDrafts.set(key, draft);
  if (scope === "main" && editingJobId) {
    const tips = readContextLanguageTips(scope, root);
    if (baseline && tips === String(baseline.tips || "").trim()) contextLanguageTipsDrafts.delete(editingJobId);
    else contextLanguageTipsDrafts.set(editingJobId, tips);
  }
  updateContextDraftState(scope, root);
}

function updateContextDraftState(scope, root) {
  if (!document.body.classList.contains("modern-ui")) return;
  const key = scope === "snapshot" ? snapshotDraftKey(openSnapshotJobId, openSnapshotBatchIndex) : scopeDraftKey("main", editingJobId);
  const dirty = contextEditorDrafts.has(key) || (scope === "main" && contextLanguageTipsDrafts.has(editingJobId));
  const actions = root.closest?.("dialog")?.querySelector(".dialog-form > .actions");
  if (!actions) return;
  let status = actions.querySelector(".modern-context-draft");
  if (!status) {
    status = document.createElement("span");
    status.className = "modern-context-draft";
    status.setAttribute("role", "status");
    actions.prepend(status);
  }
  status.textContent = dirty ? "Unsaved draft" : "No unsaved changes";
  status.dataset.dirty = String(dirty);
}

function readContextEditor(scope, root = document) {
  const getField = (name) => root.querySelector(`[data-context-field="${name}"][data-context-scope="${scope}"]`);
  return {
    movie_title: getField("movie_title")?.value || "",
    media_type: getField("media_type")?.value || "Movie",
    source_language: getField("source_language")?.value || "",
    target_language: getField("target_language")?.value || "",
    premise: getField("premise")?.value.trim() || "",
    tone: getField("tone")?.value.trim() || "",
    scene_context: getField("scene_context")?.value.trim() || "",
    style_notes: splitListText(getField("style_notes")?.value || ""),
    unresolved_ambiguities: splitListText(getField("unresolved_ambiguities")?.value || ""),
    characters: Array.from(root.querySelectorAll(`[data-context-list="character"][data-context-scope="${scope}"] [data-editor-row="character"]`)).map(item => ({
      name: item.querySelector('[data-context-character="name"]')?.value.trim() || "",
      role: item.querySelector('[data-context-character="role"]')?.value.trim() || "",
      aliases: String(item.querySelector('[data-context-character="aliases"]')?.value || "")
        .split(",")
        .map(value => value.trim())
        .filter(Boolean),
      gender: item.querySelector('[data-context-character="gender"]')?.value || "unknown",
    })).filter(item => item.name || item.role || item.aliases.length),
    glossary: Array.from(root.querySelectorAll(`[data-context-list="glossary"][data-context-scope="${scope}"] [data-editor-row="glossary"]`)).map(item => ({
      term: item.querySelector('[data-context-glossary="term"]')?.value.trim() || "",
      meaning: item.querySelector('[data-context-glossary="meaning"]')?.value.trim() || "",
      keep: Boolean(item.querySelector('[data-context-glossary="keep"]')?.checked),
    })).filter(item => item.term || item.meaning),
  };
}

function readContextLanguageTips(scope, root = document) {
  return String(root.querySelector(`[data-context-language-tips][data-context-scope="${scope}"]`)?.value || "").trim();
}

function syncContextPreview(scope, root = document) {
  const preview = root.querySelector(`#context-preview-${scope}`);
  if (!preview) return;
  preview.innerHTML = renderSessionSnapshot(normalizeContextInput(readContextEditor(scope, root)));
}

function addContextRow(scope, kind, root = document) {
  const draft = normalizeContextInput(readContextEditor(scope, root));
  if (kind === "character") {
    draft.characters.push({ name: "", role: "", aliases: [], gender: "unknown" });
  } else if (kind === "glossary") {
    draft.glossary.push({ term: "", meaning: "", keep: true });
  }
  if (scope === "snapshot" && openSnapshotJobId && openSnapshotBatchIndex !== null) {
    contextEditorDrafts.set(snapshotDraftKey(openSnapshotJobId, openSnapshotBatchIndex), draft);
  }
  if (scope === "main" && editingJobId) {
    contextEditorDrafts.set(scopeDraftKey("main", editingJobId), draft);
    contextLanguageTipsDrafts.set(editingJobId, readContextLanguageTips("main", root));
  }
  const list = root.querySelector(`[data-context-list="${kind}"][data-context-scope="${scope}"]`);
  if (!list) return;
  list.querySelector(":scope > .job-meta")?.remove();
  list.insertAdjacentHTML("beforeend", kind === "character"
    ? renderCharacterEditorRow(scope, draft.characters.at(-1), draft.characters.length - 1)
    : renderGlossaryEditorRow(scope, draft.glossary.at(-1), draft.glossary.length - 1));
  updateContextEditorCounts(scope, root);
  syncContextPreview(scope, root);
  rememberContextDraft(scope, root);
  list.lastElementChild?.querySelector("input")?.focus();
}

function removeContextRow(scope, kind, button) {
  const row = button.closest("[data-editor-row]");
  if (!row) return;
  const root = button.closest("dialog") || document;
  row.remove();
  const draft = normalizeContextInput(readContextEditor(scope, root));
  if (scope === "snapshot" && openSnapshotJobId && openSnapshotBatchIndex !== null) {
    contextEditorDrafts.set(snapshotDraftKey(openSnapshotJobId, openSnapshotBatchIndex), draft);
  }
  if (scope === "main" && editingJobId) {
    contextEditorDrafts.set(scopeDraftKey("main", editingJobId), draft);
  }
  syncContextPreview(scope, root);
  updateContextEditorCounts(scope, root);
  rememberContextDraft(scope, root);
}

function reviewWorkspaceUrl(jobId, filter = null) {
  const params = new URLSearchParams();
  if (filter) params.set("filter", filter);
  if (window.location.pathname !== "/legacy") params.set("from", "modern");
  const query = params.toString();
  return `/review/${encodeURIComponent(jobId)}${query ? `?${query}` : ""}`;
}

function renderContext(job) {
  const ctx = job.session_context;
  if (!ctx) return "";
  const previous = (job.session_context_history || [])[1];
  const previousRendered = renderedContextSnapshots.get(job.id) || null;
  const delta = diffSessionSnapshot(previousRendered, ctx);
  renderedContextSnapshots.set(job.id, cloneSnapshot(ctx));
  const validation = job.validation_stats || {};
  const reviewCounts = jobReviewCounts(job);
  const fixedTotal = reviewCounts.fixed;
  const translatedCount = jobTranslatedCount(job);
  const sourceCount = jobSourceCount(job);
  const etaLabel = job.status === "processing" ? formatJobEta(job) : "Paused";
  const timeoutWarning = latestTimeoutWarning(job);
  const canResume = job.status === "paused" || job.status === "failed";
  const callProgress = currentModelCallProgress(job);
  const resumeLabel = job.status === "failed" ? "Resume Failed Job" : "Resume";
  const resumeTitle = document.body.classList.contains("modern-ui")
    ? "Resume from the next unfinished batch using this job's saved prompt configuration."
    : job.status === "failed"
      ? "Resume a failed translation from the last unfinished batch using current Prompt Lab runtime settings."
      : "Resume a paused job from the next pending batch using current Prompt Lab runtime settings.";
  return `
    <div class="context-card">
      <button class="job-corner-log" data-action="logs" data-id="${job.id}" aria-label="Open job log" title="Open the verbose execution log with retries, validation checks, and flagged lines.">
        <span class="job-corner-label" aria-hidden="true">log</span>
      </button>
      <div class="panel-head">
        <div>
          <h2>Translation Context</h2>
          <div class="job-meta">Rolling card shared across batches</div>
        </div>
        ${statusBadge(job.status)}
      </div>
      ${callProgress ? `
        <div
          class="progress model-call-progress-top"
          title="Current model call is running"
          role="progressbar"
          aria-label="Current model call progress"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow="${Math.round(callProgress.percent)}"
          aria-valuetext="Model call in progress, approximately ${Math.round(callProgress.percent)}% complete"
        >
          <div
            class="progress-bar js-model-call-progress-bar"
            data-target-percent="${callProgress.percent}"
            data-started-at-ms="${callProgress.startedAtMs}"
            data-expected-seconds="${callProgress.expectedSeconds}"
            data-call-key="${escapeHtml(callProgress.callKey)}"
          ></div>
        </div>
      ` : ""}
      ${renderRuntimeActivity(job)}
      <div class="active-job-actions">
        <button class="warn" data-action="pause" data-id="${job.id}" title="Pause after the current batch finishes. Safer than interrupting a request mid-generation." ${job.status !== "processing" ? "disabled" : ""}>Pause</button>
        <button class="ghost" data-action="resume" data-id="${job.id}" title="${escapeHtml(resumeTitle)}" ${!canResume ? "disabled" : ""}>${escapeHtml(resumeLabel)}</button>
        <a class="link-button" href="${reviewWorkspaceUrl(job.id)}" title="Open the dedicated table review workspace for this job.">Open Workspace</a>
        <details class="job-more-actions" data-job-more="${escapeHtml(job.id)}" ${expandedJobMoreActions.has(job.id) ? "open" : ""}>
          <summary>More</summary>
          <div>
            <button class="ghost" data-action="review-lines" data-id="${job.id}" data-filter="all">Review Lines</button>
            ${canResume && document.body.classList.contains("modern-ui") ? `<button class="ghost" data-action="resume-defaults" data-id="${job.id}" title="Adopt the current Prompt defaults templates, token limit, and timeout before resuming.">Resume with prompt defaults</button>` : ""}
            <button class="ghost" data-action="edit" data-id="${job.id}" ${job.job_kind === "review" ? "disabled" : ""}>Edit Context</button>
            <button class="danger ghost" data-action="stop" data-id="${job.id}" ${(job.status !== "processing" && job.status !== "paused") ? "disabled" : ""}>Stop Job</button>
          </div>
        </details>
      </div>
      ${timeoutWarning ? `<div class="runtime-warning">${escapeHtml(timeoutWarning)}</div>` : ""}
      <div class="validation-summary">
        ${metricStat(
          "Translated",
          `${translatedCount}/${sourceCount || 0}${job.status === "processing" ? ` · ETA ${etaLabel}` : ""}`,
          "is-progress",
          "Current translated line count out of total source subtitle lines. ETA is adaptive and recalculated after each completed batch.",
        )}
        ${validationStat(
          job.id,
          "Suspect",
          reviewCounts.suspect,
          "is-suspect",
          "Subtitle lines flagged by validation as likely untranslated or still in the source language.",
          "suspect",
        )}
        ${validationStat(
          job.id,
          "Fixed",
          fixedTotal,
          "is-fixed",
          "Subtitle lines fixed automatically by retry or manually in the review panel.",
          "fixed",
        )}
      ${validationStat(
          job.id,
          "Error",
          reviewCounts.error,
          "is-error",
          "Subtitle lines that still looked wrong after retry and fallback handling.",
          "error",
        )}
      </div>
      ${renderVisionTimeline(job, true, "active")}
      <details class="active-context-details" data-active-context="${escapeHtml(job.id)}" ${expandedActiveContext.has(job.id) ? "open" : ""}>
        <summary>
          <div>
            <strong>Full context card</strong>
            <span>Premise, scene, style, characters, glossary, and ambiguities</span>
          </div>
        </summary>
        <div class="active-context-details-body">${renderSessionSnapshot(ctx, false, delta)}</div>
      </details>
      ${previous ? `
        <details class="context-history tile" data-context-history="${escapeHtml(job.id)}" ${expandedContextHistory.has(job.id) ? "open" : ""}>
          <summary class="context-history-summary">
            <div>
              <div class="mini-eyebrow">Previous Snapshot</div>
              <div class="context-history-preview">${escapeHtml(previous.scene_context || previous.premise || "Open the previous card snapshot.")}</div>
            </div>
          </summary>
          <div class="context-history-body">
            ${renderSessionSnapshot(previous, true)}
          </div>
        </details>
      ` : ""}
    </div>
  `;
}

function jobSourceCount(job) {
  return Math.max(0, Number(job?.source_count ?? job?.source_line_count ?? (Array.isArray(job?.original_lines) ? job.original_lines.length : 0)) || 0);
}

function jobTranslatedCount(job) {
  return Math.max(0, Number(job?.translated_count ?? job?.translated_line_count ?? (Array.isArray(job?.translated_lines) ? job.translated_lines.length : 0)) || 0);
}

function jobLogCount(job) {
  return Math.max(0, Number(job?.log_count ?? (Array.isArray(job?.logs) ? job.logs.length : 0)) || 0);
}

function jobIssueCount(job) {
  return Math.max(0, Number(job?.issue_count ?? job?.validation_issue_count ?? (Array.isArray(job?.validation_issues) ? job.validation_issues.length : 0)) || 0);
}

function jobReviewCounts(job) {
  const supplied = job?.review_counts;
  if (supplied && typeof supplied === "object") {
    const autoFixed = Math.max(0, Number(supplied.auto_fixed || 0));
    const manualFixed = Math.max(0, Number(supplied.manual_fixed || 0));
    return {
      suspect: Math.max(0, Number(supplied.suspect || 0)),
      error: Math.max(0, Number(supplied.error || 0)),
      autoFixed,
      manualFixed,
      fixed: Math.max(0, Number(supplied.fixed ?? (autoFixed + manualFixed))),
    };
  }
  const issues = Array.isArray(job?.validation_issues) ? job.validation_issues : [];
  if (issues.length) {
    const counts = { suspect: 0, error: 0, autoFixed: 0, manualFixed: 0, fixed: 0 };
    for (const issue of issues) {
      if (issue?.status === "suspect") counts.suspect += 1;
      else if (issue?.status === "error") counts.error += 1;
      else if (issue?.status === "auto_fixed") counts.autoFixed += 1;
      else if (issue?.status === "manual_fixed") counts.manualFixed += 1;
    }
    counts.fixed = counts.autoFixed + counts.manualFixed;
    return counts;
  }
  const validation = job?.validation_stats || {};
  const autoFixed = Math.max(0, Number(validation.auto_fixed_subtitles || 0));
  const manualFixed = Math.max(0, Number(validation.manual_fixed_subtitles || 0));
  return {
    suspect: Math.max(0, Number(validation.suspicious_subtitles || 0)),
    error: Math.max(0, Number(validation.error_subtitles || 0)),
    autoFixed,
    manualFixed,
    fixed: autoFixed + manualFixed,
  };
}

function jobNeedsAttention(job) {
  const counts = jobReviewCounts(job);
  return ["failed", "cancelled"].includes(job?.status)
    || counts.suspect > 0
    || counts.error > 0;
}

function filterJobs(jobs) {
  const needle = currentJobsSearch.trim().toLowerCase();
  return jobs.filter(job => {
    if (currentJobsFilter === "active" && !["queued", "processing", "paused"].includes(job.status)) return false;
    if (currentJobsFilter === "completed" && job.status !== "completed") return false;
    if (currentJobsFilter === "attention" && !jobNeedsAttention(job)) return false;
    if (!needle) return true;
    const haystack = [
      job.display_title,
      job.display_filename,
      job.title,
      job.filename,
      job.status,
      job.job_kind,
      job?.settings?.model,
      job?.settings?.source_language,
      job?.settings?.target_language,
      job.message,
    ].filter(Boolean).join("\n").toLowerCase();
    return haystack.includes(needle);
  });
}

function updateJobsToolbar(jobs, visibleJobs) {
  const counts = {
    all: jobs.length,
    active: jobs.filter(job => ["queued", "processing", "paused"].includes(job.status)).length,
    completed: jobs.filter(job => job.status === "completed").length,
    attention: jobs.filter(jobNeedsAttention).length,
  };
  for (const button of jobsFilterButtons) {
    const key = button.dataset.jobsFilter || "all";
    const active = key === currentJobsFilter;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
    const count = button.querySelector("[data-jobs-filter-count]");
    if (count) count.textContent = String(counts[key] || 0);
  }
  if (jobsResultSummaryEl) {
    const filtered = currentJobsFilter !== "all" || currentJobsSearch.trim();
    jobsResultSummaryEl.textContent = filtered
      ? `${visibleJobs.length} of ${jobs.length} saved jobs shown`
      : `${jobs.length} saved job${jobs.length === 1 ? "" : "s"}`;
  }
  const evidenceJobs = visibleJobs.filter(job => (job.reference_tracks || []).length || job?.settings?.adaptive_vision || job?.settings?.visual_scene_context);
  const allCollapsed = evidenceJobs.length > 0 && evidenceJobs.every(job => collapsedJobAuxiliary.has(job.id));
  if (jobsEvidenceToggle) {
    jobsEvidenceToggle.textContent = allCollapsed ? "Expand evidence" : "Collapse evidence";
    jobsEvidenceToggle.disabled = evidenceJobs.length === 0;
  }
  if (clearFinishedBtn && clearFinishedBtn.dataset.busy !== "true") {
    const finishedCount = jobs.filter(job => ["completed", "failed", "cancelled"].includes(job.status)).length;
    clearFinishedBtn.textContent = finishedCount ? `Clear Finished (${finishedCount})` : "Clear Finished";
    clearFinishedBtn.disabled = finishedCount === 0;
  }
}

function captureJobsFocus() {
  const active = document.activeElement;
  if (!(active instanceof Element) || (!jobsEl?.contains(active) && !activeJobCard?.contains(active))) return null;
  if (active.matches("[data-action][data-id]")) {
    return { type: "action", action: active.dataset.action, id: active.dataset.id };
  }
  const vision = active.closest("[data-vision-frame][data-vision-job]");
  if (vision) return { type: "vision", jobId: vision.dataset.visionJob, frameId: vision.dataset.visionFrame };
  const more = active.closest("[data-job-more]");
  if (more) return { type: "more", id: more.dataset.jobMore };
  const rowMenu = active.closest("[data-modern-row-menu]");
  if (rowMenu) return { type: "row-menu", id: rowMenu.dataset.modernRowMenu };
  const inspectorMenu = active.closest("[data-modern-inspector-menu]");
  if (inspectorMenu) return { type: "inspector-menu", id: inspectorMenu.dataset.modernInspectorMenu };
  if (active.matches(".modern-job-row[data-job-id]")) return { type: "library-row", id: active.dataset.jobId };
  const link = active.closest("a[href^='/review/']");
  if (link) return { type: "link", href: link.getAttribute("href") };
  return null;
}

function restoreJobsFocus(key) {
  if (!key) return;
  let target = null;
  const roots = [activeJobCard, jobsEl].filter(Boolean);
  const all = selector => roots.flatMap(root => [...root.querySelectorAll(selector)]);
  if (key.type === "action") {
    target = all("[data-action][data-id]").find(item => item.dataset.action === key.action && item.dataset.id === key.id);
  } else if (key.type === "vision") {
    target = all("[data-vision-frame][data-vision-job]").find(item => item.dataset.visionJob === key.jobId && item.dataset.visionFrame === key.frameId);
  } else if (key.type === "more") {
    target = roots.map(root => root.querySelector(`[data-job-more="${CSS.escape(key.id || "")}"] > summary`)).find(Boolean);
  } else if (key.type === "row-menu") {
    target = all("[data-modern-row-menu]").find(item => item.dataset.modernRowMenu === key.id);
  } else if (key.type === "inspector-menu") {
    target = all("[data-modern-inspector-menu]").find(item => item.dataset.modernInspectorMenu === key.id);
  } else if (key.type === "library-row") {
    target = all(".modern-job-row[data-job-id]").find(item => item.dataset.jobId === key.id);
  } else if (key.type === "link") {
    target = all("a[href^='/review/']").find(item => item.getAttribute("href") === key.href);
  }
  target?.focus({ preventScroll: true });
}

function jobCardRenderSignature(job) {
  return JSON.stringify(job)
    + `|aux:${collapsedJobAuxiliary.has(job.id) ? 0 : 1}`
    + `|more:${expandedJobMoreActions.has(job.id) ? 1 : 0}`;
}

function reconcileJobsMarkup(markup, signatures) {
  const template = document.createElement("template");
  template.innerHTML = markup.trim();
  const nextSummary = template.content.querySelector(".jobs-summary");
  const nextList = template.content.querySelector(".job-list");
  if (!nextSummary || !nextList) {
    jobsEl.innerHTML = markup;
    jobCardRenderSignatures.clear();
    for (const [id, signature] of signatures) jobCardRenderSignatures.set(id, signature);
    return;
  }

  const currentSummary = jobsEl.querySelector(":scope > .jobs-summary");
  if (currentSummary) currentSummary.replaceWith(nextSummary);
  else jobsEl.prepend(nextSummary);

  let currentList = jobsEl.querySelector(":scope > .job-list");
  if (!currentList) {
    jobsEl.append(nextList);
    currentList = nextList;
  } else {
    const desiredIds = new Set();
    const nextHasEmptyState = Boolean(nextList.querySelector(":scope > .jobs-empty-filter"));
    let cursor = currentList.firstElementChild;
    for (const nextChild of [...nextList.children]) {
      const id = nextChild.dataset.jobId || "";
      if (!id) {
        const existingEmpty = currentList.querySelector(":scope > .jobs-empty-filter");
        if (existingEmpty) existingEmpty.replaceWith(nextChild);
        else currentList.append(nextChild);
        continue;
      }
      desiredIds.add(id);
      const existing = [...currentList.children].find(child => child.dataset.jobId === id) || null;
      const signature = signatures.get(id) || "";
      let card = nextChild;
      if (existing && jobCardRenderSignatures.get(id) === signature) {
        existing.hidden = nextChild.hidden;
        card = existing;
      } else if (existing) {
        const replacingCursor = existing === cursor;
        existing.replaceWith(nextChild);
        if (replacingCursor) cursor = nextChild;
      }
      if (card !== cursor) currentList.insertBefore(card, cursor);
      cursor = card.nextElementSibling;
    }
    for (const child of [...currentList.children]) {
      const id = child.dataset.jobId || "";
      if (id && !desiredIds.has(id)) child.remove();
      if (!id && child.matches(".jobs-empty-filter") && !nextHasEmptyState) child.remove();
    }
  }

  jobCardRenderSignatures.clear();
  for (const [id, signature] of signatures) jobCardRenderSignatures.set(id, signature);
}

function modernJobLibraryMarkup(jobs, visibleJobs) {
  const actionsMarkup = job => {
    const canResumeJob = job.status === "paused" || job.status === "failed";
    const isReview = job.job_kind === "review";
    const canReloadJob = job.status !== "processing" && job.status !== "queued";
    const reloadText = isReview ? "Load review" : job.status === "cancelled" ? "Restart clean" : "Load again";
    return `
      ${canResumeJob ? `<button data-action="resume" data-id="${job.id}">${isReview ? "Resume review" : "Resume translation"}</button>` : ""}
      ${canResumeJob && !isReview ? `<button data-action="resume-defaults" data-id="${job.id}" title="Adopt the current Prompt defaults templates, token limit, and timeout before resuming.">Resume with prompt defaults</button>` : ""}
      <button data-action="open-workspace" data-id="${job.id}">Open subtitles</button>
      ${job.status === "completed" ? `<button data-action="download" data-id="${job.id}">Download</button>` : ""}
      <button data-action="logs" data-id="${job.id}">Open log</button>
      <button data-action="reload-job" data-id="${job.id}" ${canReloadJob ? "" : "disabled"}>${reloadText}</button>
      <button data-action="edit" data-id="${job.id}" ${job?.job_kind !== "review" ? "" : "disabled"}>Edit context</button>
      <button data-action="review-lines" data-id="${job.id}" data-filter="all" ${jobIssueCount(job) ? "" : "disabled"}>Review lines</button>
      <button class="danger" data-action="delete-job" data-id="${job.id}" ${(job.status === "processing" || job.status === "queued") ? "disabled" : ""}>Delete job</button>`;
  };
  const sortedJobs = [...visibleJobs].sort((left, right) => {
    if (currentJobsSort === "title") {
      return String(left.display_title || left.title || left.display_filename || left.filename || "").localeCompare(String(right.display_title || right.title || right.display_filename || right.filename || ""));
    }
    if (currentJobsSort === "status") {
      return String(left.status || "").localeCompare(String(right.status || ""));
    }
    return 0;
  });
  if (!sortedJobs.some(job => job.id === selectedJobsLibraryId)) {
    selectedJobsLibraryId = sortedJobs[0]?.id || "";
  }
  const selected = sortedJobs.find(job => job.id === selectedJobsLibraryId) || null;
  const rowMarkup = sortedJobs.map(job => {
    const counts = jobReviewCounts(job);
    const sourceCount = jobSourceCount(job);
    const translatedCount = jobTranslatedCount(job);
    const title = escapeHtml(job.display_title || job.title || job.display_filename || job.filename || "Untitled job");
    const filename = escapeHtml(job.display_filename || job.filename || "Unknown file");
    const sourceLanguage = escapeHtml(job?.settings?.source_language || "n/a");
    const targetLanguage = escapeHtml(job?.settings?.target_language || "n/a");
    const model = escapeHtml(job?.settings?.model || "No model");
    const selectedClass = job.id === selectedJobsLibraryId ? " is-selected" : "";
    return `
      <article class="modern-job-row${selectedClass}" data-job-id="${escapeHtml(job.id)}" tabindex="0" aria-current="${job.id === selectedJobsLibraryId}" aria-label="${title}, ${sourceLanguage} to ${targetLanguage}, ${escapeHtml(job.status)}">
        <div class="modern-job-row-identity">
          ${statusBadge(job.status)}
          <strong title="${title}">${title}</strong>
          <span title="${filename}">${filename}</span>
        </div>
        <span class="modern-job-language">${sourceLanguage} → ${targetLanguage}</span>
        <span class="modern-job-model" title="${model}">${model}</span>
        <div class="modern-job-row-progress">
          <span><strong>${translatedCount}</strong> / ${sourceCount || 0}</span>
          <div class="progress" ${jobProgressAttributes(job, translatedCount, sourceCount)}><div class="progress-bar" style="width:${Math.max(0, Math.min(100, Number(job.progress || 0)))}%"></div></div>
          <small>${formatProgress(job.progress)}</small>
        </div>
        <div class="modern-job-row-validation">
          ${counts.suspect ? `<span class="is-suspect"><strong>${counts.suspect}</strong><small>suspect</small></span>` : ""}
          ${counts.fixed ? `<span class="is-fixed"><strong>${counts.fixed}</strong><small>fixed</small></span>` : ""}
          ${counts.error ? `<span class="is-error"><strong>${counts.error}</strong><small>errors</small></span>` : ""}
          ${!counts.suspect && !counts.fixed && !counts.error ? '<span class="is-clear">—</span>' : ""}
        </div>
        <details class="job-more-actions modern-job-row-menu" ${openModernJobMenuId === job.id ? "open" : ""}>
          <summary class="modern-job-row-more ghost" role="button" aria-haspopup="menu" aria-expanded="${openModernJobMenuId === job.id}" aria-label="Open job actions" data-modern-row-menu="${escapeHtml(job.id)}">•••</summary>
          <div>${actionsMarkup(job)}</div>
        </details>
      </article>`;
  }).join("");

  if (!selected) {
    return `<div class="modern-jobs-library"><div class="job-list"><div class="jobs-empty-filter"><strong>No matching jobs</strong><span>Try another status or search term. No jobs were removed.</span></div></div></div>`;
  }

  const counts = jobReviewCounts(selected);
  const sourceCount = jobSourceCount(selected);
  const translatedCount = jobTranslatedCount(selected);
  const referenceTracks = Array.isArray(selected.reference_tracks) ? selected.reference_tracks : [];
  const vision = selected.vision_stats || {};
  const visionEnabled = Boolean(selected?.settings?.adaptive_vision || selected?.settings?.visual_scene_context);
  const canResume = selected.status === "paused" || selected.status === "failed";
  const kind = selected?.job_kind === "review" ? "Validation Review" : "Translation";
  const sourceLanguage = escapeHtml(selected?.settings?.source_language || "n/a");
  const targetLanguage = escapeHtml(selected?.settings?.target_language || "n/a");
  const model = escapeHtml(selected?.settings?.model || "No model");
  const detailTitle = escapeHtml(selected.display_title || selected.title || selected.display_filename || selected.filename || "Untitled job");
  const filename = escapeHtml(selected.display_filename || selected.filename || "Unknown file");
  const logCount = jobLogCount(selected);
  const detailMessage = escapeHtml(selected.message || "Waiting for update.");
  const resumeLabel = selected.job_kind === "review" ? "Resume review" : selected.status === "failed" ? "Resume failed job" : "Resume translation";
  const visionFrames = Math.max(
    Number(selected.visual_frame_count || 0),
    Array.isArray(selected.visual_frames) ? selected.visual_frames.length : 0,
  );
  const sceneGuides = Math.max(
    Number(vision.scene_cards_created || 0),
    Array.isArray(selected.visual_scene_contexts) ? selected.visual_scene_contexts.length : 0,
  );
  return `
    <div class="modern-jobs-library">
      <div class="modern-jobs-table">
        <div class="modern-jobs-columns" aria-hidden="true"><span>Title / file</span><span>Language</span><span>Model</span><span>Progress</span><span>Validation</span><span></span></div>
        <div class="job-list">${rowMarkup}</div>
      </div>
      <aside class="modern-job-inspector" data-job-id="${escapeHtml(selected.id)}">
        <div class="modern-job-inspector-head">
          <div>${statusBadge(selected.status)}<h3>${detailTitle}</h3></div>
          <details class="job-more-actions modern-inspector-head-menu" ${openModernInspectorMenu === "head" ? "open" : ""}>
            <summary class="modern-inspector-more ghost" role="button" aria-haspopup="menu" aria-expanded="${openModernInspectorMenu === "head"}" aria-label="More job actions" data-modern-inspector-menu="head">•••</summary>
            <div>${actionsMarkup(selected)}</div>
          </details>
        </div>
        <div class="modern-job-inspector-file">${filename}</div>
        <div class="modern-job-inspector-facts"><span>${sourceLanguage} → ${targetLanguage}</span><span>${model}</span><span>${escapeHtml(kind)}</span></div>
        <div class="modern-job-inspector-progress">
          <div><strong>${translatedCount}</strong><span> / ${sourceCount || 0} lines</span><b>${formatProgress(selected.progress)}</b></div>
          <div class="progress" ${jobProgressAttributes(selected, translatedCount, sourceCount)}><div class="progress-bar" style="width:${Math.max(0, Math.min(100, Number(selected.progress || 0)))}%"></div></div>
        </div>
        <div class="modern-job-inspector-health">
          <button data-action="open-workspace" data-id="${selected.id}" data-filter="all"><strong>${translatedCount}</strong><span>translated</span></button>
          <button class="is-suspect" data-action="open-workspace" data-id="${selected.id}" data-filter="suspect"><strong>${counts.suspect}</strong><span>suspect</span></button>
          <button class="is-fixed" data-action="open-workspace" data-id="${selected.id}" data-filter="fixed"><strong>${counts.fixed}</strong><span>fixed</span></button>
          <button class="is-error" data-action="open-workspace" data-id="${selected.id}" data-filter="error"><strong>${counts.error}</strong><span>errors</span></button>
        </div>
        <div class="modern-job-inspector-actions">
          ${canResume ? `<button data-action="resume" data-id="${selected.id}">▶ ${escapeHtml(resumeLabel)}</button>` : ""}
          <button class="ghost" data-action="open-workspace" data-id="${selected.id}">Open subtitles</button>
          ${selected.status === "completed" ? `<button class="ghost" data-action="download" data-id="${selected.id}">Download</button>` : ""}
          <button class="ghost" data-action="logs" data-id="${selected.id}">Log${logCount ? ` · ${logCount}` : ""}</button>
        </div>
        <div class="modern-job-last-activity"><span>Last activity</span><strong>${detailMessage}</strong></div>
        ${(visionEnabled || referenceTracks.length) ? `<div class="modern-job-inspector-secondary">
          ${visionEnabled ? `<details><summary><span>Context &amp; evidence</span><small>${visionFrames} frames${sceneGuides ? ` · ${sceneGuides} scene guides` : ""}</small></summary><div>${renderVisionTimeline(selected, false, "job")}</div></details>` : ""}
          <details><summary><span>Reference tracks</span><small>${referenceTracks.length || "None"}</small></summary>${referenceTracks.length ? `<div class="reference-track-summary-list">${referenceTracks.map(track => renderReferenceTrackSummary(track, true, sourceCount)).join("")}</div>` : '<div class="job-meta">No reference subtitle tracks.</div>'}</details>
        </div>` : ""}
        <details class="job-more-actions modern-inspector-actions-menu" ${openModernInspectorMenu === "footer" ? "open" : ""}>
          <summary role="button" aria-haspopup="menu" aria-expanded="${openModernInspectorMenu === "footer"}" data-modern-inspector-menu="footer">More actions</summary>
          <div>${actionsMarkup(selected)}</div>
        </details>
      </aside>
    </div>`;
}

function renderJobs(jobs) {
  const focusKey = captureJobsFocus();
  captureVisionRailScrolls(activeJobCard);
  captureVisionRailScrolls(jobsEl);
  if (!jobs.length) {
    updateJobsToolbar(jobs, []);
    jobsEl.innerHTML = `<p class="job-meta">No jobs yet.</p>`;
    activeJobCard.classList.add("hidden");
    activeJobCard.innerHTML = "";
    activeJobRenderSignature = "";
    stopModelCallAnimation();
    modelCallRenderedState.clear();
    return;
  }

  const selectedModernJob = window.modernSelectedJobId
    ? jobs.find(job => job.id === window.modernSelectedJobId)
    : null;
  const active = selectedModernJob || jobs.find(job => job.status === "processing")
    || jobs.find(job => job.status === "queued")
    || jobs.find(job => job.status === "paused");
  if (active && active.session_context) {
    const existingBar = activeJobCard.querySelector(".js-model-call-progress-bar");
    if (existingBar && existingBar.parentElement) {
      const barWidth = existingBar.getBoundingClientRect().width;
      const trackWidth = existingBar.parentElement.getBoundingClientRect().width;
      if (trackWidth > 0 && Number.isFinite(barWidth)) {
        const renderedPercent = Math.max(0, Math.min(100, (barWidth / trackWidth) * 100));
        const existingCallKey = String(existingBar.dataset.callKey || "");
        modelCallRenderedState.set(active.id, { percent: renderedPercent, callKey: existingCallKey });
      }
    }
    const nextActiveSignature = JSON.stringify(active);
    const activeMarkupChanged = activeJobCard.classList.contains("hidden")
      || activeJobRenderSignature !== nextActiveSignature;
    activeJobCard.classList.remove("hidden");
    if (activeMarkupChanged) {
      activeJobCard.innerHTML = renderContext(active);
      activeJobRenderSignature = nextActiveSignature;
      refreshVisionRails(activeJobCard);
    }
    animateCurrentModelCallBar(active);
  } else if (selectedModernJob) {
    // Inactive summaries omit context. Keep the full selected card rather than
    // replacing it with an unrelated running job on the next poll.
    const fallback = activeJobCard.querySelector(".modern-context-pending");
    if (window.renderModernContextFallback && (fallback || selectedModernJob.job_kind === "review"
      || ["processing", "queued", "paused"].includes(selectedModernJob.status))) {
      const markup = window.renderModernContextFallback(selectedModernJob);
      if (fallback?.dataset.overviewJobId !== selectedModernJob.id || activeJobRenderSignature !== markup) {
        activeJobCard.innerHTML = markup;
        activeJobRenderSignature = markup;
      }
      activeJobCard.classList.remove("hidden");
    }
    stopModelCallAnimation();
  } else {
    activeJobCard.classList.add("hidden");
    activeJobCard.innerHTML = "";
    activeJobRenderSignature = "";
    stopModelCallAnimation();
    modelCallRenderedState.clear();
  }

  const visibleJobs = filterJobs(jobs);
  const visibleJobIds = new Set(visibleJobs.map(job => job.id));
  const nextCardSignatures = new Map(jobs.map(job => [job.id, jobCardRenderSignature(job)]));
  updateJobsToolbar(jobs, visibleJobs);
  const counts = jobs.reduce((acc, job) => {
    acc.total += 1;
    acc[job.status] = (acc[job.status] || 0) + 1;
    return acc;
  }, { total: 0, queued: 0, processing: 0, paused: 0, completed: 0, failed: 0, cancelled: 0 });
  const attentionCount = jobs.filter(jobNeedsAttention).length;

  if (document.body.classList.contains("modern-ui")) {
    const previousInspector = jobsEl.querySelector(".modern-job-inspector");
    const inspectorScroll = previousInspector?.scrollTop || 0;
    const previousInspectorId = previousInspector?.dataset.jobId;
    jobsEl.innerHTML = modernJobLibraryMarkup(jobs, visibleJobs);
    const inspector = jobsEl.querySelector(".modern-job-inspector");
    if (inspector) inspector.scrollTop = inspector.dataset.jobId === previousInspectorId ? inspectorScroll : 0;
    refreshVisionRails(jobsEl);
    requestAnimationFrame(() => {
      restoreJobsFocus(focusKey);
      positionJobActionMenus();
    });
    return;
  }

  const nextJobsMarkup = `
    <div class="jobs-summary">
      <div class="job-stat">
        <span class="job-stat-label">Total</span>
        <strong>${counts.total}</strong>
      </div>
      <div class="job-stat">
        <span class="job-stat-label">Active</span>
        <strong>${counts.queued + counts.processing + counts.paused}</strong>
      </div>
      <div class="job-stat">
        <span class="job-stat-label">Completed</span>
        <strong>${counts.completed}</strong>
      </div>
      <div class="job-stat">
        <span class="job-stat-label">Attention</span>
        <strong>${attentionCount}</strong>
      </div>
    </div>
    <div class="job-list">${jobs.map(job => {
      const progress = formatProgress(job.progress);
      const title = escapeHtml(job.display_title || job.title || job.display_filename || job.filename || "Untitled job");
      const filename = escapeHtml(job.display_filename || job.filename || "Unknown file");
      const sourceLanguage = escapeHtml(job?.settings?.source_language || "n/a");
      const targetLanguage = escapeHtml(job?.settings?.target_language || "n/a");
      const model = escapeHtml(job?.settings?.model || "No model");
      const referenceTracks = Array.isArray(job.reference_tracks) ? job.reference_tracks : [];
      const sourceCount = jobSourceCount(job);
      const requestTimeout = Math.max(15, Number(job?.settings?.request_timeout_seconds || 120));
      const referenceLanguages = referenceTracks.map(track => String(track?.language || "").trim()).filter(Boolean);
      const kind = job?.job_kind === "review" ? "Validation Review" : "Translation";
      const message = escapeHtml(job.message || "Waiting for update.");
      const timeoutWarning = latestTimeoutWarning(job);
      const logCount = jobLogCount(job);
      const logTitle = logCount
        ? `Show verbose runtime events, retries, and validation decisions. ${logCount} log entries available.`
        : "Show verbose runtime events, retries, and validation decisions.";
      const validation = job.validation_stats || {};
      const reviewCounts = jobReviewCounts(job);
      const vision = job.vision_stats || {};
      const adaptiveVisionEnabled = Boolean(job?.settings?.adaptive_vision);
      const sceneVisionEnabled = Boolean(job?.settings?.visual_scene_context);
      const visionEnabled = adaptiveVisionEnabled || sceneVisionEnabled;
      const issueCount = jobIssueCount(job);
      const fixedTotal = reviewCounts.fixed;
      const canResume = job.status === "paused" || job.status === "failed";
      const canReload = job.status !== "processing" && job.status !== "queued";
      const resumeLabel = job.job_kind === "review" ? "Resume review" : job.status === "failed" ? "Resume Failed" : "Resume";
      const resumeTitle = job.job_kind === "review" ? "Restart subtitle validation for this review." : job.status === "failed"
        ? "Resume this failed translation from the last unfinished batch using current Prompt Lab runtime settings."
        : "Resume this paused translation using current Prompt Lab runtime settings.";
      const canEditContext = job?.job_kind !== "review";
      const editContextTitle = "Edit the context card and language tips used by resume/retranslation calls.";
      const reloadLabel = job?.job_kind === "review"
        ? "Load Review"
        : job.status === "cancelled"
          ? "Restart Clean"
          : "Load Again";
      const reloadTitle = job?.job_kind === "review"
        ? "Restore this finished review job's files and settings into the console so you can run it again with different options."
        : job.status === "cancelled"
          ? "Restart from line 1 with different settings while retaining completed visual scene guides."
          : "Restore this finished translation job's files and settings into the console so you can run it again with different options.";
      return `
    <article class="job job-workspace-link" data-job-id="${escapeHtml(job.id)}" data-workspace-url="${reviewWorkspaceUrl(job.id)}" ${visibleJobIds.has(job.id) ? "" : "hidden"}>
      <button class="job-corner-log" data-action="logs" data-id="${job.id}" aria-label="Open job log" title="${escapeHtml(logTitle)}">
        <span class="job-corner-label" aria-hidden="true">log</span>
      </button>
      <div class="job-top">
        <div class="job-copy">
          <div class="job-headline">
            <div class="job-identity">
              <h3 class="job-title">${title}</h3>
              <span class="job-kicker">${filename}</span>
            </div>
            ${statusBadge(job.status)}
          </div>
          <div class="job-facts">
            <span class="job-fact">${escapeHtml(kind)}</span>
            <span class="job-fact">${sourceLanguage} → ${targetLanguage}</span>
            <span class="job-fact">${model}</span>
          </div>
          <div class="job-meta">${message}</div>
          ${renderRuntimeActivity(job, true)}
          ${timeoutWarning ? `<div class="runtime-warning compact">${escapeHtml(timeoutWarning)}</div>` : ""}
        </div>
        <div class="job-actions job-primary-actions">
          ${canResume ? `<button data-action="resume" data-id="${job.id}" title="${escapeHtml(resumeTitle)}">${escapeHtml(resumeLabel)}</button>` : ""}
          <a class="ghost link-button" href="${reviewWorkspaceUrl(job.id)}">Open Workspace</a>
          ${job.status === "completed" ? `<button class="ghost" data-action="download" data-id="${job.id}">Download</button>` : ""}
          <details class="job-more-actions" data-job-more="${escapeHtml(job.id)}" ${expandedJobMoreActions.has(job.id) ? "open" : ""}>
            <summary>More</summary>
            <div>
              <button class="ghost" data-action="reload-job" data-id="${job.id}" title="${escapeHtml(reloadTitle)}" ${!canReload ? "disabled" : ""}>${escapeHtml(reloadLabel)}</button>
              <button class="ghost" data-action="edit" data-id="${job.id}" title="${escapeHtml(editContextTitle)}" ${!canEditContext ? "disabled" : ""}>Edit Context</button>
              <button class="ghost" data-action="review-lines" data-id="${job.id}" data-filter="all" ${issueCount ? "" : "disabled"}>Review Lines${issueCount ? ` (${issueCount})` : ""}</button>
              <button class="danger ghost" data-action="delete-job" data-id="${job.id}" ${(job.status === "processing" || job.status === "queued") ? "disabled" : ""}>Delete Job</button>
            </div>
          </details>
        </div>
      </div>
      <div class="job-progress-row">
        <div class="job-progress-label">${job.job_kind === "review" ? "Review" : "Translation"} progress</div>
        <div class="job-progress-value">${progress}</div>
      </div>
      ${renderEtaPill(job)}
      <div class="progress" ${jobProgressAttributes(job, jobTranslatedCount(job), sourceCount)}><div class="progress-bar" style="width:${Math.max(0, Math.min(100, Number(job.progress || 0)))}%"></div></div>
      <div class="job-health" aria-label="Job validation summary">
        <button type="button" data-action="open-workspace" data-id="${job.id}" data-filter="all" title="Open all subtitle lines in Review Workspace"><small>Lines</small><strong>${escapeHtml(String(sourceCount || 0))}</strong></button>
        <button type="button" class="is-suspect" data-action="open-workspace" data-id="${job.id}" data-filter="suspect" title="Open suspected subtitle lines in Review Workspace"><small>Suspect</small><strong>${escapeHtml(String(reviewCounts.suspect))}</strong></button>
        <button type="button" class="is-fixed" data-action="open-workspace" data-id="${job.id}" data-filter="fixed" title="Open automatically and manually fixed lines in Review Workspace"><small>Fixed</small><strong>${escapeHtml(String(fixedTotal))}</strong></button>
        <button type="button" class="is-error" data-action="open-workspace" data-id="${job.id}" data-filter="error" title="Open subtitle lines with unresolved errors in Review Workspace"><small>Errors</small><strong>${escapeHtml(String(reviewCounts.error))}</strong></button>
      </div>
      ${(referenceTracks.length || visionEnabled) ? `
        <details class="job-auxiliary-details" data-job-auxiliary="${escapeHtml(job.id)}" ${collapsedJobAuxiliary.has(job.id) ? "" : "open"}>
          <summary>Context &amp; evidence <span>${referenceTracks.length ? `${escapeHtml(String(referenceTracks.length))} ref` : ""}${referenceTracks.length && visionEnabled ? " · " : ""}${visionEnabled ? "vision enabled" : ""}</span></summary>
          <div>
            ${referenceTracks.length ? `<div class="reference-track-summary-list">${referenceTracks.map(track => renderReferenceTrackSummary(track, true, sourceCount)).join("")}</div>` : ""}
            ${renderVisionTimeline(job, false, "job")}
          </div>
        </details>
      ` : ""}
    </article>
  `;
    }).join("")}${visibleJobs.length ? "" : `<div class="jobs-empty-filter"><strong>No matching jobs</strong><span>Try another status or search term. No jobs were removed.</span></div>`}</div>
  `;
  reconcileJobsMarkup(nextJobsMarkup, nextCardSignatures);
  refreshVisionRails(jobsEl);
  requestAnimationFrame(() => restoreJobsFocus(focusKey));
}

function renderLogDialog(job, options = {}) {
  if (!job || !logDialogTitle || !logDialogBody) return;
  captureVisionRailScrolls(logDialogBody);
  const savedReading = options.restoreReading ? logDialogReadingState.get(job.id) : null;
  const preserveScroll = Boolean(options.preserveScroll || savedReading);
  const previousScrollTop = savedReading?.scrollTop ?? logDialogBody.scrollTop;
  const previousScrollHeight = savedReading?.scrollHeight ?? logDialogBody.scrollHeight;
  const wasNearTop = previousScrollTop <= 24;
  const title = job.display_title || job.title || job.display_filename || job.filename || "Job";
  const logs = Array.isArray(job.logs) ? job.logs : [];
  const issues = Array.isArray(job.validation_issues) ? job.validation_issues : [];
  const referenceTracks = Array.isArray(job.reference_tracks) ? job.reference_tracks : [];
  const visualObservations = Array.isArray(job.visual_observations) ? job.visual_observations : [];
  const visionStats = job.vision_stats || {};
  const adaptiveVisionEnabled = Boolean(job?.settings?.adaptive_vision);
  const sceneVisionEnabled = Boolean(job?.settings?.visual_scene_context);
  const visionEnabled = adaptiveVisionEnabled || sceneVisionEnabled;
  const sourceCount = Number(Array.isArray(job.original_lines) ? job.original_lines.length : 0);
  const translatedCount = Number(Array.isArray(job.translated_lines) ? job.translated_lines.length : 0);
  const latestLogs = [...logs].reverse();
  const latestEvent = latestLogs[0] || null;
  const latestBatch = latestEvent && hasBatchIndex(latestEvent.batch_index) ? `Batch ${Number(latestEvent.batch_index)}` : "System";
  const latestLevel = escapeHtml(latestEvent?.level || "info");
  const timeoutInfo = currentRequestTimeoutInfo(job);
  const activeTab = logDialogTabs.get(job.id) || "events";
  const issueCount = issues.length;
  if (document.body.classList.contains("modern-ui")) {
    logDialogTitle.textContent = "Job log";
    let jobLabel = logDialogTitle.parentElement.querySelector(".modern-dialog-subtitle");
    if (!jobLabel) {
      jobLabel = document.createElement("div");
      jobLabel.className = "modern-dialog-subtitle";
      logDialogTitle.after(jobLabel);
    }
    jobLabel.textContent = title;
    jobLabel.title = title;
  } else {
    logDialogTitle.textContent = `${title} Log`;
  }
  if (!logs.length && !issues.length && !referenceTracks.length && !visionEnabled) {
    logDialogBody.innerHTML = `<p class="job-meta">No verbose events yet.</p>`;
    return;
  }
  logDialogBody.innerHTML = `
    <div class="log-tabs" role="tablist" aria-label="Log sections">
      <button type="button" role="tab" id="log-tab-events" aria-controls="log-panel-events" aria-selected="${activeTab === "events"}" tabindex="${activeTab === "events" ? "0" : "-1"}" class="log-tab ${activeTab === "events" ? "active" : ""}" data-log-tab="events">Events ${escapeHtml(String(logs.length))}</button>
      <button type="button" role="tab" id="log-tab-references" aria-controls="log-panel-references" aria-selected="${activeTab === "references"}" tabindex="${activeTab === "references" ? "0" : "-1"}" class="log-tab ${activeTab === "references" ? "active" : ""}" data-log-tab="references" ${referenceTracks.length ? "" : "disabled"}>References ${escapeHtml(String(referenceTracks.length))}</button>
      <button type="button" role="tab" id="log-tab-vision" aria-controls="log-panel-vision" aria-selected="${activeTab === "vision"}" tabindex="${activeTab === "vision" ? "0" : "-1"}" class="log-tab ${activeTab === "vision" ? "active" : ""}" data-log-tab="vision" ${visionEnabled ? "" : "disabled"}>Vision ${escapeHtml(String(visualObservations.length + (job.visual_scene_contexts || []).length))}</button>
      <button type="button" role="tab" id="log-tab-issues" aria-controls="log-panel-issues" aria-selected="${activeTab === "issues"}" tabindex="${activeTab === "issues" ? "0" : "-1"}" class="log-tab ${activeTab === "issues" ? "active" : ""}" data-log-tab="issues" ${issueCount ? "" : "disabled"}>Issues ${escapeHtml(String(issueCount))}</button>
      <span class="log-follow-state">${preserveScroll && !wasNearTop ? "Reading position locked" : "Following newest"}</span>
    </div>
    <div class="log-overview">
      <div class="log-overview-item">
        <span>Status</span>
        <strong>${escapeHtml(job.status || "unknown")}</strong>
      </div>
      <div class="log-overview-item">
        <span>Progress</span>
        <strong>${escapeHtml(String(translatedCount))}/${escapeHtml(String(sourceCount || 0))}</strong>
      </div>
      <div class="log-overview-item">
        <span>Batch</span>
        <strong>${escapeHtml(String(job.current_batch || 0))}/${escapeHtml(String(job.total_batches || 0))}</strong>
      </div>
      <div class="log-overview-item">
        <span>Timeout</span>
        <strong title="${escapeHtml(timeoutInfo.detail)}"${timeoutInfoAttrs(timeoutInfo)}>${escapeHtml(timeoutInfo.label)}</strong>
      </div>
      ${visionEnabled ? `
        <div class="log-overview-item">
          <span>Vision</span>
          <strong>${escapeHtml(String(visionStats.lines_revised || 0))} revised</strong>
        </div>
      ` : ""}
    </div>
    ${renderRuntimeActivity(job)}
    <section role="tabpanel" id="log-panel-events" aria-labelledby="log-tab-events" class="log-tab-panel ${activeTab === "events" ? "active" : ""}" data-log-panel="events" ${activeTab === "events" ? "" : "hidden"}>
      ${latestEvent ? `
        <article class="log-entry latest ${latestLevel}">
          <div class="log-entry-head">
            <span class="log-badge ${latestLevel}">latest</span>
            <span class="log-time">${escapeHtml(formatTimestamp(latestEvent.timestamp))}</span>
            <span class="log-batch">${escapeHtml(latestBatch)}</span>
          </div>
          <div class="log-message">${escapeHtml(latestEvent.message || "")}</div>
        </article>
      ` : ""}
      <div class="log-section">
        <div class="log-section-head">
          <div class="mini-eyebrow">Newest Events First</div>
          <div class="job-meta">${escapeHtml(String(logs.length))} event${logs.length === 1 ? "" : "s"}</div>
        </div>
        <div class="log-list">
        ${latestLogs.map(entry => {
          const level = escapeHtml(entry.level || "info");
          const batch = hasBatchIndex(entry.batch_index) ? `Batch ${Number(entry.batch_index)}` : "System";
          return `
            <article class="log-entry">
              <div class="log-entry-head">
                <span class="log-time">${escapeHtml(formatTimestamp(entry.timestamp))}</span>
                <span class="log-badge ${level}">${level}</span>
                <span class="log-batch">${escapeHtml(batch)}</span>
              </div>
              <div class="log-message">${escapeHtml(entry.message || "")}</div>
            </article>
          `;
        }).join("")}
        </div>
      </div>
    </section>
    <section role="tabpanel" id="log-panel-references" aria-labelledby="log-tab-references" class="log-tab-panel ${activeTab === "references" ? "active" : ""}" data-log-panel="references" ${activeTab === "references" ? "" : "hidden"}>
      ${referenceTracks.length ? `
        <div class="mini-eyebrow">Reference Track Alignment</div>
        <p class="job-meta">Reference tracks are supporting context only. The primary subtitle remains canonical.</p>
        <div class="reference-track-summary-list">
          ${referenceTracks.map(track => renderReferenceTrackSummary(track, false, sourceCount)).join("")}
        </div>
      ` : `<p class="job-meta">No reference subtitles were loaded for this job.</p>`}
    </section>
    <section role="tabpanel" id="log-panel-vision" aria-labelledby="log-tab-vision" class="log-tab-panel ${activeTab === "vision" ? "active" : ""}" data-log-panel="vision" ${activeTab === "vision" ? "" : "hidden"}>
      ${visionEnabled ? `
        <div class="mini-eyebrow">Visual Understanding</div>
        <p class="job-meta">
          ${escapeHtml(job.video_filename || "Source video loaded")}.
          ${job.video_managed === false ? "Using the original file directly; no workspace copy." : "Using an app-managed workspace copy."}
          ${sceneVisionEnabled ? "Scene guides are prepared before translation." : ""}
          ${adaptiveVisionEnabled ? "Translation doubts require a concrete alternative before frames are requested." : ""}
        </p>
        <div class="job-facts">
          ${sceneVisionEnabled ? `<span class="job-fact">Scene guides ${escapeHtml(String(visionStats.scene_cards_created || 0))}/${escapeHtml(String(visionStats.scene_cards_total || "?"))}</span>` : ""}
          ${visionStats.scene_context_failures ? `<span class="job-fact">Scene failures ${escapeHtml(String(visionStats.scene_context_failures))}</span>` : ""}
          <span class="job-fact">Requested ${escapeHtml(String(visionStats.doubts_requested || 0))}</span>
          <span class="job-fact" title="Model-reported visual doubts that passed the app's validation and per-batch limits.">Approved ${escapeHtml(String(visionStats.doubts_approved || 0))}</span>
          <span class="job-fact">Rejected ${escapeHtml(String(visionStats.doubts_rejected || 0))}</span>
          <span class="job-fact" title="Batches that triggered one multimodal follow-up request with screenshots.">Calls ${escapeHtml(String(visionStats.clarification_requests || 0))}</span>
          <span class="job-fact" title="Subtitle lines changed after the model inspected the requested screenshots.">Revised ${escapeHtml(String(visionStats.lines_revised || 0))}</span>
          <span class="job-fact">Failed ${escapeHtml(String(visionStats.clarification_failures || 0))}</span>
        </div>
        ${renderVisionTimeline(job, false, "log")}
        ${(job.visual_scene_contexts || []).length ? `
          <div class="issue-list">
            ${[...(job.visual_scene_contexts || [])].reverse().map(scene => `
              <article class="issue-entry">
                <div class="issue-entry-head">
                  <span class="log-badge info">scene ${escapeHtml(String(scene.scene_index || "?"))}</span>
                  <span class="log-batch">Lines ${escapeHtml(String(Number(scene.start_position || 0) + 1))}-${escapeHtml(String(Number(scene.end_position || 0) + 1))}</span>
                  <span class="log-time">${escapeHtml(scene.start_time || "")}</span>
                </div>
                <div class="issue-copy">${escapeHtml(scene.summary || scene.setting || "Visual scene guide ready.")}</div>
              </article>
            `).join("")}
          </div>
        ` : ""}
        ${visualObservations.length ? `
          <div class="issue-list">
            ${[...visualObservations].reverse().map(observation => `
              <article class="issue-entry">
                <div class="issue-entry-head">
                  <span class="log-badge info">${escapeHtml(observation.category || "visual")}</span>
                  <span class="log-batch">Line ${escapeHtml(String((observation.position ?? 0) + 1))}</span>
                  <span class="log-time">${escapeHtml(observation.confidence || "unknown")} confidence</span>
                </div>
                <div class="issue-copy">${escapeHtml(observation.answer || "No visual answer recorded.")}</div>
              </article>
            `).join("")}
          </div>
        ` : `<p class="job-meta">No visual clarification has been needed yet.</p>`}
      ` : `<p class="job-meta">Adaptive vision is disabled for this job.</p>`}
    </section>
    <section role="tabpanel" id="log-panel-issues" aria-labelledby="log-tab-issues" class="log-tab-panel ${activeTab === "issues" ? "active" : ""}" data-log-panel="issues" ${activeTab === "issues" ? "" : "hidden"}>
      ${issues.length ? `
        <div class="mini-eyebrow">Flagged Subtitle Lines</div>
        <div class="issue-list">
          ${issues.map(issue => `
            <article class="issue-entry ${escapeHtml(issue.status || "suspect")}">
              <div class="issue-entry-head">
                <span class="log-badge ${escapeHtml(issue.status || "suspect")}">${escapeHtml(issue.status || "suspect")}</span>
                <span class="log-batch">Line ${escapeHtml(String((issue.position ?? 0) + 1))}</span>
                ${hasBatchIndex(issue.batch_index) ? `<span class="log-time">Batch ${escapeHtml(String(issue.batch_index))}</span>` : ""}
              </div>
              <div class="issue-copy"><strong>Source:</strong> ${escapeHtml(issue.source_text || "")}</div>
              <div class="issue-copy"><strong>Current:</strong> ${escapeHtml(issue.translated_text || "")}</div>
              ${(issue.notes || []).length ? `<div class="issue-notes">${(issue.notes || []).map(note => `<div>${escapeHtml(note)}</div>`).join("")}</div>` : ""}
            </article>
          `).join("")}
        </div>
      ` : `<p class="job-meta">No flagged subtitle lines yet.</p>`}
    </section>
  `;
  if (preserveScroll && !wasNearTop) {
    const heightDelta = logDialogBody.scrollHeight - previousScrollHeight;
    logDialogBody.scrollTop = Math.max(0, previousScrollTop + heightDelta);
  } else {
    logDialogBody.scrollTop = 0;
  }
  logDialogReadingState.set(job.id, {
    scrollTop: logDialogBody.scrollTop,
    scrollHeight: logDialogBody.scrollHeight,
  });
  refreshVisionRails(logDialogBody);
}

function filterIssues(issues, filter) {
  if (filter === "all") return issues;
  if (filter === "fixed") {
    return issues.filter(issue => issue.status === "auto_fixed" || issue.status === "manual_fixed");
  }
  return issues.filter(issue => issue.status === filter);
}

function reviewInstructionKey(jobId, position) {
  return `${jobId}:${position}`;
}

function findBatchSnapshot(job, batchIndex) {
  const snapshots = Array.isArray(job?.batch_context_snapshots) ? job.batch_context_snapshots : [];
  return snapshots.find(item => Number(item.batch_index) === Number(batchIndex)) || null;
}

function deriveBatchInfo(job, batchIndex) {
  const snapshot = findBatchSnapshot(job, batchIndex);
  if (snapshot) {
    return {
      batch_index: Number(batchIndex),
      start_position: Number(snapshot.start_position),
      end_position: Number(snapshot.end_position),
      input_context: snapshot.input_context || null,
      output_context: snapshot.output_context || null,
      has_snapshot: true,
    };
  }
  const batchSize = Number(job?.settings?.batch_size || 0);
  const lines = Array.isArray(job?.original_lines) ? job.original_lines : [];
  if (!batchSize || !lines.length || !Number.isFinite(Number(batchIndex)) || Number(batchIndex) <= 0) {
    return null;
  }
  const start = (Number(batchIndex) - 1) * batchSize;
  const slice = lines.slice(start, start + batchSize);
  if (!slice.length) return null;
  return {
    batch_index: Number(batchIndex),
    start_position: Number(slice[0].position),
    end_position: Number(slice[slice.length - 1].position),
    input_context: null,
    output_context: null,
    has_snapshot: false,
  };
}

function snapshotDraftKey(jobId, batchIndex) {
  return `${jobId}:batch:${batchIndex}`;
}

function formatContextJson(snapshot) {
  return JSON.stringify(snapshot || {}, null, 2);
}

function renderSnapshotPreview(context) {
  if (!context) {
    return `<div class="tile"><div class="mini-eyebrow">No Snapshot</div><p>No saved context for this side.</p></div>`;
  }
  return renderSessionSnapshot(context);
}

function syncSnapshotPreview() {
  syncContextPreview("snapshot", snapshotDialogBody);
}

function renderSnapshotDialog(job, batchIndex) {
  if (!job || !snapshotDialogTitle || !snapshotDialogBody) return;
  const snapshot = deriveBatchInfo(job, batchIndex);
  snapshotDialogTitle.textContent = `Batch ${batchIndex} Card`;
  if (!snapshot) {
    snapshotDialogBody.innerHTML = `<p class="job-meta">No saved batch snapshot found for this batch.</p>`;
    if (saveSnapshotBtn) saveSnapshotBtn.disabled = true;
    return;
  }

  const draftKey = snapshotDraftKey(job.id, batchIndex);
  const currentDraft = contextEditorDrafts.has(draftKey)
    ? contextEditorDrafts.get(draftKey)
    : normalizeContextInput(snapshot.input_context || job.session_context || {});
  contextEditorBaselines.set(draftKey, { context: snapshot.input_context || job.session_context || {} });

  snapshotDialogBody.innerHTML = `
    ${renderContextEditor("snapshot", currentDraft, {
      meta: `
        <div class="snapshot-meta-row">
          <span class="job-fact">Batch ${escapeHtml(String(batchIndex))}</span>
          <span class="job-fact">Lines ${escapeHtml(String(snapshot.start_position + 1))} to ${escapeHtml(String(snapshot.end_position + 1))}</span>
          <span class="job-fact">${snapshot.has_snapshot ? "Used for retranslation" : "No saved card yet"}</span>
        </div>
        ${document.body.classList.contains("modern-ui") ? '<details class="modern-saved-output"><summary>Saved output card</summary>' : '<section class="context-editor-preview secondary"><div class="mini-eyebrow">Saved Output Card</div>'}
          <div class="snapshot-preview">
            ${snapshot.has_snapshot ? renderSnapshotPreview(snapshot.output_context) : `<div class="tile"><div class="mini-eyebrow">No Saved Output</div><p>This batch did not have a stored snapshot yet. You can generate one now.</p></div>`}
          </div>
        ${document.body.classList.contains("modern-ui") ? '</details>' : '</section>'}
      `,
    })}
  `;
  window.ContextEditorSections?.enhance(snapshotDialogBody, "snapshot");
  if (saveSnapshotBtn) saveSnapshotBtn.disabled = saveSnapshotBtn.getAttribute("aria-busy") === "true";
  updateContextDraftState("snapshot", snapshotDialogBody);
}

function renderMainContextDialog(job, context) {
  if (!dialog || !contextDialogBody || !contextDialogTitle) return;
  editingJobId = job.id;
  contextDialogTitle.textContent = `Edit Context`;
  const draftKey = scopeDraftKey("main", job.id);
  contextEditorBaselines.set(draftKey, { context: job.session_context || context || {}, tips: job?.settings?.target_language_tips || "" });
  const currentDraft = contextEditorDrafts.has(draftKey)
    ? contextEditorDrafts.get(draftKey)
    : normalizeContextInput(context || {});
  const currentLanguageTips = contextLanguageTipsDrafts.has(job.id)
    ? contextLanguageTipsDrafts.get(job.id)
    : String(job?.settings?.target_language_tips || "");
  contextDialogBody.innerHTML = renderContextEditor("main", currentDraft, { targetLanguageTips: currentLanguageTips });
  window.ContextEditorSections?.enhance(contextDialogBody, "main");
  renderLanguageTipsHistoryMenu(LANGUAGE_TIPS_TARGET_MAIN, contextDialogBody);
  updateContextDraftState("main", contextDialogBody);
}

function reviewActionMeta(currentText, originalText) {
  const current = String(currentText ?? "");
  const original = String(originalText ?? "");
  if (current === original) {
    return {
      label: "Mark Resolved",
      mode: "resolve",
      title: "Keep the current text and mark this line as resolved manually.",
    };
  }
  if (!current.trim()) {
    return {
      label: "Remove Subtitle",
      mode: "remove",
      title: "Blank this subtitle line and mark the removal as manual.",
    };
  }
  return {
    label: "Save Line",
    mode: "save",
    title: "Save the edited translation and mark this line as manually fixed.",
  };
}

function syncReviewActionState(position) {
  const field = reviewDialogBody.querySelector(`[data-review-input="${position}"]`);
  const actionButton = reviewDialogBody.querySelector(`[data-review-apply="${position}"]`);
  if (!field || !actionButton) return;
  const meta = reviewActionMeta(field.value, field.dataset.original || "");
  actionButton.textContent = meta.label;
  actionButton.dataset.reviewMode = meta.mode;
  actionButton.title = meta.title;
}

function renderReviewDialog(job, filter = "all") {
  if (!job || !reviewDialogTitle || !reviewDialogBody) return;
  const issues = Array.isArray(job.validation_issues) ? job.validation_issues : [];
  const pendingRetranslations = new Map(
    (Array.isArray(job.pending_retranslations) ? job.pending_retranslations : []).map(item => [Number(item.position), item]),
  );
  const filteredIssues = filterIssues(issues, filter);
  const counts = {
    all: issues.length,
    suspect: issues.filter(issue => issue.status === "suspect").length,
    fixed: issues.filter(issue => issue.status === "auto_fixed" || issue.status === "manual_fixed").length,
    error: issues.filter(issue => issue.status === "error").length,
  };
  reviewDialogTitle.textContent = `${job.display_title || job.title || job.display_filename || job.filename || "Job"} Review`;
  reviewDialogBody.innerHTML = `
    <div class="review-workspace-cta">
      <div>
        <div class="mini-eyebrow">Better Workflow</div>
        <strong>Use the Review Workspace for table view, faster navigation, and batch-card editing.</strong>
      </div>
      <a class="review-workspace-link" href="${reviewWorkspaceUrl(job.id)}">Open Workspace</a>
    </div>
    <div class="review-filter-row">
      ${["all", "suspect", "fixed", "error"].map(name => `
        <button
          type="button"
          class="review-filter ${name === filter ? "is-active" : ""}"
          data-review-filter="${escapeHtml(name)}"
        >
          ${escapeHtml(name === "all" ? "All" : name.charAt(0).toUpperCase() + name.slice(1))} (${escapeHtml(String(counts[name]))})
        </button>
      `).join("")}
    </div>
    ${filteredIssues.length ? `
      <div class="review-list">
        ${filteredIssues.map(issue => {
          const position = Number(issue.position || 0);
          const textId = `review-line-${job.id}-${position}`;
          const draftKey = `${job.id}:${position}`;
          const instructionDraftKey = reviewInstructionKey(job.id, position);
          const originalText = issue.translated_text || "";
          const currentText = reviewDrafts.has(draftKey) ? reviewDrafts.get(draftKey) : originalText;
          const pendingRetranslation = pendingRetranslations.get(position);
          const currentInstruction = reviewInstructionDrafts.has(instructionDraftKey)
            ? reviewInstructionDrafts.get(instructionDraftKey)
            : (pendingRetranslation?.extra_instruction || "");
          const actionMeta = reviewActionMeta(currentText, originalText);
          const hasBatchCard = Boolean(issue.batch_index && deriveBatchInfo(job, issue.batch_index));
          const queueMode = job.status === "processing" || job.status === "queued";
          const retranslateLabel = pendingRetranslation
            ? "Update Queued Retranslate"
            : (queueMode ? "Queue Retranslate" : "Retranslate");
          const retranslateTitle = pendingRetranslation
            ? "Replace the existing queued retranslation instruction for this line."
            : (queueMode
              ? "Queue this line for retranslation. It will run at a safe batch boundary."
              : "Run a fresh retranslation for this line now, using the optional instruction below.");
          return `
            <article class="review-item ${escapeHtml(issue.status || "suspect")}">
              <div class="issue-entry-head">
                <span class="log-badge ${escapeHtml(issue.status || "suspect")}">${escapeHtml(issue.status || "suspect")}</span>
                <span class="log-batch">Line ${escapeHtml(String(position + 1))}</span>
                ${hasBatchIndex(issue.batch_index) ? `<span class="log-time">Batch ${escapeHtml(String(issue.batch_index))}</span>` : ""}
                ${pendingRetranslation ? `<span class="log-badge info">queued</span>` : ""}
              </div>
              <div class="review-source"><strong>Source</strong><p>${escapeHtml(issue.source_text || "")}</p></div>
              <label class="review-edit">
                <strong>Translation</strong>
                <textarea
                  id="${escapeHtml(textId)}"
                  data-review-input="${escapeHtml(String(position))}"
                  data-original="${escapeHtml(originalText)}"
                  data-review-editable="true"
                >${escapeHtml(currentText)}</textarea>
              </label>
              <label class="review-instruction">
                <strong>Retranslate Instruction</strong>
                <input
                  type="text"
                  value="${escapeHtml(currentInstruction)}"
                  placeholder="Optional instruction for this line only"
                  data-review-instruction="${escapeHtml(String(position))}"
                  data-review-editable="true"
                />
              </label>
              ${(issue.notes || []).length ? `<div class="issue-notes">${(issue.notes || []).map(note => `<div>${escapeHtml(note)}</div>`).join("")}</div>` : ""}
              <div class="review-actions">
                <button
                  type="button"
                  class="ghost"
                  data-review-snapshot="${escapeHtml(String(issue.batch_index || ""))}"
                  title="${escapeHtml(
                    hasBatchCard
                      ? "Open the batch card for these lines. If no snapshot exists yet, you can generate and save one here."
                      : "No batch card is available for this line."
                  )}"
                  ${hasBatchCard ? "" : "disabled"}
                >
                  Batch Card
                </button>
                <button
                  type="button"
                  class="ghost"
                  data-review-retranslate="${escapeHtml(String(position))}"
                  title="${escapeHtml(retranslateTitle)}"
                >
                  ${escapeHtml(retranslateLabel)}
                </button>
                <button
                  type="button"
                  data-review-apply="${escapeHtml(String(position))}"
                  data-review-mode="${escapeHtml(actionMeta.mode)}"
                  title="${escapeHtml(actionMeta.title)}"
                >
                  ${escapeHtml(actionMeta.label)}
                </button>
                <button
                  type="button"
                  class="ghost"
                  data-review-remove="${escapeHtml(String(position))}"
                  title="Blank this subtitle line and mark the removal as manual."
                >
                  Remove Subtitle
                </button>
              </div>
            </article>
          `;
        }).join("")}
      </div>
    ` : `<p class="job-meta">No lines in this filter.</p>`}
  `;
}

async function fetchFullJob(jobId, signal = undefined) {
  const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, { signal });
  if (!response.ok) throw new Error(`Could not load job details (${response.status}).`);
  const job = await response.json();
  fullJobsById.set(jobId, job);
  return job;
}

async function fetchReviewJob(jobId, signal = undefined) {
  const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}?view=review`, { signal });
  if (!response.ok) throw new Error(`Could not load review data (${response.status}).`);
  const job = await response.json();
  reviewJobsById.set(jobId, job);
  return job;
}

function mergeJobDetail(summary, detail) {
  if (!detail) return summary;
  const merged = {
    ...detail,
    ...summary,
    settings: { ...(detail.settings || {}), ...(summary.settings || {}) },
  };
  for (const field of [
    "original_lines",
    "translated_lines",
    "logs",
    "validation_issues",
    "pending_retranslations",
    "visual_frames",
    "visual_observations",
    "visual_scene_contexts",
    "batch_context_snapshots",
    "reference_tracks",
  ]) {
    if (Array.isArray(detail[field])) merged[field] = detail[field];
  }
  return merged;
}

async function fetchJobs({ force = false, periodic = false } = {}) {
  if (jobsFetchInFlight && periodic) return;
  const sequence = ++jobsFetchSequence;
  jobsFetchController?.abort();
  const controller = new AbortController();
  jobsFetchController = controller;
  let timedOut = false;
  const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 12000);
  jobsFetchInFlight = true;
  if (force) setJobsSyncStatus("Syncing…", "syncing");
  try {
    const response = await fetch("/api/jobs?view=summary", { signal: controller.signal });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const payload = await response.text();
    if (sequence !== jobsFetchSequence) return;
    const changed = payload !== lastJobsPayload;
    if (!changed && !force) {
      const recovered = jobsConnectionFailed;
      jobsConnectionFailed = false;
      setJobsSyncStatus("Live", "live");
      if (recovered) setFormReloadStatus("Connection restored", "Saved jobs and live progress are current again.", "info");
      return;
    }

    let jobs = JSON.parse(payload);
    for (const job of jobs) {
      if (!("model_activity_logs" in job) && !("latest_log" in job)) continue;
      const activityLogs = Array.isArray(job.model_activity_logs) ? job.model_activity_logs : [];
      const latestLogs = job.latest_log ? [...activityLogs, job.latest_log] : activityLogs;
      const seenLogs = new Set();
      job.logs = latestLogs.filter(entry => {
        const key = `${entry?.timestamp || ""}|${entry?.batch_index ?? ""}|${entry?.message || ""}`;
        if (seenLogs.has(key)) return false;
        seenLogs.add(key);
        return true;
      }).sort((a, b) => Date.parse(String(a?.timestamp || "")) - Date.parse(String(b?.timestamp || "")));
    }

    const detailIds = new Set([
      window.modernSelectedJobId,
      editingJobId,
      openLogJobId,
      openReviewJobId,
      openSnapshotJobId,
    ].filter(Boolean));
    const detailEntries = await Promise.all([...detailIds].map(async id => {
      try {
        const summary = jobs.find(job => job.id === id);
        if (!summary) {
          fullJobsById.delete(id);
          reviewJobsById.delete(id);
          return [id, null];
        }
        const terminal = ["completed", "failed", "cancelled"].includes(summary.status);
        if (id === openReviewJobId && id !== openLogJobId && id !== editingJobId) {
          return [id, await fetchReviewJob(id, controller.signal)];
        }
        const cached = fullJobsById.get(id);
        if (cached && (terminal || id === openSnapshotJobId || id === editingJobId)) {
          return [id, cached];
        }
        return [id, await fetchFullJob(id, controller.signal)];
      } catch (error) {
        if (error?.name === "AbortError") throw error;
        return [id, reviewJobsById.get(id) || fullJobsById.get(id) || null];
      }
    }));
    if (sequence !== jobsFetchSequence) return;
    const detailsById = new Map(detailEntries.filter(([, job]) => Boolean(job)));
    jobs = jobs.map(job => mergeJobDetail(job, detailsById.get(job.id)));
    for (const id of detailsById.keys()) {
      const merged = jobs.find(job => job.id === id);
      if (merged) detailsById.set(id, merged);
    }
    currentJobs = jobs;
    lastJobsPayload = payload;

    jobsById.clear();
    for (const job of jobs) jobsById.set(job.id, job);
    for (const job of jobs) learnModelCallDurations(job);
    const models = jobs.map(job => job?.settings?.model).filter(Boolean);
    if (modelInput?.value) models.unshift(modelInput.value);
    writeModelHistory(models);
    renderJobs(jobs);
    window.dispatchEvent(new CustomEvent("subtitle-studio:jobs-updated", { detail: jobs }));

    if (editingJobId) {
      const openJob = detailsById.get(editingJobId);
      if (openJob) {
        const activeContextEditor = dialog?.open
          ? dialog.querySelector("input:focus, textarea:focus, select:focus")
          : null;
        if (!activeContextEditor) renderMainContextDialog(openJob, openJob.session_context || {});
        if (!dialog?.open) dialog?.showModal();
      } else if (!jobs.some(job => job.id === editingJobId) && dialog?.open) {
        dialog.close();
        editingJobId = null;
      }
    }
    if (openLogJobId) {
      const openJob = detailsById.get(openLogJobId);
      if (openJob) {
        const activeLogControl = logDialog?.open
          ? logDialog.querySelector("button:focus, input:focus, textarea:focus, select:focus")
          : null;
        if (!activeLogControl) renderLogDialog(openJob, { preserveScroll: true });
        if (!logDialog?.open) logDialog?.showModal();
      } else if (!jobs.some(job => job.id === openLogJobId) && logDialog?.open) {
        logDialog.close();
        openLogJobId = null;
      }
    }
    if (openReviewJobId) {
      const openJob = detailsById.get(openReviewJobId);
      if (openJob) {
        const activeReviewInput = reviewDialog?.open
          ? reviewDialog.querySelector("[data-review-editable]:focus")
          : null;
        if (!activeReviewInput) renderReviewDialog(openJob, openReviewFilter);
        if (!reviewDialog?.open) reviewDialog?.showModal();
      } else if (!jobs.some(job => job.id === openReviewJobId) && reviewDialog?.open) {
        reviewDialog.close();
        openReviewJobId = null;
        openReviewFilter = "all";
      }
    }
    if (openSnapshotJobId && openSnapshotBatchIndex !== null) {
      const openJob = detailsById.get(openSnapshotJobId);
      if (openJob) {
        const snapshotInfo = deriveBatchInfo(openJob, openSnapshotBatchIndex);
        if (!snapshotInfo) {
          openSnapshotJobId = null;
          openSnapshotBatchIndex = null;
          if (snapshotDialog?.open) snapshotDialog.close();
          saveConsoleUiState();
        } else {
          const activeSnapshotEditor = snapshotDialog?.open
            ? snapshotDialog.querySelector("input:focus, textarea:focus, select:focus")
            : null;
          if (!activeSnapshotEditor) renderSnapshotDialog(openJob, openSnapshotBatchIndex);
          if (!snapshotDialog?.open) snapshotDialog?.showModal();
        }
      } else if (!jobs.some(job => job.id === openSnapshotJobId) && snapshotDialog?.open) {
        snapshotDialog.close();
        openSnapshotJobId = null;
        openSnapshotBatchIndex = null;
      }
    }
    if (consoleUiRestorePending) requestAnimationFrame(() => restoreConsoleScrollState());
    const recovered = jobsConnectionFailed;
    jobsConnectionFailed = false;
    setJobsSyncStatus("Live", "live");
    if (recovered) setFormReloadStatus("Connection restored", "Saved jobs and live progress are current again.", "info");
  } catch (error) {
    if ((error?.name === "AbortError" && !timedOut) || sequence !== jobsFetchSequence) return;
    setJobsSyncStatus("Offline · retrying", "error");
    if (!jobsConnectionFailed) {
      setFormReloadStatus("Connection interrupted", "The console is keeping its current state and will retry automatically.", "warn");
    }
    jobsConnectionFailed = true;
  } finally {
    window.clearTimeout(timeout);
    if (jobsFetchController === controller) {
      jobsFetchController = null;
      jobsFetchInFlight = false;
    }
  }
}

async function fetchModelList() {
  if (loadModelsBtn.disabled) return;
  saveSettings();
  const settings = collectSettingsPayload();
  const originalLabel = loadModelsBtn.textContent;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30000);
  const settingsChanged = () => {
    const current = collectSettingsPayload();
    return current.base_url !== settings.base_url || current.api_key !== settings.api_key;
  };
  loadModelsBtn.disabled = true;
  loadModelsBtn.setAttribute("aria-busy", "true");
  loadModelsBtn.textContent = "Loading…";
  setModelListStatus("Loading models...", true);
  try {
    const response = await fetch("/api/model/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not load models."));
    const data = await response.json();
    if (settingsChanged()) {
      setModelListStatus("Connection settings changed. Load models again.", false);
      return;
    }
    if (!data.ok) throw new Error(data.message || "Could not load models.");
    remoteModelOptions = Array.isArray(data.models) ? data.models.filter(Boolean) : [];
    renderModelHistory();
    renderModelSelect();
    setModelListStatus(data.message || (remoteModelOptions.length ? "Models loaded." : "No models available at this endpoint."), true);
  } catch (error) {
    setModelListStatus(settingsChanged()
      ? "Connection settings changed. Load models again."
      : error?.name === "AbortError" ? "Loading models timed out. Check the server and try again."
      : error?.message || "Could not load models.", false);
  } finally {
    window.clearTimeout(timeout);
    loadModelsBtn.disabled = false;
    loadModelsBtn.removeAttribute("aria-busy");
    loadModelsBtn.textContent = originalLabel;
  }
}

async function createJob(event) {
  event.preventDefault();
  if (createJobInFlight) return;
  saveSettings();
  const referenceTracks = collectReferenceTracks();
  if (referenceTracks === null) return;
  const data = new FormData();
  const file = fileInput.files[0];
  if (!file) {
    selectedFile.textContent = "Choose a source .srt before starting.";
    selectedFile.dataset.tone = "error";
    dropZone?.scrollIntoView({ block: "center", behavior: "smooth" });
    window.setTimeout(() => fileInput.focus({ preventScroll: true }), 250);
    return;
  }
  delete selectedFile.dataset.tone;
  const videoFile = videoFileInput?.files && videoFileInput.files[0];
  const localVideoPath = localVideoPathInput?.value.trim() || "";
  const reusableVideoJobId = reusableVideoSource?.jobId || "";
  const reusableVisualContextJobId = (
    reusableVisualContextSource?.jobId
    && reuseVisualContextInput?.checked
    && visualSceneContextInput?.checked
  ) ? reusableVisualContextSource.jobId : "";
  const visionEnabled = Boolean(
    adaptiveVisionInput?.checked || visualSceneContextInput?.checked
  );
  if (visionEnabled && !videoFile && !localVideoPath && !reusableVideoJobId) {
    alert("Select a source video or turn off the visual features.");
    return;
  }
  const submitButton = form.querySelector('button[type="submit"]');
  const originalSubmitMarkup = submitButton?.innerHTML || "";
  const submitLabel = submitButton?.querySelector("span");
  const submitDetail = submitButton?.querySelector("small");
  createJobInFlight = true;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    if (submitLabel) submitLabel.textContent = "Creating Job…";
    if (submitDetail) submitDetail.textContent = "Preparing the translation workspace";
  }
  if (reusableVisualContextJobId) {
    setFormReloadStatus(
      "Reusing completed visual analysis...",
      `${reusableVisualContextSource.count} scene guides will be carried into the clean restart; translation begins from line 1.`,
    );
  } else if (visionEnabled && videoFile) {
    setFormReloadStatus(
      "Uploading source video...",
      `${formatFileSize(videoFile.size)} must be transferred into the local job workspace before visual analysis begins.`,
    );
  }
  data.append("file", file);
  if (visionEnabled && localVideoPath) {
    data.append("local_video_path", localVideoPath);
  } else if (visionEnabled && videoFile) {
    data.append("video_file", videoFile);
  } else if (visionEnabled && reusableVideoJobId) {
    data.append("reuse_video_job_id", reusableVideoJobId);
  }
  if (reusableVisualContextJobId) {
    data.append("reuse_visual_context_job_id", reusableVisualContextJobId);
  }
  for (const track of referenceTracks) {
    data.append("reference_languages", track.language);
    data.append("reference_files", track.file);
  }
  const payload = collectSettingsPayload();
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === "boolean") {
      data.append(key, value ? "true" : "false");
    } else if (value !== undefined && value !== null) {
      data.append(key, value);
    }
  }

  try {
    const response = await postFormDataWithProgress("/api/jobs", data, (loaded, total) => {
      if (!submitButton || !videoFile) return;
      const percent = Math.min(100, Math.round((loaded / total) * 100));
      if (submitLabel) submitLabel.textContent = percent < 100 ? `Uploading ${percent}%` : "Creating Job…";
      if (submitDetail) submitDetail.textContent = percent < 100 ? "Copying the source video" : "Preparing the translation workspace";
    });
    if (!response.ok) {
      const detail = await responseErrorDetail(response, "Could not create job.");
      setFormReloadStatus("Job was not created.", detail, "warn");
      alert(detail);
      return;
    }
    const created = await response.json();
    rememberLanguageTip(payload.target_language_tips);
    rememberModel(document.getElementById("model")?.value);
    form.reset();
    reusableVideoSource = null;
    reusableVisualContextSource = null;
    reusableVisualContextVideoChanged = false;
    loadSettings();
    clearFormReloadStatus();
    updateSelectedFileLabel();
    updateSelectedTranslatedFileLabel();
    updateSelectedVideoFileLabel();
    resetReferenceTrackRows();
    await fetchJobs();
    if (created.job_id) await window.openModernJob?.(created.job_id, "overview");
  } catch (error) {
    const detail = error?.message || "Could not create job.";
    setFormReloadStatus("Job was not created.", detail, "warn");
    alert(detail);
  } finally {
    createJobInFlight = false;
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
      submitButton.innerHTML = originalSubmitMarkup;
    }
  }
}

async function createReviewJob() {
  if (createJobInFlight) return;
  saveSettings();
  const referenceTracks = collectReferenceTracks();
  if (referenceTracks === null) return;
  const sourceFile = fileInput.files[0];
  const translatedFile = translatedFileInput.files[0];
  if (!sourceFile || !translatedFile) {
    alert("Select both source and translated .srt files.");
    return;
  }
  const data = new FormData();
  data.append("source_file", sourceFile);
  data.append("translated_file", translatedFile);
  for (const track of referenceTracks) {
    data.append("reference_languages", track.language);
    data.append("reference_files", track.file);
  }
  const payload = collectSettingsPayload();
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === "boolean") {
      data.append(key, value ? "true" : "false");
    } else if (value !== undefined && value !== null) {
      data.append(key, value);
    }
  }

  createJobInFlight = true;
  const originalLabel = reviewExistingBtn.textContent;
  reviewExistingBtn.disabled = true;
  reviewExistingBtn.setAttribute("aria-busy", "true");
  reviewExistingBtn.textContent = "Creating review…";
  try {
    const response = await fetch("/api/jobs/review", {
      method: "POST",
      body: data,
    });
    if (!response.ok) {
      const detail = await responseErrorDetail(response, "Could not create validation review job.");
      setFormReloadStatus("Review was not created.", detail, "warn");
      alert(detail);
      return;
    }
    const created = await response.json();
    rememberLanguageTip(payload.target_language_tips);
    rememberModel(document.getElementById("model")?.value);
    clearFormReloadStatus();
    await fetchJobs();
    if (created.job_id) await window.openModernJob?.(created.job_id, "subtitles");
  } catch (error) {
    const detail = error?.message || "Could not create validation review job.";
    setFormReloadStatus("Review was not created.", detail, "warn");
    alert(detail);
  } finally {
    createJobInFlight = false;
    reviewExistingBtn.disabled = false;
    reviewExistingBtn.removeAttribute("aria-busy");
    reviewExistingBtn.textContent = originalLabel;
  }
}

async function testConnection() {
  if (testConnectionBtn.disabled) return;
  saveSettings();
  rememberModel(modelInput?.value);
  const payload = collectSettingsPayload();
  const originalLabel = testConnectionBtn.textContent;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30000);
  testConnectionBtn.disabled = true;
  testConnectionBtn.setAttribute("aria-busy", "true");
  testConnectionBtn.textContent = "Testing…";
  connectionTestResult.textContent = "Testing model connection…";
  connectionTestResult.dataset.tone = "pending";
  connectionTestResult.style.color = "var(--muted)";
  try {
    const response = await fetch("/api/model/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not test this connection."));
    const data = await response.json();
    const current = collectSettingsPayload();
    if (["base_url", "model", "api_key"].some(key => current[key] !== payload[key])) {
      connectionTestResult.textContent = "Connection settings changed. Test the current settings again.";
      connectionTestResult.dataset.tone = "pending";
      connectionTestResult.style.color = "var(--muted)";
      return;
    }
    connectionTestResult.textContent = data.message || (data.ok ? "Connection OK" : "Connection failed");
    connectionTestResult.dataset.tone = data.ok ? "success" : "error";
    connectionTestResult.style.color = data.ok ? "var(--ok)" : "var(--danger)";
  } catch (error) {
    connectionTestResult.dataset.tone = "error";
    connectionTestResult.textContent = error?.name === "AbortError"
      ? "Connection test timed out. Check the endpoint and try again."
      : error?.message || "Could not reach the subtitle server.";
    connectionTestResult.style.color = "var(--danger)";
  } finally {
    window.clearTimeout(timeout);
    testConnectionBtn.disabled = false;
    testConnectionBtn.removeAttribute("aria-busy");
    testConnectionBtn.textContent = originalLabel;
  }
}

function setInputFile(input, file) {
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
}

function createSrtFile(filename, content) {
  return new File([content], filename || "subtitle.srt", {
    type: "application/x-subrip;charset=utf-8",
  });
}

function applyReloadSettings(payload) {
  const settings = payload?.settings || {};
  const values = {
    ...settings,
    title: payload?.title ?? settings.title ?? "",
  };
  for (const element of form.elements) {
    if (!element.id || element.type === "file" || element.tagName === "BUTTON" || element.dataset.transient === "true") continue;
    if (!(element.id in values)) continue;
    const value = values[element.id];
    if (element.type === "checkbox") {
      element.checked = Boolean(value);
    } else {
      element.value = value ?? "";
    }
  }
  updateVisionControls();
  rememberModel(values.model);
  saveSettings();
  renderModelHistory();
  renderModelSelect();
  scheduleConsoleUiSave();
}

function resetJobFormFiles() {
  if (form) form.reset();
  reusableVideoSource = null;
  reusableVisualContextSource = null;
  reusableVisualContextVideoChanged = false;
  updateReusableVisualContextOption();
  resetReferenceTrackRows();
  sourceSubtitleTextStats = null;
}

async function reloadJobIntoForm(jobId) {
  const response = await fetch(`/api/jobs/${jobId}/reload`);
  if (!response.ok) {
    alert(await responseErrorDetail(response, "Could not reload this job into the form."));
    return;
  }
  const payload = await response.json();
  const warnings = Array.isArray(payload.warnings) ? [...payload.warnings] : [];

  resetJobFormFiles();
  applyReloadSettings(payload);

  if (payload?.source_file?.content) {
    setInputFile(fileInput, createSrtFile(payload.source_file.filename, payload.source_file.content));
  }
  if (payload.job_kind === "review" && payload?.translated_file?.content) {
    setInputFile(
      translatedFileInput,
      createSrtFile(payload.translated_file.filename, payload.translated_file.content),
    );
  }
  for (const reference of Array.isArray(payload.reference_files) ? payload.reference_files : []) {
    const row = addReferenceTrackRow(reference.language || "");
    if (row) {
      attachReferenceFileToRow(row, createSrtFile(reference.filename, reference.content || ""));
    }
  }
  if (payload?.video_file?.available) {
    reusableVideoSource = {
      jobId: payload.job_id,
      filename: payload.video_file.filename || "Stored source video",
    };
  }
  if (payload?.visual_context_available && Number(payload.visual_context_count) > 0) {
    reusableVisualContextSource = {
      jobId: payload.job_id,
      count: Number(payload.visual_context_count),
    };
    reusableVisualContextVideoChanged = false;
    if (reuseVisualContextInput) reuseVisualContextInput.checked = true;
    updateReusableVisualContextOption();
  }

  updateSelectedFileLabel();
  updateSelectedTranslatedFileLabel();
  updateSelectedVideoFileLabel();
  renderReferenceTrackEmptyState();
  await refreshInitialCardEstimate();
  setConsoleTab("runtime");
  window.scrollTo({ top: 0, behavior: "smooth" });

  const modeLabel = payload.job_kind === "review" ? "review setup" : "translation setup";
  const visualReuseDetail = reusableVisualContextSource
    ? ` ${reusableVisualContextSource.count} completed visual scene guides will be reused.`
    : "";
  const detail = warnings.length
    ? `${modeLabel} restored.${visualReuseDetail} ${warnings.join(" ")}`
    : `${modeLabel} restored with the original settings and files.${visualReuseDetail} Adjust anything you want, then start a new run from line 1.`;
  setFormReloadStatus(
    payload.job_kind === "review" ? "Review job loaded back into the console." : "Job loaded back into the console.",
    detail,
    warnings.length ? "warn" : "info",
  );
  window.setModernView?.("setup");
}

function handleDroppedFiles(files, targetInput = fileInput) {
  if (!files || !files.length) return;
  const file = files[0];
  if (targetInput === videoFileInput) {
    const extension = String(file.name || "").toLowerCase().split(".").pop();
    const isVideo = String(file.type || "").startsWith("video/") || VIDEO_FILE_EXTENSIONS.has(extension);
    if (!isVideo) {
      alert("Drop a supported video file: MP4, MKV, WebM, MOV, AVI, M4V, or TS.");
      return;
    }
    setInputFile(targetInput, file);
    acceptSelectedVideo();
    return;
  }
  if (!file.name.toLowerCase().endsWith(".srt")) {
    alert("Only .srt files are supported.");
    return;
  }
  setInputFile(targetInput, file);
  if (targetInput === translatedFileInput) {
    updateSelectedTranslatedFileLabel();
    return;
  }
  if (targetInput === fileInput) {
    acceptSelectedSourceFile();
    return;
  }
  const row = targetInput.closest(".reference-track-row");
  if (row) {
    updateReferenceTrackLabel(row);
  }
}

function bindDropZone(zone, targetInput) {
  if (!zone) return;
  zone.addEventListener("dragenter", (event) => {
    event.preventDefault();
    event.stopPropagation();
    zone.classList.add("dragover");
  });
  zone.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.stopPropagation();
    zone.classList.add("dragover");
  });
  zone.addEventListener("dragleave", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!zone.contains(event.relatedTarget)) {
      zone.classList.remove("dragover");
    }
  });
  zone.addEventListener("drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
    zone.classList.remove("dragover");
    handleDroppedFiles(event.dataTransfer.files, targetInput);
  });
}

function bindReferenceTrackCard(zone) {
  if (!zone) return;
  zone.addEventListener("dragenter", (event) => {
    if (event.target.closest(".reference-track-row")) return;
    event.preventDefault();
    zone.classList.add("dragover");
  });
  zone.addEventListener("dragover", (event) => {
    if (event.target.closest(".reference-track-row")) return;
    event.preventDefault();
    zone.classList.add("dragover");
  });
  zone.addEventListener("dragleave", (event) => {
    event.preventDefault();
    if (!zone.contains(event.relatedTarget)) {
      zone.classList.remove("dragover");
    }
  });
  zone.addEventListener("drop", (event) => {
    if (event.target.closest(".reference-track-row")) return;
    event.preventDefault();
    zone.classList.remove("dragover");
    addReferenceTracksFromFiles(event.dataTransfer.files);
  });
}

async function performAction(action, jobId, filter = "all", trigger = null) {
  openModernJobMenuId = "";
  openModernInspectorMenu = "";
  if (action === "open-workspace") {
    saveConsoleScrollState();
    if (typeof window.openModernWorkspace === "function") {
      window.openModernWorkspace(jobId, filter || "all");
    } else {
      window.location.href = reviewWorkspaceUrl(jobId, filter || "all");
    }
    return;
  }

  const job = jobsById.get(jobId) || currentJobs.find(item => item.id === jobId) || null;
  if (action === "delete-job") {
    const confirmed = await requestConfirmation({
      title: "Delete this job?",
      message: `“${job?.display_title || job?.title || job?.display_filename || job?.filename || "This job"}” and its saved review data will be permanently removed. Download anything you need first.`,
      confirmLabel: "Delete Job",
    });
    if (!confirmed) return;
  } else if (action === "stop") {
    const confirmed = await requestConfirmation({
      title: "Stop this job?",
      message: "The current run will stop. Any translations already produced remain available for review.",
      confirmLabel: "Stop Job",
      tone: "warning",
    });
    if (!confirmed) return;
  }

  const pendingKey = `${jobId}:${action === "resume-defaults" ? "resume" : action}`;
  if (pendingJobActions.has(pendingKey)) return;
  pendingJobActions.add(pendingKey);
  if (trigger) {
    trigger.disabled = true;
    trigger.setAttribute("aria-busy", "true");
  }

  try {
    if (action === "delete-job") {
      const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not delete job."));
      fullJobsById.delete(jobId);
      showConsoleToast("Job deleted.", "success");
      await fetchJobs({ force: true });
      return;
    }

    if (action === "review-lines") {
      const fullJob = await fetchReviewJob(jobId);
      openReviewJobId = jobId;
      openReviewFilter = filter || "all";
      renderReviewDialog(fullJob, openReviewFilter);
      reviewDialog.showModal();
      return;
    }

    if (action === "logs") {
      const fullJob = await fetchFullJob(jobId);
      openLogJobId = jobId;
      renderLogDialog(fullJob, { restoreReading: true });
      logDialog.showModal();
      return;
    }

    if (action === "edit") {
      const fullJob = await fetchFullJob(jobId);
      renderMainContextDialog(fullJob, fullJob.session_context || {});
      dialog.showModal();
      return;
    }

    if (action === "download") {
      const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/download`);
      if (!response.ok) throw new Error(await responseErrorDetail(response, "Translated subtitle is not available."));
      const data = await response.json();
      const blob = new Blob([data.content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = data.filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      return;
    }

    if (action === "reload-job") {
      await reloadJobIntoForm(jobId);
      return;
    }

    let response;
    if (action === "resume" || action === "resume-defaults") {
      const adoptDefaults = action === "resume-defaults" || !document.body.classList.contains("modern-ui");
      response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/resume`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runtime_settings: adoptDefaults ? collectRuntimeOverridePayload() : {} }),
      });
    } else {
      response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/${encodeURIComponent(action)}`, { method: "POST" });
    }
    if (!response.ok) throw new Error(await responseErrorDetail(response, `Could not ${action} this job.`));
    if (action === "resume-defaults") {
      fullJobsById.delete(jobId);
      window.dispatchEvent(new CustomEvent("subtitle-studio:job-settings-updated", { detail: { jobId } }));
    }
    const successMessages = {
      pause: "Pause requested.",
      resume: "Resume requested.",
      "resume-defaults": "Resume requested with current prompt defaults.",
      stop: "Stop requested.",
    };
    if (successMessages[action]) showConsoleToast(successMessages[action], "success");
    await fetchJobs({ force: true });
  } catch (error) {
    showConsoleToast(error?.message || "The job action could not be completed.", "error");
    setJobsSyncStatus("Action failed", "error");
  } finally {
    pendingJobActions.delete(pendingKey);
    if (trigger?.isConnected) {
      trigger.disabled = false;
      trigger.removeAttribute("aria-busy");
    }
  }
}

async function saveReviewedLine(position, resolutionMode = "save") {
  const jobId = openReviewJobId;
  if (!jobId) return;
  const field = reviewDialogBody.querySelector(`[data-review-input="${position}"]`);
  const pendingKey = `review-line:${jobId}:${position}`;
  if (!field || pendingJobActions.has(pendingKey)) return;
  const text = field.value;
  reviewDrafts.set(`${jobId}:${position}`, text);
  pendingJobActions.add(pendingKey);
  try {
    const response = await fetch(`/api/jobs/${jobId}/lines/${position}?view=review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, resolution_mode: resolutionMode }),
    });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not update subtitle line."));
    const job = await response.json();
    reviewJobsById.set(jobId, job);
    fullJobsById.delete(jobId);
    if (reviewDrafts.get(`${jobId}:${position}`) === text) reviewDrafts.delete(`${jobId}:${position}`);
    if (openReviewJobId === jobId && reviewDialog.open) renderReviewDialog(job, openReviewFilter);
    await fetchJobs({ force: true });
  } catch (error) {
    showConsoleToast(error?.message || "Could not update subtitle line.", "error");
  } finally {
    pendingJobActions.delete(pendingKey);
  }
}

async function requestLineRetranslation(position) {
  const jobId = openReviewJobId;
  if (!jobId) return;
  const pendingKey = `review-line:${jobId}:${position}`;
  if (pendingJobActions.has(pendingKey)) return;
  const instructionField = reviewDialogBody.querySelector(`[data-review-instruction="${position}"]`);
  const extraInstruction = instructionField ? instructionField.value : "";
  const draftKey = reviewInstructionKey(jobId, position);
  reviewInstructionDrafts.set(draftKey, extraInstruction);
  pendingJobActions.add(pendingKey);
  try {
    const response = await fetch(`/api/jobs/${jobId}/lines/${position}/retranslate?view=review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ extra_instruction: extraInstruction }),
    });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not retranslate subtitle line."));
    const data = await response.json();
    const job = data.job;
    reviewJobsById.set(jobId, job);
    fullJobsById.delete(jobId);
    if (reviewInstructionDrafts.get(draftKey) === extraInstruction) reviewInstructionDrafts.delete(draftKey);
    if (openReviewJobId === jobId && reviewDialog.open) renderReviewDialog(job, openReviewFilter);
    await fetchJobs({ force: true });
  } catch (error) {
    showConsoleToast(error?.message || "Could not retranslate subtitle line.", "error");
  } finally {
    pendingJobActions.delete(pendingKey);
  }
}

// Embedded editors invalidate terminal-job details as well as live summaries.
window.refreshJobDetails = async function (jobId) {
  fullJobsById.delete(jobId);
  reviewJobsById.delete(jobId);
  await fetchJobs({ force: true });
};

async function saveSnapshotContext() {
  if (!openSnapshotJobId || openSnapshotBatchIndex === null) return;
  const jobId = openSnapshotJobId;
  const batchIndex = openSnapshotBatchIndex;
  const payload = normalizeContextInput(readContextEditor("snapshot", snapshotDialogBody));
  saveSnapshotBtn.disabled = true;
  saveSnapshotBtn.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(`/api/jobs/${jobId}/batch-context/${batchIndex}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_context: payload }),
    });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not update batch card."));
    const job = await response.json();
    fullJobsById.set(jobId, job);
    reviewJobsById.delete(jobId);
    contextEditorDrafts.delete(snapshotDraftKey(jobId, batchIndex));
    if (openSnapshotJobId === jobId && openSnapshotBatchIndex === batchIndex) renderSnapshotDialog(job, batchIndex);
    showConsoleToast("Batch card saved.", "success");
    await fetchJobs({ force: true });
  } catch (error) {
    showConsoleToast(error?.message || "Could not update batch card.", "error");
  } finally {
    saveSnapshotBtn.disabled = false;
    saveSnapshotBtn.removeAttribute("aria-busy");
  }
}

async function generateSnapshotContext() {
  if (!openSnapshotJobId || openSnapshotBatchIndex === null) return;
  const jobId = openSnapshotJobId;
  const batchIndex = openSnapshotBatchIndex;
  generateSnapshotBtn.disabled = true;
  generateSnapshotBtn.setAttribute("aria-busy", "true");
  generateSnapshotBtn.textContent = "Generating...";
  try {
    const response = await fetch(`/api/jobs/${jobId}/batch-context/${batchIndex}/generate`, {
      method: "POST",
    });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not generate batch card."));
    const data = await response.json();
    contextEditorDrafts.set(snapshotDraftKey(jobId, batchIndex), normalizeContextInput(data.session_context));
    const jobResponse = await fetch(`/api/jobs/${jobId}`);
    if (!jobResponse.ok) throw new Error(await responseErrorDetail(jobResponse, "The card was generated, but the job could not be refreshed."));
    const job = await jobResponse.json();
    if (openSnapshotJobId === jobId && openSnapshotBatchIndex === batchIndex) renderSnapshotDialog(job, batchIndex);
    showConsoleToast("Batch card generated. Review it before saving.", "success");
  } catch (error) {
    showConsoleToast(error?.message || "Could not generate batch card.", "error");
  } finally {
    generateSnapshotBtn.disabled = false;
    generateSnapshotBtn.removeAttribute("aria-busy");
    generateSnapshotBtn.textContent = "Generate Card";
  }
}

async function clearFinishedJobs() {
  if (!clearFinishedBtn || clearFinishedBtn.dataset.busy === "true") return;
  const finishedCount = currentJobs.filter(job => ["completed", "failed", "cancelled"].includes(job.status)).length;
  if (!finishedCount) return;
  const confirmed = await requestConfirmation({
    title: `Clear ${finishedCount} finished job${finishedCount === 1 ? "" : "s"}?`,
    message: "Completed, failed, and cancelled jobs will be permanently removed together with their saved review data. Active jobs are not affected.",
    confirmLabel: "Clear Finished",
  });
  if (!confirmed) return;
  clearFinishedBtn.dataset.busy = "true";
  clearFinishedBtn.disabled = true;
  clearFinishedBtn.setAttribute("aria-busy", "true");
  clearFinishedBtn.textContent = "Clearing…";
  try {
    const response = await fetch("/api/jobs", { method: "DELETE" });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not clear finished jobs."));
    const data = await response.json();
    const removed = Math.max(0, Number(data.removed || 0));
    fullJobsById.clear();
    showConsoleToast(`${removed} finished job${removed === 1 ? "" : "s"} cleared.`, "success");
    await fetchJobs({ force: true });
  } catch (error) {
    showConsoleToast(error?.message || "Could not clear finished jobs.", "error");
  } finally {
    delete clearFinishedBtn.dataset.busy;
    clearFinishedBtn.removeAttribute("aria-busy");
    updateJobsToolbar(currentJobs, filterJobs(currentJobs));
  }
}

async function saveEditedContext() {
  if (!editingJobId) return;
  const jobId = editingJobId;
  const payload = normalizeContextInput(readContextEditor("main", contextDialogBody));
  const targetLanguageTips = readContextLanguageTips("main", contextDialogBody);
  saveContextBtn.disabled = true;
  saveContextBtn.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(`/api/jobs/${jobId}/context`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_context: payload, target_language_tips: targetLanguageTips }),
    });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not update context."));
    fullJobsById.set(jobId, await response.json());
    reviewJobsById.delete(jobId);
    rememberLanguageTip(targetLanguageTips);
    contextEditorDrafts.delete(scopeDraftKey("main", jobId));
    contextLanguageTipsDrafts.delete(jobId);
    if (editingJobId === jobId) {
      dialog.close();
      editingJobId = null;
    }
    showConsoleToast("Translation context saved.", "success");
    await fetchJobs({ force: true });
  } catch (error) {
    showConsoleToast(error?.message || "Could not update context.", "error");
  } finally {
    saveContextBtn.disabled = false;
    saveContextBtn.removeAttribute("aria-busy");
  }
}

async function generateMainContext() {
  if (!editingJobId) return;
  const jobId = editingJobId;
  generateContextBtn.disabled = true;
  generateContextBtn.setAttribute("aria-busy", "true");
  generateContextBtn.textContent = "Generating...";
  try {
    const response = await fetch(`/api/jobs/${jobId}/context/generate`, {
      method: "POST",
    });
    if (!response.ok) throw new Error(await responseErrorDetail(response, "Could not generate context card."));
    const data = await response.json();
    contextEditorDrafts.set(scopeDraftKey("main", jobId), normalizeContextInput(data.session_context));
    const jobResponse = await fetch(`/api/jobs/${jobId}`);
    if (!jobResponse.ok) throw new Error(await responseErrorDetail(jobResponse, "The card was generated, but the job could not be refreshed."));
    const job = await jobResponse.json();
    if (editingJobId === jobId) renderMainContextDialog(job, data.session_context);
    showConsoleToast("Context card generated. Review it before saving.", "success");
  } catch (error) {
    showConsoleToast(error?.message || "Could not generate context card.", "error");
  } finally {
    generateContextBtn.disabled = false;
    generateContextBtn.removeAttribute("aria-busy");
    generateContextBtn.textContent = "Generate Card";
  }
}

document.addEventListener("click", (event) => {
  if (!event.target.closest(".job-more-actions")) closeJobActionMenus();
  const tipsToggle = event.target.closest("[data-tips-history-toggle]");
  if (tipsToggle) {
    toggleLanguageTipsMenu(tipsToggle.dataset.tipsHistoryToggle || "");
    return;
  }
  const tipsApply = event.target.closest("[data-tips-history-apply]");
  if (tipsApply) {
    const target = tipsApply.dataset.tipsHistoryApply || "";
    const value = tipsApply.dataset.tipValue || "";
    setLanguageTipsInputValue(target, value);
    closeLanguageTipsMenus();
    return;
  }
  const tipsDelete = event.target.closest("[data-tips-history-delete]");
  if (tipsDelete) {
    const target = tipsDelete.dataset.tipsHistoryDelete || "";
    const value = tipsDelete.dataset.tipValue || "";
    forgetLanguageTip(value);
    const root = rootForTipsTarget(target);
    renderLanguageTipsHistoryMenu(target, root);
    const menu = root.querySelector(`[data-tips-history-menu="${target}"]`);
    const toggle = root.querySelector(`[data-tips-history-toggle="${target}"]`);
    if (menu && toggle) {
      menu.classList.add("open");
      toggle.setAttribute("aria-expanded", "true");
    }
    return;
  }
  if (!event.target.closest(".tips-history")) {
    closeLanguageTipsMenus();
  }
  const rowMenuToggle = event.target.closest("[data-modern-row-menu]");
  if (rowMenuToggle) {
    event.preventDefault();
    const jobId = rowMenuToggle.dataset.modernRowMenu || "";
    openModernJobMenuId = openModernJobMenuId === jobId ? "" : jobId;
    openModernInspectorMenu = "";
    renderJobs(currentJobs);
    return;
  }
  const inspectorMenuToggle = event.target.closest("[data-modern-inspector-menu]");
  if (inspectorMenuToggle) {
    event.preventDefault();
    const location = inspectorMenuToggle.dataset.modernInspectorMenu || "";
    openModernInspectorMenu = openModernInspectorMenu === location ? "" : location;
    openModernJobMenuId = "";
    renderJobs(currentJobs);
    return;
  }
  const libraryRow = event.target.closest(".modern-job-row[data-job-id]");
  if (libraryRow && !event.target.closest("[data-action], .modern-job-row-menu")) {
    selectedJobsLibraryId = libraryRow.dataset.jobId || "";
    renderJobs(currentJobs);
    return;
  }
  const historySummary = event.target.closest(".context-history-summary");
  if (historySummary) {
    const details = historySummary.closest("[data-context-history]");
    const jobId = details?.dataset.contextHistory;
    if (jobId) {
      const nextOpen = !details.hasAttribute("open");
      if (nextOpen) {
        expandedContextHistory.add(jobId);
      } else {
        expandedContextHistory.delete(jobId);
      }
    }
  }
  const workspaceCard = event.target.closest(".job-workspace-link[data-workspace-url]");
  if (workspaceCard && !event.target.closest("button, a, input, textarea, select, summary, label, .job-auxiliary-details")) {
    const selection = window.getSelection();
    const hasTextSelection = selection
      && String(selection.toString() || "").trim().length > 0
      && workspaceCard.contains(selection.anchorNode)
      && workspaceCard.contains(selection.focusNode);
    if (hasTextSelection) {
      return;
    }
    saveConsoleScrollState();
    window.location.href = workspaceCard.dataset.workspaceUrl;
    return;
  }
  const visionFrame = event.target.closest("[data-vision-frame][data-vision-job]");
  if (visionFrame) {
    event.preventDefault();
    event.stopPropagation();
    openVisionEvidence(visionFrame.dataset.visionJob, visionFrame.dataset.visionFrame);
    return;
  }
  const visionScroll = event.target.closest("[data-vision-scroll]");
  if (visionScroll) {
    event.preventDefault();
    event.stopPropagation();
    const rail = visionScroll.closest(".vision-timeline")?.querySelector(".vision-rail");
    if (!rail) return;
    const direction = Number(visionScroll.dataset.visionScroll || 0);
    scrollVisionRail(rail, direction);
    return;
  }
  const referenceRemove = event.target.closest("[data-reference-remove]");
  if (referenceRemove) {
    removeReferenceTrackRow(referenceRemove);
    return;
  }
  const reviewApply = event.target.closest("[data-review-apply]");
  if (reviewApply) {
    void saveReviewedLine(reviewApply.dataset.reviewApply, reviewApply.dataset.reviewMode || "save");
    return;
  }
  const reviewRemove = event.target.closest("[data-review-remove]");
  if (reviewRemove) {
    const position = reviewRemove.dataset.reviewRemove;
    const field = reviewDialogBody.querySelector(`[data-review-input="${position}"]`);
    if (field) {
      field.value = "";
      reviewDrafts.set(`${openReviewJobId}:${position}`, "");
      syncReviewActionState(position);
    }
    void saveReviewedLine(position, "remove");
    return;
  }
  const reviewRetranslate = event.target.closest("[data-review-retranslate]");
  if (reviewRetranslate) {
    void requestLineRetranslation(reviewRetranslate.dataset.reviewRetranslate);
    return;
  }
  const contextAdd = event.target.closest("[data-context-add]");
  if (contextAdd) {
    addContextRow(contextAdd.dataset.contextScope, contextAdd.dataset.contextAdd, contextAdd.closest("dialog") || document);
    return;
  }
  const contextRemove = event.target.closest("[data-context-remove]");
  if (contextRemove) {
    removeContextRow(contextRemove.dataset.contextScope, contextRemove.dataset.contextRemove, contextRemove);
    return;
  }
  const reviewSnapshot = event.target.closest("[data-review-snapshot]");
  if (reviewSnapshot) {
    if (!openReviewJobId) return;
    const batchIndex = Number(reviewSnapshot.dataset.reviewSnapshot);
    if (!Number.isFinite(batchIndex)) return;
    openSnapshotJobId = openReviewJobId;
    openSnapshotBatchIndex = batchIndex;
    scheduleConsoleUiSave();
    void fetch(`/api/jobs/${openReviewJobId}?view=review`)
      .then(response => response.json())
      .then(job => {
        renderSnapshotDialog(job, batchIndex);
        snapshotDialog.showModal();
      });
    return;
  }
  const reviewFilter = event.target.closest("[data-review-filter]");
  if (reviewFilter) {
    if (!openReviewJobId) return;
    openReviewFilter = reviewFilter.dataset.reviewFilter || "all";
    scheduleConsoleUiSave();
    void fetch(`/api/jobs/${openReviewJobId}`)
      .then(response => response.json())
      .then(job => renderReviewDialog(job, openReviewFilter));
    return;
  }
  const logTab = event.target.closest("[data-log-tab]");
  if (logTab && openLogJobId) {
    const tab = logTab.dataset.logTab || "events";
    logDialogTabs.set(openLogJobId, tab);
    scheduleConsoleUiSave();
    void fetch(`/api/jobs/${openLogJobId}`)
      .then(response => response.json())
      .then(job => {
        renderLogDialog(job);
        logDialogBody.querySelector(`[data-log-tab="${CSS.escape(tab)}"]`)?.focus({ preventScroll: true });
      });
    return;
  }
  const detailTrigger = event.target.closest("[data-detail-trigger]");
  if (detailTrigger) {
    detailDialogTitle.textContent = detailTrigger.dataset.detailTitle || "Details";
    detailDialogBody.textContent = detailTrigger.dataset.detailBody || "";
    detailDialog.showModal();
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button) return;
  void performAction(button.dataset.action, button.dataset.id, button.dataset.filter || "all", button);
});

document.addEventListener("input", (event) => {
  const reviewInput = event.target.closest("[data-review-input]");
  if (reviewInput && openReviewJobId) {
    reviewDrafts.set(`${openReviewJobId}:${reviewInput.dataset.reviewInput}`, reviewInput.value);
    syncReviewActionState(reviewInput.dataset.reviewInput);
    return;
  }
  const instructionInput = event.target.closest("[data-review-instruction]");
  if (instructionInput && openReviewJobId) {
    reviewInstructionDrafts.set(
      reviewInstructionKey(openReviewJobId, instructionInput.dataset.reviewInstruction),
      instructionInput.value,
    );
    return;
  }
  const contextField = event.target.closest("[data-context-field], [data-context-character], [data-context-glossary]");
  const languageTipsField = event.target.closest("[data-context-language-tips]");
  if (languageTipsField) {
    const root = languageTipsField.closest("dialog") || document;
    const scope = root === snapshotDialog ? "snapshot" : "main";
    if (scope === "main" && editingJobId) {
      rememberContextDraft("main", root);
    }
    return;
  }
  if (contextField) {
    const root = contextField.closest("dialog") || document;
    const scope = root === snapshotDialog ? "snapshot" : "main";
    if (scope === "snapshot" && openSnapshotJobId && openSnapshotBatchIndex !== null) {
      rememberContextDraft(scope, root);
      syncContextPreview("snapshot", snapshotDialogBody);
      return;
    }
    if (scope === "main" && editingJobId) {
      rememberContextDraft(scope, root);
      syncContextPreview("main", contextDialogBody);
    }
  }
});

document.addEventListener("change", (event) => {
  const referenceFileInput = event.target.closest("[data-reference-file]");
  if (referenceFileInput) {
    updateReferenceTrackLabel(referenceFileInput.closest(".reference-track-row"));
  }
});

document.addEventListener("toggle", (event) => {
  const details = event.target;
  if (!(details instanceof HTMLDetailsElement) || !details.matches("[data-context-history]")) return;
  const jobId = details.dataset.contextHistory;
  if (!jobId) return;
  if (details.open) {
    expandedContextHistory.add(jobId);
  } else {
    expandedContextHistory.delete(jobId);
  }
});

form.addEventListener("submit", createJob);
apiKeyVisibilityBtn?.addEventListener("click", () => {
  if (!apiKeyInput) return;
  const show = apiKeyInput.type === "password";
  apiKeyInput.type = show ? "text" : "password";
  apiKeyVisibilityBtn.textContent = show ? "Hide" : "Show";
  apiKeyVisibilityBtn.setAttribute("aria-pressed", String(show));
  apiKeyVisibilityBtn.setAttribute("aria-label", show ? "Hide API key" : "Show API key");
  apiKeyInput.focus({ preventScroll: true });
});
form.addEventListener("invalid", (event) => {
  if (event.target !== fileInput) return;
  selectedFile.textContent = "Choose a source .srt before starting.";
  selectedFile.dataset.tone = "error";
}, true);
refreshBtn.addEventListener("click", () => void fetchJobs({ force: true }));
jobsSearchEl?.addEventListener("input", () => {
  currentJobsSearch = jobsSearchEl.value;
  renderJobs(currentJobs);
  scheduleConsoleUiSave();
});
jobsSortEl?.addEventListener("change", () => {
  currentJobsSort = jobsSortEl.value || "recent";
  renderJobs(currentJobs);
});
jobsEl?.addEventListener("keydown", event => {
  const row = event.target.closest(".modern-job-row[data-job-id]");
  if (!row || event.target !== row || !["Enter", " "].includes(event.key)) return;
  event.preventDefault();
  selectedJobsLibraryId = row.dataset.jobId || "";
  renderJobs(currentJobs);
});
for (const button of jobsFilterButtons) {
  button.addEventListener("click", () => {
    currentJobsFilter = button.dataset.jobsFilter || "all";
    renderJobs(currentJobs);
    scheduleConsoleUiSave();
  });
}
jobsEvidenceToggle?.addEventListener("click", () => {
  const evidenceJobs = filterJobs(currentJobs).filter(job => (
    (job.reference_tracks || []).length
    || job?.settings?.adaptive_vision
    || job?.settings?.visual_scene_context
  ));
  const collapse = evidenceJobs.some(job => !collapsedJobAuxiliary.has(job.id));
  for (const job of evidenceJobs) {
    if (collapse) collapsedJobAuxiliary.add(job.id);
    else collapsedJobAuxiliary.delete(job.id);
  }
  renderJobs(currentJobs);
  scheduleConsoleUiSave();
});
clearFinishedBtn?.addEventListener("click", () => void clearFinishedJobs());
saveContextBtn.addEventListener("click", () => void saveEditedContext());
generateContextBtn?.addEventListener("click", () => void generateMainContext());
saveSnapshotBtn?.addEventListener("click", () => void saveSnapshotContext());
generateSnapshotBtn?.addEventListener("click", () => void generateSnapshotContext());
testConnectionBtn.addEventListener("click", () => void testConnection());
addReferenceTrackBtn?.addEventListener("click", () => addReferenceTrackRow());
resetPromptLabBtn?.addEventListener("click", () => resetPromptLabDefaults());
for (const button of consoleTabButtons) {
  button.addEventListener("click", () => setConsoleTab(button.dataset.consoleTab || "runtime"));
}
logDialog?.addEventListener("close", () => {
  openLogJobId = null;
  scheduleConsoleUiSave();
});
reviewDialog?.addEventListener("close", () => {
  const closedReviewJobId = openReviewJobId;
  const preservedDraft = Boolean(closedReviewJobId && (
    [...reviewDrafts.keys()].some(key => key.startsWith(`${closedReviewJobId}:`))
    || [...reviewInstructionDrafts.keys()].some(key => key.startsWith(`${closedReviewJobId}:`))
  ));
  openReviewJobId = null;
  openReviewFilter = "all";
  scheduleConsoleUiSave();
  if (preservedDraft) showConsoleToast("Unsaved review draft preserved. Reopen Review Lines to continue.", "warning");
});
snapshotDialog?.addEventListener("close", () => {
  const preservedDraft = Boolean(
    openSnapshotJobId
    && openSnapshotBatchIndex !== null
    && contextEditorDrafts.has(snapshotDraftKey(openSnapshotJobId, openSnapshotBatchIndex))
  );
  openSnapshotJobId = null;
  openSnapshotBatchIndex = null;
  scheduleConsoleUiSave();
  if (preservedDraft) showConsoleToast("Unsaved Batch Card draft preserved. Reopen it to continue.", "warning");
});
logDialogBody?.addEventListener("scroll", () => {
  if (!openLogJobId) return;
  logDialogReadingState.set(openLogJobId, {
    scrollTop: logDialogBody.scrollTop,
    scrollHeight: logDialogBody.scrollHeight,
  });
}, { passive: true });
logDialogBody?.addEventListener("keydown", (event) => {
  const current = event.target instanceof Element ? event.target.closest('[role="tab"][data-log-tab]') : null;
  if (!current || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const tabs = [...logDialogBody.querySelectorAll('[role="tab"][data-log-tab]:not(:disabled)')];
  const index = tabs.indexOf(current);
  if (index < 0 || !tabs.length) return;
  event.preventDefault();
  const nextIndex = event.key === "Home"
    ? 0
    : event.key === "End"
      ? tabs.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  tabs[nextIndex]?.click();
});
document.addEventListener("scroll", (event) => {
  const rail = event.target instanceof Element && event.target.matches(".vision-rail")
    ? event.target
    : null;
  if (rail) {
    rememberVisionRailScroll(rail);
    scheduleVisionRailFocus(rail);
  }
}, true);
document.addEventListener("wheel", (event) => {
  const rail = event.target instanceof Element ? event.target.closest(".vision-rail") : null;
  if (!rail || rail.scrollWidth <= rail.clientWidth) return;
  const deltaScale = event.deltaMode === WheelEvent.DOM_DELTA_LINE
    ? 16
    : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
      ? rail.clientWidth
      : 1;
  const rawDelta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  const horizontalDelta = rawDelta * deltaScale;
  if (!horizontalDelta) return;
  const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
  if ((horizontalDelta < 0 && rail.scrollLeft <= 1) || (horizontalDelta > 0 && rail.scrollLeft >= maxScroll - 1)) {
    return;
  }
  event.preventDefault();
  const now = performance.now();
  const direction = Math.sign(horizontalDelta);
  const previous = visionRailWheelState.get(rail) || { direction: 0, streak: 0, at: 0 };
  const rapidRepeat = previous.direction === direction && now - previous.at < 180;
  const streak = rapidRepeat ? Math.min(previous.streak + 1, 18) : 1;
  visionRailWheelState.set(rail, { direction, streak, at: now });
  const magnitude = Math.abs(horizontalDelta);
  const burstAcceleration = rapidRepeat ? Math.log2(streak + 1) * 0.72 : 0;
  const gestureAcceleration = magnitude > 80 ? Math.log2(1 + (magnitude / 80)) * 0.65 : 0;
  rail.scrollLeft = Math.max(0, Math.min(maxScroll, rail.scrollLeft + horizontalDelta * (1 + burstAcceleration + gestureAcceleration)));
  rememberVisionRailScroll(rail);
  scheduleVisionRailFocus(rail);
}, { passive: false });
window.addEventListener("resize", () => refreshVisionRails(), { passive: true });
window.addEventListener("scroll", scheduleConsoleScrollSave, { passive: true });
window.addEventListener("scroll", scheduleConsoleUiSave, { passive: true });
window.addEventListener("pagehide", saveConsoleScrollState, { passive: true });
window.addEventListener("pagehide", saveConsoleUiState, { passive: true });
window.addEventListener("beforeunload", saveConsoleScrollState, { passive: true });
window.addEventListener("beforeunload", saveConsoleUiState, { passive: true });
dialog?.addEventListener("close", () => {
  closeLanguageTipsMenus();
  const preservedDraft = Boolean(editingJobId && (
    contextEditorDrafts.has(scopeDraftKey("main", editingJobId))
    || contextLanguageTipsDrafts.has(editingJobId)
  ));
  editingJobId = null;
  scheduleConsoleUiSave();
  if (preservedDraft) showConsoleToast("Unsaved context draft preserved. Reopen Edit Context to continue.", "warning");
});
confirmDialogSubmit?.addEventListener("click", () => settleConfirmation(true));
confirmDialogCancel?.addEventListener("click", () => settleConfirmation(false));
confirmDialog?.addEventListener("click", event => {
  if (event.target === confirmDialog && confirmDialog.open) settleConfirmation(false);
});
confirmDialog?.addEventListener("cancel", event => {
  event.preventDefault();
  settleConfirmation(false);
});
confirmDialog?.addEventListener("close", () => {
  if (!pendingConfirmationResolve) return;
  const resolve = pendingConfirmationResolve;
  pendingConfirmationResolve = null;
  resolve(confirmDialog.returnValue === "confirm");
});
for (const dismissibleDialog of [dialog, detailDialog, visionEvidenceDialog, logDialog, reviewDialog, snapshotDialog]) {
  dismissibleDialog?.addEventListener("click", (event) => {
    if (event.target === dismissibleDialog && dismissibleDialog.open) {
      dismissibleDialog.close();
    }
  });
  dismissibleDialog?.querySelector("form")?.addEventListener("submit", (event) => {
    event.preventDefault();
  });
  for (const closeButton of dismissibleDialog?.querySelectorAll("[data-dialog-close]") || []) {
    closeButton.addEventListener("click", () => dismissibleDialog.close("cancel"));
  }
}
fileInput.addEventListener("change", acceptSelectedSourceFile);
translatedFileInput.addEventListener("change", updateSelectedTranslatedFileLabel);
videoFileInput?.addEventListener("change", acceptSelectedVideo);
localVideoPathInput?.addEventListener("input", acceptLocalVideoPath);
pickLocalVideoBtn?.addEventListener("click", () => void pickLocalVideo());
dropLocalVideoBtn?.addEventListener("click", () => void dropLocalVideo());
clearLocalVideoBtn?.addEventListener("click", clearLocalVideo);
visionEvidencePrev?.addEventListener("click", () => navigateVisionEvidence(-1));
visionEvidenceNext?.addEventListener("click", () => navigateVisionEvidence(1));
visionEvidenceDialog?.addEventListener("close", () => {
  openVisionEvidenceJobId = null;
  openVisionEvidenceFrameId = null;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.querySelector(".job-more-actions[open]") && !document.querySelector("dialog[open]")) {
    event.preventDefault();
    const menu = event.target.closest(".job-more-actions[open]") || document.querySelector(".job-more-actions[open]");
    const trigger = menu.querySelector("summary");
    closeJobActionMenus();
    trigger?.focus({ preventScroll: true });
    return;
  }
  if (visionEvidenceDialog?.open && event.key === "ArrowLeft") {
    event.preventDefault();
    navigateVisionEvidence(-1);
  } else if (visionEvidenceDialog?.open && event.key === "ArrowRight") {
    event.preventDefault();
    navigateVisionEvidence(1);
  } else if (
    event.key === "/"
    && !event.ctrlKey
    && !event.metaKey
    && !event.altKey
    && !(event.target instanceof HTMLInputElement)
    && !(event.target instanceof HTMLTextAreaElement)
    && !(event.target instanceof HTMLSelectElement)
    && !document.querySelector("dialog[open]")
  ) {
    event.preventDefault();
    if (document.body.classList.contains("modern-ui") && document.body.dataset.modernView !== "jobs") window.setModernView?.("jobs");
    jobsSearchEl?.focus();
  }
});
function closeJobActionMenus() {
  openModernJobMenuId = "";
  openModernInspectorMenu = "";
  expandedJobMoreActions.clear();
  for (const menu of document.querySelectorAll(".job-more-actions[open]")) {
    menu.open = false;
    menu.querySelector("summary")?.setAttribute("aria-expanded", "false");
  }
  window.dispatchEvent(new Event("subtitle-studio:close-menus"));
}

function positionJobActionMenus() {
  if (!document.body.classList.contains("modern-ui")) return;
  for (const details of document.querySelectorAll(".job-more-actions[open]")) {
    const trigger = details.querySelector("summary");
    const menu = details.querySelector(":scope > div");
    if (!trigger || !menu) continue;
    const anchor = trigger.getBoundingClientRect();
    if (anchor.bottom < 0 || anchor.top > innerHeight) {
      closeJobActionMenus();
      break;
    }
    menu.style.position = "fixed";
    menu.style.bottom = "auto";
    const bounds = menu.getBoundingClientRect();
    const availableWidth = document.documentElement.clientWidth;
    const desiredLeft = details.classList.contains("modern-inspector-actions-menu") ? anchor.left : anchor.right - bounds.width;
    menu.style.left = `${Math.max(8, Math.min(desiredLeft, availableWidth - bounds.width - 8))}px`;
    menu.style.right = "auto";
    const below = anchor.bottom + 6;
    const above = anchor.top - bounds.height - 6;
    menu.style.top = `${Math.max(8, Math.min(below + bounds.height <= innerHeight - 8 ? below : above, innerHeight - bounds.height - 8))}px`;
  }
}
let jobMenuPositionFrame = null;
function scheduleJobMenuPosition() {
  if (jobMenuPositionFrame !== null || !document.querySelector(".job-more-actions[open]")) return;
  jobMenuPositionFrame = requestAnimationFrame(() => {
    jobMenuPositionFrame = null;
    positionJobActionMenus();
  });
}
window.addEventListener("resize", scheduleJobMenuPosition);
document.addEventListener("scroll", scheduleJobMenuPosition, { capture: true, passive: true });
adaptiveVisionInput?.addEventListener("change", () => {
  saveSettings();
  updateVisionControls();
});
visualSceneContextInput?.addEventListener("change", () => {
  saveSettings();
  updateVisionControls();
});
initialCardStrategyInput?.addEventListener("change", () => void refreshInitialCardEstimate());
initialCardMaxCharsInput?.addEventListener("input", () => void refreshInitialCardEstimate());
modelInput.addEventListener("change", () => rememberModel(modelInput.value));
modelSelect.addEventListener("change", () => {
  if (!modelSelect.value) return;
  modelInput.value = modelSelect.value;
  rememberModel(modelSelect.value);
  renderModelHistory();
  renderModelSelect();
  scheduleConsoleUiSave();
});
loadModelsBtn.addEventListener("click", () => void fetchModelList());
reviewExistingBtn.addEventListener("click", () => void createReviewJob());
bindDropZone(dropZone, fileInput);
bindDropZone(translatedDropZone, translatedFileInput);
bindDropZone(videoDropZone, videoFileInput);
bindReferenceTrackCard(referenceTracksCard);
setConsoleTab("runtime");
renderLanguageTipsHistoryMenu(LANGUAGE_TIPS_TARGET_SETUP, document);

document.addEventListener("input", (event) => {
  if (event.target instanceof Element && event.target.closest("#job-form, #context-dialog, #review-dialog, #snapshot-dialog, #log-dialog")) {
    scheduleConsoleUiSave();
  }
}, true);
document.addEventListener("change", (event) => {
  if (event.target instanceof Element && event.target.closest("#job-form, #context-dialog, #review-dialog, #snapshot-dialog, #log-dialog")) {
    scheduleConsoleUiSave();
  }
}, true);
document.addEventListener("toggle", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLDetailsElement)) return;
  const auxiliaryJobId = target.dataset.jobAuxiliary;
  if (auxiliaryJobId) {
    if (target.open) collapsedJobAuxiliary.delete(auxiliaryJobId);
    else collapsedJobAuxiliary.add(auxiliaryJobId);
    updateJobsToolbar(currentJobs, filterJobs(currentJobs));
    scheduleConsoleUiSave();
  }
  const activeContextJobId = target.dataset.activeContext;
  if (activeContextJobId) {
    if (target.open) expandedActiveContext.add(activeContextJobId);
    else expandedActiveContext.delete(activeContextJobId);
  }
  const moreJobId = target.dataset.jobMore;
  if (moreJobId) {
    if (target.open) expandedJobMoreActions.add(moreJobId);
    else expandedJobMoreActions.delete(moreJobId);
  }
}, true);

async function initializeApp() {
  organizeConsoleWorkflowLayout();
  await fetchRuntimeDefaults();
  loadSettings();
  applyRuntimeDefaults();
  restoreConsoleUiState();
  renderModelHistory();
  renderModelSelect();
  renderLanguageTipsHistoryMenu(LANGUAGE_TIPS_TARGET_SETUP, document);
  updateSelectedFileLabel();
  updateSelectedTranslatedFileLabel();
  updateSelectedVideoFileLabel();
  renderReferenceTrackEmptyState();
  await refreshInitialCardEstimate();
  requestAnimationFrame(() => {
    document.body.classList.add("page-ready");
  });
  await fetchJobs();
  void fetchModelList();
  requestAnimationFrame(() => restoreConsoleScrollState());
  setInterval(() => {
    if (!document.hidden) void fetchJobs({ periodic: true });
  }, 2500);
  setInterval(updateLiveTimeoutDisplays, 1000);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    jobsFetchController?.abort();
    setJobsSyncStatus("Paused in background", "paused");
  } else {
    void fetchJobs({ force: true });
  }
});

void initializeApp();
