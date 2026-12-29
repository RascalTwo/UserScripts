# Find scenes by comparing tiny pictures

Status: Accepted, 2026-12-28

## Context and Problem Statement

The frame grid should show where a video switches to something else, such as a commentator cutting to another person's clip, and which stretches show the same thing again. It has to work within a second of opening the grid, inside a userscript that people can read before they install it.

## Decision

Every frame is shrunk to 16 by 9 pixels, and two frames look alike when their colors differ by less than a fixed average amount. Frames join the first look they're close to. Looks that cover at least 2% of the video keep a color of their own, up to six, and everything else counts as one kind. A scene is a stretch of the same kind.

It starts from YouTube's own preview frames, so it needs no reading from the video. Frames read later for the grid join in, and choosing a scene reads a few more to find its exact ends.

The cost is that it only sees color and layout. It misses a switch between two similar shots, takes a big graphic for a new scene, and can't say what a scene shows. Cutaways shorter than the gap between preview frames are missed until closer frames are read.

## Alternatives Considered

- An image embedding model, which would know that two different angles show the same person: far better at meaning, but every visitor's browser would download and run a model, from a script with no dependencies.
- Comparing only neighbouring frames: simpler, but finds cuts without noticing when the same shot comes back, and that's what tells a cutaway from the main footage.
- Reading the whole video at one frame a second: catches short cutaways, but pauses the video for minutes.

## More Information

Models are offered as a choice in [2026-12-28-offer-models-for-finding-scenes.md](2026-12-28-offer-models-for-finding-scenes.md); this stays the default and the fallback.

The threshold was tuned by eye on a reaction video, a talking video and a recorded talk. Revisit the choice if videos that matter are mostly one kind of similar-looking shot.
