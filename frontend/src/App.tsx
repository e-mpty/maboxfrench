import 'virtual:used-remix-icons.css'
import { lazy, useEffect } from 'react'
import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router'
import { AccountForm, Protect } from './Account'
import { restoreSession, type Role } from './api'
import { About, Contact, Home, Pricing, Privacy, PublicResources, ResourceAccess, Shell } from './Home'
import { Missing } from './ui'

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

const router = createBrowserRouter([{
  Component: Shell,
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
