// ==UserScript==
// @name         IMDb copy image
// @namespace    rascaltwo
// @version      1.1.0
// @description  Adds a "Copy to clipboard" button, and Ctrl+C, to IMDb's photo viewer. Copy as fast as you like; copies land 1 second apart, or as long as you choose.
// @author       RascalTwo
// @license      MIT
// @homepageURL  https://github.com/RascalTwo/UserScripts
// @supportURL   https://github.com/RascalTwo/UserScripts/issues
// @downloadURL  https://raw.githubusercontent.com/RascalTwo/UserScripts/main/imdb-copy-image.user.js
// @updateURL    https://raw.githubusercontent.com/RascalTwo/UserScripts/main/imdb-copy-image.user.js
// @match        https://www.imdb.com/*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==

(() => {
  // Browsers only accept PNG on the clipboard, and IMDb serves JPEG
  const toPng = async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    return canvas.convertToBlob({ type: 'image/png' });
  };

  const site = {
    look: 'position:fixed;padding:10px 16px;border-radius:4px;background:#f5c518;color:#000;font:bold 14px Roboto,Helvetica,Arial,sans-serif',
    parent: () => document.body,
    visible: () => location.pathname.includes('/mediaviewer/'),
    grab: () => {
      const url = document.querySelector('img[data-image-id$="-curr"]')?.src;
      return url && (() => toPng(url)); // no image on the ad slides IMDb mixes in
    },
  };

  // build: copy-queue.js
})();
