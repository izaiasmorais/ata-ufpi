import type {
  JobEvent,
  JobProgress,
  MeetingDetail,
  MeetingStatus,
  Naming,
  ProgressStage,
  ProgressStep,
  StructuredSummary,
  Turn,
} from '../src/api/types.ts'

export const ADMIN_ID = 'user-admin'

export interface MockMeeting {
  detail: MeetingDetail
  owner: string
  size: number
  processingStartedAt: number | null
  summaryReadyAt: number | null
  speed: number
  failAt: ProgressStage | null
}

function daysAgoAt(days: number, hour: number, minute: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(hour, minute, 0, 0)
  return date.toISOString()
}

function wordDuration(token: string): number {
  return 0.16 + token.replace(/[^\p{L}\p{N}]/gu, '').length * 0.055
}

function buildTurns(lines: [string, number, string][]): Turn[] {
  let cursor = 2
  return lines.map(([speaker, pause, text]) => {
    cursor += pause
    const start = cursor
    const words = text.split(/\s+/).map((token) => {
      const begin = cursor
      const end = begin + wordDuration(token)
      cursor = end + (/[.,;:?!]$/.test(token) ? 0.32 : 0.06)
      return { text: token, start: Number(begin.toFixed(2)), end: Number(end.toFixed(2)) }
    })
    const end = words[words.length - 1]?.end ?? start
    cursor = end + 0.5
    return { speaker, start: Number(start.toFixed(2)), end, text, words }
  })
}

function totalDuration(turns: Turn[]): number {
  return Math.ceil((turns[turns.length - 1]?.end ?? 0) + 3)
}

const planningTurns = buildTurns([
  ['SPEAKER_00', 0.3, 'Bom dia, pessoal. Vamos começar? Hoje a pauta é o planejamento do semestre e a divisão das entregas do projeto.'],
  ['SPEAKER_01', 0.6, 'Bom dia, Ana. Antes de começar, eu queria lembrar que a apresentação parcial ficou para o dia doze.'],
  ['SPEAKER_00', 0.4, 'Isso, obrigada, Pedro. Então a primeira coisa é fechar o cronograma até lá. Carla, você trouxe a planilha?'],
  ['SPEAKER_02', 0.8, 'Trouxe sim. Eu separei em três blocos: coleta dos dados, experimentos e escrita. A coleta é o que mais me preocupa.'],
  ['SPEAKER_01', 0.5, 'A coleta eu consigo assumir. Já tenho acesso às gravações da câmara municipal e às atas oficiais.'],
  ['SPEAKER_03', 1.1, 'Pedro, só um cuidado: algumas sessões têm áudio muito ruim. Talvez valha filtrar por qualidade antes.'],
  ['SPEAKER_01', 0.3, 'Faz sentido, Rafael. Eu faço uma triagem e descarto o que estiver abaixo do mínimo.'],
  ['SPEAKER_02', 0.7, 'E os experimentos? A gente precisa decidir se roda tudo na nuvem ou na máquina do laboratório.'],
  ['SPEAKER_03', 0.4, 'Eu defendo a nuvem. A máquina do laboratório está ocupada até o fim do mês, e o custo estimado é baixo.'],
  ['SPEAKER_00', 0.9, 'Concordo com o Rafael. Fica decidido: experimentos na nuvem, com limite de gasto de cinquenta reais.'],
  ['SPEAKER_04', 0.5, 'Desculpem o atraso. Perdi alguma coisa importante?'],
  ['SPEAKER_00', 0.6, 'Só o cronograma e a decisão da nuvem. Depois eu te mando o resumo.'],
  ['SPEAKER_02', 0.4, 'Para a escrita, eu sugiro que cada um escreva a seção do que executou. Eu fico com a metodologia.'],
  ['SPEAKER_00', 0.8, 'Ótimo. Eu revejo a introdução e junto tudo até sexta. Mais alguma coisa? Então encerramos. Obrigada a todos.'],
])

const planningNaming: Naming = {
  SPEAKER_00: { name: 'Ana', confidence: 0.92, evidence: ['Bom dia, Ana.', 'Isso, obrigada, Pedro.'] },
  SPEAKER_01: { name: 'Pedro', confidence: 0.88, evidence: ['Isso, obrigada, Pedro.', 'Pedro, só um cuidado'] },
  SPEAKER_02: { name: 'Carla', confidence: 0.81, evidence: ['Carla, você trouxe a planilha?'] },
  SPEAKER_03: { name: 'Rafael', confidence: 0.74, evidence: ['Faz sentido, Rafael.', 'Concordo com o Rafael.'] },
  SPEAKER_04: { name: null, confidence: 0, evidence: [] },
}

const planningSummary: StructuredSummary = {
  overview:
    'Reunião de planejamento do semestre. O grupo fechou o cronograma até a apresentação parcial do dia 12, dividiu as entregas entre coleta, experimentos e escrita, e decidiu rodar os experimentos na nuvem com limite de gasto.',
  decisions: [
    { decision: 'Rodar os experimentos na nuvem, com limite de gasto de R$ 50.', proposed_by: 'Rafael' },
    { decision: 'Cada pessoa escreve a seção correspondente ao que executou.', proposed_by: 'Carla' },
  ],
  positions: [
    { participant: 'Ana', position: 'Conduziu a reunião e ficou com a revisão da introdução e a junção do texto.' },
    { participant: 'Pedro', position: 'Assumiu a coleta das gravações e atas da câmara municipal.' },
    { participant: 'Carla', position: 'Preocupada com a coleta; propôs dividir a escrita por responsável.' },
    { participant: 'Rafael', position: 'Defendeu a nuvem por causa da máquina ocupada e do custo baixo.' },
  ],
  tasks: [
    { task: 'Coletar gravações e atas, com triagem por qualidade de áudio.', owner: 'Pedro', deadline: null },
    { task: 'Escrever a seção de metodologia.', owner: 'Carla', deadline: null },
    { task: 'Revisar a introdução e juntar o texto.', owner: 'Ana', deadline: 'sexta-feira' },
    { task: 'Enviar o resumo da reunião para quem chegou atrasado.', owner: 'Ana', deadline: null },
  ],
}

const committeeTurns = buildTurns([
  ['SPEAKER_00', 0.3, 'Declaro aberta a reunião da Comissão de Educação. Concedo a palavra à Deputada Helena Prado, relatora do projeto.'],
  ['SPEAKER_01', 0.6, 'Obrigada, Senhor Presidente. O parecer é favorável, com duas emendas que ampliam o prazo de adaptação das escolas.'],
  ['SPEAKER_00', 0.4, 'Obrigado, Deputada. Com a palavra o Deputado João Ribeiro.'],
  ['SPEAKER_02', 0.8, 'Presidente Marcos, eu acompanho a relatora, mas peço vista para analisar o impacto orçamentário da segunda emenda.'],
  ['SPEAKER_00', 0.5, 'Vista concedida. Convido agora a senhora Lúcia Fernandes, diretora da rede municipal, para a sua exposição.'],
  ['SPEAKER_03', 1.1, 'Bom dia a todos. Na nossa rede, o maior obstáculo é a formação de professores. Sem ela, o prazo não se cumpre.'],
  ['SPEAKER_04', 0.3, 'Pela ordem, Presidente. Só para registrar a presença da bancada do estado.'],
  ['SPEAKER_00', 0.7, 'Registrado. O projeto volta à pauta na próxima reunião. Nada mais havendo, declaro encerrada a reunião.'],
])

const committeeNaming: Naming = {
  SPEAKER_00: { name: 'Marcos Andrade', confidence: 0.86, evidence: ['Presidente Marcos, eu acompanho a relatora'] },
  SPEAKER_01: { name: 'Helena Prado', confidence: 0.95, evidence: ['Concedo a palavra à Deputada Helena Prado'] },
  SPEAKER_02: { name: 'João Ribeiro', confidence: 0.93, evidence: ['Com a palavra o Deputado João Ribeiro.'] },
  SPEAKER_03: { name: 'Lúcia Fernandes', confidence: 0.9, evidence: ['Convido agora a senhora Lúcia Fernandes'] },
  SPEAKER_04: { name: null, confidence: 0, evidence: [] },
}

const committeeSummary: StructuredSummary = {
  overview:
    'Reunião da Comissão de Educação sobre o projeto de adaptação das escolas. A relatora apresentou parecer favorável com duas emendas, houve pedido de vista e uma exposição sobre formação de professores.',
  decisions: [
    { decision: 'Concedida vista ao Deputado João Ribeiro; o projeto volta à pauta na próxima reunião.', proposed_by: 'Marcos Andrade' },
  ],
  positions: [
    { participant: 'Helena Prado', position: 'Parecer favorável, com emendas que ampliam o prazo de adaptação.' },
    { participant: 'João Ribeiro', position: 'Acompanha a relatora, mas quer analisar o impacto orçamentário.' },
    { participant: 'Lúcia Fernandes', position: 'A formação de professores é o principal obstáculo para cumprir o prazo.' },
  ],
  tasks: [{ task: 'Analisar o impacto orçamentário da segunda emenda.', owner: 'João Ribeiro', deadline: 'próxima reunião' }],
}

export function renderSummaryText(summary: StructuredSummary): string {
  return summary.overview
}

const EXPECTED: Record<ProgressStage, number> = {
  queued: 12,
  preprocessing: 25,
  transcribing: 260,
  identifying_speakers: 45,
  summarizing: 35,
  done: 0,
  error: 0,
}

const FULL_STAGES: ProgressStage[] = ['queued', 'preprocessing', 'transcribing', 'identifying_speakers', 'summarizing']
const TRANSCRIPTION_STAGES: ProgressStage[] = ['queued', 'preprocessing', 'transcribing']

function stagesOf(meeting: MockMeeting): ProgressStage[] {
  return meeting.detail.job.with_llm === false ? TRANSCRIPTION_STAGES : FULL_STAGES
}

function iso(milliseconds: number): string {
  return new Date(milliseconds).toISOString()
}

function done(
  id: string,
  title: string,
  createdAt: string,
  duration: number,
  turns: Turn[],
  naming: Naming,
  summary: StructuredSummary,
): MockMeeting {
  const created = Date.parse(createdAt)
  const participants = Object.values(naming)
    .map((guess) => guess.name)
    .filter((name): name is string => Boolean(name))
  return {
    detail: {
      job: {
        id,
        title,
        filename: `${id}.m4a`,
        status: 'done',
        created_at: createdAt,
        finished_at: iso(created + 360_000),
        duration,
        size: Math.round(duration * 16_000),
        with_llm: true,
        participants,
      },
      turns,
      naming,
      names: null,
      summary: { structured: summary, text: renderSummaryText(summary) },
    },
    owner: ADMIN_ID,
    size: Math.round(duration * 16_000),
    processingStartedAt: null,
    summaryReadyAt: null,
    speed: 1,
    failAt: null,
  }
}

export function processingMeeting(id: string, title: string, filename: string, size: number, owner: string): MockMeeting {
  return {
    detail: {
      job: { id, title, filename, size, status: 'queued', created_at: new Date().toISOString(), with_llm: true },
      turns: [],
      naming: null,
      names: null,
      summary: null,
    },
    owner,
    size,
    processingStartedAt: Date.now(),
    summaryReadyAt: null,
    speed: 8,
    failAt: null,
  }
}

function seeded(id: string, title: string, offsetSeconds: number, options: Partial<Pick<MockMeeting, 'failAt'>> & { withLlm?: boolean } = {}): MockMeeting {
  const meeting = processingMeeting(id, title, `${id}.m4a`, 30_000_000 + offsetSeconds * 40_000, ADMIN_ID)
  meeting.speed = 0.25
  meeting.processingStartedAt = Date.now() - (offsetSeconds / meeting.speed) * 1000
  meeting.detail.job.created_at = iso(meeting.processingStartedAt)
  meeting.detail.job.with_llm = options.withLlm ?? true
  meeting.failAt = options.failAt ?? null
  return meeting
}

export function seedMeetings(): Map<string, MockMeeting> {
  const meetings = new Map<string, MockMeeting>()
  const items = [
    seeded('queued0001', 'Conselho de classe do 3º ano', 4),
    seeded('prep000002', 'Entrevista com a coordenação', 20),
    seeded('transc0003', 'Alinhamento do projeto ATA', 140),
    seeded('naming0004', 'Reunião do grêmio estudantil', 330),
    seeded('summar0005', 'Sessão da câmara municipal', 352),
    seeded('trans00006', 'Aula gravada de metodologia', 90, { withLlm: false }),
    seeded('failed0007', 'Gravação com áudio corrompido', 60, { failAt: 'transcribing' }),
    done('planning2026', 'Planejamento do semestre', daysAgoAt(1, 14, 45), totalDuration(planningTurns), planningTurns, planningNaming, planningSummary),
    done(
      'committee0412',
      'Comissão de Educação: projeto de adaptação das escolas',
      daysAgoAt(3, 10, 0),
      totalDuration(committeeTurns),
      committeeTurns,
      committeeNaming,
      committeeSummary,
    ),
  ]
  for (const meeting of items) {
    meetings.set(meeting.detail.job.id, meeting)
  }
  return meetings
}

const STAGE_STATUS: Record<ProgressStage, MeetingStatus> = {
  queued: 'queued',
  preprocessing: 'preprocessing',
  transcribing: 'transcribing',
  identifying_speakers: 'identifying_speakers',
  summarizing: 'summarizing',
  done: 'done',
  error: 'error',
}

function finish(meeting: MockMeeting, finishedAt: number): void {
  const { job } = meeting.detail
  job.status = 'done'
  job.finished_at = iso(finishedAt)
  job.duration = totalDuration(planningTurns)
  meeting.processingStartedAt = null
  meeting.detail.turns = planningTurns
  if (job.with_llm !== false) {
    meeting.detail.naming = planningNaming
    meeting.detail.summary = { structured: planningSummary, text: renderSummaryText(planningSummary) }
  }
}

export function advance(meeting: MockMeeting): void {
  const now = Date.now()
  const { job } = meeting.detail
  if (meeting.summaryReadyAt !== null) {
    if (now >= meeting.summaryReadyAt) {
      job.status = 'done'
      meeting.summaryReadyAt = null
    }
    return
  }
  if (meeting.processingStartedAt === null) {
    return
  }
  const stages = stagesOf(meeting)
  const elapsed = ((now - meeting.processingStartedAt) / 1000) * meeting.speed
  let cursor = 0
  const steps: ProgressStep[] = []
  const events: JobEvent[] = []
  let activeStage: ProgressStage | null = null
  let stageElapsed = 0
  let failed = false
  for (const stage of stages) {
    const expected = EXPECTED[stage]
    const realExpected = Math.round(expected / meeting.speed)
    const startedAt = meeting.processingStartedAt + (cursor / meeting.speed) * 1000
    if (failed || activeStage) {
      steps.push({ stage, state: 'pending', started_at: null, expected_seconds: realExpected })
      continue
    }
    if (elapsed < cursor + expected || meeting.failAt === stage) {
      activeStage = stage
      stageElapsed = Math.max(0, elapsed - cursor)
      events.push({ status: STAGE_STATUS[stage], at: iso(startedAt) })
      if (meeting.failAt === stage && stageElapsed > 8) {
        failed = true
        steps.push({ stage, state: 'error', started_at: iso(startedAt), expected_seconds: realExpected, seconds: 8 })
        events.push({ status: 'error', at: iso(startedAt + 8000) })
        continue
      }
      steps.push({ stage, state: 'active', started_at: iso(startedAt), expected_seconds: realExpected })
    } else {
      steps.push({ stage, state: 'done', started_at: iso(startedAt), expected_seconds: realExpected, seconds: realExpected })
      events.push({ status: STAGE_STATUS[stage], at: iso(startedAt) })
    }
    cursor += expected
  }
  job.events = events
  if (stages.indexOf('preprocessing') < steps.findIndex((step) => step.state !== 'done') || !activeStage) {
    job.duration = job.duration ?? 2_460
  }
  if (!activeStage) {
    finish(meeting, now)
    job.events = [...events, { status: 'done', at: iso(now) }]
    job.progress = undefined
    return
  }
  const total = stages.reduce((sum, stage) => sum + EXPECTED[stage], 0)
  const doneSeconds = steps.filter((step) => step.state === 'done').reduce((sum, step) => sum + EXPECTED[step.stage], 0)
  const activeExpected = EXPECTED[activeStage]
  const activeShare = Math.min(0.95, stageElapsed / activeExpected) * activeExpected
  const remaining = total - doneSeconds - Math.min(stageElapsed, activeExpected * 0.95)
  if (failed) {
    job.status = 'error'
    job.error = 'RuntimeError: ffmpeg could not decode audio stream (invalid data found when processing input)'
    job.finished_at = iso(meeting.processingStartedAt + (cursor / meeting.speed) * 1000 + 8000)
    meeting.processingStartedAt = null
  } else {
    job.status = STAGE_STATUS[activeStage]
  }
  const progress: JobProgress = {
    percent: Math.round(((doneSeconds + activeShare) / total) * 1000) / 10,
    stage: failed ? 'error' : activeStage,
    stage_elapsed_seconds: Math.round(stageElapsed / meeting.speed),
    eta_seconds: failed ? 0 : Math.max(5, Math.round(remaining / meeting.speed)),
    elapsed_seconds: Math.round((now - Date.parse(job.created_at ?? iso(now))) / 1000),
    steps,
  }
  job.progress = progress
}
