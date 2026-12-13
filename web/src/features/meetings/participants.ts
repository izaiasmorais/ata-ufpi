export function cleanParticipants(value: string): string | undefined {
  const names = value
    .split(/[\n,;]+/)
    .map((name) => name.trim())
    .filter(Boolean)
  return names.length > 0 ? names.join('\n') : undefined
}
