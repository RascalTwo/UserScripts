// Scenes: frames that look alike belong together, and a scene lasts until the look changes
const shrinker = el('canvas', { width: 16, height: 9 }).getContext('2d', { willReadFrequently: true });
const shrink = (source, x, y, width, height) => {
  shrinker.drawImage(source, x, y, width, height, 0, 0, 16, 9);
  return shrinker.getImageData(0, 0, 16, 9).data;
};
const difference = (a, b, limit = Infinity) => {
  let sum = 0;
  for (let i = 0; i < a.length && sum <= limit; i++) sum += Math.abs(a[i] - b[i]); // the fourth of every pixel is always equal
  return sum;
};
const ALIKE = 28 * 16 * 9 * 3; // 28 of 255 apart on average. Tuned by eye on talking videos with cutaways
const COLORS = ['#ff8a3d', '#b388ff', '#ff5fa2', '#2dd4d4', '#e05252', '#c9a66b'];
// 1 when two descriptions are the same, less the more they differ
const likeness = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const findScenes = () => {
  const prints = hasMeanings ? meanings : tinies;
  const { apart } = DETECTORS[settings.scenes];
  const alike = hasMeanings ? (a, b) => likeness(a, b) >= 1 - apart : (a, b) => difference(a, b, ALIKE) <= ALIKE;
  const times = [...prints.keys()].sort((a, b) => a - b);
  const looks = [];
  const lookOf = times.map((time, i) => {
    const print = prints.get(time);
    let look = looks.find(each => alike(each.print, print));
    if (!look) looks.push(look = { print, length: 0 });
    look.length += (times[i + 1] ?? duration * 100) - time;
    return look;
  });
  // Only looks that keep coming back count. Everything else is one kind, or a montage would be a scene per frame
  const lasting = looks.filter(look => look.length >= duration * 2).sort((a, b) => b.length - a.length).slice(0, COLORS.length);
  const rest = { length: 0 };
  for (const look of looks) if (!lasting.includes(look)) rest.length += look.length;
  // The commonest kind gets no color, so what stands out is what's different
  const colors = new Map(lasting.map((look, i) => [look, COLORS[rest.length > lasting[0].length ? i : i - 1]]));
  colors.set(rest, rest.length > (lasting[0]?.length ?? 0) ? undefined : '#aaa');
  scenes = [];
  let last;
  times.forEach((time, i) => {
    const kind = colors.has(lookOf[i]) ? lookOf[i] : rest;
    if (kind === last) return;
    last = kind;
    if (scenes.length) scenes.at(-1).end = time / 100;
    scenes.push({ start: scenes.length ? time / 100 : 0, end: duration, color: colors.get(kind) });
  });
  paintScenes();
};
const paintScenes = () => {
  sceneButton.hidden = scenes.length < 2;
  ribbon.replaceChildren(...scenes.filter(scene => scene.color).map(scene => {
    const piece = el('div');
    piece.style.cssText = `left:${scene.start / duration * 100}%;width:${(scene.end - scene.start) / duration * 100}%;background:${scene.color}`;
    return piece;
  }));
  shown.tiles.forEach((tile, i) => {
    tile.querySelector('.scene')?.remove();
    const color = scenes[partAt(scenes, shown.times[i])]?.color;
    if (!color) return;
    const bar = el('div', { className: 'scene' });
    bar.style.background = color;
    tile.querySelector('time').before(bar);
  });
};
