# Rewrite searches with a local model

Status: Accepted, 2026-12-30

## Context and Problem Statement

People know what they want but don't know how to ask D1 for it. Searching a podcast for "a woman" gives every frame of her about 99%, so the best one can't be found. Saying what makes a frame good does work, but it took a long conversation to find that out.

## Decision

An **Improve** button has a chat model in Ollama rewrite what was typed. It gets a short guide and a handful of examples as earlier answers, and it answers as JSON. When vague words such as "best" are still in the answer, it's asked once more. The new words go in the search box to be read and changed, and nothing is searched until Enter.

The model is a setting, because it's the largest one the grid uses and people already have their own. The usual one is Gemma 4 12B.

Measured on 27 hand-labeled frames of one podcast guest, with an uncensored copy of that Gemma. 1 means every good frame ranks above every bad one, and 0.5 is chance:

| Typed | As typed | Improved |
|---|---|---|
| one frame that Poteto (the woman) is the most in frame, not blocked | 0.46 | 0.98 |
| the woman but like the most yes | 0.34 | 0.95 |
| whats the best frame of her in this podcast | 0.82 | 1.00 |

For finding things, such as "is there a yellow mug anywhere?", the typed words already worked as well as the improved ones. That's why it's a button and not a step in every search.

The cost is another model to download, and about 8 GB of graphics memory while it's loaded.

## Alternatives Considered

- Improving every search by itself: no button, but it's slower and brings no gain for simple searches.
- A second box for what "best" means: clear, but D1 does just as well with everything in one sentence.
- Only explaining it in the README: free, but the people who need it are the ones who don't know what to look up.
- Asking D1 several fixed questions about faces, such as whether the eyes are open: about as good for people, and useless for anything else.

## More Information

[2026-12-29-search-frames-by-asking-d1-about-each-one.md](2026-12-29-search-frames-by-asking-d1-about-each-one.md) covers how the search itself works.
