// Which moments to show, and what to tell the user about them
const pickTimes = board => {
  const until = Math.min(end, duration - 0.1); // the picture can stop slightly before the sound does
  const length = until - start;
  const frame = 1 / getFps();
  if (settings.byCount) {
    const existing = Math.max(1, Math.ceil(length / frame));
    const shown = Math.min(settings.count, MAX_FRAMES, existing);
    const gap = length / shown;
    const times = Array.from({ length: shown }, (_, i) => {
      const time = start + i * gap;
      if (board && gap >= board.seconds * 0.99) return Math.min(board.count - 1, Math.ceil(time / board.seconds - 0.01)) * board.seconds;
      // Use a frame that was already read if there's one close enough
      for (let near = 0; near <= gap * 10; near++) {
        for (const key of [keyOf(time) + near, keyOf(time) - near]) if (frames.has(key)) return key / 100;
      }
      return time;
    });
    const note = shown === settings.count ? '' : shown === existing ? `This part only has ${existing} frames` : `Showing ${MAX_FRAMES}, the most at once`;
    return { times, gap, note };
  }
  // Count from the start of the video, not of the chosen part, so other spacings and parts land on the same frames
  let gap = Math.max(frame, secondsApart(board));
  let note = gap === frame ? 'Showing every frame there is' : '';
  const tooMany = Math.ceil(length / gap / MAX_FRAMES);
  if (tooMany > 1) {
    gap *= tooMany;
    note = `Showing one every ${+gap.toFixed(2)}s, because ${MAX_FRAMES} frames is the most at once`;
  }
  const first = Math.ceil(start / gap - 0.001);
  const times = [];
  for (let i = first; i * gap < until - 0.001; i++) times.push(i * gap);
  return { times: times.length ? times : [start], gap, note };
};
const secondsApart = board => (settings.seconds === 'instant' ? board?.seconds ?? Math.max(1, duration / 25) : settings.seconds);

// Sizes the frames to fit around the video, which covers a square block of n by n of them so it keeps their shape
const layOut = (count, aspect, labelLength) => {
  const { clientWidth: W, clientHeight: H } = grid;
  const space = settings.fit && count > 150 ? 1 : 4;
  const blockIn = (columns, rows) => Math.max(1, Math.min(columns, Math.round(rows * settings.preview)));
  // Use whichever column count gives the biggest tiles that all fit
  let best = { width: 0 };
  for (let columns = 1; columns <= count + 1; columns++) {
    let rows = Math.ceil((count + 1) / columns);
    while (columns * rows - blockIn(columns, rows) ** 2 < count) rows++;
    const width = Math.min((W - space * (columns - 1)) / columns, (H - space * (rows - 1)) / rows * aspect);
    if (width > best.width) best = { columns, width, rows };
  }
  const readable = aspect > 1 ? 110 : 72;
  if (!settings.fit && best.width < readable) {
    const columns = Math.floor((W - 16 + space) / (readable + space)); // 16 leaves room for the scrollbar
    const width = (W - 16 + space) / columns - space;
    best = { columns, width, rows: Math.max(1, Math.floor((H + space) / (width / aspect + space))) }; // the rows in view before scrolling
  }
  const width = Math.max(1, best.width - 0.01); // a hair less, so rounding can't cause a scrollbar
  const height = width / aspect;
  grid.style.gap = `${space}px`;
  grid.style.overflowY = settings.fit ? 'hidden' : 'auto';
  grid.style.gridTemplateColumns = `repeat(${best.columns}, ${width}px)`;
  grid.style.gridAutoRows = `${height}px`;
  grid.style.gridTemplateRows = settings.fit ? `repeat(${best.rows}, ${height}px)` : ''; // even the empty ones, so nothing moves as a search fills them
  const block = blockIn(best.columns, best.rows);
  const middle = size => Math.floor((size - block) / 2) + 1;
  preview.style.gridArea = `${middle(best.rows)} / ${middle(best.columns)} / span ${block} / span ${block}`;
  screenWidth = block * (width + space) * devicePixelRatio;
  // Labels cover at most a tenth of a frame. Under 9px they're unreadable, so they only show on hover
  const label = Math.min(13, Math.sqrt(0.1 * width * height / (1.2 * (0.56 * labelLength + 0.6))));
  grid.style.setProperty('--label', `${label}px`);
  grid.classList.toggle('unlabelled', label < 9);
  grid.classList.toggle('tiny', width < 48);
  zoomAspect = width < 160 ? aspect : 0;
  grid.classList.toggle('small', width < 160); // then only the enlarged frame has room for the whole score
  relayOut = () => layOut(count, aspect, labelLength);
};
let relayOut;
let screenWidth = 0;
const resizePreview = share => {
  settings.preview = Math.max(0.15, Math.min(0.9, share));
  save();
  relayOut?.();
};
