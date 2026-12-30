import 'remixicon/fonts/remixicon.css'
import { useEffect } from 'react'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import { AccountForm, Protect } from './Account'
import { restoreSession } from './api'
import { Progression, StudentResult, Workspace } from './Dashboard'
import { AccessRoom, Exams, Lobby, Speaking, Test } from './Exams'
import { About, Contact, Home, Pricing, Privacy, PublicResources, Shell } from './Home'
import { Missing } from './ui'

const router = createBrowserRouter([{
  Component: Shell,
  children: [
    { index: true, Component: Home },
    { path: 'pricing', Component: Pricing },
    { path: 'privacy', Component: Privacy },
    { path: 'about', Component: About },
    { path: 'resources', Component: PublicResources },
    { path: 'exams', Component: Exams },
    { path: 'contact', Component: Contact },
    { path: 'register', Component: Contact },
    { path: 'login', element: <AccountForm key="login" mode="login" /> },
    { path: 'forgot-password', element: <AccountForm key="forgot" mode="forgot-password" /> },
    { path: 'reset-password', element: <AccountForm key="reset" mode="reset-password" /> },
    { path: 'account/password', element: <Protect><AccountForm key="change" mode="change-password" /></Protect> },
    { path: 'student/syllabus', element: <Protect role="student"><Navigate to="/student/resources" replace /></Protect> },
    ...(['student', 'admin', 'teacher'] as const).map(role => ({ path: `${role}/:section?`, element: <Protect role={role}><Workspace role={role} /></Protect> })),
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
