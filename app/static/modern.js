(() => {
  if (window.location.pathname === "/legacy") return;
  const assetVersion = new URL(document.currentScript.src).searchParams.get("v") || "";
  const initialWorkspaceJobId = new URLSearchParams(window.location.search).get("job");
  let initialWorkspaceFilter = new URLSearchParams(window.location.search).get("filter");
  let initialWorkspaceLine = new URLSearchParams(window.location.search).get("line");

  document.body.classList.add("modern-ui");
  const shell = document.querySelector(".console-shell");
  const setupPanel = document.querySelector(".panel-form");
  const overviewPanel = document.getElementById("active-job-card");
  const jobsPanel = document.getElementById("jobs-panel");
  if (!shell || !setupPanel || !overviewPanel || !jobsPanel) return;

  const icon = name => {
    const paths = {
      plus: '<path d="M12 5v14M5 12h14"/>',
      jobs: '<path d="M5 6h2M10 6h9M5 12h2M10 12h9M5 18h2M10 18h9"/>',
      current: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9 5v14M15 5v14"/>',
      home: '<path d="m3 11 9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
      subtitles: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5"/>',
      prompt: '<path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1a8 8 0 0 0-1.7-1L14.5 3h-5l-.4 3.1a8 8 0 0 0-1.7 1l-2.4-1-2 3.4L5.1 11A7 7 0 0 0 5 12c0 .4 0 .7.1 1L3 14.5 5 18l2.4-1a8 8 0 0 0 1.7 1l.4 3h5l.4-3a8 8 0 0 0 1.7-1l2.4 1 2-3.5-2.1-1.5c.1-.3.1-.6.1-1z"/>',
      file: '<path d="M7 3h7l4 4v14H7zM14 3v5h4M10 13h5M10 17h5"/>',
      video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/>',
      image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m5 18 5-5 3 3 2-2 4 4"/>',
      help: '<circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.5 2.5 0 1 1 3.3 2.4c-.7.3-1 .8-1 1.6M12 17h.01"/>',
      more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
      legacy: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M13 8l-4 4 4 4M9 12h8"/>',
    };
    return `<svg class="modern-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.file}</svg>`;
  };

  const sidebar = document.createElement("aside");
  sidebar.className = "modern-sidebar";
  sidebar.innerHTML = `
    <div class="modern-brand"><span>AI</span> SubContext</div>
    <nav class="modern-primary-nav" aria-label="Application">
      <button type="button" data-modern-view="setup" title="New translation" aria-label="New translation" data-mobile-label="New">${icon("plus")} New translation</button>
      <button type="button" data-modern-view="jobs" title="Saved jobs" aria-label="Saved jobs" data-mobile-label="Jobs">${icon("jobs")} Jobs</button>
      <button type="button" data-modern-view="overview" title="Current job" aria-label="Current job" data-mobile-label="Current job">${icon("current")} Current job</button>
    </nav>
    <div class="modern-recent-heading">Recent jobs</div>
    <div class="modern-recent-jobs" data-modern-recent-jobs>
      <div class="modern-recent-loading">Loading jobs…</div>
    </div>
    <div class="modern-sidebar-spacer"></div>
    <button type="button" class="modern-mobile-more" aria-controls="modern-sidebar-tools" aria-expanded="false" data-mobile-label="More" aria-label="More tools">${icon("more")}</button>
    <nav class="modern-secondary-nav" id="modern-sidebar-tools" aria-label="Tools">
      <button type="button" data-modern-view="prompt" data-modern-prompt-defaults title="Prompt defaults">${icon("prompt")} Prompt defaults</button>
      <button type="button" data-modern-app-settings title="Application settings">${icon("settings")} Application settings</button>
      <a href="/legacy" title="Open legacy interface">${icon("legacy")} Legacy interface</a>
    </nav>
  `;

  const mobileMore = sidebar.querySelector(".modern-mobile-more");
  const sidebarTools = sidebar.querySelector(".modern-secondary-nav");
  function setMobileToolsOpen(open, restoreFocus = false) {
    sidebar.classList.toggle("is-tools-open", open);
    mobileMore.setAttribute("aria-expanded", String(open));
    if (restoreFocus) mobileMore.focus();
  }
  mobileMore.addEventListener("click", () => setMobileToolsOpen(!sidebar.classList.contains("is-tools-open")));
  document.addEventListener("click", event => {
    if (!sidebar.classList.contains("is-tools-open") || mobileMore.contains(event.target)) return;
    if (!sidebarTools.contains(event.target)) setMobileToolsOpen(false);
    else if (event.target.closest("[data-modern-view]")) setMobileToolsOpen(false, true);
  });
  sidebar.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !sidebar.classList.contains("is-tools-open")) return;
    event.stopPropagation();
    setMobileToolsOpen(false, true);
  });
  sidebar.addEventListener("focusout", event => {
    if (sidebar.classList.contains("is-tools-open") && event.relatedTarget && !sidebar.contains(event.relatedTarget)) {
      setMobileToolsOpen(false);
    }
  });

  const topbar = document.createElement("header");
  topbar.className = "modern-topbar";
  topbar.innerHTML = `
    <div>
      <div class="modern-kicker" data-modern-kicker>Workspace</div>
      <h1 data-modern-title>Current translation</h1>
    </div>
    <div class="modern-view-tabs" role="tablist" aria-label="Job sections">
      <button type="button" role="tab" id="modern-tab-overview" aria-controls="active-job-card" aria-selected="false" tabindex="-1" data-modern-view="overview">${icon("home")} Overview</button>
      <button type="button" role="tab" id="modern-tab-subtitles" aria-controls="modern-subtitles-panel" aria-selected="false" tabindex="-1" class="modern-job-tab" data-modern-view="subtitles" data-modern-workspace disabled>${icon("subtitles")} Subtitles</button>
      <button type="button" role="tab" id="modern-tab-prompt" aria-controls="modern-prompt-panel" aria-selected="false" tabindex="-1" class="modern-job-tab" data-modern-view="prompt">${icon("prompt")} Prompt Lab</button>
      <button type="button" role="tab" id="modern-tab-settings" aria-controls="modern-job-settings" aria-selected="false" tabindex="-1" data-modern-view="settings">${icon("settings")} Settings</button>
    </div>
  `;

  shell.before(sidebar);
  shell.prepend(topbar);
  const connectionBanner = document.createElement("div");
  connectionBanner.className = "modern-connection-banner";
  connectionBanner.hidden = true;
  connectionBanner.setAttribute("role", "status");
  connectionBanner.innerHTML = '<span>Connection interrupted. Showing the last loaded state while retrying.</span><button type="button" class="ghost small">Retry now</button>';
  shell.prepend(connectionBanner);
  connectionBanner.querySelector("button").addEventListener("click", () => void window.fetchJobs?.({ force: true }));
  window.addEventListener("subtitle-studio:connection-status", event => {
    const tone = event.detail?.tone;
    if (tone === "error" && event.detail?.message?.startsWith("Offline")) connectionBanner.hidden = false;
    else if (tone === "live") connectionBanner.hidden = true;
    const retry = connectionBanner.querySelector("button");
    retry.disabled = tone === "syncing";
    retry.textContent = tone === "syncing" ? "Retrying…" : "Retry now";
  });

  const appSettingsDialog = document.createElement("dialog");
  appSettingsDialog.className = "modern-app-settings-dialog";
  appSettingsDialog.setAttribute("aria-labelledby", "modern-app-settings-title");
  appSettingsDialog.innerHTML = `
    <form method="dialog" class="modern-app-settings-card">
      <div class="modern-app-settings-head">
        <div><div class="modern-kicker">Application</div><h2 id="modern-app-settings-title">Settings</h2></div>
        <button type="submit" class="ghost" aria-label="Close application settings">Close</button>
      </div>
      <fieldset class="modern-theme-options">
        <legend>Appearance</legend>
        <label><input type="radio" name="modern-theme" value="system"><span><strong>System</strong><small>Follow the Windows appearance.</small></span></label>
        <label><input type="radio" name="modern-theme" value="dark"><span><strong>Dark</strong><small>Use the dark studio interface.</small></span></label>
        <label><input type="radio" name="modern-theme" value="light"><span><strong>Light</strong><small>Use a bright neutral interface.</small></span></label>
      </fieldset>
      <p class="modern-settings-scope">Translation models, languages, and context options belong to New Translation or the selected job.</p>
    </form>`;
  document.body.append(appSettingsDialog);
  window.DialogControls?.dismissOnBackdrop(appSettingsDialog);

  const THEME_KEY = "ai-subcontext-modern-theme";
  const systemTheme = window.matchMedia("(prefers-color-scheme: light)");
  let themePreference = "system";
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") themePreference = stored;
  } catch (_) {
    // The browser may restrict persistent settings.
  }
  const applyTheme = theme => {
    const resolved = theme === "system" ? (systemTheme.matches ? "light" : "dark") : theme;
    document.body.dataset.modernTheme = resolved;
    for (const frame of document.querySelectorAll(".modern-tool-deck iframe")) {
      if (frame.contentDocument?.body) frame.contentDocument.body.dataset.modernTheme = resolved;
    }
    for (const option of appSettingsDialog.querySelectorAll('input[name="modern-theme"]')) option.checked = option.value === theme;
  };
  applyTheme(themePreference);
  systemTheme.addEventListener?.("change", () => {
    if (themePreference === "system") applyTheme("system");
  });
  window.addEventListener("storage", event => {
    if (event.key !== THEME_KEY) return;
    themePreference = event.newValue === "light" || event.newValue === "dark" ? event.newValue : "system";
    applyTheme(themePreference);
  });
  appSettingsDialog.addEventListener("change", event => {
    const choice = event.target.closest('input[name="modern-theme"]');
    if (!choice) return;
    themePreference = choice.value;
    try { localStorage.setItem(THEME_KEY, themePreference); } catch (_) { /* Keep the current session usable. */ }
    applyTheme(themePreference);
  });
  sidebar.querySelector("[data-modern-app-settings]")?.addEventListener("click", () => {
    if (sidebar.classList.contains("is-tools-open")) setMobileToolsOpen(false, true);
    appSettingsDialog.showModal();
  });

  const toolDeck = document.createElement("section");
  toolDeck.className = "modern-tool-deck";
  toolDeck.innerHTML = `
    <iframe id="modern-subtitles-panel" class="modern-tool-frame modern-subtitles-frame" role="tabpanel" aria-labelledby="modern-tab-subtitles" title="Subtitle workspace"></iframe>
    <iframe id="modern-prompt-panel" class="modern-tool-frame modern-prompt-frame" role="tabpanel" aria-labelledby="modern-tab-prompt" title="Job Prompt Lab"></iframe>
    <iframe class="modern-tool-frame modern-defaults-frame" title="Prompt defaults" src="/prompt-lab?embedded=modern&v=${encodeURIComponent(assetVersion)}"></iframe>
  `;
  shell.append(toolDeck);

  for (const frame of toolDeck.querySelectorAll("iframe")) {
    frame.addEventListener("load", () => {
      const theme = document.body.dataset.modernTheme;
      if (theme && frame.contentDocument?.body) frame.contentDocument.body.dataset.modernTheme = theme;
      syncToolVisibility();
    });
  }

  function syncToolVisibility() {
    const view = document.body.dataset.modernView;
    const defaults = document.body.dataset.modernPromptScope === "defaults";
    for (const frame of toolDeck.querySelectorAll("iframe")) {
      const visible = frame.classList.contains("modern-subtitles-frame") ? view === "subtitles"
        : frame.classList.contains("modern-defaults-frame") ? view === "prompt" && defaults : view === "prompt" && !defaults;
      frame.contentWindow?.postMessage({ type: "subtitle-studio:tool-visibility", visible }, window.location.origin);
    }
  }

  const jobSettingsPanel = document.createElement("section");
  jobSettingsPanel.id = "modern-job-settings";
  jobSettingsPanel.className = "modern-job-settings";
  jobSettingsPanel.setAttribute("role", "tabpanel");
  jobSettingsPanel.setAttribute("aria-labelledby", "modern-tab-settings");
  jobSettingsPanel.setAttribute("aria-label", "Current job settings");
  shell.append(jobSettingsPanel);

  const viewMeta = {
    overview: ["Active job", "Translation overview"],
    setup: ["Create", "New translation"],
    jobs: ["Library", "Saved jobs"],
    subtitles: ["Current job", "Subtitles"],
    prompt: ["Translation tools", "Prompt Lab"],
    settings: ["Current job", "Settings"],
  };
  let pendingOverview = false;
  let recentJobs = [];
  let supportingContextOpen = false;
  const openActionMenus = new Set();
  let characterSheetScroll = null;
  let characterSheetTrigger = null;
  let characterSheetOpenedByKeyboard = false;
  let jobSelectionController = null;
  let jobSelectionRequest = 0;
  let selectedJob = null;
  let jobSettingsSignature = "";
  const viewScrollPositions = new Map();
  const characterPages = new Map();
  const characterQueries = new Map();

  function paginateCharacters(cast, jobId) {
    const grid = cast.querySelector(".grid-characters");
    if (!grid) return;
    const cards = [...grid.children];
    const pageSize = 4;
    const savedQuery = characterQueries.get(jobId) || "";
    if (cards.length <= pageSize && !savedQuery) return;
    const searchable = cards.map(card => ({
      card,
      text: window.normalizeSearchText([card.dataset.characterName, card.dataset.characterRole, card.dataset.characterAliases].join(" ")),
    }));
    const search = document.createElement("input");
    search.type = "search";
    search.className = "modern-character-search";
    search.dataset.characterSearch = "";
    search.placeholder = "Find a character";
    search.setAttribute("aria-label", "Filter characters by name or alias");
    search.value = savedQuery;
    cast.querySelector(".modern-section-heading")?.append(search);
    const matchStatus = document.createElement("span");
    matchStatus.className = "sr-only";
    matchStatus.setAttribute("role", "status");
    search.after(matchStatus);
    const empty = document.createElement("p");
    empty.className = "modern-context-empty";
    empty.textContent = "No matching characters.";
    empty.hidden = true;
    grid.after(empty);
    const pager = document.createElement("nav");
    pager.className = "modern-cast-pager";
    pager.setAttribute("aria-label", "Character sheet pages");
    const previous = document.createElement("button");
    previous.type = "button";
    previous.className = "ghost modern-cast-page-button";
    previous.dataset.characterPage = "-1";
    previous.textContent = "‹";
    previous.setAttribute("aria-label", "Previous characters");
    const status = document.createElement("span");
    status.setAttribute("aria-live", "polite");
    const next = document.createElement("button");
    next.type = "button";
    next.className = "ghost modern-cast-page-button";
    next.dataset.characterPage = "1";
    next.textContent = "›";
    next.setAttribute("aria-label", "Next characters");
    pager.append(previous, status, next);
    cast.append(pager);
    let matches = cards;
    let pageCount = 0;
    const renderPage = (value, focusCard = false) => {
      const active = document.activeElement;
      const page = Math.max(0, Math.min(value, pageCount - 1));
      characterPages.set(jobId, page);
      // Keep the last page full where possible, like a carousel's final window.
      const start = Math.max(0, Math.min(page * pageSize, matches.length - pageSize));
      const showing = new Set(matches.slice(start, start + pageSize));
      cards.forEach(card => { card.hidden = !showing.has(card); });
      status.textContent = `${start + 1}–${Math.min(start + pageSize, matches.length)} / ${matches.length}`;
      pager.hidden = pageCount <= 1;
      previous.disabled = page === 0;
      next.disabled = page >= pageCount - 1;
      if (focusCard) matches[start]?.focus();
      else if (active === previous && previous.disabled) next.focus({ preventScroll: true });
      else if (active === next && next.disabled) previous.focus({ preventScroll: true });
    };
    const filterCards = page => {
      const terms = window.normalizeSearchText(search.value).split(" ").filter(Boolean);
      matches = terms.length ? searchable.filter(item => terms.every(term => item.text.includes(term))).map(item => item.card) : cards;
      pageCount = Math.ceil(matches.length / pageSize);
      empty.hidden = matches.length !== 0;
      const text = terms.length ? `${matches.length} of ${cards.length} character sheets match.` : "";
      if (matchStatus.textContent !== text) matchStatus.textContent = text;
      renderPage(page);
    };
    search.addEventListener("input", () => {
      if (search.value) characterQueries.set(jobId, search.value);
      else characterQueries.delete(jobId);
      filterCards(0);
    });
    previous.addEventListener("click", () => renderPage((characterPages.get(jobId) || 0) - 1));
    next.addEventListener("click", () => renderPage((characterPages.get(jobId) || 0) + 1));
    cast.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      if (pageCount <= 1 || event.target === search || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const current = characterPages.get(jobId) || 0;
      const page = event.key === "Home" ? 0 : event.key === "End" ? pageCount - 1
        : current + (event.key === "ArrowRight" ? 1 : -1);
      renderPage(page, grid.contains(event.target));
    });
    filterCards(characterPages.get(jobId) || 0);
  }

  function enhanceSetup() {
    const form = setupPanel.querySelector("#job-form");
    if (!form || form.classList.contains("modern-setup-ready")) return;
    form.classList.add("modern-setup-ready");

    const bannerCopy = setupPanel.querySelector(".panel-banner > div:first-child");
    if (bannerCopy) bannerCopy.innerHTML = '<div class="mini-eyebrow">Create</div><h2>New translation</h2>';

    const steps = setupPanel.querySelector(".workflow-steps");
    if (steps) {
      const navigation = document.createElement("nav");
      navigation.className = steps.className;
      navigation.setAttribute("aria-label", "Jump to a setup section");
      for (const [label, selector] of [
        ["Files", ".source-section"],
        ["Languages", ".translation-section"],
        ["Engine", ".model-section"],
        ["Context", ".controls-section"],
      ]) {
        const heading = form.querySelector(`${selector} h3`);
        if (!heading) continue;
        heading.id = `setup-${label.toLowerCase()}`;
        heading.tabIndex = -1;
        const link = document.createElement("a");
        link.href = `#${heading.id}`;
        link.textContent = label;
        link.addEventListener("click", event => {
          event.preventDefault();
          heading.focus({ preventScroll: true });
          heading.scrollIntoView({ block: "start" });
        });
        navigation.append(link);
      }
      steps.replaceWith(navigation);
    }

    const relabel = (selector, eyebrow, title) => {
      const section = form.querySelector(selector);
      const label = section?.querySelector(".section-title-row > div");
      if (label) {
        const eyebrowEl = label.querySelector(".mini-eyebrow");
        const heading = label.querySelector("h3");
        if (eyebrowEl) eyebrowEl.textContent = eyebrow;
        if (heading) heading.textContent = title;
      }
    };
    relabel(".source-section", "Files", "Add translation files");
    relabel(".translation-section", "Translation", "Language and title");
    relabel(".model-section", "Engine", "Translation engine");

    const sourceSection = form.querySelector(".source-section");
    const sourceHeading = sourceSection?.querySelector(".section-title-row");
    if (sourceHeading) sourceHeading.insertAdjacentHTML("afterend", '<p class="modern-section-description">Add the files needed for translation. Only source subtitles are required.</p>');
    const translationHeading = form.querySelector(".translation-section .section-title-row");
    if (translationHeading) translationHeading.insertAdjacentHTML("afterend", '<p class="modern-section-description">Basic information about your project.</p>');
    const engineHeading = form.querySelector(".model-section .section-title-row");
    if (engineHeading) engineHeading.insertAdjacentHTML("afterend", '<p class="modern-section-description">Choose any OpenAI-compatible endpoint and translation model.</p>');

    const dropZone = form.querySelector("#drop-zone");
    if (dropZone) {
      const input = dropZone.querySelector("input");
      const selected = dropZone.querySelector("#selected-file");
      const fileInfo = dropZone.querySelector("#source-subtitle-info");
      const content = document.createElement("div");
      content.innerHTML = `<span class="modern-drop-icon">${icon("file")}</span><strong>Source subtitles (.srt)</strong><span>Drag and drop your .srt file here, or click to browse</span><span class="modern-browse-button">Browse files</span><small>Only .srt files are supported.</small>`;
      dropZone.replaceChildren();
      if (input) dropZone.append(input);
      while (content.firstChild) dropZone.append(content.firstChild);
      if (selected) dropZone.append(selected);
      if (fileInfo) dropZone.append(fileInfo);
    }

    const translated = form.querySelector("#translated-drop-zone");
    if (translated) {
      translated.insertAdjacentHTML("afterbegin", `<span class="modern-file-icon">${icon("file")}</span>`);
      translated.insertAdjacentHTML("beforeend", '<span class="modern-file-action">Add file</span>');
    }
    for (const [selector, iconName] of [[".video-source-card > summary", "video"], [".reference-tracks-card > summary", "file"]]) {
      const summary = form.querySelector(selector);
      if (!summary) continue;
      summary.insertAdjacentHTML("afterbegin", `<span class="modern-file-icon">${icon(iconName)}</span>`);
      summary.insertAdjacentHTML("beforeend", '<span class="modern-file-action">Add file</span>');
    }

    const strategyIcons = ["file", "image", "help"];
    form.querySelectorAll(".controls-section .checkbox-card").forEach((card, index) => {
      const copy = card.querySelector(":scope > span");
      if (copy) copy.insertAdjacentHTML("beforebegin", `<span class="modern-strategy-icon">${icon(strategyIcons[index] || "file")}</span>`);
    });

    const modelStatus = form.querySelector("#model-list-status");
    const connectionRow = form.querySelector(".connection-action-row");
    if (modelStatus && connectionRow) {
      const statusGroup = document.createElement("div");
      statusGroup.className = "modern-connection-statuses";
      connectionRow.prepend(statusGroup);
      statusGroup.append(modelStatus);
      const testStatus = connectionRow.querySelector("#connection-test-result");
      if (testStatus) statusGroup.append(testStatus);
      statusGroup.setAttribute("role", "status");
    }

    const launchActions = form.querySelector(".launch-actions");
    if (launchActions) {
      const status = form.querySelector("#form-reload-status");
      if (status) launchActions.prepend(status);
      if (launchActions.parentElement !== form) form.append(launchActions);
    }

    // Keep the two engine cards together. A spanning files card must not
    // distribute its extra height between the language and engine controls.
    const languageSection = form.querySelector(".translation-section");
    const engineSection = form.querySelector(".model-section");
    if (languageSection && engineSection) {
      const engineColumn = document.createElement("div");
      engineColumn.className = "modern-engine-column";
      form.insertBefore(engineColumn, languageSection);
      engineColumn.append(languageSection, engineSection);
    }

    for (const link of form.querySelectorAll('a[href="/prompt-lab"]')) {
      link.href = "#prompt-defaults";
      link.dataset.modernView = "prompt";
      link.setAttribute("data-modern-prompt-defaults", "");
    }
  }

  function renderJobSettings(job) {
    if (!jobSettingsPanel) return;
    if (!job) {
      jobSettingsSignature = "";
      jobSettingsPanel.innerHTML = '<div class="panel modern-settings-empty">Select a job to inspect its settings.</div>';
      return;
    }
    const settings = job.settings || {};
    const signature = JSON.stringify([job.id, settings, job.speaker_summary]);
    if (signature === jobSettingsSignature) return;
    const keepAdvancedOpen = jobSettingsPanel.dataset.jobId === job.id
      && jobSettingsPanel.querySelector(".modern-settings-advanced")?.open;
    jobSettingsSignature = signature;
    jobSettingsPanel.dataset.jobId = job.id;
    const rows = [
      ["Translation", `${settings.source_language || "Source"} → ${settings.target_language || "Target"}`],
      ["Model", settings.model || "Not recorded"],
      ["Endpoint", settings.base_url || "Not recorded"],
      ["Batch size", settings.batch_size ?? "Default"],
      ["Batching", settings.intelligent_batching ? "Intelligent" : "Fixed"],
      ["Speaker context", { hints: "Automatic hints", forms: "Hints + word forms" }[settings.speaker_mode] || "Off"],
      ...(settings.speaker_mode && settings.speaker_mode !== "off" ? [
        ["Audio", job.speaker_summary?.audio_label ||
          (settings.speaker_audio_stream >= 0 ? `Stream #${settings.speaker_audio_stream}`
          : job.speaker_summary?.stream != null ? `Auto · stream #${job.speaker_summary.stream}` : "Auto · English")],
        ...(job.speaker_summary ? [["Speaker analysis", `${job.speaker_summary.voices} groups · ${job.speaker_summary.cues} hinted cues · ${job.speaker_summary.forms} with forms · ${job.speaker_summary.seconds}s`]] : []),
        ...(job.speaker_summary?.reused ? [["Reused", job.speaker_summary.reused]] : []),
        ...(job.speaker_summary?.device ? [["Voice analysis device", job.speaker_summary.device]] : []),
        ...(job.speaker_summary?.timings?.audio != null ? [["Audio processing",
          `${job.speaker_summary.timings.decode}s reading audio · ${job.speaker_summary.timings.embedding}s identifying voices · ${job.speaker_summary.timings.clustering}s grouping`]] : []),
      ] : []),
      ["Thinking", { on: "On", off: "Off" }[settings.thinking_mode] || "Server default"],
      ["Structured context", settings.structured_context === false ? "Off" : "On"],
      ["Visual scene context", settings.visual_scene_context ? "On" : "Off"],
      ["Visual doubt resolution", settings.adaptive_vision ? "On" : "Off"],
      ["Temperature", settings.temperature ?? "Default"],
    ];
    const advancedRows = [
      ["Completion token limit", settings.max_completion_tokens ?? "Default"],
      ["Request timeout", settings.request_timeout_seconds != null ? `${settings.request_timeout_seconds} seconds` : "Default"],
      ["Initial context strategy", { auto: "Automatic", whole: "Whole subtitle", sample: "Sampled subtitle" }[settings.initial_card_strategy] || "Default"],
      ["Initial context character limit", settings.initial_card_max_chars ?? "Default"],
      ...(settings.visual_scene_context ? [
        ["Scene guide frames", settings.visual_scene_frames ?? "Default"],
        ["Scene frame maximum side", settings.visual_scene_frame_max_side != null ? `${settings.visual_scene_frame_max_side} px` : "Default"],
      ] : []),
      ...(settings.adaptive_vision ? [
        ["Visual doubts per batch", settings.vision_max_doubts ?? "Default"],
        ["Frames per doubt", settings.vision_max_frames ?? "Default"],
        ["Doubt frame maximum side", settings.vision_frame_max_side != null ? `${settings.vision_frame_max_side} px` : "Default"],
      ] : []),
    ];
    const renderRows = values => values.map(([label, value]) => `<div><dt>${escapeHtml(String(label))}</dt><dd>${escapeHtml(String(value))}</dd></div>`).join("");
    jobSettingsPanel.innerHTML = `
      <section class="panel modern-settings-card">
        <div class="modern-settings-intro"><h2>Job settings</h2><span>Saved configuration</span></div>
        <dl>${renderRows(rows)}</dl>
        ${settings.target_language_tips ? `<div class="modern-settings-language"><h3>Saved language tips</h3><p>${escapeHtml(settings.target_language_tips)}</p></div>` : ""}
        <details class="modern-settings-advanced" ${keepAdvancedOpen ? "open" : ""}><summary>Advanced configuration</summary><dl>${renderRows(advancedRows)}</dl></details>
        <div class="modern-settings-note">
          <strong>Saved prompts</strong>
          <span>Resume uses this job’s saved templates and runtime limits. “Resume with prompt defaults” applies the app’s current defaults.</span>
          <button type="button" class="ghost small" data-modern-view="prompt">View saved prompts</button>
        </div>
      </section>`;
  }

  function setWorkspaceForJob(jobId) {
    const workspaceTab = topbar.querySelector("[data-modern-workspace]");
    const subtitlesFrame = toolDeck.querySelector(".modern-subtitles-frame");
    if (!jobId) return;
    const workspaceUrl = new URL(`/review/${encodeURIComponent(jobId)}?from=modern`, window.location.origin);
    try { localStorage.setItem("ai-subcontext-modern-workspace", workspaceUrl.href); } catch (_) { /* Navigation uses the live job ID. */ }
    const embeddedUrl = new URL(workspaceUrl.href);
    embeddedUrl.searchParams.delete("from");
    embeddedUrl.searchParams.set("embedded", "modern");
    embeddedUrl.searchParams.set("v", assetVersion);
    if (initialWorkspaceFilter && initialWorkspaceJobId === jobId) {
      embeddedUrl.searchParams.set("filter", initialWorkspaceFilter);
      initialWorkspaceFilter = null;
    }
    if (initialWorkspaceLine && initialWorkspaceJobId === jobId) {
      embeddedUrl.searchParams.set("line", initialWorkspaceLine);
      initialWorkspaceLine = null;
    }
    const currentUrl = subtitlesFrame.getAttribute("src") ? new URL(subtitlesFrame.src) : null;
    // Refreshing the overview must not reload a workspace already open for this job.
    if (!currentUrl || currentUrl.pathname !== embeddedUrl.pathname) subtitlesFrame.src = embeddedUrl.href;
    workspaceTab.disabled = false;
    workspaceTab.setAttribute("aria-disabled", "false");
  }

  function syncJobTabs() {
    const workspaceTab = topbar.querySelector("[data-modern-workspace]");
    if (!workspaceTab) return;
    if (window.modernSelectedJobId) {
      setWorkspaceForJob(window.modernSelectedJobId);
      return;
    }
    const workspaceLink = overviewPanel.querySelector("a[href^='/review/']");
    if (workspaceLink) {
      const workspaceId = new URL(workspaceLink.href).pathname.match(/^\/review\/([^/]+)/)?.[1];
      if (workspaceId) {
        setWorkspaceForJob(decodeURIComponent(workspaceId));
        return;
      }
    }
    workspaceTab.disabled = true;
    workspaceTab.setAttribute("aria-disabled", "true");
  }

  function openCharacterSheet(card, openedByKeyboard = false) {
    const detailDialog = document.getElementById("detail-dialog");
    const detailTitle = document.getElementById("detail-dialog-title");
    const detailBody = document.getElementById("detail-dialog-body");
    if (!detailDialog || !detailTitle || !detailBody) return;
    const name = card.dataset.characterName || "Character";
    const role = card.dataset.characterRole || "Role not established yet";
    const gender = card.dataset.characterGender || "Unknown";
    const aliases = JSON.parse(card.dataset.characterAliases || "[]");
    detailTitle.textContent = name;
    detailBody.innerHTML = "";
    const sheet = document.createElement("article");
    sheet.className = "modern-character-sheet-detail";
    const identity = document.createElement("div");
    identity.className = "modern-character-sheet-identity";
    const heading = document.createElement("small");
    heading.textContent = "Gender inferred from context";
    const genderTag = document.createElement("span");
    genderTag.textContent = gender;
    identity.append(heading, genderTag);
    const roleBlock = document.createElement("section");
    roleBlock.innerHTML = "<span>Role in story</span>";
    const roleCopy = document.createElement("p");
    roleCopy.textContent = role;
    roleBlock.append(roleCopy);
    sheet.append(identity, roleBlock);
    if (aliases.length) {
      const aliasBlock = document.createElement("section");
      aliasBlock.innerHTML = "<span>Known aliases</span>";
      const aliasList = document.createElement("div");
      aliasList.className = "modern-character-sheet-aliases";
      for (const alias of aliases) {
        const chip = document.createElement("span");
        chip.textContent = alias;
        aliasList.append(chip);
      }
      aliasBlock.append(aliasList);
      sheet.append(aliasBlock);
    }
    detailBody.append(sheet);
    characterSheetScroll = {
      page: window.scrollY,
      cast: card.closest(".context-section")?.scrollTop || 0,
    };
    characterSheetTrigger = card;
    characterSheetOpenedByKeyboard = openedByKeyboard;
    document.body.style.position = "fixed";
    document.body.style.top = `-${characterSheetScroll.page}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    detailDialog.dataset.modernCharacterSheet = "true";
    const eyebrow = detailDialog.querySelector(".mini-eyebrow");
    if (eyebrow) {
      eyebrow.dataset.previousLabel = eyebrow.textContent;
      eyebrow.textContent = "Character sheet";
    }
    detailDialog.showModal();
  }

  document.getElementById("detail-dialog")?.addEventListener("close", event => {
    const dialog = event.currentTarget;
    if (dialog.dataset.modernCharacterSheet !== "true" || !characterSheetScroll) return;
    delete dialog.dataset.modernCharacterSheet;
    const eyebrow = dialog.querySelector(".mini-eyebrow");
    if (eyebrow?.dataset.previousLabel) {
      eyebrow.textContent = eyebrow.dataset.previousLabel;
      delete eyebrow.dataset.previousLabel;
    }
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    window.scrollTo({ top: characterSheetScroll.page, behavior: "auto" });
    const scroller = overviewPanel.querySelector(".modern-cast-panel > .context-section");
    if (scroller) scroller.scrollTop = characterSheetScroll.cast;
    characterSheetScroll = null;
    requestAnimationFrame(() => {
      if (characterSheetOpenedByKeyboard && characterSheetTrigger) {
        const name = characterSheetTrigger.dataset.characterName;
        const replacement = [...overviewPanel.querySelectorAll(".modern-cast-panel [data-character-name]:not([hidden])")]
          .find(card => card.dataset.characterName === name);
        (replacement || overviewPanel.querySelector("[data-character-search]"))?.focus({ preventScroll: true });
      } else if (document.activeElement?.closest?.(".modern-cast-panel .tile-fixed")) {
        document.activeElement.blur();
      }
      characterSheetTrigger = null;
      characterSheetOpenedByKeyboard = false;
    });
  });

  function setHeaderForJob(job) {
    if (!job) return;
    const title = String(job.display_title || job.title || job.display_filename || job.filename || "Translation job");
    topbar.querySelector("[data-modern-kicker]").textContent = `${job?.settings?.source_language || "Source"} → ${job?.settings?.target_language || "Target"}`;
    const titleNode = topbar.querySelector("[data-modern-title]");
    titleNode.textContent = title;
    titleNode.title = title;
  }

  function setView(nextView, updateHash = true) {
    const previousView = document.body.dataset.modernView;
    const previousFocus = document.activeElement;
    if (previousView) viewScrollPositions.set(previousView, window.scrollY);
    const promptJobId = selectedJob?.id || window.modernSelectedJobId || overviewPanel.querySelector("[data-action][data-id]")?.dataset.id;
    const defaultsView = nextView === "prompt-defaults" || (nextView === "prompt" && !promptJobId);
    let view = nextView === "prompt-defaults" ? "prompt" : nextView;
    if (view === "prompt") {
      document.body.dataset.modernPromptScope = defaultsView ? "defaults" : "job";
      if (!defaultsView) {
        const frame = toolDeck.querySelector(".modern-prompt-frame");
        if (promptJobId) {
          const url = new URL("/prompt-lab", window.location.origin);
          url.searchParams.set("embedded", "modern");
          url.searchParams.set("v", assetVersion);
          url.searchParams.set("job", promptJobId);
          if (frame.src !== url.href) frame.src = url.href;
        }
      }
    }
    if ((view === "overview" || (view === "subtitles" && !window.modernSelectedJobId)) && overviewPanel.classList.contains("hidden")) {
      pendingOverview = true;
      view = "jobs";
    } else if (view === "overview") {
      pendingOverview = false;
    } else if (updateHash) {
      pendingOverview = false;
    }
    document.body.dataset.modernView = view;
    const [kicker, title] = viewMeta[view] || viewMeta.jobs;
    topbar.querySelector("[data-modern-kicker]").textContent = kicker;
    topbar.querySelector("[data-modern-title]").textContent = title;
    if (view === "prompt" && defaultsView) {
      topbar.querySelector("[data-modern-title]").textContent = "Prompt defaults";
      topbar.querySelector("[data-modern-kicker]").textContent = "Application";
    }
    if ((["overview", "subtitles", "settings"].includes(view) || (view === "prompt" && !defaultsView)) && selectedJob) {
      setHeaderForJob(selectedJob);
    } else if (view === "overview") {
      const visibleJobId = overviewPanel.querySelector("[data-action][data-id]")?.dataset.id;
      const visibleJob = recentJobs.find(job => job.id === visibleJobId);
      if (visibleJob) setHeaderForJob(visibleJob);
    }
    for (const button of document.querySelectorAll("[data-modern-view]")) {
      const active = button.hasAttribute("data-modern-prompt-defaults")
        ? view === "prompt" && defaultsView
        : button.closest(".modern-primary-nav") && button.dataset.modernView === "overview"
          ? ["overview", "subtitles", "settings"].includes(view) || (view === "prompt" && !defaultsView)
          : button.dataset.modernView === view && !(view === "prompt" && defaultsView);
      button.classList.toggle("is-active", active);
      if (button.getAttribute("role") === "tab") {
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
      } else if (button.closest(".modern-sidebar")) {
        if (active) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      }
    }
    overviewPanel.setAttribute("aria-hidden", String(view !== "overview"));
    toolDeck.querySelector(".modern-subtitles-frame")?.setAttribute("aria-hidden", String(view !== "subtitles"));
    toolDeck.querySelector(".modern-prompt-frame")?.setAttribute("aria-hidden", String(view !== "prompt" || defaultsView));
    toolDeck.querySelector(".modern-defaults-frame")?.setAttribute("aria-hidden", String(view !== "prompt" || !defaultsView));
    jobSettingsPanel.setAttribute("aria-hidden", String(view !== "settings"));
    syncToolVisibility();
    if (view === "overview" && view !== previousView) window.refreshVisionRails?.(overviewPanel);
    if (updateHash) {
      const nextUrl = new URL(window.location.href);
      if (selectedJob && (["overview", "subtitles", "settings"].includes(view) || (view === "prompt" && !defaultsView))) nextUrl.searchParams.set("job", selectedJob.id);
      nextUrl.hash = view === "prompt" && defaultsView ? "prompt-defaults" : view;
      history.replaceState(null, "", `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
    }
    if (view !== previousView) {
      window.scrollTo({ top: viewScrollPositions.get(view) || 0, behavior: "auto" });
      const currentFocus = document.activeElement;
      if (previousFocus instanceof HTMLElement && previousFocus !== document.body
          && (currentFocus === previousFocus || currentFocus === document.body)
          && (!previousFocus.isConnected || !previousFocus.getClientRects().length)) {
        const destination = [
          topbar.querySelector('[role="tab"][aria-selected="true"]:not(:disabled)'),
          sidebar.querySelector('[aria-current="page"]'),
          toolDeck.querySelector('iframe[aria-hidden="false"]'),
        ].find(element => element?.getClientRects().length);
        destination?.focus({ preventScroll: true });
      }
    }
  }

  document.addEventListener("click", event => {
    const trigger = event.target.closest("button[data-modern-view], a[data-modern-view]");
    if (!trigger) return;
    event.preventDefault();
    setView(trigger.hasAttribute("data-modern-prompt-defaults") ? "prompt-defaults" : trigger.dataset.modernView);
  });
  window.addEventListener("message", event => {
    if (event.origin !== window.location.origin || event.source !== toolDeck.querySelector(".modern-prompt-frame")?.contentWindow) return;
    if (event.data?.type === "subtitle-studio:prompt-defaults") setView("prompt-defaults");
  });

  window.addEventListener("message", event => {
    if (event.origin !== window.location.origin || event.source !== toolDeck.querySelector(".modern-subtitles-frame")?.contentWindow) return;
    if (event.data?.type === "subtitle-studio:job-updated" && event.data.jobId === selectedJob?.id) {
      void window.refreshJobDetails?.(event.data.jobId);
    }
  });

  window.addEventListener("subtitle-studio:job-settings-updated", event => {
    if (event.detail?.jobId !== selectedJob?.id) return;
    const frame = toolDeck.querySelector(".modern-prompt-frame");
    // Job prompts are a read-only snapshot; refresh them when explicitly replaced.
    if (frame?.getAttribute("src")) frame.src = frame.src;
  });

  topbar.querySelector(".modern-view-tabs")?.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = [...topbar.querySelectorAll('[role="tab"]:not(:disabled)')];
    const currentIndex = tabs.indexOf(document.activeElement);
    if (currentIndex < 0 || !tabs.length) return;
    event.preventDefault();
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? tabs.length - 1
        : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[nextIndex].focus();
    setView(tabs[nextIndex].dataset.modernView);
  });

  window.addEventListener("hashchange", () => {
    const requestedView = window.location.hash.slice(1);
    if (["overview", "subtitles", "prompt", "prompt-defaults", "settings", "setup", "jobs"].includes(requestedView)) {
      setView(requestedView, false);
    }
  });

  function renderContextFallback(job) {
    const status = String(job.status || "queued");
    const progress = Math.max(0, Math.min(100, Number(job.progress || 0)));
    const pending = ["queued", "processing", "paused"].includes(status);
    const review = job.job_kind === "review";
    const contextDisabled = job.settings?.structured_context === false;
    const preparation = preparationActivity(job);
    const title = review ? "Subtitle review" : contextDisabled ? "Translation without a context card"
      : pending ? "Waiting for the first context update" : "No context card was saved";
    const detail = review ? job.message || "Open Subtitles to inspect the validation results."
      : contextDisabled ? "Structured context is turned off for this job. You can follow its progress and review its subtitle lines."
      : pending ? "The live context card will appear when the model provides its first update."
      : "The subtitle workspace and saved job settings are still available.";
    return `<section class="panel modern-context-pending" data-overview-job-id="${escapeHtml(job.id)}">
      ${preparation ? `<div class="modern-preparation">
        <span class="modern-kicker">Preparing translation</span>
        ${renderPreparation(job, preparation)}
      </div>` : `<div><span class="modern-kicker">${escapeHtml(status)}</span><h2>${title}</h2></div>
      <p>${escapeHtml(detail)}</p>
      `}
      ${job.error ? `<p class="modern-context-error">${escapeHtml(job.error)}</p>` : ""}
      ${renderLiveQuestions(job)}
      ${preparation ? "" : `<div class="progress" role="progressbar" aria-label="${review ? "Review" : "Translation"} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-valuetext="${progress}% ${review ? "reviewed" : "translated"}"><div class="progress-bar" style="width:${progress}%"></div></div>`}
      <div class="modern-context-pending-actions"><button type="button" class="ghost" data-modern-view="subtitles">Open subtitles</button>
      ${!review ? `<button type="button" class="ghost" data-action="logs" data-id="${escapeHtml(job.id)}">Logs</button>` : ""}
      ${!review && !contextDisabled ? `<button type="button" class="ghost" data-action="edit" data-id="${escapeHtml(job.id)}">Edit context</button>` : ""}
      ${["paused", "failed"].includes(status) ? `<button type="button" class="ghost" data-action="resume" data-id="${escapeHtml(job.id)}">${review ? "Resume review" : "Resume"}</button>` : ""}
      ${status === "processing" ? `<button type="button" class="ghost" data-action="pause" data-id="${escapeHtml(job.id)}">Pause</button>` : ""}
      ${pending ? `<button type="button" class="ghost danger" data-action="stop" data-id="${escapeHtml(job.id)}">Stop job</button>` : ""}</div>
    </section>`;
  }
  window.renderModernContextFallback = renderContextFallback;

  async function selectJob(jobId, preferredView = "overview") {
    const requestId = ++jobSelectionRequest;
    jobSelectionController?.abort();
    jobSelectionController = new AbortController();
    const selectedButton = [...sidebar.querySelectorAll("[data-job-id]")].find(button => button.dataset.jobId === jobId);
    selectedButton?.setAttribute("aria-busy", "true");
    const controller = jobSelectionController;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Could not load the selected job.");
      const job = await response.json();
      if (requestId !== jobSelectionRequest) return;
      window.modernSelectedJobId = jobId;
      selectedJob = job;
      const selectedUrl = new URL(window.location.href);
      if (selectedUrl.searchParams.get("job") !== job.id) {
        selectedUrl.searchParams.delete("filter");
        selectedUrl.searchParams.delete("line");
      }
      selectedUrl.searchParams.set("job", job.id);
      history.replaceState(null, "", `${selectedUrl.pathname}${selectedUrl.search}${selectedUrl.hash}`);
      setHeaderForJob(job);
      renderJobSettings(job);
      setWorkspaceForJob(job.id);
      const hasContext = job.session_context && typeof window.renderContext === "function";
      overviewPanel.innerHTML = hasContext ? window.renderContext(job) : renderContextFallback(job);
      window.updatePreparationTimers?.();
      overviewPanel.classList.remove("hidden");
      if (hasContext) {
        enhanceOverview();
        window.refreshVisionRails?.(overviewPanel);
      }
      pendingOverview = false;
      const view = ["overview", "subtitles", "prompt", "settings"].includes(preferredView) ? preferredView : "overview";
      setView(!hasContext && job.job_kind === "review" && view === "overview" ? "subtitles" : view);
      renderRecentJobs(recentJobs);
    } catch (error) {
      if (requestId === jobSelectionRequest && error?.name === "AbortError") {
        throw new Error("Loading this job timed out. Please try again.");
      }
      throw error;
    } finally {
      window.clearTimeout(timeout);
      // A newer selection can supersede this request, but its old button must still recover.
      selectedButton?.removeAttribute("aria-busy");
      if (requestId === jobSelectionRequest) jobSelectionController = null;
    }
  }

  function reconcileRemovedSelection(jobs) {
    const id = selectedJob?.id || window.modernSelectedJobId;
    // Require a previously observed job: initial and in-flight new selections
    // may legitimately not have reached the summary list yet.
    if (!id || !recentJobs.some(job => job.id === id) || jobs.some(job => job.id === id)) return;
    selectedJob = null;
    window.modernSelectedJobId = "";
    pendingOverview = false;
    overviewPanel.replaceChildren();
    overviewPanel.classList.add("hidden");
    jobSettingsPanel.replaceChildren();
    jobSettingsSignature = "";
    delete jobSettingsPanel.dataset.jobId;
    for (const frame of toolDeck.querySelectorAll(".modern-subtitles-frame, .modern-prompt-frame")) frame.removeAttribute("src");
    const url = new URL(window.location.href);
    url.searchParams.delete("job");
    url.searchParams.delete("filter");
    url.searchParams.delete("line");
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    const view = document.body.dataset.modernView;
    if (["overview", "subtitles", "settings"].includes(view)
      || (view === "prompt" && document.body.dataset.modernPromptScope === "job")) setView("jobs");
    syncJobTabs();
  }

  function renderRecentJobs(jobs) {
    reconcileRemovedSelection(jobs);
    const target = sidebar.querySelector("[data-modern-recent-jobs]");
      const focusedId = document.activeElement?.closest(".modern-recent-job")?.dataset.jobId;
      recentJobs = jobs;
      const visibleJobId = overviewPanel.querySelector("[data-action][data-id]")?.dataset.id;
      const requestedJobId = new URLSearchParams(window.location.search).get("job");
      const visibleJob = jobs.find(job => job.id === window.modernSelectedJobId)
        || jobs.find(job => job.id === visibleJobId)
        || jobs.find(job => job.id === requestedJobId)
        || jobs.find(job => job.session_context && ["processing", "queued", "paused"].includes(job.status));
      if (visibleJob && document.body.dataset.modernView === "overview") setHeaderForJob(visibleJob);
      if (visibleJob && (!selectedJob || visibleJob.id === selectedJob.id)) {
        selectedJob = { ...selectedJob, ...visibleJob, settings: { ...selectedJob?.settings, ...visibleJob.settings } };
        if (["overview", "subtitles", "settings"].includes(document.body.dataset.modernView)
          || (document.body.dataset.modernView === "prompt" && document.body.dataset.modernPromptScope === "job")) setHeaderForJob(selectedJob);
        if (window.location.hash === "#prompt" && document.body.dataset.modernPromptScope === "defaults") setView("prompt", false);
      }
      if (visibleJob) renderJobSettings(selectedJob?.id === visibleJob.id ? selectedJob : visibleJob);
      target.innerHTML = "";
      if (!jobs.length) {
        target.innerHTML = `<div class="modern-recent-loading">No saved jobs yet.</div>`;
        return;
      }
      const pinned = jobs.filter(job => window.isJobPinned?.(job.id));
      const recent = jobs.filter(job => !window.isJobPinned?.(job.id));
      for (const job of [...pinned, ...recent].slice(0, 8)) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "modern-recent-job";
        button.dataset.jobId = job.id;
        if (job.id === window.modernSelectedJobId) button.setAttribute("aria-current", "true");
        button.title = job.display_title || job.title || job.display_filename || job.filename || "Open job";
        const title = document.createElement("strong");
        title.textContent = job.display_title || job.title || job.display_filename || job.filename || "Untitled job";
        const meta = document.createElement("span");
        const translated = Number(job.translated_count ?? job.translated_line_count ?? job.translated_lines?.length ?? 0);
        const source = Number(job.source_count ?? job.source_line_count ?? job.original_lines?.length ?? 0);
        const prep = preparationActivity(job);
        const activity = prep ? [prep.short, prep.count].filter(Boolean).join(" · ") : `${translated}/${source} · ${job.status || "saved"}`;
        meta.textContent = `${window.isJobPinned?.(job.id) ? "★ Pinned · " : ""}${activity}`;
        button.append(title, meta);
        target.append(button);
      }
      if (focusedId) [...target.querySelectorAll(".modern-recent-job")].find(button => button.dataset.jobId === focusedId)?.focus({ preventScroll: true });
  }

  async function refreshRecentJobs() {
    const target = sidebar.querySelector("[data-modern-recent-jobs]");
    try {
      const response = await fetch("/api/jobs?view=summary");
      if (!response.ok) throw new Error("Could not load jobs.");
      renderRecentJobs(await response.json());
    } catch (error) {
      if (!recentJobs.length) target.innerHTML = `<button type="button" class="modern-recent-retry">Could not load jobs · Retry</button>`;
    }
  }
  window.addEventListener("subtitle-studio:jobs-updated", event => {
    if (Array.isArray(event.detail)) renderRecentJobs(event.detail);
  });
  window.addEventListener("subtitle-studio:job-pins-changed", () => renderRecentJobs(recentJobs));

  sidebar.addEventListener("click", event => {
    const jobButton = event.target.closest("[data-job-id]");
    if (jobButton) {
      jobButton.removeAttribute("aria-invalid");
      const currentView = document.body.dataset.modernView;
      const preferredView = ["overview", "subtitles", "settings"].includes(currentView)
        || (currentView === "prompt" && document.body.dataset.modernPromptScope === "job") ? currentView : "overview";
      void selectJob(jobButton.dataset.jobId, preferredView).catch(error => {
        if (error?.name === "AbortError") return;
        jobButton.setAttribute("aria-invalid", "true");
        jobButton.title = "Could not open this job. Click to retry.";
        setView("jobs");
      });
      return;
    }
    if (event.target.closest(".modern-recent-retry")) void refreshRecentJobs();
  });

  document.addEventListener("click", event => {
    const characterCard = event.target.closest(".modern-cast-panel .tile-fixed");
    if (characterCard) {
      event.preventDefault();
      event.stopImmediatePropagation();
      openCharacterSheet(characterCard, false);
      return;
    }
    const workspaceLink = event.target.closest("a[href^='/review/']");
    if (workspaceLink && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      const target = new URL(workspaceLink.href, window.location.origin);
      const jobId = decodeURIComponent(target.pathname.split("/").filter(Boolean).pop());
      workspaceLink.closest("dialog[open]")?.close();
      void window.openModernWorkspace(jobId, target.searchParams.get("filter") || "all", target.searchParams.get("line"));
      return;
    }
    const moreSummary = event.target.closest("#active-job-card .job-more-actions > summary");
    if (moreSummary) {
      event.preventDefault();
      const menu = moreSummary.parentElement;
      const jobId = menu.dataset.jobMore || "active";
      menu.open = !menu.open;
      menu.querySelector("summary")?.setAttribute("aria-expanded", String(menu.open));
      requestAnimationFrame(() => window.positionJobActionMenus?.());
      if (menu.open) openActionMenus.add(jobId);
      else openActionMenus.delete(jobId);
      return;
    }
    const supportingSummary = event.target.closest(".modern-supporting-context > summary");
    if (supportingSummary) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const supporting = supportingSummary.parentElement;
      const anchorTop = supportingSummary.getBoundingClientRect().top;
      const previousOverflowAnchor = document.documentElement.style.overflowAnchor;
      document.documentElement.style.overflowAnchor = "none";
      supporting.open = !supporting.open;
      supportingContextOpen = supporting.open;
      const pinDisclosure = () => {
        if (!supportingSummary.isConnected || document.body.dataset.modernView !== "overview") return;
        const delta = supportingSummary.getBoundingClientRect().top - anchorTop;
        if (Math.abs(delta) > 0.5) window.scrollBy({ top: delta, behavior: "auto" });
      };
      pinDisclosure();
      requestAnimationFrame(pinDisclosure);
      setTimeout(pinDisclosure, 50);
      setTimeout(pinDisclosure, 150);
      setTimeout(() => {
        pinDisclosure();
        document.documentElement.style.overflowAnchor = previousOverflowAnchor;
      }, 320);
      return;
    }
  });

  window.addEventListener("subtitle-studio:close-menus", () => openActionMenus.clear());

  function enhanceOverview() {
    if (overviewPanel.classList.contains("hidden")) {
      if (document.body.dataset.modernView === "overview") setView("jobs", false);
      return;
    }
    if (pendingOverview) {
      pendingOverview = false;
      setView("overview", false);
    }
    const visibleJobId = overviewPanel.querySelector("[data-action][data-id]")?.dataset.id;
    const visibleJob = recentJobs.find(job => job.id === visibleJobId);
    if (visibleJob && document.body.dataset.modernView === "overview") setHeaderForJob(visibleJob);
    const details = overviewPanel.querySelector(".active-context-details");
    if (details && !details.open) details.open = true;
    details?.setAttribute("id", "modern-context");
    overviewPanel.querySelector(".vision-timeline")?.setAttribute("id", "modern-evidence");
    const editButton = overviewPanel.querySelector('[data-action="edit"]');
    const logButton = overviewPanel.querySelector('[data-action="logs"]');
    if (logButton && !logButton.classList.contains("modern-log-button")) {
      logButton.textContent = "Logs";
      logButton.classList.add("modern-log-button");
    }
    syncJobTabs();
    const moreMenu = overviewPanel.querySelector(".job-more-actions[data-job-more]");
    if (moreMenu && openActionMenus.has(moreMenu.dataset.jobMore)) moreMenu.open = true;
    const panelHead = overviewPanel.querySelector(":scope > .context-card > .panel-head");
    const actions = overviewPanel.querySelector(".active-job-actions");
    if (actions && panelHead && actions.parentElement !== panelHead) panelHead.append(actions);
    if (logButton && actions && logButton.parentElement !== actions) actions.append(logButton);
    const status = panelHead?.querySelector(":scope > .badge");
    const meta = panelHead?.querySelector(".job-meta");
    if (status && meta && status.parentElement !== meta) meta.replaceChildren(status);

    const snapshot = details?.querySelector(":scope > .active-context-details-body > .context-card");
    if (snapshot && !snapshot.classList.contains("modern-context-composed")) {
      snapshot.classList.add("modern-context-composed");
      const sections = [...snapshot.children];
      const named = label => sections.find(item => item.querySelector(":scope > .mini-eyebrow")?.textContent.trim() === label);
      const characters = named("Characters");
      const scene = named("Scene");
      const supporting = sections.filter(item => item !== scene && item !== characters);

      const focus = document.createElement("section");
      focus.className = "modern-live-context";
      focus.innerHTML = '<div class="modern-section-heading"><h2>Scene context</h2></div>';
      if (editButton) {
        editButton.classList.add("small");
        focus.firstElementChild.append(editButton);
      }
      if (scene) focus.append(scene);
      else {
        const emptyScene = document.createElement("p");
        emptyScene.className = "modern-context-empty";
        const pending = ["queued", "processing", "paused"].includes(visibleJob?.status || selectedJob?.status);
        emptyScene.textContent = pending
          ? "No scene update yet. Scene context will appear as translation progresses."
          : "No scene description was saved for this job.";
        focus.append(emptyScene);
      }

      const cast = document.createElement("aside");
      cast.className = "modern-cast-panel";
      cast.innerHTML = '<div class="modern-section-heading"><h2>Characters</h2></div>';
      if (characters) cast.append(characters);
      else {
        const emptyCast = document.createElement("p");
        emptyCast.className = "modern-context-empty";
        emptyCast.textContent = "No characters have been identified yet.";
        cast.append(emptyCast);
      }

      const characterGrid = cast.querySelector(".grid-characters");
      if (characterGrid) {
        // Older context snapshots can repeat a character. Keep one visible sheet,
        // combining aliases and preferring the most informative saved role.
        const characterDetails = new Map();
        for (const card of characterGrid.children) {
          const key = String(card.querySelector(".tile-title-text")?.textContent || "").replace(/^\s*:\s*/, "").trim().toLocaleLowerCase();
          const role = String(card.querySelector(".tile-copy")?.textContent || "").replace(/^\s*:\s*/, "").trim();
          const meaningfulRole = /^(?:no role summary yet\.?|role not established yet|main)$/i.test(role) ? "" : role;
          const detail = characterDetails.get(key) || { role: "", aliases: new Set() };
          if (meaningfulRole.length > detail.role.length) detail.role = meaningfulRole;
          card.querySelectorAll(".chip-row > .chip").forEach(chip => {
            const alias = chip.textContent.trim();
            if (alias) detail.aliases.add(alias);
          });
          characterDetails.set(key, detail);
        }
        const seen = new Set();
        for (const card of [...characterGrid.children]) {
          const title = card.querySelector(".tile-title-text");
          const normalized = String(title?.textContent || "").replace(/^\s*:\s*/, "").trim();
          const key = normalized.toLocaleLowerCase();
          if (!normalized || seen.has(key)) {
            card.remove();
            continue;
          }
          seen.add(key);
          title.textContent = normalized;
          title.title = normalized;
          const copy = card.querySelector(".tile-copy");
          const gender = card.querySelector(".tooltip-tag")?.textContent.trim() || "Unknown";
          if (copy) {
            const normalizedCopy = String(copy.textContent || "").replace(/^\s*:\s*/, "").trim();
            copy.textContent = characterDetails.get(key)?.role || normalizedCopy || "Role not established yet";
          }
          const aliases = [...(characterDetails.get(key)?.aliases || [])];
          let chips = card.querySelector(".chip-row");
          if (aliases.length && !chips) {
            chips = document.createElement("div");
            chips.className = "chip-row";
            card.append(chips);
          }
          if (chips) {
            chips.replaceChildren(...aliases.map(alias => {
              const chip = document.createElement("span");
              chip.className = "chip";
              chip.textContent = alias;
              return chip;
            }));
            chips.dataset.aliasCount = String(chips.children.length);
            chips.dataset.aliasLabel = chips.children.length === 1 ? "alias" : "aliases";
            chips.setAttribute("aria-label", `Aliases for ${normalized}`);
            const previewCount = aliases.length > 4 ? 3 : 4;
            [...chips.children].forEach((chip, index) => {
              chip.title = aliases[index];
              if (index >= previewCount) chip.remove();
            });
            if (aliases.length > previewCount) {
              const remaining = document.createElement("span");
              remaining.className = "chip modern-alias-remainder";
              remaining.textContent = `+${aliases.length - previewCount} more`;
              remaining.title = "Open the character sheet to see every alias.";
              chips.append(remaining);
            }
          }
          card.querySelector(".tile-actions")?.remove();
          card.dataset.characterName = normalized;
          card.dataset.characterRole = copy?.textContent.trim() || "Role not established yet";
          card.dataset.characterGender = gender;
          card.dataset.characterAliases = JSON.stringify(aliases);
          card.tabIndex = 0;
          card.setAttribute("role", "button");
          card.setAttribute("aria-label", `Open character sheet for ${normalized}`);
        }
      }

      const stage = document.createElement("div");
      paginateCharacters(cast, visibleJobId || selectedJob?.id || window.modernSelectedJobId || "current");
      stage.className = "modern-context-stage";
      stage.append(focus, cast);

      const more = document.createElement("details");
      more.className = "modern-supporting-context";
      more.open = supportingContextOpen;
      more.addEventListener("toggle", () => {
        supportingContextOpen = more.open;
      });
      more.innerHTML = `<summary><div><strong>Story context & terminology</strong><span>Premise, tone, style, glossary and unresolved ambiguities</span></div><span class="modern-disclosure">Show</span></summary><div class="modern-supporting-grid"></div>`;
      const moreBody = more.querySelector(".modern-supporting-grid");
      supporting.forEach(item => {
        const label = item.querySelector(":scope > .mini-eyebrow")?.textContent.trim().toLowerCase();
        const kind = { "whole movie premise": "premise", "tone": "tone", "style notes": "style", "glossary": "glossary", "ambiguities": "ambiguities" }[label];
        if (kind) item.dataset.contextSection = kind;
        moreBody.append(item);
      });
      snapshot.append(stage, more);
    }
  }

  document.addEventListener("toggle", event => {
    if (event.target.matches?.(".modern-supporting-context")) supportingContextOpen = event.target.open;
  }, true);

  overviewPanel.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const card = event.target.closest(".modern-cast-panel .tile-fixed");
    if (!card) return;
    event.preventDefault();
    openCharacterSheet(card, true);
  });

  const observer = new MutationObserver(() => {
    enhanceOverview();
    if (!jobSettingsPanel.innerHTML.trim()) {
      const activeId = overviewPanel.querySelector("[data-action][data-id]")?.dataset.id;
      const activeJob = recentJobs.find(job => job.id === activeId);
      if (activeJob) renderJobSettings(activeJob);
    }
  });
  if (overviewPanel instanceof Node) observer.observe(overviewPanel, { childList: true, subtree: true });
  enhanceOverview();
  enhanceSetup();
  void refreshRecentJobs();
  const hashView = window.location.hash.slice(1);
  const requestedJobId = new URLSearchParams(window.location.search).get("job");
  const initialView = ["overview", "subtitles", "prompt", "prompt-defaults", "settings", "setup", "jobs"].includes(hashView) ? hashView : "overview";
  if (requestedJobId && !["setup", "jobs", "prompt-defaults"].includes(initialView)) {
    setView("jobs", false);
    void selectJob(requestedJobId, initialView).catch(error => {
      if (error?.name !== "AbortError") setView("jobs");
    });
  } else {
    setView(initialView, false);
  }
  window.setModernView = setView;
  window.openModernJob = selectJob;
  window.openModernWorkspace = (jobId, filter = "all", line = null) => {
    const openWorkspace = () => {
      if (jobId) setWorkspaceForJob(jobId);
      const frame = toolDeck.querySelector(".modern-subtitles-frame");
      if (frame) {
        const url = new URL(frame.src);
        if (filter && filter !== "all") url.searchParams.set("filter", filter);
        else url.searchParams.delete("filter");
        if (line) url.searchParams.set("line", line);
        else url.searchParams.delete("line");
        if (frame.src !== url.href) frame.src = url.href;
      }
      const nextUrl = new URL(window.location.href);
      if (jobId) nextUrl.searchParams.set("job", jobId);
      if (filter && filter !== "all") nextUrl.searchParams.set("filter", filter);
      else nextUrl.searchParams.delete("filter");
      if (line) nextUrl.searchParams.set("line", line);
      else nextUrl.searchParams.delete("line");
      nextUrl.hash = "subtitles";
      history.replaceState(null, "", `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      setView("subtitles", false);
    };
    if (jobId && jobId !== window.modernSelectedJobId) {
      return selectJob(jobId, "subtitles").then(() => {
        if (window.modernSelectedJobId === jobId) openWorkspace();
      }).catch(error => {
        if (error?.name !== "AbortError") setView("jobs");
      });
    }
    openWorkspace();
    return Promise.resolve();
  };
})();
