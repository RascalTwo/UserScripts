// Reads real frames by pausing the video and moving it, for spots YouTube has no preview frame for
// Whether it got through all of them
const capture = async (tiles, note, meanwhile = 'Striped ones are stand-ins until then') => {
  const run = ++captureRun;
  const video = getVideo();
  hold();
  const seen = tinies;
  const kept = frames; // stays this video's, even if another one opens before a picture is ready
  const canvas = el('canvas');
  const stopped = () => run !== captureRun || adShowing();
  let failures = 0; // in a row
  let refused = false;
  const saving = [];
  for (const [i, { time, tile }] of tiles.entries()) {
    status.textContent = `Reading ${tiles.length} new frames, ${i} done. ${meanwhile}${resume ? ', and the video waits' : ''}. ${note}`;
    const loaded = await goTo(time, stopped);
    if (stopped()) break;
    if (!loaded) { // so it stays marked as a stand-in
      if (++failures === 3) break;
      continue;
    }
    failures = 0;
    drawVideo(canvas, Math.min(480, 480 * video.videoWidth / video.videoHeight));
    const keep = blob => {
      if (!blob) return; // the browser couldn't save it, so it stays marked as a stand-in
      const url = URL.createObjectURL(blob);
      kept.set(keyOf(time), url);
      if (kept.size > MAX_KEPT) {
        const [oldest, oldUrl] = kept.entries().next().value;
        kept.delete(oldest);
        URL.revokeObjectURL(oldUrl);
      }
      showReal(tile, url);
    };
    try {
      seen.set(keyOf(time), shrink(canvas, 0, 0, canvas.width, canvas.height));
      saving.push(new Promise(resolve => canvas.toBlob(blob => { keep(blob); resolve(); }, 'image/jpeg', 0.85)));
    } catch { // YouTube's backup streams can be shown but not copied
      refused = true;
      break;
    }
  }
  if (run !== captureRun) return false;
  const finished = !stopped() && !refused && failures < 3;
  status.textContent = stopped() ? 'Stopped because an ad started. Striped frames are stand-ins'
    : refused ? "This video's frames can't be read right now. Striped frames are stand-ins"
    : failures === 3 ? "Stopped because YouTube isn't loading this part. Striped frames are stand-ins" : note;
  putBack();
  findScenes(); // closer frames can show more scenes
  understand();
  await Promise.all(saving);
  return finished;
};
