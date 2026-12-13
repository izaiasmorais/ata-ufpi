import { Outlet } from 'react-router'
import { AppSidebar } from '@/components/layout/AppSidebar.tsx'
import { ThemeToggle } from '@/components/layout/ThemeToggle.tsx'
import { UserMenu } from '@/components/layout/UserMenu.tsx'
import { MeetingWatcher } from '@/features/meetings/MeetingWatcher.tsx'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar.tsx'

export function AppLayout() {
  return (
    <SidebarProvider>
      <MeetingWatcher />
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-4">
          <SidebarTrigger aria-label="Abrir ou fechar o menu" />
          <div className="flex-1" />
          <ThemeToggle />
          <UserMenu />
        </header>
        <main className="mx-auto flex w-full max-w-400 flex-1 flex-col gap-8 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
