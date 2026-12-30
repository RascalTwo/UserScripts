// Through the userscript manager, because Ollama refuses web pages and browsers ask before a page may reach your computer
const askOllama = async (path, body) => {
  const address = settings.ollama.replace(/\/+$/, '');
  const { status, responseText } = await new Promise((resolve, reject) => GM_xmlhttpRequest({
    method: 'POST', url: address + path, headers: { 'Content-Type': 'application/json' }, timeout: 120000,
    data: JSON.stringify({ ...body, keep_alive: '1m' }), // Ollama's usual 5 minutes would hold graphics memory long after the grid is closed
    onload: resolve, onerror: () => reject(new Error(`Can't reach Ollama at ${address}`)), ontimeout: () => reject(new Error('Ollama took too long')),
  }));
  if (status === 404) throw new Error(`Ollama doesn't have the model yet. Run: ollama pull ${body.model}`);
  if (status !== 200) throw new Error(`Ollama answered ${status}: ${responseText.slice(0, 200)}`);
  return JSON.parse(responseText);
};

// Each turns pictures into lists of numbers that are close together when the pictures show similar things
const describe = {
  ollama: async pictures => (await askOllama('/api/embed', { model: OLLAMA_MODEL, input: pictures.map(picture => ({ image: toJpeg(picture) })) })).embeddings,
  dinov2: async ([picture]) => {
    const { ort, session } = await loadDino();
    // The whole frame at a small size did better than the usual cropped square, and is faster
    const shape = picture[3] / picture[4];
    const [width, height] = [Math.max(1, shape), Math.max(1, 1 / shape)].map(side => Math.round(98 * side / 14) * 14);
    const { data } = draw(picture, width, height).getImageData(0, 0, width, height);
    const input = new Float32Array(3 * width * height);
    const [mean, spread] = [[0.485, 0.456, 0.406], [0.229, 0.224, 0.225]]; // what it was trained with
    for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) input[c * width * height + i] = (data[i * 4 + c] / 255 - mean[c]) / spread[c];
    const output = await session.run({ pixel_values: new ort.Tensor('float32', input, [1, 3, height, width]) });
    const vector = output.last_hidden_state.data.slice(0, 384);
    const length = Math.hypot(...vector);
    await new Promise(resolve => setTimeout(resolve, 20)); // it can't run beside the page, so let the video draw in between
    return [vector.map(value => value / length)];
  },
};

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const DINO = 'https://huggingface.co/onnx-community/dinov2-small/resolve/8b1f705a3a7f6f062f6bdd21986c1583d3ef105d/onnx/model_quantized.onnx';
// Kept in the browser, and only accepted if it's exactly the file this script was tested with
const download = async (url, integrity) => {
  const cache = await caches.open('yt-frame-grid').catch(() => null); // not in every private window
  const kept = await cache?.match(url);
  if (kept) return kept;
  const response = await fetch(url, { integrity });
  if (!response.ok) throw new Error(`Couldn't download DINOv2: ${response.status}`);
  await cache?.put(url, response.clone()).catch(() => {}); // no room, so it downloads again next time
  return response;
};
let dino;
const loadDino = () => {
  dino ??= (async () => {
    showProgress('Getting DINOv2 ready. The first time, it downloads about 40 MB');
    const [code, wasmBinary, model] = await Promise.all([
      download(`${ORT}ort.wasm.bundle.min.mjs`, 'sha384-6BIdAwCg9wGA2hDYLN3zCVAyr+OTK4s2qFUOqXyyOMHOmbTE+W9CyVIpApOKhHN8').then(file => file.text()),
      download(`${ORT}ort-wasm-simd-threaded.wasm`, 'sha384-bQJgW/bZhNOlc9KU45Zu0dyd0EFfNpkOZjfHyH/90dkZQSBBGkFTsAJaabSyYA4Z').then(file => file.arrayBuffer()),
      download(DINO, 'sha384-QbA05uXPVPvWf4P3OARNCqBo7OB22Wbu8WMDJHZgOmMVr+VDTOGa2fvU2S0FrEyq').then(file => file.arrayBuffer()),
    ]);
    // YouTube's rules let a page run code from text, but not load it from another site. So turn the module into a function
    const body = `(() => {${code
      .replace(/import\.meta\.url/g, JSON.stringify(ORT))
      .replace(/export\s*\{([^}]*)\};?/, (_, names) => `return {${names.split(',').map(name => name.trim().split(/\s+as\s+/)).map(([from, to = from]) => `${to}: ${from}`).join()}};`)
      .replace(/\/\/# sourceMappingURL.*/, '')}})()`;
    const ort = (0, eval)(window.trustedTypes ? trustedTypes.createPolicy('yt-frame-grid', { createScript: text => text }).createScript(body) : body);
    Object.assign(ort.env.wasm, { numThreads: 1, wasmBinary });
    return { ort, session: await ort.InferenceSession.create(model) };
  })();
  dino.catch(() => { dino = null; }); // so choosing it again tries again
  return dino;
};
