const STORAGE_KEY = "ai-subcontext-settings";
const promptJobId = new URLSearchParams(window.location.search).get("job");
const UI_STATE_KEY = `ai-subcontext-prompt-lab-ui-state${promptJobId ? `:${promptJobId}` : ""}`;
let jobPromptSettings = {};
const statusEl = document.getElementById("prompt-lab-status");
const saveBtn = document.getElementById("prompt-lab-save");
const resetBtn = document.getElementById("prompt-lab-reset");
const promptLabForm = document.getElementById("prompt-lab-form");

for (const helpDot of document.querySelectorAll(".info-dot[title]")) {
  helpDot.tabIndex = 0;
  helpDot.setAttribute("role", "note");
  helpDot.setAttribute("aria-label", `Help: ${helpDot.title}`);
}

const FIELD_IDS = [
  "max_completion_tokens",
  "request_timeout_seconds",
  "prompt_translation_system",
  "prompt_translation_strict_retry",
  "prompt_initial_context_system",
  "prompt_full_context_refresh_system",
  "prompt_batch_context_refresh_system",
  "prompt_line_revision_system",
];

let runtimeDefaults = {};
let legacyPromptFingerprints = {};
let activePromptField = null;
let promptLabRestorePending = true;
let promptLabSaveFrame = null;
let promptLabDraftTimer = null;
let promptLabDirty = false;
let defaultsLoaded = false;
let savedPromptValues = {};

const PROMPT_FIELD_LABELS = {
  prompt_translation_system: "Batch Translation Prompt",
  prompt_translation_strict_retry: "Strict Retry Prompt",
  prompt_initial_context_system: "Initial Card Prompt",
  prompt_full_context_refresh_system: "Whole File Card Refresh Prompt",
  prompt_batch_context_refresh_system: "Batch Card Prompt",
  prompt_line_revision_system: "Line Revision Prompt",
};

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

function writeStoredSettings(nextSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSettings));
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
    // Saved settings still work; only unsaved-draft recovery is unavailable.
  }
}

function setStatus(message, ok = true) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.dataset.tone = ok ? (promptLabDirty ? "dirty" : "saved") : "error";
}

async function fetchRuntimeDefaults() {
  const response = await fetch("/api/runtime/defaults");
  if (!response.ok) {
    throw new Error("Could not load runtime defaults.");
  }
  runtimeDefaults = await response.json();
  legacyPromptFingerprints = runtimeDefaults.legacy_prompt_fingerprints || {};
  delete runtimeDefaults.legacy_prompt_fingerprints;
}

function promptFingerprint(value) {
  let fingerprint = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    fingerprint ^= value.charCodeAt(index);
    fingerprint = Math.imul(fingerprint, 16777619) >>> 0;
  }
  return fingerprint.toString(16).padStart(8, "0");
}

function migrateLegacyPromptDefaults(stored) {
  let changed = false;
  for (const [fieldId, fingerprints] of Object.entries(legacyPromptFingerprints)) {
    const storedValue = stored[fieldId];
    const knownFingerprints = Array.isArray(fingerprints) ? fingerprints : [fingerprints];
    if (typeof storedValue !== "string" || !knownFingerprints.includes(promptFingerprint(storedValue))) continue;
    stored[fieldId] = runtimeDefaults[fieldId] ?? storedValue;
    changed = true;
  }
  if (changed) writeStoredSettings(stored);
  return stored;
}

function fieldValue(field) {
  if (!field) return "";
  if (field.type === "checkbox") return field.checked;
  return field.value;
}

function populateFields() {
  const stored = promptJobId ? jobPromptSettings : migrateLegacyPromptDefaults(readStoredSettings());
  const merged = { ...runtimeDefaults, ...stored };
  for (const fieldId of FIELD_IDS) {
    const field = document.getElementById(fieldId);
    if (!field) continue;
    field.value = promptJobId && stored[fieldId] === "" ? runtimeDefaults[fieldId] ?? "" : merged[fieldId] ?? "";
  }
  savedPromptValues = collectPromptLabSettings();
}

function capturePromptLabState() {
  const values = promptLabDirty ? {} : null;
  if (values) {
    for (const fieldId of FIELD_IDS) {
      const field = document.getElementById(fieldId);
      if (!field) continue;
      values[fieldId] = fieldValue(field);
    }
  }
  const activeField = activePromptField?.id || document.activeElement?.id || "";
  return {
    template: activePromptField?.id || "prompt_translation_system",
    values,
    dirty: promptLabDirty,
    scrollTop: window.scrollY || 0,
    activeField,
    selectionStart: activePromptField?.selectionStart ?? null,
    selectionEnd: activePromptField?.selectionEnd ?? null,
  };
}

function savePromptLabUiState() {
  writeSessionState(UI_STATE_KEY, capturePromptLabState());
}

function savePromptLabLayoutState() {
  const existing = readSessionState(UI_STATE_KEY) || {};
  const activeFieldId = activePromptField?.id || document.activeElement?.id || "";
  writeSessionState(UI_STATE_KEY, {
    ...existing,
    template: activePromptField?.id || "prompt_translation_system",
    scrollTop: window.scrollY || 0,
    activeField: activeFieldId,
    selectionStart: activePromptField?.selectionStart ?? null,
    selectionEnd: activePromptField?.selectionEnd ?? null,
  });
}

function schedulePromptLabUiSave() {
  if (promptLabSaveFrame !== null) window.clearTimeout(promptLabSaveFrame);
  promptLabSaveFrame = window.setTimeout(() => {
    promptLabSaveFrame = null;
    savePromptLabLayoutState();
  }, 450);
}

function schedulePromptLabDraftSave() {
  if (promptLabDraftTimer !== null) window.clearTimeout(promptLabDraftTimer);
  promptLabDraftTimer = window.setTimeout(() => {
    promptLabDraftTimer = null;
    savePromptLabUiState();
  }, 350);
}

function restorePromptLabUiState() {
  if (!promptLabRestorePending) return;
  promptLabRestorePending = false;
  const state = readSessionState(UI_STATE_KEY);
  if (!state) return false;
  selectPromptTemplate(state.template || "prompt_translation_system");
  const recoveredDraft = state.dirty === true && state.values && typeof state.values === "object";
  if (recoveredDraft) {
    for (const [fieldId, value] of Object.entries(state.values)) {
      const field = document.getElementById(fieldId);
      if (!field) continue;
      field.value = value ?? "";
    }
  }
  requestAnimationFrame(() => {
    window.scrollTo({ top: Number(state.scrollTop || 0), behavior: "auto" });
    const field = state.activeField ? document.getElementById(state.activeField) : null;
    if (field instanceof HTMLElement) {
      field.focus({ preventScroll: true });
      if (field instanceof HTMLTextAreaElement && Number.isFinite(Number(state.selectionStart)) && Number.isFinite(Number(state.selectionEnd))) {
        field.setSelectionRange(Number(state.selectionStart), Number(state.selectionEnd));
      }
      activePromptField = field instanceof HTMLTextAreaElement ? field : null;
    }
  });
  promptLabDirty = Boolean(recoveredDraft);
  return Boolean(recoveredDraft);
}

function collectPromptLabSettings() {
  const payload = {};
  for (const fieldId of FIELD_IDS) {
    const field = document.getElementById(fieldId);
    if (!field) continue;
    payload[fieldId] = fieldValue(field);
  }
  return payload;
}

function savePromptLab() {
  if (promptJobId) return;
  if (!defaultsLoaded || !promptLabForm?.reportValidity()) {
    setStatus("Check the highlighted Prompt Lab fields before saving.", false);
    return;
  }
  try {
    const stored = readStoredSettings();
    const next = {
      ...stored,
      ...collectPromptLabSettings(),
    };
    writeStoredSettings(next);
    savedPromptValues = collectPromptLabSettings();
    promptLabDirty = false;
    sessionStorage.removeItem(UI_STATE_KEY);
    setStatus("Saved · new jobs use these defaults. In the modern interface, existing jobs adopt them with “Resume with prompt defaults”.");
    updatePromptFieldMeta();
  } catch (_) {
    setStatus("Could not save locally. Browser storage may be unavailable.", false);
  }
}

function resetPromptLab() {
  if (promptJobId) return;
  if (!defaultsLoaded) return;
  for (const fieldId of FIELD_IDS) {
    const field = document.getElementById(fieldId);
    if (!field) continue;
    field.value = runtimeDefaults[fieldId] ?? "";
  }
  markDirty();
  setStatus(promptLabDirty ? "Defaults loaded as an unsaved draft. Review them, then Save Changes." : "These values already match the saved defaults.");
  updatePromptFieldMeta();
  schedulePromptLabDraftSave();
}

function markDirty() {
  if (promptJobId) return;
  if (!defaultsLoaded) return;
  const currentValues = collectPromptLabSettings();
  promptLabDirty = FIELD_IDS.some(id => currentValues[id] !== savedPromptValues[id]);
  setStatus(promptLabDirty ? "Unsaved changes in Prompt Lab." : "All changes match the saved prompt defaults.");
  updatePromptFieldMeta();
  schedulePromptLabDraftSave();
}

function rememberPromptField(event) {
  if (event.currentTarget instanceof HTMLTextAreaElement) {
    activePromptField = event.currentTarget;
    schedulePromptLabUiSave();
  }
}

function insertPromptVariable(variable) {
  if (promptJobId) return;
  if (!defaultsLoaded) return;
  const fallback = document.getElementById("prompt_translation_system");
  const field = activePromptField || fallback;
  if (!(field instanceof HTMLTextAreaElement)) return;

  const start = field.selectionStart ?? field.value.length;
  const end = field.selectionEnd ?? start;
  field.setRangeText(variable, start, end, "end");
  field.focus();
  activePromptField = field;
  const targetLabel = PROMPT_FIELD_LABELS[field.id] || "Active prompt";
  document.getElementById("prompt-variable-preview").textContent = `${targetLabel} · ${variable}`;
  markDirty();
}

function updatePromptFieldMeta(field = null) {
  const fields = field ? [field] : FIELD_IDS.map(id => document.getElementById(id)).filter(item => item instanceof HTMLTextAreaElement);
  for (const promptField of fields) {
    if (!(promptField instanceof HTMLTextAreaElement)) continue;
    const count = promptField.closest(".prompt-field-block")?.querySelector(`[data-prompt-count="${promptField.id}"]`);
    if (count) {
      const characters = promptField.value.length;
      count.textContent = `${characters.toLocaleString()} characters · ~${Math.max(1, Math.ceil(characters / 4)).toLocaleString()} tokens`;
    }
  }
  saveBtn?.classList.toggle("has-unsaved-changes", promptLabDirty);
}

function installPromptFieldTools() {
  for (const [fieldId, label] of Object.entries(PROMPT_FIELD_LABELS)) {
    const field = document.getElementById(fieldId);
    if (!(field instanceof HTMLTextAreaElement) || field.closest(".prompt-field-block")?.querySelector(`[data-prompt-tools="${fieldId}"]`)) continue;
    const labelElement = field.closest("label");
    if (!labelElement) continue;
    const wrapper = document.createElement("div");
    wrapper.className = "prompt-field-block field-span-full";
    labelElement.replaceWith(wrapper);
    wrapper.append(labelElement);
    const tools = document.createElement("div");
    tools.className = "prompt-field-tools";
    tools.dataset.promptTools = fieldId;
    tools.innerHTML = `
      <span data-prompt-count="${fieldId}"></span>
      ${promptJobId ? "" : `<button type="button" class="ghost" data-reset-prompt="${fieldId}" title="Restore only ${label} to its default. This remains unsaved until you choose Save Changes.">Reset this prompt</button>`}
    `;
    wrapper.append(tools);
  }
  updatePromptFieldMeta();
}

function selectPromptTemplate(fieldId) {
  if (!PROMPT_FIELD_LABELS[fieldId]) return;
  for (const button of document.querySelectorAll("[data-prompt-template]")) {
    const active = button.dataset.promptTemplate === fieldId;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  }
  for (const field of document.querySelectorAll(".prompt-field-block")) {
    field.hidden = field.querySelector("textarea")?.id !== fieldId;
  }
  activePromptField = document.getElementById(fieldId);
  schedulePromptLabUiSave();
}

function installTemplateNavigator() {
  const grid = document.querySelector(".field-grid-prompt-lab");
  const section = grid?.closest("section");
  if (!section || section.querySelector(".prompt-template-nav")) return;
  const controls = document.getElementById("max_completion_tokens")?.closest("section");
  const scope = document.getElementById("prompt-lab-scope");
  if (controls && scope) {
    scope.classList.remove("panel");
    controls.prepend(scope);
    controls.classList.add("prompt-config-panel");
  }
  const navigator = document.createElement("nav");
  navigator.className = "prompt-template-nav";
  navigator.setAttribute("role", "tablist");
  navigator.setAttribute("aria-label", "Prompt templates");
  navigator.setAttribute("aria-orientation", "vertical");
  const descriptions = {
    prompt_translation_system: "Normal translation batches",
    prompt_translation_strict_retry: "Retry after validation",
    prompt_initial_context_system: "First story context card",
    prompt_full_context_refresh_system: "Refresh the whole story",
    prompt_batch_context_refresh_system: "Update each scene",
    prompt_line_revision_system: "Revise individual subtitles",
  };
  navigator.innerHTML = Object.entries(PROMPT_FIELD_LABELS).map(([id, label]) => `<button type="button" role="tab" id="template-tab-${id}" data-prompt-template="${id}" aria-controls="template-panel-${id}" aria-selected="false" tabindex="-1"><strong>${label.replace(" Prompt", "")}</strong><span>${descriptions[id]}</span></button>`).join("");
  const editor = document.createElement("div");
  editor.className = "prompt-template-editor";
  section.append(navigator, editor);
  editor.append(grid);
  for (const field of grid.querySelectorAll(".prompt-field-block")) {
    const id = field.querySelector("textarea").id;
    field.id = `template-panel-${id}`;
    field.setAttribute("role", "tabpanel");
    field.setAttribute("aria-labelledby", `template-tab-${id}`);
  }
  const guide = section.querySelector(".prompt-template-guide");
  if (guide) editor.append(guide);
  const details = document.createElement("details");
  details.className = "prompt-runtime-guide";
  const summary = document.createElement("summary");
  summary.textContent = "How prompts are used";
  details.append(summary);
  const flow = document.querySelector(".prompt-lab-flow")?.closest("section");
  const autoBlocks = section.querySelector(".prompt-auto-blocks");
  if (flow) details.append(flow);
  if (autoBlocks) details.append(autoBlocks);
  editor.append(details);
  section.classList.add("prompt-editor-layout");
  navigator.addEventListener("click", event => {
    const button = event.target.closest("[data-prompt-template]");
    if (button) selectPromptTemplate(button.dataset.promptTemplate);
  });
  navigator.addEventListener("keydown", event => {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    const buttons = [...navigator.querySelectorAll("button")];
    const current = buttons.indexOf(document.activeElement);
    if (current < 0) return;
    event.preventDefault();
    const index = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (current + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
    selectPromptTemplate(buttons[index].dataset.promptTemplate);
    buttons[index].focus({ preventScroll: true });
  });
  selectPromptTemplate("prompt_translation_system");
}

async function initializePromptLab() {
  try {
    saveBtn.disabled = true;
    resetBtn.disabled = true;
    for (const fieldId of FIELD_IDS) {
      const field = document.getElementById(fieldId);
      if (field) field.disabled = true;
    }
    for (const chip of document.querySelectorAll("[data-prompt-variable]")) chip.disabled = true;
    await fetchRuntimeDefaults();
    if (promptJobId) {
      const response = await fetch(`/api/jobs/${encodeURIComponent(promptJobId)}`);
      if (!response.ok) throw new Error("Could not load the saved prompts for this job.");
      const job = await response.json();
      jobPromptSettings = job.settings || {};
      document.body.classList.add("prompt-lab-job-snapshot");
      document.querySelector(".workspace-header h1").textContent = "Job Prompt Lab";
      document.querySelector(".workspace-header .job-meta").textContent = "Saved configuration for this job. Prompt defaults apply to new jobs; Resume keeps this configuration; “Resume with prompt defaults” explicitly adopts updated defaults.";
      document.getElementById("prompt-lab-scope").hidden = false;
      document.getElementById("prompt-lab-scope-copy").textContent = "These are the prompt templates and runtime limits saved with this job. Empty templates use the application's built-in defaults shown below.";
      saveBtn.hidden = true;
      resetBtn.hidden = true;
    }
    populateFields();
    installPromptFieldTools();
    installTemplateNavigator();
    const recoveredDraft = restorePromptLabUiState();
    defaultsLoaded = true;
    for (const fieldId of FIELD_IDS) {
      const field = document.getElementById(fieldId);
      if (field) {
        field.disabled = false;
        field.readOnly = Boolean(promptJobId);
      }
    }
    for (const chip of document.querySelectorAll("[data-prompt-variable]")) chip.disabled = Boolean(promptJobId);
    saveBtn.disabled = false;
    resetBtn.disabled = false;
    setStatus(promptJobId ? "Saved with this job · read only" : recoveredDraft
      ? "Recovered unsaved Prompt Lab changes from this browser session."
      : "Saved settings are ready for new jobs. Modern Resume keeps saved job prompts; “Resume with prompt defaults” adopts these values.");
  } catch (error) {
    saveBtn.disabled = true;
    resetBtn.disabled = true;
    setStatus(error?.message || "Could not load Prompt Lab.", false);
    document.getElementById("prompt-lab-retry").hidden = false;
  }
}

for (const fieldId of FIELD_IDS) {
  const field = document.getElementById(fieldId);
  field?.addEventListener("input", () => {
    markDirty();
    if (field instanceof HTMLTextAreaElement) updatePromptFieldMeta(field);
  });
  field?.addEventListener("change", schedulePromptLabUiSave);
  if (field instanceof HTMLTextAreaElement) {
    field.addEventListener("focus", rememberPromptField);
    field.addEventListener("click", rememberPromptField);
  }
}

for (const chip of document.querySelectorAll("[data-prompt-variable]")) {
  chip.addEventListener("click", () => insertPromptVariable(chip.dataset.promptVariable || ""));
}

saveBtn?.addEventListener("click", savePromptLab);
resetBtn?.addEventListener("click", resetPromptLab);

document.addEventListener("click", (event) => {
  const resetPrompt = event.target.closest?.("[data-reset-prompt]");
  if (!resetPrompt || promptJobId) return;
  const fieldId = resetPrompt.dataset.resetPrompt;
  const field = document.getElementById(fieldId);
  if (!(field instanceof HTMLTextAreaElement)) return;
  field.value = runtimeDefaults[fieldId] ?? "";
  activePromptField = field;
  field.focus();
  markDirty();
  updatePromptFieldMeta(field);
  setStatus(promptLabDirty ? `${PROMPT_FIELD_LABELS[fieldId] || "Prompt"} restored as an unsaved change.` : "These values already match the saved defaults.");
});

window.addEventListener("scroll", schedulePromptLabUiSave, { passive: true });
window.addEventListener("pagehide", savePromptLabUiState, { passive: true });
window.addEventListener("beforeunload", (event) => {
  try {
    savePromptLabUiState();
  } finally {
    if (!promptLabDirty) return;
    event.preventDefault();
    event.returnValue = "";
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    savePromptLab();
  }
});

void initializePromptLab();
document.getElementById("prompt-lab-retry")?.addEventListener("click", () => {
  document.getElementById("prompt-lab-retry").hidden = true;
  void initializePromptLab();
});
document.getElementById("prompt-lab-open-defaults")?.addEventListener("click", () => {
  if (window.parent !== window) window.parent.postMessage({ type: "subtitle-studio:prompt-defaults" }, window.location.origin);
  else window.location.href = "/#prompt-defaults";
});
window.addEventListener("storage", event => {
  if (event.key !== STORAGE_KEY || promptJobId || promptLabDirty || !defaultsLoaded) return;
  populateFields();
  updatePromptFieldMeta();
  setStatus("Prompt defaults updated from another panel.");
});
const returnToModern = new URLSearchParams(window.location.search).get("from") === "modern"
  || document.referrer.endsWith("/modern")
  || document.referrer.includes("/modern#");
document.querySelector("[data-console-link]")?.setAttribute("href", returnToModern ? "/modern#overview" : "/");
