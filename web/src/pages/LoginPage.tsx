import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError, login } from '@/api/client.ts'
import { PasswordInput } from '@/components/PasswordInput.tsx'
import { AuthLayout } from '@/components/layout/AuthLayout.tsx'
import { Alert, AlertDescription } from '@/components/ui/alert.tsx'
import { Button } from '@/components/ui/button.tsx'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field.tsx'
import { Input } from '@/components/ui/input.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'
import { PATHS } from '@/lib/paths.ts'
import { useSetCurrentUser } from '@/session/currentUser.ts'

const IS_MOCK_API = import.meta.env.VITE_MOCK_API === 'true'

export function LoginPage() {
  const [searchParams] = useSearchParams()
  const expired = searchParams.get('expired') === '1'
  const setCurrentUser = useSetCurrentUser()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const signIn = useMutation({ mutationFn: login, onSuccess: (user) => setCurrentUser(user) })

  const emailError = submitted && !email.trim() ? 'Informe o seu email.' : null
  const passwordError = submitted && !password ? 'Informe a sua senha.' : null
  const formError = signIn.error
    ? signIn.error instanceof ApiError
      ? signIn.error.message
      : 'Não foi possível entrar. Tente de novo.'
    : null

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    if (!email.trim() || !password) {
      return
    }
    signIn.mutate({ email: email.trim(), password })
  }

  const next = searchParams.get('next')
  const signupLink = next ? `${PATHS.signup}?${new URLSearchParams({ next })}` : PATHS.signup

  return (
    <AuthLayout title="Entrar" description="Acesse as suas reuniões, transcrições e resumos.">
      <form onSubmit={handleSubmit} noValidate>
        <FieldGroup>
          {expired && !formError && (
            <Alert>
              <AlertDescription>Sua sessão expirou. Entre de novo para continuar.</AlertDescription>
            </Alert>
          )}
          {IS_MOCK_API && !expired && !formError && (
            <Alert>
              <AlertDescription>API simulada: qualquer email e senha entram. A conta admin@ata.local é a administradora.</AlertDescription>
            </Alert>
          )}
          {formError && (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={Boolean(emailError)}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              aria-invalid={Boolean(emailError)}
              onChange={(event) => setEmail(event.target.value)}
            />
            {emailError && <FieldError>{emailError}</FieldError>}
          </Field>
          <Field data-invalid={Boolean(passwordError)}>
            <FieldLabel htmlFor="password">Senha</FieldLabel>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              value={password}
              aria-invalid={Boolean(passwordError)}
              onChange={(event) => setPassword(event.target.value)}
            />
            {passwordError && <FieldError>{passwordError}</FieldError>}
          </Field>
          <Button type="submit" disabled={signIn.isPending}>
            {signIn.isPending && <Spinner />}
            Entrar
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Ainda não tem conta?{' '}
            <Link to={signupLink} className="font-medium text-foreground underline underline-offset-4">
              Criar conta
            </Link>
          </p>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
