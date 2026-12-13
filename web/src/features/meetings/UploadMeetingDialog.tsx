import { CloudUploadIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { createMeeting } from '@/api/client.ts'
import type { CreateMeetingInput } from '@/api/types.ts'
import { Button } from '@/components/ui/button.tsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog.tsx'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Progress } from '@/components/ui/progress.tsx'
import { formatBytes, formatPercent } from '@/lib/format.ts'
import { meetingPath } from '@/lib/paths.ts'
import { ParticipantsField } from '@/features/meetings/ParticipantsField.tsx'
import { cleanParticipants } from '@/features/meetings/participants.ts'
import { seedQueuedMeeting } from '@/features/meetings/queries.ts'
import { queryKeys } from '@/lib/queryKeys.ts'

const MAX_SPEAKERS = 20

interface UploadMeetingDialogProps {
  trigger?: ReactNode
}

function parseSpeakers(value: string): number | null | 'invalid' {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_SPEAKERS) {
    return 'invalid'
  }
  return parsed
}

function isMediaFile(file: File): boolean {
  return file.type.startsWith('audio/') || file.type.startsWith('video/') || /\.(mp3|m4a|wav|ogg|opus|flac|aac|webm|mp4|mov|mkv)$/i.test(file.name)
}

export function UploadMeetingDialog({ trigger }: UploadMeetingDialogProps) {
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [participants, setParticipants] = useState('')
  const [speakers, setSpeakers] = useState('')
  const [progress, setProgress] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileId = useId()
  const titleId = useId()
  const speakersId = useId()

  const upload = useMutation({
    mutationFn: (input: CreateMeetingInput) => createMeeting(input, setProgress),
    onSuccess: async ({ id }, input) => {
      seedQueuedMeeting(queryClient, id, input.title ?? '', input.file)
      toast.success('Enviado, na fila. O processamento começa em instantes.')
      await queryClient.invalidateQueries({ queryKey: queryKeys.meetings })
      setOpen(false)
      void navigate(meetingPath(id))
    },
  })

  const parsedSpeakers = parseSpeakers(speakers)
  const fileError = submitted && !file ? 'Escolha um arquivo de áudio ou vídeo.' : file && !isMediaFile(file) ? 'Esse arquivo não parece ser áudio ou vídeo.' : null
  const speakersError = parsedSpeakers === 'invalid' ? `Use um número inteiro entre 1 e ${MAX_SPEAKERS}.` : null

  function reset() {
    setFile(null)
    setTitle('')
    setParticipants('')
    setSpeakers('')
    setProgress(0)
    setSubmitted(false)
    upload.reset()
  }

  function handleOpenChange(next: boolean) {
    if (upload.isPending) {
      return
    }
    setOpen(next)
    if (!next) {
      reset()
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    if (!file || !isMediaFile(file) || parsedSpeakers === 'invalid') {
      return
    }
    setProgress(0)
    upload.mutate({
      file,
      title: title.trim() || undefined,
      numSpeakers: parsedSpeakers ?? undefined,
      participants: cleanParticipants(participants),
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <HugeiconsIcon icon={CloudUploadIcon} strokeWidth={2} />
            Nova reunião
          </Button>
        )}
      </DialogTrigger>
      <DialogContent showCloseButton={!upload.isPending}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
          <DialogHeader>
            <DialogTitle>Nova reunião</DialogTitle>
            <DialogDescription>
              Envie a gravação. O ATA transcreve, separa quem fala, sugere os nomes e gera o resumo.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={Boolean(fileError)}>
              <FieldLabel htmlFor={fileId}>Gravação</FieldLabel>
              <Input
                id={fileId}
                type="file"
                accept="audio/*,video/*"
                disabled={upload.isPending}
                aria-invalid={Boolean(fileError)}
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              {file && !fileError ? (
                <FieldDescription>
                  {file.name} · {formatBytes(file.size)}
                </FieldDescription>
              ) : (
                <FieldDescription>Áudio ou vídeo, como MP3, M4A, WAV ou MP4.</FieldDescription>
              )}
              {fileError && <FieldError>{fileError}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor={titleId}>Título (opcional)</FieldLabel>
              <Input
                id={titleId}
                value={title}
                maxLength={120}
                disabled={upload.isPending}
                placeholder="Ex.: Reunião de planejamento"
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>
            <ParticipantsField value={participants} disabled={upload.isPending} onChange={setParticipants} />
            <Field data-invalid={Boolean(speakersError)}>
              <FieldLabel htmlFor={speakersId}>Número de falantes (opcional)</FieldLabel>
              <Input
                id={speakersId}
                inputMode="numeric"
                value={speakers}
                disabled={upload.isPending}
                aria-invalid={Boolean(speakersError)}
                placeholder="Detectar automaticamente"
                onChange={(event) => setSpeakers(event.target.value)}
              />
              {speakersError ? (
                <FieldError>{speakersError}</FieldError>
              ) : (
                <FieldDescription>Se souber quantas pessoas falam, a separação fica mais precisa.</FieldDescription>
              )}
            </Field>
          </FieldGroup>
          {upload.isPending && (
            <div className="flex flex-col gap-2" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{progress >= 1 ? 'Enviado, na fila' : 'Enviando arquivo'}</span>
                <span>{formatPercent(progress)}</span>
              </div>
              <Progress value={progress * 100} aria-label="Progresso do envio" />
            </div>
          )}
          {upload.isError && <FieldError>{upload.error.message}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={upload.isPending} onClick={() => handleOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={upload.isPending}>
              {upload.isPending ? 'Enviando...' : 'Enviar e processar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
