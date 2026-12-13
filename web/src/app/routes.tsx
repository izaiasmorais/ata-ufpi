import type { RouteObject } from 'react-router'
import { GuestOnly, ProtectedLayout } from '@/app/guards.tsx'
import { HomePage } from '@/pages/HomePage.tsx'
import { LoginPage } from '@/pages/LoginPage.tsx'
import { MeetingPage } from '@/pages/MeetingPage.tsx'
import { MeetingsPage } from '@/pages/MeetingsPage.tsx'
import { NotFoundPage } from '@/pages/NotFoundPage.tsx'
import { RecordPage } from '@/pages/RecordPage.tsx'
import { SignupPage } from '@/pages/SignupPage.tsx'

export const routes: RouteObject[] = [
  {
    path: '/login',
    element: (
      <GuestOnly>
        <LoginPage />
      </GuestOnly>
    ),
  },
  {
    path: '/signup',
    element: (
      <GuestOnly>
        <SignupPage />
      </GuestOnly>
    ),
  },
  {
    element: <ProtectedLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'meetings', element: <MeetingsPage /> },
      { path: 'meetings/:id', element: <MeetingPage /> },
      { path: 'record', element: <RecordPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
