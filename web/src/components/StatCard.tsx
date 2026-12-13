import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card.tsx'

interface StatCardProps {
  icon: IconSvgElement
  label: string
  value: string
  children?: ReactNode
}

export function StatCard({ icon, label, value, children }: StatCardProps) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          {label}
          <HugeiconsIcon icon={icon} strokeWidth={2} className="size-4" />
        </div>
        <p className="text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
        {children}
      </CardContent>
    </Card>
  )
}
