(() => {
  function dismissOnBackdrop(dialog, dismiss = () => dialog.close()) {
    if (!dialog) return;
    let beganOutside = false;
    const isBackdrop = event => {
      if (event.target !== dialog) return false;
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
    };
    dialog.addEventListener("pointerdown", event => {
      beganOutside = event.isPrimary && event.button === 0 && isBackdrop(event);
    });
    dialog.addEventListener("pointercancel", () => { beganOutside = false; });
    dialog.addEventListener("close", () => { beganOutside = false; });
    dialog.addEventListener("click", event => {
      const shouldDismiss = beganOutside && dialog.open && isBackdrop(event);
      beganOutside = false;
      if (shouldDismiss) dismiss();
    });
  }

  window.DialogControls = { dismissOnBackdrop };
})();
