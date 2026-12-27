// ==UserScript==
// @name         YouTube keys
// @namespace    rascaltwo
// @version      1.0.0
// @description  Same playback keys on Shorts as on videos, and Shift+Left/Right to move 1 second on both.
// @author       RascalTwo
// @license      MIT
// @homepageURL  https://github.com/RascalTwo/UserScripts
// @supportURL   https://github.com/RascalTwo/UserScripts/issues
// @downloadURL  https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-keys.user.js
// @updateURL    https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-keys.user.js
// @match        https://www.youtube.com/*
// @run-at       document-start
// @noframes
// @grant        none
// ==/UserScript==

(() => {
  if (window.youtubeKeys) return;
  window.youtubeKeys = true;

  // build: youtube-player.js

  const seekBy = seconds => {
    const player = getPlayer();
    player.seekTo(Math.max(0, player.getCurrentTime() + seconds), true);
  };
  const togglePlay = () => {
    const video = getVideo();
    if (video.paused) video.play(); else video.pause();
  };
  // build: youtube-fps.js
  const stepFrame = direction => {
    const video = getVideo();
    video.pause();
    video.currentTime += direction / getFps();
  };

  const everywhere = {
    'Shift+ArrowLeft': () => seekBy(-1),
    'Shift+ArrowRight': () => seekBy(1),
  };
  // Normal videos already have these
  const shortsOnly = {
    ' ': togglePlay,
    k: togglePlay,
    j: () => seekBy(-10),
    l: () => seekBy(10),
    ArrowLeft: () => seekBy(-5),
    ArrowRight: () => seekBy(5),
    ',': () => stepFrame(-1),
    '.': () => stepFrame(1),
  };

  // build: is-typing.js
  const onKey = event => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (document.querySelector('dialog[open]')) return; // the keys belong to the dialog, such as the frame grid script's
    if (isTyping(event) || !getVideo() || !(onShorts() || location.pathname === '/watch')) return;
    const name = (event.shiftKey ? 'Shift+' : '') + key;
    const action = everywhere[name] ?? (onShorts() ? shortsOnly[name] : undefined);
    if (!action) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'keydown') action();
  };
  // keyup too, or Space would still press whichever button has focus
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
})();
