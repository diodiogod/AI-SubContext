const titleEl = document.getElementById("review-page-title");
const metaEl = document.getElementById("review-page-meta");
const progressCardEl = document.getElementById("review-progress-card");
const progressStatusEl = document.getElementById("review-progress-status");
const progressValueEl = document.getElementById("review-progress-value");
const progressBarEl = document.getElementById("review-progress-bar");
const refreshBtn = document.getElementById("review-page-refresh");
const filtersEl = document.getElementById("review-page-filters");
const moreFiltersEl = document.getElementById("review-more-filters");
const searchEl = document.getElementById("review-search");
const searchClearButton = document.getElementById("review-search-clear");
const downloadReviewButton = document.getElementById("review-download");
const prevFlaggedBtn = document.getElementById("review-prev-flagged");
const nextFlaggedBtn = document.getElementById("review-next-flagged");
const autoRewriteNextBtn = document.getElementById("review-auto-rewrite-next");
const summaryEl = document.getElementById("review-table-summary");
const tableBody = document.getElementById("review-table-body");
const tableEl = document.querySelector(".review-table");
const tableHeader = document.getElementById("review-table-header");
const tableColumns = document.getElementById("review-table-columns");
const columnDialog = document.getElementById("review-column-dialog");
const columnOpenBtn = document.getElementById("review-column-open");
const narrowTableToggle = document.getElementById("review-narrow-table");
const fitSubtitleToggle = document.getElementById("review-fit-subtitle");
const pageSizeSelect = document.getElementById("review-page-size");
const pagination = document.getElementById("review-pagination");
const previousPageButton = document.getElementById("review-previous-page");
const nextPageButton = document.getElementById("review-next-page");
const pageCountLabel = document.getElementById("review-page-count");
const selectionModeButton = document.getElementById("review-select-lines");
const selectionBar = document.getElementById("review-selection-bar");
const selectionCount = document.getElementById("review-selection-count");
const selectPageButton = document.getElementById("review-select-page");
const clearSelectionButton = document.getElementById("review-clear-selection");
const openSelectionButton = document.getElementById("review-open-selection");
const columnControls = document.getElementById("review-column-controls");
const columnResetBtn = document.getElementById("review-column-reset");
const sideBody = document.getElementById("review-side-body");
const backToListButton = document.getElementById("review-back-to-list");
const previousLineButton = document.getElementById("review-previous-line");
const nextLineButton = document.getElementById("review-next-line");
const compactReview = window.matchMedia("(max-width: 960px)");
const compactReviewFilters = window.matchMedia("(max-width: 600px)");
const syncStatusEl = document.getElementById("review-sync-status");
const toastEl = document.getElementById("review-toast");
const reviewConfirmDialog = document.getElementById("review-confirm-dialog");
const reviewConfirmTitle = document.getElementById("review-confirm-title");
const reviewConfirmMessage = document.getElementById("review-confirm-message");
const reviewConfirmCancel = document.getElementById("review-confirm-cancel");
const reviewConfirmSubmit = document.getElementById("review-confirm-submit");
const jumpLineEl = document.getElementById("review-jump-line");
const jumpForm = document.getElementById("review-jump-form");
const jumpFeedback = document.getElementById("review-jump-feedback");
const advanceAfterEditToggle = document.getElementById("review-advance-after-edit");
const densityButtons = [...document.querySelectorAll("[data-review-density]")];
const snapshotDialog = document.getElementById("review-snapshot-dialog");
const snapshotTitle = document.getElementById("review-snapshot-title");
const snapshotBody = document.getElementById("review-snapshot-body");
const saveSnapshotBtn = document.getElementById("review-save-snapshot");
const generateSnapshotBtn = document.getElementById("review-generate-snapshot");
const discardSnapshotBtn = document.getElementById("review-discard-snapshot");
let batchCardLoadSequence = 0;
let batchCardLoadController = null;

const returnToModern = new URLSearchParams(window.location.search).get("from") === "modern"
  || document.referrer.endsWith("/modern")
  || document.referrer.includes("/modern#");
document.querySelector("[data-console-link]")?.setAttribute("href", returnToModern ? "/modern#overview" : "/");

const jobId = window.location.pathname.split("/").filter(Boolean).pop();
const isEmbeddedWorkspace = new URLSearchParams(window.location.search).get("embedded") === "modern";
let embeddedWorkspaceVisible = !isEmbeddedWorkspace || window.frameElement?.getAttribute("aria-hidden") !== "true";
const VALID_REVIEW_FILTERS = new Set(["all", "gender", "flagged", "suspect", "error", "fixed", "edited", "active", "pending", "missing", "normal"]);
const EXTRA_REVIEW_FILTERS = { suspect: "Suspect", error: "Error", fixed: "Fixed", edited: "Edited", active: "Active", pending: "Pending", missing: "Missing", normal: "Normal" };
const requestedReviewFilter = new URLSearchParams(window.location.search).get("filter");
let requestedReviewLine = new URLSearchParams(window.location.search).get("line");
const REVIEW_SCROLL_STATE_KEY = `ai-subcontext-review-scroll-state:${jobId}`;
const REVIEW_UI_STATE_KEY = `ai-subcontext-review-ui-state:${jobId}`;
const REVIEW_COLUMN_STATE_KEY = "ai-subcontext-review-columns:v2";
const REVIEW_NARROW_TABLE_KEY = "ai-subcontext-review-narrow-table";
const REVIEW_COLUMN_DEFINITIONS = {
  line: { label: "Line", width: 56, visible: true },
  status: { label: "Status", width: 88, visible: true },
  reason: { label: "Reason", width: 122, visible: true },
  subtitle: { label: "Subtitle", width: 560, visible: true },
  source: { label: "Source", width: 300, visible: false },
  translation: { label: "Translation", width: 340, visible: false },
  time: { label: "Time", width: 170, visible: false },
  refs: { label: "Refs", width: 150, visible: false },
  batch: { label: "Batch", width: 72, visible: false },
};
const DEFAULT_REVIEW_COLUMN_ORDER = ["line", "status", "reason", "subtitle", "source", "translation", "time", "refs", "batch"];
const DEFAULT_REVIEW_PAGE_SIZE = 150;
const REVIEW_PAGE_SIZES = new Set([50, DEFAULT_REVIEW_PAGE_SIZE, 300, 0]);
const reviewLinesCache = new WeakMap();
let reviewFilterRevision = 0;
let reviewVisualCue = null;
let reviewVisualCueOpen = false;
let currentJob = null;
let currentFilter = VALID_REVIEW_FILTERS.has(requestedReviewFilter) ? requestedReviewFilter : "all";
let currentSearch = "";
let searchUpdateTimer = null;
let reviewDownloadPending = false;
let selectedPosition = null;
let reviewPageSize = DEFAULT_REVIEW_PAGE_SIZE;
let advanceAfterEdit = true;
let selectionMode = false;
let listScrollTop = 0;
let openBatchIndex = null;
let autoRewritePending = false;
let autoRewriteAbort = false;
let autoRewriteProgress = null;
let bulkInstructionDraft = "";
const transientSuspectResolved = new Set();
const selectedPositions = new Set();
let selectionAnchorPosition = null;
const lineDrafts = new Map();
const instructionDrafts = new Map();
const contextDrafts = new Map();
const contextDraftBaselines = new Map();
const loadedBatchSnapshots = new Map();
let reviewScrollRestorePending = true;
let reviewScrollSaveFrame = null;
let reviewUiRestorePending = true;
let reviewUiSaveFrame = null;
let reviewColumnState = loadReviewColumnState();
let resizingColumn = null;
let reviewDensity = "comfortable";
let lastReviewPayload = "";
let reviewFetchSequence = 0;
let reviewFetchController = null;
let reviewFetchInFlight = false;
let reviewMutationDepth = 0;
let reviewConnectionFailed = false;
let pendingReviewRender = false;
let toastTimer = null;
let bulkActionProgress = null;
let lineActionPending = false;
let batchCardOperationToken = 0;
let reviewFormatUndo = null;
let pendingReviewConfirmationResolve = null;
const rawEditorOpenPositions = new Set();
const rawEditorClosedPositions = new Set();

function setReviewSyncStatus(message, tone = "live", detail = message) {
  if (!syncStatusEl) return;
  if (syncStatusEl.textContent !== message) syncStatusEl.textContent = message;
  if (syncStatusEl.title !== detail) syncStatusEl.title = detail;
  if (syncStatusEl.dataset.tone !== tone) syncStatusEl.dataset.tone = tone;
}

function showReviewToast(message, tone = "info") {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.dataset.tone = tone;
  toastEl.hidden = false;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
    toastTimer = null;
  }, 4200);
}

function requestReviewConfirmation({ title, message, confirmLabel = "Continue", tone = "danger" }) {
  if (!reviewConfirmDialog || !reviewConfirmTitle || !reviewConfirmMessage || !reviewConfirmSubmit) {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  if (pendingReviewConfirmationResolve) return Promise.resolve(false);
  reviewConfirmTitle.textContent = title;
  reviewConfirmMessage.textContent = message;
  reviewConfirmSubmit.textContent = confirmLabel;
  reviewConfirmSubmit.classList.toggle("danger", tone === "danger");
  reviewConfirmSubmit.classList.toggle("warn", tone === "warning");
  reviewConfirmDialog.dataset.tone = tone;
  reviewConfirmDialog.showModal();
  requestAnimationFrame(() => reviewConfirmCancel?.focus());
  return new Promise(resolve => {
    pendingReviewConfirmationResolve = resolve;
  });
}

function settleReviewConfirmation(confirmed) {
  const resolve = pendingReviewConfirmationResolve;
  pendingReviewConfirmationResolve = null;
  if (reviewConfirmDialog?.open) reviewConfirmDialog.close(confirmed ? "confirm" : "cancel");
  resolve?.(confirmed);
}

function applyReviewDensity() {
  document.body.dataset.reviewDensity = reviewDensity;
  for (const button of densityButtons) {
    const active = button.dataset.reviewDensity === reviewDensity;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function parseSubtitleFormatting(value) {
  const raw = String(value ?? "");
  const tagPattern = /<[^>]*>/g;
  const stack = [];
  const html = [];
  let cursor = 0;
  let formatted = false;

  const fail = () => ({ valid: false, formatted: true, html: escapeHtml(raw) });
  for (const match of raw.matchAll(tagPattern)) {
    html.push(escapeHtml(raw.slice(cursor, match.index)));
    cursor = Number(match.index) + match[0].length;
    const tag = match[0];
    const closeMatch = tag.match(/^<\/\s*(font|b|i|u)\s*>$/i);
    if (closeMatch) {
      const name = closeMatch[1].toLowerCase();
      if (stack.pop() !== name) return fail();
      html.push(name === "font" ? "</span>" : `</${name}>`);
      formatted = true;
      continue;
    }

    const simpleOpen = tag.match(/^<\s*(b|i|u)\s*>$/i);
    if (simpleOpen) {
      const name = simpleOpen[1].toLowerCase();
      stack.push(name);
      html.push(`<${name}>`);
      formatted = true;
      continue;
    }

    const fontOpen = tag.match(/^<\s*font\b([^>]*)>$/i);
    if (!fontOpen) return fail();
    const attributes = fontOpen[1];
    const attributePattern = /\s+([a-z][\w-]*)\s*=\s*("[^"]*"|'[^']*')/gi;
    const styles = [];
    let consumed = "";
    for (const attribute of attributes.matchAll(attributePattern)) {
      consumed += attribute[0];
      const name = attribute[1].toLowerCase();
      const attrValue = attribute[2].slice(1, -1).trim();
      if (name === "color" && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(attrValue)) {
        styles.push(`color:${attrValue}`);
      } else if (name === "face" && /^[a-z0-9 ,_-]{1,80}$/i.test(attrValue)) {
        styles.push(`font-family:${attrValue}`);
      } else if (name === "size" && /^[1-7]$/.test(attrValue)) {
        const scale = ["", "0.72em", "0.84em", "1em", "1.18em", "1.36em", "1.58em", "1.82em"];
        styles.push(`font-size:${scale[Number(attrValue)]}`);
      } else {
        return fail();
      }
    }
    if (consumed.trim() !== attributes.trim()) return fail();
    stack.push("font");
    html.push(`<span class="subtitle-font-span"${styles.length ? ` style="${styles.join(";")}"` : ""}>`);
    formatted = true;
  }

  html.push(escapeHtml(raw.slice(cursor)));
  const textOutsideCompleteTags = raw.replace(/<[^>]*>/g, "");
  if (
    stack.length
    || /<\/?\s*(?:font|b|i|u)\b/i.test(textOutsideCompleteTags)
    || /\[+\s*(?:SUBF[A-Z]*|SUBBR)_\d+/i.test(raw)
  ) return fail();
  return { valid: true, formatted, html: html.join("") };
}

function subtitlePlainText(value) {
  return String(value ?? "").replace(/<\/?\s*(?:b|i|u|font)(?:\s[^>]*?)?\s*>/gi, "");
}

function parseCueTimestamp(value) {
  const match = /^(?:(\d+):)?(\d{1,2}):([0-5]\d)(?:[,.](\d{1,3}))?$/.exec(String(value ?? "").trim());
  if (!match || (match[1] && Number(match[2]) > 59)) return null;
  const [, hours = "0", minutes, seconds, fraction = ""] = match;
  const milliseconds = (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000 + Number(fraction.padEnd(3, "0"));
  return Number.isSafeInteger(milliseconds) ? milliseconds : null;
}

const subtitleGraphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

function subtitleReadingMetrics(value, startTime, endTime) {
  const lines = subtitlePlainText(value).trim().split(/\r\n?|\n/);
  const widths = lines.map(line => {
    const text = line.trim().normalize("NFC");
    return Array.from(subtitleGraphemes ? subtitleGraphemes.segment(text) : text).length;
  });
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (!total) return "";
  const start = parseCueTimestamp(startTime);
  const end = parseCueTimestamp(endTime);
  const seconds = start !== null && end !== null ? (end - start) / 1000 : 0;
  const longest = widths.reduce((max, width) => Math.max(max, width), 0);
  const count = `${widths.length === 1 ? "1 line" : `${widths.length} lines`} · ${longest} chars max per line`;
  return seconds > 0 ? `${count} · ${(total / seconds).toFixed(1)} chars/s` : count;
}

function renderSubtitlePreview(value, { compact = false, language = "" } = {}) {
  const raw = String(value ?? "");
  const parsed = parseSubtitleFormatting(raw);
  const languageAttribute = language ? ` lang="${escapeHtml(language)}"` : "";
  if (!parsed.valid) {
    return `
      <div class="subtitle-preview is-broken ${compact ? "compact" : ""}" dir="auto">
        <span class="subtitle-format-warning">broken formatting</span>
        <code dir="auto"${languageAttribute}>${escapeHtml(raw)}</code>
      </div>
    `;
  }
  // Do not indent this content: white-space: pre-wrap would display template
  // whitespace as extra subtitle lines and change the preview's alignment.
  return `<div class="subtitle-preview ${parsed.formatted ? "is-formatted" : "is-plain"} ${compact ? "compact" : ""}" dir="auto"${languageAttribute}>${parsed.html}</div>`;
}

function planSubtitleFormatting(value, start, end, tag) {
  if (!["b", "i", "u"].includes(tag)) return null;
  const opening = `<${tag}>`;
  const closing = `</${tag}>`;
  const selected = value.slice(start, end);
  const lower = selected.toLowerCase();
  let from = start;
  let to = end;
  let text = opening + selected + closing;
  let selectionStart = start + opening.length;
  let selectionEnd = selectionStart + selected.length;
  if (lower.startsWith(opening) && lower.endsWith(closing)) {
    text = selected.slice(opening.length, -closing.length);
    selectionStart = start;
    selectionEnd = start + text.length;
  } else if (value.slice(start - opening.length, start).toLowerCase() === opening
      && value.slice(end, end + closing.length).toLowerCase() === closing) {
    from = start - opening.length;
    to = end + closing.length;
    text = selected;
    selectionStart = from;
    selectionEnd = from + text.length;
  }
  const next = value.slice(0, from) + text + value.slice(to);
  if (!parseSubtitleFormatting(next).valid) return null;
  return { from, to, text, next, selectionStart, selectionEnd };
}

function defaultReviewColumnState() {
  return DEFAULT_REVIEW_COLUMN_ORDER.map(key => ({
    key,
    width: REVIEW_COLUMN_DEFINITIONS[key].width,
    visible: REVIEW_COLUMN_DEFINITIONS[key].visible,
    auto: key === "subtitle",
  }));
}

function loadReviewColumnState() {
  try {
    const saved = JSON.parse(localStorage.getItem(REVIEW_COLUMN_STATE_KEY) || "null");
    if (!Array.isArray(saved)) return defaultReviewColumnState();
    const byKey = new Map(saved.map(item => [String(item?.key || ""), item]));
    const orderedKeys = [
      ...saved.map(item => String(item?.key || "")).filter(key => Object.hasOwn(REVIEW_COLUMN_DEFINITIONS, key)),
      ...DEFAULT_REVIEW_COLUMN_ORDER.filter(key => !byKey.has(key)),
    ];
    const columns = [...new Set(orderedKeys)].map(key => {
      const item = byKey.get(key) || {};
      const definition = REVIEW_COLUMN_DEFINITIONS[key];
      const width = Math.max(48, Math.min(720, Number(item.width) || definition.width));
      return {
        key,
        width,
        visible: item.visible === undefined ? definition.visible : Boolean(item.visible),
        auto: key === "subtitle" && (typeof item.auto === "boolean" ? item.auto : width === definition.width),
      };
    });
    return columns.some(column => column.visible) ? columns : defaultReviewColumnState();
  } catch (_) {
    return defaultReviewColumnState();
  }
}

function saveReviewColumnState() {
  try {
    localStorage.setItem(REVIEW_COLUMN_STATE_KEY, JSON.stringify(reviewColumnState));
  } catch (_) {
    showReviewToast("Column changes work for this session, but could not be saved in browser storage.", "warning");
  }
}

function visibleReviewColumns() {
  return reviewColumnState.filter(column => column.visible);
}

function renderColumnControls() {
  if (!columnControls) return;
  const visibleCount = visibleReviewColumns().length;
  columnControls.innerHTML = reviewColumnState.map((column, index) => {
    const label = REVIEW_COLUMN_DEFINITIONS[column.key].label;
    return `
      <div class="review-column-option">
        <label>
          <input type="checkbox" data-column-visible="${escapeHtml(column.key)}" ${column.visible ? "checked" : ""} ${column.visible && visibleCount === 1 ? "disabled" : ""} />
          <span>${escapeHtml(label)}</span>
        </label>
        <div class="review-column-option-actions">
          <button type="button" class="ghost" data-column-move="left" data-column-key="${escapeHtml(column.key)}" aria-label="Move ${escapeHtml(label)} left" ${index === 0 ? "disabled" : ""}>←</button>
          <button type="button" class="ghost" data-column-move="right" data-column-key="${escapeHtml(column.key)}" aria-label="Move ${escapeHtml(label)} right" ${index === reviewColumnState.length - 1 ? "disabled" : ""}>→</button>
          <label class="review-column-width-label">
            <span class="sr-only">${escapeHtml(label)} width in pixels</span>
            <input type="number" data-column-width="${escapeHtml(column.key)}" min="48" max="720" step="1" value="${escapeHtml(String(column.width))}" />
            <span aria-hidden="true">px</span>
          </label>
        </div>
      </div>
    `;
  }).join("");
}

function renderTableStructure() {
  const columns = visibleReviewColumns();
  if (tableColumns) {
    tableColumns.innerHTML = (selectionMode ? '<col style="width:42px" />' : "") + columns.map(column => (
      `<col data-column="${escapeHtml(column.key)}" />`
    )).join("");
  }
  if (tableHeader) {
    tableHeader.innerHTML = (selectionMode ? '<th role="columnheader" scope="col" class="review-selection-cell"><span class="sr-only">Selected</span></th>' : "") + columns.map(column => `
      <th scope="col" role="columnheader" draggable="true" data-column-header="${escapeHtml(column.key)}" title="Drag to reorder">
        <span>${escapeHtml(REVIEW_COLUMN_DEFINITIONS[column.key].label)}</span>
        <span
          class="review-column-resizer"
          data-column-resize="${escapeHtml(column.key)}"
          title="Drag or use arrow keys to resize"
          role="separator"
          tabindex="0"
          aria-orientation="vertical"
          aria-label="Resize ${escapeHtml(REVIEW_COLUMN_DEFINITIONS[column.key].label)} column"
          aria-valuemin="48"
          aria-valuemax="720"
          aria-valuenow="${escapeHtml(String(column.width))}"
        ></span>
      </th>
    `).join("");
  }
  updateReviewColumnWidths();
  renderColumnControls();
}

function updateReviewColumnWidths() {
  let totalWidth = selectionMode ? 42 : 0;
  for (const column of visibleReviewColumns()) {
    const col = tableColumns?.querySelector(`[data-column="${column.key}"]`);
    if (col) col.style.width = column.auto ? "" : `${column.width}px`;
    const handle = tableHeader?.querySelector(`[data-column-resize="${column.key}"]`);
    handle?.setAttribute("aria-valuenow", String(column.width));
    if (column.auto) handle?.setAttribute("aria-valuetext", "Fit available width");
    else handle?.removeAttribute("aria-valuetext");
    const input = columnControls?.querySelector(`[data-column-width="${column.key}"]`);
    if (input) input.value = column.width;
    totalWidth += column.auto ? 240 : column.width;
  }
  if (fitSubtitleToggle) fitSubtitleToggle.checked = Boolean(reviewColumnState.find(column => column.key === "subtitle")?.auto);
  if (tableEl) tableEl.style.minWidth = `${totalWidth}px`;
}

function reviewColumnResizeStart(column) {
  if (!column.auto) return column.width;
  const heading = tableHeader?.querySelector(`[data-column-header="${column.key}"]`);
  return Math.round(heading?.getBoundingClientRect().width) || column.width;
}

function applyNarrowTablePreference(enabled, remember = false) {
  document.body.toggleAttribute("data-review-narrow-table", enabled);
  if (narrowTableToggle) narrowTableToggle.checked = enabled;
  if (!remember) return;
  try {
    localStorage.setItem(REVIEW_NARROW_TABLE_KEY, enabled ? "table" : "cards");
  } catch (_) {
    showReviewToast("Layout changed for this session. Browser storage is unavailable.", "warning");
  }
}

function readScrollState(storageKey) {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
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
    // Review remains usable without persisted scroll position.
  }
}

function readSessionState(storageKey) {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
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
    // Draft input remains in the DOM; only cross-navigation recovery is unavailable.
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

function reviewScrollContainer() {
  return document.querySelector(".review-table-wrap");
}

function saveReviewScrollState() {
  if (reviewScrollRestorePending) return;
  const tableWrap = reviewScrollContainer();
  writeScrollState(REVIEW_SCROLL_STATE_KEY, {
    windowScrollTop: document.body.hasAttribute("data-review-mobile-editor") ? listScrollTop : window.scrollY || 0,
    tableScrollTop: tableWrap?.scrollTop || 0,
    tableScrollLeft: tableWrap?.scrollLeft || 0,
    sideScrollTop: sideBody?.scrollTop || 0,
  });
}

function scheduleReviewScrollSave() {
  if (reviewScrollSaveFrame !== null) return;
  reviewScrollSaveFrame = requestAnimationFrame(() => {
    reviewScrollSaveFrame = null;
    saveReviewScrollState();
  });
}

function restoreReviewScrollState() {
  if (!reviewScrollRestorePending) return;
  reviewScrollRestorePending = false;
  const state = readScrollState(REVIEW_SCROLL_STATE_KEY);
  if (!state) return;
  const tableWrap = reviewScrollContainer();
  window.scrollTo({ top: Number(state.windowScrollTop || 0), behavior: "auto" });
  if (tableWrap) {
    tableWrap.scrollTop = Number(state.tableScrollTop || 0);
    tableWrap.scrollLeft = Number(state.tableScrollLeft || 0);
  }
  if (sideBody) sideBody.scrollTop = Number(state.sideScrollTop || 0);
}

function captureReviewUiState() {
  return {
    windowScrollTop: window.scrollY || 0,
    tableScrollTop: reviewScrollContainer()?.scrollTop || 0,
    tableScrollLeft: reviewScrollContainer()?.scrollLeft || 0,
    sideScrollTop: sideBody?.scrollTop || 0,
    currentFilter,
    currentSearch,
    reviewDensity,
    reviewPageSize,
    advanceAfterEdit,
    visualCueOpen: reviewVisualCueOpen,
    selectionMode,
    selectedPosition,
    selectedPositions: [...selectedPositions],
    bulkInstructionDraft,
    selectionAnchorPosition,
    openBatchIndex,
    genderChoices: [...genderChoices],
    lineDrafts: [...lineDrafts.entries()],
    instructionDrafts: [...instructionDrafts.entries()],
    contextDrafts: [...contextDrafts.entries()],
    rawEditorOpenPositions: [...rawEditorOpenPositions],
    rawEditorClosedPositions: [...rawEditorClosedPositions],
  };
}

function saveReviewUiState() {
  if (reviewUiRestorePending) return;
  writeSessionState(REVIEW_UI_STATE_KEY, captureReviewUiState());
}

function scheduleReviewUiSave() {
  if (reviewUiSaveFrame !== null) return;
  reviewUiSaveFrame = requestAnimationFrame(() => {
    reviewUiSaveFrame = null;
    saveReviewUiState();
  });
}

function restoreReviewUiState() {
  if (!reviewUiRestorePending) return;
  reviewUiRestorePending = false;
  const state = readSessionState(REVIEW_UI_STATE_KEY);
  if (!state) {
    applyReviewDensity();
    return;
  }
  currentFilter = VALID_REVIEW_FILTERS.has(requestedReviewFilter)
    ? requestedReviewFilter
    : VALID_REVIEW_FILTERS.has(state.currentFilter)
      ? state.currentFilter
      : "all";
  currentSearch = VALID_REVIEW_FILTERS.has(requestedReviewFilter) ? "" : (state.currentSearch || "");
  reviewDensity = state.reviewDensity === "compact" ? "compact" : "comfortable";
  applyReviewDensity();
  const savedPageSize = Number(state.reviewPageSize);
  if (REVIEW_PAGE_SIZES.has(savedPageSize)) reviewPageSize = savedPageSize;
  if (pageSizeSelect) pageSizeSelect.value = String(reviewPageSize);
  advanceAfterEdit = state.advanceAfterEdit !== false;
  reviewVisualCueOpen = state.visualCueOpen === true;
  if (advanceAfterEditToggle) advanceAfterEditToggle.checked = advanceAfterEdit;
  setSelectionMode(state.selectionMode === true, { render: false });
  if (searchEl) searchEl.value = currentSearch;
  selectedPosition = parseStoredNumber(state.selectedPosition);
  selectedPositions.clear();
  for (const value of Array.isArray(state.selectedPositions) ? state.selectedPositions : []) {
    const position = Number(value);
    if (Number.isFinite(position)) selectedPositions.add(position);
  }
  selectionAnchorPosition = parseStoredNumber(state.selectionAnchorPosition);
  bulkInstructionDraft = String(state.bulkInstructionDraft || "");
  openBatchIndex = parseStoredPositiveNumber(state.openBatchIndex);
  restoreGenderChoices(state.genderChoices);
  lineDrafts.clear();
  reviewFilterRevision += 1;
  for (const [key, value] of Array.isArray(state.lineDrafts) ? state.lineDrafts : []) {
    lineDrafts.set(key, value);
  }
  instructionDrafts.clear();
  for (const [key, value] of Array.isArray(state.instructionDrafts) ? state.instructionDrafts : []) {
    instructionDrafts.set(key, value);
  }
  contextDrafts.clear();
  for (const [key, value] of Array.isArray(state.contextDrafts) ? state.contextDrafts : []) {
    contextDrafts.set(key, value);
  }
  rawEditorOpenPositions.clear();
  for (const value of Array.isArray(state.rawEditorOpenPositions) ? state.rawEditorOpenPositions : []) {
    const position = Number(value);
    if (Number.isFinite(position)) rawEditorOpenPositions.add(position);
  }
  for (const value of Array.isArray(state.rawEditorClosedPositions) ? state.rawEditorClosedPositions : []) {
    const position = Number(value);
    if (Number.isFinite(position)) rawEditorClosedPositions.add(position);
  }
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

function statusLabel(status) {
  return {
    normal: "Ready",
    pending: "Pending",
    translating: "Translating",
    provisional: "Provisional",
    retrying: "Retrying",
    missing: "Missing",
    suspect: "Check",
    error: "Error",
    auto_fixed: "Auto Fixed",
    manual_fixed: "Edited",
  }[status] || status;
}

function statusBadge(status) {
  const label = statusLabel(status);
  return `<span class="badge ${escapeHtml(status)}">${escapeHtml(label)}</span>`;
}

function formatProgress(value) {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : 0;
  const bounded = Math.max(0, Math.min(100, numeric));
  return `${Math.round(bounded)}%`;
}

function tooltipTag(label, tooltip, className = "inline-badge") {
  return `<span class="${className} tooltip-tag" title="${escapeHtml(tooltip)}">${escapeHtml(label)}</span>`;
}

function compactReasonLabel(reason) {
  return {
    source_leak: "Source Leak",
    source_language_leak: "Source Leak",
    missing_output: "Missing Output",
    extra_output: "Extra Output",
    unchanged: "Unchanged",
    unchanged_from_source: "Unchanged",
    manual: "Manual",
    manual_fix: "Manual",
    manual_retranslation: "Manual Retry",
    retry_fixed: "Retry Fixed",
    ambiguous_language: "Inconclusive Language",
    isolated_retry: "Retry Fixed",
    validator_language_mismatch: "Lang Mismatch",
    formatting_mismatch: "Formatting",
    boundary_drift: "Boundary",
    boundary_sequence_drift: "Cue Shift",
    other: "Other",
  }[reason] || "Other";
}

function formatConfidence(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "0%";
  return `${Math.round(Math.max(0, Math.min(1, numeric)) * 100)}%`;
}

function buildReferenceMap(job) {
  const map = new Map();
  const tracks = Array.isArray(job?.reference_tracks) ? job.reference_tracks : [];
  for (const track of tracks) {
    const language = String(track?.language || "").trim() || "ref";
    const filename = String(track?.filename || "reference.srt").trim() || "reference.srt";
    const alignmentMode = String(track?.alignment_mode || "timestamp");
    const alignedLines = Array.isArray(track?.aligned_lines) ? track.aligned_lines : [];
    for (const item of alignedLines) {
      const position = Number(item?.position);
      if (!Number.isFinite(position)) continue;
      const entry = {
        language,
        filename,
        alignment_mode: alignmentMode,
        text: String(item?.text || ""),
        confidence: Number(item?.confidence || 0),
        matched_positions: Array.isArray(item?.matched_positions) ? item.matched_positions.map(value => Number(value)).filter(Number.isFinite) : [],
        start_time: String(item?.start_time || ""),
        end_time: String(item?.end_time || ""),
      };
      map.set(position, [...(map.get(position) || []), entry]);
    }
  }
  for (const [position, references] of map.entries()) {
    map.set(position, references.sort((a, b) => (b.confidence || 0) - (a.confidence || 0)));
  }
  return map;
}

function summarizeReferenceInline(references) {
  if (!references.length) return `<span class="job-meta">-</span>`;
  if (references.length === 1) {
    const [reference] = references;
    return `<span class="job-fact">${escapeHtml(reference.language.toUpperCase())} ${escapeHtml(formatConfidence(reference.confidence))}</span>`;
  }
  const average = references.reduce((sum, item) => sum + Number(item.confidence || 0), 0) / references.length;
  return `<span class="job-fact">${escapeHtml(String(references.length))} refs • ${escapeHtml(formatConfidence(average))}</span>`;
}

function formatMatchedPositions(positions) {
  const values = (positions || []).map(value => Number(value)).filter(Number.isFinite);
  if (!values.length) return "n/a";
  if (values.length === 1) return String(values[0] + 1);
  return `${values[0] + 1}-${values[values.length - 1] + 1}`;
}

function renderReferenceLines(references) {
  if (!references.length) {
    return `
      <div class="review-source-block">
        <div class="mini-eyebrow">Reference Lines</div>
        <p>No aligned reference subtitles for this line.</p>
      </div>
    `;
  }
  return `
    <div class="review-source-block" dir="auto">
      <div class="mini-eyebrow">Reference Lines</div>
      <div class="reference-line-list">
        ${references.map(reference => `
          <article class="reference-line-card" lang="${escapeHtml(reference.language || "")}" dir="auto">
            <div class="reference-line-meta">
              <span class="job-fact">${escapeHtml(reference.language.toUpperCase())}</span>
              <span class="job-fact">Confidence ${escapeHtml(formatConfidence(reference.confidence))}</span>
              <span class="job-fact">Ref line ${escapeHtml(formatMatchedPositions(reference.matched_positions))}</span>
              <span class="job-fact">${escapeHtml(reference.alignment_mode)}</span>
              ${(reference.start_time && reference.end_time) ? `<span class="job-fact">${escapeHtml(`${reference.start_time} - ${reference.end_time}`)}</span>` : ""}
            </div>
            <div class="reference-line-copy">${escapeHtml(reference.text || "")}</div>
            <div class="job-meta">${escapeHtml(reference.filename)}</div>
          </article>
        `).join("")}
      </div>
    </div>
  `;
}

function inferReasonTags(issue) {
  const notes = Array.isArray(issue?.notes) ? issue.notes : [];
  const joined = notes.join(" ").toLowerCase();
  const tags = [];
  if (joined.includes("source language") || joined.includes("detected output language")) tags.push("source_leak");
  if (joined.includes("missing translated subtitle") || joined.includes("missing output") || joined.includes("extra subtitle lines")) tags.push("missing_output");
  if (joined.includes("unchanged from source") || joined.includes("same as source") || joined.includes("unchanged")) tags.push("unchanged");
  if (joined.includes("manually updated") || joined.includes("review panel") || joined.includes("confirmed as correct")) tags.push("manual");
  if (joined.includes("validation cleared after retry") || joined.includes("isolated retry fixed") || joined.includes("stricter instruction")) tags.push("retry_fixed");
  if (joined.includes("formatting was missing") || joined.includes("formatting mismatch")) tags.push("formatting_mismatch");
  if (joined.includes("shifted into a neighboring") || joined.includes("neighboring-cue")) tags.push("boundary_sequence_drift");
  else if (joined.includes("subtitle boundary")) tags.push("boundary_drift");
  if (!tags.length && notes.length) tags.push("other");
  return [...new Set(tags)];
}

function renderReasonTags(tags) {
  if (!tags.length) return `<span class="job-meta">-</span>`;
  return tags.map(tag => `<span class="reason-tag reason-${escapeHtml(tag)}">${escapeHtml(compactReasonLabel(tag))}</span>`).join("");
}

function renderSessionSnapshot(snapshot, compact = false) {
  if (!snapshot) {
    return `<div class="tile"><div class="mini-eyebrow">No Card</div><p>No context available.</p></div>`;
  }
  const characters = (snapshot.characters || []).slice(0, compact ? 6 : 12);
  const glossary = (snapshot.glossary || []).slice(0, compact ? 4 : 8);
  const styleNotes = (snapshot.style_notes || []).slice(0, compact ? 4 : 8);
  const ambiguities = snapshot.unresolved_ambiguities || [];
  return `
    <div class="context-card">
      ${snapshot.premise ? `<div class="tile"><div class="mini-eyebrow">Whole Movie Premise</div><p>${escapeHtml(snapshot.premise)}</p></div>` : ""}
      ${snapshot.tone ? `<div class="tile"><div class="mini-eyebrow">Tone</div><p>${escapeHtml(snapshot.tone)}</p></div>` : ""}
      ${snapshot.scene_context ? `<div class="scene"><div class="mini-eyebrow">Scene</div><div>${escapeHtml(snapshot.scene_context)}</div></div>` : ""}
      ${styleNotes.length ? `<div class="tile"><div class="mini-eyebrow">Style Notes</div><ul>${styleNotes.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>` : ""}
      ${characters.length ? `
        <div>
          <div class="mini-eyebrow">Characters</div>
          <div class="grid grid-characters">
            ${characters.map(character => `
              <div class="tile tile-fixed">
                <h4>
                  <span class="tile-title-text">${escapeHtml(character.name || "Unnamed")}</span>
                  ${character.gender && character.gender !== "unknown" ? tooltipTag(String(character.gender).toUpperCase(), "Character metadata stored in this card.") : ""}
                </h4>
                <p class="tile-copy">${escapeHtml(character.role || "No role summary yet.")}</p>
                ${(character.aliases || []).length ? `<div class="chip-row">${character.aliases.map(alias => tooltipTag(alias, "Known alias.", "chip")).join("")}</div>` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
      ${glossary.length ? `
        <div>
          <div class="mini-eyebrow">Glossary</div>
          <div class="grid grid-glossary">
            ${glossary.map(entry => `
              <div class="tile tile-fixed">
                <h4>
                  <span class="tile-title-text">${escapeHtml(entry.term || "Untitled term")}</span>
                  ${entry.keep ? tooltipTag("Keep", "Preserve this term as written.") : ""}
                </h4>
                <p class="tile-copy">${escapeHtml(entry.meaning || "No glossary note yet.")}</p>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
      ${ambiguities.length ? `<div class="tile"><div class="mini-eyebrow">Ambiguities</div><ul>${ambiguities.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>` : ""}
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

function renderContextEditor(scope, context, meta = "") {
  const normalized = normalizeContextInput(context);
  return `
    ${meta}
    <div class="context-editor-grid">
      <section class="context-editor-form">
        <div class="field-grid field-grid-primary">
          <input type="hidden" data-context-field="movie_title" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.movie_title || "")}" />
          <input type="hidden" data-context-field="media_type" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.media_type || "Movie")}" />
          <input type="hidden" data-context-field="source_language" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.source_language || "")}" />
          <input type="hidden" data-context-field="target_language" data-context-scope="${escapeHtml(scope)}" value="${escapeHtml(normalized.target_language || "")}" />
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
            ${normalized.characters.length ? normalized.characters.map((item, index) => renderCharacterEditorRow(scope, item, index)).join("") : `<p class="job-meta">No characters yet.</p>`}
          </div>
        </section>
        <section class="editor-section">
          <div class="editor-section-head">
            <div class="mini-eyebrow">Glossary</div>
            <button type="button" class="ghost small" data-context-add="glossary" data-context-scope="${escapeHtml(scope)}">Add Term</button>
          </div>
          <div class="editor-list" data-context-list="glossary" data-context-scope="${escapeHtml(scope)}">
            ${normalized.glossary.length ? normalized.glossary.map((item, index) => renderGlossaryEditorRow(scope, item, index)).join("") : `<p class="job-meta">No glossary terms yet.</p>`}
          </div>
        </section>
      </section>
      <section class="context-editor-preview">
        <div class="mini-eyebrow">Live Preview</div>
        <div id="context-preview-${escapeHtml(scope)}" class="snapshot-preview">
          ${renderSessionSnapshot(normalized)}
        </div>
      </section>
    </div>
  `;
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
      aliases: String(item.querySelector('[data-context-character="aliases"]')?.value || "").split(",").map(value => value.trim()).filter(Boolean),
      gender: item.querySelector('[data-context-character="gender"]')?.value || "unknown",
    })).filter(item => item.name || item.role || item.aliases.length),
    glossary: Array.from(root.querySelectorAll(`[data-context-list="glossary"][data-context-scope="${scope}"] [data-editor-row="glossary"]`)).map(item => ({
      term: item.querySelector('[data-context-glossary="term"]')?.value.trim() || "",
      meaning: item.querySelector('[data-context-glossary="meaning"]')?.value.trim() || "",
      keep: Boolean(item.querySelector('[data-context-glossary="keep"]')?.checked),
    })).filter(item => item.term || item.meaning),
  };
}

function syncContextPreview(scope, root = document) {
  const preview = root.querySelector(`#context-preview-${scope}`);
  if (!preview) return;
  preview.innerHTML = renderSessionSnapshot(normalizeContextInput(readContextEditor(scope, root)));
}

function deriveBatchInfo(job, batchIndex) {
  const snapshots = Array.isArray(job?.batch_context_snapshots) ? job.batch_context_snapshots : [];
  const existing = snapshots.find(item => Number(item.batch_index) === Number(batchIndex));
  if (existing) {
    return {
      batch_index: Number(batchIndex),
      start_position: Number(existing.start_position),
      end_position: Number(existing.end_position),
      input_context: existing.input_context || null,
      output_context: existing.output_context || null,
      has_snapshot: true,
    };
  }
  const batchSize = Number(job?.settings?.batch_size || 0);
  const lines = Array.isArray(job?.original_lines) ? job.original_lines : [];
  if (!batchSize || batchIndex <= 0) return null;
  const ends = job?.batch_ends;
  const start = ends?.length ? (ends[batchIndex - 2] ?? 0) : (batchIndex - 1) * batchSize;
  const end = ends?.length ? ends[batchIndex - 1] : start + batchSize;
  if (end == null) return null;
  const slice = lines.slice(start, end);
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

function lineStatus(job, issue, position, translatedMap, activePositions, recoveryPositions) {
  if (recoveryPositions.has(position) && (!issue || issue.status === "suspect")) return "retrying";
  if (issue) return issue.status || "suspect";
  if (activePositions.has(position)) {
    return translatedMap.has(position) ? "provisional" : "translating";
  }
  if (translatedMap.has(position)) return "normal";
  const batchIndex = lineBatchIndex(job, null, position);
  if (batchIndex <= Number(job.current_batch || 0)) return "missing";
  return "pending";
}

function lineBatchIndex(job, issue, position) {
  if (issue?.batch_index) return Number(issue.batch_index);
  const batchSize = Number(job?.settings?.batch_size || 1);
  if (job?.batch_ends?.length) {
    const index = job.batch_ends.findIndex(end => position < end);
    if (index >= 0) return index + 1;
  }
  return Math.floor(position / batchSize) + 1;
}

function lineKey(position) {
  return `${jobId}:${position}`;
}

function getLines(job) {
  if (!job) return [];
  const cached = reviewLinesCache.get(job);
  if (cached) return cached.lines;
  const sourceMap = new Map((job.original_lines || []).map(line => [Number(line.position), line]));
  const translatedMap = new Map((job.translated_lines || []).map(line => [Number(line.position), line]));
  const issueMap = new Map((job.validation_issues || []).map(issue => [Number(issue.position), issue]));
  const activePositions = new Set((job.active_batch_positions || []).map(Number));
  const recoveryPositions = new Set((job.active_recovery_positions || []).map(Number));
  const referenceMap = buildReferenceMap(job);
  const positions = [...new Set([...sourceMap.keys(), ...translatedMap.keys(), ...issueMap.keys()])]
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const visualRanges = job.visual_cue_ranges || [];
  let visualRangeIndex = 0;
  const lines = positions.map(position => {
    const line = sourceMap.get(position) || null;
    while (visualRanges[visualRangeIndex]?.[1] < position) visualRangeIndex += 1;
    const translatedLine = translatedMap.get(position) || null;
    const issue = issueMap.get(position) || null;
    const status = lineStatus(job, issue, position, translatedMap, activePositions, recoveryPositions);
    const reasonTags = Array.isArray(issue?.reason_codes) && issue.reason_codes.length
      ? [...new Set(issue.reason_codes.map(code => String(code || "").trim()).filter(Boolean))]
      : inferReasonTags(issue);
    const references = referenceMap.get(position) || [];
    return {
      position,
      gender: job.gender_review?.items?.[position],
      has_source: Boolean(line),
      has_visual_cues: Boolean(line && visualRanges[visualRangeIndex]?.[0] <= position),
      source_text: line?.text || "",
      start_time: line?.start_time || translatedLine?.start_time || "",
      end_time: line?.end_time || translatedLine?.end_time || "",
      translated_start_time: translatedLine?.start_time || "",
      translated_end_time: translatedLine?.end_time || "",
      translated_text: translatedLine?.text || "",
      reference_subtitles: references,
      issue,
      status,
      reason_tags: reasonTags,
      batch_index: lineBatchIndex(job, issue, position),
    };
  });
  reviewLinesCache.set(job, { lines, byPosition: new Map(lines.map(line => [line.position, line])) });
  return lines;
}

function getLine(job, position) {
  getLines(job);
  return reviewLinesCache.get(job)?.byPosition.get(position) || null;
}

function normalizeReviewSearch(value) {
  return String(value ?? "").normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

function searchableSubtitleText(text) {
  const raw = normalizeReviewSearch(text);
  const plain = normalizeReviewSearch(subtitlePlainText(text));
  return raw === plain ? raw : `${raw}\n${plain}`;
}

function filteredLines(job) {
  const lines = getLines(job);
  const search = normalizeReviewSearch(currentSearch);
  const lineNumber = /^#\s*(\d+)$/.exec(search);
  if (currentFilter === "all" && !search) return lines;
  const entry = reviewLinesCache.get(job);
  const revision = search || currentFilter === "suspect" || currentFilter === "gender" ? reviewFilterRevision : 0;
  const cached = entry?.filtered;
  if (cached?.filter === currentFilter && cached.search === search && cached.revision === revision) return cached.lines;
  const results = lines.filter(line => {
    if (currentFilter === "gender" && !genderVisible(line)) return false;
    if (currentFilter === "flagged" && !["suspect", "error"].includes(line.status)) return false;
    if (currentFilter === "suspect") {
      const transientResolved = transientSuspectResolved.has(line.position)
        && ["auto_fixed", "manual_fixed"].includes(line.status);
      if (line.status !== "suspect" && !transientResolved) return false;
    }
    if (currentFilter === "error" && line.status !== "error") return false;
    if (currentFilter === "fixed" && !["auto_fixed", "manual_fixed"].includes(line.status)) return false;
    if (currentFilter === "edited" && line.status !== "manual_fixed") return false;
    if (currentFilter === "active" && !["translating", "provisional", "retrying"].includes(line.status)) return false;
    if (currentFilter === "pending" && line.status !== "pending") return false;
    if (currentFilter === "missing" && line.status !== "missing" && !line.reason_tags.includes("missing_output")) return false;
    if (currentFilter === "normal" && line.status !== "normal") return false;
    if (!search) return true;
    if (lineNumber) return line.position + 1 === Number(lineNumber[1]);
    line.searchText ??= [
      searchableSubtitleText(line.source_text),
      normalizeReviewSearch([line.start_time, line.end_time, line.status, statusLabel(line.status), ...line.reason_tags.map(compactReasonLabel)].join(" ")),
      ...line.reference_subtitles.map(item => normalizeReviewSearch([item.language, item.filename, item.text, item.alignment_mode].join(" "))),
    ].join("\n");
    const draft = lineDrafts.get(lineKey(line.position));
    return line.searchText.includes(search) || (draft === undefined
      ? (line.searchTranslation ??= searchableSubtitleText(line.translated_text)).includes(search)
      : searchableSubtitleText(draft).includes(search));
  });
  if (currentFilter === "gender") results.sort((a, b) => Number(b.gender.kind === "conflict") - Number(a.gender.kind === "conflict"));
  if (entry) entry.filtered = { filter: currentFilter, search, revision, lines: results };
  return results;
}

function countFilters(job) {
  const lines = getLines(job);
  const entry = reviewLinesCache.get(job);
  if (entry?.counts && entry.genderRevision === reviewFilterRevision) return entry.counts;
  const counts = Object.fromEntries([...VALID_REVIEW_FILTERS].map(key => [key, 0]));
  counts.all = lines.length;
  for (const line of lines) {
    if (line.gender && !genderChoice(line)?.dismissed) counts.gender += 1;
    if (["suspect", "error", "pending", "normal"].includes(line.status)) counts[line.status] += 1;
    if (["suspect", "error"].includes(line.status)) counts.flagged += 1;
    if (["translating", "provisional", "retrying"].includes(line.status)) counts.active += 1;
    if (["auto_fixed", "manual_fixed"].includes(line.status)) counts.fixed += 1;
    if (line.status === "manual_fixed") counts.edited += 1;
    if (line.status === "missing" || line.reason_tags.includes("missing_output")) counts.missing += 1;
  }
  if (entry) { entry.counts = counts; entry.genderRevision = reviewFilterRevision; }
  return counts;
}

function renderFilters(job) {
  const counts = countFilters(job);
  for (const button of filtersEl.querySelectorAll("[data-filter]")) {
    const key = button.dataset.filter;
    if (key === "gender") button.hidden = !job.gender_review;
    const active = currentFilter === key;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
    const count = button.querySelector("strong");
    if (count.textContent !== String(counts[key])) count.textContent = String(counts[key]);
  }
  if (!moreFiltersEl) return;
  for (const option of moreFiltersEl.options) {
    if (option.hasAttribute("data-compact-filter")) option.hidden = !compactReviewFilters.matches;
    const label = EXTRA_REVIEW_FILTERS[option.value];
    const text = label ? `${label} (${counts[option.value]})` : "";
    if (text && option.textContent !== text) option.textContent = text;
  }
  const selectedOption = [...moreFiltersEl.options].find(option => option.value === currentFilter);
  const extraFilterActive = Boolean(selectedOption && !selectedOption.hidden);
  const value = extraFilterActive ? currentFilter : "";
  if (moreFiltersEl.value !== value) moreFiltersEl.value = value;
  moreFiltersEl.classList.toggle("is-active", extraFilterActive);
}

function clearTransientSuspectResolved() {
  if (transientSuspectResolved.size) reviewFilterRevision += 1;
  transientSuspectResolved.clear();
}

function changeReviewFilter(filter) {
  if (!VALID_REVIEW_FILTERS.has(filter)) return;
  if (currentFilter === "suspect" && filter !== "suspect") clearTransientSuspectResolved();
  if (filter === "gender") {
    selectedPositions.clear();
    setSelectionMode(false, { render: false });
  }
  currentFilter = filter;
  const url = new URL(window.location.href);
  if (filter === "all") url.searchParams.delete("filter");
  else url.searchParams.set("filter", filter);
  window.history.replaceState(null, "", url);
  if (!currentJob) return;
  renderAll();
  tableBody.querySelector(`[data-row-position="${selectedPosition}"]`)?.scrollIntoView({ block: "nearest" });
}

function syncReviewSearchControl() {
  searchEl.closest(".review-search-box")?.classList.toggle("has-query", Boolean(searchEl.value));
  if (searchClearButton) searchClearButton.hidden = !searchEl.value;
}

function renderReviewSearchResults() {
  if (searchUpdateTimer !== null) window.clearTimeout(searchUpdateTimer);
  searchUpdateTimer = null;
  if (!currentJob) return;
  updateToolbarState(currentJob);
  renderTable(currentJob);
  renderSide(currentJob);
  scheduleReviewUiSave();
}

function clearReviewSearch() {
  currentSearch = "";
  searchEl.value = "";
  syncReviewSearchControl();
}

function reviewSrtDownload(job) {
  return job?.srt_download === undefined && job?.status === "completed" ? "full" : job?.srt_download;
}

async function downloadCurrentReview() {
  if (!reviewSrtDownload(currentJob) || reviewDownloadPending || reviewActionBusy()) return;
  reviewDownloadPending = true;
  updateToolbarState(currentJob);
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/download`);
    if (!response.ok) throw new Error("The translated subtitle is unavailable.");
    const { filename, content } = await response.json();
    const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showReviewToast("Downloading the current subtitle.", "success");
  } catch (error) {
    showReviewToast(error?.message || "Could not download the subtitle.", "error");
  } finally {
    reviewDownloadPending = false;
    updateToolbarState(currentJob);
  }
}

function updateToolbarState(job) {
  const flaggedLines = filteredLines(job)
    .filter(line => line.status === "suspect" || line.status === "error");
  const flaggedCount = flaggedLines.length;
  const rewriteCount = flaggedLines.filter(line => line.has_source).length;
  if (autoRewriteNextBtn) {
    autoRewriteNextBtn.disabled = !autoRewritePending && (!rewriteCount || reviewActionBusy());
    autoRewriteNextBtn.textContent = autoRewritePending
      ? `Stop Auto Rewrite${autoRewriteProgress ? ` · ${autoRewriteProgress.current}/${autoRewriteProgress.total}` : ""}`
      : `Auto Rewrite${rewriteCount ? ` (${rewriteCount})` : ""}`;
    if (autoRewritePending) autoRewriteNextBtn.setAttribute("aria-busy", "true");
    else autoRewriteNextBtn.removeAttribute("aria-busy");
  }
  if (prevFlaggedBtn) prevFlaggedBtn.disabled = !flaggedCount || reviewActionBusy();
  if (nextFlaggedBtn) nextFlaggedBtn.disabled = !flaggedCount || reviewActionBusy();
  if (downloadReviewButton) {
    const download = reviewSrtDownload(job);
    downloadReviewButton.disabled = !download || reviewActionBusy() || reviewDownloadPending;
    downloadReviewButton.textContent = download === "partial" ? "Download partial SRT" : "Download SRT";
    downloadReviewButton.title = download ? "Download the current translated subtitle" : "Available after the first translated cue";
  }
}

function renderReviewTableCells(line, columns, { source_language, target_language }) {
  const translated = lineDrafts.get(lineKey(line.position)) ?? line.translated_text;
  const keys = columns.map(column => column.key);
  const hasSource = keys.includes("subtitle") || keys.includes("source");
  const hasTranslation = keys.includes("subtitle") || keys.includes("translation");
  const sourceContent = hasSource
    ? line.source_text ? renderSubtitlePreview(line.source_text, { compact: true, language: source_language }) : '<span class="job-meta">Extra translated cue</span>'
    : "";
  const previewContent = hasTranslation
    ? translated ? renderSubtitlePreview(translated, { compact: true, language: target_language }) : `<span>${emptyTranslationLabel(line.status)}</span>`
    : "";

  const translationContent = markAgreement(previewContent, line);
  const renderCell = key => {
    switch (key) {
      case "line": return `<span class="review-card-label" aria-hidden="true">Line </span>${line.position + 1}${line.has_visual_cues ? '<span class="review-visual-icon review-visual-marker" title="Saved visual cues" aria-hidden="true"></span>' : ""}`;
      case "time": return `<div class="table-time">${escapeHtml(line.start_time && line.end_time ? `${line.start_time} – ${line.end_time}` : "—")}</div>`;
      case "status": return statusBadge(line.status) + genderBadge(line);
      case "reason": return `<div class="table-reasons">${renderReasonTags(line.reason_tags)}</div>`;
      case "subtitle": return `
        <div class="stacked-subtitle-pair">
          <div class="stacked-subtitle-part source"><span class="stacked-subtitle-label">Source</span>${sourceContent}</div>
          <div class="stacked-subtitle-part translation ${translated ? "" : "is-empty"}"><span class="stacked-subtitle-label">Translation</span>${translationContent}</div>
        </div>`;
      case "source": return `<div class="table-copy"><span class="review-card-label">Source </span>${sourceContent}</div>`;
      case "translation": return `<div class="table-copy ${translated ? "" : "is-empty"}"><span class="review-card-label">Translation </span>${translationContent}</div>`;
      case "refs": return `<div class="table-reference-summary">${summarizeReferenceInline(line.reference_subtitles)}</div>`;
      case "batch": return `<span class="review-card-label">Batch </span>${line.batch_index}`;
      default: return "";
    }
  };
  const selection = selectionMode
    ? `<td role="gridcell" class="review-selection-cell"><label>
        <input type="checkbox" tabindex="-1" data-review-select-row aria-label="Select line ${line.position + 1}" ${selectedPositions.has(line.position) ? "checked" : ""} />
      </label></td>`
    : "";
  return selection + keys.map(key => {
    const emptyReason = key === "reason" && !line.reason_tags.length;
    return `<td role="gridcell" data-column-cell="${key}"${emptyReason ? ' class="review-no-reason"' : ""}>${renderCell(key)}</td>`;
  }).join("");
}

function emptyTranslationLabel(status) {
  if (status === "pending") return "Waiting for translation";
  if (status === "translating") return "Model is translating this line";
  if (status === "manual_fixed") return "Subtitle removed";
  return "No translation returned";
}

function reviewPage(rows) {
  const size = reviewPageSize || Math.max(1, rows.length);
  const index = Math.max(0, rows.findIndex(line => line.position === selectedPosition));
  const page = Math.floor(index / size);
  return { size, page, start: page * size, count: Math.ceil(rows.length / size) };
}

function renderPagination(rows, { size, page, start, count }) {
  if (pagination) pagination.hidden = count <= 1;
  if (previousPageButton) previousPageButton.disabled = page <= 0;
  if (nextPageButton) nextPageButton.disabled = page >= count - 1;
  if (pageCountLabel && count > 1) pageCountLabel.textContent = `Page ${page + 1} of ${count}`;
  const end = Math.min(start + size, rows.length);
  const total = rows.length;
  const references = rows.filter(line => line.reference_subtitles.length).length;
  const range = count > 1 ? `Lines ${start + 1}–${end} of ${total}` : `${total} ${total === 1 ? "line" : "lines"}`;
  const summary = references ? `${range} · ${references} with references` : range;
  if (summaryEl.textContent !== summary) summaryEl.textContent = summary;
}

function setSelectionMode(enabled, { render = true } = {}) {
  if (selectionMode === enabled && render) return;
  selectionMode = enabled;
  selectionModeButton?.setAttribute("aria-pressed", String(enabled));
  if (selectionModeButton) selectionModeButton.textContent = enabled ? "Done selecting" : "Select lines";
  if (selectionBar) selectionBar.hidden = !enabled;
  renderTableStructure();
  if (render && currentJob) {
    if (!enabled) {
      selectedPositions.clear();
      selectionAnchorPosition = selectedPosition;
    }
    renderAll();
  }
}

function updateSelectionControls(rows) {
  if (!selectionMode) return;
  const chosen = rows.filter(line => selectedPositions.has(line.position)).length;
  const hiddenCount = selectedPositions.size - chosen;
  if (selectionCount) {
    const label = hiddenCount ? `${chosen} selected · ${hiddenCount} outside filter` : `${chosen} selected`;
    if (selectionCount.textContent !== label) selectionCount.textContent = label;
  }
  if (selectPageButton) selectPageButton.disabled = !rows.length || reviewActionBusy();
  if (clearSelectionButton) clearSelectionButton.disabled = !selectedPositions.size || reviewActionBusy();
  if (openSelectionButton) {
    openSelectionButton.textContent = bulkActionProgress ? "Review progress" : "Review selection";
    openSelectionButton.disabled = !bulkActionProgress && (!chosen || reviewActionBusy());
  }
}

function selectCurrentReviewPage() {
  if (!currentJob || reviewActionBusy()) return;
  const rows = filteredLines(currentJob);
  const { start, size } = reviewPage(rows);
  for (const line of rows.slice(start, start + size)) selectedPositions.add(line.position);
  syncRenderedSelection();
}

function openReviewSelection() {
  if (!currentJob || (reviewActionBusy() && !bulkActionProgress)) return;
  if (bulkActionProgress) {
    if (compactReview.matches) setMobileEditor(true);
    sideBody.querySelector("h2")?.focus();
    return;
  }
  const lines = selectedVisibleLines(currentJob);
  if (!lines.length) return;
  if (!lines.some(line => line.position === selectedPosition)) selectedPosition = lines[0].position;
  syncRenderedSelection();
  if (compactReview.matches) setMobileEditor(true);
  else sideBody.querySelector("h2")?.focus();
}

function moveReviewPage(direction) {
  if (!currentJob || reviewActionBusy()) return;
  const rows = filteredLines(currentJob);
  const { size, page } = reviewPage(rows);
  const firstLine = rows[(page + direction) * size];
  if (!firstLine) return;
  selectedPosition = firstLine.position;
  renderTable(currentJob);
  renderSide(currentJob);
  const wrap = reviewScrollContainer();
  if (wrap) wrap.scrollTop = 0;
  const active = document.activeElement;
  if (active === previousPageButton && active.disabled) nextPageButton?.focus();
  if (active === nextPageButton && active.disabled) previousPageButton?.focus();
  scheduleReviewUiSave();
}

function renderTable(job) {
  renderGenderBar(job);
  const columns = visibleReviewColumns();
  const rows = filteredLines(job);
  updateSelectionControls(rows);
  const focusedPosition = document.activeElement?.closest("[data-row-position]")?.dataset.rowPosition;
  tableEl?.setAttribute("aria-rowcount", String(rows.length + 1));
  if (!rows.length) {
    selectedPosition = null;
    renderPagination(rows, reviewPage(rows));
    tableBody.innerHTML = `<tr role="row"><td role="gridcell" colspan="${Math.max(1, columns.length + Number(selectionMode))}" class="job-meta review-empty-results">
      <strong>${currentFilter === "gender" && !currentSearch ? "No lines in this review" : "No matching subtitles"}</strong>
      <span>${currentFilter === "gender" && !currentSearch ? "Gender checks cover selected expressions only." : "Try another search or filter."}</span>
      <button type="button" class="ghost" id="review-clear-filters">Show all lines</button>
    </td></tr>`;
    return;
  }
  if (!rows.some(line => line.position === selectedPosition)) {
    selectedPosition = rows[0].position;
  }
  const page = reviewPage(rows);
  renderPagination(rows, page);
  tableBody.innerHTML = rows.slice(page.start, page.start + page.size).map((line, index) => {
    return `
      <tr role="row" class="review-row ${escapeHtml(line.status)} ${selectedPosition === line.position ? "is-selected" : ""} ${selectedPositions.has(line.position) ? "is-marked" : ""}"
          data-row-position="${escapeHtml(String(line.position))}"
          aria-rowindex="${page.start + index + 2}"
          tabindex="${selectedPosition === line.position ? "0" : "-1"}"
          aria-selected="${selectedPositions.has(line.position) || (!selectionMode && selectedPosition === line.position) ? "true" : "false"}"
          aria-label="Line ${escapeHtml(String(line.position + 1))}, ${escapeHtml(line.status.replaceAll("_", " "))}${line.has_visual_cues ? ", saved visual cues" : ""}">
        ${renderReviewTableCells(line, columns, job.settings || {})}
      </tr>
    `;
  }).join("");
  if (focusedPosition !== undefined) {
    const focus = tableBody.querySelector(`[data-row-position="${focusedPosition}"]`)
      || tableBody.querySelector(`[data-row-position="${selectedPosition}"]`);
    focus?.focus({ preventScroll: true });
  }
}

function reviewActionMeta(currentText, originalText) {
  const current = String(currentText ?? "");
  const original = String(originalText ?? "");
  if (current === original) {
    return { label: "Mark Resolved", mode: "resolve" };
  }
  if (!current.trim()) {
    return { label: "Remove Subtitle", mode: "remove" };
  }
  return { label: "Save Line", mode: "save" };
}

function selectedLine(job) {
  return getLine(job, selectedPosition);
}

function selectedVisibleLines(job) {
  return selectedPositions.size ? filteredLines(job).filter(line => selectedPositions.has(line.position)) : [];
}

function reviewActionBusy() {
  return lineActionPending || Boolean(bulkActionProgress) || autoRewritePending || batchCardOperationToken !== 0;
}

function replaceReviewInspector(markup, position) {
  const active = document.activeElement;
  const containsFocus = sideBody.contains(active);
  const focusId = containsFocus ? active.id : "";
  const selection = focusId && Number.isInteger(active.selectionStart)
    ? [active.selectionStart, active.selectionEnd, active.selectionDirection] : null;
  const samePosition = sideBody.dataset.position === String(position);
  sideBody.innerHTML = markup;
  sideBody.dataset.position = String(position);
  if (!samePosition && currentFilter === "gender") sideBody.scrollTop = 0;
  if (!samePosition || !focusId) return;
  const replacement = document.getElementById(focusId);
  if (replacement && !replacement.disabled) {
    replacement.focus({ preventScroll: true });
    if (selection) replacement.setSelectionRange(...selection);
  }
}

function visualCueState(line) {
  if (reviewVisualCue?.position !== line?.position) reviewVisualCue = null;
  if (!line?.has_visual_cues) return null;
  return reviewVisualCue ??= {
    position: line.position, open: reviewVisualCueOpen, loading: false, frames: null, index: 0,
    error: false, failedImage: "", retry: 0, attached: false,
  };
}

function visualCueTime(timestamp) {
  const seconds = Math.floor(timestamp / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = String(seconds % 60).padStart(2, "0");
  const time = hours ? `${hours}:${String(minutes).padStart(2, "0")}:${remainder}` : `${minutes}:${remainder}`;
  return timestamp % 1000 ? `${time}.${String(timestamp % 1000).padStart(3, "0")}` : time;
}

function activeVisualFrame(state) {
  const frame = state?.frames?.[state.index];
  return frame?.available && state.failedImage !== frame.id ? frame : null;
}

function renderVisualCue(state, actionBusy) {
  if (!state) return "";
  const frame = state.frames?.[state.index];
  const available = activeVisualFrame(state);
  const time = frame ? visualCueTime(frame.timestamp_ms) : "";
  const kind = frame?.kind === "scene" ? "Scene frame" : "Line frame";
  const frameUrl = available
    ? `/api/jobs/${encodeURIComponent(jobId)}/vision/frames/${encodeURIComponent(frame.id)}`
    : "";
  let content = "";
  if (state.open) {
    if (state.loading) content = '<p class="job-meta" role="status">Loading saved frames…</p>';
    else if (state.error) {
      content = '<p class="job-meta" role="status">Could not load saved visual cues.</p><button type="button" class="ghost" id="workspace-visual-retry">Retry</button>';
    } else if (!frame) content = '<p class="job-meta">No saved frames are available for this cue.</p>';
    else {
      const observation = frame.observation || {};
      content = `
        ${available ? `
          <a class="review-visual-image-link" id="workspace-visual-full" href="${frameUrl}" target="_blank" rel="noopener" title="Open full frame" aria-label="Open ${kind.toLowerCase()} at ${escapeHtml(time)} in a new tab">
            <img id="workspace-visual-image" src="${frameUrl}${state.retry ? `?retry=${state.retry}` : ""}" alt="${kind} at ${escapeHtml(time)}" decoding="async" />
          </a>` : `
          <div class="review-visual-unavailable">
            <p class="job-meta" role="status">The image for this frame is unavailable.</p>
            <button type="button" class="ghost" id="workspace-visual-retry" ${actionBusy ? "disabled" : ""}>Retry</button>
          </div>`}
        <div class="review-visual-navigation">
          <span class="review-visual-caption">${kind} · ${escapeHtml(time)}</span>
          ${state.frames.length > 1 ? `<div class="review-visual-stepper" role="group" aria-label="Saved frames">
            <button type="button" class="ghost" id="workspace-visual-previous" aria-label="Previous frame" ${state.index === 0 || actionBusy ? "disabled" : ""}>‹</button>
            <span class="job-meta">${state.index + 1} of ${state.frames.length}</span>
            <button type="button" class="ghost" id="workspace-visual-next" aria-label="Next frame" ${state.index === state.frames.length - 1 || actionBusy ? "disabled" : ""}>›</button>
          </div>` : ""}
        </div>
        ${observation.answer ? `<p class="review-visual-note"><strong>Saved observation</strong> ${escapeHtml(observation.answer)}</p>`
          : frame.scene_summary ? `<p class="review-visual-note"><strong>Scene summary</strong> ${escapeHtml(frame.scene_summary)}</p>` : ""}
        ${available ? `<label class="review-visual-attach">
          <input type="checkbox" id="workspace-visual-attach" ${state.attached ? "checked" : ""} ${actionBusy ? "disabled" : ""} />
          <span>Use this frame in retranslation <small>Requires an image-capable model</small></span>
        </label>` : ""}`;
    }
  }
  return `<section class="review-visual-cues" aria-label="Visual cues">
    <button type="button" class="ghost review-visual-toggle" id="workspace-visual-toggle" aria-controls="workspace-visual-content" aria-expanded="${state.open}">
      <span class="review-visual-icon" aria-hidden="true"></span>
      <span>Visual cues</span>
      ${state.attached && available ? `<span class="review-visual-attached">Frame ${escapeHtml(time)} selected</span>` : ""}
      <span class="review-visual-chevron" aria-hidden="true"></span>
    </button>
    <div id="workspace-visual-content" class="review-visual-content" ${state.open ? "" : "hidden"}>${content}</div>
  </section>`;
}

function revealVisualCue() {
  if (compactReview.matches && reviewVisualCue?.open) {
    const toggle = document.getElementById("workspace-visual-toggle");
    if (document.activeElement === toggle || document.activeElement === document.body) {
      toggle?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }
}

async function loadVisualCues(state, { reveal = false, renderLoading = true } = {}) {
  if (state.loading) return;
  const selectedId = state.frames?.[state.index]?.id;
  state.loading = true;
  state.error = false;
  if (renderLoading) renderSide(currentJob);
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/lines/${state.position}/visual-cues`, {
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("Could not load saved frames.");
    const { frames } = await response.json();
    state.frames = frames;
    const priorIndex = frames.findIndex(frame => frame.id === selectedId);
    const availableIndex = frames.findIndex(frame => frame.available);
    state.index = Math.max(0, priorIndex < 0 ? availableIndex : priorIndex);
    state.failedImage = "";
    if (priorIndex < 0 || !activeVisualFrame(state)) state.attached = false;
  } catch (_) {
    state.error = true;
  } finally {
    state.loading = false;
    if (reviewVisualCue === state) {
      renderSide(currentJob);
      if (reveal) revealVisualCue();
    }
  }
}

function renderSide(job) {
  const actionBusy = reviewActionBusy();
  const multiSelectedLines = selectedVisibleLines(job);
  updateCueNavigation(job, multiSelectedLines.length);
  if (bulkActionProgress) {
    const { title, completed, total, stopping } = bulkActionProgress;
    if (sideBody.dataset.position !== "bulk-progress") {
      replaceReviewInspector(`
        <div class="panel-head"><h2 id="workspace-bulk-progress-title" tabindex="-1">${escapeHtml(title)}</h2></div>
        <div class="review-bulk-progress">
          <progress aria-label="Selected subtitle progress" max="${total}"></progress>
          <p class="job-meta" id="workspace-bulk-progress-status" role="status"></p>
          <button type="button" class="ghost" id="workspace-stop-bulk">Stop after current line</button>
        </div>
      `, "bulk-progress");
    }
    sideBody.querySelector("progress").value = completed;
    const status = sideBody.querySelector("#workspace-bulk-progress-status");
    const text = `${completed} of ${total} processed${stopping ? " · Stopping after the current line…" : ""}`;
    if (status.textContent !== text) status.textContent = text;
    sideBody.querySelector("#workspace-stop-bulk").disabled = stopping;
    return;
  }
  if (multiSelectedLines.length > 1) {
    const suspectCount = multiSelectedLines.filter(line => line.status === "suspect").length;
    const errorCount = multiSelectedLines.filter(line => line.status === "error").length;
    const fixedCount = multiSelectedLines.filter(line => ["auto_fixed", "manual_fixed"].includes(line.status)).length;
    replaceReviewInspector(`
      <div class="panel-head">
        <div>
          <div class="mini-eyebrow">Multi Selection</div>
          <h2 tabindex="-1">${escapeHtml(String(multiSelectedLines.length))} Lines Selected</h2>
        </div>
      </div>
      <div class="review-side-meta">
        <span class="job-fact">Suspect ${escapeHtml(String(suspectCount))}</span>
        <span class="job-fact">Error ${escapeHtml(String(errorCount))}</span>
        <span class="job-fact">Fixed ${escapeHtml(String(fixedCount))}</span>
      </div>
      <div class="review-source-block">
        <div class="mini-eyebrow">Selection</div>
        <p>Use the same actions here for the whole selection. Click a single row if you want to go back to per-line review.</p>
      </div>
      <label class="review-instruction">
        <strong>Retranslate Instruction</strong>
        <input id="workspace-bulk-instruction" type="text" value="${escapeHtml(bulkInstructionDraft)}" placeholder="Optional instruction for selected lines" ${actionBusy ? "readonly" : ""} />
      </label>
      <div class="review-actions">
        <button type="button" class="ghost" id="workspace-clear-selection" ${actionBusy ? "disabled" : ""}>Clear Selection</button>
        <button type="button" class="ghost" id="workspace-bulk-retranslate" ${actionBusy ? "disabled aria-busy=\"true\"" : ""}>${actionBusy ? "Working…" : "Retranslate Selected"}</button>
        <button type="button" id="workspace-bulk-resolve" ${actionBusy ? "disabled aria-busy=\"true\"" : ""}>${actionBusy ? "Working…" : "Resolve Selected"}</button>
      </div>
    `, "multiple");
    return;
  }

  const line = selectedLine(job);
  const visual = visualCueState(line);
  if (visual?.open && !visual.frames && !visual.loading && !visual.error) {
    void loadVisualCues(visual, { renderLoading: false });
  }
  if (!line) {
    replaceReviewInspector('<p class="job-meta">Select a line to review it here.</p>', "none");
    return;
  }
  const draft = lineDrafts.get(lineKey(line.position)) ?? line.translated_text;
  const hasDraft = draft !== line.translated_text;
  const instruction = instructionDrafts.get(lineKey(line.position)) ?? "";
  const action = reviewActionMeta(draft, line.translated_text);
  const notes = line.issue?.notes || [];
  const canQueueRetranslation = job.status === "processing" || job.status === "queued";
  const withFrame = visual?.attached && activeVisualFrame(visual);
  const retranslateLabel = canQueueRetranslation
    ? (withFrame ? "Queue with frame" : "Queue Retranslate")
    : (withFrame ? "Retranslate with frame" : "Retranslate");
  const formattingNeedsAttention = !parseSubtitleFormatting(draft).valid
    || line.reason_tags.includes("formatting_mismatch");
  const editorOpen = rawEditorOpenPositions.has(line.position)
    || (formattingNeedsAttention && !rawEditorClosedPositions.has(line.position));
  const outputStart = line.translated_start_time || line.start_time;
  const outputEnd = line.translated_end_time || line.end_time;
  const retimed = outputStart && outputEnd && (outputStart !== line.start_time || outputEnd !== line.end_time);
  replaceReviewInspector(`
    <div class="panel-head">
      <div>
        <div class="mini-eyebrow">Selected Line</div>
        <h2 id="workspace-selected-line" tabindex="-1">Line ${escapeHtml(String(line.position + 1))}</h2>
      </div>
      <div class="review-line-head-actions">
        ${statusBadge(line.status)}
        <button type="button" id="workspace-copy-line-link" class="ghost" aria-label="Copy link to line ${line.position + 1}">Copy link</button>
      </div>
    </div>
    <div class="review-side-meta">
      <span class="job-fact">Batch ${escapeHtml(String(line.batch_index))}</span>
      <span class="job-fact">${escapeHtml(job.settings?.source_language || "src")} → ${escapeHtml(job.settings?.target_language || "tgt")}</span>
      ${(line.start_time && line.end_time) ? `<span class="job-fact">${retimed ? "Source " : ""}${escapeHtml(`${line.start_time} – ${line.end_time}`)}</span>` : ""}
      ${retimed ? `<span class="job-fact">Translation ${escapeHtml(`${outputStart} – ${outputEnd}`)}</span>` : ""}
    </div>
    ${line.reason_tags.length && currentFilter !== "gender" ? `<div class="review-reason-row">${renderReasonTags(line.reason_tags)}</div>` : ""}
    <div class="review-source-block">
      <div class="review-translation-header">
        <div class="mini-eyebrow">Source</div>
        ${line.source_text ? '<button type="button" class="ghost" id="workspace-copy-source" aria-label="Copy source subtitle">Copy</button>' : ""}
      </div>
      ${line.source_text ? `<div lang="${escapeHtml(job.settings?.source_language || "")}" dir="auto">${renderSubtitlePreview(line.source_text)}</div>`
        : '<p class="job-meta">Extra translated cue. There is no matching source line.</p>'}
    </div>
    <div class="review-translation-block">
      <div class="review-translation-header">
        <div class="mini-eyebrow">Translation</div>
        <div class="review-preview-actions">
          <button type="button" class="ghost" id="workspace-copy-translation" aria-label="Copy translated subtitle" ${draft ? "" : "disabled"}>Copy</button>
          <button type="button" class="ghost" id="workspace-edit-line" aria-controls="workspace-editor" aria-expanded="${editorOpen}">${editorOpen ? "Hide editor" : "Edit line"}</button>
        </div>
      </div>
      <div id="workspace-translation-preview" lang="${escapeHtml(job.settings?.target_language || "")}" dir="auto">${draft ? markAgreement(renderSubtitlePreview(draft), line) : `<p class="job-meta">${emptyTranslationLabel(line.status)}</p>`}</div>
    </div>
    ${editorOpen ? "" : genderInspector(job, line, actionBusy || hasDraft)}
    ${renderVisualCue(visual, actionBusy)}
    <section class="review-raw-editor" id="workspace-editor" aria-label="Translation editor" ${editorOpen ? "" : "hidden"}>
      <div class="review-format-tools" role="group" aria-label="Subtitle formatting">
        <button type="button" class="ghost" data-review-format="b" aria-label="Toggle bold" title="Toggle bold" ${actionBusy ? "disabled" : ""}><b>B</b></button>
        <button type="button" class="ghost" data-review-format="i" aria-label="Toggle italic" title="Toggle italic" ${actionBusy ? "disabled" : ""}><i>I</i></button>
        <button type="button" class="ghost" data-review-format="u" aria-label="Toggle underline" title="Toggle underline" ${actionBusy ? "disabled" : ""}><u>U</u></button>
        <button type="button" class="ghost" id="workspace-format-undo" ${actionBusy ? "disabled" : ""}
          ${reviewFormatUndo?.position === line.position && reviewFormatUndo.after === draft ? "" : "hidden"}>Undo formatting</button>
      </div>
      <label class="review-edit">
        <span class="sr-only">Raw translation text</span>
        <textarea id="workspace-translation" lang="${escapeHtml(job.settings?.target_language || "")}" dir="auto"
          aria-describedby="workspace-selected-line workspace-reading-metrics" ${actionBusy ? "readonly" : ""}>${escapeHtml(draft)}</textarea>
      </label>
      <div class="review-editor-meta">
        ${formattingNeedsAttention ? '<span class="subtitle-format-warning">Check formatting</span>' : ""}
        <span id="workspace-reading-metrics" class="job-meta">${subtitleReadingMetrics(draft, outputStart, outputEnd)}</span>
        <button type="button" class="ghost" id="workspace-discard-draft" ${actionBusy ? "disabled" : ""} ${hasDraft ? "" : "hidden"}>Discard draft</button>
      </div>
    </section>
    ${line.reference_subtitles.length ? renderReferenceLines(line.reference_subtitles) : ""}
    <div class="review-retranslate-group">
      <label class="review-instruction">
        <strong>Retranslate Instruction</strong>
        <input id="workspace-instruction" type="text" value="${escapeHtml(instruction)}" placeholder="Optional" ${actionBusy ? "readonly" : ""} />
      </label>
      <button type="button" class="ghost" id="workspace-retranslate" ${actionBusy || !line.has_source ? "disabled" : ""} ${actionBusy ? "aria-busy=\"true\"" : ""} ${!line.has_source ? "title=\"Extra output has no source cue to retranslate. Edit or remove it instead.\"" : ""}>${actionBusy ? "Working…" : retranslateLabel}</button>
    </div>
    ${notes.length ? `<div class="issue-notes">${notes.map(note => `<div>${escapeHtml(note)}</div>`).join("")}</div>` : ""}
    <div class="review-actions review-decision-bar">
      <button type="button" id="workspace-save" data-mode="${escapeHtml(action.mode)}" ${actionBusy ? "disabled aria-busy=\"true\"" : ""}>${actionBusy ? "Working…" : escapeHtml(action.label)}</button>
      <button type="button" class="ghost" id="workspace-batch-card" ${actionBusy || !line.has_source ? "disabled" : ""} ${!line.has_source ? "title=\"This extra output has no source batch.\"" : ""}>Batch Card</button>
      ${action.mode === "remove" ? "" : `<button type="button" class="danger ghost" id="workspace-remove" ${actionBusy ? "disabled" : ""}>Remove Subtitle</button>`}
    </div>
    <div class="review-keyboard-hint" aria-label="Keyboard shortcuts">
      <span><kbd>Alt</kbd><kbd>↑</kbd><kbd>↓</kbd> lines</span>
      <span><kbd>/</kbd> search</span>
      <span><kbd>Ctrl</kbd><kbd>S</kbd> save</span>
    </div>
  `, line.position);
}

function renderHeader(job) {
  const referenceTracks = Array.isArray(job?.reference_tracks) ? job.reference_tracks : [];
  titleEl.textContent = job.display_title || job.title || job.display_filename || job.filename || "Review";
  metaEl.textContent = `${job.display_filename || job.filename || "Job"} • ${job.settings?.source_language || "src"} → ${job.settings?.target_language || "tgt"} • ${job.settings?.model || "model"}${referenceTracks.length ? ` • ${referenceTracks.length} reference track(s)` : ""}`;
  const progress = formatProgress(job.progress || 0);
  if (progressStatusEl) {
    progressStatusEl.innerHTML = statusBadge(job.status || "queued");
  }
  if (progressValueEl) {
    progressValueEl.textContent = progress;
  }
  if (progressBarEl) {
    const numericProgress = Math.max(0, Math.min(100, Number(job.progress || 0)));
    const roundedProgress = Math.round(numericProgress);
    const sourceCount = Array.isArray(job.original_lines) ? job.original_lines.length : 0;
    const translatedCount = Array.isArray(job.translated_lines) ? job.translated_lines.length : 0;
    const review = job.job_kind === "review";
    const lineSummary = review ? `${sourceCount} source lines, ${translatedCount} translated lines`
      : sourceCount > 0 ? `${translatedCount} of ${sourceCount} lines translated` : "No source lines available";
    const valueText = `${lineSummary}, ${roundedProgress}% complete, ${statusLabel(job.status || "queued")}`;
    progressBarEl.style.width = `${numericProgress}%`;
    progressBarEl.parentElement?.setAttribute("role", "progressbar");
    progressBarEl.parentElement?.setAttribute("aria-label", review ? "Validation progress" : "Translation progress");
    progressBarEl.parentElement?.setAttribute("aria-valuemin", "0");
    progressBarEl.parentElement?.setAttribute("aria-valuemax", "100");
    progressBarEl.parentElement?.setAttribute("aria-valuenow", String(roundedProgress));
    progressBarEl.parentElement?.setAttribute("aria-valuetext", valueText);
  }
  if (progressCardEl) {
    progressCardEl.classList.toggle("is-idle", !["processing", "paused", "queued", "failed", "completed"].includes(job.status));
  }
}

function renderAll() {
  if (!currentJob) return;
  if (currentFilter === "gender" && !currentJob.gender_review) currentFilter = "all";
  syncReviewSearchControl();
  renderHeader(currentJob);
  renderFilters(currentJob);
  updateToolbarState(currentJob);
  renderTable(currentJob);
  renderSide(currentJob);
  scheduleReviewUiSave();
}

function reviewHasActiveEditor() {
  const activeEditor = document.activeElement;
  const isEditable = activeEditor instanceof HTMLInputElement
    || activeEditor instanceof HTMLTextAreaElement
    || activeEditor instanceof HTMLSelectElement
    || activeEditor?.getAttribute?.("contenteditable") === "true";
  return Boolean(isEditable && activeEditor.closest(".review-side-body"))
    || Boolean(snapshotDialog.open) || Boolean(columnDialog?.open) || Boolean(resizingColumn);
}

function applyFetchedReviewJob() {
  if (!currentJob || reviewHasActiveEditor()) {
    pendingReviewRender = true;
    return;
  }
  pendingReviewRender = false;
  restoreReviewUiState();
  const linkedPosition = /^\d+$/.test(requestedReviewLine || "") ? Number(requestedReviewLine) - 1 : null;
  const linkedLine = linkedPosition === null ? null : getLine(currentJob, linkedPosition);
  requestedReviewLine = null;
  if (linkedLine) {
    clearReviewSearch();
    if (!VALID_REVIEW_FILTERS.has(requestedReviewFilter) || !filteredLines(currentJob).includes(linkedLine)) {
      currentFilter = "all";
      const url = new URL(window.location.href);
      url.searchParams.delete("filter");
      window.history.replaceState(null, "", url);
    }
    selectedPosition = linkedPosition;
    selectedPositions.clear();
    selectionAnchorPosition = linkedPosition;
    openBatchIndex = null;
    reviewScrollRestorePending = false;
  }
  renderAll();
  if (linkedLine) {
    tableBody.querySelector(`[data-row-position="${linkedPosition}"]`)?.scrollIntoView({ block: "center" });
    if (compactReview.matches) setMobileEditor(true);
  }
  if (openBatchIndex !== null) {
    const batch = deriveBatchInfo(currentJob, openBatchIndex);
    if (batch) {
      void loadBatchCard(openBatchIndex);
    } else {
      openBatchIndex = null;
      saveReviewUiState();
      if (snapshotDialog.open) snapshotDialog.close();
    }
  }
  requestAnimationFrame(() => restoreReviewScrollState());
}

async function fetchJob({ force = false } = {}) {
  if (reviewMutationDepth > 0) return;
  if (reviewFetchInFlight && !force) return;
  const sequence = ++reviewFetchSequence;
  if (force) reviewFetchController?.abort();
  const controller = new AbortController();
  reviewFetchController = controller;
  let timedOut = false;
  const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 12000);
  reviewFetchInFlight = true;
  if (force) setReviewSyncStatus("Syncing…", "syncing");
  try {
    const response = await fetch(`/api/jobs/${jobId}?view=review`, { signal: controller.signal });
    if (sequence !== reviewFetchSequence) return;
    if (!response.ok) {
      if (response.status === 404) {
        currentJob = null;
        lastReviewPayload = "";
        pendingReviewRender = false;
        if (pagination) pagination.hidden = true;
        if (downloadReviewButton) downloadReviewButton.disabled = true;
        for (const button of [prevFlaggedBtn, nextFlaggedBtn, autoRewriteNextBtn]) {
          if (button) button.disabled = true;
        }
        titleEl.textContent = "Review Workspace";
        metaEl.textContent = "Job not found";
        tableBody.innerHTML = `<tr role="row"><td role="gridcell" colspan="${Math.max(1, visibleReviewColumns().length + Number(selectionMode))}" class="job-meta">Job not found.</td></tr>`;
        sideBody.innerHTML = `<p class="job-meta">This review workspace could not load the job.</p>`;
        setMobileEditor(false);
        setReviewSyncStatus("Job not found", "error");
        return;
      }
      throw new Error(`Server returned ${response.status}`);
    }
    const payload = await response.text();
    if (sequence !== reviewFetchSequence) return;
    const changed = payload !== lastReviewPayload;
    if (changed) {
      currentJob = JSON.parse(payload);
      lastReviewPayload = payload;
      pendingReviewRender = true;
    }
    if (changed || pendingReviewRender || force) applyFetchedReviewJob();
    const recovered = reviewConnectionFailed;
    reviewConnectionFailed = false;
    if (pendingReviewRender) setReviewSyncStatus("Update ready", "paused", "New job data will appear after you leave the editor.");
    else setReviewSyncStatus("Live");
    if (recovered) showReviewToast("Connection restored. Review data is current.", "success");
  } catch (error) {
    if (error?.name === "AbortError" && !timedOut) return;
    if (sequence !== reviewFetchSequence) return;
    setReviewSyncStatus("Offline · retrying", "error");
    if (!reviewConnectionFailed) {
      showReviewToast("Could not refresh the job. Your local drafts are preserved while the app retries.", "error");
    }
    reviewConnectionFailed = true;
  } finally {
    window.clearTimeout(timeout);
    if (reviewFetchController === controller) {
      reviewFetchController = null;
      reviewFetchInFlight = false;
    }
  }
}

function pauseReviewPollingForMutation(message = "Saving…") {
  reviewMutationDepth += 1;
  if (reviewMutationDepth === 1) {
    reviewFetchSequence += 1;
    reviewFetchController?.abort();
    reviewFetchController = null;
    reviewFetchInFlight = false;
    setReviewSyncStatus(message, "syncing");
  }
}

function finishReviewMutation({ refresh = true, status = "Live", tone = "live" } = {}) {
  reviewMutationDepth = Math.max(0, reviewMutationDepth - 1);
  if (reviewMutationDepth > 0) return;
  setReviewSyncStatus(status, tone);
  if (tone === "live" && isEmbeddedWorkspace) {
    window.parent.postMessage({ type: "subtitle-studio:job-updated", jobId }, window.location.origin);
  }
  if (refresh) void fetchJob({ force: true });
}

async function saveLine(mode = "save") {
  if (!currentJob || selectedPosition === null || reviewActionBusy()) return;
  lineActionPending = true;
  const currentPosition = selectedPosition;
  const nextPosition = advanceAfterEdit ? nextVisibleWorkflowPosition(currentJob, currentPosition) : null;
  const priorLine = selectedLine(currentJob);
  const editor = document.getElementById("workspace-translation");
  const editorValue = editor?.value ?? priorLine?.translated_text ?? "";
  const restoreEditorFocus = editor && document.activeElement === editor;
  if (editor) editor.readOnly = true;
  const translation = mode === "remove" ? "" : editorValue;
  const actionButton = document.getElementById("workspace-save");
  pauseReviewPollingForMutation(mode === "remove" ? "Removing subtitle…" : "Saving line…");
  updateToolbarState(currentJob);
  if (actionButton) {
    actionButton.disabled = true;
    actionButton.setAttribute("aria-busy", "true");
  }
  for (const button of sideBody.querySelectorAll("#workspace-remove, #workspace-retranslate, #workspace-batch-card, #workspace-discard-draft, #workspace-format-undo, [data-review-format]")) {
    button.disabled = true;
  }
  try {
    const response = await fetch(`/api/jobs/${jobId}/lines/${currentPosition}?view=review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: translation, resolution_mode: mode }),
    });
    if (!response.ok) throw new Error("Could not update subtitle line.");
    currentJob = await response.json();
  } catch (error) {
    showReviewToast(error?.message || "Could not update subtitle line.", "error");
    setReviewSyncStatus("Changes not saved", "error");
    if (actionButton) {
      actionButton.disabled = false;
      actionButton.removeAttribute("aria-busy");
    }
    lineActionPending = false;
    const refocus = restoreEditorFocus && document.activeElement === editor;
    updateToolbarState(currentJob);
    renderSide(currentJob);
    if (refocus) setTranslationEditorOpen(true);
    finishReviewMutation({ refresh: false, status: "Changes not saved", tone: "error" });
    return;
  }
  lastReviewPayload = "";
  lineActionPending = false;
  finishReviewMutation();
  lineDrafts.delete(lineKey(currentPosition));
  reviewFilterRevision += 1;
  if (reviewFormatUndo?.position === currentPosition) reviewFormatUndo = null;
  const updatedLine = getLine(currentJob, currentPosition);
  if (
    currentFilter === "suspect"
    && priorLine?.status === "suspect"
    && updatedLine
    && ["auto_fixed", "manual_fixed"].includes(updatedLine.status)
  ) {
    transientSuspectResolved.add(updatedLine.position);
  }
  if (selectedPosition === currentPosition && nextPosition !== null && nextPosition !== currentPosition) {
    selectedPosition = nextPosition;
  }
  const refocus = restoreEditorFocus && document.activeElement === editor;
  renderAll();
  tableBody.querySelector(`[data-row-position="${selectedPosition}"]`)?.scrollIntoView({ block: "nearest" });
  if (refocus) setTranslationEditorOpen(true);
  showReviewToast(mode === "remove" ? `Line ${currentPosition + 1} removed.` : `Line ${currentPosition + 1} saved.`, "success");
}

async function confirmRemoveSelectedSubtitle() {
  if (!currentJob || selectedPosition === null || reviewActionBusy()) return;
  const position = selectedPosition;
  const line = getLine(currentJob, position);
  const confirmed = await requestReviewConfirmation({
    title: `Remove subtitle line ${position + 1}?`,
    message: `The translated subtitle text will be cleared from this line. The source timing and source text remain available so you can restore or retranslate it later.${line?.translated_text ? "" : " This line is already empty."}`,
    confirmLabel: "Remove Subtitle",
  });
  if (!confirmed || selectedPosition !== position) return;
  await saveLine("remove");
}

async function saveLineAt(position, text, mode = "save", expectedText) {
  if (!currentJob) return false;
  const priorLine = getLine(currentJob, position);
  let mutationSucceeded = false;
  pauseReviewPollingForMutation("Saving selected lines…");
  try {
    const response = await fetch(`/api/jobs/${jobId}/lines/${position}?view=review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, resolution_mode: mode, expected_text: expectedText }),
    });
    if (response.status === 409) throw new Error("This line changed. Refresh to see the latest translation.");
    if (!response.ok) throw new Error(`Could not update line ${position + 1}.`);
    currentJob = await response.json();
    lastReviewPayload = "";
    lineDrafts.delete(lineKey(position));
    reviewFilterRevision += 1;
    if (reviewFormatUndo?.position === position) reviewFormatUndo = null;
    const updatedLine = getLine(currentJob, position);
    if (
      currentFilter === "suspect"
      && priorLine?.status === "suspect"
      && updatedLine
      && ["auto_fixed", "manual_fixed"].includes(updatedLine.status)
    ) {
      transientSuspectResolved.add(updatedLine.position);
      reviewFilterRevision += 1;
    }
    mutationSucceeded = true;
    return true;
  } catch (error) {
    showReviewToast(error?.message || `Could not update line ${position + 1}.`, "error");
    return false;
  } finally {
    finishReviewMutation({
      refresh: false,
      status: mutationSucceeded ? "Live" : "Changes not saved",
      tone: mutationSucceeded ? "live" : "error",
    });
  }
}

async function retranslateLineAt(position, instruction = "", visualFrameId = "") {
  if (!currentJob || position === null || position === undefined) return false;
  const nextPosition = advanceAfterEdit && !bulkActionProgress && !autoRewritePending
    ? nextVisibleWorkflowPosition(currentJob, position)
    : null;
  const priorLine = getLine(currentJob, position);
  let mutationSucceeded = false;
  instructionDrafts.set(lineKey(position), instruction);
  pauseReviewPollingForMutation("Retranslating line…");
  try {
    const response = await fetch(`/api/jobs/${jobId}/lines/${position}/retranslate?view=review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ extra_instruction: instruction, ...(visualFrameId ? { visual_frame_id: visualFrameId } : {}) }),
    });
    if (response.status === 409) throw new Error("The subtitle changed during retranslation. The newer edit was kept.");
    if (!response.ok) {
      const failure = visualFrameId ? await response.json().catch(() => null) : null;
      throw new Error(typeof failure?.detail === "string" ? failure.detail : "Could not retranslate subtitle line.");
    }
    const data = await response.json();
    currentJob = data.job;
    lastReviewPayload = "";
    instructionDrafts.delete(lineKey(position));
    if (visualFrameId && reviewVisualCue?.position === position) reviewVisualCue.attached = false;
    const updatedLine = getLine(currentJob, position);
    if (
      currentFilter === "suspect"
      && priorLine?.status === "suspect"
      && updatedLine
      && ["auto_fixed", "manual_fixed"].includes(updatedLine.status)
    ) {
      transientSuspectResolved.add(updatedLine.position);
    }
    if (selectedPosition === position && nextPosition !== null && nextPosition !== position) selectedPosition = nextPosition;
    renderAll();
    tableBody.querySelector(`[data-row-position="${selectedPosition}"]`)?.scrollIntoView({ block: "nearest" });
    if (!bulkActionProgress && !autoRewritePending) {
      showReviewToast(data.message || (data.queued ? "Retranslation queued." : "Retranslation finished."), "success");
    }
    mutationSucceeded = true;
    return true;
  } catch (error) {
    showReviewToast(error?.message || "Could not retranslate subtitle line.", "error");
    return false;
  } finally {
    finishReviewMutation({
      refresh: false,
      status: mutationSucceeded ? "Live" : "Retranslation failed",
      tone: mutationSucceeded ? "live" : "error",
    });
  }
}

function selectedVisiblePositions(job = currentJob) {
  if (!job) return [];
  const visible = new Set(filteredLines(job).map(line => line.position));
  return [...selectedPositions].filter(position => visible.has(position));
}

async function runBulkReviewAction(positions, { title, successMessage }, mutate) {
  if (!positions.length || reviewActionBusy()) return;
  const progress = { title, total: positions.length, completed: 0, stopping: false };
  const focusProgress = sideBody.contains(document.activeElement);
  bulkActionProgress = progress;
  pauseReviewPollingForMutation(`${title}…`);
  renderAll();
  if (focusProgress) document.getElementById("workspace-stop-bulk")?.focus();
  let failedPosition = null;
  try {
    for (const position of positions) {
      if (progress.stopping) break;
      if (!await mutate(position)) {
        failedPosition = position;
        break;
      }
      progress.completed += 1;
      setReviewSyncStatus(`${title} · ${progress.completed}/${progress.total}`, "syncing");
      renderSide(currentJob);
    }
  } finally {
    const restoreFocus = sideBody.contains(document.activeElement);
    bulkActionProgress = null;
    finishReviewMutation();
    renderAll();
    if (restoreFocus) {
      const fallback = compactReview.matches ? backToListButton : searchEl;
      (sideBody.querySelector("h2") || fallback)?.focus();
    }
    if (failedPosition !== null) {
      showReviewToast(`Stopped at line ${failedPosition + 1}. ${progress.completed} of ${progress.total} processed.`, "error");
    } else if (progress.completed === progress.total) {
      showReviewToast(successMessage(progress.completed), "success");
    } else if (progress.stopping) {
      showReviewToast(`Stopped after ${progress.completed} of ${progress.total} selected lines.`);
    }
  }
}

async function bulkResolveSelected() {
  const positions = selectedVisiblePositions();
  await runBulkReviewAction(positions, {
    title: "Resolving selected lines",
    successMessage: count => `Resolved ${count} subtitle lines.`,
  }, position => {
    const line = getLine(currentJob, position);
    const text = lineDrafts.get(lineKey(position)) ?? line?.translated_text ?? "";
    return saveLineAt(position, text, "resolve");
  });
}

async function bulkRetranslateSelected(extraInstruction = "") {
  if (!currentJob || reviewActionBusy()) return;
  const selected = selectedVisiblePositions();
  const sourcePositions = new Set(getLines(currentJob).filter(line => line.has_source).map(line => line.position));
  const positions = selected.filter(position => sourcePositions.has(position));
  if (!positions.length) return;
  if (positions.length < selected.length) {
    showReviewToast(`${selected.length - positions.length} extra-output cue(s) skipped because they have no source line.`, "warning");
  }
  await runBulkReviewAction(positions, {
    title: "Retranslating selected lines",
    successMessage: count => `Sent ${count} retranslation requests.`,
  }, position => retranslateLineAt(position, extraInstruction));
}

function clearSelectedRows() {
  if (reviewActionBusy()) return;
  selectedPositions.clear();
  selectionAnchorPosition = null;
  syncRenderedSelection(selectedPosition);
}

function syncRenderedSelection(focusPosition = null) {
  if (selectedPosition !== null && !tableBody.querySelector(`[data-row-position="${selectedPosition}"]`)) {
    renderTable(currentJob);
  }
  for (const row of tableBody.querySelectorAll("[data-row-position]")) {
    const position = Number(row.dataset.rowPosition);
    const current = position === selectedPosition;
    const marked = selectedPositions.has(position);
    row.classList.toggle("is-selected", current);
    row.classList.toggle("is-marked", marked);
    row.tabIndex = current ? 0 : -1;
    row.setAttribute("aria-selected", String(marked || (!selectionMode && current)));
    const checkbox = row.querySelector("[data-review-select-row]");
    if (checkbox) checkbox.checked = marked;
  }
  updateSelectionControls(filteredLines(currentJob));
  renderSide(currentJob);
  if (sideBody) sideBody.scrollTop = 0;
  scheduleReviewUiSave();
  if (focusPosition !== null) {
    tableBody.querySelector(`[data-row-position="${focusPosition}"]`)?.focus({ preventScroll: true });
  }
}

function setMobileEditor(open) {
  if (open && !compactReview.matches) return;
  const wasOpen = document.body.hasAttribute("data-review-mobile-editor");
  if (wasOpen === open) return;
  if (open) listScrollTop = window.scrollY;
  document.body.toggleAttribute("data-review-mobile-editor", open);
  if (open) {
    window.scrollTo({ top: 0, behavior: "instant" });
    backToListButton?.focus({ preventScroll: true });
    return;
  }
  window.scrollTo({ top: listScrollTop, behavior: "instant" });
  const row = tableBody.querySelector(`[data-row-position="${selectedPosition}"]`);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: "nearest" });
}

function setTranslationEditorOpen(open) {
  const editor = document.getElementById("workspace-editor");
  const button = document.getElementById("workspace-edit-line");
  if (!editor || !button || selectedPosition === null) return;
  const position = selectedPosition;
  if (open) {
    rawEditorOpenPositions.add(position);
    rawEditorClosedPositions.delete(position);
  } else {
    rawEditorOpenPositions.delete(position);
    rawEditorClosedPositions.add(position);
  }
  editor.hidden = !open;
  button.textContent = open ? "Hide editor" : "Edit line";
  button.setAttribute("aria-expanded", String(open));
  if (open) document.getElementById("workspace-translation")?.focus();
  scheduleReviewUiSave();
}

function applyReviewFormatting(tag) {
  const line = selectedLine(currentJob);
  const editor = document.getElementById("workspace-translation");
  if (!line || !editor || editor.readOnly || reviewActionBusy()) return;
  const { value, selectionStart, selectionEnd } = editor;
  const change = planSubtitleFormatting(value, selectionStart, selectionEnd, tag);
  if (!change) {
    showReviewToast("That selection would leave the subtitle formatting invalid.", "warning");
    editor.focus();
    return;
  }
  reviewFormatUndo = { position: line.position, before: value, after: change.next, selectionStart, selectionEnd };
  editor.setRangeText(change.text, change.from, change.to);
  editor.focus();
  editor.setSelectionRange(change.selectionStart, change.selectionEnd);
  updateSubtitleDraft(line, editor.value);
}

function undoReviewFormatting() {
  const line = selectedLine(currentJob);
  const editor = document.getElementById("workspace-translation");
  const undo = reviewFormatUndo;
  if (!line || !editor || !undo || editor.readOnly || reviewActionBusy()
      || undo.position !== line.position || undo.after !== editor.value) return false;
  reviewFormatUndo = null;
  editor.value = undo.before;
  editor.focus();
  editor.setSelectionRange(undo.selectionStart, undo.selectionEnd);
  updateSubtitleDraft(line, editor.value);
  return true;
}

function updateCueNavigation(job, selectionSize) {
  const rows = filteredLines(job);
  const index = rows.findIndex(line => line.position === selectedPosition);
  const unavailable = selectionSize > 1 || reviewActionBusy();
  if (previousLineButton) previousLineButton.disabled = unavailable || index <= 0;
  if (nextLineButton) nextLineButton.disabled = unavailable || index < 0 || index >= rows.length - 1;
}

function moveToAdjacentCue(direction, { keyboard = false } = {}) {
  if (reviewActionBusy() || !currentJob || selectedVisiblePositions().length > 1) return;
  const rows = filteredLines(currentJob);
  const index = rows.findIndex(line => line.position === selectedPosition);
  const next = rows[index + direction];
  if (index < 0 || !next) return;
  const previousFocus = keyboard && sideBody.contains(document.activeElement) ? document.activeElement.id : "";
  selectedPosition = next.position;
  selectedPositions.clear();
  selectionAnchorPosition = selectedPosition;
  syncRenderedSelection();
  if (previousFocus === "workspace-translation") setTranslationEditorOpen(true);
  else if (previousFocus) (document.getElementById(previousFocus) || sideBody.querySelector("h2"))?.focus();
}

function applyRowSelection(position, event, { toggle = false } = {}) {
  if (reviewActionBusy()) return;
  const rows = filteredLines(currentJob).map(line => line.position);
  const isToggle = toggle || event.metaKey || event.ctrlKey;
  const isRange = event.shiftKey;

  if (isRange && selectionAnchorPosition !== null) {
    const startIndex = rows.indexOf(selectionAnchorPosition);
    const endIndex = rows.indexOf(position);
    if (startIndex !== -1 && endIndex !== -1) {
      if (!isToggle) {
        selectedPositions.clear();
      }
      const [from, to] = startIndex < endIndex ? [startIndex, endIndex] : [endIndex, startIndex];
      for (let index = from; index <= to; index += 1) {
        selectedPositions.add(rows[index]);
      }
    } else {
      selectedPositions.clear();
      selectedPositions.add(position);
    }
  } else if (isToggle) {
    if (selectedPositions.has(position)) {
      selectedPositions.delete(position);
    } else {
      selectedPositions.add(position);
    }
    selectionAnchorPosition = position;
  } else {
    selectedPositions.clear();
    selectedPositions.add(position);
    selectionAnchorPosition = position;
  }

  selectedPosition = position;
  const openEditor = (event.type === "click" || event.key === "Enter") && !isToggle && !isRange;
  const mobileEditor = openEditor && compactReview.matches;
  syncRenderedSelection(mobileEditor || event.key === "Enter" ? null : position);
  if (mobileEditor) setMobileEditor(true);
  if (event.key === "Enter" && openEditor) setTranslationEditorOpen(true);
}

function lineAtReviewTime(job, milliseconds) {
  let nearest = null;
  let distance = Infinity;
  for (const line of getLines(job)) {
    const start = parseCueTimestamp(line.translated_start_time || line.start_time);
    const end = parseCueTimestamp(line.translated_end_time || line.end_time);
    if (start === null || end === null || end < start) continue;
    if (milliseconds >= start && milliseconds < end) return { line, exact: true };
    const gap = Math.min(Math.abs(milliseconds - start), Math.abs(milliseconds - end));
    if (gap < distance) {
      nearest = line;
      distance = gap;
    }
  }
  return { line: nearest, exact: false };
}

function jumpToLine(value) {
  if (!currentJob || reviewActionBusy()) return;
  const query = String(value ?? "").trim();
  const lineNumber = /^#?(\d+)$/.exec(query);
  const time = parseCueTimestamp(query);
  const result = time !== null
    ? lineAtReviewTime(currentJob, time)
    : { line: lineNumber ? getLine(currentJob, Number(lineNumber[1]) - 1) : null, exact: true };
  if (!result.line) {
    const message = lineNumber ? `Line ${lineNumber[1]} is outside this subtitle.`
      : time !== null ? "This file does not have any subtitle timestamps."
      : "Enter a line number or timestamp, such as 2:30.";
    setJumpFeedback(message);
    jumpLineEl?.focus();
    return;
  }
  setJumpFeedback();
  const { position } = result.line;
  const outsideFilter = !filteredLines(currentJob).includes(result.line);
  if (outsideFilter) {
    clearReviewSearch();
    if (currentFilter === "suspect") clearTransientSuspectResolved();
    currentFilter = "all";
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete("filter");
    window.history.replaceState(null, "", nextUrl);
  }
  if (!result.exact) showReviewToast(`No subtitle at ${query}. Jumped to the nearest line.`);
  else if (outsideFilter) showReviewToast("Cleared the current filter to reveal that line.");
  selectedPosition = position;
  if (!selectionMode) {
    selectedPositions.clear();
    selectedPositions.add(position);
    selectionAnchorPosition = position;
  }
  renderAll();
  requestAnimationFrame(() => {
    const row = tableBody.querySelector(`[data-row-position="${position}"]`);
    row?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    row?.focus({ preventScroll: true });
  });
}

function setJumpFeedback(message = "") {
  if (jumpFeedback) {
    jumpFeedback.textContent = message;
    jumpFeedback.hidden = !message;
  }
  if (message) jumpLineEl?.setAttribute("aria-invalid", "true");
  else jumpLineEl?.removeAttribute("aria-invalid");
}

async function retranslateLine() {
  if (!currentJob || selectedPosition === null || reviewActionBusy()) return;
  if (!selectedLine(currentJob)?.has_source) {
    showReviewToast("This extra output has no source cue to retranslate. Edit or remove it instead.", "warning");
    return;
  }
  const instruction = document.getElementById("workspace-instruction")?.value || "";
  const visual = visualCueState(selectedLine(currentJob));
  const frameId = visual?.attached ? activeVisualFrame(visual)?.id : "";
  lineActionPending = true;
  updateToolbarState(currentJob);
  renderSide(currentJob);
  try {
    await retranslateLineAt(selectedPosition, instruction, frameId);
  } finally {
    lineActionPending = false;
    updateToolbarState(currentJob);
    renderSide(currentJob);
  }
}

async function copyReviewLineLink() {
  if (selectedPosition === null) return;
  const position = selectedPosition;
  const url = new URL(`/review/${encodeURIComponent(jobId)}`, window.location.origin);
  url.searchParams.set("line", String(position + 1));
  if (isEmbeddedWorkspace || returnToModern) url.searchParams.set("from", "modern");
  await copyReviewValue(url.href, `Link to line ${position + 1} copied.`, `Link to subtitle line ${position + 1}`);
}

async function copyReviewValue(value, successMessage, label) {
  if (!value || selectedPosition === null) return;
  const position = selectedPosition;
  const visibleCueUnchanged = () => selectedPosition === position && sideBody.dataset.position === String(position);
  try {
    await navigator.clipboard.writeText(value);
    if (!visibleCueUnchanged()) return;
    document.getElementById("workspace-copy-fallback")?.remove();
    showReviewToast(successMessage, "success");
  } catch (_) {
    if (!visibleCueUnchanged()) return;
    const field = document.getElementById("workspace-copy-fallback") || document.createElement("textarea");
    field.id = "workspace-copy-fallback";
    field.readOnly = true;
    field.rows = 2;
    field.dir = "auto";
    field.value = value;
    field.setAttribute("aria-label", label);
    const header = sideBody.querySelector(".panel-head");
    if (!field.isConnected) header?.after(field);
    field.focus();
    field.select();
    showReviewToast("Use your browser’s Copy command to copy the selected text.");
  }
}

function snapshotDraftKey(batchIndex) {
  return `${jobId}:batch:${batchIndex}`;
}

function renderSnapshotDialog(job, batchIndex) {
  const batch = loadedBatchSnapshots.get(Number(batchIndex)) || deriveBatchInfo(job, batchIndex);
  snapshotTitle.textContent = `Batch ${batchIndex} Card`;
  if (!batch) {
    snapshotBody.innerHTML = `<p class="job-meta">No batch data available.</p>`;
    saveSnapshotBtn.disabled = true;
    generateSnapshotBtn.disabled = true;
    discardSnapshotBtn.hidden = true;
    return;
  }
  const draftKey = snapshotDraftKey(batchIndex);
  contextDraftBaselines.set(draftKey, normalizeContextInput(batch.input_context || batch.session_context || job.session_context || {}));
  const currentDraft = contextDrafts.get(draftKey) || normalizeContextInput(batch.input_context || batch.session_context || job.session_context || {});
  snapshotBody.innerHTML = renderContextEditor("workspace-snapshot", currentDraft, `
    <div class="snapshot-meta-row">
      <span class="job-fact">Batch ${escapeHtml(String(batchIndex))}</span>
      <span class="job-fact">Lines ${escapeHtml(String(batch.start_position + 1))} to ${escapeHtml(String(batch.end_position + 1))}</span>
      <span class="job-fact">${batch.has_snapshot ? "Saved snapshot" : "Derived from batch index"}</span>
    </div>
    <section class="context-editor-preview secondary">
      <div class="mini-eyebrow">Saved Output Card</div>
      <div class="snapshot-preview">
        ${batch.has_snapshot ? renderSessionSnapshot(batch.output_context) : `<div class="tile"><div class="mini-eyebrow">No Saved Output</div><p>You can generate and save a card for this batch.</p></div>`}
      </div>
    </section>
  `);
  const operationPending = batchCardOperationToken !== 0;
  window.ContextEditorSections?.enhance(snapshotBody, "workspace-snapshot");
  window.ContextEditorSections?.setBusy(snapshotBody, operationPending);
  saveSnapshotBtn.disabled = operationPending;
  generateSnapshotBtn.disabled = operationPending;
  updateBatchContextDraftState();
}

function updateBatchContextDraftState() {
  const dirty = openBatchIndex !== null && contextDrafts.has(snapshotDraftKey(openBatchIndex));
  discardSnapshotBtn.hidden = !dirty;
  if (!document.body.matches(".modern-embedded-tool, .modern-tool-ui")) return;
  const actions = snapshotDialog.querySelector(".dialog-form > .actions");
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

function rememberBatchContextDraft(scope) {
  if (openBatchIndex === null) return;
  const key = snapshotDraftKey(openBatchIndex);
  const draft = normalizeContextInput(readContextEditor(scope, snapshotBody));
  const baseline = contextDraftBaselines.get(key);
  const fingerprint = window.ContextEditorSections?.fingerprint;
  if (baseline && fingerprint && fingerprint(draft) === fingerprint(baseline)) contextDrafts.delete(key);
  else contextDrafts.set(key, draft);
  updateBatchContextDraftState();
  scheduleReviewUiSave();
}

function openSelectedBatchCard() {
  const line = selectedLine(currentJob);
  if (line?.has_source) void loadBatchCard(line.batch_index);
}

async function loadBatchCard(batchIndex) {
  if (!currentJob || batchCardOperationToken !== 0) return;
  const sequence = ++batchCardLoadSequence;
  batchCardLoadController?.abort();
  const controller = new AbortController();
  batchCardLoadController = controller;
  const retryHadFocus = snapshotBody.contains(document.activeElement);
  openBatchIndex = batchIndex;
  snapshotTitle.textContent = `Batch ${batchIndex} Card`;
  snapshotBody.innerHTML = `<p class="job-meta" role="status" tabindex="-1">Loading this Batch Card…</p>`;
  snapshotBody.setAttribute("aria-busy", "true");
  saveSnapshotBtn.disabled = true;
  generateSnapshotBtn.disabled = true;
  discardSnapshotBtn.hidden = true;
  if (!snapshotDialog.open) snapshotDialog.showModal();
  if (retryHadFocus) snapshotBody.querySelector("[role='status']")?.focus();
  saveReviewUiState();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/batch-context/${batchIndex}`, { signal: controller.signal });
    if (!response.ok) throw new Error(response.status === 404 ? "This Batch Card is unavailable." : "Could not load this Batch Card.");
    const batch = await response.json();
    if (sequence !== batchCardLoadSequence || openBatchIndex !== batchIndex || !snapshotDialog.open) return;
    const restoreFocus = retryHadFocus && snapshotBody.contains(document.activeElement);
    loadedBatchSnapshots.set(Number(batchIndex), batch);
    renderSnapshotDialog(currentJob, batchIndex);
    if (restoreFocus) (snapshotBody.querySelector("[data-context-editor-tab][aria-selected='true']") || snapshotBody.querySelector("textarea"))?.focus();
  } catch (error) {
    if (sequence !== batchCardLoadSequence || openBatchIndex !== batchIndex || !snapshotDialog.open) return;
    const message = error?.name === "AbortError" ? "Loading this Batch Card timed out." : error?.message || "Could not load this Batch Card.";
    const restoreFocus = retryHadFocus && snapshotBody.contains(document.activeElement);
    snapshotBody.innerHTML = `<div class="review-batch-load-error">
      <p class="job-meta" role="status">${escapeHtml(message)}</p>
      <button type="button" class="ghost" data-retry-batch-card>Retry loading</button>
    </div>`;
    if (restoreFocus) snapshotBody.querySelector("[data-retry-batch-card]")?.focus();
  } finally {
    window.clearTimeout(timeout);
    if (batchCardLoadController === controller) {
      snapshotBody.removeAttribute("aria-busy");
      batchCardLoadController = null;
    }
  }
}

async function saveBatchCard() {
  if (!currentJob || openBatchIndex === null || saveSnapshotBtn.disabled || batchCardOperationToken !== 0) return;
  const batchIndex = openBatchIndex;
  const operationToken = Date.now() + Math.random();
  batchCardOperationToken = operationToken;
  const payload = normalizeContextInput(readContextEditor("workspace-snapshot", snapshotBody));
  pauseReviewPollingForMutation("Saving Batch Card…");
  saveSnapshotBtn.disabled = true;
  generateSnapshotBtn.disabled = true;
  saveSnapshotBtn.setAttribute("aria-busy", "true");
  window.ContextEditorSections?.setBusy(snapshotBody, true);
  let response;
  try {
    response = await fetch(`/api/jobs/${jobId}/batch-context/${batchIndex}?view=review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_context: payload }),
    });
    if (!response.ok) throw new Error("Could not update Batch Card.");
    currentJob = await response.json();
    const loadedBatch = loadedBatchSnapshots.get(Number(batchIndex));
    loadedBatchSnapshots.set(Number(batchIndex), {
      ...(loadedBatch || deriveBatchInfo(currentJob, batchIndex) || {}),
      input_context: payload,
      has_snapshot: true,
    });
  } catch (error) {
    showReviewToast(error?.message || "Could not update Batch Card.", "error");
    finishReviewMutation({ refresh: false, status: "Batch Card not saved", tone: "error" });
    if (batchCardOperationToken === operationToken) batchCardOperationToken = 0;
    saveSnapshotBtn.disabled = false;
    generateSnapshotBtn.disabled = false;
    saveSnapshotBtn.removeAttribute("aria-busy");
    window.ContextEditorSections?.setBusy(snapshotBody, false);
    return;
  }
  lastReviewPayload = "";
  contextDrafts.delete(snapshotDraftKey(batchIndex));
  if (batchCardOperationToken === operationToken) batchCardOperationToken = 0;
  if (openBatchIndex === batchIndex && snapshotDialog.open) renderSnapshotDialog(currentJob, batchIndex);
  renderAll();
  finishReviewMutation();
  saveSnapshotBtn.removeAttribute("aria-busy");
  window.ContextEditorSections?.setBusy(snapshotBody, false);
  showReviewToast("Batch Card saved.", "success");
}

async function generateBatchCard() {
  if (!currentJob || openBatchIndex === null || generateSnapshotBtn.disabled || batchCardOperationToken !== 0) return;
  const batchIndex = openBatchIndex;
  const operationToken = Date.now() + Math.random();
  batchCardOperationToken = operationToken;
  pauseReviewPollingForMutation("Generating Batch Card…");
  generateSnapshotBtn.disabled = true;
  saveSnapshotBtn.disabled = true;
  generateSnapshotBtn.setAttribute("aria-busy", "true");
  generateSnapshotBtn.textContent = "Generating…";
  window.ContextEditorSections?.setBusy(snapshotBody, true);
  let response;
  try {
    response = await fetch(`/api/jobs/${jobId}/batch-context/${batchIndex}/generate`, { method: "POST" });
    if (!response.ok) throw new Error("Could not generate Batch Card.");
    const data = await response.json();
    contextDrafts.set(snapshotDraftKey(batchIndex), normalizeContextInput(data.session_context));
  } catch (error) {
    showReviewToast(error?.message || "Could not generate Batch Card.", "error");
    finishReviewMutation({ refresh: false, status: "Batch Card generation failed", tone: "error" });
    if (batchCardOperationToken === operationToken) batchCardOperationToken = 0;
    generateSnapshotBtn.disabled = false;
    saveSnapshotBtn.disabled = false;
    generateSnapshotBtn.removeAttribute("aria-busy");
    generateSnapshotBtn.textContent = "Generate Card";
    window.ContextEditorSections?.setBusy(snapshotBody, false);
    return;
  }
  if (batchCardOperationToken === operationToken) batchCardOperationToken = 0;
  if (openBatchIndex === batchIndex && snapshotDialog.open) renderSnapshotDialog(currentJob, batchIndex);
  finishReviewMutation();
  generateSnapshotBtn.removeAttribute("aria-busy");
  generateSnapshotBtn.textContent = "Generate Card";
  window.ContextEditorSections?.setBusy(snapshotBody, false);
  showReviewToast("Generated a new Batch Card draft. Review it, then save when ready.", "success");
}

function flaggedPositions() {
  if (!currentJob) return [];
  return filteredLines(currentJob)
    .filter(line => line.status === "suspect" || line.status === "error")
    .map(line => line.position);
}

function jumpFlagged(direction) {
  const positions = flaggedPositions();
  if (!positions.length) return;
  const ordered = direction > 0 ? positions : [...positions].reverse();
  selectedPosition = ordered.find(position => selectedPosition === null || direction * (position - selectedPosition) > 0) ?? ordered[0];
  selectedPositions.clear();
  selectionAnchorPosition = selectedPosition;
  renderAll();
  const row = tableBody.querySelector(`[data-row-position="${selectedPosition}"]`);
  row?.scrollIntoView({ block: "nearest" });
}

function visibleFlaggedPositions(job = currentJob) {
  if (!job) return [];
  return filteredLines(job)
    .filter(line => line.has_source && (line.status === "suspect" || line.status === "error"))
    .map(line => line.position);
}

function nextVisibleWorkflowPosition(job, currentPosition) {
  if (!job) return null;
  const rows = filteredLines(job);
  if (!rows.length) return null;
  const pendingRows = rows.filter(line => line.status === "suspect" || line.status === "error");
  const orderedRows = pendingRows.length ? pendingRows : rows;
  const currentIndex = orderedRows.findIndex(line => line.position === currentPosition);
  if (currentIndex === -1) {
    return orderedRows[0]?.position ?? null;
  }
  return orderedRows[currentIndex + 1]?.position ?? null;
}

async function autoRewriteAllFlagged() {
  if (!currentJob) return;
  if (autoRewritePending) {
    autoRewriteAbort = true;
    return;
  }
  if (reviewActionBusy()) return;
  const queue = visibleFlaggedPositions(currentJob);
  if (!queue.length) return;
  const skippedExtras = filteredLines(currentJob).filter(
    line => !line.has_source && (line.status === "suspect" || line.status === "error"),
  ).length;
  const confirmed = await requestReviewConfirmation({
    title: `Retranslate ${queue.length} flagged line${queue.length === 1 ? "" : "s"}?`,
    message: `Auto Rewrite will process the visible suspect and error lines one by one using the current filter and search. This may make several model calls; you can stop after it begins.${skippedExtras ? ` ${skippedExtras} extra-output cue(s) without a source line will be left for manual review.` : ""}`,
    confirmLabel: "Start Auto Rewrite",
    tone: "warning",
  });
  if (!confirmed || reviewActionBusy()) return;
  autoRewritePending = true;
  autoRewriteAbort = false;
  autoRewriteProgress = { current: 0, total: queue.length, succeeded: 0 };
  pauseReviewPollingForMutation("Auto Rewrite in progress…");
  renderAll();
  try {
    for (let index = 0; index < queue.length; index += 1) {
      const position = queue[index];
      if (autoRewriteAbort) break;
      const stillFlagged = visibleFlaggedPositions(currentJob).includes(position);
      if (!stillFlagged) continue;
      autoRewriteProgress.current = index + 1;
      selectedPosition = position;
      setReviewSyncStatus(`Auto Rewrite ${autoRewriteProgress.current}/${autoRewriteProgress.total}`, "syncing");
      renderAll();
      const row = tableBody.querySelector(`[data-row-position="${selectedPosition}"]`);
      row?.scrollIntoView({ block: "nearest" });
      const ok = await retranslateLineAt(position, "");
      if (!ok) break;
      autoRewriteProgress.succeeded += 1;
    }
  } finally {
    const stopped = autoRewriteAbort;
    const { succeeded = 0, total = queue.length } = autoRewriteProgress || {};
    autoRewritePending = false;
    autoRewriteAbort = false;
    autoRewriteProgress = null;
    finishReviewMutation();
    renderAll();
    showReviewToast(
      stopped
        ? `Auto Rewrite stopped after ${succeeded} of ${total} line${total === 1 ? "" : "s"}.`
        : `Auto Rewrite finished: ${succeeded} of ${total} line${total === 1 ? "" : "s"} updated.`,
      stopped || succeeded < total ? "warning" : "success",
    );
  }
}

function removeContextRow(scope, button) {
  const row = button.closest("[data-editor-row]");
  if (!row) return;
  const adjacent = row.nextElementSibling || row.previousElementSibling;
  const kind = row.dataset.editorRow;
  row.remove();
  rememberBatchContextDraft(scope);
  syncContextPreview(scope, snapshotBody);
  window.ContextEditorSections?.refresh(snapshotBody);
  const target = adjacent?.querySelector("input") || snapshotBody.querySelector(`[data-context-add="${kind}"]`);
  target?.focus();
}

function addContextRow(scope, kind) {
  const draft = normalizeContextInput(readContextEditor(scope, snapshotBody));
  if (kind === "character") {
    draft.characters.push({ name: "", role: "", aliases: [], gender: "unknown" });
  } else {
    draft.glossary.push({ term: "", meaning: "", keep: true });
  }
  const list = snapshotBody.querySelector(`[data-context-list="${kind}"][data-context-scope="${scope}"]`);
  if (!list) return;
  list.querySelector(":scope > .job-meta")?.remove();
  list.insertAdjacentHTML("beforeend", kind === "character"
    ? renderCharacterEditorRow(scope, draft.characters.at(-1), draft.characters.length - 1)
    : renderGlossaryEditorRow(scope, draft.glossary.at(-1), draft.glossary.length - 1));
  window.ContextEditorSections?.refresh(snapshotBody);
  syncContextPreview(scope, snapshotBody);
  rememberBatchContextDraft(scope);
  list.lastElementChild?.querySelector("input")?.focus();
}

document.addEventListener("click", (event) => {
  const filterButton = event.target.closest("#review-page-filters [data-filter]");
  if (filterButton) {
    changeReviewFilter(filterButton.dataset.filter);
    return;
  }
  if (event.target.id === "review-clear-filters") {
    clearReviewSearch();
    changeReviewFilter("all");
    searchEl.focus();
    return;
  }
  const row = event.target.closest("[data-row-position]");
  if (row) {
    if (event.target.closest(".review-selection-cell")) {
      if (event.target.matches("[data-review-select-row]")) {
        // Use our range/selection state as the source of truth.
        applyRowSelection(Number(row.dataset.rowPosition), event, { toggle: true });
      }
      return;
    }
    const selection = window.getSelection();
    if (selection && String(selection.toString() || "").trim() && row.contains(selection.anchorNode) && row.contains(selection.focusNode)) {
      return;
    }
    applyRowSelection(Number(row.dataset.rowPosition), event, { toggle: selectionMode && !event.shiftKey });
    return;
  }
  const addButton = event.target.closest("[data-context-add]");
  if (addButton && snapshotDialog.open) {
    addContextRow(addButton.dataset.contextScope, addButton.dataset.contextAdd);
    return;
  }
  const removeButton = event.target.closest("[data-context-remove]");
  if (removeButton && snapshotDialog.open) {
    removeContextRow(removeButton.dataset.contextScope, removeButton);
    return;
  }
  if (event.target.id === "workspace-save") {
    const mode = event.target.dataset.mode || "save";
    if (mode === "remove") void confirmRemoveSelectedSubtitle();
    else void saveLine(mode);
    return;
  }
  if (event.target.id === "workspace-edit-line") {
    setTranslationEditorOpen(event.target.getAttribute("aria-expanded") !== "true");
    return;
  }
  const visualButton = event.target.closest("#workspace-visual-toggle, #workspace-visual-retry, #workspace-visual-previous, #workspace-visual-next");
  if (visualButton && reviewVisualCue) {
    const state = reviewVisualCue;
    if (visualButton.id === "workspace-visual-toggle") {
      state.open = !state.open;
      reviewVisualCueOpen = state.open;
      scheduleReviewUiSave();
      if (state.open && !state.frames && !state.loading) void loadVisualCues(state, { reveal: true });
      else {
        renderSide(currentJob);
        revealVisualCue();
      }
    } else if (visualButton.id === "workspace-visual-retry") {
      state.retry += 1;
      document.getElementById("workspace-visual-toggle")?.focus({ preventScroll: true });
      void loadVisualCues(state);
    } else {
      const step = visualButton.id === "workspace-visual-previous" ? -1 : 1;
      state.index += step;
      state.attached = false;
      renderSide(currentJob);
      if (document.getElementById(visualButton.id)?.disabled) {
        document.getElementById(step < 0 ? "workspace-visual-next" : "workspace-visual-previous")?.focus({ preventScroll: true });
      }
    }
    return;
  }
  const formatting = event.target.closest("[data-review-format]");
  if (formatting) {
    applyReviewFormatting(formatting.dataset.reviewFormat);
    return;
  }
  if (event.target.id === "workspace-format-undo") {
    undoReviewFormatting();
    return;
  }
  if (event.target.id === "workspace-copy-line-link") {
    void copyReviewLineLink();
    return;
  }
  if (event.target.id === "workspace-copy-source" || event.target.id === "workspace-copy-translation") {
    const line = selectedLine(currentJob);
    if (!line) return;
    const source = event.target.id === "workspace-copy-source";
    const label = source ? "Source subtitle" : "Translated subtitle";
    const value = source ? line.source_text : lineDrafts.get(lineKey(line.position)) ?? line.translated_text;
    void copyReviewValue(value, `${label} copied.`, label);
    return;
  }
  if (event.target.id === "workspace-discard-draft") {
    const line = selectedLine(currentJob);
    const textarea = document.getElementById("workspace-translation");
    if (!line || !textarea || textarea.readOnly) return;
    textarea.value = line.translated_text;
    updateSubtitleDraft(line, textarea.value);
    textarea.focus();
    showReviewToast(`Draft discarded for line ${line.position + 1}.`);
    return;
  }
  if (event.target.id === "workspace-remove") {
    void confirmRemoveSelectedSubtitle();
    return;
  }
  if (event.target.id === "workspace-retranslate") {
    void retranslateLine();
    return;
  }
  if (event.target.id === "workspace-clear-selection") {
    clearSelectedRows();
    return;
  }
  if (event.target.id === "workspace-bulk-resolve") {
    void bulkResolveSelected();
    return;
  }
  if (event.target.id === "workspace-bulk-retranslate") {
    const instruction = document.getElementById("workspace-bulk-instruction")?.value || "";
    void bulkRetranslateSelected(instruction);
    return;
  }
  if (event.target.id === "workspace-stop-bulk" && bulkActionProgress) {
    bulkActionProgress.stopping = true;
    renderSide(currentJob);
    document.getElementById("workspace-bulk-progress-title")?.focus();
    return;
  }
  if (event.target.id === "workspace-batch-card") {
    void openSelectedBatchCard();
    return;
  }
});

document.addEventListener("change", (event) => {
  const toggle = event.target.closest("[data-column-visible]");
  if (toggle) {
    const key = toggle.dataset.columnVisible;
    const column = reviewColumnState.find(item => item.key === key);
    if (!column) return;
    if (!toggle.checked && visibleReviewColumns().length <= 1) {
      toggle.checked = true;
      return;
    }
    column.visible = Boolean(toggle.checked);
    saveReviewColumnState();
    renderTableStructure();
    if (currentJob) renderTable(currentJob);
    const updatedToggle = columnControls?.querySelector(`[data-column-visible="${key}"]`);
    if (updatedToggle?.disabled) columnResetBtn?.focus();
    else updatedToggle?.focus();
    return;
  }
  const widthInput = event.target.closest("[data-column-width]");
  if (!widthInput) return;
  const column = reviewColumnState.find(item => item.key === widthInput.dataset.columnWidth);
  if (!column) return;
  column.width = Math.max(48, Math.min(720, Number(widthInput.value) || column.width));
  column.auto = false;
  widthInput.value = column.width;
  saveReviewColumnState();
  updateReviewColumnWidths();
});

document.addEventListener("click", (event) => {
  const moveButton = event.target.closest("[data-column-move][data-column-key]");
  if (!moveButton) return;
  const index = reviewColumnState.findIndex(item => item.key === moveButton.dataset.columnKey);
  const offset = moveButton.dataset.columnMove === "left" ? -1 : 1;
  const nextIndex = index + offset;
  if (index < 0 || nextIndex < 0 || nextIndex >= reviewColumnState.length) return;
  [reviewColumnState[index], reviewColumnState[nextIndex]] = [reviewColumnState[nextIndex], reviewColumnState[index]];
  saveReviewColumnState();
  renderTableStructure();
  if (currentJob) renderTable(currentJob);
  const controls = columnControls?.querySelectorAll(`[data-column-key="${moveButton.dataset.columnKey}"]:not(:disabled)`);
  const movedButton = [...(controls || [])].find(button => button.dataset.columnMove === moveButton.dataset.columnMove);
  (movedButton || controls?.[0])?.focus();
});

columnOpenBtn?.addEventListener("click", () => columnDialog?.showModal());
window.DialogControls?.dismissOnBackdrop(columnDialog);
selectionModeButton?.addEventListener("click", () => {
  if (!reviewActionBusy() && currentJob) setSelectionMode(!selectionMode);
});
selectPageButton?.addEventListener("click", selectCurrentReviewPage);
clearSelectionButton?.addEventListener("click", () => {
  if (reviewActionBusy()) return;
  selectedPositions.clear();
  selectionAnchorPosition = null;
  syncRenderedSelection();
});
openSelectionButton?.addEventListener("click", openReviewSelection);
narrowTableToggle?.addEventListener("change", () => applyNarrowTablePreference(narrowTableToggle.checked, true));
fitSubtitleToggle?.addEventListener("change", () => {
  const column = reviewColumnState.find(item => item.key === "subtitle");
  if (!column) return;
  if (!fitSubtitleToggle.checked) column.width = Math.min(720, Math.max(48, reviewColumnResizeStart(column)));
  column.auto = fitSubtitleToggle.checked;
  saveReviewColumnState();
  updateReviewColumnWidths();
});
pageSizeSelect?.addEventListener("change", () => {
  const size = Number(pageSizeSelect.value);
  if (!REVIEW_PAGE_SIZES.has(size)) return;
  reviewPageSize = size;
  if (currentJob) renderTable(currentJob);
  scheduleReviewUiSave();
});
advanceAfterEditToggle?.addEventListener("change", () => {
  advanceAfterEdit = advanceAfterEditToggle.checked;
  scheduleReviewUiSave();
});
previousPageButton?.addEventListener("click", () => moveReviewPage(-1));
nextPageButton?.addEventListener("click", () => moveReviewPage(1));
columnResetBtn?.addEventListener("click", () => {
  reviewColumnState = defaultReviewColumnState();
  reviewPageSize = DEFAULT_REVIEW_PAGE_SIZE;
  if (pageSizeSelect) pageSizeSelect.value = String(reviewPageSize);
  saveReviewColumnState();
  applyNarrowTablePreference(false, true);
  renderTableStructure();
  if (currentJob) renderTable(currentJob);
  scheduleReviewUiSave();
  showReviewToast("Default columns restored.", "success");
});

document.addEventListener("dragstart", (event) => {
  const header = event.target.closest("[data-column-header]");
  if (!header || event.target.closest("[data-column-resize]")) return;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", header.dataset.columnHeader || "");
  header.classList.add("is-dragging");
});

document.addEventListener("dragend", (event) => {
  event.target.closest("[data-column-header]")?.classList.remove("is-dragging");
});

document.addEventListener("dragover", (event) => {
  if (event.target.closest("[data-column-header]")) event.preventDefault();
});

document.addEventListener("drop", (event) => {
  const targetHeader = event.target.closest("[data-column-header]");
  if (!targetHeader) return;
  event.preventDefault();
  const sourceKey = event.dataTransfer.getData("text/plain");
  const targetKey = targetHeader.dataset.columnHeader;
  if (!sourceKey || !targetKey || sourceKey === targetKey) return;
  const sourceIndex = reviewColumnState.findIndex(item => item.key === sourceKey);
  const targetIndex = reviewColumnState.findIndex(item => item.key === targetKey);
  if (sourceIndex < 0 || targetIndex < 0) return;
  const [column] = reviewColumnState.splice(sourceIndex, 1);
  reviewColumnState.splice(targetIndex, 0, column);
  saveReviewColumnState();
  renderTableStructure();
  if (currentJob) renderTable(currentJob);
});

document.addEventListener("pointerdown", (event) => {
  const handle = event.target.closest("[data-column-resize]");
  if (!handle) return;
  event.preventDefault();
  event.stopPropagation();
  const key = handle.dataset.columnResize;
  const column = reviewColumnState.find(item => item.key === key);
  if (!column) return;
  resizingColumn = { key, startX: event.clientX, startWidth: reviewColumnResizeStart(column) };
  document.body.classList.add("is-resizing-review-column");
  handle.setPointerCapture?.(event.pointerId);
});

window.addEventListener("pointermove", (event) => {
  if (!resizingColumn) return;
  const column = reviewColumnState.find(item => item.key === resizingColumn.key);
  if (!column) return;
  column.auto = false;
  column.width = Math.max(48, Math.min(720, resizingColumn.startWidth + event.clientX - resizingColumn.startX));
  updateReviewColumnWidths();
});

window.addEventListener("pointerup", () => {
  if (!resizingColumn) return;
  resizingColumn = null;
  document.body.classList.remove("is-resizing-review-column");
  saveReviewColumnState();
});

function cancelColumnResize() {
  if (!resizingColumn) return;
  resizingColumn = null;
  document.body.classList.remove("is-resizing-review-column");
  saveReviewColumnState();
}

window.addEventListener("pointercancel", cancelColumnResize);
window.addEventListener("blur", cancelColumnResize);

document.addEventListener("keydown", (event) => {
  const handle = event.target instanceof Element ? event.target.closest("[data-column-resize]") : null;
  if (!handle || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  const column = reviewColumnState.find(item => item.key === handle.dataset.columnResize);
  if (!column) return;
  event.preventDefault();
  const direction = event.key === "ArrowLeft" ? -1 : 1;
  column.width = Math.max(48, Math.min(720, reviewColumnResizeStart(column) + direction * (event.shiftKey ? 32 : 8)));
  column.auto = false;
  saveReviewColumnState();
  updateReviewColumnWidths();
});

sideBody.addEventListener("change", event => {
  if (event.target.id !== "workspace-visual-attach" || !activeVisualFrame(reviewVisualCue)) return;
  reviewVisualCue.attached = event.target.checked;
  renderSide(currentJob);
});

sideBody.addEventListener("error", event => {
  if (event.target.id !== "workspace-visual-image" || !reviewVisualCue) return;
  const state = reviewVisualCue;
  state.failedImage = state.frames?.[state.index]?.id || "";
  state.attached = false;
  if (["workspace-visual-full", "workspace-visual-attach"].includes(document.activeElement?.id)) {
    document.getElementById("workspace-visual-toggle")?.focus({ preventScroll: true });
  }
  renderSide(currentJob);
}, true);

function updateSubtitleDraft(line, value) {
  const hasDraft = value !== line.translated_text;
  const key = lineKey(line.position);
  if (hasDraft) lineDrafts.set(key, value);
  else lineDrafts.delete(key);
  reviewFilterRevision += 1;
  const action = reviewActionMeta(value, line.translated_text);
  const saveButton = document.getElementById("workspace-save");
  if (saveButton) {
    saveButton.textContent = action.label;
    saveButton.dataset.mode = action.mode;
  }
  const discard = document.getElementById("workspace-discard-draft");
  if (discard) discard.hidden = !hasDraft;
  const metrics = document.getElementById("workspace-reading-metrics");
  if (metrics) {
    metrics.textContent = subtitleReadingMetrics(value, line.translated_start_time || line.start_time, line.translated_end_time || line.end_time);
  }
  const preview = document.getElementById("workspace-translation-preview");
  if (preview) preview.innerHTML = value ? renderSubtitlePreview(value) : `<p class="job-meta">${hasDraft ? "Empty draft" : emptyTranslationLabel(line.status)}</p>`;
  const copy = document.getElementById("workspace-copy-translation");
  if (copy) copy.disabled = !value;
  if (reviewFormatUndo?.position === line.position && reviewFormatUndo.after !== value) reviewFormatUndo = null;
  const undoFormatting = document.getElementById("workspace-format-undo");
  if (undoFormatting) undoFormatting.hidden = reviewFormatUndo?.position !== line.position;
  const row = tableBody.querySelector(`[data-row-position="${line.position}"]`);
  if (row) row.innerHTML = renderReviewTableCells(line, visibleReviewColumns(), currentJob.settings || {});
  scheduleReviewUiSave();
}

document.addEventListener("input", (event) => {
  if (event.target.id === "workspace-translation") {
    const line = selectedLine(currentJob);
    if (line && !event.target.readOnly) updateSubtitleDraft(line, event.target.value);
    return;
  }
  if (event.target.id === "workspace-bulk-instruction") {
    bulkInstructionDraft = event.target.value;
    scheduleReviewUiSave();
    return;
  }
  if (event.target.id === "workspace-instruction" && selectedPosition !== null) {
    instructionDrafts.set(lineKey(selectedPosition), event.target.value);
    scheduleReviewUiSave();
    return;
  }
  if (snapshotDialog.open && event.target.closest("[data-context-field], [data-context-character], [data-context-glossary]")) {
    rememberBatchContextDraft("workspace-snapshot");
    syncContextPreview("workspace-snapshot", snapshotBody);
    scheduleReviewUiSave();
  }
});

searchEl.addEventListener("input", () => {
  currentSearch = searchEl.value || "";
  syncReviewSearchControl();
  if (searchUpdateTimer !== null) window.clearTimeout(searchUpdateTimer);
  searchUpdateTimer = window.setTimeout(renderReviewSearchResults, 100);
  scheduleReviewUiSave();
});
searchEl.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if (event.key === "Escape" && searchEl.value) {
    event.preventDefault();
    clearReviewSearch();
    renderReviewSearchResults();
  }
  if (event.key === "Enter") {
    event.preventDefault();
    renderReviewSearchResults();
    tableBody.querySelector(`[data-row-position="${selectedPosition}"]`)?.focus();
  }
});
searchClearButton?.addEventListener("click", () => {
  clearReviewSearch();
  renderReviewSearchResults();
  searchEl.focus();
});
moreFiltersEl?.addEventListener("change", () => changeReviewFilter(moreFiltersEl.value || "all"));
downloadReviewButton?.addEventListener("click", () => void downloadCurrentReview());
refreshBtn.addEventListener("click", () => void fetchJob({ force: true }));
prevFlaggedBtn.addEventListener("click", () => jumpFlagged(-1));
nextFlaggedBtn.addEventListener("click", () => jumpFlagged(1));
autoRewriteNextBtn?.addEventListener("click", () => void autoRewriteAllFlagged());
backToListButton?.addEventListener("click", () => setMobileEditor(false));
previousLineButton?.addEventListener("click", () => moveToAdjacentCue(-1));
nextLineButton?.addEventListener("click", () => moveToAdjacentCue(1));
compactReview.addEventListener("change", () => {
  if (!compactReview.matches) document.body.removeAttribute("data-review-mobile-editor");
});
compactReviewFilters.addEventListener("change", () => {
  if (currentJob) renderFilters(currentJob);
});
saveSnapshotBtn.addEventListener("click", () => void saveBatchCard());
generateSnapshotBtn.addEventListener("click", () => void generateBatchCard());
discardSnapshotBtn.addEventListener("click", () => {
  if (!currentJob || openBatchIndex === null || batchCardOperationToken !== 0) return;
  contextDrafts.delete(snapshotDraftKey(openBatchIndex));
  renderSnapshotDialog(currentJob, openBatchIndex);
  saveReviewUiState();
  (snapshotBody.querySelector("[data-context-editor-tab][aria-selected='true']") || snapshotBody.querySelector("textarea"))?.focus();
});
snapshotDialog.addEventListener("close", () => {
  batchCardLoadSequence += 1;
  batchCardLoadController?.abort();
  batchCardLoadController = null;
  snapshotBody.removeAttribute("aria-busy");
  const preservedDraft = openBatchIndex !== null && contextDrafts.has(snapshotDraftKey(openBatchIndex));
  openBatchIndex = null;
  saveReviewUiState();
  if (preservedDraft) showReviewToast("Unsaved Batch Card draft preserved. Reopen the card to continue editing.");
});
snapshotDialog.addEventListener("click", (event) => {
  if (event.target.closest("[data-retry-batch-card]") && openBatchIndex !== null) {
    void loadBatchCard(openBatchIndex);
  }
});
window.DialogControls?.dismissOnBackdrop(snapshotDialog);
document.addEventListener("scroll", scheduleReviewScrollSave, { passive: true });
window.addEventListener("scroll", scheduleReviewScrollSave, { passive: true });
window.addEventListener("pagehide", saveReviewScrollState, { passive: true });
window.addEventListener("beforeunload", saveReviewScrollState, { passive: true });
reviewScrollContainer()?.addEventListener("scroll", scheduleReviewScrollSave, { passive: true });
sideBody?.addEventListener("scroll", scheduleReviewScrollSave, { passive: true });
document.addEventListener("change", scheduleReviewUiSave, true);

for (const button of densityButtons) {
  button.addEventListener("click", () => {
    reviewDensity = button.dataset.reviewDensity === "compact" ? "compact" : "comfortable";
    applyReviewDensity();
    scheduleReviewUiSave();
  });
}

jumpForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  jumpToLine(jumpLineEl.value);
});
jumpLineEl?.addEventListener("input", () => setJumpFeedback());

document.addEventListener("keydown", (event) => {
  const target = event.target;
  const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.isContentEditable;
  if (event.defaultPrevented || event.isComposing) return;
  if (reviewConfirmDialog?.open || columnDialog?.open) return;
  if (target.id === "workspace-translation" && (event.ctrlKey || event.metaKey) && !event.shiftKey
      && event.key.toLowerCase() === "z" && undoReviewFormatting()) {
    event.preventDefault();
    return;
  }
  const mobileEditorOpen = document.body.hasAttribute("data-review-mobile-editor");
  if (event.key === "Escape" && (!isTyping || target.id === "workspace-translation") && !snapshotDialog.open && mobileEditorOpen) {
    event.preventDefault();
    setMobileEditor(false);
    return;
  }
  if (event.key === "/" && !isTyping && !snapshotDialog.open && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (mobileEditorOpen) setMobileEditor(false);
    searchEl.focus();
    return;
  }
  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !snapshotDialog.open && (event.key === "ArrowUp" || event.key === "ArrowDown")
      && (sideBody.contains(target) || target.closest?.(".review-mobile-navigation")) && !(target instanceof HTMLSelectElement)) {
    event.preventDefault();
    moveToAdjacentCue(event.key === "ArrowUp" ? -1 : 1, { keyboard: true });
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && snapshotDialog.open) {
    event.preventDefault();
    saveSnapshotBtn?.click();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    const saveButton = document.getElementById("gender-accept") || document.getElementById("workspace-save");
    if (currentFilter === "gender" && !lineDrafts.has(lineKey(selectedPosition)) && saveButton?.id !== "gender-accept") { event.preventDefault(); return; }
    if (saveButton && (!compactReview.matches || mobileEditorOpen)
        && (!isTyping || sideBody.contains(target))) {
      event.preventDefault();
      saveButton.click();
    }
    return;
  }
  const row = target instanceof Element ? target.closest("[data-row-position]") : null;
  if (!row || !["ArrowUp", "ArrowDown", "Enter", " "].includes(event.key)) return;
  event.preventDefault();
  const positions = filteredLines(currentJob).map(line => line.position);
  const current = Number(row.dataset.rowPosition);
  if (event.key === "Enter" || event.key === " ") {
    if (selectionMode && event.key === "Enter") openReviewSelection();
    else applyRowSelection(current, event, { toggle: selectionMode && !event.shiftKey });
    return;
  }
  const currentIndex = positions.indexOf(current);
  const nextIndex = Math.max(0, Math.min(positions.length - 1, currentIndex + (event.key === "ArrowDown" ? 1 : -1)));
  const next = positions[nextIndex];
  if (Number.isFinite(next)) {
    if (selectionMode && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      selectedPosition = next;
      syncRenderedSelection(next);
    } else {
      applyRowSelection(next, event);
    }
    requestAnimationFrame(() => tableBody.querySelector(`[data-row-position="${next}"]`)?.scrollIntoView({ block: "nearest" }));
  }
});

snapshotDialog.querySelector("form")?.addEventListener("submit", (event) => {
  event.preventDefault();
});
snapshotDialog.querySelector("[data-dialog-close]")?.addEventListener("click", () => snapshotDialog.close("cancel"));
reviewConfirmSubmit?.addEventListener("click", () => settleReviewConfirmation(true));
reviewConfirmCancel?.addEventListener("click", () => settleReviewConfirmation(false));
window.DialogControls?.dismissOnBackdrop(reviewConfirmDialog, () => settleReviewConfirmation(false));
reviewConfirmDialog?.addEventListener("cancel", event => {
  event.preventDefault();
  settleReviewConfirmation(false);
});
reviewConfirmDialog?.addEventListener("close", () => {
  if (!pendingReviewConfirmationResolve) return;
  const resolve = pendingReviewConfirmationResolve;
  pendingReviewConfirmationResolve = null;
  resolve(reviewConfirmDialog.returnValue === "confirm");
});

window.addEventListener("pagehide", saveReviewUiState, { passive: true });
window.addEventListener("beforeunload", saveReviewUiState, { passive: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !embeddedWorkspaceVisible) {
    reviewFetchController?.abort();
    setReviewSyncStatus("Paused in background", "paused");
  } else {
    void fetchJob({ force: true });
  }
});

window.addEventListener("message", event => {
  if (!isEmbeddedWorkspace || event.origin !== window.location.origin || event.source !== window.parent
    || event.data?.type !== "subtitle-studio:tool-visibility" || typeof event.data.visible !== "boolean") return;
  const changed = embeddedWorkspaceVisible !== event.data.visible;
  embeddedWorkspaceVisible = event.data.visible;
  if (!changed) return;
  if (!embeddedWorkspaceVisible) {
    reviewFetchController?.abort();
    setReviewSyncStatus("Paused while tab is hidden", "paused");
  } else if (!document.hidden) {
    void fetchJob({ force: true });
  }
});
document.addEventListener("focusout", () => {
  if (!pendingReviewRender) return;
  window.setTimeout(() => {
    if (!pendingReviewRender || reviewHasActiveEditor() || reviewMutationDepth > 0) return;
    applyFetchedReviewJob();
    setReviewSyncStatus("Live", "live");
  }, 0);
});

applyReviewDensity();
renderTableStructure();
try {
  applyNarrowTablePreference(localStorage.getItem(REVIEW_NARROW_TABLE_KEY) === "table");
} catch (_) {
  applyNarrowTablePreference(false);
}
if (embeddedWorkspaceVisible) void fetchJob();
setInterval(() => {
  if (!document.hidden && embeddedWorkspaceVisible) void fetchJob();
}, 2500);
