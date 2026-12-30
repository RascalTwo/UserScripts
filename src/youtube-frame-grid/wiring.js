startInput.oninput = () => setRange(Math.min(+startInput.value, end - 0.1), end);
endInput.oninput = () => setRange(start, Math.max(+endInput.value, start + 0.1));
amountInput.oninput = () => {
  const value = +amountInput.value;
  if (!(value > 0)) return;
  leaveSearch();
  if (settings.byCount) settings.count = Math.max(1, Math.floor(value)); else settings.seconds = value;
  sync(true);
};
amountInput.onblur = showAmount;
secondsButton.onclick = () => { leaveSearch(); settings.byCount = false; sync(); amountInput.select(); };
countButton.onclick = () => { leaveSearch(); settings.byCount = true; sync(); amountInput.select(); };
const showDetector = () => {
  for (const input of detectorInputs) input.checked = input.value === settings.scenes;
  ollamaInput.value = settings.ollama;
  improverInput.value = settings.improver;
};
const forgetMeanings = () => {
  meanings = settings.scenes === 'ollama' ? gemmas : new Map();
  hasMeanings = false;
};
const setDetector = change => {
  Object.assign(settings, change);
  save();
  showDetector();
  wantsBetter = false;
  forgetMeanings();
  findScenes();
  understand();
};
showDetector();
for (const input of detectorInputs) input.onchange = () => setDetector({ scenes: input.value });
ollamaInput.onchange = () => setDetector({ ollama: ollamaInput.value.trim() || 'http://127.0.0.1:11434' });
momentButton.onclick = findMoment;
improveButton.onclick = improve;
searchForm.onsubmit = event => { event.preventDefault(); search(); };
searchInput.oninput = () => { if (!searchInput.value && found) { leaveSearch(); sync(); } };
improverInput.onchange = () => { settings.improver = improverInput.value.trim() || 'gemma4:12b-it-q4_K_M'; improverInput.value = settings.improver; save(); };
fitButton.onclick = () => { settings.fit = !settings.fit; sync(); };
chapterButton.onclick = () => showChapter(partAt(chapters, position()));
betterButton.onclick = () => { wantsBetter = true; understand(); };
sceneButton.onclick = () => showScene(partAt(scenes, position()));
wholeButton.onclick = showWhole;
closeButton.onclick = () => dialog.close();
timeline.onpointerdown = event => {
  if (event.target.tagName === 'INPUT') return; // the two ends handle themselves
  const box = timeline.getBoundingClientRect();
  const timeAt = x => Math.max(0, Math.min(1, (x - box.left) / box.width)) * duration;
  const from = event.clientX;
  const [oldStart, oldEnd] = [start, end];
  const slide = x => {
    const by = Math.max(-oldStart, Math.min(duration - oldEnd, (x - from) / box.width * duration));
    setRange(oldStart + by, oldEnd + by);
  };
  timeline.setPointerCapture(event.pointerId);
  timeline.onpointermove = move => {
    if (event.target === mover) slide(move.clientX);
    else if (Math.abs(move.clientX - from) > 4) setRange(timeAt(from), timeAt(move.clientX));
  };
  timeline.onlostpointercapture = () => { timeline.onpointermove = null; };
};

timeline.addEventListener('pointermove', event => {
  const box = timeline.getBoundingClientRect();
  const share = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
  const chapter = chapters[partAt(chapters, share * duration)];
  tip.hidden = !chapter;
  if (!chapter) return;
  timeline.title = mover.title = ''; // the browser would show these over the chapter's name
  tip.textContent = `${clock(chapter.start)} ${chapter.title}`;
  tip.style.left = `${share * 100}%`;
  tip.style.transform = `translateX(${-share * 100}%)`; // keeps it on the screen at both ends
});
timeline.addEventListener('pointerleave', () => { tip.hidden = true; });
