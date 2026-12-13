import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError, signup } from '@/api/client.ts'
import { PasswordInput } from '@/components/PasswordInput.tsx'
import { AuthLayout } from '@/components/layout/AuthLayout.tsx'
import { Alert, AlertDescription } from '@/components/ui/alert.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'
import { PATHS } from '@/lib/paths.ts'
import { useSetCurrentUser } from '@/session/currentUser.ts'

const MIN_PASSWORD = 8
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type FieldName = 'name' | 'email' | 'password' | 'confirmation'

const SERVER_FIELDS: Record<string, FieldName> = {
  name_required: 'name',
  invalid_email: 'email',
  email_taken: 'email',
  weak_password: 'password',
}

function validate(values: Record<FieldName, string>): Partial<Record<FieldName, string>> {
  const errors: Partial<Record<FieldName, string>> = {}
  if (!values.name.trim()) {
    errors.name = 'Informe o seu nome.'
  }
  if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'Informe um email válido.'
  }
  if (values.password.length < MIN_PASSWORD) {
    errors.password = `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`
  }
  if (values.confirmation !== values.password) {
    errors.confirmation = 'As senhas não são iguais.'
  }
  return errors
}

export function SignupPage() {
  const [searchParams] = useSearchParams()
  const setCurrentUser = useSetCurrentUser()
  const [values, setValues] = useState<Record<FieldName, string>>({ name: '', email: '', password: '', confirmation: '' })
  const [submitted, setSubmitted] = useState(false)

  const signUp = useMutation({ mutationFn: signup, onSuccess: (user) => setCurrentUser(user) })

  const clientErrors = submitted ? validate(values) : {}
  const serverField = signUp.error instanceof ApiError ? SERVER_FIELDS[signUp.error.code] : undefined
  const errors: Partial<Record<FieldName, string>> = {
    ...clientErrors,
    ...(serverField && signUp.error ? { [serverField]: signUp.error.message } : {}),
  }
  const formError = signUp.error && !serverField ? signUp.error.message : null

  function update(field: FieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    if (signUp.error) {
      signUp.reset()
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validate(values)).length > 0) {
      return
    }
    signUp.mutate({ name: values.name.trim(), email: values.email.trim(), password: values.password })
  }

  const next = searchParams.get('next')
  const loginLink = next ? `${PATHS.login}?${new URLSearchParams({ next })}` : PATHS.login

  return (
    <AuthLayout title="Criar conta" description="Cadastre-se para enviar, gravar e resumir reuniões.">
      <form onSubmit={handleSubmit} noValidate>
        <FieldGroup>
          {formError && (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={Boolean(errors.name)}>
            <FieldLabel htmlFor="name">Nome</FieldLabel>
            <Input
              id="name"
              autoComplete="name"
              value={values.name}
              aria-invalid={Boolean(errors.name)}
              onChange={(event) => update('name', event.target.value)}
            />
            {errors.name && <FieldError>{errors.name}</FieldError>}
          </Field>
          <Field data-invalid={Boolean(errors.email)}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={values.email}
              aria-invalid={Boolean(errors.email)}
              onChange={(event) => update('email', event.target.value)}
            />
            {errors.email && <FieldError>{errors.email}</FieldError>}
          </Field>
          <Field data-invalid={Boolean(errors.password)}>
            <FieldLabel htmlFor="password">Senha</FieldLabel>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              value={values.password}
              aria-invalid={Boolean(errors.password)}
              onChange={(event) => update('password', event.target.value)}
            />
            {errors.password ? (
              <FieldError>{errors.password}</FieldError>
            ) : (
              <FieldDescription>Pelo menos {MIN_PASSWORD} caracteres.</FieldDescription>
            )}
          </Field>
          <Field data-invalid={Boolean(errors.confirmation)}>
            <FieldLabel htmlFor="confirmation">Confirmar senha</FieldLabel>
            <PasswordInput
              id="confirmation"
              autoComplete="new-password"
              value={values.confirmation}
              aria-invalid={Boolean(errors.confirmation)}
              onChange={(event) => update('confirmation', event.target.value)}
            />
            {errors.confirmation && <FieldError>{errors.confirmation}</FieldError>}
          </Field>
          <Button type="submit" disabled={signUp.isPending}>
            {signUp.isPending && <Spinner />}
            Criar conta
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Já tem conta?{' '}
            <Link to={loginLink} className="font-medium text-foreground underline underline-offset-4">
              Entrar
            </Link>
          </p>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
