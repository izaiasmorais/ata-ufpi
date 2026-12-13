import { InformationCircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

export function ConsentNotice() {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2 text-xs text-info-text">
      <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} className="mt-0.5 size-4 shrink-0" />
      Avise os participantes e peça consentimento antes de gravar (LGPD).
    </p>
  )
}
