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
// build: is-typing.js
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
