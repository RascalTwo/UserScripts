const search = async () => {
  // "The clearest frame of" something finds less of it than naming only the thing, and the clearest come first anyway
  const wanted = searchInput.value.trim().replace(/^.*\b(clearest|best|sharpest) (frame|picture|image|shot|view)s? (of|with) /i, '');
  if (!wanted) return;
  remember(searchInput.value.trim());
  leaveSearch();
  const run = searchRun;
  const stopped = () => run !== searchRun;
  searchText.textContent = 'Searching';
  try {
    await boardRead;
    if (stopped()) return;
    startSearch(wanted, searchable());
  } catch (error) { showProblem(error, stopped); }
};
const improve = async () => {
  const words = searchInput.value.trim();
  if (!words) { searchInput.focus(); return; }
  improveButton.disabled = true;
  searchText.textContent = 'Improving your words. The first time takes longer';
  const messages = [{ role: 'system', content: IMPROVE }, ...IMPROVED.flatMap(([rough, good]) => [
    { role: 'user', content: rough }, { role: 'assistant', content: JSON.stringify({ search: good }) }]), { role: 'user', content: words }];
  const ask = async () => {
    const { message } = await askOllama('/api/chat', {
      model: settings.improver, stream: false, think: false, messages, options: { temperature: 0.2, num_ctx: 4096, num_predict: 120 },
      format: { type: 'object', properties: { search: { type: 'string' } }, required: ['search'] },
    });
    return JSON.parse(message.content).search.trim().replace(/[.?!]+$/, '');
  };
  try {
    let better = await ask();
    if (VAGUE.test(better)) {
      messages.push({ role: 'assistant', content: JSON.stringify({ search: better }) }, { role: 'user', content: TOO_VAGUE });
      better = await ask();
    }
    if (!better) throw new Error('The model came back empty. Try again');
    if (searchInput.value.trim() !== words || !dialog.open) { searchText.textContent = ''; return; } // typed on meanwhile
    searchInput.select();
    if (!document.execCommand('insertText', false, better)) searchInput.value = better; // this way Ctrl+Z brings the old words back
    searchText.textContent = 'Improved. Press Enter to search, or Ctrl+Z for your own words';
  } catch (error) {
    console.error('Could not improve', error);
    searchText.textContent = error instanceof SyntaxError ? "The model gave an answer that can't be used. Try again" : error.message;
  } finally {
    improveButton.disabled = false;
  }
};
// more: gap, how far apart its frames are, and before, the search to go back to
const startSearch = (wanted, all, more) => {
  const scores = new Map();
  found = {
    ...more, wanted, all, todo: all, scores, size: Math.min(24, all.length),
    how: `D1 was asked: \u201c${visible(wanted)}\u201d The % is how sure it is of yes. From 50%, it was also asked: \u201c${clear(wanted)}\u201d`,
    // Rounded down, so 49.9% doesn't look like it should have counted
    scoreOf: time => {
      const { match, clearness } = scores.get(time);
      return [`${Math.floor(match * 100)}% sure`, match >= 0.5 ? `, ${Math.round(clearness / 3 * 100)}% clear` : ''];
    },
  };
  rank(found);
  drawGrid();
  keepSearching();
};
// Previews are seconds apart, so the best frame is usually between them. Reads what's around the best three, and searches those
const findMoment = async () => {
  const before = found;
  const { gap } = shown;
  const step = Math.max(1 / getFps(), gap < 5 ? gap / 5 : Math.max(1, gap / 10)); // like a closer look around one frame
  const middles = [];
  for (const time of before.times.slice(0, before.possible)) {
    if (middles.length < 3 && middles.every(each => Math.abs(each - time) > gap * 1.5)) middles.push(time);
  }
  const reach = Math.round(gap / step);
  const around = middles.flatMap(middle => Array.from({ length: 2 * reach + 1 }, (_, i) => middle + (i - reach) * step));
  const times = [...new Map(around.filter(time => time >= start && time <= Math.min(end, duration - 0.1)).map(time => [keyOf(time), time])).values()];
  momentButton.hidden = true;
  const missing = times.filter(time => !frames.has(keyOf(time)) && !previews.has(keyOf(time)));
  const finished = !missing.length || await capture(missing.map(time => ({ time, tile: el('div') })), before.note, 'Then the best ones show');
  if (found !== before || !dialog.open) return;
  const all = times.map(keyOf).filter(time => frames.has(time) || previews.has(time));
  if (!finished && all.length <= middles.length) { momentButton.hidden = false; return; } // capture says what went wrong
  leaveSearch();
  startSearch(before.wanted, all, { gap: step, before });
};
// Asks D1 about every frame that's left. Opening the grid again carries on where it stopped
const keepSearching = async () => {
  const mine = found; // stays this search's, even while a closer look has taken over the grid
  const run = ++searchRun;
  const stopped = () => run !== searchRun;
  const ask = async (images, question) => (await askOllama('/v1/systemone', { model: SEARCH_MODEL, state: 'a frame from a video', images, questions: { it: question } })).answers.it;
  // Once EmbeddingGemma has seen every frame, it says where to look first. That only changes the order, because it misses too much to decide
  if (mine.all.every(time => gemmas.has(time))) {
    askOllama('/api/embed', { model: OLLAMA_MODEL, input: [lookFor(mine.wanted)] }).then(({ embeddings: [wanted] }) => {
      const near = new Map(mine.todo.map(time => [time, likeness(wanted, gemmas.get(time))]));
      mine.todo = [...near.keys()].sort((a, b) => near.get(b) - near.get(a));
    }).catch(() => {}); // it's only faster with it
  }
  try {
    while (mine.todo.length) {
      searchText.textContent = `Searching: ${mine.all.length - mine.todo.length} of ${mine.all.length} frames`;
      // A few at a time, so the next one is ready when D1 is
      const some = mine.todo.slice(0, 4);
      await Promise.all(some.map(async time => {
        const images = [toJpeg(await pictureAt(time))];
        const { noul: match } = await ask(images, { type: 'noul', instructions: visible(mine.wanted) });
        const { probabilities } = match < 0.5 ? { probabilities: {} } : await ask(images, {
          type: 'score', instructions: clear(mine.wanted),
          criteria: CLEARNESS,
        });
        mine.scores.set(time, { match, clearness: Object.entries(probabilities).reduce((sum, [level, chance]) => sum + level * chance, 0) });
      }));
      mine.todo = mine.todo.filter(time => !mine.scores.has(time));
      if (stopped()) return;
      refresh();
    }
  } catch (error) {
    showProblem(error, stopped);
    if (stopped() || mine.scores.size || found !== mine) return;
    found = null; // nothing to show, so back to every frame
    drawGrid();
    return;
  }
  searchText.textContent = '';
  describeAll(mine.all, stopped).catch(() => {}); // for the next search, now that D1 is done
};

// Shows the frames that look most like the one at a time
const findAlike = async time => {
  leavePeek(); // to search all of what was chosen, not just around one frame
  const run = ++searchRun;
  const stopped = () => run !== searchRun;
  searchText.textContent = 'Comparing frames';
  try {
    await boardRead;
    if (stopped()) return;
    const all = searchable();
    const from = all.reduce((a, b) => (Math.abs(b - time * 100) < Math.abs(a - time * 100) ? b : a));
    await describeAll(all, stopped, (done, total) => { searchText.textContent = `Comparing frames: ${done} of ${total}`; });
    if (stopped()) return;
    const near = new Map(all.map(each => [each, likeness(gemmas.get(from), gemmas.get(each))]));
    const ranked = [...near.keys()].sort((a, b) => near.get(b) - near.get(a));
    const enough = 1 - DETECTORS.ollama.apart;
    const possible = ranked.filter(each => near.get(each) >= enough).length;
    const typical = near.get(ranked[Math.floor(ranked.length / 2)]);
    const size = Math.min(24, all.length);
    leaveSearch();
    searchInput.value = '';
    found = {
      times: ranked.slice(0, Math.min(MAX_FRAMES, Math.max(size, possible))).map(each => each / 100), possible, size, todo: [],
      how: `EmbeddingGemma compared whole pictures. 1 is the same picture, a typical frame here gets ${typical.toFixed(2)}, and ${enough.toFixed(3)} or more counts as alike. It isn\u2019t a percentage`,
      scoreOf: each => [each === from ? 'The one you picked' : near.get(each).toFixed(3)],
      note: `Frames like the one at ${clock(from / 100)}, most alike first${possible < size ? '. Dimmed ones are less alike' : ''}`,
    };
    sync();
  } catch (error) { showProblem(error, stopped); }
};
