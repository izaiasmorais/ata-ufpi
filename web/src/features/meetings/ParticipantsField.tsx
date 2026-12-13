import { useId } from 'react'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field.tsx'
import { Textarea } from '@/components/ui/textarea.tsx'

interface ParticipantsFieldProps {
  value: string
  disabled?: boolean
  onChange: (value: string) => void
}

export function ParticipantsField({ value, disabled = false, onChange }: ParticipantsFieldProps) {
  const id = useId()

  return (
    <Field>
      <FieldLabel htmlFor={id}>Participantes (opcional)</FieldLabel>
      <Textarea
        id={id}
        rows={3}
        value={value}
        maxLength={2000}
        disabled={disabled}
        placeholder={'Ana Souza\nPedro Lima'}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldDescription>
        Um nome por linha ou separados por vírgula. Ajuda a transcrever os nomes corretamente e a identificar quem fala.
      </FieldDescription>
    </Field>
  )
}
