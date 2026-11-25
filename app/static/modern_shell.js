(() => {
  const readPreference = key => {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  };
  const themeKey = "ai-subcontext-modern-theme";
  const systemTheme = window.matchMedia("(prefers-color-scheme: light)");
  const applyTheme = () => {
    const theme = readPreference(themeKey);
    document.body.dataset.modernTheme = theme === "light" || theme === "dark" ? theme : (systemTheme.matches ? "light" : "dark");
  };
  applyTheme();
  const params = new URLSearchParams(window.location.search);
  if (params.get("embedded") === "modern") {
    document.body.classList.add("modern-embedded-tool");
    document.querySelector("[data-console-link]")?.remove();
    if (document.body.classList.contains("review-page")) {
      const sync = document.getElementById("review-sync-status");
      const progressHead = document.querySelector(".review-progress-head");
      const refresh = document.getElementById("review-page-refresh");
      const actions = document.getElementById("review-workspace-actions");
      if (sync && progressHead) progressHead.insertBefore(sync, document.getElementById("review-progress-value"));
      if (refresh && actions) {
        refresh.textContent = "↻";
        refresh.title = "Refresh subtitles";
        refresh.setAttribute("aria-label", "Refresh subtitles");
        actions.append(refresh);
      }
      document.querySelector(".workspace-header > .panel-head")?.classList.add("modern-workspace-toolbar-integrated");
    }
    return;
  }
  systemTheme.addEventListener?.("change", applyTheme);
  window.addEventListener("storage", event => {
    if (event.key === themeKey) applyTheme();
  });
  if (params.get("from") !== "modern") return;

  const page = document.body.classList.contains("review-page") ? "subtitles" : "prompt";
  const pathJobId = window.location.pathname.match(/^\/review\/([^/]+)/)?.[1] || "";
  let rememberedWorkspace = "";
  try {
    const url = new URL(readPreference("ai-subcontext-modern-workspace") || "", window.location.origin);
    if (url.origin === window.location.origin && /^\/review\/[^/]+$/.test(url.pathname)) rememberedWorkspace = url.href;
  } catch (_) { /* A workspace may have been removed or stored by an older version. */ }
  const rememberedJobId = rememberedWorkspace.match(/\/review\/([^/?#]+)/)?.[1] || "";
  let jobId = "";
  try { jobId = decodeURIComponent(pathJobId || rememberedJobId); } catch (_) { /* Ignore malformed URLs. */ }
  const jobQuery = jobId ? `?job=${encodeURIComponent(jobId)}` : "";
  const subtitlesUrl = page === "subtitles"
    ? window.location.href
    : (rememberedWorkspace || "#");

  document.body.classList.add("modern-ui", "modern-tool-ui");

  const sidebar = document.createElement("aside");
  sidebar.className = "modern-sidebar";
  sidebar.innerHTML = `
    <div class="modern-brand"><span>AI</span> SubContext</div>
    <nav class="modern-primary-nav" aria-label="Application">
      <a href="/#setup" aria-label="New translation" data-mobile-label="New"><span aria-hidden="true">＋</span> New translation</a>
      <a href="/#jobs" aria-label="Saved jobs" data-mobile-label="Jobs"><span aria-hidden="true">☷</span> Jobs</a>
      <a href="/${jobQuery}#overview" aria-label="Current job" data-mobile-label="Current job"><span aria-hidden="true">◫</span> Current job</a>
    </nav>
    <div class="modern-recent-heading">Recent jobs</div>
    <div class="modern-recent-jobs" data-modern-recent-jobs><div class="modern-recent-loading">Loading jobs…</div></div>
    <div class="modern-sidebar-spacer"></div>
    <nav class="modern-secondary-nav" aria-label="Tools"><a href="/legacy" aria-label="Legacy interface" data-mobile-label="Legacy"><span class="modern-compact-legacy" aria-hidden="true">⇤</span> Legacy interface</a></nav>
  `;

  const topbar = document.createElement("header");
  topbar.className = "modern-topbar modern-tool-topbar";
  topbar.innerHTML = `
    <div><div class="modern-kicker">${page === "subtitles" ? "Subtitle review" : "Translation tools"}</div><h1 data-modern-shell-title>${page === "subtitles" ? "Loading job…" : "Prompt Lab"}</h1></div>
    <nav class="modern-view-tabs" aria-label="Job sections">
      <a href="/${jobQuery}#overview">Overview</a>
      <a data-open-subtitles ${page === "subtitles" ? 'class="is-active" aria-current="page"' : ""} ${subtitlesUrl === "#" ? 'role="link" aria-disabled="true"' : ""}>Subtitles</a>
      <a href="/prompt-lab?from=modern" ${page === "prompt" ? 'class="is-active" aria-current="page"' : ""}>Prompt Lab</a>
      <a href="/${jobQuery}#settings">Settings</a>
    </nav>
  `;
  if (subtitlesUrl !== "#") topbar.querySelector("[data-open-subtitles]")?.setAttribute("href", subtitlesUrl);

  const main = document.querySelector("main");
  if (!main) return;
  main.before(sidebar);
  main.prepend(topbar);

  const consoleLink = document.querySelector("[data-console-link]");
  consoleLink?.remove();

  if (page === "subtitles") {
    try { localStorage.setItem("ai-subcontext-modern-workspace", window.location.href); } catch (_) { /* The current workspace stays open. */ }
    const sourceTitle = document.getElementById("review-page-title");
    const shellTitle = topbar.querySelector("[data-modern-shell-title]");
    const syncTitle = () => { shellTitle.textContent = sourceTitle?.textContent || "Subtitle review"; };
    if (sourceTitle instanceof Node) new MutationObserver(syncTitle).observe(sourceTitle, { childList: true, subtree: true });
    syncTitle();
  }

  async function loadRecentJobs() {
    const target = sidebar.querySelector("[data-modern-recent-jobs]");
    try {
      const response = await fetch("/api/jobs?view=summary");
      if (!response.ok) throw new Error();
      const jobs = await response.json();
      target.innerHTML = "";
      for (const job of jobs.slice(0, 8)) {
        const link = document.createElement("a");
        link.className = "modern-recent-job";
        link.href = `/?job=${encodeURIComponent(job.id)}#overview`;
        link.title = job.title || job.filename || "Open job";
        const title = document.createElement("strong");
        title.textContent = job.title || job.filename || "Untitled job";
        const meta = document.createElement("span");
        const translated = Number(job.translated_count ?? job.translated_line_count ?? 0);
        const source = Number(job.source_count ?? job.source_line_count ?? 0);
        meta.textContent = `${translated}/${source} · ${job.status || "saved"}`;
        link.append(title, meta);
        target.append(link);
      }
    } catch {
      target.innerHTML = '<div class="modern-recent-loading">Jobs unavailable</div>';
    }
  }
  void loadRecentJobs();
})();
