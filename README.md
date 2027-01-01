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
- Type what you're looking for in the search box, such as "a red car" or "show me the one with the lighthouse", and press **Enter**. Matches show up as they're found, the surest and clearest first. Press **/** to get to the box and **Esc** to leave the results. [It needs Ollama](#finding-frames).
- Point at a frame and press **M**, or click the button in its corner, to find more like it. This needs Ollama too.
- Press **R** to go back to the whole video at the automatic spacing.
- Drag the corner of the video to resize it, or click it to pause.
- Point at a small frame to enlarge it.

Spacings marked ⚡ show instantly, because they use the preview images YouTube already has. Anything closer together has to be read from the video itself, about 10 frames a second at best. The video pauses while that happens. Until a frame is read, a striped grey stand-in takes its place.

Opening the grid finds scenes by color, which costs next to nothing. A model does it better, but only runs when you press **Better scenes**, and only for that video. The settings button, next to the X, chooses which one:

| Choice | How it compares frames | What it needs |
|---|---|---|
| Colors and layout | By their colors, instantly. There's no **Better scenes** button | Nothing |
| DINOv2 | By what's in them | A download of about 40 MB, once. It runs in your browser |
| EmbeddingGemma 2 | By what's in them | [Ollama](https://ollama.com) on your computer, and `ollama pull embeddinggemma-2:440m-q8_0-text-vision` |

The last two replace the color version when they're done. That takes from a few seconds to minutes for a long video, and a bar above the frames shows how far they are. Closing the grid pauses them. If one of them fails, the grid keeps using colors and tells you why.

### Finding frames

| You type | Good to know |
|---|---|
| `a red car` | Name what you'd see. It becomes "Is a red car visible in this picture?" |
| `show me the one with the lighthouse` | Works about as well |
| `is there a red car?` | Better not to ask a question, because the script already does |
| `a drummer with his eyes open and his face not covered` | For the best of many similar frames, say what makes one good. Just `a drummer` is an equal yes for all of them |

**Improve** does that last part for you. Type it your own way, such as "a good one of the drummer", and it rewrites your words into ones that work. You can change them before you press **Enter**, or press **Ctrl+Z** to get your own back. It uses a chat model in Ollama, which you choose in the settings. The usual one is `ollama pull gemma4:12b-it-q4_K_M` (about 8 GB).

The clock button next to the search box lists your last 15 searches. Click one to run it again, or star it to keep it for good. They stay in your userscript manager, where YouTube can't see them.

**Best moment** shows up after a search. The frames searched are seconds apart, so the best one is usually between them. This reads the frames around the top three from the video, which pauses meanwhile, and searches those the same way. Press it again to look closer still, or **Esc** to go back.

Above the results is exactly what D1 was asked, and each frame shows what it answered: "97% sure, 64% clear" means it's 97% sure the answer is yes, and rates the view 64 out of 100. Being sure counts most for the order. If the numbers are low or wrong frames score high, try other words.

Searching uses D1, a model that answers questions about pictures. It runs in [Ollama](https://ollama.com) on your computer, and you get it with `ollama pull d1:2b` (about 2 GB).

- It looks at the preview images YouTube already has and any frames the grid has read, so the video doesn't pause. What's only on screen between those is missed. Right-click a result to see the moments around it.
- With a part of the video chosen, it searches only that part.
- A 12-minute video takes about 4 seconds on an RTX 4070 Ti SUPER. Longer ones take longer, and so does sharing the graphics card with something else. Closing the grid pauses a search, and opening it again carries on.
- Ollama unloads the models a minute after the grid last used them. The next search then takes a few seconds longer to start.
- Some matches will be wrong, most of all when what you want isn't in the video. Frames D1 thinks are unlikely are dimmed.

Finding more like a frame compares whole pictures, so it finds the same person, place or kind of shot rather than one small thing. Its numbers aren't percentages: 1 is the same picture, and even unrelated frames often get 0.7, so the line above the results says what's typical for that video. It uses EmbeddingGemma 2, which you get with `ollama pull embeddinggemma-2:440m-q8_0-text-vision` (about 700 MB). If you have it, searches after the first on a video also check the most promising frames first, so matches show up sooner.

If Ollama runs somewhere else, put its address in the settings.

The script asks for permission to contact other addresses only so it can reach Ollama wherever you run it.

It doesn't open on live streams or during ads.

## Copy buttons

**YouTube copy frame** adds a **Copy to clipboard** button to paused videos and Shorts. **IMDb copy image** adds one to the photo viewer. They are separate scripts that work the same way.

YouTube frames are copied in the best quality the video has, whatever quality you're watching. That takes a few seconds to load for the first copy after a pause. If you play or move the video before it's ready, you get the frame in the quality you were watching.

**Ctrl+C** (⌘C on a Mac) does the same as the button. If you've selected text or are typing, it copies text as usual.

Copy as many images as you like. They reach the clipboard 1 second apart, so whatever you're collecting them with has time to pick each one up. If it needs longer, right-click the button and type how many seconds to wait. YouTube and IMDb each remember their own number.

Keep the page focused while it works, because browsers block clipboard writes from pages in the background. Firefox also wants a recent click or key press for each image, and the button tells you when.

## When something breaks

These depend on how YouTube and IMDb build their pages, so a redesign can break them. [Open an issue](https://github.com/RascalTwo/UserScripts/issues) with the script, your browser and the page you were on.

## Changing a script

The `.user.js` files at the top level are built for installing, because a userscript has to be a single file. So edit `src/` or `shared/` instead.

The frame grid is in parts, in `src/youtube-frame-grid/`, and `src/youtube-frame-grid.user.js` lists them in order. The build pastes them into one function, so they see each other's variables without importing anything. Everything it asks a model is in `prompts.js`.

When you're done, raise the `@version` of every script that behaves differently, run `node build.mjs`, and commit the result. [Why it's built this way](docs/adr/2026-12-27-build-shared-code-into-each-script.md).

## License

[MIT](LICENSE)
