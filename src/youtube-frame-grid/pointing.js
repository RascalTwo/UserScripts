// Dragging from one frame to another shows only that part
grid.onpointerdown = event => {
  const { times, tiles, gap } = shown;
  const from = tiles.indexOf(event.target.closest('.tile'));
  if (from < 0 || event.button || found) return; // what a search found isn't in order, so there's no part to drag over
  const oldStatus = status.textContent;
  let first = from;
  let last = from;
  grid.onpointermove = move => {
    const to = tiles.indexOf(document.elementFromPoint(move.clientX, move.clientY)?.closest('.tile'));
    if (to < 0 || (to === from && !grid.classList.contains('choosing'))) return;
    grid.setPointerCapture(event.pointerId); // from here on it's a drag, so letting go doesn't click a frame
    [first, last] = [Math.min(from, to), Math.max(from, to)];
    grid.classList.add('choosing');
    tiles.forEach((tile, i) => tile.classList.toggle('chosen', i >= first && i <= last));
    status.textContent = first === last ? 'Let go here to cancel' : `Let go to show only ${clock(times[first], 1)} to ${clock(Math.min(duration, times[last] + gap), 1)}`;
  };
  const stop = () => {
    grid.onpointermove = grid.onpointerup = grid.onpointercancel = null;
    if (!grid.classList.contains('choosing')) return;
    grid.classList.remove('choosing');
    status.textContent = oldStatus;
  };
  grid.onpointerup = () => {
    stop();
    if (first !== last) setRange(times[first], times[last] + gap);
  };
  grid.onpointercancel = stop;
};

// Small frames get a bigger look while pointed at
let zoomAspect = 0;
let zoomed;
const fillZoom = () => {
  zoom.classList.toggle('waiting', zoomed.classList.contains('waiting'));
  zoom.replaceChildren(...[...zoomed.children].filter(child => child !== alikeButton).map(child => child.cloneNode(true)));
};
// One button for all frames, moved to whichever is pointed at. The keyboard has M for it
const alikeButton = el('span', { className: 'alike', title: 'Find frames like this one (M)' }, icon('M8 8h12v12H8zM4 16V4h12'));
alikeButton.onclick = event => {
  event.stopPropagation(); // or the video goes to this frame
  findAlike(shown.times[shown.tiles.indexOf(alikeButton.closest('.tile'))]);
};
const showZoom = event => {
  const tile = event.target.closest?.('.tile');
  if (tile && alikeButton.parentElement !== tile) tile.append(alikeButton);
  zoom.hidden = !tile || !zoomAspect;
  if (zoom.hidden) return;
  const width = zoomAspect > 1 ? 360 : 200;
  const height = width / zoomAspect;
  const box = tile.getBoundingClientRect();
  const left = box.right + 8 + width > innerWidth ? box.left - width - 12 : box.right + 8;
  const top = Math.max(grid.getBoundingClientRect().top, Math.min(innerHeight - height - 12, box.top + box.height / 2 - height / 2));
  zoom.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
  zoomed = tile;
  fillZoom();
};
grid.addEventListener('pointerover', showZoom);
grid.addEventListener('focusin', showZoom);
grid.addEventListener('pointerleave', () => { zoom.hidden = true; });
