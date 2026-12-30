// ==UserScript==
// @name         YouTube frame grid
// @namespace    rascaltwo
// @version      1.14.0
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
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @connect      127.0.0.1
// @connect      localhost
// @connect      *
// ==/UserScript==

// Built from src/youtube-frame-grid.user.js. Change it there, because this copy gets replaced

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
    const isG = event.key.toLowerCase() === 'g' || (event.altKey && event.code === 'KeyG'); // Option+G types © on a Mac
    if (event.metaKey || (!isG && (event.ctrlKey || event.altKey))) return;
    // How much to show either side of the current moment, or 0 for the whole video
    const minutes = event.altKey ? 10 : event.ctrlKey ? 5 : event.shiftKey ? 1 : 0;
    if (dialog.open) {
      event.stopImmediatePropagation(); // keep YouTube from acting behind the grid
      if (event.target === ollamaInput || event.target === improverInput || panel.matches(':popover-open') || pastList.matches(':popover-open')) return; // typing, or Esc closing the settings
      if (event.target === searchInput && event.key !== 'Escape') return;
      if (event.type !== 'keydown') return;
      if (event.key === '/') { event.preventDefault(); searchInput.select(); }
      if (isG) {
        event.preventDefault();
        if (minutes) showAround(minutes); else dialog.close();
      }
      if (event.key.toLowerCase() === 'm') {
        const tile = grid.querySelector('.tile:hover') ?? grid.querySelector('.tile:focus');
        if (tile) findAlike(shown.times[shown.tiles.indexOf(tile)]);
      }
      if (event.key.toLowerCase() === 'r') { event.preventDefault(); showDefault(); }
      if (event.key === 'Escape' && found) {
        event.preventDefault();
        const { before } = found;
        leaveSearch();
        found = before ?? null; // from the best moment, back to the search it came from
        if (!found) searchInput.value = '';
        sync();
      }
      else if (event.key === 'Escape' && peek) { event.preventDefault(); leavePeek(); sync(); }
      if (event.key.toLowerCase() === 'c') { event.preventDefault(); showChapter(partAt(chapters, position())); }
      if (event.key.toLowerCase() === 's') { event.preventDefault(); showScene(partAt(scenes, position())); }
      if (part && event.target.tagName !== 'INPUT' && event.target !== resizer) {
        const show = part === 'chapter' ? showChapter : showScene;
        const list = part === 'chapter' ? chapters : scenes;
        if (event.key === 'ArrowLeft') show(partAt(list, start) - 1);
        if (event.key === 'ArrowRight') show(partAt(list, end - 0.02) + 1);
      }
      const step = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[event.key];
      if (step && event.target === resizer) { event.preventDefault(); resizePreview(settings.preview + step); }
      return;
    }
    if (!isG || isTyping(event) || !getVideo() || !(onShorts() || location.pathname === '/watch')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'keydown') openGrid(minutes);
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);

  // shortcut: at most 2000 frames at once so the tab stays responsive, draw only the visible ones if that's too few
  const MAX_FRAMES = 2000;
  let videoId;
  let duration = 0;
  let start = 0;
  let end = 0;
  let isAround = false; // whether the chosen part came from showAround, so a plain G goes back to the whole video
  let home = null; // where to put the video back, while a capture is moving it
  let resume = false; // whether to play it again once it's back
  let captureRun = 0; // changing it stops the capture in progress
  let chapters = []; // { start, end, title } in seconds
  let scenes = []; // { start, end, color } in seconds, back to back
  let part = null; // 'chapter' or 'scene' while exactly one of them is chosen, for the arrow keys
  let peek = null; // what to go back to after a closer look around one frame
  // While the grid shows what a search found: { times, possible, note, how, scoreOf, size, all, todo, scores }. times are best first, and the first
  // `possible` of them are matches. how says what the models were asked, and scoreOf what they made of a frame. all and todo are the frames to search and those still left, by hundredths of a second
  let found = null;
  let searchRun = 0; // changing it stops the search in progress
  let drawTimer;
  let shown = { times: [], tiles: [], gap: 0 }; // what the grid is showing
  // Frames already read from this video, by hundredths of a second. JPEGs, because thousands of raw images would fill memory
  let frames = new Map();
  // Every frame seen so far shrunk to 16 by 9 pixels, by hundredths of a second, to tell which ones look alike
  let tinies = new Map();
  // What a model makes of those same frames, for the smarter ways to compare them
  let meanings = new Map();
  let gemmas = new Map(); // the ones from EmbeddingGemma, which searching uses too, whatever finds the scenes
  let hasMeanings = false; // once every preview frame has one. Until then, scenes go by tinies
  let wantsBetter = false; // whether a model was asked for on this video. Opening the grid never starts one by itself
  let meaningRun = 0; // changing it stops the model in progress
  const MAX_KEPT = 5000;
  const PRESETS = [0.5, 1, 2, 5, 10, 30, 60, 300];
  // seconds: 'instant' means as close together as YouTube's own preview frames allow. preview: the video's share of the grid's height.
  // scenes: how to tell which frames look alike, one of DETECTORS
  const settings = { byCount: false, seconds: 'instant', count: 25, fit: true, preview: 0.4, scenes: 'colors', ollama: 'http://127.0.0.1:11434', improver: 'gemma4:12b-it-q4_K_M', ...JSON.parse(localStorage.getItem('yt-frame-grid') ?? '{}') };

  const OLLAMA_MODEL = 'embeddinggemma-2:440m-q8_0-text-vision';
  const SEARCH_MODEL = 'd1:2b';
  // Everything the models are asked, in one place. The examples are made up on purpose: an example from a video that's also
  // used to test this would only show that the model can copy

  // D1, about every frame. It answers with how likely a yes is
  const visible = wanted => `Is ${wanted} visible in this picture?`;
  // D1, about the frames that are likely, to put the clearest first
  const clear = wanted => `How clear and close is the view of ${wanted}?`;
  const CLEARNESS = ['not visible', 'tiny, blurry or mostly hidden', 'recognizable but small or soft', 'large, sharp and unobstructed'];
  // EmbeddingGemma, to choose which frames D1 looks at first. The start is how its makers say to mark a search
  const lookFor = wanted => `task: search result | query: ${wanted}`;

  // The chat model behind the Improve button
  const IMPROVE = `You turn what someone wants to see in a video into one search phrase. The phrase is put into this question, which a very small model answers about one still picture at a time: "${visible('___')}"

  - Start with who or what it is, by how it looks. Never a name.
  - If they want the best, the most or the clearest of something, those words tell the small model nothing. Say what can be seen in a good picture of it instead: which parts show, what isn't covered, which way it faces, that it's in sharp focus.
  - For the best of a person or an animal, always say both that their eyes are open and that their face isn't covered. If they say or you can tell what gets in the way, name it.
  - "In frame", "visible", "clear" and "not blocked" by themselves are true of nearly every picture. Say of what: the eyes, the face, the hands, the whole thing.
  - If they only want to find something, a few words are enough. Add nothing.
  - The small model can't see movement, sound, time, names or feelings. Turn those into something visible or leave them out.
  - At most three things about the picture.`;
  // Shown to it as earlier answers, because it follows examples better than rules
  const IMPROVED = [
    ["yo where's the bit with the kite", 'a kite'],
    ['the sharpest one of the heron, like actually facing us', 'a heron facing the camera, in sharp focus'],
    ["best shot of Priya (the goalkeeper in green), her arm isn't in the way", 'the goalkeeper in green with her eyes open and her face not covered by her arm'],
    ['is there a lighthouse in this?', 'a lighthouse'],
    ['which one shows the cake the best', 'a whole cake with nothing in front of it, in sharp focus'],
    ['a good one of the drummer', 'a drummer with their eyes open and their face not covered by the cymbals'],
    ['when does the kid fall off the skateboard', 'a child lying on the ground next to a skateboard'],
  ];
  // It sometimes copies the vague words. Then it's asked once more
  const VAGUE = /\b(best|most|good|nice|perfect|clearest)\b/i;
  const TOO_VAGUE = 'Too vague for the small model. Say what can be seen in a good picture of it.';

  // apart: how different two frames can be and still count as alike. Tuned on a hand-labeled reaction video
  const DETECTORS = {
    colors: { name: 'Colors and layout', about: 'Instant, nothing to download' },
    dinov2: { name: 'DINOv2', about: 'Better at telling what is on screen. Downloads about 40 MB once, then runs in your browser', apart: 0.45, batch: 1 },
    ollama: { name: 'EmbeddingGemma 2 in Ollama', about: 'Better too. Runs on your own computer, and sends it the preview pictures', apart: 0.195, batch: 16 },
  };

  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  // Drawn on a 24 by 24 square
  const icon = path => {
    const make = (tag, attributes, ...children) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      node.append(...children);
      return node;
    };
    return make('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, make('path', { d: path }));
  };
  const iconButton = (path, title, props) => el('button', { title, ariaLabel: title, ...props }, icon(path));
  const secondsButton = iconButton('M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2', 'Choose how many seconds apart the frames are');
  const countButton = iconButton('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', 'Choose how many frames to show');
  const amountInput = el('input', { type: 'number', min: 0, step: 'any' });
  const amountText = el('span');
  const presets = el('div', { className: 'presets' });
  const fitButton = iconButton('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', 'Fit every frame on one screen');
  const wholeButton = el('button', { textContent: 'All', title: 'Show the whole video. R does this too, and goes back to Auto' });
  const chapterButton = el('button', { textContent: 'Chapter', title: 'Show only this chapter, or press C. Then \u2190 and \u2192 go to the other chapters' });
  const sceneButton = el('button', { textContent: 'Scene', title: 'Show only this scene, or press S. Then \u2190 and \u2192 go to the other scenes' });
  const searchInput = el('input', { type: 'search', placeholder: 'Find a frame, like \u201cred car\u201d', ariaLabel: 'Find a frame', title: 'Describe what to look for and press Enter. / goes here. Needs D1 in Ollama' });
  const improveButton = el('button', { type: 'button', textContent: 'Improve', title: 'Turn what you typed into words that work better, with a model in Ollama. You can change them before you search' });
  const pastList = el('div', { id: 'yt-frame-grid-past', popover: 'auto', role: 'group', ariaLabel: 'Past searches' });
  const pastButton = iconButton('M12 7v5l3 2M4 5v4h4M4.5 9a8 8 0 1 1-.5 4', 'Past and saved searches', { type: 'button', popoverTargetElement: pastList });
  const searchForm = el('form', { className: 'search', role: 'search' }, searchInput, pastButton, improveButton);
  const momentButton = el('button', { className: 'better', hidden: true, title: 'Read the frames around the top 3 from the video, and find the best of those. The video pauses meanwhile' }, icon('M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z'), 'Best moment');
  const searchText = el('span', { role: 'status' });
  const betterButton = el('button', { className: 'better' }, icon('M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z'), 'Better scenes');
  const ollamaInput = el('input', { type: 'url', ariaLabel: 'Address of Ollama' });
  const improverInput = el('input', { type: 'text', ariaLabel: 'Model for Improve', spellcheck: false });
  const detectorStatus = el('div', { className: 'detector-status' });
  const detectorInputs = Object.entries(DETECTORS).map(([value, { name }]) => el('input', { type: 'radio', name: 'yt-frame-grid-scenes', value, ariaLabel: name }));
  const panel = el('div', { id: 'yt-frame-grid-settings', popover: 'auto', role: 'group', ariaLabel: 'How to find scenes' },
    el('b', { textContent: 'How to find scenes' }), el('p', {}, 'Opening the grid always goes by colors. The other two only run when you press ', el('b', { textContent: 'Better scenes' })),
    ...detectorInputs.map(input => el('label', {}, input, el('span', {}, DETECTORS[input.value].name, el('small', { textContent: DETECTORS[input.value].about })))),
    detectorStatus,
    el('b', { textContent: 'Address of Ollama' }), el('small', { textContent: 'For finding frames, and for EmbeddingGemma 2' }), ollamaInput,
    el('b', { textContent: 'Model for Improve' }), el('small', { textContent: 'Any chat model you have in Ollama. It rewrites what you search for' }), improverInput);
  const settingsButton = iconButton('M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6', 'Settings', { popoverTargetElement: panel });
  const closeButton = iconButton('M6 6l12 12M18 6L6 18', 'Close (Esc)');
  const status = el('div', { className: 'status', role: 'status' });
  const sceneBar = el('progress', { hidden: true, ariaLabel: 'Finding scenes' });
  const sceneText = el('span');
  const line = el('div', { className: 'line' }, status, searchText, sceneBar, sceneText);
  const how = el('div', { className: 'how', hidden: true }); // what the models were asked
  const bar = el('div', { className: 'bar' },
    el('div', { className: 'pair' }, secondsButton, countButton), amountInput, amountText, presets,
    searchForm, momentButton, el('div', { className: 'gap' }), chapterButton, sceneButton, betterButton, wholeButton, fitButton, settingsButton, closeButton);
  const strip = el('div', { className: 'strip' });
  const before = el('div', { className: 'outside' });
  const after = el('div', { className: 'outside' });
  const playhead = el('div', { className: 'playhead' });
  const ticks = el('div');
  const ribbon = el('div', { className: 'ribbon' });
  const tip = el('div', { className: 'tip', hidden: true });
  const mover = el('div', { className: 'mover', title: 'Drag to slide this part along' });
  const startInput = el('input', { type: 'range', min: 0, step: 0.1, ariaLabel: 'Start' });
  const endInput = el('input', { type: 'range', min: 0, step: 0.1, ariaLabel: 'End' });
  const startLabel = el('output');
  const endLabel = el('output');
  const timeline = el('div', { className: 'timeline', title: 'Drag across to choose a part, or drag either end. Dragging across the frames below works too' }, strip, before, after, ticks, ribbon, playhead, mover, startInput, endInput, tip);
  const range = el('div', { className: 'range' }, startLabel, timeline, endLabel);
  const grid = el('div', { className: 'grid' });
  // A copy of the picture, because YouTube's player breaks if its video is moved out of it
  const screen = el('canvas');
  const playButton = el('button', { className: 'screen', ariaLabel: 'Play or pause', title: 'Play or pause' }, screen);
  const resizer = el('button', { className: 'resizer', ariaLabel: 'Video size, arrow keys change it', title: 'Drag to resize the video' });
  const preview = el('div', { className: 'preview' }, playButton, resizer);
  const zoom = el('div', { className: 'zoom', hidden: true });
  const dialog = el('dialog', { id: 'yt-frame-grid', tabIndex: -1, ariaLabel: 'Frame grid' }, bar, range, line, how, grid, zoom, panel, pastList);
  const thumb = 'appearance: none; pointer-events: auto; box-sizing: border-box; width: 12px; height: 48px; border: 0; border-radius: 4px; background: #f1f1f1; cursor: ew-resize;';
  const style = el('style', { textContent: `
    #yt-frame-grid { box-sizing: border-box; width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 12px 16px; border: 0; background: #0f0f0f; color: #f1f1f1; font: 14px Roboto, Arial, sans-serif; }
    #yt-frame-grid[open] { display: flex; flex-direction: column; gap: 8px; }
    #yt-frame-grid .bar, #yt-frame-grid .range { display: flex; align-items: center; gap: 16px; flex: none; }
    #yt-frame-grid .bar { gap: 8px; flex-wrap: wrap; }
    #yt-frame-grid .bar span, #yt-frame-grid .line { color: #bbb; }
    #yt-frame-grid .line { display: flex; flex: none; align-items: center; gap: 8px; height: 18px; white-space: nowrap; }
    #yt-frame-grid .status { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    #yt-frame-grid .found { color: #fff; }
    #yt-frame-grid .how { flex: none; color: #bbb; line-height: 18px; }
    #yt-frame-grid progress { width: 160px; height: 12px; accent-color: #3ea6ff; }
    #yt-frame-grid :is(progress:not([hidden]) + span, .status + span) { color: #fff; }
    #yt-frame-grid svg { display: block; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    #yt-frame-grid .pair, #yt-frame-grid .presets { display: flex; gap: 4px; }
    #yt-frame-grid .pair { gap: 0; border-radius: 8px; background: #272727; }
    #yt-frame-grid .bar button[aria-pressed=true] { background: #3ea6ff; color: #0f0f0f; }
    #yt-frame-grid .better:not([hidden]) { display: flex; align-items: center; gap: 6px; color: #8ecbff; }
    #yt-frame-grid .gap { flex: 1; }
    #yt-frame-grid .search { display: flex; gap: 4px; flex: 4 1 230px; max-width: 480px; margin-left: 8px; }
    #yt-frame-grid .search button:disabled { opacity: 0.5; cursor: default; }
    #yt-frame-grid input[type=search] { box-sizing: border-box; flex: 1; min-width: 0; padding: 6px 10px; text-overflow: ellipsis; border: 1px solid #555; border-radius: 8px; background: #1a1a1a; color-scheme: dark; }
    #yt-frame-grid button, #yt-frame-grid input { font: inherit; color: inherit; }
    #yt-frame-grid button { cursor: pointer; }
    #yt-frame-grid .bar button { padding: 7px 9px; border: 0; border-radius: 8px; background: #272727; }
    #yt-frame-grid input[type=number] { box-sizing: border-box; width: 52px; padding: 6px 4px; text-align: center; appearance: textfield; border: 1px solid #555; border-radius: 8px; background: #1a1a1a; }
    #yt-frame-grid input[type=number]::-webkit-inner-spin-button { display: none; }
    #yt-frame-grid output { min-width: 56px; text-align: center; font-variant-numeric: tabular-nums; }
    #yt-frame-grid .timeline { position: relative; flex: 1; height: 48px; margin: 0 6px; cursor: crosshair; touch-action: none; user-select: none; }
    #yt-frame-grid .strip { display: flex; height: 100%; overflow: hidden; border-radius: 4px; background: #222; }
    #yt-frame-grid .cell { position: relative; flex: 1; overflow: hidden; }
    #yt-frame-grid .outside { position: absolute; top: 0; bottom: 0; background: #000b; pointer-events: none; }
    #yt-frame-grid .tick { position: absolute; top: 0; bottom: 0; width: 2px; background: #3ddc84; pointer-events: none; }
    #yt-frame-grid .ribbon { position: absolute; left: 0; right: 0; bottom: calc(100% + 1px); height: 5px; pointer-events: none; }
    #yt-frame-grid .ribbon div { position: absolute; top: 0; bottom: 0; min-width: 2px; }
    #yt-frame-grid-past { position: fixed; inset: auto; box-sizing: border-box; width: 420px; max-width: calc(100vw - 32px); max-height: 60vh; overflow-y: auto; margin: 0; padding: 8px; border: 1px solid #555; border-radius: 12px; background: #212121; color: #f1f1f1; box-shadow: 0 4px 24px #000; }
    #yt-frame-grid-past p { margin: 8px; color: #bbb; }
    #yt-frame-grid-past div { display: flex; }
    #yt-frame-grid-past button { flex: none; padding: 8px; border: 0; border-radius: 8px; background: none; }
    #yt-frame-grid-past button:first-child { flex: 1; min-width: 0; text-align: left; overflow-wrap: anywhere; }
    #yt-frame-grid-past button:hover { background: #3a3a3a; }
    #yt-frame-grid-past [aria-pressed=true] { color: #f5c518; }
    #yt-frame-grid-past [aria-pressed=true] svg { fill: currentColor; }
    #yt-frame-grid-settings { position: fixed; inset: 56px 16px auto auto; box-sizing: border-box; width: 380px; margin: 0; padding: 16px; border: 1px solid #555; border-radius: 12px; background: #212121; color: #f1f1f1; box-shadow: 0 4px 24px #000; }
    #yt-frame-grid-settings p { margin: 4px 0 0; }
    #yt-frame-grid-settings label { display: flex; align-items: flex-start; gap: 10px; margin-top: 12px; cursor: pointer; }
    #yt-frame-grid-settings input[type=radio] { flex: none; width: 18px; height: 18px; margin: 0; accent-color: #3ea6ff; }
    #yt-frame-grid-settings small { display: block; margin-top: 2px; color: #bbb; font-size: 13px; }
    #yt-frame-grid-settings input:is([type=url], [type=text]) { box-sizing: border-box; width: 100%; margin-top: 8px; padding: 6px 8px; border: 1px solid #555; border-radius: 8px; background: #1a1a1a; }
    #yt-frame-grid-settings input[type=url] { margin-bottom: 12px; }
    #yt-frame-grid-settings .detector-status { margin: 12px 0; color: #bbb; overflow-wrap: anywhere; }
    #yt-frame-grid-settings .detector-status:empty { visibility: hidden; }
    #yt-frame-grid .scene { position: absolute; left: 0; right: 0; bottom: 0; height: min(5px, 15%); }
    #yt-frame-grid .tip { position: absolute; z-index: 1; top: calc(100% + 12px); max-width: 400px; padding: 3px 8px; border-radius: 4px; background: #333; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
    #yt-frame-grid .range:has(.tip:not([hidden])) + .line .status { visibility: hidden; }
    #yt-frame-grid .mover { position: absolute; top: 0; bottom: 0; cursor: grab; }
    #yt-frame-grid .mover:active { cursor: grabbing; }
    #yt-frame-grid .mover::after { content: ''; position: absolute; top: calc(100% + 1px); left: 50%; width: 100%; min-width: 40px; height: 9px; border-radius: 4px; background: #aaa; transform: translateX(-50%); }
    #yt-frame-grid .mover:is(:hover, :active)::after { background: #3ea6ff; }
    #yt-frame-grid .playhead { position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1px; background: #f5c518; pointer-events: none; }
    #yt-frame-grid input[type=range] { appearance: none; position: absolute; left: -6px; top: 0; width: calc(100% + 12px); height: 48px; margin: 0; background: none; pointer-events: none; }
    #yt-frame-grid input[type=range]::-webkit-slider-thumb { ${thumb} }
    #yt-frame-grid input[type=range]::-moz-range-thumb { ${thumb} }
    #yt-frame-grid input[type=range]::-moz-range-track { background: none; }
    #yt-frame-grid input[type=range]:focus-visible { outline: none; }
    #yt-frame-grid input[type=range]:focus-visible::-webkit-slider-thumb { background: #3ea6ff; }
    #yt-frame-grid input[type=range]:focus-visible::-moz-range-thumb { background: #3ea6ff; }
    #yt-frame-grid .grid { flex: 1; min-height: 0; display: grid; place-content: safe center; overflow-y: auto; user-select: none; }
    #yt-frame-grid .tile { position: relative; overflow: hidden; padding: 0; border: 0; border-radius: 4px; background: #222; }
    #yt-frame-grid img { position: absolute; max-width: none; pointer-events: none; }
    #yt-frame-grid .real { inset: 0; width: 100%; height: 100%; }
    #yt-frame-grid .tile time { position: absolute; right: 3px; bottom: 3px; padding: 0 0.3em; border-radius: 3px; background: #000b; color: #fff; font-size: var(--label); line-height: 1.2; }
    #yt-frame-grid .name { position: absolute; z-index: 1; left: 0; top: 0; box-sizing: border-box; max-width: 100%; padding: 0 0.4em; border-radius: 0 0 3px 0; background: #3ddc84; color: #0f0f0f; font-size: min(12px, var(--label)); line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #yt-frame-grid .name:hover { text-decoration: underline; }
    #yt-frame-grid .chapter::before { content: ''; position: absolute; z-index: 1; inset: 0 auto 0 0; width: 3px; background: #3ddc84; }
    #yt-frame-grid .tile::after { content: ''; position: absolute; inset: 0; border: 1px solid #fff3; border-radius: 4px; }
    #yt-frame-grid .waiting time { z-index: 1; }
    #yt-frame-grid .waiting img { opacity: 0.35; filter: grayscale(1); }
    #yt-frame-grid .waiting::after { border: 1px dashed #fffa; background: repeating-linear-gradient(135deg, #fff3 0 3px, #0000 3px 10px); }
    #yt-frame-grid .score { position: absolute; z-index: 1; left: 3px; top: 3px; padding: 0 0.3em; border-radius: 3px; background: #000b; color: #fff; font-size: var(--label); line-height: 1.2; white-space: nowrap; }
    #yt-frame-grid .small .tile .more { display: none; }
    #yt-frame-grid .zoom .score { left: 6px; top: 6px; padding: 2px 6px; background: #000d; font-size: 15px; }
    #yt-frame-grid .alike { position: absolute; z-index: 1; right: 3px; top: 3px; padding: 3px; border-radius: 4px; background: #000c; color: #fff; }
    #yt-frame-grid .alike:hover { background: #3ea6ff; color: #0f0f0f; }
    #yt-frame-grid .alike svg { width: 16px; height: 16px; }
    #yt-frame-grid :is(.tile:not(:hover, :focus-visible), .tiny .tile) .alike { display: none; }
    #yt-frame-grid .unlikely img { opacity: 0.35; }
    #yt-frame-grid .tiny .tile { border-radius: 1px; }
    #yt-frame-grid .unlabelled .tile :is(time, .name, .score) { display: none; }
    #yt-frame-grid .tiny .tile::after { border-width: 0; border-radius: 1px; }
    #yt-frame-grid .preview { position: relative; }
    #yt-frame-grid .screen { width: 100%; height: 100%; padding: 0; border: 0; border-radius: 4px; overflow: hidden; background: #000; }
    #yt-frame-grid canvas { display: block; width: 100%; height: 100%; object-fit: contain; }
    #yt-frame-grid .resizer { position: absolute; right: 0; bottom: 0; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 4px 0; background: linear-gradient(135deg, #0000 50%, #f1f1f1 50% 58%, #0000 58% 68%, #f1f1f1 68% 76%, #0000 76%) #000a; cursor: nwse-resize; touch-action: none; }
    #yt-frame-grid .choosing .tile:not(.chosen) { opacity: 0.3; }
    #yt-frame-grid .zoom { position: fixed; overflow: hidden; border: 2px solid #3ea6ff; border-radius: 8px; background: #222; box-shadow: 0 4px 24px #000; pointer-events: none; }
    #yt-frame-grid .zoom.waiting::after { content: ''; position: absolute; inset: 0; border: 0; }
    #yt-frame-grid .zoom .name { font-size: 15px; }
    #yt-frame-grid .zoom time { position: absolute; right: 6px; bottom: 6px; padding: 2px 6px; border-radius: 4px; background: #000d; font-size: 15px; }
    #yt-frame-grid .tile.now::after { border: 3px solid #f5c518; }
    #yt-frame-grid .tile:is(:hover, :focus-visible)::after { border: 3px solid #3ea6ff; }
    #yt-frame-grid :is(button, input[type=number], input[type=search]):focus-visible { outline: 2px solid #3ea6ff; }
  ` });

  const clock = (seconds, decimals = 0) => {
    const total = Math.floor(seconds * 10 ** decimals + 1e-6) / 10 ** decimals;
    const s = (total % 60).toFixed(decimals).padStart(decimals ? decimals + 3 : 2, '0');
    const minutes = Math.floor(total / 60);
    return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${s}` : `${minutes}:${s}`;
  };

  const save = () => localStorage.setItem('yt-frame-grid', JSON.stringify({ ...settings, ...peek?.settings }));
  const keyOf = time => Math.round(time * 100);
  const isMultiple = (value, of) => Math.abs(value / of - Math.round(value / of)) < 0.001;

  // YouTube's own preview frames: "url|level|level|...", each level "width#height#count#columns#rows#intervalMs#name#signature"
  const getStoryboard = () => {
    const spec = getPlayer().getPlayerResponse()?.storyboards?.playerStoryboardSpecRenderer?.spec;
    if (!spec) return null;
    const [url, ...levels] = spec.split('|');
    const [width, height, frames, columns, rows, interval, name, signature] = levels.at(-1).split('#');
    const perSheet = columns * rows;
    const board = {
      width: +width, height: +height, count: +frames,
      seconds: +interval / 1000 || duration / frames,
      columns: +columns, perSheet,
      sheet: number => url.replace('$L', levels.length - 1).replace('$N', name.replace('$M', number)) + '&sigh=' + signature,
      // Each picture is a sheet of many frames, shifted so only one shows. The last sheet can be smaller, so size it once loaded
      image: index => {
        const column = index % columns;
        const row = Math.floor((index % perSheet) / columns);
        const img = el('img', { alt: '', src: board.sheet(Math.floor(index / perSheet)), style: `left:${-column * 100}%;top:${-row * 100}%` });
        img.onload = () => { img.style.width = `${img.naturalWidth / width * 100}%`; };
        return img;
      },
    };
    return board;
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
  const position = () => home ?? getVideo().currentTime;
  const adShowing = () => getPlayer()?.classList.contains('ad-showing');
  // Pauses the video so its frames can be read, and remembers what to put back
  const hold = () => {
    if (home !== null) return;
    const video = getVideo();
    home = video.currentTime;
    resume = !video.paused;
    video.pause();
  };
  // Whether the video got there
  const goTo = async (time, stopped, patience = 8000) => {
    const video = getVideo();
    video.currentTime = time;
    // Watch the state, not the event: the event can belong to an earlier jump
    const began = Date.now();
    let nudges = 0;
    while ((video.seeking || video.readyState < 2) && Date.now() - began < patience && !stopped()) {
      // YouTube doesn't always load a part it wasn't asked for, so ask its player if this takes long
      if (Date.now() - began > 600 + nudges * 2000) { nudges++; getPlayer().seekTo(time, true); }
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    return !video.seeking && video.readyState >= 2;
  };
  // Undoes what a capture did to the video
  const putBack = () => {
    const video = getVideo();
    // Not the player's seekTo: it can be ignored while a capture's own seek is still loading
    if (home !== null && video) {
      video.currentTime = home;
      if (resume) video.play();
    }
    home = null;
    resume = false;
  };

  // From the data the page itself is drawn from, because the player's own data has no chapters
  const getChapters = () => {
    // ytInitialData is there first, but stays the first video's when you go on to another
    const page = [document.querySelector('ytd-app')?.data?.response, (typeof unsafeWindow === 'undefined' ? window : unsafeWindow).ytInitialData]
      .find(data => data?.currentVideoEndpoint?.watchEndpoint?.videoId === videoId);
    const markers = page?.playerOverlays?.playerOverlayRenderer?.decoratedPlayerBarRenderer?.decoratedPlayerBarRenderer?.playerBar?.multiMarkersPlayerBarRenderer?.markersMap ?? [];
    const list = ['DESCRIPTION_CHAPTERS', 'AUTO_CHAPTERS'].map(key => markers.find(marker => marker.key === key)?.value.chapters).find(Boolean) ?? [];
    const starts = list.map(({ chapterRenderer }) => chapterRenderer.timeRangeStartMillis / 1000);
    return list.map(({ chapterRenderer }, i) => ({ start: starts[i], end: starts[i + 1] ?? duration, title: chapterRenderer.title.simpleText }));
  };
  const partAt = (list, time) => list.findLastIndex(each => each.start <= time + 0.001);

  // Scenes: frames that look alike belong together, and a scene lasts until the look changes
  const shrinker = el('canvas', { width: 16, height: 9 }).getContext('2d', { willReadFrequently: true });
  const shrink = (source, x, y, width, height) => {
    shrinker.drawImage(source, x, y, width, height, 0, 0, 16, 9);
    return shrinker.getImageData(0, 0, 16, 9).data;
  };
  const difference = (a, b, limit = Infinity) => {
    let sum = 0;
    for (let i = 0; i < a.length && sum <= limit; i++) sum += Math.abs(a[i] - b[i]); // the fourth of every pixel is always equal
    return sum;
  };
  const ALIKE = 28 * 16 * 9 * 3; // 28 of 255 apart on average. Tuned by eye on talking videos with cutaways
  const COLORS = ['#ff8a3d', '#b388ff', '#ff5fa2', '#2dd4d4', '#e05252', '#c9a66b'];
  // 1 when two descriptions are the same, less the more they differ
  const likeness = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
  const findScenes = () => {
    const prints = hasMeanings ? meanings : tinies;
    const { apart } = DETECTORS[settings.scenes];
    const alike = hasMeanings ? (a, b) => likeness(a, b) >= 1 - apart : (a, b) => difference(a, b, ALIKE) <= ALIKE;
    const times = [...prints.keys()].sort((a, b) => a - b);
    const looks = [];
    const lookOf = times.map((time, i) => {
      const print = prints.get(time);
      let look = looks.find(each => alike(each.print, print));
      if (!look) looks.push(look = { print, length: 0 });
      look.length += (times[i + 1] ?? duration * 100) - time;
      return look;
    });
    // Only looks that keep coming back count. Everything else is one kind, or a montage would be a scene per frame
    const lasting = looks.filter(look => look.length >= duration * 2).sort((a, b) => b.length - a.length).slice(0, COLORS.length);
    const rest = { length: 0 };
    for (const look of looks) if (!lasting.includes(look)) rest.length += look.length;
    // The commonest kind gets no color, so what stands out is what's different
    const colors = new Map(lasting.map((look, i) => [look, COLORS[rest.length > lasting[0].length ? i : i - 1]]));
    colors.set(rest, rest.length > (lasting[0]?.length ?? 0) ? undefined : '#aaa');
    scenes = [];
    let last;
    times.forEach((time, i) => {
      const kind = colors.has(lookOf[i]) ? lookOf[i] : rest;
      if (kind === last) return;
      last = kind;
      if (scenes.length) scenes.at(-1).end = time / 100;
      scenes.push({ start: scenes.length ? time / 100 : 0, end: duration, color: colors.get(kind) });
    });
    paintScenes();
  };
  const paintScenes = () => {
    sceneButton.hidden = scenes.length < 2;
    ribbon.replaceChildren(...scenes.filter(scene => scene.color).map(scene => {
      const piece = el('div');
      piece.style.cssText = `left:${scene.start / duration * 100}%;width:${(scene.end - scene.start) / duration * 100}%;background:${scene.color}`;
      return piece;
    }));
    shown.tiles.forEach((tile, i) => {
      tile.querySelector('.scene')?.remove();
      const color = scenes[partAt(scenes, shown.times[i])]?.color;
      if (!color) return;
      const bar = el('div', { className: 'scene' });
      bar.style.background = color;
      tile.querySelector('time').before(bar);
    });
  };
  // YouTube's preview frames are enough for a first answer, without touching the video
  const readBoard = async () => {
    const board = getStoryboard();
    if (!board) return;
    const [seen, places] = [tinies, previews]; // stay this video's, even if another one opens meanwhile
    await Promise.all(Array.from({ length: Math.ceil(board.count / board.perSheet) }, async (_, number) => {
      const sheet = el('img', { crossOrigin: 'anonymous', src: board.sheet(number) }); // or its pixels can't be read
      await sheet.decode();
      for (let i = 0; i < board.perSheet && number * board.perSheet + i < board.count; i++) {
        const time = keyOf((number * board.perSheet + i) * board.seconds);
        const row = Math.floor(i / board.columns);
        const place = [sheet, i % board.columns * board.width, row * board.height, board.width, board.height];
        places.set(time, place);
        if (!seen.has(time)) seen.set(time, shrink(...place));
      }
    }));
    if (seen !== tinies) return;
    findScenes();
    understand();
  };

  let boardRead; // settles once they're all there
  let previews = new Map(); // where to find each preview frame, by hundredths of a second: [sheet, x, y, width, height]
  const pictureAt = async time => {
    let place = previews.get(time);
    if (!place && frames.has(time)) {
      const img = el('img', { src: frames.get(time) });
      await img.decode();
      place = [img, 0, 0, img.naturalWidth, img.naturalHeight];
    }
    return place;
  };
  const draw = ([source, x, y, width, height], toWidth, toHeight) => {
    const context = el('canvas', { width: toWidth, height: toHeight }).getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, x, y, width, height, 0, 0, toWidth, toHeight);
    return context;
  };

  const toJpeg = picture => draw(picture, picture[3], picture[4]).canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  // Through the userscript manager, because Ollama refuses web pages and browsers ask before a page may reach your computer
  const askOllama = async (path, body) => {
    const address = settings.ollama.replace(/\/+$/, '');
    const { status, responseText } = await new Promise((resolve, reject) => GM_xmlhttpRequest({
      method: 'POST', url: address + path, headers: { 'Content-Type': 'application/json' }, timeout: 120000,
      data: JSON.stringify({ ...body, keep_alive: '1m' }), // Ollama's usual 5 minutes would hold graphics memory long after the grid is closed
      onload: resolve, onerror: () => reject(new Error(`Can't reach Ollama at ${address}`)), ontimeout: () => reject(new Error('Ollama took too long')),
    }));
    if (status === 404) throw new Error(`Ollama doesn't have the model yet. Run: ollama pull ${body.model}`);
    if (status !== 200) throw new Error(`Ollama answered ${status}: ${responseText.slice(0, 200)}`);
    return JSON.parse(responseText);
  };

  // Each turns pictures into lists of numbers that are close together when the pictures show similar things
  const describe = {
    ollama: async pictures => (await askOllama('/api/embed', { model: OLLAMA_MODEL, input: pictures.map(picture => ({ image: toJpeg(picture) })) })).embeddings,
    dinov2: async ([picture]) => {
      const { ort, session } = await loadDino();
      // The whole frame at a small size did better than the usual cropped square, and is faster
      const shape = picture[3] / picture[4];
      const [width, height] = [Math.max(1, shape), Math.max(1, 1 / shape)].map(side => Math.round(98 * side / 14) * 14);
      const { data } = draw(picture, width, height).getImageData(0, 0, width, height);
      const input = new Float32Array(3 * width * height);
      const [mean, spread] = [[0.485, 0.456, 0.406], [0.229, 0.224, 0.225]]; // what it was trained with
      for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) input[c * width * height + i] = (data[i * 4 + c] / 255 - mean[c]) / spread[c];
      const output = await session.run({ pixel_values: new ort.Tensor('float32', input, [1, 3, height, width]) });
      const vector = output.last_hidden_state.data.slice(0, 384);
      const length = Math.hypot(...vector);
      await new Promise(resolve => setTimeout(resolve, 20)); // it can't run beside the page, so let the video draw in between
      return [vector.map(value => value / length)];
    },
  };

  const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
  const DINO = 'https://huggingface.co/onnx-community/dinov2-small/resolve/8b1f705a3a7f6f062f6bdd21986c1583d3ef105d/onnx/model_quantized.onnx';
  // Kept in the browser, and only accepted if it's exactly the file this script was tested with
  const download = async (url, integrity) => {
    const cache = await caches.open('yt-frame-grid').catch(() => null); // not in every private window
    const kept = await cache?.match(url);
    if (kept) return kept;
    const response = await fetch(url, { integrity });
    if (!response.ok) throw new Error(`Couldn't download DINOv2: ${response.status}`);
    await cache?.put(url, response.clone()).catch(() => {}); // no room, so it downloads again next time
    return response;
  };
  let dino;
  const loadDino = () => {
    dino ??= (async () => {
      showProgress('Getting DINOv2 ready. The first time, it downloads about 40 MB');
      const [code, wasmBinary, model] = await Promise.all([
        download(`${ORT}ort.wasm.bundle.min.mjs`, 'sha384-6BIdAwCg9wGA2hDYLN3zCVAyr+OTK4s2qFUOqXyyOMHOmbTE+W9CyVIpApOKhHN8').then(file => file.text()),
        download(`${ORT}ort-wasm-simd-threaded.wasm`, 'sha384-bQJgW/bZhNOlc9KU45Zu0dyd0EFfNpkOZjfHyH/90dkZQSBBGkFTsAJaabSyYA4Z').then(file => file.arrayBuffer()),
        download(DINO, 'sha384-QbA05uXPVPvWf4P3OARNCqBo7OB22Wbu8WMDJHZgOmMVr+VDTOGa2fvU2S0FrEyq').then(file => file.arrayBuffer()),
      ]);
      // YouTube's rules let a page run code from text, but not load it from another site. So turn the module into a function
      const body = `(() => {${code
        .replace(/import\.meta\.url/g, JSON.stringify(ORT))
        .replace(/export\s*\{([^}]*)\};?/, (_, names) => `return {${names.split(',').map(name => name.trim().split(/\s+as\s+/)).map(([from, to = from]) => `${to}: ${from}`).join()}};`)
        .replace(/\/\/# sourceMappingURL.*/, '')}})()`;
      const ort = (0, eval)(window.trustedTypes ? trustedTypes.createPolicy('yt-frame-grid', { createScript: text => text }).createScript(body) : body);
      Object.assign(ort.env.wasm, { numThreads: 1, wasmBinary });
      return { ort, session: await ort.InferenceSession.create(model) };
    })();
    dino.catch(() => { dino = null; }); // so choosing it again tries again
    return dino;
  };

  // Shows how far the model is, both in the grid and in the settings. No share means it can't tell
  const showProgress = (text, share) => {
    detectorStatus.textContent = sceneText.textContent = text;
    sceneBar.hidden = !text || share === 1;
    if (share === undefined) sceneBar.removeAttribute('value'); else sceneBar.value = share;
  };
  // Has the chosen model look at every frame it hasn't seen yet, then finds the scenes again
  const understand = async () => {
    const run = ++meaningRun;
    const { name, batch } = DETECTORS[settings.scenes];
    showProgress('', 1);
    betterButton.hidden = wantsBetter || settings.scenes === 'colors';
    betterButton.title = `Find scenes in this video with ${name}`;
    if (!wantsBetter || settings.scenes === 'colors') return;
    const stopped = () => run !== meaningRun || !dialog.open; // opening the grid again carries on
    const seen = meanings;
    const todo = [...tinies.keys()].filter(time => !seen.has(time) && (previews.has(time) || frames.has(time)));
    const total = seen.size + todo.length;
    try {
      if (todo.length) showProgress(`Finding scenes with ${name}`);
      for (let i = 0; i < todo.length; i += batch) {
        const times = todo.slice(i, i + batch);
        const vectors = await describe[settings.scenes](await Promise.all(times.map(pictureAt)));
        if (stopped()) return;
        times.forEach((time, j) => seen.set(time, vectors[j]));
        showProgress(`Finding scenes with ${name}: ${seen.size} of ${total} frames`, seen.size / total);
      }
    } catch (error) {
      if (stopped()) return;
      console.error('Could not find scenes with', name, error);
      showProgress(`${error.message}. Using colors and layout for now`, 1);
      wantsBetter = betterButton.hidden = false; // to try again
      return;
    }
    if (!seen.size) return;
    hasMeanings = true;
    findScenes();
    showProgress(`Scenes found in this video with ${name}`, 1);
  };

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

  // Kept by the userscript manager, where YouTube can't read them: { text, saved }, newest first
  const getPast = () => GM_getValue('searches', []);
  const setPast = list => {
    let recent = 0;
    GM_setValue('searches', list.filter(each => each.saved || ++recent <= 15));
  };
  const remember = text => {
    const list = getPast();
    setPast([{ text, saved: Boolean(list.find(each => each.text === text)?.saved) }, ...list.filter(each => each.text !== text)]);
  };
  const drawPast = () => {
    const list = getPast();
    const change = update => { setPast(update(getPast())); drawPast(); (pastList.querySelector('button') ?? pastButton).focus(); };
    const rows = [...list.filter(each => each.saved), ...list.filter(each => !each.saved)].map(({ text, saved }) => {
      const use = el('button', { textContent: text, title: 'Search for this again' });
      const star = iconButton('M12 4l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z', saved ? 'Stop saving this' : 'Save this', { ariaPressed: String(saved) });
      const remove = iconButton('M7 7l10 10M17 7L7 17', 'Remove this');
      use.onclick = () => { pastList.hidePopover(); searchInput.value = text; search(); };
      star.onclick = () => change(all => all.map(each => (each.text === text ? { text, saved: !saved } : each)));
      remove.onclick = () => change(all => all.filter(each => each.text !== text));
      return el('div', {}, use, star, remove);
    });
    pastList.replaceChildren(...(rows.length ? rows : [el('p', { textContent: 'Searches you run show up here. Star the ones to keep' })]));
  };
  pastList.addEventListener('beforetoggle', event => {
    if (event.newState !== 'open') return;
    drawPast();
    const box = searchForm.getBoundingClientRect();
    pastList.style.top = `${box.bottom + 4}px`;
    pastList.style.left = `${Math.max(16, Math.min(box.left, innerWidth - 436))}px`;
  });

  const search = async () => {
    // "The clearest frame of" something finds less of it than naming only the thing, and the clearest come first anyway
    const wanted = searchInput.value.trim().replace(/^.*\b(clearest|best|sharpest) (frame|picture|image|shot|view)s? (of|with) /i, '');
    if (!wanted) return;
    remember(searchInput.value.trim());
    leaveSearch();
    const run = searchRun;
    const stopped = () => run !== searchRun;
    searchText.textContent = 'Searching';
    try {
      await boardRead;
      if (stopped()) return;
      startSearch(wanted, searchable());
    } catch (error) { showProblem(error, stopped); }
  };
  const improve = async () => {
    const words = searchInput.value.trim();
    if (!words) { searchInput.focus(); return; }
    improveButton.disabled = true;
    searchText.textContent = 'Improving your words. The first time takes longer';
    const messages = [{ role: 'system', content: IMPROVE }, ...IMPROVED.flatMap(([rough, good]) => [
      { role: 'user', content: rough }, { role: 'assistant', content: JSON.stringify({ search: good }) }]), { role: 'user', content: words }];
    const ask = async () => {
      const { message } = await askOllama('/api/chat', {
        model: settings.improver, stream: false, think: false, messages, options: { temperature: 0.2, num_ctx: 4096, num_predict: 120 },
        format: { type: 'object', properties: { search: { type: 'string' } }, required: ['search'] },
      });
      return JSON.parse(message.content).search.trim().replace(/[.?!]+$/, '');
    };
    try {
      let better = await ask();
      if (VAGUE.test(better)) {
        messages.push({ role: 'assistant', content: JSON.stringify({ search: better }) }, { role: 'user', content: TOO_VAGUE });
        better = await ask();
      }
      if (!better) throw new Error('The model came back empty. Try again');
      if (searchInput.value.trim() !== words || !dialog.open) { searchText.textContent = ''; return; } // typed on meanwhile
      searchInput.select();
      if (!document.execCommand('insertText', false, better)) searchInput.value = better; // this way Ctrl+Z brings the old words back
      searchText.textContent = 'Improved. Press Enter to search, or Ctrl+Z for your own words';
    } catch (error) {
      console.error('Could not improve', error);
      searchText.textContent = error instanceof SyntaxError ? "The model gave an answer that can't be used. Try again" : error.message;
    } finally {
      improveButton.disabled = false;
    }
  };
  // more: gap, how far apart its frames are, and before, the search to go back to
  const startSearch = (wanted, all, more) => {
    const scores = new Map();
    found = {
      ...more, wanted, all, todo: all, scores, size: Math.min(24, all.length),
      how: `D1 was asked: \u201c${visible(wanted)}\u201d The % is how sure it is of yes. From 50%, it was also asked: \u201c${clear(wanted)}\u201d`,
      // Rounded down, so 49.9% doesn't look like it should have counted
      scoreOf: time => {
        const { match, clearness } = scores.get(time);
        return [`${Math.floor(match * 100)}% sure`, match >= 0.5 ? `, ${Math.round(clearness / 3 * 100)}% clear` : ''];
      },
    };
    rank(found);
    drawGrid();
    keepSearching();
  };
  // Previews are seconds apart, so the best frame is usually between them. Reads what's around the best three, and searches those
  const findMoment = async () => {
    const before = found;
    const { gap } = shown;
    const step = Math.max(1 / getFps(), gap < 5 ? gap / 5 : Math.max(1, gap / 10)); // like a closer look around one frame
    const middles = [];
    for (const time of before.times.slice(0, before.possible)) {
      if (middles.length < 3 && middles.every(each => Math.abs(each - time) > gap * 1.5)) middles.push(time);
    }
    const reach = Math.round(gap / step);
    const around = middles.flatMap(middle => Array.from({ length: 2 * reach + 1 }, (_, i) => middle + (i - reach) * step));
    const times = [...new Map(around.filter(time => time >= start && time <= Math.min(end, duration - 0.1)).map(time => [keyOf(time), time])).values()];
    momentButton.hidden = true;
    const missing = times.filter(time => !frames.has(keyOf(time)) && !previews.has(keyOf(time)));
    const finished = !missing.length || await capture(missing.map(time => ({ time, tile: el('div') })), before.note, 'Then the best ones show');
    if (found !== before || !dialog.open) return;
    const all = times.map(keyOf).filter(time => frames.has(time) || previews.has(time));
    if (!finished && all.length <= middles.length) { momentButton.hidden = false; return; } // capture says what went wrong
    leaveSearch();
    startSearch(before.wanted, all, { gap: step, before });
  };
  // Asks D1 about every frame that's left. Opening the grid again carries on where it stopped
  const keepSearching = async () => {
    const mine = found; // stays this search's, even while a closer look has taken over the grid
    const run = ++searchRun;
    const stopped = () => run !== searchRun;
    const ask = async (images, question) => (await askOllama('/v1/systemone', { model: SEARCH_MODEL, state: 'a frame from a video', images, questions: { it: question } })).answers.it;
    // Once EmbeddingGemma has seen every frame, it says where to look first. That only changes the order, because it misses too much to decide
    if (mine.all.every(time => gemmas.has(time))) {
      askOllama('/api/embed', { model: OLLAMA_MODEL, input: [lookFor(mine.wanted)] }).then(({ embeddings: [wanted] }) => {
        const near = new Map(mine.todo.map(time => [time, likeness(wanted, gemmas.get(time))]));
        mine.todo = [...near.keys()].sort((a, b) => near.get(b) - near.get(a));
      }).catch(() => {}); // it's only faster with it
    }
    try {
      while (mine.todo.length) {
        searchText.textContent = `Searching: ${mine.all.length - mine.todo.length} of ${mine.all.length} frames`;
        // A few at a time, so the next one is ready when D1 is
        const some = mine.todo.slice(0, 4);
        await Promise.all(some.map(async time => {
          const images = [toJpeg(await pictureAt(time))];
          const { noul: match } = await ask(images, { type: 'noul', instructions: visible(mine.wanted) });
          const { probabilities } = match < 0.5 ? { probabilities: {} } : await ask(images, {
            type: 'score', instructions: clear(mine.wanted),
            criteria: CLEARNESS,
          });
          mine.scores.set(time, { match, clearness: Object.entries(probabilities).reduce((sum, [level, chance]) => sum + level * chance, 0) });
        }));
        mine.todo = mine.todo.filter(time => !mine.scores.has(time));
        if (stopped()) return;
        refresh();
      }
    } catch (error) {
      showProblem(error, stopped);
      if (stopped() || mine.scores.size || found !== mine) return;
      found = null; // nothing to show, so back to every frame
      drawGrid();
      return;
    }
    searchText.textContent = '';
    describeAll(mine.all, stopped).catch(() => {}); // for the next search, now that D1 is done
  };

  // Shows the frames that look most like the one at a time
  const findAlike = async time => {
    leavePeek(); // to search all of what was chosen, not just around one frame
    const run = ++searchRun;
    const stopped = () => run !== searchRun;
    searchText.textContent = 'Comparing frames';
    try {
      await boardRead;
      if (stopped()) return;
      const all = searchable();
      const from = all.reduce((a, b) => (Math.abs(b - time * 100) < Math.abs(a - time * 100) ? b : a));
      await describeAll(all, stopped, (done, total) => { searchText.textContent = `Comparing frames: ${done} of ${total}`; });
      if (stopped()) return;
      const near = new Map(all.map(each => [each, likeness(gemmas.get(from), gemmas.get(each))]));
      const ranked = [...near.keys()].sort((a, b) => near.get(b) - near.get(a));
      const enough = 1 - DETECTORS.ollama.apart;
      const possible = ranked.filter(each => near.get(each) >= enough).length;
      const typical = near.get(ranked[Math.floor(ranked.length / 2)]);
      const size = Math.min(24, all.length);
      leaveSearch();
      searchInput.value = '';
      found = {
        times: ranked.slice(0, Math.min(MAX_FRAMES, Math.max(size, possible))).map(each => each / 100), possible, size, todo: [],
        how: `EmbeddingGemma compared whole pictures. 1 is the same picture, a typical frame here gets ${typical.toFixed(2)}, and ${enough.toFixed(3)} or more counts as alike. It isn\u2019t a percentage`,
        scoreOf: each => [each === from ? 'The one you picked' : near.get(each).toFixed(3)],
        note: `Frames like the one at ${clock(from / 100)}, most alike first${possible < size ? '. Dimmed ones are less alike' : ''}`,
      };
      sync();
    } catch (error) { showProblem(error, stopped); }
  };

  // Reads real frames by pausing the video and moving it, for spots YouTube has no preview frame for
  // Whether it got through all of them
  const capture = async (tiles, note, meanwhile = 'Striped ones are stand-ins until then') => {
    const run = ++captureRun;
    const video = getVideo();
    hold();
    const seen = tinies;
    const kept = frames; // stays this video's, even if another one opens before a picture is ready
    const canvas = el('canvas');
    const stopped = () => run !== captureRun || adShowing();
    let failures = 0; // in a row
    let refused = false;
    const saving = [];
    for (const [i, { time, tile }] of tiles.entries()) {
      status.textContent = `Reading ${tiles.length} new frames, ${i} done. ${meanwhile}${resume ? ', and the video waits' : ''}. ${note}`;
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
        seen.set(keyOf(time), shrink(canvas, 0, 0, canvas.width, canvas.height));
        saving.push(new Promise(resolve => canvas.toBlob(blob => { keep(blob); resolve(); }, 'image/jpeg', 0.85)));
      } catch { // YouTube's backup streams can be shown but not copied
        refused = true;
        break;
      }
    }
    if (run !== captureRun) return false;
    const finished = !stopped() && !refused && failures < 3;
    status.textContent = stopped() ? 'Stopped because an ad started. Striped frames are stand-ins'
      : refused ? "This video's frames can't be read right now. Striped frames are stand-ins"
      : failures === 3 ? "Stopped because YouTube isn't loading this part. Striped frames are stand-ins" : note;
    putBack();
    findScenes(); // closer frames can show more scenes
    understand();
    await Promise.all(saving);
    return finished;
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

  startInput.oninput = () => setRange(Math.min(+startInput.value, end - 0.1), end);
  endInput.oninput = () => setRange(start, Math.max(+endInput.value, start + 0.1));
  amountInput.oninput = () => {
    const value = +amountInput.value;
    if (!(value > 0)) return;
    leaveSearch();
    if (settings.byCount) settings.count = Math.max(1, Math.floor(value)); else settings.seconds = value;
    sync(true);
  };
  amountInput.onblur = showAmount;
  secondsButton.onclick = () => { leaveSearch(); settings.byCount = false; sync(); amountInput.select(); };
  countButton.onclick = () => { leaveSearch(); settings.byCount = true; sync(); amountInput.select(); };
  const showDetector = () => {
    for (const input of detectorInputs) input.checked = input.value === settings.scenes;
    ollamaInput.value = settings.ollama;
    improverInput.value = settings.improver;
  };
  const forgetMeanings = () => {
    meanings = settings.scenes === 'ollama' ? gemmas : new Map();
    hasMeanings = false;
  };
  const setDetector = change => {
    Object.assign(settings, change);
    save();
    showDetector();
    wantsBetter = false;
    forgetMeanings();
    findScenes();
    understand();
  };
  showDetector();
  for (const input of detectorInputs) input.onchange = () => setDetector({ scenes: input.value });
  ollamaInput.onchange = () => setDetector({ ollama: ollamaInput.value.trim() || 'http://127.0.0.1:11434' });
  momentButton.onclick = findMoment;
  improveButton.onclick = improve;
  searchForm.onsubmit = event => { event.preventDefault(); search(); };
  searchInput.oninput = () => { if (!searchInput.value && found) { leaveSearch(); sync(); } };
  improverInput.onchange = () => { settings.improver = improverInput.value.trim() || 'gemma4:12b-it-q4_K_M'; improverInput.value = settings.improver; save(); };
  fitButton.onclick = () => { settings.fit = !settings.fit; sync(); };
  chapterButton.onclick = () => showChapter(partAt(chapters, position()));
  betterButton.onclick = () => { wantsBetter = true; understand(); };
  sceneButton.onclick = () => showScene(partAt(scenes, position()));
  wholeButton.onclick = showWhole;
  closeButton.onclick = () => dialog.close();
  timeline.onpointerdown = event => {
    if (event.target.tagName === 'INPUT') return; // the two ends handle themselves
    const box = timeline.getBoundingClientRect();
    const timeAt = x => Math.max(0, Math.min(1, (x - box.left) / box.width)) * duration;
    const from = event.clientX;
    const [oldStart, oldEnd] = [start, end];
    const slide = x => {
      const by = Math.max(-oldStart, Math.min(duration - oldEnd, (x - from) / box.width * duration));
      setRange(oldStart + by, oldEnd + by);
    };
    timeline.setPointerCapture(event.pointerId);
    timeline.onpointermove = move => {
      if (event.target === mover) slide(move.clientX);
      else if (Math.abs(move.clientX - from) > 4) setRange(timeAt(from), timeAt(move.clientX));
    };
    timeline.onlostpointercapture = () => { timeline.onpointermove = null; };
  };

  timeline.addEventListener('pointermove', event => {
    const box = timeline.getBoundingClientRect();
    const share = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    const chapter = chapters[partAt(chapters, share * duration)];
    tip.hidden = !chapter;
    if (!chapter) return;
    timeline.title = mover.title = ''; // the browser would show these over the chapter's name
    tip.textContent = `${clock(chapter.start)} ${chapter.title}`;
    tip.style.left = `${share * 100}%`;
    tip.style.transform = `translateX(${-share * 100}%)`; // keeps it on the screen at both ends
  });
  timeline.addEventListener('pointerleave', () => { tip.hidden = true; });

  const drawStrip = () => {
    const board = getStoryboard();
    const cells = board ? Math.max(1, Math.round(timeline.clientWidth / (48 * board.width / board.height))) : 0;
    strip.replaceChildren(...Array.from({ length: cells }, (_, i) => el('div', { className: 'cell' }, board.image(Math.floor((i + 0.5) / cells * board.count)))));
  };

  const openGrid = minutes => {
    const player = getPlayer();
    const video = getVideo();
    // Live streams have no end to divide up, and during an ad the video is the ad
    if (!Number.isFinite(video.duration) || player.classList.contains('ad-showing')) return;
    if (!dialog.isConnected) document.body.append(style, dialog);
    dialog.showModal();
    const id = player.getPlayerResponse()?.videoDetails?.videoId;
    if (id !== videoId) {
      videoId = id;
      frames.forEach(url => URL.revokeObjectURL(url));
      frames = new Map();
      tinies = new Map();
      previews = new Map();
      gemmas = new Map();
      wantsBetter = false;
      forgetMeanings();
      scenes = [];
      found = null;
      searchInput.value = '';
      duration = 0;
    }
    if (duration !== video.duration || isAround) {
      duration = startInput.max = endInput.max = video.duration;
      start = 0;
      end = duration;
      isAround = false;
    }
    grid.replaceChildren();
    shown = { times: [], tiles: [], gap: 0 };
    follow();
    chapters = getChapters();
    if (tinies.size) understand(); else boardRead = readBoard();
    paintScenes();
    chapterButton.hidden = !chapters.length;
    ticks.replaceChildren(...chapters.slice(1).map(chapter => {
      const tick = el('div', { className: 'tick' });
      tick.style.left = `${chapter.start / duration * 100}%`;
      return tick;
    }));
    drawStrip();
    if (minutes) showAround(minutes); else sync();
    if (found?.todo.length) keepSearching();
    amountInput.select(); // ready to type a number straight away
  };
  dialog.addEventListener('close', () => {
    tip.hidden = true;
    captureRun++;
    clearTimeout(drawTimer);
    leavePeek(); // so the next G opens the grid it came from
    searchRun++;
    searchText.textContent = '';
    zoom.hidden = true;
    putBack();
  });
  // The video can end and YouTube move on to the next one while the grid is open
  document.addEventListener('yt-navigate-start', () => dialog.close());
  window.addEventListener('resize', () => { if (dialog.open) { drawStrip(); sync(); } });
})();
