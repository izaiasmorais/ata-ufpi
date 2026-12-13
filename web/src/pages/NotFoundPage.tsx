import { Link } from 'react-router'
import { Button } from '@/components/ui/button.tsx'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty.tsx'
import { PATHS } from '@/lib/paths.ts'

export function NotFoundPage() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>Página não encontrada</EmptyTitle>
        <EmptyDescription>O endereço que você abriu não existe no ATA.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link to={PATHS.home}>Voltar ao início</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}
