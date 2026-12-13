const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']

export type TabAudioState = 'off' | 'live' | 'ended' | 'missing'

export interface CaptureOptions {
  includeTabAudio: boolean
  microphoneId: string | null
}

export function supportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') {
    return ''
  }
  return MIME_CANDIDATES.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? ''
}

export function extensionFor(mimeType: string): string {
  if (mimeType.includes('ogg')) {
    return 'ogg'
  }
  if (mimeType.includes('mp4')) {
    return 'm4a'
  }
  return 'webm'
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function recordingFilename(date: Date, mimeType: string): string {
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
  return `gravacao-${stamp}.${extensionFor(mimeType)}`
}

export function captureSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined' &&
    typeof AudioContext !== 'undefined'
  )
}

export function tabCaptureSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia)
}

export function isPermissionError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')
}

export function isMissingDevice(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'NotFoundError' || error.name === 'OverconstrainedError')
}

export function rmsLevel(analyser: AnalyserNode, buffer: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buffer)
  let sum = 0
  for (const sample of buffer) {
    const centered = (sample - 128) / 128
    sum += centered * centered
  }
  const rms = Math.sqrt(sum / buffer.length)
  return Math.min(1, rms * 4)
}

export function microphoneConstraints(microphoneId: string | null): MediaTrackConstraints {
  return {
    ...(microphoneId ? { deviceId: { exact: microphoneId } } : {}),
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  }
}

export async function listMicrophones(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return []
  }
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices.filter((device) => device.kind === 'audioinput' && device.deviceId)
}
