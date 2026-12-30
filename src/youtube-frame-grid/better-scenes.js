// Shows how far the model is, both in the grid and in the settings. No share means it can't tell
const showProgress = (text, share) => {
  detectorStatus.textContent = sceneText.textContent = text;
  sceneBar.hidden = !text || share === 1;
  if (share === undefined) sceneBar.removeAttribute('value'); else sceneBar.value = share;
};
// Has the chosen model look at every frame it hasn't seen yet, then finds the scenes again
const understand = async () => {
  const run = ++meaningRun;
  const { name, batch } = DETECTORS[settings.scenes];
  showProgress('', 1);
  betterButton.hidden = wantsBetter || settings.scenes === 'colors';
  betterButton.title = `Find scenes in this video with ${name}`;
  if (!wantsBetter || settings.scenes === 'colors') return;
  const stopped = () => run !== meaningRun || !dialog.open; // opening the grid again carries on
  const seen = meanings;
  const todo = [...tinies.keys()].filter(time => !seen.has(time) && (previews.has(time) || frames.has(time)));
  const total = seen.size + todo.length;
  try {
    if (todo.length) showProgress(`Finding scenes with ${name}`);
    for (let i = 0; i < todo.length; i += batch) {
      const times = todo.slice(i, i + batch);
      const vectors = await describe[settings.scenes](await Promise.all(times.map(pictureAt)));
      if (stopped()) return;
      times.forEach((time, j) => seen.set(time, vectors[j]));
      showProgress(`Finding scenes with ${name}: ${seen.size} of ${total} frames`, seen.size / total);
    }
  } catch (error) {
    if (stopped()) return;
    console.error('Could not find scenes with', name, error);
    showProgress(`${error.message}. Using colors and layout for now`, 1);
    wantsBetter = betterButton.hidden = false; // to try again
    return;
  }
  if (!seen.size) return;
  hasMeanings = true;
  findScenes();
  showProgress(`Scenes found in this video with ${name}`, 1);
};
