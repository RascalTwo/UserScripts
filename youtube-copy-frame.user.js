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

// Built from src/youtube-copy-frame.user.js. Change it there, because this copy gets replaced

(() => {
  const onShorts = () => location.pathname.startsWith('/shorts/');
  // Both players can exist at once, with the unused one hidden
  const getPlayer = () => document.querySelector(onShorts() ? '#shorts-player' : '#movie_player');
  const getVideo = () => getPlayer()?.querySelector('video');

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

  // The button, Ctrl+C and the queue behind them. Needs a `site` that says how the button looks, where it goes,
  // when it shows, and how to grab the current image. grab() runs during the click or key press and returns a
  // function that gives the PNG when its turn comes
  if (window.copyImageQueue) return; // already running; a second queue would break the spacing
  window.copyImageQueue = true;
  const GAP = 'copy-image-gap'; // localStorage key for the seconds between copies
  const getGap = () => Number(localStorage.getItem(GAP) ?? 1);
  const IS_FIREFOX = navigator.userAgent.includes('Firefox/');

  let turn = Promise.resolve(); // settles when the next image may use the clipboard
  let pending = 0;
  let failed = 0;
  let needsKey = false;

  const button = document.createElement('button');
  button.id = 'copy-image-queue';
  button.style.cssText = `top:72px;right:16px;z-index:99999;border:0;cursor:pointer;${site.look}`;

  const render = () => {
    button.title = `Ctrl+C or \u2318C. Copies land ${getGap()}s apart; right-click to change`;
    button.textContent = 'Copy to clipboard'
      + (pending ? ` (${pending} left${needsKey ? ', press any key to continue' : ''})` : '')
      + (failed ? ` (${failed} failed, see console)` : '');
  };

  const update = () => {
    button.hidden = !site.visible();
    const parent = site.parent();
    if (parent && button.parentElement !== parent) parent.append(button);
  };
  // These sites change pages without reloading
  window.navigation?.addEventListener('currententrychange', update);
  // Media events don't bubble, but they can be captured
  for (const type of ['play', 'pause', 'loadeddata']) document.addEventListener(type, update, true);

  // Browsers refuse clipboard writes while the page is unfocused.
  // Firefox also wants a click or key press in the last few seconds, for every write
  const canWrite = async () => {
    while (true) {
      needsKey = IS_FIREFOX && !navigator.userActivation.isActive;
      render();
      if (document.hasFocus() && !needsKey) return;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  };
  const write = png => navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);

  // Keep keyboard focus off the button, or Space would copy again instead of playing the video
  button.onmousedown = event => event.preventDefault();

  const copy = () => {
    const getPng = site.grab();
    if (!getPng) return;
    pending++;
    render();

    const png = turn.then(async () => {
      const blob = await getPng();
      await canWrite();
      return blob;
    });
    // Chrome: start the write during the click or key press, or it asks for clipboard permission; the image arrives on its turn.
    // Firefox: a new write cancels any still waiting, so only start each one on its turn
    turn = (IS_FIREFOX ? png.then(write) : write(png))
      .catch(error => {
        failed++;
        console.error('Could not copy image', error);
      })
      .then(() => {
        pending--;
        render();
        return new Promise(resolve => setTimeout(resolve, getGap() * 1000));
      });
  };

  button.onclick = event => {
    event.stopPropagation();
    copy();
  };
  button.oncontextmenu = event => {
    event.preventDefault();
    event.stopPropagation(); // YouTube's player has its own menu
    const answer = prompt('Seconds between copies:', getGap())?.trim();
    if (!answer) return;
    const seconds = Number(answer);
    if (!(seconds >= 0 && seconds <= 3600)) return alert('That has to be a number of seconds, from 0 to 3600.');
    localStorage.setItem(GAP, seconds);
    render();
  };
  const isTyping = event => event.composedPath().some(node => node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName));
  window.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.repeat || event.key.toLowerCase() !== 'c') return;
    // Only when Ctrl+C would otherwise copy nothing
    if (!button.checkVisibility() || isTyping(event) || !getSelection().isCollapsed || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    copy();
  }, true);

  // Warn before a reload or tab close throws away queued images
  window.addEventListener('beforeunload', event => { if (pending) event.preventDefault(); });

  render();
  update();
})();
