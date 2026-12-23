export function installTouchGuard({
  root,
  windowObject = window,
  repeatDelay = 350,
}) {
  const recentClicks = new WeakMap();

  function isEditableTarget(target) {
    return target instanceof windowObject.Element
      && Boolean(target.closest(
        'input, textarea, select, [contenteditable="true"]',
      ));
  }

  function handleClickCapture(event) {
    const target = event.target;
    if (!(target instanceof windowObject.Element)) return;
    const button = target.closest('button, [role="button"], .game-button');
    if (!button || event.detail === 0) return;

    const now = windowObject.performance.now();
    const previous = recentClicks.get(button);
    const isRepeated = event.detail > 1
      || (previous !== undefined && now - previous < repeatDelay);

    if (isRepeated) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    recentClicks.set(button, now);
  }

  function handleDoubleClick(event) {
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
  }

  function handleGestureStart(event) {
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
  }

  root.addEventListener('click', handleClickCapture, true);
  root.addEventListener('dblclick', handleDoubleClick, true);
  root.addEventListener('gesturestart', handleGestureStart, {
    capture: true,
    passive: false,
  });

  return () => {
    root.removeEventListener('click', handleClickCapture, true);
    root.removeEventListener('dblclick', handleDoubleClick, true);
    root.removeEventListener('gesturestart', handleGestureStart, true);
  };
}
