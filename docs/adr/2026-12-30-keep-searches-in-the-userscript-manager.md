# Keep searches in the userscript manager

Status: Accepted, 2026-12-30

## Context and Problem Statement

Good searches take some effort to word, so the grid remembers the last 15 and keeps the starred ones. The grid's settings are in the page's `localStorage`, which YouTube's own code can read. What someone looked for in a video is more personal than how many frames they show.

## Decision

Searches are kept with the userscript manager's `GM_setValue`, which only this script can read. Settings stay in `localStorage`.

The cost is two more permissions in the script's header, and data in two places.

## Alternatives Considered

- `localStorage`, like the settings: nothing new, but YouTube could read every search, and clearing its site data would delete the saved ones.
- Moving the settings over too: one place for everything, but everyone's current settings would need carrying over for no gain.
- The browser's own suggestions for the search box: no code, but there's no way to save one, and they only show while typing.
