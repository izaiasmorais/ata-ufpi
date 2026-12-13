import { ArrowRight01Icon, Mic01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link } from 'react-router'
import type { MeetingCard } from '@/api/types.ts'
import { QueryError } from '@/components/QueryError.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { ActiveMeetings } from '@/features/meetings/ActiveMeetings.tsx'
import { MeetingList } from '@/features/meetings/MeetingList.tsx'
import { UploadMeetingDialog } from '@/features/meetings/UploadMeetingDialog.tsx'
import { isProcessing } from '@/features/meetings/meeting.ts'
import { useMeetings } from '@/features/meetings/queries.ts'
import { RecordMeetingButton } from '@/features/recording/RecordMeetingButton.tsx'
import { CreditsCard } from '@/features/usage/CreditsCard.tsx'
import { formatHours, formatInteger } from '@/lib/format.ts'
import { PATHS } from '@/lib/paths.ts'
import { useCurrentUser } from '@/session/currentUser.ts'

const RECENT_LIMIT = 8

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) {
    return 'Bom dia'
  }
  return hour < 18 ? 'Boa tarde' : 'Boa noite'
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      <Skeleton className="h-12 w-1/3" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <div className="grid gap-10 lg:grid-cols-3">
        <Skeleton className="h-96 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
    </div>
  )
}

function Totals({ meetings }: { meetings: MeetingCard[] }) {
  const done = meetings.filter((meeting) => meeting.status === 'done')
  const seconds = done.reduce((total, meeting) => total + (meeting.duration ?? 0), 0)
  const items = [
    { label: 'Reuniões', value: formatInteger(meetings.length) },
    { label: 'Prontas', value: formatInteger(done.length) },
    { label: 'Horas processadas', value: formatHours(seconds) },
  ]

  return (
    <section className="flex flex-col gap-1" aria-label="Números">
      <h2 className="text-base font-semibold">Números</h2>
      <dl className="flex flex-col divide-y">
        {items.map((item) => (
          <div key={item.label} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-sm text-muted-foreground">{item.label}</dt>
            <dd className="text-xl font-semibold tracking-tight tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function FirstMeeting() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <HugeiconsIcon icon={Mic01Icon} strokeWidth={2} />
        </EmptyMedia>
        <EmptyTitle>Nenhuma reunião ainda</EmptyTitle>
        <EmptyDescription>
          Envie uma gravação ou grave a próxima reunião pelo navegador para ver a transcrição, quem falou o quê e o resumo.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center">
        <UploadMeetingDialog />
        <RecordMeetingButton />
      </EmptyContent>
    </Empty>
  )
}

export function HomePage() {
  const meetings = useMeetings()
  const user = useCurrentUser()

  if (meetings.isPending) {
    return <HomeSkeleton />
  }

  if (meetings.isError) {
    return <QueryError message={meetings.error.message} onRetry={() => void meetings.refetch()} />
  }

  const all = meetings.data
  const active = all.filter((meeting) => isProcessing(meeting.status))
  const recent = all.filter((meeting) => !isProcessing(meeting.status)).slice(0, RECENT_LIMIT)
  const firstName = user?.name.split(/\s+/)[0]

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="text-sm text-muted-foreground">Envie ou grave uma reunião para ter a transcrição, os falantes e o resumo.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <UploadMeetingDialog />
          <RecordMeetingButton />
        </div>
      </div>

      {all.length === 0 ? (
        <FirstMeeting />
      ) : (
        <>
          {active.length > 0 && <ActiveMeetings meetings={active} />}
          <div className="grid items-start gap-10 lg:grid-cols-3">
            <section className="flex min-w-0 flex-col gap-3 lg:col-span-2" aria-label="Reuniões recentes">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Reuniões recentes</h2>
                <Button asChild variant="ghost" size="sm">
                  <Link to={PATHS.meetings}>
                    Ver todas
                    <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
                  </Link>
                </Button>
              </div>
              {recent.length === 0 ? (
                <p className="text-sm text-muted-foreground">As reuniões aparecem aqui quando terminam de processar.</p>
              ) : (
                <MeetingList meetings={recent} />
              )}
            </section>
            <aside className="flex min-w-0 flex-col gap-8" aria-label="Resumo da conta">
              <Totals meetings={all} />
              <CreditsCard />
            </aside>
          </div>
        </>
      )}
    </>
  )
}
