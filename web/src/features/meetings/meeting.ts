import type { MeetingCard, MeetingDetail, MeetingStatus, Turn } from '@/api/types.ts'
import { type SpeakerColor, speakerColor } from '@/features/meetings/player/transcript.ts'
import { formatInteger } from '@/lib/format.ts'

export const STATUS_LABELS: Record<MeetingStatus, string> = {
  queued: 'Na fila',
  preprocessing: 'Pré-processando',
  transcribing: 'Transcrevendo e diarizando',
  transcribed: 'Transcrita',
  identifying_speakers: 'Identificando falantes',
  summarizing: 'Gerando resumo',
  done: 'Pronta',
  error: 'Erro',
}

export function isProcessing(status: MeetingStatus): boolean {
  return status !== 'done' && status !== 'error'
}

export function participantsLine(meeting: Pick<MeetingCard, 'participants' | 'speakers' | 'status'>): string {
  const names = meeting.participants
  const total = Math.max(meeting.speakers, names.length)
  if (names.length === 0) {
    if (total > 0) {
      return `${formatInteger(total)} ${total === 1 ? 'falante' : 'falantes'}`
    }
    return isProcessing(meeting.status) ? 'Falantes ainda não identificados' : 'Sem falantes identificados'
  }
  const shown = names.slice(0, 2)
  const rest = total - shown.length
  if (rest <= 0) {
    return shown.join(' e ')
  }
  return `${shown.join(', ')} e mais ${formatInteger(rest)}`
}

export function speakerLabels(detail: Pick<MeetingDetail, 'turns' | 'naming'>): string[] {
  const labels: string[] = []
  for (const turn of detail.turns) {
    if (!labels.includes(turn.speaker)) {
      labels.push(turn.speaker)
    }
  }
  for (const label of Object.keys(detail.naming ?? {})) {
    if (!labels.includes(label)) {
      labels.push(label)
    }
  }
  return labels
}

export function displayName(detail: Pick<MeetingDetail, 'names' | 'naming'>, label: string): string {
  return detail.names?.[label] ?? detail.naming?.[label]?.name ?? label
}

export function speakingTime(turns: Turn[]): Record<string, number> {
  const totals: Record<string, number> = {}
  for (const turn of turns) {
    totals[turn.speaker] = (totals[turn.speaker] ?? 0) + Math.max(0, turn.end - turn.start)
  }
  return totals
}

export interface MeetingSpeaker {
  label: string
  name: string
  named: boolean
  color: SpeakerColor
  seconds: number
  share: number
}

export function meetingSpeakers(detail: Pick<MeetingDetail, 'turns' | 'naming' | 'names'>): MeetingSpeaker[] {
  const times = speakingTime(detail.turns)
  const total = Object.values(times).reduce((sum, value) => sum + value, 0) || 1
  return speakerLabels(detail).map((label, position) => {
    const name = displayName(detail, label)
    return {
      label,
      name,
      named: name !== label,
      color: speakerColor(position),
      seconds: times[label] ?? 0,
      share: (times[label] ?? 0) / total,
    }
  })
}
