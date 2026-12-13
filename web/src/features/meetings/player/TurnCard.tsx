import { Fragment, memo } from 'react'
import type { PreparedTurn } from '@/features/meetings/player/transcript.ts'
import { wordMatches } from '@/features/meetings/player/transcript.ts'
import { formatClock } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

interface TurnCardProps {
  turn: PreparedTurn
  name: string
  colorClass: string
  active: boolean
  currentWord: number
  spokenWord: number
  tokens: string[]
  matched: boolean
  focused: boolean
  onSeek: (seconds: number) => void
}

export const TurnCard = memo(function TurnCard({
  turn,
  name,
  colorClass,
  active,
  currentWord,
  spokenWord,
  tokens,
  matched,
  focused,
  onSeek,
}: TurnCardProps) {
  return (
    <li
      id={`turn-${turn.index}`}
      data-turn={turn.index}
      className={cn(
        'flex scroll-mt-40 flex-col gap-1 rounded-lg px-3 py-3 transition-colors',
        active && 'bg-muted/60',
        matched && !active && 'bg-warning-soft/40',
        focused && 'ring-2 ring-ring/50',
      )}
    >
      <button
        type="button"
        className="flex w-fit items-center gap-2 text-left text-sm focus-visible:outline-none focus-visible:underline"
        onClick={() => onSeek(turn.start)}
      >
        <span className={cn('font-semibold', colorClass)}>{name}</span>
        <span className="text-xs text-muted-foreground tabular-nums">[{formatClock(turn.start)}]</span>
      </button>
      <p className="text-base leading-relaxed">
        {turn.words.map((word, index) => {
          const current = active && index === currentWord
          const spoken = active && index <= spokenWord
          const hit = matched && wordMatches(word.text, tokens)
          return (
            <Fragment key={index}>
              <span
                className={cn(
                  'cursor-pointer rounded-sm transition-colors hover:bg-muted',
                  active && !spoken && 'text-foreground/70',
                  spoken && !current && 'text-foreground',
                  hit && 'bg-warning-soft text-warning-text',
                  current && 'bg-word-highlight text-foreground',
                )}
                onClick={() => onSeek(word.start)}
              >
                {word.text}
              </span>{' '}
            </Fragment>
          )
        })}
      </p>
    </li>
  )
})
