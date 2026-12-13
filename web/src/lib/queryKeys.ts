export const queryKeys = {
  me: ['me'] as const,
  meetings: ['meetings'] as const,
  usage: ['usage'] as const,
  meeting: (id: string) => ['meeting', id] as const,
}
