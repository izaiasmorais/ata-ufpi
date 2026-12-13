import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  GoBackward15SecIcon,
  GoForward15SecIcon,
  PauseIcon,
  PlayIcon,
  Search01Icon,
  Target02Icon,
  VolumeHighIcon,
  VolumeOffIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { type KeyboardEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { meetingAudioUrl } from '@/api/client.ts'
import type { MeetingDetail } from '@/api/types.ts'
import { Button } from '@/components/ui/button.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select.tsx'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip.tsx'
import { meetingSpeakers } from '@/features/meetings/meeting.ts'
import { SpeakerTimeline, type TimelineSpeaker } from '@/features/meetings/player/SpeakerTimeline.tsx'
import { TurnCard } from '@/features/meetings/player/TurnCard.tsx'
import { NO_POSITION, locate, matchesQuery, prepareTurns, queryTokens } from '@/features/meetings/player/transcript.ts'
import { usePlayer } from '@/features/meetings/player/usePlayer.ts'
import { formatClock, formatInteger } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2]
const SKIP_SECONDS = 15
const NO_TOKENS: string[] = []
const speedFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

interface TranscriptSectionProps {
  meetingId: string
  detail: MeetingDetail
}

function IconButton({
  label,
  icon,
  disabled,
  onClick,
  variant = 'ghost',
}: {
  label: string
  icon: Parameters<typeof HugeiconsIcon>[0]['icon']
  disabled?: boolean
  onClick: () => void
  variant?: 'ghost' | 'default'
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon" variant={variant} aria-label={label} disabled={disabled} onClick={onClick}>
          <HugeiconsIcon icon={icon} strokeWidth={2} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function usePreviewTime(): number | null {
  const [params] = useSearchParams()
  if (import.meta.env.VITE_MOCK_API !== 'true') {
    return null
  }
  const value = Number(params.get('t'))
  return params.has('t') && Number.isFinite(value) ? value : null
}

function scrollToTurn(index: number) {
  document.getElementById(`turn-${index}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

export function TranscriptSection({ meetingId, detail }: TranscriptSectionProps) {
  const player = usePlayer(detail.job.duration ?? 0)
  const { seek, play } = player
  const previewTime = usePreviewTime()
  const [query, setQuery] = useState('')
  const [focusedMatch, setFocusedMatch] = useState(-1)
  const [follow, setFollow] = useState(true)
  const [timelineOpen, setTimelineOpen] = useState(true)

  const turns = useMemo(() => prepareTurns(detail.turns), [detail.turns])
  const turnStarts = useMemo(() => turns.map((turn) => turn.start), [turns])
  const speakers = useMemo<TimelineSpeaker[]>(
    () => meetingSpeakers(detail).filter((speaker) => speaker.seconds > 0),
    [detail],
  )
  const speakerByLabel = useMemo(() => new Map(speakers.map((speaker) => [speaker.label, speaker])), [speakers])
  const tokens = useMemo(() => queryTokens(query), [query])
  const matches = useMemo(
    () => (tokens.length === 0 ? [] : turns.filter((turn) => matchesQuery(turn, tokens)).map((turn) => turn.index)),
    [turns, tokens],
  )
  const matchSet = useMemo(() => new Set(matches), [matches])
  const position = player.started ? locate(turns, turnStarts, player.time) : NO_POSITION
  const activeTurn = position.turn

  useEffect(() => {
    if (previewTime !== null) {
      seek(previewTime)
    }
  }, [previewTime, seek])

  useEffect(() => {
    if (follow && player.playing && activeTurn >= 0) {
      scrollToTurn(activeTurn)
    }
  }, [activeTurn, follow, player.playing])

  useEffect(() => {
    if (!follow) {
      return
    }
    const stop = () => setFollow(false)
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        stop()
      }
    }
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('touchmove', stop, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchmove', stop)
      window.removeEventListener('keydown', onKey)
    }
  }, [follow])

  const jumpAndPlay = useCallback(
    (seconds: number) => {
      seek(seconds)
      play()
    },
    [seek, play],
  )

  function goToMatch(step: number) {
    if (matches.length === 0) {
      return
    }
    const next = (focusedMatch + step + matches.length) % matches.length
    const target = matches[next]
    setFocusedMatch(next)
    setFollow(false)
    if (target !== undefined) {
      scrollToTurn(target)
    }
  }

  function handleSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      goToMatch(event.shiftKey ? -1 : 1)
    } else if (event.key === 'Escape') {
      setQuery('')
      setFocusedMatch(-1)
    }
  }

  const focusedTurn = focusedMatch >= 0 ? matches[focusedMatch] : undefined
  const disabled = player.failed

  return (
    <section id="transcript" className="flex min-w-0 flex-col" aria-label="Transcrição">
      <div className="sticky top-14 z-20 flex flex-col gap-3 border-b bg-background pt-3 pb-3">
        <audio src={meetingAudioUrl(meetingId)} {...player.audioProps} />
        <div className="flex flex-wrap items-center gap-1.5">
          <IconButton
            label={player.playing ? 'Pausar' : 'Tocar'}
            icon={player.playing ? PauseIcon : PlayIcon}
            variant="default"
            disabled={disabled}
            onClick={player.toggle}
          />
          <IconButton label="Voltar 15 segundos" icon={GoBackward15SecIcon} disabled={disabled} onClick={() => player.skip(-SKIP_SECONDS)} />
          <IconButton label="Avançar 15 segundos" icon={GoForward15SecIcon} disabled={disabled} onClick={() => player.skip(SKIP_SECONDS)} />
          <span className="px-1.5 text-sm text-muted-foreground tabular-nums">
            <span className="text-foreground">{formatClock(player.time)}</span> / {formatClock(player.duration)}
          </span>
          <Select value={String(player.rate)} onValueChange={(value) => player.setRate(Number(value))} disabled={disabled}>
            <SelectTrigger size="sm" className="w-20" aria-label="Velocidade">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SPEEDS.map((speed) => (
                <SelectItem key={speed} value={String(speed)}>
                  {speedFormatter.format(speed)}x
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <IconButton
            label={player.muted ? 'Ativar som' : 'Silenciar'}
            icon={player.muted ? VolumeOffIcon : VolumeHighIcon}
            disabled={disabled}
            onClick={player.toggleMute}
          />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={player.muted ? 0 : player.volume}
            disabled={disabled}
            aria-label="Volume"
            className="hidden h-1 w-20 cursor-pointer accent-primary xl:block"
            onChange={(event) => player.setVolume(Number(event.target.value))}
          />
          <div className="relative order-last min-w-0 basis-full 2xl:order-none 2xl:ml-2 2xl:basis-0 2xl:flex-1">
            <HugeiconsIcon
              icon={Search01Icon}
              strokeWidth={2}
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={query}
              placeholder="Pesquisar na conversa"
              aria-label="Pesquisar na conversa"
              className={cn('pl-8', tokens.length > 0 && 'pr-32')}
              onChange={(event) => {
                setQuery(event.target.value)
                setFocusedMatch(-1)
              }}
              onKeyDown={handleSearchKey}
            />
            {tokens.length > 0 && (
              <span className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-0.5">
                <span className="mr-1 text-xs text-muted-foreground tabular-nums" aria-live="polite">
                  {matches.length === 0
                    ? 'Nenhuma fala'
                    : focusedMatch >= 0
                      ? `${formatInteger(focusedMatch + 1)} de ${formatInteger(matches.length)}`
                      : `${formatInteger(matches.length)} ${matches.length === 1 ? 'fala' : 'falas'}`}
                </span>
                <Button size="icon-xs" variant="ghost" aria-label="Resultado anterior" disabled={matches.length === 0} onClick={() => goToMatch(-1)}>
                  <HugeiconsIcon icon={ArrowUp01Icon} strokeWidth={2} />
                </Button>
                <Button size="icon-xs" variant="ghost" aria-label="Próximo resultado" disabled={matches.length === 0} onClick={() => goToMatch(1)}>
                  <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
                </Button>
              </span>
            )}
          </div>
          <span className="flex-1 2xl:hidden" />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon"
                variant={follow ? 'secondary' : 'ghost'}
                aria-label="Acompanhar áudio"
                aria-pressed={follow}
                onClick={() => {
                  setFollow((current) => !current)
                  if (!follow && activeTurn >= 0) {
                    scrollToTurn(activeTurn)
                  }
                }}
              >
                <HugeiconsIcon icon={Target02Icon} strokeWidth={2} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{follow ? 'Acompanhando o áudio' : 'Acompanhar áudio'}</TooltipContent>
          </Tooltip>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={timelineOpen}
            aria-controls="speaker-timeline"
            onClick={() => setTimelineOpen((current) => !current)}
          >
            Linha do tempo
            <HugeiconsIcon icon={timelineOpen ? ArrowUp01Icon : ArrowDown01Icon} strokeWidth={2} />
          </Button>
        </div>
        {timelineOpen && speakers.length > 0 && (
          <div id="speaker-timeline">
            <SpeakerTimeline turns={turns} speakers={speakers} duration={player.duration} time={player.time} onSeek={seek} />
          </div>
        )}
        {player.failed && <p className="text-xs text-danger-text">O áudio desta reunião não está disponível.</p>}
      </div>
      {turns.length === 0 ? (
        <p className="pt-6 text-sm text-muted-foreground">A transcrição está vazia.</p>
      ) : (
        <ol className="flex flex-col gap-1 pt-4">
          {turns.map((turn) => {
            const speaker = speakerByLabel.get(turn.speaker)
            const active = turn.index === activeTurn
            const matched = matchSet.has(turn.index)
            return (
              <TurnCard
                key={turn.index}
                turn={turn}
                name={speaker?.name ?? turn.speaker}
                colorClass={speaker?.color.text ?? 'text-foreground'}
                active={active}
                currentWord={active ? position.word : -1}
                spokenWord={active ? position.spoken : -1}
                tokens={matched ? tokens : NO_TOKENS}
                matched={matched}
                focused={turn.index === focusedTurn}
                onSeek={jumpAndPlay}
              />
            )
          })}
        </ol>
      )}
    </section>
  )
}
