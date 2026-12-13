import { RecordIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { type FormEvent, useEffect, useId, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card.tsx'
import { Checkbox } from '@/components/ui/checkbox.tsx'
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select.tsx'
import { ParticipantsField } from '@/features/meetings/ParticipantsField.tsx'
import { ConsentNotice } from '@/features/recording/ConsentNotice.tsx'
import { type CaptureOptions, captureSupported, listMicrophones, tabCaptureSupported } from '@/features/recording/recorder.ts'

const DEFAULT_MICROPHONE = 'default'

interface RecordSetupProps {
  title: string
  participants: string
  starting: boolean
  onTitleChange: (title: string) => void
  onParticipantsChange: (participants: string) => void
  onStart: (options: CaptureOptions) => void
}

function useMicrophones(): MediaDeviceInfo[] {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])

  useEffect(() => {
    let active = true
    const load = () => {
      listMicrophones()
        .then((found) => {
          if (active) {
            setDevices(found)
          }
        })
        .catch(() => undefined)
    }
    load()
    navigator.mediaDevices?.addEventListener('devicechange', load)
    return () => {
      active = false
      navigator.mediaDevices?.removeEventListener('devicechange', load)
    }
  }, [])

  return devices
}

export function RecordSetup({ title, participants, starting, onTitleChange, onParticipantsChange, onStart }: RecordSetupProps) {
  const [includeTabAudio, setIncludeTabAudio] = useState(tabCaptureSupported())
  const [microphone, setMicrophone] = useState(DEFAULT_MICROPHONE)
  const devices = useMicrophones()
  const titleId = useId()
  const microphoneId = useId()
  const tabId = useId()
  const supported = captureSupported()
  const namedDevices = devices.filter((device) => device.deviceId !== DEFAULT_MICROPHONE)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onStart({ includeTabAudio, microphoneId: microphone === DEFAULT_MICROPHONE ? null : microphone })
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="flex flex-col gap-(--card-spacing)">
        <CardHeader>
          <CardTitle>Antes de começar</CardTitle>
          <CardDescription>O navegador vai pedir acesso ao microfone e, se marcado, à aba da chamada.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {!supported && (
            <Alert variant="destructive">
              <AlertTitle>Este navegador não grava áudio</AlertTitle>
              <AlertDescription>Use o Google Chrome ou o Microsoft Edge no computador.</AlertDescription>
            </Alert>
          )}
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={titleId}>Título</FieldLabel>
              <Input
                id={titleId}
                value={title}
                maxLength={120}
                disabled={starting}
                placeholder="Ex.: Reunião semanal do projeto"
                onChange={(event) => onTitleChange(event.target.value)}
              />
            </Field>
            <ParticipantsField value={participants} disabled={starting} onChange={onParticipantsChange} />
            <Field>
              <FieldLabel htmlFor={microphoneId}>Microfone</FieldLabel>
              <Select value={microphone} onValueChange={setMicrophone} disabled={starting}>
                <SelectTrigger id={microphoneId} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={DEFAULT_MICROPHONE}>Microfone padrão do sistema</SelectItem>
                  {namedDevices.map((device, index) => (
                    <SelectItem key={device.deviceId} value={device.deviceId}>
                      {device.label || `Microfone ${index + 1}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>Os nomes dos microfones aparecem depois que você libera o acesso.</FieldDescription>
            </Field>
            <Field orientation="horizontal">
              <Checkbox
                id={tabId}
                checked={includeTabAudio}
                disabled={starting || !tabCaptureSupported()}
                onCheckedChange={(checked) => setIncludeTabAudio(checked === true)}
              />
              <FieldContent>
                <FieldLabel htmlFor={tabId}>Incluir áudio da aba ou do sistema</FieldLabel>
                <FieldDescription>
                  Para Google Meet, escolha a aba da chamada e marque Compartilhar áudio da aba.
                </FieldDescription>
              </FieldContent>
            </Field>
          </FieldGroup>
          <ConsentNotice />
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" disabled={starting || !supported}>
            <HugeiconsIcon icon={RecordIcon} strokeWidth={2} />
            {starting ? 'Pedindo permissão...' : 'Começar a gravar'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
