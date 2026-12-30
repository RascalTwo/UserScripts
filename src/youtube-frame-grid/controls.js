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
