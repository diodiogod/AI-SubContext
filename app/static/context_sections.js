// Shared navigation for the live context and workspace batch-card editors.
// Existing controls stay in the DOM so changing sections cannot discard values.
(() => {
  const activeSections = new Map();
  const sections = [["story", "Story"], ["characters", "Characters"], ["terminology", "Terminology"], ["preview", "Preview"]];

  function activate(editor, section) {
    if (!editor?.querySelector(`[data-context-pane="${section}"]`)) return;
    activeSections.set(editor.dataset.modernContextEditor, section);
    for (const button of editor.querySelectorAll("[data-context-editor-tab]")) {
      const selected = button.dataset.contextEditorTab === section;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    for (const pane of editor.querySelectorAll("[data-context-pane]")) pane.hidden = pane.dataset.contextPane !== section;
    const scrollBody = editor.closest(".snapshot-dialog-body");
    if (scrollBody) scrollBody.scrollTop = 0;
  }

  function refresh(root) {
    const editor = root.querySelector("[data-modern-context-editor]");
    if (!editor) return;
    for (const [kind, section, label] of [["character", "characters", "Characters"], ["glossary", "terminology", "Terminology"]]) {
      const rows = editor.querySelectorAll(`[data-context-list="${kind}"] [data-editor-row]`);
      const button = editor.querySelector(`[data-context-editor-tab="${section}"]`);
      if (button) button.textContent = `${label} · ${rows.length}`;
    }
  }

  function enhance(root, scope) {
    if (!document.body.matches(".modern-ui, .modern-embedded-tool")) return;
    const grid = root.querySelector(".context-editor-grid");
    if (!grid || grid.closest("[data-modern-context-editor]")) return;
    const form = grid.querySelector(".context-editor-form");
    const panes = [form?.querySelector(":scope > .field-grid"), ...form?.querySelectorAll(":scope > .editor-section") || [], grid.querySelector(":scope > .context-editor-preview")];
    if (panes.length !== sections.length || panes.some(pane => !pane)) return;
    const editor = document.createElement("div");
    editor.dataset.modernContextEditor = scope;
    const nav = document.createElement("div");
    nav.className = "modern-context-nav";
    nav.setAttribute("role", "tablist");
    nav.setAttribute("aria-label", "Context editor sections");
    sections.forEach(([section, label], index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ghost";
      button.dataset.contextEditorTab = section;
      button.id = `context-${scope}-${section}-tab`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", `context-${scope}-${section}`);
      button.textContent = label;
      nav.append(button);
      panes[index].dataset.contextPane = section;
      panes[index].id = `context-${scope}-${section}`;
      panes[index].setAttribute("role", "tabpanel");
      panes[index].setAttribute("aria-labelledby", button.id);
    });
    grid.before(editor);
    editor.append(nav, grid);
    const savedOutput = root.querySelector(".context-editor-preview.secondary");
    if (savedOutput) {
      const details = document.createElement("details");
      details.className = "modern-saved-output";
      const summary = document.createElement("summary");
      summary.textContent = "Saved output card";
      details.append(summary);
      const preview = savedOutput.querySelector(".snapshot-preview");
      if (preview) details.append(preview);
      savedOutput.replaceWith(details);
    }
    refresh(root);
    activate(editor, activeSections.get(scope) || "story");
  }

  document.addEventListener("click", event => {
    const button = event.target instanceof Element ? event.target.closest("[data-context-editor-tab]") : null;
    if (button) activate(button.closest("[data-modern-context-editor]"), button.dataset.contextEditorTab);
  });
  document.addEventListener("keydown", event => {
    const current = event.target instanceof Element ? event.target.closest("[data-context-editor-tab]") : null;
    if (!current || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const editor = current.closest("[data-modern-context-editor]");
    const tabs = [...editor.querySelectorAll("[data-context-editor-tab]")];
    const index = tabs.indexOf(current);
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    tabs[next].click();
    tabs[next].focus({ preventScroll: true });
  });
  function fingerprint(value) {
    const canonicalize = entry => typeof entry === "string" ? entry.trim()
      : Array.isArray(entry) ? entry.map(canonicalize)
        : entry && typeof entry === "object" ? Object.fromEntries(Object.keys(entry).sort().map(key => [key, canonicalize(entry[key])])) : entry;
    return JSON.stringify(canonicalize(value));
  }
  function setBusy(root, busy) {
    const fields = root?.querySelectorAll(
      "input, textarea, select, [data-context-add], [data-context-remove], [data-tips-history-toggle], [data-tips-history-apply], [data-tips-history-delete]"
    ) || [];
    for (const field of fields) {
      if (busy && !field.disabled) {
        field.dataset.contextBusy = "";
        field.disabled = true;
      } else if (!busy && field.hasAttribute("data-context-busy")) {
        field.removeAttribute("data-context-busy");
        field.disabled = false;
      }
    }
    if (busy) root?.setAttribute("aria-busy", "true");
    else root?.removeAttribute("aria-busy");
    const discard = root?.closest("dialog")?.querySelector("[data-discard-context], #review-discard-snapshot");
    if (discard) discard.disabled = busy;
  }
  window.ContextEditorSections = { enhance, refresh, fingerprint, setBusy };
})();
