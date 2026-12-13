import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  type CaptureOptions,
  type TabAudioState,
  isMissingDevice,
  isPermissionError,
  microphoneConstraints,
  rmsLevel,
  supportedMimeType,
} from '@/features/recording/recorder.ts'

export type RecorderPhase = 'idle' | 'starting' | 'recording' | 'paused' | 'stopping'

export interface RecordingResult {
  blob: Blob
  mimeType: string
}

interface Meter {
  analyser: AnalyserNode
  buffer: Uint8Array<ArrayBuffer>
}

interface Session {
  context: AudioContext
  recorder: MediaRecorder
  chunks: Blob[]
  streams: MediaStream[]
  mic: Meter
  tab: Meter | null
  frame: number
  accumulatedMs: number
  resumedAt: number | null
  mimeType: string
}

const METER_INTERVAL_MS = 80

function createMeter(context: AudioContext, stream: MediaStream, destination: MediaStreamAudioDestinationNode): Meter {
  const source = context.createMediaStreamSource(stream)
  const analyser = context.createAnalyser()
  analyser.fftSize = 1024
  source.connect(analyser)
  source.connect(destination)
  return { analyser, buffer: new Uint8Array(new ArrayBuffer(analyser.fftSize)) }
}

function elapsedOf(session: Session): number {
  return session.accumulatedMs + (session.resumedAt === null ? 0 : performance.now() - session.resumedAt)
}

async function requestMicrophone(microphoneId: string | null): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: microphoneConstraints(microphoneId), video: false })
  } catch (error) {
    if (isPermissionError(error)) {
      toast.error('Sem permissão para usar o microfone. Libere o acesso no ícone de cadeado da barra de endereço.')
    } else if (isMissingDevice(error)) {
      toast.error('Nenhum microfone encontrado. Conecte um microfone e tente de novo.')
    } else {
      toast.error('Não foi possível abrir o microfone.')
    }
    return null
  }
}

async function requestTabAudio(): Promise<{ stream: MediaStream | null; state: TabAudioState }> {
  try {
    const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
    for (const track of display.getVideoTracks()) {
      track.stop()
    }
    const audio = display.getAudioTracks()
    if (audio.length === 0) {
      toast.warning('A aba foi compartilhada sem áudio. A gravação segue só com o microfone.')
      return { stream: null, state: 'missing' }
    }
    return { stream: new MediaStream(audio), state: 'live' }
  } catch (error) {
    if (isPermissionError(error)) {
      toast.warning('Compartilhamento cancelado. A gravação segue só com o microfone.')
    } else {
      toast.error('Não foi possível capturar o áudio da aba. A gravação segue só com o microfone.')
    }
    return { stream: null, state: 'missing' }
  }
}

export function useRecorder() {
  const [phase, setPhase] = useState<RecorderPhase>('idle')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [levels, setLevels] = useState({ mic: 0, tab: 0 })
  const [tabState, setTabState] = useState<TabAudioState>('off')
  const sessionRef = useRef<Session | null>(null)

  const cleanup = useCallback(() => {
    const session = sessionRef.current
    if (!session) {
      return
    }
    sessionRef.current = null
    cancelAnimationFrame(session.frame)
    for (const stream of session.streams) {
      for (const track of stream.getTracks()) {
        track.onended = null
        track.stop()
      }
    }
    void session.context.close().catch(() => undefined)
    setLevels({ mic: 0, tab: 0 })
  }, [])

  useEffect(() => cleanup, [cleanup])

  const start = useCallback(async (options: CaptureOptions): Promise<boolean> => {
    if (sessionRef.current) {
      return false
    }
    setPhase('starting')
    const mic = await requestMicrophone(options.microphoneId)
    if (!mic) {
      setPhase('idle')
      return false
    }
    const tab = options.includeTabAudio ? await requestTabAudio() : { stream: null, state: 'off' as const }

    const context = new AudioContext()
    await context.resume()
    const destination = context.createMediaStreamDestination()
    const micMeter = createMeter(context, mic, destination)
    const tabMeter = tab.stream ? createMeter(context, tab.stream, destination) : null
    const mimeType = supportedMimeType()
    const recorder = new MediaRecorder(
      destination.stream,
      mimeType ? { mimeType, audioBitsPerSecond: 128_000 } : { audioBitsPerSecond: 128_000 },
    )
    const session: Session = {
      context,
      recorder,
      chunks: [],
      streams: [mic, ...(tab.stream ? [tab.stream] : []), destination.stream],
      mic: micMeter,
      tab: tabMeter,
      frame: 0,
      accumulatedMs: 0,
      resumedAt: performance.now(),
      mimeType: mimeType || recorder.mimeType,
    }
    sessionRef.current = session

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        session.chunks.push(event.data)
      }
    }
    for (const track of tab.stream?.getAudioTracks() ?? []) {
      track.onended = () => {
        session.tab = null
        setTabState('ended')
        toast.warning('O compartilhamento da aba terminou. A gravação continua só com o microfone.')
      }
    }
    for (const track of mic.getAudioTracks()) {
      track.onended = () => toast.error('O microfone foi desconectado. Verifique o dispositivo.')
    }

    let lastUpdate = 0
    const tick = (time: number) => {
      if (sessionRef.current !== session) {
        return
      }
      if (time - lastUpdate >= METER_INTERVAL_MS) {
        lastUpdate = time
        setLevels({
          mic: rmsLevel(session.mic.analyser, session.mic.buffer),
          tab: session.tab ? rmsLevel(session.tab.analyser, session.tab.buffer) : 0,
        })
        setElapsedMs(elapsedOf(session))
      }
      session.frame = requestAnimationFrame(tick)
    }

    recorder.start(1000)
    session.frame = requestAnimationFrame(tick)
    setTabState(tab.state)
    setElapsedMs(0)
    setPhase('recording')
    return true
  }, [])

  const pause = useCallback(() => {
    const session = sessionRef.current
    if (!session || session.recorder.state !== 'recording' || session.resumedAt === null) {
      return
    }
    session.recorder.pause()
    session.accumulatedMs += performance.now() - session.resumedAt
    session.resumedAt = null
    setElapsedMs(session.accumulatedMs)
    setPhase('paused')
  }, [])

  const resume = useCallback(() => {
    const session = sessionRef.current
    if (!session || session.recorder.state !== 'paused') {
      return
    }
    session.recorder.resume()
    session.resumedAt = performance.now()
    setPhase('recording')
  }, [])

  const stop = useCallback(async (): Promise<RecordingResult | null> => {
    const session = sessionRef.current
    if (!session) {
      return null
    }
    setPhase('stopping')
    if (session.recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        session.recorder.addEventListener('stop', () => resolve(), { once: true })
        session.recorder.stop()
      })
    }
    const mimeType = session.recorder.mimeType || session.mimeType || 'audio/webm'
    const blob = new Blob(session.chunks, { type: mimeType })
    cleanup()
    setPhase('idle')
    return blob.size > 0 ? { blob, mimeType } : null
  }, [cleanup])

  const discard = useCallback(() => {
    const session = sessionRef.current
    if (session && session.recorder.state !== 'inactive') {
      session.recorder.stop()
    }
    cleanup()
    setElapsedMs(0)
    setTabState('off')
    setPhase('idle')
  }, [cleanup])

  return { phase, elapsedMs, levels, tabState, start, pause, resume, stop, discard }
}
