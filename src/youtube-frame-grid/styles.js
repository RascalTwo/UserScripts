const thumb = 'appearance: none; pointer-events: auto; box-sizing: border-box; width: 12px; height: 48px; border: 0; border-radius: 4px; background: #f1f1f1; cursor: ew-resize;';
const style = el('style', { textContent: `
  #yt-frame-grid { box-sizing: border-box; width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 12px 16px; border: 0; background: #0f0f0f; color: #f1f1f1; font: 14px Roboto, Arial, sans-serif; }
  #yt-frame-grid[open] { display: flex; flex-direction: column; gap: 8px; }
  #yt-frame-grid .bar, #yt-frame-grid .range { display: flex; align-items: center; gap: 16px; flex: none; }
  #yt-frame-grid .bar { gap: 8px; flex-wrap: wrap; }
  #yt-frame-grid .bar span, #yt-frame-grid .line { color: #bbb; }
  #yt-frame-grid .line { display: flex; flex: none; align-items: center; gap: 8px; height: 18px; white-space: nowrap; }
  #yt-frame-grid .status { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  #yt-frame-grid .found { color: #fff; }
  #yt-frame-grid .how { flex: none; color: #bbb; line-height: 18px; }
  #yt-frame-grid progress { width: 160px; height: 12px; accent-color: #3ea6ff; }
  #yt-frame-grid :is(progress:not([hidden]) + span, .status + span) { color: #fff; }
  #yt-frame-grid svg { display: block; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  #yt-frame-grid .pair, #yt-frame-grid .presets { display: flex; gap: 4px; }
  #yt-frame-grid .pair { gap: 0; border-radius: 8px; background: #272727; }
  #yt-frame-grid .bar button[aria-pressed=true] { background: #3ea6ff; color: #0f0f0f; }
  #yt-frame-grid .better:not([hidden]) { display: flex; align-items: center; gap: 6px; color: #8ecbff; }
  #yt-frame-grid .gap { flex: 1; }
  #yt-frame-grid .search { display: flex; gap: 4px; flex: 4 1 230px; max-width: 480px; margin-left: 8px; }
  #yt-frame-grid .search button:disabled { opacity: 0.5; cursor: default; }
  #yt-frame-grid input[type=search] { box-sizing: border-box; flex: 1; min-width: 0; padding: 6px 10px; text-overflow: ellipsis; border: 1px solid #555; border-radius: 8px; background: #1a1a1a; color-scheme: dark; }
  #yt-frame-grid button, #yt-frame-grid input { font: inherit; color: inherit; }
  #yt-frame-grid button { cursor: pointer; }
  #yt-frame-grid .bar button { padding: 7px 9px; border: 0; border-radius: 8px; background: #272727; }
  #yt-frame-grid input[type=number] { box-sizing: border-box; width: 52px; padding: 6px 4px; text-align: center; appearance: textfield; border: 1px solid #555; border-radius: 8px; background: #1a1a1a; }
  #yt-frame-grid input[type=number]::-webkit-inner-spin-button { display: none; }
  #yt-frame-grid output { min-width: 56px; text-align: center; font-variant-numeric: tabular-nums; }
  #yt-frame-grid .timeline { position: relative; flex: 1; height: 48px; margin: 0 6px; cursor: crosshair; touch-action: none; user-select: none; }
  #yt-frame-grid .strip { display: flex; height: 100%; overflow: hidden; border-radius: 4px; background: #222; }
  #yt-frame-grid .cell { position: relative; flex: 1; overflow: hidden; }
  #yt-frame-grid .outside { position: absolute; top: 0; bottom: 0; background: #000b; pointer-events: none; }
  #yt-frame-grid .tick { position: absolute; top: 0; bottom: 0; width: 2px; background: #3ddc84; pointer-events: none; }
  #yt-frame-grid .ribbon { position: absolute; left: 0; right: 0; bottom: calc(100% + 1px); height: 5px; pointer-events: none; }
  #yt-frame-grid .ribbon div { position: absolute; top: 0; bottom: 0; min-width: 2px; }
  #yt-frame-grid-past { position: fixed; inset: auto; box-sizing: border-box; width: 420px; max-width: calc(100vw - 32px); max-height: 60vh; overflow-y: auto; margin: 0; padding: 8px; border: 1px solid #555; border-radius: 12px; background: #212121; color: #f1f1f1; box-shadow: 0 4px 24px #000; }
  #yt-frame-grid-past p { margin: 8px; color: #bbb; }
  #yt-frame-grid-past div { display: flex; }
  #yt-frame-grid-past button { flex: none; padding: 8px; border: 0; border-radius: 8px; background: none; }
  #yt-frame-grid-past button:first-child { flex: 1; min-width: 0; text-align: left; overflow-wrap: anywhere; }
  #yt-frame-grid-past button:hover { background: #3a3a3a; }
  #yt-frame-grid-past [aria-pressed=true] { color: #f5c518; }
  #yt-frame-grid-past [aria-pressed=true] svg { fill: currentColor; }
  #yt-frame-grid-settings { position: fixed; inset: 56px 16px auto auto; box-sizing: border-box; width: 380px; margin: 0; padding: 16px; border: 1px solid #555; border-radius: 12px; background: #212121; color: #f1f1f1; box-shadow: 0 4px 24px #000; }
  #yt-frame-grid-settings p { margin: 4px 0 0; }
  #yt-frame-grid-settings label { display: flex; align-items: flex-start; gap: 10px; margin-top: 12px; cursor: pointer; }
  #yt-frame-grid-settings input[type=radio] { flex: none; width: 18px; height: 18px; margin: 0; accent-color: #3ea6ff; }
  #yt-frame-grid-settings small { display: block; margin-top: 2px; color: #bbb; font-size: 13px; }
  #yt-frame-grid-settings input:is([type=url], [type=text]) { box-sizing: border-box; width: 100%; margin-top: 8px; padding: 6px 8px; border: 1px solid #555; border-radius: 8px; background: #1a1a1a; }
  #yt-frame-grid-settings input[type=url] { margin-bottom: 12px; }
  #yt-frame-grid-settings .detector-status { margin: 12px 0; color: #bbb; overflow-wrap: anywhere; }
  #yt-frame-grid-settings .detector-status:empty { visibility: hidden; }
  #yt-frame-grid .scene { position: absolute; left: 0; right: 0; bottom: 0; height: min(5px, 15%); }
  #yt-frame-grid .tip { position: absolute; z-index: 1; top: calc(100% + 12px); max-width: 400px; padding: 3px 8px; border-radius: 4px; background: #333; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
  #yt-frame-grid .range:has(.tip:not([hidden])) + .line .status { visibility: hidden; }
  #yt-frame-grid .mover { position: absolute; top: 0; bottom: 0; cursor: grab; }
  #yt-frame-grid .mover:active { cursor: grabbing; }
  #yt-frame-grid .mover::after { content: ''; position: absolute; top: calc(100% + 1px); left: 50%; width: 100%; min-width: 40px; height: 9px; border-radius: 4px; background: #aaa; transform: translateX(-50%); }
  #yt-frame-grid .mover:is(:hover, :active)::after { background: #3ea6ff; }
  #yt-frame-grid .playhead { position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1px; background: #f5c518; pointer-events: none; }
  #yt-frame-grid input[type=range] { appearance: none; position: absolute; left: -6px; top: 0; width: calc(100% + 12px); height: 48px; margin: 0; background: none; pointer-events: none; }
  #yt-frame-grid input[type=range]::-webkit-slider-thumb { ${thumb} }
  #yt-frame-grid input[type=range]::-moz-range-thumb { ${thumb} }
  #yt-frame-grid input[type=range]::-moz-range-track { background: none; }
  #yt-frame-grid input[type=range]:focus-visible { outline: none; }
  #yt-frame-grid input[type=range]:focus-visible::-webkit-slider-thumb { background: #3ea6ff; }
  #yt-frame-grid input[type=range]:focus-visible::-moz-range-thumb { background: #3ea6ff; }
  #yt-frame-grid .grid { flex: 1; min-height: 0; display: grid; place-content: safe center; overflow-y: auto; user-select: none; }
  #yt-frame-grid .tile { position: relative; overflow: hidden; padding: 0; border: 0; border-radius: 4px; background: #222; }
  #yt-frame-grid img { position: absolute; max-width: none; pointer-events: none; }
  #yt-frame-grid .real { inset: 0; width: 100%; height: 100%; }
  #yt-frame-grid .tile time { position: absolute; right: 3px; bottom: 3px; padding: 0 0.3em; border-radius: 3px; background: #000b; color: #fff; font-size: var(--label); line-height: 1.2; }
  #yt-frame-grid .name { position: absolute; z-index: 1; left: 0; top: 0; box-sizing: border-box; max-width: 100%; padding: 0 0.4em; border-radius: 0 0 3px 0; background: #3ddc84; color: #0f0f0f; font-size: min(12px, var(--label)); line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #yt-frame-grid .name:hover { text-decoration: underline; }
  #yt-frame-grid .chapter::before { content: ''; position: absolute; z-index: 1; inset: 0 auto 0 0; width: 3px; background: #3ddc84; }
  #yt-frame-grid .tile::after { content: ''; position: absolute; inset: 0; border: 1px solid #fff3; border-radius: 4px; }
  #yt-frame-grid .waiting time { z-index: 1; }
  #yt-frame-grid .waiting img { opacity: 0.35; filter: grayscale(1); }
  #yt-frame-grid .waiting::after { border: 1px dashed #fffa; background: repeating-linear-gradient(135deg, #fff3 0 3px, #0000 3px 10px); }
  #yt-frame-grid .score { position: absolute; z-index: 1; left: 3px; top: 3px; padding: 0 0.3em; border-radius: 3px; background: #000b; color: #fff; font-size: var(--label); line-height: 1.2; white-space: nowrap; }
  #yt-frame-grid .small .tile .more { display: none; }
  #yt-frame-grid .zoom .score { left: 6px; top: 6px; padding: 2px 6px; background: #000d; font-size: 15px; }
  #yt-frame-grid .alike { position: absolute; z-index: 1; right: 3px; top: 3px; padding: 3px; border-radius: 4px; background: #000c; color: #fff; }
  #yt-frame-grid .alike:hover { background: #3ea6ff; color: #0f0f0f; }
  #yt-frame-grid .alike svg { width: 16px; height: 16px; }
  #yt-frame-grid :is(.tile:not(:hover, :focus-visible), .tiny .tile) .alike { display: none; }
  #yt-frame-grid .unlikely img { opacity: 0.35; }
  #yt-frame-grid .tiny .tile { border-radius: 1px; }
  #yt-frame-grid .unlabelled .tile :is(time, .name, .score) { display: none; }
  #yt-frame-grid .tiny .tile::after { border-width: 0; border-radius: 1px; }
  #yt-frame-grid .preview { position: relative; }
  #yt-frame-grid .screen { width: 100%; height: 100%; padding: 0; border: 0; border-radius: 4px; overflow: hidden; background: #000; }
  #yt-frame-grid canvas { display: block; width: 100%; height: 100%; object-fit: contain; }
  #yt-frame-grid .resizer { position: absolute; right: 0; bottom: 0; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 4px 0; background: linear-gradient(135deg, #0000 50%, #f1f1f1 50% 58%, #0000 58% 68%, #f1f1f1 68% 76%, #0000 76%) #000a; cursor: nwse-resize; touch-action: none; }
  #yt-frame-grid .choosing .tile:not(.chosen) { opacity: 0.3; }
  #yt-frame-grid .zoom { position: fixed; overflow: hidden; border: 2px solid #3ea6ff; border-radius: 8px; background: #222; box-shadow: 0 4px 24px #000; pointer-events: none; }
  #yt-frame-grid .zoom.waiting::after { content: ''; position: absolute; inset: 0; border: 0; }
  #yt-frame-grid .zoom .name { font-size: 15px; }
  #yt-frame-grid .zoom time { position: absolute; right: 6px; bottom: 6px; padding: 2px 6px; border-radius: 4px; background: #000d; font-size: 15px; }
  #yt-frame-grid .tile.now::after { border: 3px solid #f5c518; }
  #yt-frame-grid .tile:is(:hover, :focus-visible)::after { border: 3px solid #3ea6ff; }
  #yt-frame-grid :is(button, input[type=number], input[type=search]):focus-visible { outline: 2px solid #3ea6ff; }
` });
