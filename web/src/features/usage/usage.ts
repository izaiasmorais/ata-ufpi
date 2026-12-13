import { useQuery } from '@tanstack/react-query'
import { getUsage } from '@/api/client.ts'
import type { ModalUsage, OpenRouterUsage, ProviderError, UsageResponse } from '@/api/types.ts'
import { formatUsd } from '@/lib/format.ts'
import { queryKeys } from '@/lib/queryKeys.ts'

export const USAGE_REFRESH_MS = 60_000

export interface ProviderSummary {
  key: 'modal' | 'openrouter'
  title: string
  shortTitle: string
  available: boolean
  used: number
  limit: number
  fraction: number
  headline: string
  compact: string
  note: string
}

function isError(value: ModalUsage | OpenRouterUsage | ProviderError): value is ProviderError {
  return 'error' in value
}

function fraction(used: number, limit: number): number {
  return limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0
}

const UNAVAILABLE = 'Indisponível agora'

export function summarizeUsage(usage: UsageResponse): ProviderSummary[] {
  const modal = usage.modal
  const openrouter = usage.openrouter
  const modalSummary: ProviderSummary = isError(modal)
    ? { key: 'modal', title: 'Modal (GPU e API)', shortTitle: 'Modal', available: false, used: 0, limit: 0, fraction: 0, headline: UNAVAILABLE, compact: UNAVAILABLE, note: '' }
    : {
        key: 'modal',
        title: 'Modal (GPU e API)',
        shortTitle: 'Modal',
        available: true,
        used: modal.metered_cost,
        limit: modal.monthly_credits,
        fraction: fraction(modal.metered_cost, modal.monthly_credits),
        headline: `${formatUsd(modal.metered_cost)} de ${formatUsd(modal.monthly_credits)} grátis este mês`,
        compact: `${formatUsd(modal.metered_cost)} / ${formatUsd(modal.monthly_credits)}`,
        note: `Cobrado: ${formatUsd(modal.billed_cost)}`,
      }
  const openrouterSummary: ProviderSummary = isError(openrouter)
    ? { key: 'openrouter', title: 'OpenRouter (LLMs)', shortTitle: 'OpenRouter', available: false, used: 0, limit: 0, fraction: 0, headline: UNAVAILABLE, compact: UNAVAILABLE, note: '' }
    : {
        key: 'openrouter',
        title: 'OpenRouter (LLMs)',
        shortTitle: 'OpenRouter',
        available: true,
        used: openrouter.total_usage,
        limit: openrouter.total_credits,
        fraction: fraction(openrouter.total_usage, openrouter.total_credits),
        headline: `${formatUsd(openrouter.total_usage)} de ${formatUsd(openrouter.total_credits)}`,
        compact: `${formatUsd(openrouter.total_usage)} / ${formatUsd(openrouter.total_credits)}`,
        note: `Restam ${formatUsd(Math.max(0, openrouter.total_credits - openrouter.total_usage))}`,
      }
  return [modalSummary, openrouterSummary]
}

export function useUsage(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.usage,
    queryFn: getUsage,
    enabled,
    refetchInterval: USAGE_REFRESH_MS,
    refetchIntervalInBackground: false,
  })
}
