// ==UserScript==
// @name         YouTube frame grid
// @namespace    rascaltwo
// @version      1.0.2
// @description  Press G to see a video or Short as a grid of frames, and click one to go there.
// @author       RascalTwo
// @license      MIT
// @homepageURL  https://github.com/RascalTwo/UserScripts
// @supportURL   https://github.com/RascalTwo/UserScripts/issues
// @downloadURL  https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-frame-grid.user.js
// @updateURL    https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-frame-grid.user.js
// @match        https://www.youtube.com/*
// @run-at       document-start
// @noframes
// @grant        none
// ==/UserScript==

(() => {
  if (window.youtubeFrameGrid) return;
  window.youtubeFrameGrid = true;

  const onShorts = () => location.pathname.startsWith('/shorts/');
  // Both players can exist at once, with the unused one hidden
  const getPlayer = () => document.querySelector(onShorts() ? '#shorts-player' : '#movie_player');
  const getVideo = () => getPlayer()?.querySelector('video');

  const getFps = () => {
    const formats = getPlayer().getPlayerResponse()?.streamingData?.adaptiveFormats ?? [];
    return formats.find(format => format.height === getVideo().videoHeight)?.fps ?? 30;
  };

  const isTyping = event => event.composedPath().some(node => node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName));
  const onKey = event => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const isG = event.key.toLowerCase() === 'g';
    if (dialog.open) {
      event.stopImmediatePropagation(); // keep YouTube from acting behind the grid
      if (isG && event.type === 'keydown') { event.preventDefault(); dialog.close(); }
      return;
    }
    if (!isG || event.shiftKey || isTyping(event) || !getVideo() || !(onShorts() || location.pathname === '/watch')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'keydown') openGrid();
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);

  // shortcut: at most 2000 frames at once so the tab stays responsive, draw only the visible ones if that's too few
  const MAX_FRAMES = 2000;
  let videoId;
  let duration = 0;
  let start = 0;
  let end = 0;
  let home = 0; // where the video was when the grid opened
  let resumeOnClose = false;
  let captureRun = 0; // changing it stops the capture in progress
  let drawTimer;
  // Frames already read from this video, by hundredths of a second. JPEGs, because thousands of raw images would fill memory
  let frames = new Map();
  const MAX_KEPT = 5000;
  const PRESETS = [0.5, 1, 2, 5, 10, 30, 60, 300];
  // seconds: 'instant' means as close together as YouTube's own preview frames allow
  const settings = { byCount: false, seconds: 'instant', count: 25, fit: true, ...JSON.parse(localStorage.getItem('yt-frame-grid') ?? '{}') };

  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const secondsButton = el('button', { textContent: 'Seconds apart' });
  const countButton = el('button', { textContent: 'Number of frames' });
  const amountInput = el('input', { type: 'number', min: 0, step: 'any' });
  const amountText = el('span');
  const presets = el('div', { className: 'presets' });
  const fitInput = el('input', { type: 'checkbox' });
  const wholeButton = el('button', { textContent: 'Whole video' });
  const closeButton = el('button', { textContent: 'Close (Esc)' });
  const status = el('div', { className: 'status', role: 'status' });
  const bar = el('div', { className: 'bar' },
    el('div', { className: 'pair' }, secondsButton, countButton), amountInput, amountText, presets,
    el('div', { className: 'gap' }), el('label', {}, fitInput, ' Fit on one screen'), wholeButton, closeButton);
  const strip = el('div', { className: 'strip' });
  const before = el('div', { className: 'outside' });
  const after = el('div', { className: 'outside' });
  const playhead = el('div', { className: 'playhead' });
  const startInput = el('input', { type: 'range', min: 0, step: 0.1, ariaLabel: 'Start' });
  const endInput = el('input', { type: 'range', min: 0, step: 0.1, ariaLabel: 'End' });
  const startLabel = el('output');
  const endLabel = el('output');
  const timeline = el('div', { className: 'timeline', title: 'Drag across to choose a part, or drag either end' }, strip, before, after, playhead, startInput, endInput);
  const range = el('div', { className: 'range' }, startLabel, timeline, endLabel);
  const grid = el('div', { className: 'grid' });
  const zoom = el('div', { className: 'zoom', hidden: true });
  const dialog = el('dialog', { id: 'yt-frame-grid', ariaLabel: 'Frame grid' }, bar, range, status, grid, zoom);
  const thumb = 'appearance: none; pointer-events: auto; box-sizing: border-box; width: 12px; height: 48px; border: 0; border-radius: 4px; background: #f1f1f1; cursor: ew-resize;';
  const style = el('style', { textContent: `
    #yt-frame-grid { box-sizing: border-box; width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 12px 16px; border: 0; background: #0f0f0f; color: #f1f1f1; font: 14px Roboto, Arial, sans-serif; }
    #yt-frame-grid[open] { display: flex; flex-direction: column; gap: 8px; }
    #yt-frame-grid .bar, #yt-frame-grid .range { display: flex; align-items: center; gap: 16px; flex: none; }
    #yt-frame-grid .bar { gap: 10px; flex-wrap: wrap; }
    #yt-frame-grid .bar span, #yt-frame-grid .status { color: #bbb; }
    #yt-frame-grid .status { flex: none; height: 18px; }
    #yt-frame-grid .pair, #yt-frame-grid .presets { display: flex; gap: 4px; }
    #yt-frame-grid .bar label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
    #yt-frame-grid input[type=checkbox] { width: 18px; height: 18px; margin: 0; accent-color: #3ea6ff; }
    #yt-frame-grid .bar button[aria-pressed=true] { background: #3ea6ff; color: #0f0f0f; }
    #yt-frame-grid .gap { flex: 1; }
    #yt-frame-grid button, #yt-frame-grid input { font: inherit; color: inherit; }
    #yt-frame-grid button { cursor: pointer; }
    #yt-frame-grid .bar button { padding: 7px 10px; border: 0; border-radius: 8px; background: #272727; }
    #yt-frame-grid input[type=number] { box-sizing: border-box; width: 84px; padding: 6px 8px; border: 1px solid #555; border-radius: 8px; background: #1a1a1a; }
    #yt-frame-grid output { min-width: 56px; text-align: center; font-variant-numeric: tabular-nums; }
    #yt-frame-grid .timeline { position: relative; flex: 1; height: 48px; margin: 0 6px; cursor: crosshair; touch-action: none; user-select: none; }
    #yt-frame-grid .strip { display: flex; height: 100%; overflow: hidden; border-radius: 4px; background: #222; }
    #yt-frame-grid .cell { position: relative; flex: 1; overflow: hidden; }
    #yt-frame-grid .outside { position: absolute; top: 0; bottom: 0; background: #000b; pointer-events: none; }
    #yt-frame-grid .playhead { position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1px; background: #f5c518; pointer-events: none; }
    #yt-frame-grid input[type=range] { appearance: none; position: absolute; left: -6px; top: 0; width: calc(100% + 12px); height: 48px; margin: 0; background: none; pointer-events: none; }
    #yt-frame-grid input[type=range]::-webkit-slider-thumb { ${thumb} }
    #yt-frame-grid input[type=range]::-moz-range-thumb { ${thumb} }
    #yt-frame-grid input[type=range]::-moz-range-track { background: none; }
    #yt-frame-grid input[type=range]:focus-visible { outline: none; }
    #yt-frame-grid input[type=range]:focus-visible::-webkit-slider-thumb { background: #3ea6ff; }
    #yt-frame-grid input[type=range]:focus-visible::-moz-range-thumb { background: #3ea6ff; }
    #yt-frame-grid .grid { flex: 1; min-height: 0; display: grid; place-content: safe center; overflow-y: auto; }
    #yt-frame-grid .tile { position: relative; overflow: hidden; padding: 0; border: 0; border-radius: 4px; background: #222; }
    #yt-frame-grid img { position: absolute; max-width: none; pointer-events: none; }
    #yt-frame-grid .real { inset: 0; width: 100%; height: 100%; }
    #yt-frame-grid .tile time { position: absolute; right: 3px; bottom: 3px; padding: 1px 4px; border-radius: 3px; background: #000d; color: #fff; font-size: 13px; }
    #yt-frame-grid .tile::after { content: ''; position: absolute; inset: 0; border: 1px solid #fff3; border-radius: 4px; }
    #yt-frame-grid .waiting time { z-index: 1; }
    #yt-frame-grid .waiting img { opacity: 0.35; filter: grayscale(1); }
    #yt-frame-grid .waiting::after { border: 1px dashed #fffa; background: repeating-linear-gradient(135deg, #fff3 0 3px, #0000 3px 10px); }
    #yt-frame-grid .tiny .tile { border-radius: 1px; }
    #yt-frame-grid .tiny time { display: none; }
    #yt-frame-grid .tiny .tile::after { border-width: 0; border-radius: 1px; }
    #yt-frame-grid .zoom { position: fixed; overflow: hidden; border: 2px solid #3ea6ff; border-radius: 8px; background: #222; box-shadow: 0 4px 24px #000; pointer-events: none; }
    #yt-frame-grid .zoom.waiting::after { content: ''; position: absolute; inset: 0; border: 0; }
    #yt-frame-grid .zoom time { position: absolute; right: 6px; bottom: 6px; padding: 2px 6px; border-radius: 4px; background: #000d; font-size: 15px; }
    #yt-frame-grid .tile.now::after { border: 3px solid #f5c518; }
    #yt-frame-grid .tile:is(:hover, :focus-visible)::after { border: 3px solid #3ea6ff; }
    #yt-frame-grid :is(button, input[type=number]):focus-visible { outline: 2px solid #3ea6ff; }
  ` });

  const clock = (seconds, decimals = 0) => {
    const total = Math.floor(seconds * 10 ** decimals + 1e-6) / 10 ** decimals;
    const s = (total % 60).toFixed(decimals).padStart(decimals ? decimals + 3 : 2, '0');
    const minutes = Math.floor(total / 60);
    return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${s}` : `${minutes}:${s}`;
  };

  const save = () => localStorage.setItem('yt-frame-grid', JSON.stringify(settings));
  const keyOf = time => Math.round(time * 100);
  const isMultiple = (value, of) => Math.abs(value / of - Math.round(value / of)) < 0.001;

  // YouTube's own preview frames: "url|level|level|...", each level "width#height#count#columns#rows#intervalMs#name#signature"
  const getStoryboard = () => {
    const spec = getPlayer().getPlayerResponse()?.storyboards?.playerStoryboardSpecRenderer?.spec;
    if (!spec) return null;
    const [url, ...levels] = spec.split('|');
    const [width, height, frames, columns, rows, interval, name, signature] = levels.at(-1).split('#');
    const perSheet = columns * rows;
    return {
      width: +width, height: +height, count: +frames,
      seconds: +interval / 1000 || duration / frames,
      // Each picture is a sheet of many frames, shifted so only one shows. The last sheet can be smaller, so size it once loaded
      image: index => {
        const column = index % columns;
        const row = Math.floor((index % perSheet) / columns);
        const src = url.replace('$L', levels.length - 1).replace('$N', name.replace('$M', Math.floor(index / perSheet))) + '&sigh=' + signature;
        const img = el('img', { alt: '', src, style: `left:${-column * 100}%;top:${-row * 100}%` });
        img.onload = () => { img.style.width = `${img.naturalWidth / width * 100}%`; };
        return img;
      },
    };
  };

  const showReal = (tile, url) => {
    tile.querySelector('img')?.remove();
    tile.prepend(el('img', { className: 'real', alt: '', src: url }));
    tile.classList.remove('waiting');
    if (tile === zoomed && !zoom.hidden) fillZoom();
  };

  // Sizes the canvas here because the video has no size until it loads. Setting a size clears it, so only when it changed
  const drawVideo = (canvas, maxWidth) => {
    const video = getVideo();
    const width = Math.round(Math.min(video.videoWidth, maxWidth));
    const height = Math.round(width * video.videoHeight / video.videoWidth);
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    canvas.getContext('2d').drawImage(video, 0, 0, width, height);
  };
  // Whether the video got there
  const goTo = async (time, stopped) => {
    const video = getVideo();
    video.currentTime = time;
    // Watch the state, not the event: the event can belong to an earlier jump
    const began = Date.now();
    let nudges = 0;
    while ((video.seeking || video.readyState < 2) && Date.now() - began < 8000 && !stopped()) {
      // YouTube doesn't always load a part it wasn't asked for, so ask its player if this takes long
      if (Date.now() - began > 600 + nudges * 2000) { nudges++; getPlayer().seekTo(time, true); }
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    return !video.seeking && video.readyState >= 2;
  };

  // Reads real frames by moving the paused video, for spots YouTube has no preview frame for
  const capture = async (tiles, note) => {
    const run = ++captureRun;
    const video = getVideo();
    const kept = frames; // stays this video's, even if another one opens before a picture is ready
    const canvas = el('canvas');
    const stopped = () => run !== captureRun || getPlayer()?.classList.contains('ad-showing');
    let failures = 0; // in a row
    let refused = false;
    for (const [i, { time, tile }] of tiles.entries()) {
      status.textContent = `Reading ${tiles.length} new frames, ${i} done. Striped ones are stand-ins until then. ${note}`;
      const loaded = await goTo(time, stopped);
      if (stopped()) break;
      if (!loaded) { // so it stays marked as a stand-in
        if (++failures === 3) break;
        continue;
      }
      failures = 0;
      drawVideo(canvas, Math.min(480, 480 * video.videoWidth / video.videoHeight));
      const keep = blob => {
        if (!blob) return; // the browser couldn't save it, so it stays marked as a stand-in
        const url = URL.createObjectURL(blob);
        kept.set(keyOf(time), url);
        if (kept.size > MAX_KEPT) {
          const [oldest, oldUrl] = kept.entries().next().value;
          kept.delete(oldest);
          URL.revokeObjectURL(oldUrl);
        }
        showReal(tile, url);
      };
      try {
        canvas.toBlob(keep, 'image/jpeg', 0.85);
      } catch { // YouTube's backup streams can be shown but not copied
        refused = true;
        break;
      }
    }
    if (run !== captureRun) return;
    status.textContent = stopped() ? 'Stopped because an ad started. Striped frames are stand-ins'
      : refused ? "This video's frames can't be read right now. Striped frames are stand-ins"
      : failures === 3 ? "Stopped because YouTube isn't loading this part. Striped frames are stand-ins" : note;
    video.currentTime = home;
  };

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

  const drawGrid = () => {
    captureRun++;
    zoom.hidden = true;
    const board = getStoryboard();
    const video = getVideo();
    const aspect = board ? board.width / board.height : video.videoWidth / video.videoHeight;
    let { times, gap, note } = pickTimes(board);
    const shown = times.length;
    amountText.textContent = settings.byCount ? `frames, one every ${+gap.toFixed(2)}s` : `seconds, ${shown} frame${shown === 1 ? '' : 's'}`;
    const current = home >= start && home <= end ? times.findLastIndex(time => time <= home + 0.001) : -1;

    // Use whichever column count gives the biggest tiles that all fit
    const { clientWidth: W, clientHeight: H } = grid;
    const space = settings.fit && shown > 150 ? 1 : 4;
    let best = { columns: 1, width: 0 };
    for (let columns = 1; columns <= shown; columns++) {
      const rows = Math.ceil(shown / columns);
      const width = Math.min((W - space * (columns - 1)) / columns, (H - space * (rows - 1)) / rows * aspect);
      if (width > best.width) best = { columns, width };
    }
    const readable = aspect > 1 ? 110 : 72;
    if (!settings.fit && best.width < readable) {
      const columns = Math.floor((W - 16 + space) / (readable + space)); // 16 leaves room for the scrollbar
      best = { columns, width: (W - 16 + space) / columns - space };
    }
    const width = Math.max(1, best.width - 0.01); // a hair less, so rounding can't cause a scrollbar
    grid.style.gap = `${space}px`;
    grid.style.overflowY = settings.fit ? 'hidden' : 'auto';
    grid.style.gridTemplateColumns = `repeat(${best.columns}, ${width}px)`;
    grid.style.gridAutoRows = `${width / aspect}px`;
    grid.classList.toggle('tiny', width < (gap < 1 ? 64 : 48)); // too small for a time label, so it shows on hover
    zoomAspect = width < 160 ? aspect : 0;
    if (zoomAspect) note = `${note ? note + '. ' : ''}Point at a frame to enlarge it`;
    status.textContent = note;

    const decimals = gap >= 1 && times.every(time => isMultiple(time, 1)) ? 0 : isMultiple(gap, 0.1) || (settings.byCount && gap >= 0.1) ? 1 : 2;
    const missing = [];
    const tiles = times.map((time, i) => {
      const label = clock(time, decimals);
      const tile = el('button', { className: i === current ? 'tile now' : 'tile', ariaLabel: `Go to ${label}` }, el('time', { textContent: label }));
      const url = frames.get(keyOf(time));
      if (url) {
        showReal(tile, url);
      } else {
        if (board) tile.prepend(board.image(Math.min(board.count - 1, Math.round(time / board.seconds))));
        if (!board || !isMultiple(time, board.seconds)) {
          tile.classList.add('waiting');
          missing.push({ time, tile });
        }
      }
      tile.onclick = () => {
        home = time;
        resumeOnClose = false; // stay paused on the chosen frame
        dialog.close();
      };
      return tile;
    });
    grid.replaceChildren(...tiles);
    grid.scrollTop = 0;
    if (missing.length) capture(missing, note);
  };

  // Small frames get a bigger look while pointed at
  let zoomAspect = 0;
  let zoomed;
  const fillZoom = () => {
    zoom.classList.toggle('waiting', zoomed.classList.contains('waiting'));
    zoom.replaceChildren(...[...zoomed.children].map(child => child.cloneNode(true)));
  };
  const showZoom = event => {
    const tile = event.target.closest?.('.tile');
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

  const drawPresets = () => {
    const board = getStoryboard();
    const preset = (seconds, text, instant) => {
      const on = !settings.byCount && settings.seconds === seconds;
      const button = el('button', { textContent: (instant ? '\u26a1' : '') + text, ariaPressed: String(on), title: seconds === 'instant' ? 'As many frames as this video can show straight away' : instant ? 'Shows straight away' : 'Has to read frames from the video, about 10 a second' });
      button.onclick = () => { Object.assign(settings, { byCount: false, seconds }); sync(); };
      return button;
    };
    const useful = PRESETS.filter(seconds => (end - start) / seconds >= 4 && (end - start) / seconds <= MAX_FRAMES);
    const focused = [...presets.children].indexOf(document.activeElement);
    presets.replaceChildren(
      ...(board ? [preset('instant', `Auto (${+board.seconds.toFixed(2)}s)`, true)] : []),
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
    after.style.cssText = `right:0;width:${percent(duration - end)}`;
    playhead.style.left = percent(home);
    secondsButton.ariaPressed = String(!settings.byCount);
    countButton.ariaPressed = String(settings.byCount);
    amountInput.ariaLabel = settings.byCount ? 'Number of frames' : 'Seconds apart';
    if (!typing) showAmount();
    fitInput.checked = settings.fit;
    drawPresets();
    save();
    clearTimeout(drawTimer);
    drawTimer = setTimeout(() => { if (dialog.open) drawGrid(); }, 200);
  };
  const setRange = (a, b) => {
    start = Math.max(0, Math.min(a, b, duration - 0.1));
    end = Math.min(duration, Math.max(a, b, start + 0.1));
    sync();
  };

  startInput.oninput = () => setRange(Math.min(+startInput.value, end - 0.1), end);
  endInput.oninput = () => setRange(start, Math.max(+endInput.value, start + 0.1));
  amountInput.oninput = () => {
    const value = +amountInput.value;
    if (!(value > 0)) return;
    if (settings.byCount) settings.count = Math.max(1, Math.floor(value)); else settings.seconds = value;
    sync(true);
  };
  amountInput.onblur = showAmount;
  secondsButton.onclick = () => { settings.byCount = false; sync(); amountInput.select(); };
  countButton.onclick = () => { settings.byCount = true; sync(); amountInput.select(); };
  fitInput.onchange = () => { settings.fit = fitInput.checked; sync(); };
  wholeButton.onclick = () => setRange(0, duration);
  closeButton.onclick = () => dialog.close();
  timeline.onpointerdown = event => {
    if (event.target.tagName === 'INPUT') return; // the two ends handle themselves
    const box = timeline.getBoundingClientRect();
    const timeAt = x => Math.max(0, Math.min(1, (x - box.left) / box.width)) * duration;
    const from = event.clientX;
    timeline.setPointerCapture(event.pointerId);
    timeline.onpointermove = move => { if (Math.abs(move.clientX - from) > 4) setRange(timeAt(from), timeAt(move.clientX)); };
    timeline.onlostpointercapture = () => { timeline.onpointermove = null; };
  };

  const drawStrip = () => {
    const board = getStoryboard();
    const cells = board ? Math.max(1, Math.round(timeline.clientWidth / (48 * board.width / board.height))) : 0;
    strip.replaceChildren(...Array.from({ length: cells }, (_, i) => el('div', { className: 'cell' }, board.image(Math.floor((i + 0.5) / cells * board.count)))));
  };

  const openGrid = () => {
    const player = getPlayer();
    const video = getVideo();
    // Live streams have no end to divide up, and during an ad the video is the ad
    if (!Number.isFinite(video.duration) || player.classList.contains('ad-showing')) return;
    if (!dialog.isConnected) document.body.append(style, dialog);
    resumeOnClose = !video.paused;
    video.pause();
    home = video.currentTime;
    dialog.showModal();
    const id = player.getPlayerResponse()?.videoDetails?.videoId;
    if (id !== videoId) {
      videoId = id;
      frames.forEach(url => URL.revokeObjectURL(url));
      frames = new Map();
      duration = 0;
    }
    if (duration !== video.duration) {
      duration = startInput.max = endInput.max = video.duration;
      start = 0;
      end = duration;
    }
    grid.replaceChildren();
    drawStrip();
    sync();
    amountInput.select(); // ready to type a number straight away
  };
  dialog.addEventListener('close', () => {
    captureRun++;
    clearTimeout(drawTimer);
    zoom.hidden = true;
    const video = getVideo();
    if (!video) return;
    // Not the player's seekTo: it can be ignored while a capture's own seek is still loading
    if (Math.abs(video.currentTime - home) > 0.001) video.currentTime = home;
    if (resumeOnClose) video.play();
  });
  window.addEventListener('resize', () => { if (dialog.open) { drawStrip(); sync(); } });
})();
