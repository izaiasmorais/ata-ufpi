import type { MeetingCard } from '@/api/types.ts'
import { Progress } from '@/components/ui/progress.tsx'
import { STAGE_LABELS, formatElapsed, formatEta, progressOf, useSmoothPercent } from '@/features/meetings/progress.ts'
import { formatPercent } from '@/lib/format.ts'

export function MeetingProgressLine({ meeting }: { meeting: MeetingCard }) {
  const progress = progressOf(meeting)
  const percent = useSmoothPercent(progress.percent, meeting.id)
  const details = [
    STAGE_LABELS[progress.stage],
    progress.stage === 'queued' ? null : formatEta(progress.eta_seconds),
    progress.elapsed_seconds !== null ? `${formatElapsed(progress.elapsed_seconds)} decorrido` : null,
  ].filter(Boolean)

  return (
    <span className="flex flex-col gap-1 pt-1">
      <span className="flex items-center gap-2">
        <Progress value={percent} aria-label={`Progresso de ${meeting.title}`} className="h-1 max-w-72 flex-1" />
        <span className="w-9 text-right text-xs font-medium tabular-nums">{formatPercent(percent / 100)}</span>
      </span>
      <span className="truncate text-xs text-muted-foreground">{details.join(' · ')}</span>
    </span>
  )
}
