const drawPresets = () => {
  const board = getStoryboard();
  const preset = (seconds, text, instant) => {
    const on = !settings.byCount && settings.seconds === seconds;
    const button = el('button', { textContent: (instant ? '\u26a1' : '') + text, ariaPressed: String(on), title: seconds === 'instant' ? 'As many frames as this video can show straight away' : instant ? 'Shows straight away' : 'Has to read frames from the video, about 10 a second' });
    button.onclick = () => { leaveSearch(); Object.assign(settings, { byCount: false, seconds }); sync(); };
    return button;
  };
  let useful = PRESETS.filter(seconds => (end - start) / seconds >= 4 && (end - start) / seconds <= MAX_FRAMES);
  if (board && settings.seconds !== board.seconds) useful = useful.filter(seconds => seconds !== board.seconds); // Auto is the same
  const focused = [...presets.children].indexOf(document.activeElement);
  presets.replaceChildren(
    ...(board ? [preset('instant', 'Auto', true)] : []),
    ...useful.map(seconds => preset(seconds, seconds < 60 ? `${seconds}s` : `${seconds / 60}m`, board && isMultiple(seconds, board.seconds))),
  );
  presets.children[focused]?.focus();
};

// Shows the current choice everywhere, then redraws once it settles. Leaves the number box alone while it's typed in
const showAmount = () => { amountInput.value = settings.byCount ? settings.count : +secondsApart(getStoryboard()).toFixed(2); };
const sync = typing => {
  const percent = time => `${time / duration * 100}%`;
  startInput.value = start;
  endInput.value = end;
  startLabel.textContent = clock(start, 1);
  endLabel.textContent = clock(end, 1);
  before.style.cssText = `left:0;width:${percent(start)}`;
  mover.hidden = end - start > duration - 0.2; // nowhere to slide to
  mover.style.cssText = `left:${percent(start)};width:${percent(end - start)}`;
  after.style.cssText = `right:0;width:${percent(duration - end)}`;
  secondsButton.ariaPressed = String(!settings.byCount);
  countButton.ariaPressed = String(settings.byCount);
  amountInput.ariaLabel = settings.byCount ? 'Number of frames' : 'Seconds apart';
  if (!typing) showAmount();
  fitButton.ariaPressed = String(settings.fit);
  drawPresets();
  save();
  clearTimeout(drawTimer);
  drawTimer = setTimeout(() => { if (dialog.open) drawGrid(); }, 200);
};
const setRange = (a, b) => {
  leaveSearch();
  choosePart(a, b);
};
const choosePart = (a, b) => {
  isAround = false;
  part = null;
  start = Math.max(0, Math.min(a, b, duration - 0.1));
  end = Math.min(duration, Math.max(a, b, start + 0.1));
  sync();
};

const leavePeek = () => {
  if (!peek) return;
  ({ start, end, isAround, part, found } = peek);
  Object.assign(settings, peek.settings);
  peek = null;
  if (found?.scores) { rank(found); if (found.todo.length) keepSearching(); } // it may have been stopped meanwhile
};
// Right-clicking a frame shows what's between the frames on either side of it, and doing it again goes back
grid.oncontextmenu = event => {
  const time = shown.times[shown.tiles.indexOf(event.target.closest('.tile'))];
  if (!peek && time === undefined) return;
  event.preventDefault();
  if (peek) { leavePeek(); sync(); return; }
  const { gap } = shown;
  peek = { start, end, isAround, part, found, settings: { byCount: settings.byCount, seconds: settings.seconds } };
  // Every second for the usual 5 or 10 apart, and never so many that reading them takes long
  Object.assign(settings, { byCount: false, seconds: gap < 5 ? gap / 5 : Math.max(1, gap / 10) });
  found = null; // but its search carries on meanwhile
  choosePart(time - gap, time + gap + 0.01); // a hair more, so the frame at the end shows too
};
const showWhole = () => {
  leavePeek();
  setRange(0, duration);
};
const showDefault = () => {
  leavePeek();
  Object.assign(settings, { byCount: false, seconds: 'instant' });
  setRange(0, duration);
};
const showPart = (kind, { start, end }) => {
  leavePeek();
  setRange(start, end);
  isAround = true;
  part = kind;
  dialog.focus(); // out of the number box, so the arrow keys go to the other parts
};
const showChapter = index => {
  if (!chapters.length) status.textContent = 'This video has no chapters';
  else if (chapters[index]) showPart('chapter', chapters[index]);
};
const showScene = async index => {
  if (scenes.length < 2) { status.textContent = 'No scene changes found so far'; return; }
  if (!scenes[index] || adShowing()) return;
  const { start: from, end: until } = scenes[index];
  if (await sharpen([from, until])) showPart('scene', scenes[partAt(scenes, from)]);
};
// Finds when scenes really change, by halving the time between the frames on either side until a third of a second is left
const sharpen = async edges => {
  const run = ++captureRun;
  const stopped = () => run !== captureRun || adShowing();
  const video = getVideo();
  for (const edge of edges) {
    const prints = hasMeanings ? meanings : tinies;
    const times = [...prints.keys()].sort((a, b) => a - b);
    let later = keyOf(edge);
    let earlier = times[times.indexOf(later) - 1];
    if (earlier === undefined) continue; // the start or end of the video
    const [before, after] = [tinies.get(earlier), tinies.get(later)];
    const [printBefore, printAfter] = [prints.get(earlier), prints.get(later)];
    while (later - earlier > 34) {
      status.textContent = 'Finding exactly where this scene starts and ends';
      hold();
      const middle = Math.round((earlier + later) / 2);
      if (!await goTo(middle / 100, stopped, 1500) || stopped()) break;
      let tiny;
      try { tiny = shrink(video, 0, 0, video.videoWidth, video.videoHeight); } catch { break; } // YouTube's backup streams can't be read
      // Counts as whichever side it's closer to, so a crossfade doesn't become a scene of its own
      const isBefore = difference(tiny, before) < difference(tiny, after);
      if (isBefore) earlier = middle; else later = middle;
      tinies.set(middle, isBefore ? before : after);
      prints.set(middle, isBefore ? printBefore : printAfter);
    }
    if (run !== captureRun) return false;
  }
  putBack();
  findScenes();
  return true;
};
const showAround = minutes => {
  if (adShowing()) return; // the time is the ad's
  leavePeek();
  setRange(position() - minutes * 60, position() + minutes * 60);
  isAround = true;
};
