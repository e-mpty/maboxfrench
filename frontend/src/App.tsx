import 'virtual:used-remix-icons.css'
import { lazy, useEffect } from 'react'
import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router'
import { AccountForm, Protect } from './Account'
import { restoreSession, type Role } from './api'
import { About, Contact, Home, Pricing, Privacy, PublicResources, ResourceAccess, Shell } from './Home'
import { useLanguage } from './localization'
import { Missing, panel, primary, secondary } from './ui'

const Progression = lazy(() => import('./Dashboard').then(module => ({ default: module.Progression })))
const StudentResult = lazy(() => import('./Dashboard').then(module => ({ default: module.StudentResult })))
const Workspace = lazy(() => import('./Dashboard').then(module => ({ default: module.Workspace })))
const AccessRoom = lazy(() => import('./Exams').then(module => ({ default: module.AccessRoom })))
const Exams = lazy(() => import('./Exams').then(module => ({ default: module.Exams })))
const Lobby = lazy(() => import('./Exams').then(module => ({ default: module.Lobby })))
const Speaking = lazy(() => import('./Exams').then(module => ({ default: module.Speaking })))
const Test = lazy(() => import('./Exams').then(module => ({ default: module.Test })))

function WorkspaceRoute({ role }: { role: Role }) {
  const { section } = useParams()
  const workspace = <Protect role={role}><Workspace role={role} /></Protect>
  return section === 'resources' ? <ResourceAccess>{workspace}</ResourceAccess> : workspace
}

function PageLoadError() {
  const fr = useLanguage() === 'fr'
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10 text-ink">
      <section className={`${panel} w-full max-w-lg p-6 text-center sm:p-10`} aria-labelledby="page-error">
        <p className="font-mono text-sm font-bold text-highlight">Mabox French</p>
        <h1 id="page-error" className="mt-4 text-3xl">
          {fr ? 'Impossible de charger cette page' : 'We couldn’t load this page'}
        </h1>
        <p className="mt-3 text-muted">
          {fr ? 'Rechargez la page pour réessayer. Si le problème persiste, vérifiez votre connexion Internet.' : 'Reload the page to try again. If the problem continues, check your internet connection.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" className={primary} onClick={() => window.location.reload()}>
            {fr ? 'Recharger la page' : 'Reload page'}
          </button>
          <a className={secondary} href={import.meta.env.BASE_URL}>{fr ? 'Retour à l’accueil' : 'Back to home'}</a>
        </div>
      </section>
    </main>
  )
}

const router = createBrowserRouter([{
  Component: Shell,
  ErrorBoundary: PageLoadError,
  children: [
    { index: true, Component: Home },
    { path: 'pricing', Component: Pricing },
    { path: 'privacy', Component: Privacy },
    { path: 'about', Component: About },
    { path: 'resources', element: <ResourceAccess><PublicResources /></ResourceAccess> },
    { path: 'exams', Component: Exams },
    { path: 'contact', Component: Contact },
    { path: 'register', Component: Contact },
    { path: 'login', element: <AccountForm key="login" mode="login" /> },
    { path: 'forgot-password', element: <AccountForm key="forgot" mode="forgot-password" /> },
    { path: 'reset-password', element: <AccountForm key="reset" mode="reset-password" /> },
    { path: 'account/password', element: <Protect><AccountForm key="change" mode="change-password" /></Protect> },
    { path: 'student/syllabus', element: <ResourceAccess><Protect role="student"><Navigate to="/student/resources" replace /></Protect></ResourceAccess> },
    ...(['student', 'admin', 'teacher'] as const).map(role => ({ path: `${role}/:section?`, element: <WorkspaceRoute role={role} /> })),
    { path: 'teacher/progression/:id', element: <Protect role="teacher"><Progression /></Protect> },
    { path: 'student/results/:id', element: <Protect role="student"><StudentResult /></Protect> },
    { path: 'student/exam/:id', element: <Protect role="student"><AccessRoom /></Protect> },
    { path: 'student/exam/:id/speaking', element: <Protect role="student"><Speaking /></Protect> },
    { path: 'student/exam/lobby/:attemptId', element: <Protect role="student"><Lobby /></Protect> },
    { path: 'student/exam/lobby/:attemptId/:code', element: <Protect role="student"><Test /></Protect> },
    { path: '*', Component: Missing },
  ],
}])

export default function App() {
  useEffect(() => { void restoreSession() }, [])
  return <RouterProvider router={router} />
}
