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
