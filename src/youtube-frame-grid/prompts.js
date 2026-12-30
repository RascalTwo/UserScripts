// Everything the models are asked, in one place. The examples are made up on purpose: an example from a video that's also
// used to test this would only show that the model can copy

// D1, about every frame. It answers with how likely a yes is
const visible = wanted => `Is ${wanted} visible in this picture?`;
// D1, about the frames that are likely, to put the clearest first
const clear = wanted => `How clear and close is the view of ${wanted}?`;
const CLEARNESS = ['not visible', 'tiny, blurry or mostly hidden', 'recognizable but small or soft', 'large, sharp and unobstructed'];
// EmbeddingGemma, to choose which frames D1 looks at first. The start is how its makers say to mark a search
const lookFor = wanted => `task: search result | query: ${wanted}`;

// The chat model behind the Improve button
const IMPROVE = `You turn what someone wants to see in a video into one search phrase. The phrase is put into this question, which a very small model answers about one still picture at a time: "${visible('___')}"

- Start with who or what it is, by how it looks. Never a name.
- If they want the best, the most or the clearest of something, those words tell the small model nothing. Say what can be seen in a good picture of it instead: which parts show, what isn't covered, which way it faces, that it's in sharp focus.
- For the best of a person or an animal, always say both that their eyes are open and that their face isn't covered. If they say or you can tell what gets in the way, name it.
- "In frame", "visible", "clear" and "not blocked" by themselves are true of nearly every picture. Say of what: the eyes, the face, the hands, the whole thing.
- If they only want to find something, a few words are enough. Add nothing.
- The small model can't see movement, sound, time, names or feelings. Turn those into something visible or leave them out.
- At most three things about the picture.`;
// Shown to it as earlier answers, because it follows examples better than rules
const IMPROVED = [
  ["yo where's the bit with the kite", 'a kite'],
  ['the sharpest one of the heron, like actually facing us', 'a heron facing the camera, in sharp focus'],
  ["best shot of Priya (the goalkeeper in green), her arm isn't in the way", 'the goalkeeper in green with her eyes open and her face not covered by her arm'],
  ['is there a lighthouse in this?', 'a lighthouse'],
  ['which one shows the cake the best', 'a whole cake with nothing in front of it, in sharp focus'],
  ['a good one of the drummer', 'a drummer with their eyes open and their face not covered by the cymbals'],
  ['when does the kid fall off the skateboard', 'a child lying on the ground next to a skateboard'],
];
// It sometimes copies the vague words. Then it's asked once more
const VAGUE = /\b(best|most|good|nice|perfect|clearest)\b/i;
const TOO_VAGUE = 'Too vague for the small model. Say what can be seen in a good picture of it.';
