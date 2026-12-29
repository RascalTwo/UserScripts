# UserScripts

Small userscripts for YouTube and IMDb. Each one works on its own.

| Script | What it does | |
|---|---|---|
| [YouTube keys](#youtube-keys) | The keys you use on normal videos, on Shorts too | [Install](https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-keys.user.js) |
| [YouTube frame grid](#youtube-frame-grid) | Press G to see a whole video as a grid of frames | [Install](https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-frame-grid.user.js) |
| [YouTube copy frame](#copy-buttons) | Copy the paused frame with a button or Ctrl+C | [Install](https://raw.githubusercontent.com/RascalTwo/UserScripts/main/youtube-copy-frame.user.js) |
| [IMDb copy image](#copy-buttons) | Copy photos with a button or Ctrl+C | [Install](https://raw.githubusercontent.com/RascalTwo/UserScripts/main/imdb-copy-image.user.js) |

You need a userscript manager first, such as [Tampermonkey](https://www.tampermonkey.net/). Then click **Install**.

## YouTube keys

| Key | Action | Where |
|---|---|---|
| Shift+← / Shift+→ | Back / forward 1 second | Videos and Shorts |
| Space or K | Play / pause | Shorts |
| ← / → | Back / forward 5 seconds | Shorts |
| J / L | Back / forward 10 seconds | Shorts |
| , / . | Back / forward one frame | Shorts |

YouTube handles some of these on Shorts by itself now. The script covers the whole set so they act the same everywhere.

## YouTube frame grid

Press **G** on a video or Short. The video keeps playing in the middle of the grid. Click a frame to jump to it, or press **G** or **Esc** to close the grid and keep watching.

- Press **Shift+G** for just 1 minute either side of where you are, **Ctrl+G** for 5 minutes or **Alt+G** for 10. They work while the grid is open too.
- Choose how many seconds apart the frames are, or how many you want.
- Drag from one frame to another, or across the timeline, to look at only that part. **All** goes back.
- Drag the chosen part of the timeline, or the tab under it, to slide it along.
- Right-click a frame to see every second around it, up to the frames on either side. Right-click again or press **Esc** to go back.
- On videos with chapters, green marks show where each one starts. Click a chapter's name to go there. Press **C** to see only the chapter you're in, then **←** and **→** for the others.
- Colored bars show where a video cuts to something else, such as clips in a reaction video. The same color means a similar picture, grey is for one-offs, and what's on screen most has no bar. Press **S** to see only the scene you're in, then **←** and **→** for the others. It's sometimes wrong, and it misses very short cuts.
- Press **R** to go back to the whole video at the automatic spacing.
- Drag the corner of the video to resize it, or click it to pause.
- Point at a small frame to enlarge it.

Spacings marked ⚡ show instantly, because they use the preview images YouTube already has. Anything closer together has to be read from the video itself, about 10 frames a second at best. The video pauses while that happens. Until a frame is read, a striped grey stand-in takes its place.

The settings button, next to the X, chooses how scenes are found:

| Choice | How it compares frames | What it needs |
|---|---|---|
| Colors and layout | By their colors, instantly | Nothing |
| DINOv2 | By what's in them | A download of about 40 MB, once. It runs in your browser |
| EmbeddingGemma 2 | By what's in them | [Ollama](https://ollama.com) on your computer, and `ollama pull embeddinggemma-2:440m-q8_0-text-vision` |

The last two show the color version first and replace it when they're done. That takes from a few seconds to minutes for a long video, and a bar above the frames shows how far they are. If one of them fails, the grid keeps using colors and tells you why.

The script asks for permission to contact other addresses only so it can reach Ollama wherever you run it.

It doesn't open on live streams or during ads.

## Copy buttons

**YouTube copy frame** adds a **Copy to clipboard** button to paused videos and Shorts. **IMDb copy image** adds one to the photo viewer. They are separate scripts that work the same way.

YouTube frames are copied in the best quality the video has, whatever quality you're watching. That takes a few seconds to load for the first copy after a pause. If you play or move the video before it's ready, you get the frame in the quality you were watching.

**Ctrl+C** (⌘C on a Mac) does the same as the button. If you've selected text or are typing, it copies text as usual.

Copy as many images as you like. They reach the clipboard 5 seconds apart, so whatever you're collecting them with has time to pick each one up.

Keep the page focused while it works, because browsers block clipboard writes from pages in the background. Firefox also wants a recent click or key press for each image, and the button tells you when.

## When something breaks

These depend on how YouTube and IMDb build their pages, so a redesign can break them. [Open an issue](https://github.com/RascalTwo/UserScripts/issues) with the script, your browser and the page you were on.

## Changing a script

The `.user.js` files at the top level are generated, so edit `src/` or `shared/` instead. Raise the `@version` of every script you changed, run `node build.mjs`, and commit the result. [Why it's built this way](docs/adr/2026-12-27-build-shared-code-into-each-script.md).

## License

[MIT](LICENSE)
