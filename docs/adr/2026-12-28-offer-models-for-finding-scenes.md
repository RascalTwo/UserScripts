# Offer models for finding scenes

Status: Accepted, 2026-12-28

## Context and Problem Statement

Comparing tiny pictures finds scenes instantly, but it splits one person into several scenes when the shot changes, and joins unrelated dark shots. On a reaction video labeled by hand it scored 0.81 out of 1 (pairwise F1), against 0.96 for DINOv2 and 0.95 for EmbeddingGemma 2. Both models cost something: a download, or a program on your own computer.

## Decision

The grid has a setting with three choices: tiny pictures, DINOv2 in the browser, and EmbeddingGemma 2 through Ollama at an address you give. Tiny pictures stay the default, show first, and take over when a model fails, so nobody downloads anything they didn't choose.

DINOv2 gets the whole frame at 98 pixels high instead of the usual 224 pixel square. That scored better and is several times faster, which matters because YouTube's rules forbid workers, so the model shares the page's thread with the video.

YouTube's rules also forbid loading code from other sites, but allow running code from text. So the model's runner, onnxruntime-web, is fetched as text at a fixed version and run with `eval`. Its files and the model are only accepted when they match the hashes in the script.

Ollama is reached with the userscript manager's own request function. The script therefore no longer runs with `@grant none`, and `@connect *` is there because people may run Ollama at any address.

The cost is that the cut-offs were tuned on that same video, and that DINOv2 holds the page up for a moment on every frame.

## Alternatives Considered

- MobileCLIP: half the size of DINOv2, but it scored 0.70, below the tiny pictures.
- Requesting Ollama from the page itself: needs no extra permission for the script, but browsers ask before a page may reach your computer, and Ollama would have to accept every script on YouTube.
- Loading the runner with `@require`: the normal way to add a library, but everyone would download it, and it then loads a second file that YouTube's rules block.
- Giving EmbeddingGemma 2 a task prefix with each picture: its authors say prefixes are for text only, and adding the clustering one lowered the score from 0.95 to 0.93.
- Running DINOv2 on the graphics card: wouldn't hold the page up, but doubles the download.

## More Information

[2026-12-28-find-scenes-by-comparing-tiny-pictures.md](2026-12-28-find-scenes-by-comparing-tiny-pictures.md) covers how frames are grouped into scenes. Raising the version of the runner or the model means updating its hash.
