import { Progress } from '@/components/ui/progress.tsx'
import { summarizeUsage, useUsage } from '@/features/usage/usage.ts'
import { useCurrentUser } from '@/session/currentUser.ts'
import { formatPercent, formatTime } from '@/lib/format.ts'
import { cn } from '@/lib/utils.ts'

export function SidebarCredits() {
  const isAdmin = useCurrentUser()?.is_admin ?? false
  const usage = useUsage(isAdmin)

  if (!isAdmin || !usage.isSuccess) {
    return null
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-background/40 p-3 group-data-[collapsible=icon]:hidden">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium">Créditos</span>
        <span className="text-xs text-muted-foreground tabular-nums">{formatTime(usage.data.checked_at)}</span>
      </div>
      {summarizeUsage(usage.data).map((provider) => (
        <div key={provider.key} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{provider.shortTitle}</span>
            {provider.available && <span className="text-muted-foreground tabular-nums">{formatPercent(provider.fraction)}</span>}
          </div>
          <span className={cn('text-xs whitespace-nowrap tabular-nums', !provider.available && 'text-muted-foreground')}>
            {provider.compact}
          </span>
          {provider.available && (
            <Progress
              value={provider.fraction * 100}
              aria-label={`Uso de créditos: ${provider.shortTitle}`}
              className={cn(provider.fraction >= 0.8 && '*:data-[slot=progress-indicator]:bg-warning-text')}
            />
          )}
        </div>
      ))}
    </div>
  )
}
