import { ArrowLeft01Icon, Download01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { createMeeting } from '@/api/client.ts'
import { PageHeader } from '@/components/PageHeader.tsx'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { Progress } from '@/components/ui/progress.tsx'
import { RecordSetup } from '@/features/recording/RecordSetup.tsx'
import { RecordingPanel } from '@/features/recording/RecordingPanel.tsx'
import { recordingFilename } from '@/features/recording/recorder.ts'
import { type RecordingResult, useRecorder } from '@/features/recording/useRecorder.ts'
import { formatBytes, formatPercent } from '@/lib/format.ts'
import { PATHS, meetingPath } from '@/lib/paths.ts'
import { cleanParticipants } from '@/features/meetings/participants.ts'
import { seedQueuedMeeting } from '@/features/meetings/queries.ts'
import { queryKeys } from '@/lib/queryKeys.ts'

const STEPS = [
  'Preencha o título e deixe marcado o áudio da aba.',
  'Na janela do navegador, escolha a aba da chamada e marque Compartilhar áudio da aba.',
  'Só o som é gravado. O vídeo da aba é descartado na hora.',
  'Ao encerrar, a gravação é enviada e o ATA transcreve, identifica os falantes e resume.',
]

interface PendingUpload {
  file: File
  title: string
  participants?: string
}

function HowItWorks() {
  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle>Como funciona</CardTitle>
        <CardDescription>Sem bot na chamada: a gravação acontece no seu navegador.</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-4">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-3 text-sm">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums">
                {index + 1}
              </span>
              <span className="text-muted-foreground">{step}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}

function UploadCard({
  pending,
  progress,
  error,
  onRetry,
}: {
  pending: PendingUpload
  progress: number
  error: string | null
  onRetry: () => void
}) {
  function download() {
    const url = URL.createObjectURL(pending.file)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = pending.file.name
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{error ? 'O envio falhou' : 'Enviando a gravação'}</CardTitle>
        <CardDescription>
          {pending.file.name} · {formatBytes(pending.file.size)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {error ? (
          <p className="text-sm text-danger-text">{error} A gravação continua neste navegador até você sair da página.</p>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{progress >= 1 ? 'Enviado, na fila' : 'Não feche esta página até o envio terminar.'}</span>
              <span className="tabular-nums">{formatPercent(progress)}</span>
            </div>
            <Progress value={progress * 100} aria-label="Progresso do envio" />
          </>
        )}
      </CardContent>
      {error && (
        <CardFooter className="justify-end gap-2">
          <Button variant="outline" onClick={download}>
            <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />
            Baixar gravação
          </Button>
          <Button onClick={onRetry}>Tentar de novo</Button>
        </CardFooter>
      )}
    </Card>
  )
}

function usePreview(): 'recording' | 'paused' | null {
  const [params] = useSearchParams()
  if (import.meta.env.VITE_MOCK_API !== 'true') {
    return null
  }
  const preview = params.get('preview')
  return preview === 'recording' || preview === 'paused' ? preview : null
}

export function RecordPage() {
  const recorder = useRecorder()
  const preview = usePreview()
  const [title, setTitle] = useState('')
  const [participants, setParticipants] = useState('')
  const [pending, setPending] = useState<PendingUpload | null>(null)
  const [progress, setProgress] = useState(0)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const leavingRef = useRef(false)

  const upload = useMutation({
    mutationFn: (item: PendingUpload) =>
      createMeeting({ file: item.file, title: item.title || undefined, participants: item.participants }, setProgress),
    onSuccess: async ({ id }, item) => {
      seedQueuedMeeting(queryClient, id, item.title, item.file)
      toast.success('Enviado, na fila. O processamento começa em instantes.')
      await queryClient.invalidateQueries({ queryKey: queryKeys.meetings })
      leavingRef.current = true
      setPending(null)
      void navigate(meetingPath(id), { replace: true })
    },
  })

  const capturing = recorder.phase !== 'idle'
  const busy = capturing || (pending !== null && !upload.isError)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      busy && !leavingRef.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!busy) {
      return
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  function send(result: RecordingResult) {
    const file = new File([result.blob], recordingFilename(new Date(), result.mimeType), { type: result.mimeType })
    const item = { file, title: title.trim(), participants: cleanParticipants(participants) }
    setPending(item)
    setProgress(0)
    upload.mutate(item)
  }

  async function finish() {
    const result = await recorder.stop()
    if (!result) {
      toast.error('A gravação ficou vazia. Verifique o microfone e tente de novo.')
      return
    }
    send(result)
  }

  function leave() {
    recorder.discard()
    blocker.proceed?.()
  }

  let main
  if (preview) {
    main = (
      <RecordingPanel
        title={title || 'Reunião semanal do projeto'}
        paused={preview === 'paused'}
        stopping={false}
        elapsedMs={754_000}
        micLevel={0.58}
        tabLevel={0.36}
        tabState="live"
        onPause={() => toast.info('Prévia: a gravação real não está ativa.')}
        onResume={() => toast.info('Prévia: a gravação real não está ativa.')}
        onStop={() => toast.info('Prévia: a gravação real não está ativa.')}
        onDiscard={() => undefined}
      />
    )
  } else if (pending) {
    main = <UploadCard pending={pending} progress={progress} error={upload.isError ? upload.error.message : null} onRetry={() => upload.mutate(pending)} />
  } else if (recorder.phase === 'recording' || recorder.phase === 'paused' || recorder.phase === 'stopping') {
    main = (
      <RecordingPanel
        title={title}
        paused={recorder.phase === 'paused'}
        stopping={recorder.phase === 'stopping'}
        elapsedMs={recorder.elapsedMs}
        micLevel={recorder.levels.mic}
        tabLevel={recorder.levels.tab}
        tabState={recorder.tabState}
        onPause={recorder.pause}
        onResume={recorder.resume}
        onStop={() => void finish()}
        onDiscard={recorder.discard}
      />
    )
  } else {
    main = (
      <RecordSetup
        title={title}
        participants={participants}
        starting={recorder.phase === 'starting'}
        onTitleChange={setTitle}
        onParticipantsChange={setParticipants}
        onStart={(options) => void recorder.start(options)}
      />
    )
  }

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2.5 w-fit">
        <Link to={PATHS.meetings}>
          <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
          Reuniões
        </Link>
      </Button>
      <PageHeader
        title="Gravar reunião"
        description="Grave pelo navegador o seu microfone e o áudio da chamada, como no Google Meet, e envie direto para o ATA."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">{main}</div>
        <HowItWorks />
      </div>
      <AlertDialog open={blocker.state === 'blocked'}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair e perder a gravação?</AlertDialogTitle>
            <AlertDialogDescription>
              A gravação ainda não foi enviada. Se sair agora, o áudio gravado será perdido.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>Ficar na página</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={leave}>
              Sair mesmo assim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
