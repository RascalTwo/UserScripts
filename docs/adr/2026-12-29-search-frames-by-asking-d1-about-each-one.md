# Search frames by asking D1 about each one

Status: Accepted, 2026-12-29

## Context and Problem Statement

People should be able to describe a moment in the frame grid and get the frames that show it, clearest first. The grid can already turn frames into embeddings with EmbeddingGemma 2 in Ollama, and comparing those with an embedded description is the usual way to search pictures. It has to find small things too, such as a mug on a desk.

## Decision

The grid asks D1, a model in Ollama that gives a probability for a yes or no question, whether each preview frame shows what was described. It then asks how clear the view is, only for the frames that are at least 50% likely. Those are sorted by the match to the fourth power times the clearness, so being unsure costs much more than being unclear. The next best frames follow, dimmed, up to 24 in all. Matches show as they're found, but the grid holds still while the mouse moves over it, so a frame can't change just before a click.

EmbeddingGemma 2 only decides which frames D1 looks at first, and only once it has described them all, which happens after the first search. D1 still looks at every frame, so nothing is lost. It's optional: without it, D1 goes from start to end. Finding frames like a chosen one uses EmbeddingGemma 2 alone, because comparing pictures is what it's good at.

It was tested with 12 searches on Tears of Steel, one frame every 5 seconds, labeled by hand before any model ran. The score is mean average precision, where 1 is perfect:

| Method, on frames 320 pixels wide | Score | Right frame first |
|---|---|---|
| EmbeddingGemma 2 | 0.73 | 11 of 12 |
| EmbeddingGemma 2, then D1 on the best 30 | 0.81 | 11 of 12 |
| D1 on every frame | 0.93 | 12 of 12 |

D1 took about 23 ms a frame, against 20 for an embedding. That's why the first search doesn't wait for embeddings. Going from start to end, D1 looked at 39 frames on average before the first right one. In EmbeddingGemma's order it was 2.

The cost is that every search looks at every frame again, so it takes minutes on a video many hours long. D1 also can't be trusted to say something isn't there: "a wristwatch" got several matches in a film where none was seen. That's why the grid says "possible" matches.

## Alternatives Considered

- EmbeddingGemma 2 alone: searches after the first are instant, but it ranked the first loudspeaker 17th and can't tell which view is clearest.
- EmbeddingGemma 2 to pick frames for D1: scales better to long videos, but D1 never sees what the embedding missed. With 30 of the 147 frames it missed 17 of 54 right ones, and with 100 it still missed 5.
- Blending both scores: never better than D1 alone, at any weight tried.
- Sorting possible matches by clearness alone: put 8 wrong frames in 37 top places instead of 4, because clear pictures of something else came first.
- Reading closer frames from the video before searching: catches brief moments, but pauses the video for minutes. Choosing a closer spacing first does this already.
- Merging this with a tool that picks the best frame from a video file: that one decodes files at full size with ffmpeg, which a userscript can't do.

## More Information

[2026-12-28-offer-models-for-finding-scenes.md](2026-12-28-offer-models-for-finding-scenes.md) covers how the script reaches Ollama. Revisit picking frames with embeddings first if searching long videos becomes common.
