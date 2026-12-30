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

(() => {
  if (window.youtubeFrameGrid) return;
  window.youtubeFrameGrid = true;

  // build: youtube-player.js

  // build: youtube-fps.js

  // build: is-typing.js
  // build: youtube-frame-grid/keys.js

  // build: youtube-frame-grid/state.js
  // build: youtube-frame-grid/prompts.js

  // build: youtube-frame-grid/controls.js
  // build: youtube-frame-grid/styles.js

  // build: youtube-frame-grid/video.js

  // build: youtube-frame-grid/scenes.js
  // build: youtube-frame-grid/pictures.js
  // build: youtube-frame-grid/models.js

  // build: youtube-frame-grid/better-scenes.js

  // build: youtube-frame-grid/results.js

  // build: youtube-frame-grid/past-searches.js

  // build: youtube-frame-grid/search.js

  // build: youtube-frame-grid/capture.js

  // build: youtube-frame-grid/layout.js

  // build: youtube-frame-grid/draw.js

  // build: youtube-frame-grid/pointing.js

  // build: youtube-frame-grid/choosing.js

  // build: youtube-frame-grid/wiring.js

  // build: youtube-frame-grid/open.js
})();
