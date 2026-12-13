import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import type { MeetingCard, SpeakerNames, User } from '../src/api/types.ts'
import { ADMIN_ID, type MockMeeting, advance, processingMeeting, seedMeetings } from './data.ts'

const SAMPLE_RATE = 8000

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.end(JSON.stringify(body))
}

function readBody(request: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => resolve(Buffer.concat(chunks)))
    request.on('error', reject)
  })
}

function multipartField(body: Buffer, name: string): string | null {
  const match = new RegExp(`name="${name}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`).exec(body.toString('latin1'))
  return match?.[1] ? Buffer.from(match[1], 'latin1').toString('utf8') : null
}

function multipartFilename(body: Buffer): string | null {
  const match = /filename="([^"]*)"/.exec(body.toString('latin1'))
  return match?.[1] ? Buffer.from(match[1], 'latin1').toString('utf8') : null
}

function silentWav(seconds: number): Buffer {
  const samples = Math.max(1, Math.round(seconds * SAMPLE_RATE))
  const buffer = Buffer.alloc(44 + samples, 128)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + samples, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(SAMPLE_RATE, 24)
  buffer.writeUInt32LE(SAMPLE_RATE, 28)
  buffer.writeUInt16LE(1, 32)
  buffer.writeUInt16LE(8, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(samples, 40)
  return buffer
}

function sendAudio(request: IncomingMessage, response: ServerResponse, audio: Buffer): void {
  response.setHeader('Content-Type', 'audio/wav')
  response.setHeader('Accept-Ranges', 'bytes')
  const range = /bytes=(\d*)-(\d*)/.exec(request.headers.range ?? '')
  if (!range) {
    response.statusCode = 200
    response.setHeader('Content-Length', audio.length)
    response.end(audio)
    return
  }
  const start = range[1] ? Number(range[1]) : 0
  const end = range[2] ? Math.min(Number(range[2]), audio.length - 1) : audio.length - 1
  response.statusCode = 206
  response.setHeader('Content-Range', `bytes ${start}-${end}/${audio.length}`)
  response.setHeader('Content-Length', end - start + 1)
  response.end(audio.subarray(start, end + 1))
}

function card(meeting: MockMeeting): MeetingCard {
  const { detail } = meeting
  const labels = Object.keys(detail.naming ?? {})
  const names = labels.map((label) => detail.names?.[label] ?? detail.naming?.[label]?.name ?? null)
  return {
    id: detail.job.id,
    title: detail.job.title ?? detail.job.id,
    filename: detail.job.filename,
    size: meeting.size,
    status: detail.job.status,
    created_at: detail.job.created_at ?? new Date().toISOString(),
    finished_at: detail.job.finished_at ?? null,
    duration: detail.job.duration,
    speakers: labels.length,
    participants: names.filter((name): name is string => Boolean(name)),
    with_llm: detail.job.with_llm,
    progress: detail.job.progress,
    error: detail.job.error,
  }
}

const SESSION_COOKIE = 'ata_session'

function sessionToken(request: IncomingMessage): string | null {
  const match = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`).exec(request.headers.cookie ?? '')
  return match?.[1] ?? null
}

function setSession(response: ServerResponse, token: string | null): void {
  response.setHeader(
    'Set-Cookie',
    token
      ? `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`
      : `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`,
  )
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  try {
    const parsed: unknown = JSON.parse((await readBody(request)).toString('utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function nameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? email
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function mockUsage() {
  return {
    checked_at: new Date().toISOString(),
    modal: {
      metered_cost: 1.7,
      billed_cost: 0,
      adjustments: {},
      breakdown: { 'Ephemeral Apps': 1.05, 'Deployed Apps': 0.65, Volumes: 0, 'Network Egress': 0.004, 'LLM Tokens': 0 },
      monthly_credits: 30,
    },
    openrouter: { total_credits: 10, total_usage: 0.44 },
  }
}

function isSpeakerNames(value: unknown): value is SpeakerNames {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every((name) => name === null || typeof name === 'string')
  )
}

export function mockApiPlugin(): Plugin {
  const meetings = seedMeetings()
  const audioCache = new Map<string, Buffer>()
  const users = new Map<string, User>([
    [
      'admin@ata.local',
      { id: ADMIN_ID, name: 'Izaías Morais', email: 'admin@ata.local', is_admin: true, created_at: new Date(Date.now() - 86_400_000 * 10).toISOString() },
    ],
  ])
  const sessions = new Map<string, string>()

  function currentUser(request: IncomingMessage): User | null {
    const token = sessionToken(request)
    const email = token ? sessions.get(token) : undefined
    return email ? (users.get(email) ?? null) : null
  }

  function startSession(response: ServerResponse, user: User): void {
    const token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
    sessions.set(token, user.email)
    setSession(response, token)
    sendJson(response, 200, user)
  }

  async function handleAuth(request: IncomingMessage, response: ServerResponse, action: string | undefined): Promise<void> {
    const method = request.method ?? 'GET'
    if (action === 'me' && method === 'GET') {
      const user = currentUser(request)
      if (user) {
        sendJson(response, 200, user)
      } else {
        sendJson(response, 401, { detail: 'not_authenticated' })
      }
      return
    }
    if (action === 'dev-login' && method === 'GET') {
      const admin = users.get('admin@ata.local')
      const next = new URL(request.url ?? '/', 'http://localhost').searchParams.get('next') ?? '/'
      if (admin) {
        const token = Math.random().toString(36).slice(2)
        sessions.set(token, admin.email)
        setSession(response, token)
      }
      response.statusCode = 302
      response.setHeader('Location', next.startsWith('/') && !next.startsWith('//') ? next : '/')
      response.end()
      return
    }
    if (action === 'logout' && method === 'POST') {
      const token = sessionToken(request)
      if (token) {
        sessions.delete(token)
      }
      setSession(response, null)
      sendJson(response, 200, { ok: true })
      return
    }
    const body = await readJson(request)
    const email = text(body.email).toLowerCase()
    const password = typeof body.password === 'string' ? body.password : ''
    if (action === 'login' && method === 'POST') {
      if (!email || !password) {
        sendJson(response, 401, { detail: 'invalid_credentials' })
        return
      }
      const user = users.get(email) ?? {
        id: `user-${users.size + 1}`,
        name: nameFromEmail(email),
        email,
        is_admin: false,
        created_at: new Date().toISOString(),
      }
      users.set(email, user)
      startSession(response, user)
      return
    }
    if (action === 'signup' && method === 'POST') {
      const name = text(body.name)
      if (!name) {
        sendJson(response, 400, { detail: 'name_required' })
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        sendJson(response, 400, { detail: 'invalid_email' })
      } else if (password.length < 8) {
        sendJson(response, 400, { detail: 'weak_password' })
      } else if (users.has(email)) {
        sendJson(response, 409, { detail: 'email_taken' })
      } else {
        const user: User = { id: `user-${users.size + 1}`, name, email, is_admin: false, created_at: new Date().toISOString() }
        users.set(email, user)
        startSession(response, user)
      }
      return
    }
    sendJson(response, 405, { detail: 'method not allowed' })
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts[0] !== 'api') {
      return false
    }
    if (parts[1] === 'auth') {
      await handleAuth(request, response, parts[2])
      return true
    }
    if (parts[1] !== 'meetings' && parts[1] !== 'usage') {
      return false
    }
    const user = currentUser(request)
    if (!user) {
      sendJson(response, 401, { detail: 'not_authenticated' })
      return true
    }
    if (parts[1] === 'usage') {
      if (user.is_admin) {
        sendJson(response, 200, mockUsage())
      } else {
        sendJson(response, 403, { detail: 'admin_only' })
      }
      return true
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
    for (const meeting of meetings.values()) {
      advance(meeting)
    }
    const method = request.method ?? 'GET'
    const id = parts[2]
    const action = parts[3]

    if (!id) {
      if (method === 'GET') {
        const cards = [...meetings.values()]
          .filter((meeting) => user.is_admin || meeting.owner === user.id)
          .map(card).sort((a, b) => b.created_at.localeCompare(a.created_at))
        sendJson(response, 200, cards)
        return true
      }
      if (method === 'POST') {
        const body = await readBody(request)
        const newId = Math.random().toString(16).slice(2, 14)
        const filename = multipartFilename(body) ?? 'reuniao.m4a'
        const title = multipartField(body, 'title') ?? filename.replace(/\.[^.]+$/, '')
        const created = processingMeeting(newId, title, filename, body.length, user.id)
        const participants = multipartField(body, 'participants')
        if (participants) {
          created.detail.job.participants = participants.split(/[\n,;]+/).map((name) => name.trim()).filter(Boolean)
        }
        meetings.set(newId, created)
        sendJson(response, 200, { id: newId })
        return true
      }
    }

    const found = id ? meetings.get(id) : undefined
    const meeting = found && (user.is_admin || found.owner === user.id) ? found : undefined
    if (!id || !meeting) {
      sendJson(response, 404, { detail: 'meeting not found' })
      return true
    }

    if (!action && method === 'GET') {
      sendJson(response, 200, meeting.detail)
      return true
    }
    if (!action && method === 'DELETE') {
      meetings.delete(id)
      sendJson(response, 200, { ok: true })
      return true
    }
    if (action === 'audio' && method === 'GET') {
      const duration = meeting.detail.job.duration
      if (!duration) {
        sendJson(response, 404, { detail: 'audio not ready' })
        return true
      }
      const audio = audioCache.get(id) ?? silentWav(duration)
      audioCache.set(id, audio)
      sendAudio(request, response, audio)
      return true
    }
    if (action === 'names' && method === 'PUT') {
      const parsed: unknown = JSON.parse((await readBody(request)).toString('utf8'))
      const names = parsed && typeof parsed === 'object' && 'names' in parsed ? parsed.names : null
      if (!isSpeakerNames(names)) {
        sendJson(response, 422, { detail: 'invalid names' })
        return true
      }
      meeting.detail.names = names
      sendJson(response, 200, { ok: true })
      return true
    }
    if (action === 'summary' && method === 'POST') {
      meeting.detail.job.status = 'summarizing'
      meeting.summaryReadyAt = Date.now() + 5000
      sendJson(response, 200, { ok: true })
      return true
    }
    sendJson(response, 405, { detail: 'method not allowed' })
    return true
  }

  return {
    name: 'ata-mock-api',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        handle(request, response)
          .then((handled) => {
            if (!handled) {
              next()
            }
          })
          .catch((error: unknown) => sendJson(response, 500, { detail: String(error) }))
      })
    },
  }
}
