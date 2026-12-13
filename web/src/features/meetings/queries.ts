import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteMeeting, getMeeting, listMeetings, regenerateSummary, saveSpeakerNames } from '@/api/client.ts'
import type { MeetingDetail, SpeakerNames } from '@/api/types.ts'
import { isProcessing } from '@/features/meetings/meeting.ts'
import { queryKeys } from '@/lib/queryKeys.ts'

export const POLL_INTERVAL_MS = 3000

export function useMeetings() {
  return useQuery({
    queryKey: queryKeys.meetings,
    queryFn: listMeetings,
    refetchInterval: (query) =>
      query.state.data?.some((meeting) => isProcessing(meeting.status)) ? POLL_INTERVAL_MS : false,
  })
}

export function useMeeting(id: string) {
  return useQuery({
    queryKey: queryKeys.meeting(id),
    queryFn: () => getMeeting(id),
    refetchInterval: (query) => {
      const status = query.state.data?.job.status
      return status && isProcessing(status) ? POLL_INTERVAL_MS : false
    },
  })
}

export function useSaveNames(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ names, regenerate }: { names: SpeakerNames; regenerate: boolean }) => {
      await saveSpeakerNames(id, names)
      if (regenerate) {
        await regenerateSummary(id)
      }
      return regenerate
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.meeting(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.meetings }),
      ])
    },
  })
}

export function useDeleteMeeting(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteMeeting(id),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: queryKeys.meeting(id) })
      await queryClient.invalidateQueries({ queryKey: queryKeys.meetings })
    },
  })
}

export function seedQueuedMeeting(queryClient: QueryClient, id: string, title: string, file: File) {
  const detail: MeetingDetail = {
    job: {
      id,
      title: title || file.name.replace(/\.[^.]+$/, ''),
      filename: file.name,
      size: file.size,
      status: 'queued',
      created_at: new Date().toISOString(),
      with_llm: true,
      events: [{ status: 'queued', at: new Date().toISOString() }],
    },
    turns: [],
    naming: null,
    names: null,
    summary: null,
  }
  queryClient.setQueryData(queryKeys.meeting(id), detail)
}
