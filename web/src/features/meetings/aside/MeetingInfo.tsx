import type { MeetingDetail } from '@/api/types.ts'
import { Badge } from '@/components/ui/badge.tsx'
import { meetingSpeakers } from '@/features/meetings/meeting.ts'
import { formatBytes, formatDuration, formatLongDate, formatTime, pluralize } from '@/lib/format.ts'

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right text-sm" title={value}>
        {value}
      </dd>
    </div>
  )
}

export function MeetingInfo({ detail }: { detail: MeetingDetail }) {
  const { job } = detail
  const speakers = meetingSpeakers(detail)
  const named = speakers.filter((speaker) => speaker.named).length

  return (
    <section className="flex flex-col gap-1" aria-label="Informações da reunião">
      <h2 className="text-base font-semibold">Informações</h2>
      <dl className="flex flex-col divide-y">
        {job.created_at && <Row label="Data" value={`${formatLongDate(job.created_at)}, ${formatTime(job.created_at)}`} />}
        {job.duration ? <Row label="Duração" value={formatDuration(job.duration)} /> : null}
        <Row
          label="Falantes"
          value={speakers.length === 0 ? 'Nenhum' : `${pluralize(speakers.length, 'falante', 'falantes')}, ${named} com nome`}
        />
        {job.participants && job.participants.length > 0 && (
          <div className="flex flex-col gap-1.5 py-2">
            <dt className="text-sm text-muted-foreground">Participantes informados</dt>
            <dd className="flex flex-wrap gap-1.5">
              {job.participants.map((name) => (
                <Badge key={name} variant="secondary">
                  {name}
                </Badge>
              ))}
            </dd>
          </div>
        )}
        {job.filename && <Row label="Arquivo" value={job.size ? `${job.filename} · ${formatBytes(job.size)}` : job.filename} />}
      </dl>
    </section>
  )
}
