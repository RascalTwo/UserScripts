# Rewrite searches with a local model

Status: Accepted, 2026-12-30

## Context and Problem Statement

People know what they want but don't know how to ask D1 for it. When someone is on screen for half a video, naming them gives every one of those frames about 99%, so the best one can't be found. Saying what makes a frame good does work, but that's not obvious.

## Decision

An **Improve** button has a chat model in Ollama rewrite what was typed. It gets a short guide and a handful of examples as earlier answers, and it answers as JSON. When vague words such as "best" are still in the answer, it's asked once more. The new words go in the search box to be read and changed, and nothing is searched until Enter.

The model is a setting, because it's the largest one the grid uses and people already have their own. The usual one is Gemma 4 12B.

Measured on 27 hand-labeled frames of one person in a talk show, with an uncensored copy of that Gemma. 1 means every good frame ranks above every bad one, and 0.5 is chance:

| Vague requests for the best frame of that person | As typed | Improved |
|---|---|---|
| Six used while writing the guide | 0.57 | 0.88 |
| Six it was only tried on afterwards | 0.70 | 0.95 |

Two of the twelve stayed weak: one that was taken to mean the whole body, and one that already worked and got worse. The examples in the guide are made up and have nothing to do with the videos it was tested on. An earlier version had one close to a test request and scored 0.98 on that, which only showed that it can copy.

For finding things, the typed words already worked as well as the improved ones. That's why it's a button and not a step in every search.

The cost is another model to download, and about 8 GB of graphics memory while it's loaded.

## Alternatives Considered

- Improving every search by itself: no button, but it's slower and brings no gain for simple searches.
- A second box for what "best" means: clear, but D1 does just as well with everything in one sentence.
- Only explaining it in the README: free, but the people who need it are the ones who don't know what to look up.
- Asking D1 several fixed questions about faces, such as whether the eyes are open: about as good for people, and useless for anything else.

## More Information

[2026-12-29-search-frames-by-asking-d1-about-each-one.md](2026-12-29-search-frames-by-asking-d1-about-each-one.md) covers how the search itself works.
