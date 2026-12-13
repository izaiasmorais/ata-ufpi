import { useState } from 'react'
import { toast } from 'sonner'
import type { MeetingDetail, SpeakerNames } from '@/api/types.ts'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { meetingSpeakers } from '@/features/meetings/meeting.ts'
import { useSaveNames } from '@/features/meetings/queries.ts'
import { formatClock, formatPercent } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

interface SpeakersPanelProps {
  meetingId: string
  detail: MeetingDetail
  busy: boolean
}

function confidenceClass(confidence: number): string {
  if (confidence >= 0.75) {
    return 'text-muted-foreground'
  }
  if (confidence >= 0.4) {
    return 'text-warning-text'
  }
  return 'text-muted-foreground'
}

function initialNames(detail: MeetingDetail): Record<string, string> {
  return Object.fromEntries(
    meetingSpeakers(detail).map((speaker) => [speaker.label, speaker.named ? speaker.name : '']),
  )
}

export function SpeakersPanel({ meetingId, detail, busy }: SpeakersPanelProps) {
  const speakers = meetingSpeakers(detail)
  const original = initialNames(detail)
  const [names, setNames] = useState<Record<string, string>>(original)
  const save = useSaveNames(meetingId)
  const dirty = speakers.some((speaker) => (names[speaker.label] ?? '').trim() !== (original[speaker.label] ?? '').trim())

  function submit(regenerate: boolean) {
    const payload: SpeakerNames = Object.fromEntries(
      speakers.map((speaker) => [speaker.label, names[speaker.label]?.trim() || null]),
    )
    save.mutate(
      { names: payload, regenerate },
      {
        onSuccess: (regenerated) =>
          toast.success(regenerated ? 'Nomes salvos. O resumo está sendo refeito.' : 'Nomes salvos.'),
        onError: (error) => toast.error(error.message),
      },
    )
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Falantes">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-base font-semibold">Falantes</h2>
        <p className="text-xs text-muted-foreground">Sugeridos pelo modelo a partir da conversa. Corrija o que estiver errado.</p>
      </div>
      {speakers.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum falante foi detectado.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {speakers.map((speaker) => {
            const guess = detail.naming?.[speaker.label]
            const confidence = guess?.name ? guess.confidence : 0
            const quote = guess?.evidence[0]
            return (
              <li key={speaker.label} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <span className={cn('size-2.5 shrink-0 rounded-full', speaker.color.dot)} aria-hidden="true" />
                  <Input
                    value={names[speaker.label] ?? ''}
                    aria-label={`Nome de ${speaker.label}`}
                    placeholder={`Não identificado (${speaker.label})`}
                    disabled={busy || save.isPending}
                    className="h-8"
                    onChange={(event) => setNames((current) => ({ ...current, [speaker.label]: event.target.value }))}
                  />
                  <span className={cn('w-16 shrink-0 text-right text-xs whitespace-nowrap tabular-nums', confidenceClass(confidence))}>
                    {guess?.name ? formatPercent(confidence) : 'sem pista'}
                  </span>
                </div>
                <div className="flex items-center gap-2 pl-4.5">
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className={cn('block h-full rounded-full', speaker.color.dot)} style={{ width: `${Math.round(speaker.share * 100)}%` }} />
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatClock(speaker.seconds)} · {formatPercent(speaker.share)}
                  </span>
                </div>
                {quote && (
                  <p className="line-clamp-2 pl-4.5 text-xs text-muted-foreground italic" title={guess?.evidence.join(' | ')}>
                    “{quote}”
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {speakers.length > 0 && (
        <div className="flex flex-col gap-2 pt-1 sm:flex-row lg:flex-col xl:flex-row">
          <Button className="flex-1" disabled={busy || save.isPending} onClick={() => submit(true)}>
            {save.isPending ? 'Salvando...' : 'Salvar e refazer resumo'}
          </Button>
          <Button variant="outline" disabled={busy || save.isPending || !dirty} onClick={() => submit(false)}>
            Só salvar
          </Button>
        </div>
      )}
      {busy && <p className="text-xs text-muted-foreground">Aguarde o processamento terminar para editar.</p>}
    </section>
  )
}
