export type MeetingStatus =
  | 'queued'
  | 'preprocessing'
  | 'transcribing'
  | 'transcribed'
  | 'identifying_speakers'
  | 'summarizing'
  | 'done'
  | 'error'

export type ProgressStage = 'queued' | 'preprocessing' | 'transcribing' | 'identifying_speakers' | 'summarizing' | 'done' | 'error'

export type StepState = 'done' | 'active' | 'pending' | 'error'

export interface ProgressStep {
  stage: ProgressStage
  state: StepState
  started_at: string | null
  expected_seconds: number
  seconds?: number
}

export interface JobProgress {
  percent: number
  stage: ProgressStage
  stage_elapsed_seconds: number
  eta_seconds: number
  elapsed_seconds: number | null
  steps: ProgressStep[]
}

export interface JobEvent {
  status: MeetingStatus
  at: string
}

export interface MeetingCard {
  id: string
  title: string
  filename?: string
  size?: number
  status: MeetingStatus
  created_at: string
  finished_at?: string | null
  duration?: number
  speakers: number
  participants: string[]
  with_llm?: boolean
  progress?: JobProgress
  error?: string
}

export interface MeetingJob {
  id: string
  title?: string
  filename?: string
  size?: number
  status: MeetingStatus
  created_at?: string
  finished_at?: string | null
  duration?: number
  timings?: Record<string, number>
  with_llm?: boolean
  participants?: string[]
  progress?: JobProgress
  events?: JobEvent[]
  error?: string
}

export interface Word {
  text: string
  start: number
  end: number
}

export interface Turn {
  speaker: string
  start: number
  end: number
  text: string
  words?: Word[]
}

export interface SpeakerGuess {
  name: string | null
  confidence: number
  evidence: string[]
}

export type Naming = Record<string, SpeakerGuess>

export type SpeakerNames = Record<string, string | null>

export interface Decision {
  decision: string
  proposed_by: string | null
}

export interface Position {
  participant: string
  position: string
}

export interface Task {
  task: string
  owner: string | null
  deadline: string | null
}

export interface StructuredSummary {
  overview: string
  decisions: Decision[]
  positions: Position[]
  tasks: Task[]
}

export interface MeetingSummary {
  structured: StructuredSummary
  text: string
}

export interface MeetingDetail {
  job: MeetingJob
  turns: Turn[]
  naming: Naming | null
  names: SpeakerNames | null
  summary: MeetingSummary | null
}

export interface CreateMeetingInput {
  file: File
  title?: string
  participants?: string
  numSpeakers?: number
}

export interface ProviderError {
  error: string
}

export interface ModalUsage {
  metered_cost: number
  billed_cost: number
  adjustments?: Record<string, number>
  breakdown?: Record<string, number>
  monthly_credits: number
}

export interface OpenRouterUsage {
  total_credits: number
  total_usage: number
}

export interface UsageResponse {
  checked_at: string
  modal: ModalUsage | ProviderError
  openrouter: OpenRouterUsage | ProviderError
}

export interface User {
  id: string
  name: string
  email: string
  is_admin: boolean
  created_at: string
}

export interface SignupInput {
  name: string
  email: string
  password: string
}

export interface LoginInput {
  email: string
  password: string
}
