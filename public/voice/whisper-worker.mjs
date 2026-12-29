// Hindi speech to text on this device. Requests fetch only the public model and runtime; audio is never sent.
const MODEL = 'onnx-community/whisper-base' // Apache-2.0
const REVISION = '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c'
let loading
async function load() {
  const lib = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/dist/transformers.min.js')
  lib.env.allowLocalModels = false
  lib.env.backends.onnx.wasm.numThreads = 1
  const files = new Map()
  return lib.pipeline('automatic-speech-recognition', MODEL, {
    device: 'wasm', dtype: 'q8', revision: REVISION,
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.total) return
      files.set(p.file, [p.loaded, p.total])
      let done = 0, total = 0
      for (const [a, b] of files.values()) { done += a; total += b }
      self.postMessage({ progress: Math.round((done / total) * 100) })
    },
  })
}
self.onmessage = async ({ data }) => {
  try {
    const transcribe = await (loading ??= load().catch((e) => { loading = null; throw e }))
    if (!data.audio) return self.postMessage({ id: data.id, ready: true })
    const out = await transcribe(data.audio, { language: 'hindi', task: 'transcribe', max_new_tokens: 120 })
    self.postMessage({ id: data.id, text: String(out.text ?? '').trim() })
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e?.message ?? e) })
  }
}
