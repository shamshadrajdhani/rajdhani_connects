'use client'

/**
 * Speech engines share one small contract, so another one can be added without touching any screen.
 *  - browser: the phone or browser's own recognition. It may send audio to that company's service.
 *  - device:  Whisper (Apache-2.0) running inside this browser. Audio stays on the device.
 */
export type VoiceEngineId = 'browser' | 'device'

export interface VoiceSessionEvents {
  onInterim: (text: string) => void
  onFinal: (text: string) => void
  onError: (code: string) => void
  /** Text shown while the engine works after the microphone has closed. */
  onStatus: (text: string) => void
  onEnd: () => void
}

export interface VoiceSession {
  /** Finish listening and use what was said. */
  stop: () => void
  /** Drop everything. */
  abort: () => void
}

export interface VoiceEngine {
  id: VoiceEngineId
  supported: () => boolean
  start: (events: VoiceSessionEvents) => VoiceSession
}

const ENGINE_KEY = 'rc_voice_engine'

interface RecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
}

function recognitionCtor(): (new () => RecognitionLike) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const browserEngine: VoiceEngine = {
  id: 'browser',
  supported: () => Boolean(recognitionCtor()),
  start(events) {
    const Ctor = recognitionCtor()
    if (!Ctor) throw new Error('unsupported')
    const recognition = new Ctor()
    recognition.lang = 'hi-IN'
    recognition.continuous = false
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    recognition.onresult = (event) => {
      let finalText = ''
      let interimText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0]?.transcript ?? ''
        if (event.results[i].isFinal) finalText += text
        else interimText += text
      }
      if (interimText) events.onInterim(interimText)
      if (finalText.trim()) events.onFinal(finalText.trim())
    }
    recognition.onerror = (event) => events.onError(event.error ?? 'unknown')
    recognition.onend = events.onEnd
    recognition.start()
    return {
      stop: () => recognition.stop(),
      abort: () => {
        recognition.onresult = recognition.onerror = recognition.onend = null
        recognition.abort()
      },
    }
  },
}

let worker: Worker | null = null
let nextId = 0

function askWorker(audio: Float32Array | null, onProgress: (percent: number) => void): Promise<string> {
  worker ??= new Worker('/voice/whisper-worker.mjs', { type: 'module' })
  const current = worker
  const id = ++nextId
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      current.removeEventListener('message', onMessage)
      current.removeEventListener('error', onFail)
    }
    const onFail = () => {
      cleanup()
      current.terminate()
      if (worker === current) worker = null
      reject(new Error('engine'))
    }
    const onMessage = ({ data }: MessageEvent) => {
      if (typeof data.progress === 'number') return onProgress(data.progress)
      if (data.id !== id) return
      cleanup()
      if (data.error) reject(new Error(data.error))
      else resolve(data.text ?? '')
    }
    current.addEventListener('message', onMessage)
    current.addEventListener('error', onFail)
    current.postMessage({ id, audio }, audio ? [audio.buffer] : [])
  })
}

/** Downloads the model once (about 77 MB); the browser then keeps it for offline use. */
export const prepareDeviceEngine = (onProgress: (percent: number) => void) => askWorker(null, onProgress)

const MAX_SECONDS = 15
const SILENCE_MS = 1400

const deviceEngine: VoiceEngine = {
  id: 'device',
  supported: () => typeof window !== 'undefined' && typeof Worker !== 'undefined' && typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia),
  start(events) {
    let cancelled = false
    let stopRequested = false
    let release: ((keep: boolean) => void) | null = null
    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
        const context = new AudioContext()
        const closeMic = () => {
          stream.getTracks().forEach((t) => t.stop())
          void context.close()
        }
        if (cancelled || stopRequested) {
          closeMic()
          if (!cancelled) events.onEnd()
          return
        }
        const chunks: Blob[] = []
        const recorder = new MediaRecorder(stream)
        const analyser = context.createAnalyser()
        context.createMediaStreamSource(stream).connect(analyser)
        const levels = new Float32Array(analyser.fftSize)
        const started = performance.now()
        let spoke = false
        let lastLoud = started
        const timer = window.setInterval(() => {
          analyser.getFloatTimeDomainData(levels)
          const loud = Math.sqrt(levels.reduce((sum, v) => sum + v * v, 0) / levels.length) > 0.015
          const now = performance.now()
          if (loud) {
            spoke = true
            lastLoud = now
          }
          const quietFor = now - lastLoud
          if ((spoke && quietFor > SILENCE_MS) || (!spoke && quietFor > 6000) || now - started > MAX_SECONDS * 1000) release?.(true)
        }, 100)
        recorder.ondataavailable = (e) => chunks.push(e.data)
        recorder.onstop = async () => {
          try {
            if (cancelled) return
            if (!spoke) return events.onError('no-speech')
            events.onStatus('समझ रहे हैं…')
            // Decoded in memory at the 16 kHz Whisper expects. Nothing is written to disk.
            const decoder = new OfflineAudioContext(1, 1, 16000)
            const audio = (await decoder.decodeAudioData(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer())).getChannelData(0).slice()
            const text = await askWorker(audio, (p) => events.onStatus(`आवाज़ का सामान आ रहा है ${p}%`))
            if (cancelled) return
            if (text) events.onFinal(text)
            else events.onError('no-speech')
          } catch {
            if (!cancelled) events.onError('engine')
          } finally {
            chunks.length = 0
            if (!cancelled) events.onEnd()
          }
        }
        release = (keep) => {
          release = null
          window.clearInterval(timer)
          if (!keep) cancelled = true
          if (recorder.state !== 'inactive') recorder.stop()
          closeMic()
        }
        recorder.start()
      } catch (error) {
        if (cancelled) return
        const name = (error as DOMException)?.name
        events.onError(name === 'NotAllowedError' ? 'not-allowed' : name === 'NotFoundError' ? 'audio-capture' : 'engine')
        events.onEnd()
      }
    })()
    return {
      stop: () => {
        stopRequested = true
        release?.(true)
      },
      abort: () => {
        cancelled = true
        release?.(false)
      },
    }
  },
}

const ENGINES: Record<VoiceEngineId, VoiceEngine> = { browser: browserEngine, device: deviceEngine }

export function getVoiceEnginePreference(): VoiceEngineId {
  try {
    return localStorage.getItem(ENGINE_KEY) === 'device' ? 'device' : 'browser'
  } catch {
    return 'browser'
  }
}

export function setVoiceEnginePreference(id: VoiceEngineId) {
  try {
    localStorage.setItem(ENGINE_KEY, id)
  } catch {}
}

/**
 * The chosen engine. Someone who chose on-device speech is never switched to a service that may send
 * audio away; only the default choice falls back, and that way round is the private one.
 */
export function activeVoiceEngine(): VoiceEngine | null {
  const preferred = ENGINES[getVoiceEnginePreference()]
  if (preferred.supported()) return preferred
  return preferred.id === 'browser' && deviceEngine.supported() ? deviceEngine : null
}
