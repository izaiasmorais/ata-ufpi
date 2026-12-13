import { ArrowLeft01Icon, Mic01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link, useParams } from 'react-router'
import { ApiError } from '@/api/client.ts'
import { QueryError } from '@/components/QueryError.tsx'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Separator } from '@/components/ui/separator.tsx'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { DeleteMeetingButton } from '@/features/meetings/DeleteMeetingButton.tsx'
import { MeetingStatusBadge } from '@/features/meetings/MeetingStatusBadge.tsx'
import { ProcessingState } from '@/features/meetings/ProcessingState.tsx'
import { SpeakersPanel } from '@/features/meetings/aside/SpeakersPanel.tsx'
import { MeetingInfo } from '@/features/meetings/aside/MeetingInfo.tsx'
import { SummaryTabs } from '@/features/meetings/aside/SummaryTabs.tsx'
import { TranscriptSection } from '@/features/meetings/TranscriptSection.tsx'
import { isProcessing, speakerLabels } from '@/features/meetings/meeting.ts'
import { useMeeting } from '@/features/meetings/queries.ts'
import { formatDuration, formatLongDate, formatTime, pluralize } from '@/lib/format.ts'
import { PATHS } from '@/lib/paths.ts'

function BackLink() {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2.5 w-fit">
      <Link to={PATHS.meetings}>
        <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
        Reuniões
      </Link>
    </Button>
  )
}

function MeetingSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-7 w-24" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <Skeleton className="h-64" />
      <Skeleton className="h-48" />
    </div>
  )
}

function NotFound() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <HugeiconsIcon icon={Mic01Icon} strokeWidth={2} />
        </EmptyMedia>
        <EmptyTitle>Reunião não encontrada</EmptyTitle>
        <EmptyDescription>Ela pode ter sido excluída ou o endereço está incorreto.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link to={PATHS.meetings}>Ver todas as reuniões</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}

export function MeetingPage() {
  const { id = '' } = useParams()
  const meeting = useMeeting(id)

  if (meeting.isPending) {
    return <MeetingSkeleton />
  }

  if (meeting.isError) {
    if (meeting.error instanceof ApiError && meeting.error.status === 404) {
      return (
        <>
          <BackLink />
          <NotFound />
        </>
      )
    }
    return <QueryError message={meeting.error.message} onRetry={() => void meeting.refetch()} />
  }

  const detail = meeting.data
  const { job } = detail
  const title = job.title || job.filename || 'Reunião'
  const processing = isProcessing(job.status)
  const hasContent = detail.turns.length > 0
  const speakers = speakerLabels(detail).length
  const meta = [
    job.created_at ? `${formatLongDate(job.created_at)}, ${formatTime(job.created_at)}` : null,
    job.duration ? formatDuration(job.duration) : null,
    speakers > 0 ? pluralize(speakers, 'falante', 'falantes') : null,
  ].filter(Boolean)

  return (
    <>
      <BackLink />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight wrap-break-word">{title}</h1>
            <MeetingStatusBadge status={job.status} />
          </div>
          {meta.length > 0 && <p className="text-sm text-muted-foreground">{meta.join(' · ')}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <DeleteMeetingButton meetingId={id} title={title} />
        </div>
      </div>

      {job.status === 'error' && hasContent && (
        <Alert variant="destructive">
          <AlertTitle>O processamento falhou</AlertTitle>
          <AlertDescription>
            {job.error ? `Detalhe técnico: ${job.error}` : 'Tente enviar a gravação de novo.'}
          </AlertDescription>
        </Alert>
      )}

      {(processing || job.status === 'error') && !hasContent && (
        <div className="w-full max-w-5xl">
          <ProcessingState job={job} />
        </div>
      )}

      {hasContent && (
        <div className="grid items-start gap-10 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <TranscriptSection meetingId={id} detail={detail} />
          </div>
          <aside className="order-first flex min-w-0 flex-col gap-8 lg:side-panel lg:order-none lg:pr-1" aria-label="Detalhes da reunião">
            <SummaryTabs summary={detail.summary} regenerating={job.status === 'summarizing'} />
            <Separator />
            <SpeakersPanel
              key={`${id}:${JSON.stringify(detail.names)}:${JSON.stringify(detail.naming)}`}
              meetingId={id}
              detail={detail}
              busy={processing}
            />
            <Separator />
            <MeetingInfo detail={detail} />
          </aside>
        </div>
      )}

      {!processing && !hasContent && job.status !== 'error' && (
        <p className="text-sm text-muted-foreground">Nenhuma fala foi encontrada nesta gravação.</p>
      )}
    </>
  )
}
