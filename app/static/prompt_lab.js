const STORAGE_KEY = "ai-subcontext-settings";
const promptJobId = new URLSearchParams(window.location.search).get("job");
const UI_STATE_KEY = `ai-subcontext-prompt-lab-ui-state${promptJobId ? `:${promptJobId}` : ""}`;
let jobPromptSettings = {};
const statusEl = document.getElementById("prompt-lab-status");
const saveBtn = document.getElementById("prompt-lab-save");
const resetBtn = document.getElementById("prompt-lab-reset");
const discardBtn = document.getElementById("prompt-lab-discard");
const promptLabForm = document.getElementById("prompt-lab-form");
let promptTemplatePicker = null;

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
let promptLabLoading = false;
let savedPromptValues = {};
const promptResetUndo = new Map();

const PROMPT_FIELD_LABELS = {
  prompt_translation_system: "Batch Translation Prompt",
  prompt_translation_strict_retry: "Strict Retry Prompt",
  prompt_initial_context_system: "Initial Card Prompt",
  prompt_full_context_refresh_system: "Whole File Card Refresh Prompt",
  prompt_batch_context_refresh_system: "Batch Card Prompt",
  prompt_line_revision_system: "Line Revision Prompt",
};

function readStoredSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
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
    // Saved settings still work; only unsaved-draft recovery is unavailable.
  }
}

function setStatus(message, ok = true) {
  if (!statusEl) return;
  const tone = ok ? (promptLabDirty ? "dirty" : "saved") : "error";
  if (statusEl.textContent !== message) statusEl.textContent = message;
  if (statusEl.dataset.tone !== tone) statusEl.dataset.tone = tone;
}

async function fetchRuntimeDefaults(signal) {
  const response = await fetch("/api/runtime/defaults", { signal });
  if (!response.ok) {
    throw new Error("Could not load runtime defaults.");
  }
  runtimeDefaults = await response.json();
  legacyPromptFingerprints = runtimeDefaults.legacy_prompt_fingerprints || {};
  delete runtimeDefaults.legacy_prompt_fingerprints;
}

async function fetchSavedJobPrompts(signal) {
  const response = await fetch(`/api/jobs/${encodeURIComponent(promptJobId)}?view=prompt`, { signal });
  if (!response.ok) throw new Error(response.status === 404 ? "This job is no longer available." : "Could not load the saved prompts for this job.");
  const job = await response.json();
  jobPromptSettings = job.settings || {};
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
      const value = fieldValue(field);
      if (field && value !== savedPromptValues[fieldId]) values[fieldId] = value;
    }
  }
  const activeField = activePromptField?.id || document.activeElement?.id || "";
  return {
    template: activePromptField?.id || "prompt_translation_system",
    values,
    resetUndo: promptResetUndo.size ? Object.fromEntries(promptResetUndo) : null,
    dirty: promptLabDirty,
    scrollTop: window.scrollY || 0,
    activeField,
    wasEditing: document.activeElement === activePromptField,
    selectionStart: activePromptField?.selectionStart ?? null,
    selectionEnd: activePromptField?.selectionEnd ?? null,
  };
}

function savePromptLabUiState() {
  if (promptLabRestorePending) return;
  writeSessionState(UI_STATE_KEY, capturePromptLabState());
}

function savePromptLabLayoutState() {
  if (promptLabRestorePending) return;
  const existing = readSessionState(UI_STATE_KEY) || {};
  const activeFieldId = activePromptField?.id || document.activeElement?.id || "";
  writeSessionState(UI_STATE_KEY, {
    ...existing,
    template: activePromptField?.id || "prompt_translation_system",
    scrollTop: window.scrollY || 0,
    activeField: activeFieldId,
    wasEditing: document.activeElement === activePromptField,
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
  const recoveredDraft = !promptJobId && state.dirty === true && state.values && typeof state.values === "object";
  if (recoveredDraft) {
    for (const fieldId of FIELD_IDS) {
      if (!Object.hasOwn(state.values, fieldId)) continue;
      const field = document.getElementById(fieldId);
      if (!field) continue;
      field.value = state.values[fieldId] ?? "";
    }
  }
  if (!promptJobId && state.resetUndo && typeof state.resetUndo === "object") {
    for (const fieldId of Object.keys(PROMPT_FIELD_LABELS)) {
      const field = document.getElementById(fieldId);
      const previous = state.resetUndo[fieldId];
      if (typeof previous?.value === "string" && field?.value === runtimeDefaults[fieldId]) promptResetUndo.set(fieldId, previous);
    }
  }
  requestAnimationFrame(() => {
    window.scrollTo({ top: Number(state.scrollTop || 0), behavior: "auto" });
    const field = state.activeField ? document.getElementById(state.activeField) : null;
    if (field instanceof HTMLTextAreaElement && field === activePromptField) {
      if (Number.isFinite(state.selectionStart) && Number.isFinite(state.selectionEnd)) {
        field.setSelectionRange(state.selectionStart, state.selectionEnd);
      }
      if (state.wasEditing && document.activeElement === document.body && !window.matchMedia("(pointer: coarse)").matches) {
        field.focus({ preventScroll: true });
      }
    }
  });
  promptLabDirty = Boolean(recoveredDraft && FIELD_IDS.some(fieldId =>
    fieldValue(document.getElementById(fieldId)) !== savedPromptValues[fieldId]
  ));
  return promptLabDirty;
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
    const edited = collectPromptLabSettings();
    const next = { ...stored };
    for (const fieldId of FIELD_IDS) {
      if (edited[fieldId] !== savedPromptValues[fieldId]) next[fieldId] = edited[fieldId];
    }
    writeStoredSettings(next);
    promptResetUndo.clear();
    populateFields();
    promptLabDirty = false;
    savePromptLabUiState();
    setStatus("Saved for new jobs.");
    updatePromptFieldMeta();
  } catch (_) {
    setStatus("Could not save locally. Browser storage may be unavailable.", false);
  }
}

function discardPromptLabEdits() {
  if (promptJobId || !defaultsLoaded || !promptLabDirty) return;
  promptResetUndo.clear();
  populateFields();
  promptLabDirty = false;
  savePromptLabUiState();
  updatePromptFieldMeta();
  setStatus("Restored the last saved prompt defaults.");
  saveBtn?.focus();
}

function resetPromptLab() {
  if (promptJobId) return;
  if (!defaultsLoaded) return;
  promptResetUndo.clear();
  for (const fieldId of FIELD_IDS) {
    const field = document.getElementById(fieldId);
    if (!field) continue;
    field.value = runtimeDefaults[fieldId] ?? "";
  }
  markDirty();
  setStatus(promptLabDirty ? "Defaults loaded as an unsaved draft. Review them, then Save Changes." : "These values already match the saved defaults.");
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
  promptResetUndo.delete(field.id);
  field.setRangeText(variable, start, end, "end");
  field.focus();
  activePromptField = field;
  const targetLabel = PROMPT_FIELD_LABELS[field.id] || "Active prompt";
  document.getElementById("prompt-variable-preview").textContent = `${targetLabel} · ${variable}`;
  markDirty();
}

function updatePromptFieldMeta() {
  for (const fieldId of Object.keys(PROMPT_FIELD_LABELS)) {
    const promptField = document.getElementById(fieldId);
    if (!(promptField instanceof HTMLTextAreaElement)) continue;
    const block = promptField.closest(".prompt-field-block");
    const count = block?.querySelector("[data-prompt-count]");
    const source = block?.querySelector("[data-prompt-source]");
    const reset = block?.querySelector("[data-reset-prompt]");
    const reference = block?.querySelector(".prompt-built-in-reference");
    const value = promptField.value;
    const builtInValue = runtimeDefaults[promptField.id] ?? "";
    if (value !== builtInValue) promptResetUndo.delete(promptField.id);
    if (count) {
      const characters = value.length;
      count.textContent = `${characters.toLocaleString()} chars · ~${Math.ceil(characters / 4).toLocaleString()} tokens`;
    }
    if (source) {
      const draft = !promptJobId && value !== savedPromptValues[promptField.id];
      const builtIn = !value.trim() || value === builtInValue;
      source.textContent = draft ? "Unsaved draft" : builtIn ? "Built-in prompt" : "Saved custom prompt";
      source.dataset.tone = draft ? "dirty" : "saved";
    }
    if (reset) {
      const canUndo = promptResetUndo.has(promptField.id);
      reset.disabled = !defaultsLoaded;
      reset.hidden = value === builtInValue && !canUndo;
      reset.textContent = canUndo ? "Undo prompt reset" : "Reset this prompt";
      reset.title = canUndo ? "Restore the text you had before resetting this prompt." : "Load the built-in prompt as an unsaved change.";
    }
    if (reference) {
      reference.hidden = !defaultsLoaded || !builtInValue || value === builtInValue;
      if (reference.hidden) reference.open = false;
      const text = reference.querySelector("pre");
      if (text.textContent !== builtInValue) text.textContent = builtInValue;
    }
  }
  saveBtn?.classList.toggle("has-unsaved-changes", promptLabDirty);
  if (discardBtn) discardBtn.hidden = !promptLabDirty;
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
      <div class="prompt-template-meta">
        <span data-prompt-source></span>
        <span data-prompt-count="${fieldId}"></span>
      </div>
      <div class="prompt-template-actions">
        <button type="button" class="ghost" data-copy-prompt="${fieldId}">Copy prompt</button>
        ${promptJobId ? "" : `<button type="button" class="ghost" data-reset-prompt="${fieldId}">Reset this prompt</button>`}
      </div>
    `;
    wrapper.append(tools);
    const feedback = document.createElement("div");
    feedback.className = "prompt-copy-feedback job-meta";
    feedback.setAttribute("data-prompt-copy-feedback", "");
    feedback.setAttribute("role", "status");
    wrapper.append(feedback);
    const reference = document.createElement("details");
    reference.className = "prompt-built-in-reference";
    reference.hidden = true;
    reference.innerHTML = `<summary>View built-in prompt</summary><pre tabindex="0" aria-label="Built-in ${label}"></pre>`;
    wrapper.append(reference);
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
  if (promptTemplatePicker) promptTemplatePicker.value = fieldId;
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
  const pickerLabel = document.createElement("label");
  pickerLabel.className = "prompt-template-picker";
  pickerLabel.textContent = "Template";
  promptTemplatePicker = document.createElement("select");
  for (const [fieldId, label] of Object.entries(PROMPT_FIELD_LABELS)) {
    promptTemplatePicker.add(new Option(label, fieldId));
  }
  promptTemplatePicker.addEventListener("change", () => selectPromptTemplate(promptTemplatePicker.value));
  pickerLabel.append(promptTemplatePicker);
  const editor = document.createElement("div");
  editor.className = "prompt-template-editor";
  section.append(navigator, pickerLabel, editor);
  editor.append(grid);
  for (const field of grid.querySelectorAll(".prompt-field-block")) {
    const id = field.querySelector("textarea").id;
    field.id = `template-panel-${id}`;
    field.setAttribute("role", "tabpanel");
    field.setAttribute("aria-labelledby", `template-tab-${id}`);
  }
  const guide = section.querySelector(".prompt-template-guide");
  if (guide && !promptJobId) {
    const variables = document.createElement("details");
    variables.className = "prompt-variable-drawer";
    const summary = document.createElement("summary");
    summary.textContent = "Insert a variable";
    variables.append(summary, guide);
    editor.prepend(variables);
  }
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
  if (promptLabLoading) return;
  promptLabLoading = true;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  try {
    saveBtn.disabled = true;
    resetBtn.disabled = true;
    for (const fieldId of FIELD_IDS) {
      const field = document.getElementById(fieldId);
      if (field) field.disabled = true;
    }
    for (const chip of document.querySelectorAll("[data-prompt-variable]")) chip.disabled = true;
    await Promise.all([
      fetchRuntimeDefaults(controller.signal),
      promptJobId ? fetchSavedJobPrompts(controller.signal) : Promise.resolve(),
    ]);
    if (promptJobId) {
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
    updatePromptFieldMeta();
    setStatus(promptJobId ? "Saved with this job · read only" : recoveredDraft
      ? "Recovered unsaved Prompt Lab changes from this browser session."
      : "Saved for new jobs.");
  } catch (error) {
    saveBtn.disabled = true;
    resetBtn.disabled = true;
    setStatus(error?.name === "AbortError" ? "Prompt Lab took too long to load." : error?.message || "Could not load Prompt Lab.", false);
    document.getElementById("prompt-lab-retry").hidden = false;
  } finally {
    window.clearTimeout(timeout);
    controller.abort();
    promptLabLoading = false;
  }
}

for (const fieldId of FIELD_IDS) {
  const field = document.getElementById(fieldId);
  field?.addEventListener("input", () => {
    promptResetUndo.delete(fieldId);
    markDirty();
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
discardBtn?.addEventListener("click", discardPromptLabEdits);

async function copyPrompt(fieldId) {
  const field = document.getElementById(fieldId);
  if (!(field instanceof HTMLTextAreaElement) || !defaultsLoaded) return;
  const feedback = field.closest(".prompt-field-block")?.querySelector("[data-prompt-copy-feedback]");
  try {
    await navigator.clipboard.writeText(field.value.trim() ? field.value : runtimeDefaults[fieldId] || "");
    if (feedback) feedback.textContent = "Prompt copied.";
  } catch (_) {
    field.focus();
    field.select();
    if (feedback) feedback.textContent = "Press Ctrl+C or use your browser’s Copy command.";
  }
}

document.addEventListener("click", (event) => {
  const copy = event.target.closest?.("[data-copy-prompt]");
  if (copy) {
    void copyPrompt(copy.dataset.copyPrompt);
    return;
  }
  const resetPrompt = event.target.closest?.("[data-reset-prompt]");
  if (!resetPrompt || promptJobId || !defaultsLoaded) return;
  const fieldId = resetPrompt.dataset.resetPrompt;
  const field = document.getElementById(fieldId);
  if (!(field instanceof HTMLTextAreaElement)) return;
  const previous = promptResetUndo.get(fieldId);
  if (previous) {
    field.value = previous.value;
    field.setSelectionRange(previous.start ?? 0, previous.end ?? 0);
    promptResetUndo.delete(fieldId);
  } else {
    promptResetUndo.set(fieldId, { value: field.value, start: field.selectionStart, end: field.selectionEnd });
    field.value = runtimeDefaults[fieldId] ?? "";
    field.setSelectionRange(0, 0);
  }
  activePromptField = field;
  field.focus();
  markDirty();
  setStatus(previous ? "Restored the text from before the reset."
    : promptLabDirty ? "Built-in prompt loaded as an unsaved change." : "This prompt matches the saved default.");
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
  if (!promptJobId && !event.isComposing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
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
  if (event.key !== STORAGE_KEY || promptJobId || !defaultsLoaded) return;
  if (promptLabDirty) {
    setStatus("Defaults changed in another tab. Your edits are still here.");
    return;
  }
  populateFields();
  updatePromptFieldMeta();
  setStatus("Prompt defaults updated from another panel.");
});
const returnToModern = new URLSearchParams(window.location.search).get("from") === "modern"
  || document.referrer.endsWith("/modern")
  || document.referrer.includes("/modern#");
document.querySelector("[data-console-link]")?.setAttribute("href", returnToModern ? "/modern#overview" : "/");
