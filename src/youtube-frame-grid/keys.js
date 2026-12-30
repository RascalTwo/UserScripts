const onKey = event => {
  const isG = event.key.toLowerCase() === 'g' || (event.altKey && event.code === 'KeyG'); // Option+G types © on a Mac
  if (event.metaKey || (!isG && (event.ctrlKey || event.altKey))) return;
  // How much to show either side of the current moment, or 0 for the whole video
  const minutes = event.altKey ? 10 : event.ctrlKey ? 5 : event.shiftKey ? 1 : 0;
  if (dialog.open) {
    event.stopImmediatePropagation(); // keep YouTube from acting behind the grid
    if (event.target === ollamaInput || event.target === improverInput || panel.matches(':popover-open') || pastList.matches(':popover-open')) return; // typing, or Esc closing the settings
    if (event.target === searchInput && event.key !== 'Escape') return;
    if (event.type !== 'keydown') return;
    if (event.key === '/') { event.preventDefault(); searchInput.select(); }
    if (isG) {
      event.preventDefault();
      if (minutes) showAround(minutes); else dialog.close();
    }
    if (event.key.toLowerCase() === 'm') {
      const tile = grid.querySelector('.tile:hover') ?? grid.querySelector('.tile:focus');
      if (tile) findAlike(shown.times[shown.tiles.indexOf(tile)]);
    }
    if (event.key.toLowerCase() === 'r') { event.preventDefault(); showDefault(); }
    if (event.key === 'Escape' && found) {
      event.preventDefault();
      const { before } = found;
      leaveSearch();
      found = before ?? null; // from the best moment, back to the search it came from
      if (!found) searchInput.value = '';
      sync();
    }
    else if (event.key === 'Escape' && peek) { event.preventDefault(); leavePeek(); sync(); }
    if (event.key.toLowerCase() === 'c') { event.preventDefault(); showChapter(partAt(chapters, position())); }
    if (event.key.toLowerCase() === 's') { event.preventDefault(); showScene(partAt(scenes, position())); }
    if (part && event.target.tagName !== 'INPUT' && event.target !== resizer) {
      const show = part === 'chapter' ? showChapter : showScene;
      const list = part === 'chapter' ? chapters : scenes;
      if (event.key === 'ArrowLeft') show(partAt(list, start) - 1);
      if (event.key === 'ArrowRight') show(partAt(list, end - 0.02) + 1);
    }
    const step = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[event.key];
    if (step && event.target === resizer) { event.preventDefault(); resizePreview(settings.preview + step); }
    return;
  }
  if (!isG || isTyping(event) || !getVideo() || !(onShorts() || location.pathname === '/watch')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.type === 'keydown') openGrid(minutes);
};
window.addEventListener('keydown', onKey, true);
window.addEventListener('keyup', onKey, true);
