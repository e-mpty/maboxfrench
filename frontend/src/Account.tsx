import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, getSession, isAuthReady, setSession, subscribeSession, type Role, type Session } from './api'
import { Asset, Icon, Label, Notice, contentWidth, field, primary } from './ui'

export const useSession = () => useSyncExternalStore(subscribeSession, getSession)
export const useAuthReady = () => useSyncExternalStore(subscribeSession, isAuthReady)
export function Protect({ role, children }: { role?: Role; children: React.ReactNode }) {
  const session = useSession()
  const ready = useAuthReady()
  const location = useLocation()
  if (!ready) return <main id="main" className={`${contentWidth} grid min-h-[50vh] place-items-center`}><p role="status" className="text-muted">Restoring your session…</p></main>
  if (!session) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (session.mustChangePassword && location.pathname !== '/account/password') return <Navigate to="/account/password" replace />
  if (role && session.role !== role) return <Navigate to={`/${session.role}`} replace />
  return children
}

export function AccountForm({ mode }: { mode: 'login' | 'forgot-password' | 'reset-password' | 'change-password' }) {
  const session = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const login = mode === 'login', forgot = mode === 'forgot-password', reset = mode === 'reset-password'
  const token = params.get('token')
  const title = login ? 'Login' : forgot ? 'Forgot your password?' : reset ? 'Reset password' : 'Change password'
  if (login && session) return <Navigate to={session.mustChangePassword ? '/account/password' : `/${session.role}`} replace />
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { email, password, currentPassword, newPassword } = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true); setError(''); setSuccess('')
    try {
      if (login) {
        const next = await api<Session>('/auth/login', 'POST', { email, password }, true)
        setSession(next)
        const from = location.state?.from as unknown
        const defaultPath = `/${next.role}`
        navigate(next.mustChangePassword ? '/account/password' : typeof from === 'string' && (from === defaultPath || from.startsWith(`${defaultPath}/`)) ? from : defaultPath, { replace: true })
      } else if (forgot) {
        await api('/auth/forgot-password', 'POST', { email }, true)
        setSuccess('If an eligible administrator account exists, a recovery email will be sent.')
      } else if (reset) {
        await api('/auth/reset-password', 'POST', { token, newPassword }, true)
        navigate('/login', { replace: true, state: { notice: 'Password reset. Sign in with your new password.' } })
      } else {
        await api('/auth/change-password', 'POST', { currentPassword, newPassword })
        setSession(null)
        navigate('/login', { replace: true, state: { notice: 'Password changed. Please sign in again.' } })
      }
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return <main id="main" data-node-id={login ? '8158:370' : undefined} className={`${contentWidth} relative isolate grid justify-items-center overflow-clip ${login ? 'min-h-[min(632px,100svh)] pb-14 pt-14 sm:pt-16' : 'min-h-[65vh] pb-12 pt-8 sm:pt-12'}`}>
    <Asset file="09320c1fc73a630e.svg" className="pointer-events-none absolute left-1/2 top-7 -z-10 h-auto w-[428px] max-w-none -translate-x-1/2 [html[data-theme=mabox-light]_&]:opacity-10" />
    <div className={`w-full min-w-0 ${login ? 'max-w-[358px]' : 'max-w-[400px]'}`}>
    <header className="mb-4 text-center"><h1 className={`${login ? 'font-lato' : 'font-heading'} text-4xl leading-none`}>{login ? 'Bienvenue' : title}</h1>
      {login && <p className="mb-4 mt-10 font-quote italic text-muted sm:mt-12">Learn French with confidence, one step at a time.</p>}
      <p className="mx-auto mt-4 max-w-[320px] text-muted">{login ? 'Sign in to access your Mabox dashboard.' : forgot ? 'Online password recovery is available for administrators. Students and teachers can contact the institute.' : session?.mustChangePassword ? 'Choose a new password before opening your dashboard.' : 'Keep your Mabox account secure.'}</p>
    </header>
    <form onSubmit={submit} className="grid gap-3">
      <Notice error={error || (reset && !token ? 'Open the reset link from your recovery email.' : '')} success={success || (login ? location.state?.notice : '')} />
      {(login || forgot) && <Label title={login ? 'ID · Email' : 'Email'}><span className="relative block"><Asset file="ef109b46757ebfee.svg" className="pointer-events-none absolute left-2 top-1/2 size-6 -translate-y-1/2" /><input className={`${field} bg-canvas pl-10`} name="email" type="email" placeholder="Enter your email…" required autoComplete="email" maxLength={254} /></span></Label>}
      {login && <div className="relative"><Label title="Password"><span className="relative block"><Asset file="0457a0d107d0e8c8.svg" className="pointer-events-none absolute left-2 top-1/2 size-6 -translate-y-1/2" /><input className={`${field} bg-canvas pl-10 pr-12`} name="password" type={showPassword ? 'text' : 'password'} placeholder="Enter password…" required autoComplete="current-password" /></span></Label><button type="button" aria-label="Show password" aria-pressed={showPassword} className="absolute bottom-0 right-0 grid size-11 place-items-center text-muted hover:text-ink" onClick={() => setShowPassword(v => !v)}><Icon name={showPassword ? 'eye-off-line' : 'eye-line'} /></button></div>}
      {!login && !forgot && <>{!reset && <Label title="Current password"><input className={field} name="currentPassword" type="password" required autoComplete="current-password" /></Label>}<Label title="New password (at least 12 characters)"><input className={field} name="newPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password" /></Label></>}
      <button className={`${primary} text-base font-normal`} disabled={busy || (reset && !token)}>{busy ? 'Please wait…' : login ? 'Sign In' : forgot ? 'Send recovery link' : 'Save new password'}</button>
      {login ? <div className="flex flex-wrap justify-between gap-x-4 text-sm"><Link className="flex min-h-11 items-center text-highlight hover:underline" to="/forgot-password">Forgot password?</Link><Link className="flex min-h-11 items-center text-highlight hover:underline" to="/contact">Request admission</Link></div> : <Link className="flex min-h-11 items-center text-highlight" to={session ? `/${session.role}` : '/login'}>{session ? 'Back to dashboard' : 'Back to login'}</Link>}
    </form>
    </div>
  </main>
}
