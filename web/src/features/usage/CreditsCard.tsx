import { Progress } from '@/components/ui/progress.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'
import { type ProviderSummary, summarizeUsage, useUsage } from '@/features/usage/usage.ts'
import { useCurrentUser } from '@/session/currentUser.ts'
import { formatPercent, formatTime } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

function ProviderRow({ provider }: { provider: ProviderSummary }) {
  const high = provider.fraction >= 0.8

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{provider.title}</span>
        {provider.available && (
          <span className={cn('text-xs tabular-nums', high ? 'text-warning-text' : 'text-muted-foreground')}>
            {formatPercent(provider.fraction)}
          </span>
        )}
      </div>
      {provider.available ? (
        <>
          <p className="text-sm tabular-nums">{provider.headline}</p>
          <Progress
            value={provider.fraction * 100}
            aria-label={`Uso de créditos: ${provider.title}`}
            className={cn('h-1.5', high && '*:data-[slot=progress-indicator]:bg-warning-text')}
          />
          <p className="text-xs text-muted-foreground tabular-nums">{provider.note}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Indisponível agora</p>
      )}
    </div>
  )
}

export function CreditsCard() {
  const isAdmin = useCurrentUser()?.is_admin ?? false
  const usage = useUsage(isAdmin)

  if (!isAdmin) {
    return null
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Créditos">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Créditos</h2>
        {usage.data && (
          <span className="text-xs text-muted-foreground">Atualizado às {formatTime(usage.data.checked_at)}</span>
        )}
      </div>
      {usage.isPending && (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      )}
      {usage.isError && <p className="text-sm text-muted-foreground">Indisponível agora. Tentando de novo em 1 minuto.</p>}
      {usage.isSuccess && (
        <div className="flex flex-col gap-5">
          {summarizeUsage(usage.data).map((provider) => (
            <ProviderRow key={provider.key} provider={provider} />
          ))}
        </div>
      )}
    </section>
  )
}
