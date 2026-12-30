// YouTube's preview frames are enough for a first answer, without touching the video
const readBoard = async () => {
  const board = getStoryboard();
  if (!board) return;
  const [seen, places] = [tinies, previews]; // stay this video's, even if another one opens meanwhile
  await Promise.all(Array.from({ length: Math.ceil(board.count / board.perSheet) }, async (_, number) => {
    const sheet = el('img', { crossOrigin: 'anonymous', src: board.sheet(number) }); // or its pixels can't be read
    await sheet.decode();
    for (let i = 0; i < board.perSheet && number * board.perSheet + i < board.count; i++) {
      const time = keyOf((number * board.perSheet + i) * board.seconds);
      const row = Math.floor(i / board.columns);
      const place = [sheet, i % board.columns * board.width, row * board.height, board.width, board.height];
      places.set(time, place);
      if (!seen.has(time)) seen.set(time, shrink(...place));
    }
  }));
  if (seen !== tinies) return;
  findScenes();
  understand();
};

let boardRead; // settles once they're all there
let previews = new Map(); // where to find each preview frame, by hundredths of a second: [sheet, x, y, width, height]
const pictureAt = async time => {
  let place = previews.get(time);
  if (!place && frames.has(time)) {
    const img = el('img', { src: frames.get(time) });
    await img.decode();
    place = [img, 0, 0, img.naturalWidth, img.naturalHeight];
  }
  return place;
};
const draw = ([source, x, y, width, height], toWidth, toHeight) => {
  const context = el('canvas', { width: toWidth, height: toHeight }).getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, x, y, width, height, 0, 0, toWidth, toHeight);
  return context;
};

const toJpeg = picture => draw(picture, picture[3], picture[4]).canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
