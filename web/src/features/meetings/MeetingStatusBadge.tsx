import type { MeetingStatus } from '@/api/types.ts'
import { Badge } from '@/components/ui/badge.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'
import { STATUS_LABELS, isProcessing } from '@/features/meetings/meeting.ts'
import { cn } from '@/lib/utils.ts'

function statusClass(status: MeetingStatus): string {
  if (status === 'done') {
    return 'border-transparent bg-success-soft text-success-text'
  }
  if (status === 'error') {
    return 'border-transparent bg-danger-soft text-danger-text'
  }
  if (status === 'queued') {
    return 'border-transparent bg-muted text-muted-foreground'
  }
  return 'border-transparent bg-info-soft text-info-text'
}

export function MeetingStatusBadge({ status, className }: { status: MeetingStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn('gap-1', statusClass(status), className)}>
      {isProcessing(status) && <Spinner className="size-3" aria-hidden="true" />}
      {STATUS_LABELS[status]}
    </Badge>
  )
}
