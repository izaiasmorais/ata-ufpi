import type { Turn, Word } from '@/api/types.ts'

export interface SpeakerColor {
  text: string
  pill: string
  dot: string
}

const SPEAKER_COLORS: SpeakerColor[] = [
  { text: 'text-speaker-1', pill: 'bg-speaker-1/70 hover:bg-speaker-1', dot: 'bg-speaker-1' },
  { text: 'text-speaker-2', pill: 'bg-speaker-2/70 hover:bg-speaker-2', dot: 'bg-speaker-2' },
  { text: 'text-speaker-3', pill: 'bg-speaker-3/70 hover:bg-speaker-3', dot: 'bg-speaker-3' },
  { text: 'text-speaker-4', pill: 'bg-speaker-4/70 hover:bg-speaker-4', dot: 'bg-speaker-4' },
  { text: 'text-speaker-5', pill: 'bg-speaker-5/70 hover:bg-speaker-5', dot: 'bg-speaker-5' },
  { text: 'text-speaker-6', pill: 'bg-speaker-6/70 hover:bg-speaker-6', dot: 'bg-speaker-6' },
  { text: 'text-speaker-7', pill: 'bg-speaker-7/70 hover:bg-speaker-7', dot: 'bg-speaker-7' },
  { text: 'text-speaker-8', pill: 'bg-speaker-8/70 hover:bg-speaker-8', dot: 'bg-speaker-8' },
]

export interface PreparedTurn {
  index: number
  speaker: string
  start: number
  end: number
  words: Word[]
  starts: number[]
  normalized: string
}

export function speakerColor(position: number): SpeakerColor {
  return SPEAKER_COLORS[position % SPEAKER_COLORS.length] ?? { text: 'text-foreground', pill: 'bg-muted-foreground', dot: 'bg-muted-foreground' }
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

function estimatedWords(turn: Turn): Word[] {
  const tokens = turn.text.split(/\s+/).filter(Boolean)
  const totalChars = tokens.reduce((sum, token) => sum + token.length + 1, 0) || 1
  const span = Math.max(0.1, turn.end - turn.start)
  let cursor = turn.start
  return tokens.map((token) => {
    const length = (span * (token.length + 1)) / totalChars
    const word = { text: token, start: cursor, end: cursor + length }
    cursor += length
    return word
  })
}

export function prepareTurns(turns: Turn[]): PreparedTurn[] {
  return turns.map((turn, index) => {
    const words = turn.words && turn.words.length > 0 ? turn.words : estimatedWords(turn)
    return {
      index,
      speaker: turn.speaker,
      start: turn.start,
      end: turn.end,
      words,
      starts: words.map((word) => word.start),
      normalized: normalizeText(words.map((word) => word.text).join(' ')),
    }
  })
}

export function lastIndexAtOrBefore(values: number[], target: number): number {
  let low = 0
  let high = values.length - 1
  let found = -1
  while (low <= high) {
    const middle = (low + high) >> 1
    const value = values[middle]
    if (value === undefined) {
      break
    }
    if (value <= target) {
      found = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return found
}

export interface PlaybackPosition {
  turn: number
  word: number
  spoken: number
}

export const NO_POSITION: PlaybackPosition = { turn: -1, word: -1, spoken: -1 }

export function locate(turns: PreparedTurn[], turnStarts: number[], time: number): PlaybackPosition {
  const turnIndex = lastIndexAtOrBefore(turnStarts, time)
  const turn = turns[turnIndex]
  if (!turn || time > turn.end + 1.5) {
    return NO_POSITION
  }
  const wordIndex = lastIndexAtOrBefore(turn.starts, time)
  const word = turn.words[wordIndex]
  if (!word) {
    return { turn: turnIndex, word: -1, spoken: -1 }
  }
  return { turn: turnIndex, word: time <= word.end + 0.25 ? wordIndex : -1, spoken: wordIndex }
}

export function queryTokens(query: string): string[] {
  return normalizeText(query)
    .split(/\s+/)
    .filter((token) => token.length > 0)
}

export function matchesQuery(turn: PreparedTurn, tokens: string[]): boolean {
  return tokens.length > 0 && tokens.every((token) => turn.normalized.includes(token))
}

export function wordMatches(word: string, tokens: string[]): boolean {
  if (tokens.length === 0) {
    return false
  }
  const normalized = normalizeText(word)
  return tokens.some((token) => normalized.includes(token))
}
