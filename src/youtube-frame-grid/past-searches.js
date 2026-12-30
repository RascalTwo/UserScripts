// Kept by the userscript manager, where YouTube can't read them: { text, saved }, newest first
const getPast = () => GM_getValue('searches', []);
const setPast = list => {
  let recent = 0;
  GM_setValue('searches', list.filter(each => each.saved || ++recent <= 15));
};
const remember = text => {
  const list = getPast();
  setPast([{ text, saved: Boolean(list.find(each => each.text === text)?.saved) }, ...list.filter(each => each.text !== text)]);
};
const drawPast = () => {
  const list = getPast();
  const change = update => { setPast(update(getPast())); drawPast(); (pastList.querySelector('button') ?? pastButton).focus(); };
  const rows = [...list.filter(each => each.saved), ...list.filter(each => !each.saved)].map(({ text, saved }) => {
    const use = el('button', { textContent: text, title: 'Search for this again' });
    const star = iconButton('M12 4l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z', saved ? 'Stop saving this' : 'Save this', { ariaPressed: String(saved) });
    const remove = iconButton('M7 7l10 10M17 7L7 17', 'Remove this');
    use.onclick = () => { pastList.hidePopover(); searchInput.value = text; search(); };
    star.onclick = () => change(all => all.map(each => (each.text === text ? { text, saved: !saved } : each)));
    remove.onclick = () => change(all => all.filter(each => each.text !== text));
    return el('div', {}, use, star, remove);
  });
  pastList.replaceChildren(...(rows.length ? rows : [el('p', { textContent: 'Searches you run show up here. Star the ones to keep' })]));
};
pastList.addEventListener('beforetoggle', event => {
  if (event.newState !== 'open') return;
  drawPast();
  const box = searchForm.getBoundingClientRect();
  pastList.style.top = `${box.bottom + 4}px`;
  pastList.style.left = `${Math.max(16, Math.min(box.left, innerWidth - 436))}px`;
});
