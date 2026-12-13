import type { ReactNode } from 'react'
import type { MeetingSummary } from '@/api/types.ts'
import { Spinner } from '@/components/ui/spinner.tsx'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.tsx'

function orMissing(value: string | null | undefined): string {
  return value?.trim() ? value : 'Não informado'
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

function Count({ value }: { value: number }) {
  return <span className="text-xs text-muted-foreground tabular-nums">{value}</span>
}

export function SummaryTabs({ summary, regenerating }: { summary: MeetingSummary | null; regenerating: boolean }) {
  return (
    <section className="flex flex-col gap-3" aria-label="Resumo">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Resumo</h2>
        {regenerating && (
          <span className="flex items-center gap-1.5 text-xs text-info-text">
            <Spinner className="size-3.5" aria-hidden="true" />
            Refazendo com os nomes novos
          </span>
        )}
      </div>
      {!summary ? (
        <Empty>O resumo ainda não está disponível para esta reunião.</Empty>
      ) : (
        <Tabs defaultValue="overview">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview" className="px-1.5 text-xs">
              Geral
            </TabsTrigger>
            <TabsTrigger value="decisions" className="px-1.5 text-xs">
              Decisões <Count value={summary.structured.decisions.length} />
            </TabsTrigger>
            <TabsTrigger value="positions" className="px-1.5 text-xs">
              Posições <Count value={summary.structured.positions.length} />
            </TabsTrigger>
            <TabsTrigger value="tasks" className="px-1.5 text-xs">
              Tarefas <Count value={summary.structured.tasks.length} />
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview">
            <p className="text-sm leading-relaxed">{summary.structured.overview || 'Sem visão geral.'}</p>
          </TabsContent>
          <TabsContent value="decisions">
            {summary.structured.decisions.length === 0 ? (
              <Empty>Nenhuma decisão registrada.</Empty>
            ) : (
              <ul className="flex flex-col divide-y">
                {summary.structured.decisions.map((item, index) => (
                  <li key={index} className="flex flex-col gap-1 py-3 first:pt-0">
                    <span className="text-sm">{item.decision}</span>
                    <span className="text-xs text-muted-foreground">Proposta por {orMissing(item.proposed_by)}</span>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="positions">
            {summary.structured.positions.length === 0 ? (
              <Empty>Nenhuma posição registrada.</Empty>
            ) : (
              <ul className="flex flex-col divide-y">
                {summary.structured.positions.map((item, index) => (
                  <li key={index} className="flex flex-col gap-1 py-3 first:pt-0">
                    <span className="text-sm font-medium">{item.participant}</span>
                    <span className="text-sm text-muted-foreground">{item.position}</span>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="tasks">
            {summary.structured.tasks.length === 0 ? (
              <Empty>Nenhuma tarefa registrada.</Empty>
            ) : (
              <ul className="flex flex-col divide-y">
                {summary.structured.tasks.map((item, index) => (
                  <li key={index} className="flex flex-col gap-1 py-3 first:pt-0">
                    <span className="text-sm">{item.task}</span>
                    <span className="text-xs text-muted-foreground">
                      {orMissing(item.owner)} · prazo: {orMissing(item.deadline).toLowerCase()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      )}
    </section>
  )
}
