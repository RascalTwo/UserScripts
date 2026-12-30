# Look closer around the best matches

Status: Accepted, 2026-12-30

## Context and Problem Statement

Searches look at YouTube's preview frames, which are up to 10 seconds apart and 320 pixels wide. The best frame of a person is usually between two of them. Reading the whole video closely would pause it for minutes.

## Decision

After a search, **Best moment** reads the frames around the top three matches from the video and runs the same search on those. It uses the same spacing as looking closer with a right-click, and pressing it again goes finer. The video pauses meanwhile, so it only happens when asked.

The frames keep the 480 pixels the grid already saves. With the right words, D1 told good frames from bad ones as well at preview size (0.97) as in full 1280 pixel frames (0.97), so bigger ones would only cost time and memory.

## Alternatives Considered

- Reading closer frames in every search: better results without a button, but it pauses the video each time.
- Zooming in on the person first: scored 0.99 instead of 0.97, but needs another model to find where they are.
- Going to the single best frame right away: quicker, but D1 is sometimes wrong, so people should get to choose.

## More Information

[2026-12-29-search-frames-by-asking-d1-about-each-one.md](2026-12-29-search-frames-by-asking-d1-about-each-one.md) covers how matches are found and sorted.
