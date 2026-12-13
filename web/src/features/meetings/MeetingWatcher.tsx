import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import type { MeetingStatus } from '@/api/types.ts'
import { isProcessing } from '@/features/meetings/meeting.ts'
import { useMeetings } from '@/features/meetings/queries.ts'
import { meetingPath } from '@/lib/paths.ts'

const BASE_TITLE = 'ATA'

export function MeetingWatcher() {
  const meetings = useMeetings()
  const navigate = useNavigate()
  const previous = useRef<Map<string, MeetingStatus> | null>(null)

  useEffect(() => {
    const list = meetings.data
    if (!list) {
      return
    }
    const known = previous.current
    if (known) {
      for (const meeting of list) {
        const before = known.get(meeting.id)
        if (!before || !isProcessing(before) || isProcessing(meeting.status)) {
          continue
        }
        const open = { label: 'Abrir', onClick: () => void navigate(meetingPath(meeting.id)) }
        if (meeting.status === 'done') {
          toast.success(`Reunião “${meeting.title}” pronta`, { action: open })
        } else {
          toast.error(`O processamento de “${meeting.title}” falhou`, { action: open })
        }
      }
    }
    previous.current = new Map(list.map((meeting) => [meeting.id, meeting.status]))
    const active = list.filter((meeting) => isProcessing(meeting.status)).length
    document.title = active > 0 ? `(${active}) ${BASE_TITLE}` : BASE_TITLE
  }, [meetings.data, navigate])

  useEffect(() => () => {
    document.title = BASE_TITLE
  }, [])

  return null
}
