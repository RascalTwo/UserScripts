// ==UserScript==
// @name         YouTube copy frame
// @namespace    rascaltwo
// @version      1.0.0
// @description  Adds a "Copy to clipboard" button, and Ctrl+C, to paused YouTube videos and Shorts. Copy as fast as you like; copies land 5 seconds apart.
// @author       RascalTwo
// @license      MIT
// @homepageURL  https://github.com/RascalTwo/UserScripts
// @supportURL   https://github.com/RascalTwo/UserScripts/issues
// @downloadURL  https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-copy-frame.user.js
// @updateURL    https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-copy-frame.user.js
// @match        https://www.youtube.com/*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==

(() => {
  // build: youtube-player.js

  const site = {
    // Same as YouTube's Subscribe button
    look: 'position:absolute;height:40px;padding:0 16px;border-radius:20px;background:#0f0f0f;color:#f1f1f1;font:500 14px Roboto,Arial,sans-serif',
    parent: getPlayer, // inside the player, so it also shows in fullscreen
    visible: () => getVideo()?.paused,
    grab: () => {
      // Copy the frame now; the video will have moved on by the time its turn comes
      const video = getVideo();
      if (!video.videoWidth) return; // nothing loaded yet
      const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
      canvas.getContext('2d').drawImage(video, 0, 0);
      const frame = canvas.convertToBlob({ type: 'image/png' });
      return () => frame;
    },
  };

  // build: copy-queue.js
})();
