import { ComputerIcon, Mic01Icon, PauseIcon, PlayIcon, StopCircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { ConsentNotice } from '@/features/recording/ConsentNotice.tsx'
import { LevelMeter } from '@/features/recording/LevelMeter.tsx'
import type { TabAudioState } from '@/features/recording/recorder.ts'
import { formatClock } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

const TAB_STATUS: Record<TabAudioState, string> = {
  off: 'Não incluído',
  live: 'Capturando',
  ended: 'Compartilhamento encerrado',
  missing: 'Sem áudio da aba',
}

interface RecordingPanelProps {
  title: string
  paused: boolean
  stopping: boolean
  elapsedMs: number
  micLevel: number
  tabLevel: number
  tabState: TabAudioState
  onPause: () => void
  onResume: () => void
  onStop: () => void
  onDiscard: () => void
}

export function RecordingPanel({
  title,
  paused,
  stopping,
  elapsedMs,
  micLevel,
  tabLevel,
  tabState,
  onPause,
  onResume,
  onStop,
  onDiscard,
}: RecordingPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title || 'Reunião sem título'}</CardTitle>
        <CardDescription>
          {paused ? 'Gravação pausada. Nada está sendo gravado agora.' : 'Gravando o microfone e o áudio da chamada.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-8">
        <div className="flex flex-col items-center gap-3 py-4" aria-live="polite">
          <span className="flex items-center gap-2 text-sm font-medium">
            <span
              className={cn('size-2.5 rounded-full', paused ? 'bg-muted-foreground' : 'animate-pulse bg-danger-text')}
              aria-hidden="true"
            />
            {paused ? 'Pausada' : 'Gravando'}
          </span>
          <span className="text-5xl font-semibold tracking-tight tabular-nums">{formatClock(elapsedMs / 1000)}</span>
        </div>
        <div className="flex flex-col gap-5">
          <LevelMeter icon={Mic01Icon} label="Microfone" level={micLevel} status={paused ? 'Pausado' : 'Ativo'} />
          <LevelMeter
            icon={ComputerIcon}
            label="Áudio da aba"
            level={tabLevel}
            status={TAB_STATUS[tabState]}
            muted={tabState !== 'live'}
          />
        </div>
        <ConsentNotice />
      </CardContent>
      <CardFooter className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" disabled={stopping}>
              Descartar
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Descartar a gravação?</AlertDialogTitle>
              <AlertDialogDescription>O áudio gravado até agora será apagado e não será enviado.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Continuar gravando</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={onDiscard}>
                Descartar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" disabled={stopping} onClick={paused ? onResume : onPause}>
            <HugeiconsIcon icon={paused ? PlayIcon : PauseIcon} strokeWidth={2} />
            {paused ? 'Retomar' : 'Pausar'}
          </Button>
          <Button disabled={stopping} onClick={onStop}>
            <HugeiconsIcon icon={StopCircleIcon} strokeWidth={2} />
            {stopping ? 'Finalizando...' : 'Encerrar e processar'}
          </Button>
        </div>
      </CardFooter>
    </Card>
  )
}
