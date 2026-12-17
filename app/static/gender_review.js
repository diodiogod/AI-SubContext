// Workshop choices live with the tab's other drafts. A changed line invalidates them.
const genderChoices = new Map();
let genderBatch = false;
let genderUndo = null;

function restoreGenderChoices(entries) {
  genderChoices.clear();
  if (Array.isArray(entries)) {
    for (const pair of entries) if (Array.isArray(pair)) genderChoices.set(...pair);
  }
}

function genderChoice(line) {
  const choice = genderChoices.get(line.position);
  return choice?.before === line.translated_text ? choice : null;
}

function genderVisible(line) {
  return line.gender && !genderChoice(line)?.dismissed;
}

function markAgreement(html, line) {
  if (currentFilter !== "gender" || !line.gender?.words?.length || !html) return html;
  const words = new Set(line.gender.words);
  // Only touch text nodes in the already sanitized subtitle preview.
  const template = document.createElement("template");
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parts = node.data.split(/(\p{L}+)/gu);
    node.replaceWith(...parts.map(word => {
      if (!words.has(word.toLowerCase())) return word;
      const mark = document.createElement("mark");
      mark.textContent = word;
      mark.className = "agreement-word";
      return mark;
    }));
  }
  return template.innerHTML;
}

function genderBadge(line) {
  if (currentFilter !== "gender" || !line.gender) return "";
  const choice = genderChoice(line);
  const label = choice?.unchanged ? "Unchanged" : choice?.after ? "Preview" : choice?.gender || (line.gender.kind === "conflict" ? "Mismatch?" : "Check");
  return `<span class="agreement-tag ${line.gender.kind}">${escapeHtml(label)}</span>`;
}

function genderButton(action, label, disabled = false, primary = false) {
  return `<button type="button" id="gender-${action}" data-agreement="${action}"
    class="${primary ? "primary" : "ghost"}" ${disabled ? "disabled" : ""}>${escapeHtml(label)}</button>`;
}

function renderGenderBar(job) {
  const bar = document.getElementById("gender-bar");
  bar.hidden = currentFilter !== "gender";
  document.body.classList.toggle("gender-mode", !bar.hidden);
  if (bar.hidden) return;
  const lines = getLines(job).filter(genderVisible);
  const conflicts = lines.filter(line => line.gender.kind === "conflict").length;
  const skipped = getLines(job).filter(line => line.gender && genderChoice(line)?.dismissed).length;
  const queued = lines.filter(line => genderChoice(line)?.gender && !genderChoice(line).after && !genderChoice(line).unchanged);
  const busy = reviewActionBusy();
  bar.innerHTML = `<div><strong>English → ${escapeHtml(job.gender_review.language)}</strong>
    <div class="job-meta">${job.gender_review?.has_voice ? conflicts + (conflicts === 1 ? " likely mismatch" : " likely mismatches") : "No voice evidence"} · ${lines.length - conflicts} worth checking</div></div>
    <div class="agreement-actions">
    ${skipped ? genderButton("restore", `Reopen (${skipped})`, busy) : ""}
    ${genderUndo ? genderButton("undo", `Undo line ${genderUndo.position + 1}`, busy) : ""}
    <label><input type="checkbox" id="gender-batch" ${genderBatch ? "checked" : ""} ${busy ? "disabled" : ""}> Queue choices</label>
    ${queued.length ? genderButton("run", `Preview all (${queued.length})`, busy, true) : ""}
    </div>`;
}

function genderInspector(job, line, disabled) {
  if (currentFilter !== "gender" || !line.gender) return "";
  const choice = genderChoice(line);
  const hit = line.gender;
  const conflict = hit.kind === "conflict";
  const reason = conflict
    ? `The voice hints suggest ${hit.expected} agreement for “${hit.phrases.join("”, “")}”.`
    : hit.address ? "Check who is being addressed." : "No clear agreement hint. Check who the words describe.";
  const neighbors = [line.position - 1, line.position + 1].map(i => getLine(job, i)).filter(Boolean);
  const locked = disabled || ["processing", "queued"].includes(job.status);
  const preview = choice?.after;
  return `<section class="agreement-panel" aria-label="Gender agreement">
    <div class="agreement-heading"><strong>${conflict ? "Likely mismatch" : "Worth checking"}</strong>
    ${job.gender_review.video ? genderButton("play", "▶ Play scene", reviewActionBusy()) : ""}</div>
    <div class="job-meta">${escapeHtml(reason)}</div>
    <div id="gender-video" aria-live="polite"></div>
    <div class="agreement-actions">
      ${["masculine", "feminine"].map(g => genderButton(g, (choice?.gender === g ? "✓ " : "") + g[0].toUpperCase() + g.slice(1), locked, g === (choice?.gender || hit.expected))).join("")}
      ${genderButton("dismiss", "Looks correct", locked)}
    </div>
    <div class="job-meta" ${preview ? "hidden" : ""}>${lineActionPending ? "Working…" : locked ? "Finish editing or translating before requesting a preview." :
      genderBatch ? "Choose agreement, then preview all queued lines together." : "Choose agreement to preview a model revision."}</div>
    ${preview ? `<div class="agreement-preview" role="status"><strong>Proposed translation</strong>
       ${renderSubtitlePreview(preview)}
       <div class="agreement-actions">${genderButton("accept", "Save revision", locked, true)}${genderButton("discard", "Discard", locked)}</div></div>`
      : choice?.unchanged ? `<div role="status">The model returned the same text. Try again or edit the line.</div>` : choice ? genderButton("discard", "Remove choice", locked) : ""}
    ${neighbors.length ? `<details><summary>Surrounding dialogue</summary>${neighbors.map(n => `<p><b>${n.position < line.position ? "Before" : "After"}</b> · ${escapeHtml(n.source_text)}</p>`).join("")}</details>` : ""}
  </section>`;
}

async function previewGender(position) {
  const line = getLine(currentJob, position);
  const choice = genderChoice(line);
  if (!choice?.gender || lineDrafts.has(lineKey(position))) return false;
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/lines/${position}/agreement?gender=${choice.gender}`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Preview failed.");
    if (choice.before !== data.before) throw new Error("Translation changed. Refresh the workshop.");
    if (data.after === data.before) {
      choice.unchanged = true;
      return true;
    }
    choice.after = data.after;
    return true;
  } catch (error) {
    showReviewToast(error.message || "Could not reach the model.", "error");
    return false;
  }
}

function advanceGender(position) {
  const rows = filteredLines(currentJob).filter(line => !genderChoice(line));
  if (advanceAfterEdit && rows.length) {
    selectedPosition = (rows.find(line => line.position > position) || rows[0]).position;
  }
}

async function handleGenderAction(action) {
  if (reviewActionBusy() || currentFilter !== "gender") return;
  const line = selectedLine(currentJob);
  const position = line?.position;
  if (action === "play") {
    const holder = document.getElementById("gender-video");
    const video = document.createElement("video");
    video.controls = video.playsInline = true;
    video.onloadeddata = () => {
      if (!holder.isConnected) { video.pause(); return; }
      holder.replaceChildren(video);
      void video.play().catch(() => {});
      video.scrollIntoView({ block: "nearest" });
    };
    video.onerror = () => { holder.textContent = "Clip unavailable. Check the video, audio track and FFmpeg."; };
    holder.textContent = "Preparing scene…";
    video.src = `/api/jobs/${encodeURIComponent(jobId)}/lines/${position}/clip`;
    return;
  }
  if (action === "run") {
    const positions = getLines(currentJob).filter(l => genderVisible(l) && genderChoice(l)?.gender && !genderChoice(l).after && !genderChoice(l).unchanged).map(l => l.position);
    clearReviewSearch();
    selectedPosition = positions[0];
    await runBulkReviewAction(positions, { title: "Preparing previews", successMessage: n => `${n} previews ready. Review each before saving.` }, previewGender);
    return;
  }
  if (action === "restore") {
    for (const [key, value] of genderChoices) if (value.dismissed) genderChoices.delete(key);
  } else if (action === "accept" || action === "undo") {
    const undo = action === "undo";
    const change = undo ? genderUndo : genderChoice(line);
    if (!change?.after) return;
    if (lineDrafts.has(lineKey(change.position))) {
      showReviewToast("Save or discard the manual edit first.", "error");
      return;
    }
    lineActionPending = true;
    try {
      renderAll();
      if (!await saveLineAt(change.position, undo ? change.before : change.after, "save", undo ? change.after : change.before)) return;
      genderUndo = undo ? null : change;
      genderChoices.set(change.position, { before: change.after, dismissed: true });
      if (!undo && advanceAfterEdit) {
        const rows = filteredLines(currentJob).filter(l => l.position !== change.position);
        selectedPosition = (rows.find(l => genderChoice(l)?.after) || rows.find(l => l.position > change.position) || rows[0])?.position ?? null;
      }
      if (undo) {
        genderChoices.delete(change.position);
        selectedPosition = change.position;
      }
      showReviewToast(undo ? "Original translation restored." : "Revision saved.", "success");
    } finally {
      lineActionPending = false;
      reviewFilterRevision++;
      renderAll();
    }
  } else if (action === "dismiss") {
    genderChoices.set(position, { before: line.translated_text, dismissed: true });
    reviewFilterRevision++;
    advanceGender(position);
  } else if (action === "discard") {
    genderChoices.delete(position);
  } else if (["masculine", "feminine"].includes(action)) {
    genderChoices.set(position, { position, gender: action, before: line.translated_text });
    if (genderBatch) advanceGender(position);
    else {
      lineActionPending = true;
      pauseReviewPollingForMutation("Preparing preview…");
      try {
        renderAll();
        await previewGender(position);
      } finally {
        lineActionPending = false;
        finishReviewMutation({ refresh: false });
      }
    }
  }
  reviewFilterRevision++;
  renderAll();
  tableBody.querySelector(`[data-row-position="${selectedPosition}"]`)?.scrollIntoView({ block: "nearest" });
  document.querySelector(".agreement-preview")?.scrollIntoView({ block: "nearest" });
  (document.getElementById("gender-accept") || document.getElementById("gender-masculine") || filtersEl.querySelector('[data-filter="gender"]'))?.focus({ preventScroll: true });
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-agreement]");
  if (button) void handleGenderAction(button.dataset.agreement);
});
document.addEventListener("change", event => {
  if (event.target.id !== "gender-batch") return;
  genderBatch = event.target.checked;
  renderSide(currentJob);
});
