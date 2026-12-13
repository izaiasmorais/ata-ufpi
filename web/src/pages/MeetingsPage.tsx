import { Mic01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { MeetingCard } from '@/api/types.ts'
import { PageHeader } from '@/components/PageHeader.tsx'
import { QueryError } from '@/components/QueryError.tsx'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { MeetingList } from '@/features/meetings/MeetingList.tsx'
import { UploadMeetingDialog } from '@/features/meetings/UploadMeetingDialog.tsx'
import { RecordMeetingButton } from '@/features/recording/RecordMeetingButton.tsx'
import { useMeetings } from '@/features/meetings/queries.ts'
import { dayKey, formatDayLabel } from '@/lib/format.ts'

interface DayGroup {
  key: string
  label: string
  meetings: MeetingCard[]
}

function groupByDay(meetings: MeetingCard[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const meeting of meetings) {
    const key = dayKey(meeting.created_at)
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.meetings.push(meeting)
    } else {
      groups.push({ key, label: formatDayLabel(meeting.created_at), meetings: [meeting] })
    }
  }
  return groups
}

export function MeetingsPage() {
  const meetings = useMeetings()

  return (
    <>
      <PageHeader
        title="Reuniões"
        description="Todas as reuniões enviadas, da mais recente para a mais antiga."
        actions={
          <>
            <UploadMeetingDialog />
            <RecordMeetingButton />
          </>
        }
      />
      {meetings.isPending && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-40" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-24" />
        </div>
      )}
      {meetings.isError && <QueryError message={meetings.error.message} onRetry={() => void meetings.refetch()} />}
      {meetings.isSuccess && meetings.data.length === 0 && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={Mic01Icon} strokeWidth={2} />
            </EmptyMedia>
            <EmptyTitle>Nenhuma reunião ainda</EmptyTitle>
            <EmptyDescription>As reuniões que você enviar aparecem aqui, agrupadas por dia.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <UploadMeetingDialog />
          </EmptyContent>
        </Empty>
      )}
      {meetings.isSuccess && meetings.data.length > 0 && (
        <div className="flex flex-col gap-6">
          {groupByDay(meetings.data).map((group) => (
            <section key={group.key} className="flex flex-col gap-2" aria-label={group.label}>
              <h2 className="text-sm font-medium text-muted-foreground first-letter:uppercase">{group.label}</h2>
              <MeetingList meetings={group.meetings} variant="day" />
            </section>
          ))}
        </div>
      )}
    </>
  )
}
