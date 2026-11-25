(() => {
  const tooltip = document.createElement("div");
  tooltip.id = "field-help-tooltip";
  tooltip.className = "field-help-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  let activeTrigger = null;
  let pinned = false;

  function closeHelp() {
    activeTrigger?.removeAttribute("aria-describedby");
    activeTrigger?.setAttribute("aria-expanded", "false");
    tooltip.hidden = true;
    activeTrigger = null;
    pinned = false;
  }

  function positionHelp() {
    if (!activeTrigger) return;
    const anchor = activeTrigger.getBoundingClientRect();
    if (!activeTrigger.isConnected || anchor.bottom <= 0 || anchor.top >= window.innerHeight || !anchor.width) {
      closeHelp();
      return;
    }
    const gap = 8;
    const { width, height } = tooltip.getBoundingClientRect();
    const left = Math.max(gap, Math.min(anchor.left, document.documentElement.clientWidth - width - gap));
    const below = anchor.bottom + gap;
    const top = below + height <= window.innerHeight - gap ? below : Math.max(gap, anchor.top - height - gap);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function showHelp(trigger, keepOpen = false) {
    if (pinned && activeTrigger !== trigger && !keepOpen) return;
    if (activeTrigger !== trigger) closeHelp();
    activeTrigger = trigger;
    pinned ||= keepOpen;
    tooltip.textContent = trigger.dataset.fieldHelp;
    (trigger.closest("dialog[open]") || document.body).append(tooltip);
    tooltip.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("aria-describedby", tooltip.id);
    positionHelp();
  }

  for (const trigger of document.querySelectorAll(".info-dot[title]")) {
    trigger.dataset.fieldHelp = trigger.title;
    trigger.removeAttribute("title");
    const fieldLabel = trigger.parentElement.textContent.replace(/\s*\?\s*$/, "").trim();
    trigger.tabIndex = 0;
    trigger.setAttribute("role", "button");
    trigger.setAttribute("aria-label", fieldLabel ? `Help for ${fieldLabel}` : "Field help");
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("focus", () => showHelp(trigger));
    trigger.addEventListener("pointerenter", event => {
      if (event.pointerType === "mouse") showHelp(trigger);
    });
    trigger.addEventListener("pointerleave", () => {
      if (activeTrigger === trigger && !pinned && document.activeElement !== trigger) closeHelp();
    });
    trigger.addEventListener("blur", () => {
      if (activeTrigger === trigger) closeHelp();
    });
    trigger.addEventListener("click", event => {
      event.preventDefault();
      if (activeTrigger === trigger && pinned) closeHelp();
      else showHelp(trigger, true);
    });
    trigger.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      trigger.click();
    });
  }

  document.addEventListener("pointerdown", event => {
    if (activeTrigger && !activeTrigger.contains(event.target)) closeHelp();
  });
  document.addEventListener("keydown", event => {
    if (!activeTrigger || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closeHelp();
  }, true);
  window.addEventListener("resize", positionHelp);
  document.addEventListener("scroll", positionHelp, { capture: true, passive: true });
})();
