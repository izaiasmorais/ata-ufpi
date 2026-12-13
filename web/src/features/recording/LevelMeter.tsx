import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { cn } from '@/lib/utils.ts'

const SEGMENTS = 28

interface LevelMeterProps {
  icon: IconSvgElement
  label: string
  level: number
  status: string
  muted?: boolean
}

export function LevelMeter({ icon, label, level, status, muted = false }: LevelMeterProps) {
  const active = muted ? 0 : Math.round(Math.min(1, Math.max(0, level)) * SEGMENTS)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <HugeiconsIcon icon={icon} strokeWidth={2} className="size-4 text-muted-foreground" />
          {label}
        </span>
        <span className="text-xs text-muted-foreground">{status}</span>
      </div>
      <div className="flex h-6 items-end gap-1" role="meter" aria-label={`Nível de ${label.toLowerCase()}`} aria-valuemin={0} aria-valuemax={SEGMENTS} aria-valuenow={active}>
        {Array.from({ length: SEGMENTS }, (_, index) => (
          <span
            key={index}
            className={cn(
              'h-full flex-1 rounded-sm transition-colors duration-75',
              index < active ? (index >= SEGMENTS - 4 ? 'bg-warning-text' : 'bg-foreground/80') : 'bg-muted',
            )}
          />
        ))}
      </div>
    </div>
  )
}
