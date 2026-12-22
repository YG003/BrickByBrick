import { Suspense, lazy } from 'react'

// Two front ends share this project. The 3D explorer opens by default and needs no server.
// Add ?view=dashboard for the original charts, which read from the FastAPI backend.
const Explorer = lazy(() => import('./explorer/Explorer.jsx'))
const Dashboard = lazy(() => import('./Dashboard.jsx'))

export default function Root() {
  const view = new URLSearchParams(window.location.search).get('view')
  return <Suspense fallback={null}>{view === 'dashboard' ? <Dashboard /> : <Explorer />}</Suspense>
}
