import { Link } from 'react-router'
import type { MeetingCard } from '@/api/types.ts'
import { Progress } from '@/components/ui/progress.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'
import { STAGE_LABELS, formatElapsed, formatEta, progressOf, useSmoothPercent } from '@/features/meetings/progress.ts'
import { formatPercent } from '@/lib/format.ts'
import { meetingPath } from '@/lib/paths.ts'
import { cn } from '@/lib/utils.ts'

function ActiveMeeting({ meeting }: { meeting: MeetingCard }) {
  const progress = progressOf(meeting)
  const percent = useSmoothPercent(progress.percent, meeting.id)
  const failed = meeting.status === 'error'

  return (
    <Link
      to={meetingPath(meeting.id)}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 truncate text-sm font-medium">{meeting.title}</span>
        <span className="shrink-0 text-2xl font-semibold tracking-tight tabular-nums">{formatPercent(percent / 100)}</span>
      </span>
      <Progress
        value={percent}
        aria-label={`Progresso de ${meeting.title}`}
        className={cn('h-1.5', failed && '*:data-[slot=progress-indicator]:bg-danger-text')}
      />
      <span className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          {!failed && <Spinner className="size-3.5 shrink-0 text-info-text" aria-hidden="true" />}
          <span className="truncate">{STAGE_LABELS[progress.stage]}</span>
        </span>
        <span className="shrink-0 tabular-nums">
          {progress.stage === 'queued'
            ? 'aguardando'
            : `${formatEta(progress.eta_seconds)}${progress.elapsed_seconds !== null ? ` · ${formatElapsed(progress.elapsed_seconds)}` : ''}`}
        </span>
      </span>
    </Link>
  )
}

export function ActiveMeetings({ meetings }: { meetings: MeetingCard[] }) {
  return (
    <section className="flex flex-col gap-3" aria-label="Em processamento">
      <div className="flex items-baseline gap-2">
        <h2 className="text-base font-semibold">Em processamento</h2>
        <span className="text-sm text-muted-foreground tabular-nums">{meetings.length}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {meetings.map((meeting) => (
          <ActiveMeeting key={meeting.id} meeting={meeting} />
        ))}
      </div>
    </section>
  )
}
