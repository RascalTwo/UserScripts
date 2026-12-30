const drawGrid = () => {
  captureRun++;
  zoom.hidden = true;
  const board = getStoryboard();
  const video = getVideo();
  const aspect = board ? board.width / board.height : video.videoWidth / video.videoHeight;
  how.hidden = !found; // before measuring what's left for the frames
  how.textContent = found?.how;
  let { times, gap, note } = found ? { times: found.times, gap: found.gap ?? secondsApart(board), note: found.note } : pickTimes(board);
  amountText.textContent = found ? (settings.byCount ? 'frames' : 's') : settings.byCount ? `frames, ${+gap.toFixed(2)}s apart` : `s, ${times.length} frame${times.length === 1 ? '' : 's'}`;

  const decimals = gap >= 1 && times.every(time => isMultiple(time, 1)) ? 0 : isMultiple(gap, 0.1) || (settings.byCount && gap >= 0.1) ? 1 : 2;
  layOut(Math.max(times.length, found?.size ?? 0), aspect, clock(found ? duration : times.at(-1), decimals).length); // room for all of a search's frames, so they don't resize as they come in
  momentButton.hidden = !found?.possible || !found.scores || found.todo.length > 0 || gap <= 1 / getFps();
  const chosen = partAt(part === 'chapter' ? chapters : scenes, start);
  const about = { chapter: () => `Chapter ${chosen + 1} of ${chapters.length}: ${chapters[chosen].title}`, scene: () => `Scene ${chosen + 1} of ${scenes.length}` }[part];
  const tips = [!found && about && `${about()}. \u2190 and \u2192 go to the others`, note, zoomAspect && 'Point at a frame to enlarge it', found ? 'Right-click one to look closer, or M for more like it. Esc to go back' : peek ? 'Esc or right-click to go back' : 'Right-click a frame to look closer, or press M for more like it'];
  note = tips.filter(Boolean).join('. ');
  status.textContent = note;
  status.classList.toggle('found', !!found);

  const missing = [];
  const tiles = times.map((time, i) => {
    const label = clock(time, decimals);
    const tile = el('button', { className: 'tile', ariaLabel: `Go to ${label}` }, el('time', { textContent: label }));
    const chapter = chapters[partAt(chapters, time)];
    if (found) {
      if (i >= found.possible) tile.classList.add('unlikely');
      const [score, more = ''] = found.scoreOf(keyOf(time));
      tile.ariaLabel += `, ${score}${more}`;
      tile.append(el('span', { className: 'score' }, score, el('span', { className: 'more', textContent: more })));
    }
    if (chapter && !found && (i === 0 || partAt(chapters, times[i - 1]) !== partAt(chapters, time))) {
      tile.classList.add('chapter');
      tile.ariaLabel += `, ${chapter.title}`;
      tile.append(el('span', { className: 'name', textContent: chapter.title, title: `Go to where this chapter starts, ${clock(chapter.start)}` }));
    }
    const url = frames.get(keyOf(time));
    if (url) {
      showReal(tile, url);
    } else {
      if (board) tile.prepend(board.image(Math.min(board.count - 1, Math.round(time / board.seconds))));
      if (!found && (!board || !isMultiple(time, board.seconds))) {
        tile.classList.add('waiting');
        missing.push({ time, tile });
      }
    }
    tile.onclick = event => {
      if (adShowing()) { status.textContent = 'An ad is playing. Pick a frame once it ends'; return; }
      if (home === null) resume = !getVideo().paused; // otherwise a capture has it paused, and resume already says
      home = event.target.className === 'name' ? chapter.start : time;
      dialog.close();
    };
    return tile;
  });
  grid.replaceChildren(preview, ...tiles);
  grid.scrollTop = 0;
  shown = { times, tiles, gap };
  paintScenes();
  if (missing.length) capture(missing, note); else putBack();
};

// Keeps the picture, the playhead and the current frame's outline up with the video
const follow = () => {
  if (!dialog.open) return;
  requestAnimationFrame(follow);
  const video = getVideo();
  if (!video) return;
  if (home === null && video.readyState >= 2) drawVideo(screen, screenWidth);
  if (adShowing()) return; // the time is the ad's
  const time = position();
  playhead.style.left = `${time / duration * 100}%`;
  const now = shown.tiles[!found && time >= start && time <= end ? shown.times.findLastIndex(each => each <= time + 0.001) : -1];
  const marked = grid.querySelector('.now');
  if (now === marked) return;
  marked?.classList.remove('now');
  now?.classList.add('now');
};
playButton.onclick = () => {
  const video = getVideo();
  if (home !== null) resume = !resume; // a capture has it paused, so this decides what happens after
  else if (video.paused) video.play();
  else video.pause();
};
resizer.onpointerdown = event => {
  resizer.setPointerCapture(event.pointerId);
  const box = grid.getBoundingClientRect();
  const [fromX, fromY, from] = [event.clientX, event.clientY, preview.offsetHeight / box.height];
  // The video stays centred, so it grows by twice what the corner moves
  resizer.onpointermove = move => {
    const x = (move.clientX - fromX) * preview.offsetHeight / preview.offsetWidth;
    const y = move.clientY - fromY;
    resizePreview(from + 2 * (Math.abs(x) > Math.abs(y) ? x : y) / box.height);
  };
  resizer.onlostpointercapture = () => { resizer.onpointermove = null; };
};
