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
