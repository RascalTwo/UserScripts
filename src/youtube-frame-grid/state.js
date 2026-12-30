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
