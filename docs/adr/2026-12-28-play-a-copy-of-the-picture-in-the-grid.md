# Play a copy of the picture in the grid

Status: Accepted, 2026-12-28

## Context and Problem Statement

The frame grid covers the whole page, and the video should stay visible and keep playing inside it. The video belongs to YouTube's player, which positions it, swaps ads into it and expects to find it in its own part of the page.

## Decision

The grid draws the playing video onto a canvas on every screen refresh. The real video stays where YouTube put it and keeps playing behind the grid, so sound and position need no handling.

The video still has to pause while the grid reads frames YouTube has no preview for, because reading them means moving that same video. It goes back to where it was and plays on afterwards.

The cost is that captions and YouTube's own controls aren't in the copy.

## Alternatives Considered

- Moving the video element into the grid: shows the real thing, but YouTube's player and this script both look for it inside the player, and YouTube sizes it with inline styles that would fight the grid.
- Showing the real player above the grid: keeps captions and controls, but an open modal dialog makes the rest of the page unclickable, and YouTube would have to be convinced to lay its player out at the grid's size.
- Playing the video's `captureStream()` in a second video element: needs a different call in Firefox, and does nothing the canvas doesn't.
- A second, hidden YouTube player to read frames from: the video would never have to pause, but it downloads the video twice and can start its own ads.
