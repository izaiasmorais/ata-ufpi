import { type PointerEvent, memo, useRef } from 'react'
import type { PreparedTurn, SpeakerColor } from '@/features/meetings/player/transcript.ts'
import { formatClock } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

export interface TimelineSpeaker {
  label: string
  name: string
  color: SpeakerColor
}

interface LanesProps {
  turns: PreparedTurn[]
  speakers: TimelineSpeaker[]
  duration: number
  onSeek: (seconds: number) => void
}

function percent(value: number, duration: number): string {
  return `${Math.min(100, Math.max(0, (value / Math.max(duration, 1)) * 100))}%`
}

const Lanes = memo(function Lanes({ turns, speakers, duration, onSeek }: LanesProps) {
  return (
    <>
      {speakers.map((speaker) => (
        <div key={speaker.label} className="relative h-5 rounded-md bg-muted/60">
          {turns
            .filter((turn) => turn.speaker === speaker.label)
            .map((turn) => (
              <button
                key={turn.index}
                type="button"
                tabIndex={-1}
                aria-label={`${speaker.name}, ${formatClock(turn.start)}`}
                className={cn('absolute inset-y-0.5 min-w-1 rounded-sm transition-colors', speaker.color.pill)}
                style={{ left: percent(turn.start, duration), width: percent(turn.end - turn.start, duration) }}
                onPointerDown={(event) => {
                  event.stopPropagation()
                  onSeek(turn.start)
                }}
              />
            ))}
        </div>
      ))}
    </>
  )
})

interface SpeakerTimelineProps extends LanesProps {
  time: number
}

export function SpeakerTimeline({ turns, speakers, duration, time, onSeek }: SpeakerTimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null)

  function seekFromPointer(event: PointerEvent<HTMLDivElement>) {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) {
      return
    }
    const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    onSeek(fraction * duration)
  }

  return (
    <div className="flex gap-3">
      <div className="flex w-36 shrink-0 flex-col gap-2 pt-7">
        {speakers.map((speaker) => (
          <span key={speaker.label} className="flex h-5 min-w-0 items-center gap-2 text-xs">
            <span className={cn('size-2 shrink-0 rounded-full', speaker.color.dot)} aria-hidden="true" />
            <span className="truncate font-medium" title={speaker.name}>
              {speaker.name}
            </span>
          </span>
        ))}
      </div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Linha do tempo dos falantes"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        aria-valuetext={formatClock(time)}
        className="relative flex min-w-0 flex-1 cursor-pointer touch-none flex-col gap-2 pt-7 select-none focus-visible:outline-none"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          seekFromPointer(event)
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            seekFromPointer(event)
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') {
            event.preventDefault()
            onSeek(time + 5)
          } else if (event.key === 'ArrowLeft') {
            event.preventDefault()
            onSeek(time - 5)
          }
        }}
      >
        <Lanes turns={turns} speakers={speakers} duration={duration} onSeek={onSeek} />
        <div
          className="pointer-events-none absolute inset-y-0 flex -translate-x-1/2 flex-col items-center"
          style={{ left: percent(time, duration) }}
          aria-hidden="true"
        >
          <span className="rounded-md bg-foreground px-1.5 py-0.5 text-xs font-medium text-background tabular-nums">
            {formatClock(time)}
          </span>
          <span className="w-0.5 flex-1 bg-foreground" />
        </div>
      </div>
    </div>
  )
}
