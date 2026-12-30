const leaveSearch = () => {
  searchRun++;
  searchText.textContent = '';
  found = null;
};
// The frames of the chosen part that are already here, so the video never has to pause
const searchable = () => {
  const times = [...previews.keys(), ...frames.keys()].filter(time => time >= start * 100 && time <= end * 100);
  if (!times.length) throw new Error('No frames to search here yet');
  return times;
};
const showProblem = (error, stopped) => {
  if (stopped()) return;
  console.error('Could not search', error);
  searchText.textContent = error.message;
};
// Has EmbeddingGemma describe the frames it hasn't seen yet
const describeAll = async (times, stopped, tell) => {
  const seen = gemmas;
  const todo = times.filter(time => !seen.has(time));
  const { batch } = DETECTORS.ollama;
  for (let i = 0; i < todo.length && !stopped(); i += batch) {
    tell?.(i, todo.length);
    const some = todo.slice(i, i + batch);
    const vectors = await describe.ollama(await Promise.all(some.map(pictureAt)));
    some.forEach((time, j) => seen.set(time, vectors[j]));
  }
};

// Being unsure counts for much more than being unclear, or clear pictures of something else come first
const worth = ({ match, clearness }) => (match >= 0.5 ? 1 + match ** 4 * clearness : match);
const rank = search => {
  const { scores, todo, wanted, size } = search;
  const ranked = [...scores.keys()].sort((a, b) => worth(scores.get(b)) - worth(scores.get(a)));
  const possible = ranked.filter(time => scores.get(time).match >= 0.5).length;
  // D1 can miss small things, so in the end the next best ones show too, dimmed
  search.times = ranked.slice(0, Math.min(MAX_FRAMES, todo.length ? possible : Math.max(size, possible))).map(time => time / 100);
  search.possible = possible;
  const matches = `${search.before ? 'Looked closer around the best 3. ' : ''}${possible} possible ${possible === 1 ? 'match' : 'matches'} for \u201c${wanted}\u201d${todo.length ? ' so far' : ''}, surest and clearest first`;
  search.note = possible ? matches + (search.times.length > possible ? '. Dimmed ones are unlikely' : '')
    : todo.length ? `Looking for \u201c${wanted}\u201d` : `Nothing looks like \u201c${wanted}\u201d. These came closest`;
};
// Shows matches as they come in, but not while someone is about to click one
let touched = 0;
let refreshTimer;
const refresh = () => {
  refreshTimer ??= setTimeout(() => {
    refreshTimer = undefined;
    if (!found?.scores || !dialog.open) return;
    if (Date.now() - touched < 700) { refresh(); return; }
    const before = found.note + found.times;
    rank(found);
    if (found.note + found.times === before) return;
    const focused = shown.times[shown.tiles.indexOf(document.activeElement)];
    const { scrollTop } = grid;
    drawGrid();
    grid.scrollTop = scrollTop;
    shown.tiles[shown.times.indexOf(focused)]?.focus();
  }, 250);
};
for (const type of ['pointermove', 'pointerdown', 'wheel']) grid.addEventListener(type, () => { touched = Date.now(); }, { passive: true });
