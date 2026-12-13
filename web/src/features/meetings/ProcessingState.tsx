import { CancelCircleIcon, CheckmarkCircle02Icon, CircleIcon, InformationCircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { MeetingJob, ProgressStep } from '@/api/types.ts'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert.tsx'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { Progress } from '@/components/ui/progress.tsx'
import { Separator } from '@/components/ui/separator.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'
import { STATUS_LABELS } from '@/features/meetings/meeting.ts'
import {
  STAGE_EXPLANATIONS,
  STAGE_LABELS,
  formatElapsed,
  formatEta,
  formatExpected,
  progressOf,
  secondsSince,
  useSmoothPercent,
} from '@/features/meetings/progress.ts'
import { useNow } from '@/hooks/useNow.ts'
import { formatBytes, formatDuration, formatPercent } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

const clockFormatter = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

function StepIcon({ step }: { step: ProgressStep }) {
  if (step.state === 'done') {
    return <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-5 text-success-text" />
  }
  if (step.state === 'active') {
    return <Spinner className="size-4 text-info-text" aria-hidden="true" />
  }
  if (step.state === 'error') {
    return <HugeiconsIcon icon={CancelCircleIcon} strokeWidth={2} className="size-5 text-danger-text" />
  }
  return <HugeiconsIcon icon={CircleIcon} strokeWidth={2} className="size-4 text-muted-foreground/50" />
}

function stepTiming(step: ProgressStep, now: number, fallbackElapsed: number): string {
  if (step.state === 'done') {
    return step.seconds !== undefined ? `concluída em ${formatElapsed(step.seconds)}` : 'concluída'
  }
  if (step.state === 'active') {
    const live = step.started_at ? secondsSince(step.started_at, now) : fallbackElapsed
    return `${formatElapsed(live)} de ${formatExpected(step.expected_seconds)}`
  }
  if (step.state === 'error') {
    return 'parou aqui'
  }
  return `previsto: ${formatExpected(step.expected_seconds)}`
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium tabular-nums">{value}</span>
    </div>
  )
}

export function ProcessingState({ job }: { job: MeetingJob }) {
  const progress = progressOf(job)
  const failed = job.status === 'error'
  const percent = useSmoothPercent(progress.percent, job.id)
  const now = useNow(1000, !failed)
  const createdAt = job.created_at ? Date.parse(job.created_at) : Number.NaN
  const finishedAt = job.finished_at ? Date.parse(job.finished_at) : Number.NaN
  const elapsed = Number.isFinite(createdAt)
    ? Math.max(0, ((Number.isFinite(finishedAt) ? finishedAt : now) - createdAt) / 1000)
    : (progress.elapsed_seconds ?? 0)
  const events = [...(job.events ?? [])].reverse()
  const activeStep = progress.steps.find((step) => step.state === 'active')

  return (
    <div className="flex flex-col gap-6">
      {failed && (
        <Alert variant="destructive">
          <AlertTitle>O processamento falhou</AlertTitle>
          <AlertDescription className="flex flex-col gap-1">
            {job.error && <span>Detalhe técnico: {job.error}</span>}
            <span>
              Confira se o arquivo toca normalmente no computador e envie de novo. Se o erro continuar, tente um arquivo
              menor ou em outro formato, como MP3 ou M4A.
            </span>
          </AlertDescription>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{failed ? 'Onde o processamento parou' : 'Processando a reunião'}</CardTitle>
          <CardDescription>
            {failed
              ? 'As etapas concluídas antes do erro aparecem marcadas.'
              : 'Pode sair desta página: o processamento continua e você recebe um aviso quando terminar.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-3" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <span className="flex items-baseline gap-3">
                <span className="text-4xl font-semibold tracking-tight tabular-nums">{formatPercent(percent / 100)}</span>
                <span className="text-sm font-medium">{STAGE_LABELS[progress.stage]}</span>
              </span>
            </div>
            <Progress
              value={percent}
              aria-label="Progresso do processamento"
              className={cn('h-2', failed && '*:data-[slot=progress-indicator]:bg-danger-text')}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Tempo restante" value={failed ? 'Interrompido' : formatEta(progress.eta_seconds)} />
            <Stat label="Decorrido" value={formatElapsed(elapsed)} />
            <Stat label="Duração do áudio" value={job.duration ? formatDuration(job.duration) : 'Após o pré-processamento'} />
            <Stat label="Tamanho do arquivo" value={job.size ? formatBytes(job.size) : 'Não informado'} />
          </div>

          {job.with_llm === false && (
            <Alert>
              <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
              <AlertTitle>Só transcrição, por enquanto</AlertTitle>
              <AlertDescription>
                Esta reunião foi enviada só para transcrever e separar quem fala. Os nomes dos falantes e o resumo são
                adicionados depois.
              </AlertDescription>
            </Alert>
          )}

          <ol className="flex flex-col">
            {progress.steps.map((step, index) => {
              const last = index === progress.steps.length - 1
              return (
                <li key={step.stage} className="flex gap-3">
                  <span className="flex flex-col items-center">
                    <span className="flex size-6 shrink-0 items-center justify-center">
                      <StepIcon step={step} />
                    </span>
                    {!last && (
                      <span className={cn('w-px flex-1', step.state === 'done' ? 'bg-success-text/40' : 'bg-border')} />
                    )}
                  </span>
                  <span className={cn('flex min-w-0 flex-1 flex-col gap-0.5', !last && 'pb-5')}>
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span
                        className={cn(
                          'text-sm font-medium',
                          step.state === 'pending' && 'text-muted-foreground',
                          step.state === 'error' && 'text-danger-text',
                        )}
                      >
                        {STAGE_LABELS[step.stage]}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {stepTiming(step, now, step === activeStep ? progress.stage_elapsed_seconds : 0)}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">{STAGE_EXPLANATIONS[step.stage]}</span>
                  </span>
                </li>
              )
            })}
          </ol>

          {events.length > 0 && (
            <>
              <Separator />
              <section className="flex flex-col gap-3" aria-label="Atividade">
                <h3 className="text-sm font-medium">Atividade</h3>
                <ul className="flex flex-col gap-2">
                  {events.map((event, index) => (
                    <li key={`${event.status}-${event.at}-${index}`} className="flex gap-3 text-xs">
                      <span className="w-16 shrink-0 text-muted-foreground tabular-nums">
                        {clockFormatter.format(new Date(event.at))}
                      </span>
                      <span>{STATUS_LABELS[event.status]}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
