import { useEffect, useRef, useState } from 'react'
import type { JobProgress, MeetingJob, MeetingStatus, ProgressStage, ProgressStep } from '@/api/types.ts'
import { formatClock, formatInteger } from '@/lib/format.ts'

export const STAGE_LABELS: Record<ProgressStage, string> = {
  queued: 'Na fila',
  preprocessing: 'Pré-processando',
  transcribing: 'Transcrevendo e diarizando',
  identifying_speakers: 'Identificando falantes',
  summarizing: 'Gerando resumo',
  done: 'Pronta',
  error: 'Erro',
}

export const STAGE_EXPLANATIONS: Record<ProgressStage, string> = {
  queued: 'O arquivo chegou e espera uma máquina com GPU ficar livre.',
  preprocessing: 'O áudio é extraído e convertido para mono, 16 kHz, o formato que os modelos esperam.',
  transcribing: 'O WhisperX escreve o que foi dito enquanto o pyannote separa quem fala, as duas coisas ao mesmo tempo.',
  identifying_speakers: 'O modelo de linguagem lê a conversa e procura os nomes que as pessoas dizem umas às outras.',
  summarizing: 'O modelo de linguagem escreve o resumo com decisões, posições e tarefas de cada pessoa.',
  done: 'Transcrição, falantes e resumo estão prontos.',
  error: 'O processamento parou nesta etapa.',
}

const STATUS_TO_STAGE: Record<MeetingStatus, ProgressStage> = {
  queued: 'queued',
  preprocessing: 'preprocessing',
  transcribing: 'transcribing',
  transcribed: 'identifying_speakers',
  identifying_speakers: 'identifying_speakers',
  summarizing: 'summarizing',
  done: 'done',
  error: 'error',
}

const FALLBACK_EXPECTED: Record<ProgressStage, number> = {
  queued: 10,
  preprocessing: 20,
  transcribing: 240,
  identifying_speakers: 40,
  summarizing: 30,
  done: 0,
  error: 0,
}

export function stageOf(status: MeetingStatus): ProgressStage {
  return STATUS_TO_STAGE[status]
}

export function fallbackProgress(job: Pick<MeetingJob, 'status' | 'with_llm'>): JobProgress {
  const stages: ProgressStage[] =
    job.with_llm === false
      ? ['queued', 'preprocessing', 'transcribing']
      : ['queued', 'preprocessing', 'transcribing', 'identifying_speakers', 'summarizing']
  const stage = stageOf(job.status)
  const activeIndex = stage === 'done' ? stages.length : stages.indexOf(stage)
  const steps: ProgressStep[] = stages.map((item, index) => ({
    stage: item,
    state: index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'pending',
    started_at: null,
    expected_seconds: FALLBACK_EXPECTED[item],
  }))
  const total = steps.reduce((sum, step) => sum + step.expected_seconds, 0) || 1
  const doneSeconds = steps.filter((step) => step.state === 'done').reduce((sum, step) => sum + step.expected_seconds, 0)
  return {
    percent: stage === 'done' ? 100 : Math.round((doneSeconds / total) * 100),
    stage,
    stage_elapsed_seconds: 0,
    eta_seconds: total - doneSeconds,
    elapsed_seconds: null,
    steps,
  }
}

export function progressOf(job: Pick<MeetingJob, 'status' | 'with_llm' | 'progress'>): JobProgress {
  return job.progress ?? fallbackProgress(job)
}

export function formatEta(seconds: number): string {
  if (seconds <= 45) {
    return 'menos de 1 min restante'
  }
  const minutes = Math.round(seconds / 60)
  return `cerca de ${formatInteger(minutes)} min ${minutes === 1 ? 'restante' : 'restantes'}`
}

export function formatExpected(seconds: number): string {
  if (seconds < 60) {
    return `cerca de ${formatInteger(Math.max(1, Math.round(seconds)))} s`
  }
  return `cerca de ${formatInteger(Math.round(seconds / 60))} min`
}

export function formatElapsed(seconds: number): string {
  return formatClock(seconds)
}

export function secondsSince(iso: string | null | undefined, now: number): number {
  if (!iso) {
    return 0
  }
  const started = Date.parse(iso)
  return Number.isFinite(started) ? Math.max(0, (now - started) / 1000) : 0
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function useSmoothPercent(target: number, key: string): number {
  const [state, setState] = useState({ key, value: target })
  const valueRef = useRef(target)
  const reduced = prefersReducedMotion()
  const shown = state.key === key ? state.value : target

  useEffect(() => {
    valueRef.current = shown
  })

  useEffect(() => {
    if (reduced) {
      return
    }
    const goal = Math.max(valueRef.current, Math.min(100, Math.max(0, target)))
    let frame = 0
    const step = () => {
      const current = valueRef.current
      const gap = goal - current
      const next = gap <= 0.1 ? goal : current + Math.max(0.05, gap * 0.06)
      valueRef.current = next
      setState({ key, value: next })
      if (next < goal) {
        frame = requestAnimationFrame(step)
      }
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, key, reduced])

  return reduced ? target : shown
}
