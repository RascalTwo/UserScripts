// ==UserScript==
// @name         YouTube copy frame
// @namespace    rascaltwo
// @version      1.2.0
// @description  Adds a "Copy to clipboard" button, and Ctrl+C, to paused YouTube videos and Shorts. Copy as fast as you like; copies land 1 second apart, or as long as you choose.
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

  const shoot = video => {
    const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
    canvas.getContext('2d').drawImage(video, 0, 0);
    return canvas.convertToBlob({ type: 'image/png' });
  };

  // While paused, the video can be switched to its best quality, and goes back to the old choice once it plays.
  // YouTube saves the quality for every video, so its saved choice is put back too
  const SAVED = 'yt-player-quality';
  let upgrade = null; // { video, at, best, loaded } for the frame being loaded or already loaded
  const loadBest = video => {
    const player = getPlayer();
    const at = upgrade?.video === video && !video.videoWidth ? upgrade.at : video.currentTime;
    if (upgrade?.video === video && upgrade.at === at) return upgrade.loaded;
    const best = player.getAvailableQualityLevels?.()[0];
    if (!upgrade) {
      if (!best || !player.setPlaybackQualityRange || player.getPlaybackQuality() === best) return Promise.resolve(false); // nothing better to load
      const quality = player.getPreferredQuality?.() ?? 'auto';
      const saved = localStorage.getItem(SAVED);
      const restoreSaved = () => { if (saved === null) localStorage.removeItem(SAVED); else localStorage.setItem(SAVED, saved); };
      player.setPlaybackQualityRange(best, best);
      restoreSaved();
      video.addEventListener('play', () => {
        upgrade = null;
        player.setPlaybackQualityRange(quality, quality);
        restoreSaved();
      }, { once: true });
    }
    const mine = upgrade = { video, at, best };
    mine.loaded = waitForBest(player, mine);
    return mine.loaded;
  };
  // Whether the best quality of that exact frame is on screen. False if the video plays or moves on first
  const waitForBest = async (player, { video, at, best }) => {
    const until = Date.now() + 8000;
    let putBack = 0;
    while (Date.now() < until) {
      await new Promise(resolve => setTimeout(resolve, 20));
      if (!video.isConnected) return false;
      if (video.currentTime === 0 && at > 0) { // switching quality starts the video over, so go back to the frame
        if (video.readyState >= 1 && Date.now() - putBack > 1000) { putBack = Date.now(); video.currentTime = at; }
        continue;
      }
      if (!video.paused || Math.abs(video.currentTime - at) > 0.001) return false;
      if (player.getPlaybackQuality() === best && video.readyState >= 2 && !video.seeking) return true;
    }
    return false;
  };

  const site = {
    // Same as YouTube's Subscribe button
    look: 'position:absolute;height:40px;padding:0 16px;border-radius:20px;background:#0f0f0f;color:#f1f1f1;font:500 14px Roboto,Arial,sans-serif',
    parent: getPlayer, // inside the player, so it also shows in fullscreen
    visible: () => getVideo()?.paused,
    grab: () => {
      // Copy the frame now; the video will have moved on by the time its turn comes
      const video = getVideo();
      if (!video.videoWidth && !upgrade) return; // nothing loaded yet
      const now = video.videoWidth ? shoot(video) : null;
      const frame = loadBest(video).then(loaded => (loaded ? shoot(video) : now) ?? Promise.reject(new Error('The frame did not load')));
      frame.catch(() => {}); // the queue reports it when its turn comes
      return () => frame;
    },
  };

  // build: copy-queue.js
})();
