import { RecordIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button.tsx'
import { PATHS } from '@/lib/paths.ts'

export function RecordMeetingButton() {
  return (
    <Button asChild>
      <Link to={PATHS.record}>
        <HugeiconsIcon icon={RecordIcon} strokeWidth={2} />
        Gravar reunião
      </Link>
    </Button>
  )
}
