import type {
  CreateMeetingInput,
  LoginInput,
  MeetingCard,
  MeetingDetail,
  SignupInput,
  SpeakerNames,
  UsageResponse,
  User,
} from '@/api/types.ts'

export const API_BASE = '/api'

const DETAIL_MESSAGES: Record<string, string> = {
  'meeting not found': 'Reunião não encontrada.',
  meeting_not_found: 'Reunião não encontrada.',
  'audio not ready': 'O áudio ainda não está pronto.',
  name_required: 'Informe o seu nome.',
  invalid_email: 'Informe um email válido.',
  weak_password: 'A senha precisa ter pelo menos 8 caracteres.',
  email_taken: 'Já existe uma conta com este email.',
  invalid_credentials: 'Email ou senha incorretos.',
  not_authenticated: 'Sua sessão expirou. Entre de novo para continuar.',
  admin_only: 'Só a conta de administração pode ver isso.',
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

let unauthenticatedHandler: (() => void) | null = null

export function setUnauthenticatedHandler(handler: (() => void) | null) {
  unauthenticatedHandler = handler
}

function fallbackMessage(status: number): string {
  if (status === 0) {
    return 'Não foi possível falar com o servidor. Verifique a conexão.'
  }
  if (status === 401) {
    return DETAIL_MESSAGES.not_authenticated ?? 'Entre de novo para continuar.'
  }
  if (status >= 500) {
    return 'O servidor teve um problema. Tente de novo em instantes.'
  }
  return 'Não foi possível concluir a ação.'
}

function toApiError(status: number, detail: unknown, path: string): ApiError {
  const code = typeof detail === 'string' ? detail : ''
  const message = DETAIL_MESSAGES[code] ?? fallbackMessage(status)
  if (status === 401 && !path.startsWith('/auth/')) {
    unauthenticatedHandler?.()
  }
  return new ApiError(status, code, message)
}

async function readDetail(response: Response): Promise<unknown> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && 'detail' in body) {
      return body.detail
    }
    return null
  } catch {
    return null
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { credentials: 'same-origin', ...init })
  } catch {
    throw new ApiError(0, 'network_error', fallbackMessage(0))
  }
  if (!response.ok) {
    throw toApiError(response.status, await readDetail(response), path)
  }
  return (await response.json()) as T
}

function jsonBody(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

export function getMe(): Promise<User> {
  return request<User>('/auth/me')
}

export function login(input: LoginInput): Promise<User> {
  return request<User>('/auth/login', jsonBody(input))
}

export function signup(input: SignupInput): Promise<User> {
  return request<User>('/auth/signup', jsonBody(input))
}

export function logout(): Promise<{ ok: boolean }> {
  return request('/auth/logout', { method: 'POST' })
}

export function getUsage(): Promise<UsageResponse> {
  return request<UsageResponse>('/usage')
}

export function listMeetings(): Promise<MeetingCard[]> {
  return request<MeetingCard[]>('/meetings')
}

export function getMeeting(id: string): Promise<MeetingDetail> {
  return request<MeetingDetail>(`/meetings/${encodeURIComponent(id)}`)
}

export function meetingAudioUrl(id: string): string {
  return `${API_BASE}/meetings/${encodeURIComponent(id)}/audio`
}

export function saveSpeakerNames(id: string, names: SpeakerNames): Promise<{ ok: boolean }> {
  return request(`/meetings/${encodeURIComponent(id)}/names`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ names }),
  })
}

export function regenerateSummary(id: string): Promise<{ ok: boolean }> {
  return request(`/meetings/${encodeURIComponent(id)}/summary`, { method: 'POST' })
}

export function deleteMeeting(id: string): Promise<{ ok: boolean }> {
  return request(`/meetings/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function createMeeting(input: CreateMeetingInput, onProgress: (fraction: number) => void): Promise<{ id: string }> {
  const path = '/meetings'
  const form = new FormData()
  form.append('file', input.file)
  if (input.title) {
    form.append('title', input.title)
  }
  if (input.numSpeakers) {
    form.append('num_speakers', String(input.numSpeakers))
  }
  if (input.participants) {
    form.append('participants', input.participants)
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}${path}`)
    xhr.responseType = 'json'
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded / event.total)
      }
    })
    xhr.addEventListener('load', () => {
      const body: unknown = xhr.response
      if (xhr.status >= 200 && xhr.status < 300 && body && typeof body === 'object' && 'id' in body && typeof body.id === 'string') {
        resolve({ id: body.id })
        return
      }
      const detail = body && typeof body === 'object' && 'detail' in body ? body.detail : null
      reject(toApiError(xhr.status, detail, path))
    })
    xhr.addEventListener('error', () => reject(new ApiError(0, 'network_error', fallbackMessage(0))))
    xhr.addEventListener('abort', () => reject(new ApiError(0, 'aborted', 'Envio cancelado.')))
    xhr.send(form)
  })
}
