# Run scene models only on request

Status: Accepted, 2026-12-29

## Context and Problem Statement

Choosing DINOv2 or EmbeddingGemma 2 for finding scenes made the grid run that model on every video it was opened on. Someone who likes better scenes but mostly opens the grid to look around was loading a model and using their graphics card or browser each time.

## Decision

Opening the grid always finds scenes by color. The setting only chooses which model the **Better scenes** button runs. Pressing it covers that one video: opening the grid again there keeps the result, or carries on if it was closed halfway, and the next video starts with colors again. With colors chosen, there is no button.

The cost is one more click per video for people who always want a model.

## Alternatives Considered

- Leaving it as it was, and switching the setting back and forth: works, but it's three clicks into a menu, and forgetting to switch back uses the graphics card again.
- A third setting for running the model by itself: suits everyone, but it's one more thing to explain, and nobody has asked for it.
- Starting the model when **Scene** is pressed: no extra button, but the color version is often good enough, and the scene would change while you look at it.

## More Information

[2026-12-28-offer-models-for-finding-scenes.md](2026-12-28-offer-models-for-finding-scenes.md) covers which models there are and why. This changes only when they run.
