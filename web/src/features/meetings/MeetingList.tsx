import { Mic01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link } from 'react-router'
import type { MeetingCard } from '@/api/types.ts'
import { MeetingProgressLine } from '@/features/meetings/MeetingProgressLine.tsx'
import { MeetingStatusBadge } from '@/features/meetings/MeetingStatusBadge.tsx'
import { isProcessing, participantsLine } from '@/features/meetings/meeting.ts'
import { formatDateTime, formatDuration, formatTime } from '@/lib/format.ts'
import { meetingPath } from '@/lib/paths.ts'

interface MeetingListProps {
  meetings: MeetingCard[]
  variant?: 'compact' | 'day'
}

function subtitle(meeting: MeetingCard, variant: 'compact' | 'day'): string {
  const parts = [participantsLine(meeting)]
  if (meeting.duration) {
    parts.push(formatDuration(meeting.duration))
  }
  if (variant === 'compact') {
    parts.push(formatDateTime(meeting.created_at))
  }
  return parts.join(' · ')
}

export function MeetingList({ meetings, variant = 'compact' }: MeetingListProps) {
  return (
    <ul className="flex flex-col divide-y rounded-xl border">
      {meetings.map((meeting) => {
        const processing = isProcessing(meeting.status)
        return (
          <li key={meeting.id}>
            <Link
              to={meetingPath(meeting.id)}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <HugeiconsIcon icon={Mic01Icon} strokeWidth={2} className="size-4" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-medium">{meeting.title}</span>
                {!processing && <span className="truncate text-xs text-muted-foreground">{subtitle(meeting, variant)}</span>}
                {processing && <MeetingProgressLine meeting={meeting} />}
              </span>
              <span className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                {!processing && <MeetingStatusBadge status={meeting.status} />}
                {variant === 'day' && (
                  <span className="hidden w-12 text-right whitespace-nowrap tabular-nums sm:inline">
                    {formatTime(meeting.created_at)}
                  </span>
                )}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
