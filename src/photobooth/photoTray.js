export function revealTrayPhoto(tray, index) {
  const photo = tray?.querySelector(`[data-photo-index="${index}"]`);
  if (!photo || !tray.clientWidth || !tray.clientHeight) return;

  const bounds = tray.getBoundingClientRect();
  const card = photo.getBoundingClientRect();
  const left = bounds.left + tray.clientLeft;
  const top = bounds.top + tray.clientTop;
  const right = left + tray.clientWidth;
  const bottom = top + tray.clientHeight;
  const horizontal = tray.scrollWidth > tray.clientWidth;
  const vertical = tray.scrollHeight > tray.clientHeight;
  const x = !horizontal ? 0 : card.left < left ? card.left - left : Math.max(0, card.right - right);
  const y = !vertical ? 0 : card.top < top ? card.top - top : Math.max(0, card.bottom - bottom);
  if (Math.abs(x) < 1 && Math.abs(y) < 1) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  tray.scrollBy({ left: x, top: y, behavior: reduced ? 'instant' : 'smooth' });
}
