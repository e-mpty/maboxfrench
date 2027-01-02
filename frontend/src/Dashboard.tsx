import { lazy, Suspense } from 'react'
import { WritingReview } from './dashboard/ExamAssistance'
﻿import { useEffect, useState, type FormEvent } from 'react'
import { useRef } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { api, apiUrl, setSession, type Role } from './api'
import { useSession } from './Account'
import { Loading, Asset, danger, Icon, Label, Notice, Page, contentWidth, field, levels, panel, primary, secondary } from './ui'
import { DateTimePicker } from './DateTimePicker'
import { display, human, idOf, isItem, pagination, rowsOf, titleOf, useData, type Dataset, type Item } from './dashboard/shared'
import { RecordSummary, actionIcon } from './dashboard/RecordSummary'
import { tr, useLanguage } from './localization'
import { Editor, createActions, rowActions, type Action } from './dashboard/Editor'
import { Download, PaymentBillDownload, PaymentBillUpload, StudentLibrary, StudentOverview, currencyValue } from './dashboard/StudentDashboard'
export { StudentResult } from './dashboard/StudentDashboard'
export { display, human, useData } from './dashboard/shared'
import { marketingItems } from './marketing/navigation'
const Marketing = lazy(() => import('./marketing/Marketing'))
const Teaching = lazy(() => import('./dashboard/Teaching'))
const workspaces = {
  student: [
    ['overview', 'Overview', '/student/dashboard', 'dashboard-line'],
    ['profile', 'Profile', '/student/profile', 'user-line'],
    ['enrollments', 'Enrollments', '/student/enrollments', 'graduation-cap-line'],
    ['academic-history', 'Academic history', '/student/academic-history', 'history-line'],
    ['resources', 'Resources', '/student/resources', 'folder-line'],
    ['examinations', 'Examinations', '/student/examinations', 'file-list-3-line'],
    ['results', 'Exam results', '/student/exam-results', 'bar-chart-line'],
    ['level-results', 'Level results', '/student/level-result', 'award-line'],
    ['finance', 'Payments', '/student/financial-records', 'wallet-3-line'],
  ],
  teacher: [
    ['overview', 'Overview', '/teacher/dashboard', 'dashboard-line'],
    ['teaching', 'Teaching Resources', '/teaching', 'book-open-line'],
    ['students', 'My students', '/teacher/students', 'team-line'],
    ['attempts', 'Exam attempts', '/teacher/exam-attempts', 'task-line'],
    ['resources', 'Resources', '/teacher/resources', 'folder-line'],
    ['syllabus', 'Syllabus', '/teacher/syllabus', 'book-open-line'],
  ],
  admin: [
    ['overview', 'Overview', '/admin/dashboard', 'dashboard-line'],
    ['teaching', 'Teaching Resources', '/teaching', 'book-open-line'],
    ['students', 'Students', '/users', 'team-line'],
    ['teachers', 'Teachers', '/users', 'user-star-line'],
    ['admins', 'Admins', '/users', 'shield-user-line'],
    ['admissions', 'Admissions', '/admission-requests', 'inbox-line'],
    ['batches', 'Batches', '/batches', 'group-line'],
    ['enrollments', 'Enrollment', '/enrollments', 'graduation-cap-line'],
    ['syllabus', 'Syllabus', '/syllabus', 'book-open-line'],
    ['resources', 'Resources', '/resources', 'folder-line'],
    ['templates', 'Exam templates', '/test-templates', 'file-copy-line'],
    ['papers', 'Question papers', '/question-papers', 'file-list-3-line'],
    ['sessions', 'Exam sessions', '/exam-sessions', 'calendar-line'],
    ['attempts', 'Exam attempts', '/admin/exam-attempts', 'task-line'],
    ['results', 'Exam results', '/admin/exam-results', 'bar-chart-line'],
    ['finance', 'Finance', '/financial-records', 'wallet-3-line'],
    ['audit', 'Audit log', '/admin/audit-logs', 'history-line'],
    ['website-pricing', 'Pricing cards', '/admin/website-content/pricing', 'price-tag-3-line'],
    ['website-social', 'Social links', '/admin/website-content/social', 'share-line'],
    ['website-contacts', 'Footer contacts', '/admin/website-content/contacts', 'contacts-line'],
    ['testimonial-review', 'Testimonial submissions', '/admin/testimonials', 'chat-check-line'],
    ['website-testimonials', 'Testimonials', '/admin/website-content/testimonials', 'chat-quote-line'],
    ['website-videos', 'Videos', '/admin/website-content/videos', 'video-line'],
    ['website-announcements', 'Announcements', '/admin/website-content/announcements', 'notification-3-line'],
    ['website-resources', 'Public resources', '/admin/website-content/resources', 'folder-open-line'],
    ...marketingItems,
  ],
}
const ignored = /^(?:_id|id|__v|createdAt|updatedAt|deletedAt|createdBy|updatedBy|reviewedBy|storageKey|checksumSha256|studentSpending|accessCodes|configurationSnapshot|templateSnapshot|paperSnapshots|correctAnswer|answers|accessCode|passwordHash|lastLoginAt)$/i
const rawIdentifier = (value: unknown) => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value)
const hasUsefulDetail = (value: unknown): boolean => {
  if (value == null || value === '' || rawIdentifier(value)) return false
  if (isItem(value)) return Object.entries(value).some(([key, nested]) => !ignored.test(key) && hasUsefulDetail(nested))
  if (Array.isArray(value)) return value.some(hasUsefulDetail)
  return true
}
export function Details({ item, depth = 0 }: { item: Item; depth?: number }) {
  return <dl className="grid gap-2 text-sm">{Object.entries(item).filter(([key, value]) => !ignored.test(key) && hasUsefulDetail(value)).map(([key, value]) => <div key={key} className="grid gap-1 border-b border-line py-1 sm:grid-cols-[minmax(110px,1fr)_3fr]"><dt className="text-muted">{human(key)}</dt><dd className="min-w-0 break-words">{depth < 2 && isItem(value) ? <Details item={value} depth={depth + 1} /> : depth < 2 && Array.isArray(value) && value.some(isItem) ? <ul className="grid gap-2">{value.filter((row): row is Item => isItem(row) && hasUsefulDetail(row)).map((row, i) => <li key={idOf(row) || i} className="border border-line p-2"><Details item={row} depth={depth + 1} /></li>)}</ul> : Array.isArray(value) && value.every(v => !isItem(v)) ? value.filter(v => !rawIdentifier(v)).map(display).join(', ') || '—' : display(value)}</dd></div>)}</dl>
}
function Overview({ data, role }: { data: Item; role: Role }) {
  const scalars = Object.entries(data).filter(([key, v]) => typeof v === 'number' && !['newStudentsThisMonth', 'newStudentsLastMonth'].includes(key))
  const newStudents = typeof data.newStudentsThisMonth === 'number' ? data.newStudentsThisMonth : null
  const difference = newStudents !== null && typeof data.newStudentsLastMonth === 'number' ? newStudents - data.newStudentsLastMonth : null
  const incomeRecords = rowsOf(data.incomeRecords)
  const incomeTotals = rowsOf(data.incomeTotals)
  const latestIncome = incomeRecords[0]
  return <div className="grid gap-4">{newStudents !== null && <div className="grid gap-3 sm:grid-cols-2">
    <article className="border border-line bg-raised p-4"><p className="flex flex-wrap items-baseline gap-2"><strong className="text-5xl tabular-nums">{String(newStudents).padStart(2, '0')}</strong> <span className="text-muted">New students</span></p>{difference !== null && <p className="mt-2 flex items-center gap-2 text-sm text-muted"><Asset file="5d42e8ebcd088b09.svg" className={`size-5 ${difference < 0 ? '-scale-y-100' : ''}`} />{difference === 0 ? 'Same as last month' : `${Math.abs(difference)} ${difference > 0 ? 'more' : 'fewer'} than last month`}</p>}</article>
    <article className="border border-line bg-raised p-4"><p className="flex flex-wrap items-baseline gap-2"><strong className="text-5xl tabular-nums">{display(data.pendingAdmissions)}</strong> <span className="text-muted">Pending admissions</span></p><Link to="/admin/admissions" className="inline-flex min-h-11 items-center gap-2 text-sm text-highlight hover:underline">Review admissions <Icon name="arrow-right-line" /></Link></article>
  </div>}
    {role === 'admin' && <section className={`${panel} grid gap-2 p-4`} aria-labelledby="income-records-title">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="income-records-title" className="text-xl">Total income</h3><Link to="/admin/finance" className="inline-flex min-h-11 items-center gap-2 text-sm text-highlight hover:underline">View records <Icon name="arrow-right-line" /></Link></div>
      {incomeTotals.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{incomeTotals.map(total => <p key={String(total._id)} className="flex flex-wrap items-baseline gap-2"><strong className="font-heading text-4xl font-bold tabular-nums">{currencyValue(typeof total.total === 'number' ? total.total : undefined, String(total._id ?? 'INR'))}</strong><span className="text-sm text-muted">{String(total._id ?? '')}</span></p>)}</div> : <p className="font-heading text-4xl font-bold tabular-nums">No income recorded yet</p>}
      <p className="border-t border-line pt-2 text-sm text-muted">Last income: {latestIncome ? `${currencyValue(typeof latestIncome.amount === 'number' ? latestIncome.amount : undefined, String(latestIncome.currency ?? 'INR'))} · ${display(latestIncome.description)} · ${display(latestIncome.date)}` : 'No income recorded yet.'}</p>
    </section>}    {role === 'admin' && <section className={`${panel} grid gap-2 p-4`} aria-labelledby="exam-access-codes-title">
      <h3 id="exam-access-codes-title" className="text-xl">Exam access codes</h3>
      <p className="text-sm text-muted">Choose an exam session to generate codes for its assigned students.</p>
      <Link to="/admin/sessions" className={`${primary} justify-self-start`}>Generate Access Code</Link>
    </section>}
    {scalars.length > 0 && <section className={`${panel} p-4`}><h3 className="mb-4 text-2xl">Our House</h3><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{scalars.filter(([key]) => key !== 'pendingAdmissions').map(([key, value]) => <article className="border border-line bg-canvas p-3" key={key}><p className="font-heading text-3xl font-bold tabular-nums">{String(value)}</p><span className="text-sm text-muted">{human(key)}</span></article>)}</div></section>}
    {!scalars.length && isItem(data.profile) && <article className={`${panel} p-5`}><h3 className="text-2xl">{titleOf(data.profile)}</h3><p className="text-muted">Current level: {display(data.profile.currentLevel)}</p></article>}
    <div className="grid gap-3 sm:grid-cols-2">{Object.entries(data).filter(([key, val]) => (isItem(val) || Array.isArray(val)) && !ignored.test(key) && key !== 'profile' && key !== 'incomeRecords').map(([key, val]) => <details className={`${panel} p-4`} key={key}><summary className="min-h-11 cursor-pointer py-2 font-bold">{human(key)}{Array.isArray(val) ? ` · ${val.length}` : ''}</summary>{isItem(val) ? <Details item={val} /> : <ul className="grid gap-2">{(val as unknown[]).filter(isItem).slice(0, 10).map((item, i) => <li key={i} className="border-t border-line pt-2"><strong>{titleOf(item)}</strong><Details item={item} /></li>)}</ul>}</details>)}</div></div>
}

const menuGroups: Record<Role, { title: string; icon: string; keys: string[] }[]> = {
  admin: [
    { title: 'Accounts', icon: 'team-line', keys: ['students', 'teachers', 'admins', 'admissions', 'batches', 'enrollments'] },
    { title: 'Learning', icon: 'book-open-line', keys: ['teaching', 'syllabus', 'resources'] },
    { title: 'Exams', icon: 'file-list-3-line', keys: ['templates', 'papers', 'sessions', 'attempts', 'results'] },
    { title: 'Operations', icon: 'settings-3-line', keys: ['finance', 'audit'] },
    { title: 'Marketing', icon: 'megaphone-line', keys: marketingItems.map(([key])=>key) },
    { title: 'Website Management', icon: 'global-line', keys: ['website-pricing', 'website-social', 'website-contacts', 'testimonial-review', 'website-testimonials', 'website-videos', 'website-announcements', 'website-resources'] },
  ],
  student: [
    { title: 'Subscription', icon: 'bank-card-line', keys: ['enrollments', 'profile', 'academic-history', 'finance'] },
    { title: 'Tests', icon: 'file-list-3-line', keys: ['examinations', 'results', 'level-results'] },
    { title: 'Resources', icon: 'folder-line', keys: ['resources'] },
  ],
  teacher: [
    { title: 'Classes', icon: 'team-line', keys: ['students'] },
    { title: 'Exams', icon: 'file-list-3-line', keys: ['attempts'] },
    { title: 'Learning', icon: 'book-open-line', keys: ['teaching', 'resources', 'syllabus'] },
  ],
}

export function Workspace({ role }: { role: Role }) {
  const { section = 'overview' } = useParams()
  const items = workspaces[role]
  const selected = items.find(([key]) => key === section)
  const navigate = useNavigate()
  const session = useSession()
  const [logoutError, setLogoutError] = useState('')
  const [expandedSection, setExpandedSection] = useState<string | null>(null)
  const menuOpen = expandedSection === section
  const studentWorkspace = role === 'student'
  const studentOverview = studentWorkspace && ['overview', 'dashboard'].includes(section)
  const adminWorkspace = role === 'admin'
  const studentLibrary = studentWorkspace && section === 'resources'
  const workspaceWidth = contentWidth
  useEffect(() => {
    if (!menuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [menuOpen])
  return <main id="main" className={`${workspaceWidth} h-full print:h-auto ${studentWorkspace || adminWorkspace ? 'py-4 md:py-6 lg:py-3' : 'py-4 md:py-6'} wrap-anywhere`}>
    <h1 className="sr-only">{human(role)} dashboard</h1>
    <div className={`grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] print:h-auto border border-line lg:grid-cols-[240px_minmax(0,1fr)]`}>
      <button type="button" aria-expanded={menuOpen} aria-controls="workspace-menu" onClick={() => setExpandedSection(menuOpen ? null : section)} className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-line bg-raised px-3 text-left text-sm hover:text-highlight lg:hidden">
        <span className="flex items-center gap-2"><span aria-hidden="true" className="flex h-4 w-5 flex-col justify-between"><span className={`h-0.5 w-5 origin-center rounded bg-current transition duration-300 ease-in-out motion-reduce:transition-none ${menuOpen ? 'translate-y-[7px] rotate-45' : ''}`} /><span className={`h-0.5 w-5 rounded bg-current transition duration-300 ease-in-out motion-reduce:transition-none ${menuOpen ? 'scale-x-0 opacity-0' : ''}`} /><span className={`h-0.5 w-5 origin-center rounded bg-current transition duration-300 ease-in-out motion-reduce:transition-none ${menuOpen ? '-translate-y-[7px] -rotate-45' : ''}`} /></span>Workspace menu</span>
      </button>
      {menuOpen && <button type="button" aria-label="Close workspace menu" onClick={() => setExpandedSection(null)} className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px] lg:hidden" />}
      <aside id="workspace-menu" className={`${menuOpen ? 'visible translate-x-0 scale-x-[1.01] opacity-100 delay-0' : 'invisible -translate-x-full scale-x-[.985] opacity-0 delay-500 pointer-events-none'} fixed inset-y-0 left-0 z-[60] flex h-dvh w-[min(85vw,18rem)] max-h-none overflow-hidden bg-canvas shadow-xl origin-left transition-[transform,opacity,visibility] duration-500 ease-[cubic-bezier(.22,1,.36,1)] min-w-0 flex-col justify-between gap-5 border-b border-line p-3 lg:static lg:min-h-0 lg:z-auto lg:visible lg:translate-x-0 lg:scale-x-100 lg:opacity-100 lg:delay-0 lg:pointer-events-auto lg:flex lg:h-auto lg:w-auto lg:inset-y-auto lg:left-auto lg:bg-transparent lg:shadow-none lg:border-b-0 lg:border-r lg:p-4`}>
        <div className="flex min-h-11 items-center justify-between border-b border-line pb-2 lg:hidden">
          <span className="text-sm font-bold">Workspace</span>
          <button type="button" aria-label="Close workspace menu" onClick={() => setExpandedSection(null)} className="grid size-11 place-items-center hover:text-highlight"><Icon name="close-line" /></button>
        </div>
        <nav aria-label="Workspace" className="grid min-h-0 flex-1 content-start gap-1 overflow-y-auto">
          <NavLink end to={`/${role}`} className={({ isActive }) => `flex min-h-11 items-center gap-2 px-2 text-sm motion-safe:transition-colors ${isActive ? 'bg-accent text-[#171717]' : 'bg-raised hover:text-highlight'}`}><span className="grid size-6 shrink-0 place-items-center"><Icon name="dashboard-line" /></span>Dashboard<span className="ml-auto"><Icon name="arrow-right-s-line" /></span></NavLink>
          {menuGroups[role].map(group => <details key={`${group.title}:${group.keys.includes(section)}`} open={group.keys.includes(section) || undefined} className="group bg-raised">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-2 text-sm hover:text-highlight group-open:text-highlight [&::-webkit-details-marker]:hidden"><span className="grid size-6 shrink-0 place-items-center"><Icon name={group.icon} /></span>{group.title}<span className="ml-auto group-open:rotate-90 motion-safe:transition-transform"><Icon name="arrow-right-s-line" /></span></summary>
            <div className="grid bg-canvas">{items.filter(([key]) => group.keys.includes(key)).map(([key, label]) => <NavLink end key={key} to={`/${role}/${key}`} className={({ isActive }) => `flex min-h-11 items-center border-l-2 px-3 text-sm motion-safe:transition-colors ${isActive ? 'border-accent bg-raised font-bold text-highlight' : 'border-transparent hover:bg-raised'}`}>{label}</NavLink>)}</div>
          </details>)}
        </nav>
        <div className="mt-auto grid gap-2 border-t border-line pt-2">{(role === 'admin' || session?.mustChangePassword) && <Link to="/account/password" className={secondary}>Change password</Link>}<button className={danger} onClick={async () => { try { await api('/auth/logout', 'POST') } catch (e) { setLogoutError((e as Error).message); return } setSession(null); navigate('/login', { replace: true }) }}><span className="grid size-6 shrink-0 place-items-center"><Icon name="logout-box-r-line" /></span>Log out</button><Notice error={logoutError} /></div>
      </aside>
      <div className={`min-h-0 min-w-0 overflow-y-auto overscroll-contain print:overflow-visible p-3 md:p-4`}>{adminWorkspace && ['overview', 'dashboard'].includes(section) && <GlobalSearch />}{adminWorkspace && session?.role === 'admin' && section.startsWith('marketing-') && selected ? <Suspense fallback={<Loading />}><Marketing page={section.slice(10)} /></Suspense> : section === 'teaching' && role !== 'student' ? <Suspense fallback={<Loading />}><Teaching admin={adminWorkspace} /></Suspense> : studentOverview ? <StudentOverview /> : studentLibrary ? <StudentLibrary /> : selected ? <Collection key={`${role}:${section}`} role={role} section={section} title={selected[1]} endpoint={selected[2]} /> : <p>No workspace section matches this address.</p>}</div>
    </div>
  </main>
}
type SearchResult = { id: string; category: string; title: string; subtitle: string; href: string }
function GlobalSearch() {
  const categories = ['all', 'students', 'teachers', 'admins', 'admissions', 'batches', 'enrollments', 'attempts', 'papers']
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const sequence = useRef(0)
  useEffect(() => {
    const value = query.trim()
    if (value.length < 2) { setResults([]); setLoading(false); setError(''); return }
    const id = ++sequence.current
    const timer = window.setTimeout(() => {
      setLoading(true); setError('')
      api<SearchResult[]>(`/admin/global-search?q=${encodeURIComponent(value)}&category=${category}`)
        .then(items => { if (id === sequence.current) { setResults(items); setActive(0) } })
        .catch(reason => { if (id === sequence.current) setError((reason as Error).message) })
        .finally(() => { if (id === sequence.current) setLoading(false) })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [query, category])
  const highlight = (text: string) => { const start = text.toLocaleLowerCase().indexOf(query.trim().toLocaleLowerCase()); return start < 0 ? text : <>{text.slice(0, start)}<mark>{text.slice(start, start + query.trim().length)}</mark>{text.slice(start + query.trim().length)}</> }
  return <div className="relative z-20 mb-4 grid gap-2 border border-line bg-raised p-3" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    <label className="grid gap-1 text-sm font-bold">Search dashboard records
      <input className={field} value={query} onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true) }} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); if (event.key === 'ArrowDown' && results.length) { event.preventDefault(); setActive(index => (index + 1) % results.length) } if (event.key === 'ArrowUp' && results.length) { event.preventDefault(); setActive(index => (index - 1 + results.length) % results.length) } if (event.key === 'Enter' && results[active]) window.location.assign(results[active].href) }} placeholder="Name, email, exam, batch…" aria-expanded={open} aria-controls="global-search-results" role="combobox" aria-autocomplete="list" />
    </label>
    <select aria-label="Search category" className={`${field} max-w-xs`} value={category} onChange={event => setCategory(event.target.value)}>{categories.map(value => <option key={value} value={value}>{human(value)}</option>)}</select>
    {open && query.trim().length >= 2 && <div id="global-search-results" role="listbox" className="absolute inset-x-3 top-full max-h-80 overflow-y-auto border border-line bg-canvas shadow-xl">
      {loading && <Loading>Searching…</Loading>}{error && <p role="alert" className="p-3 text-sm text-red-500">{error}</p>}
      {!loading && !error && results.map((result, index) => <Link role="option" aria-selected={active === index} key={`${result.category}:${result.id}`} to={result.href} onMouseEnter={() => setActive(index)} className={`grid gap-0.5 border-b border-line p-3 text-sm last:border-0 ${active === index ? 'bg-raised' : 'hover:bg-raised'}`}><span className="flex justify-between gap-2"><strong>{highlight(result.title)}</strong><span className="text-xs text-muted">{result.category}</span></span><span className="text-muted">{highlight(result.subtitle)}</span></Link>)}
      {!loading && !error && !results.length && <p className="p-3 text-sm text-muted">No matching records.</p>}
    </div>}
  </div>
}
function Collection({ role, section, title, endpoint }: { role: Role; section: string; title: string; endpoint: string }) {
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [version, setVersion] = useState(0)
  const [editor, setEditor] = useState<{ action: Action; item?: Item }>()
  const [success, setSuccess] = useState('')
  const language = useLanguage()
  const [expanded, setExpanded] = useState<Item>()
  const [reviewingAttempt, setReviewingAttempt] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [query])
  const accountSection = role === 'admin' && ['students', 'teachers', 'admins'].includes(section)
  const collectionSection = accountSection ? 'users' : section
  const params = new URLSearchParams()
  if (accountSection) params.set('role', section === 'admins' ? 'admin' : section === 'teachers' ? 'teacher' : 'student')
  const base = ['users', 'admissions', 'batches', 'enrollments', 'sessions', 'attempts', 'finance', 'results'].includes(collectionSection) || (role === 'teacher' && section === 'students')
  if (base) { params.set('page', String(page)); params.set('limit', '20') }
  if (collectionSection === 'users' && search) params.set('search', search)
  const path = `${endpoint}${params.size ? `?${params.toString()}` : ''}`
  const { data, error, loading } = useData<Dataset>(path, version)
  const pages = Number(pagination(data ?? null)?.pages ?? 1)
  const records = rowsOf(data ?? null).filter(item => collectionSection === 'users' || !search || [titleOf(item), item.email, item.status, item.currentLevel, item.nameFr, item.titleFr, item.program, item.category, item.description, isItem(item.student) && titleOf(item.student)].some(v => `${v ?? ''}`.toLowerCase().includes(search.toLowerCase())))
  const icon = workspaces[role].find(([key]) => key === section)?.[3] ?? 'file-list-3-line'
  const create = role === 'admin' ? createActions[section] : undefined
  function done() { setEditor(undefined); setVersion(v => v + 1); setSuccess('Changes saved.') }
  return <section className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">{title}</h2>{create && <button className={primary} onClick={() => { setEditor({ action: create }); setSuccess('') }}><Icon name="add-line" />{create.label}</button>}</div>
    {section !== 'overview' && section !== 'profile' && <div className="grid gap-1"><div className="flex flex-wrap gap-2"><input className={`${field} basis-44 flex-1`} aria-label={`Search ${title.toLowerCase()}`} value={query} onChange={e => { setQuery(e.target.value); setPage(1) }} placeholder={collectionSection === 'users' ? 'Search by name or email' : `Search ${title.toLowerCase()}`} />{query && <button type="button" className={secondary} onClick={() => { setQuery(''); setSearch(''); setPage(1) }}>Clear</button>}</div><p role="status" aria-live="polite" className="text-xs text-muted">{query.trim() && search !== query.trim() ? 'Searching…' : search ? `${pagination(data ?? null)?.total ?? records.length} matching ${title.toLowerCase()}` : `Type to search ${title.toLowerCase()}`}</p></div>}
    <Notice error={error} success={success} />
    {error && <button className={`${secondary} justify-self-start`} onClick={() => setVersion(v => v + 1)}>Try again</button>}
    {editor && !editor.item && <Editor key={editor.action.label} action={editor.action} path={endpoint} close={() => setEditor(undefined)} done={done} />}
    {loading && <Loading>Loading {title.toLowerCase()}…</Loading>}
    {section === 'overview' && isItem(data) ? <Overview data={data} role={role} /> : section === 'profile' && isItem(data) ? <Details item={data} /> : records.length > 0 && (
      <ul aria-label={title} className={`${panel} min-w-0 divide-y divide-line`}>
        {records.map((item, i) => {
          const actions = role === 'admin' || (role === 'teacher' && section === 'attempts') ? rowActions(collectionSection, item, role) : []
          const detailsOpen = section === 'attempts' && expanded ? idOf(expanded) === idOf(item) : expanded === item
          const studentResult = role === 'student' && section === 'results'
          const record = role === 'student' && section === 'finance' && item.type === 'revenue' ? { ...item, type: 'stipend' } : item
          const buttonStyle = 'grid size-11 shrink-0 place-items-center border border-transparent text-muted hover:border-control-line hover:bg-raised hover:text-highlight disabled:opacity-40 motion-safe:transition-colors'
          return <li key={idOf(item) || i} style={{ animationDelay: Math.min(i, 6) * 30 + 'ms' }} className="content-arrive grid min-w-0 gap-2 p-3 focus-within:bg-raised/40 sm:px-4">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
              <RecordSummary section={section} item={record} icon={icon} />
              <div className="flex flex-wrap items-center" role="group" aria-label={titleOf(item)}>
                {studentResult ? <Link className={secondary} to={`/student/results/${idOf(item)}`}>View result</Link> :
                  <button className={buttonStyle} aria-label={tr('View details', language)} title={tr('View details', language)} aria-expanded={detailsOpen}
                    onClick={() => setExpanded(detailsOpen ? undefined : item)}>
                    <Icon name={detailsOpen ? 'eye-off-line' : 'eye-line'} />
                  </button>}
                {actions.map(action => {
                  const label = tr(action.label, language)
                  const active = editor?.item === item && editor.action.label === action.label
                  return <button key={action.label} title={label} aria-label={label} aria-expanded={active} disabled={action.disabled}
                    className={`${buttonStyle} ${active ? 'bg-raised text-highlight' : ''} ${/^(Delete|Archive|Cancel|Reject)/.test(action.label) ? 'hover:text-danger' : ''}`}
                    onClick={() => { setEditor(active ? undefined : { action, item }); setSuccess('') }}>
                    <Icon name={actionIcon(action.label)} />
                  </button>
                })}
              </div>
            </div>
            {section === 'testimonial-review' && <div className="grid min-w-0 gap-1">
              <p className="whitespace-pre-wrap wrap-anywhere">{String(item.content)}</p>
            </div>}
            {detailsOpen && <div className="content-arrive border-t border-line pt-3"><RecordDetails section={section} item={record} /></div>}
            {section === 'attempts' && isItem(item.examSession) && <p className="text-sm text-muted">
              <strong>Test date:</strong> {display(item.examSession.accessOpensAt)}
            </p>}
            {role === 'admin' && section === 'sessions' && ['A1', 'A2'].includes(String(item.program)) && <p className="text-sm text-muted">A1/A2 sessions use downloadable question papers, not online access codes.</p>}
            <div className="flex flex-wrap gap-2 empty:hidden">{role === 'admin' && section === 'finance' && item.type === 'revenue' && Boolean(item.student) && <PaymentBillUpload id={idOf(item)} hasBill={isItem(item.bill)} onUploaded={() => { setVersion(v => v + 1); setSuccess('Payment bill uploaded.') }} />}{role === 'student' && section === 'finance' && item.type === 'revenue' && isItem(item.bill) && <PaymentBillDownload id={idOf(item)} />}{section === 'resources' && item.status !== 'archived' && <Download id={idOf(item)} />}{role === 'student' && section === 'examinations' && item.studentOutcome === 'in_progress' ? <Link className={primary} to={`/student/exam/lobby/${encodeURIComponent(String(item.studentAttemptId ?? ''))}`}>Resume exam</Link> : role === 'student' && section === 'examinations' && (item.studentOutcome === 'completed' || item.studentOutcome === 'missed') ? <p className="self-center text-sm text-muted">{item.studentOutcome === 'completed' ? 'Exam window closed · completed' : 'Exam window closed · missed'}</p> : role === 'student' && section === 'examinations' ? <Link className={primary} to={`/student/exam/${idOf(item)}`}>View exam</Link> : null}{role === 'teacher' && section === 'students' && <Link className={secondary} to={`/teacher/progression/${idOf(item)}`}>View progression</Link>}
              {(role === 'admin' || role === 'teacher') && section === 'attempts' && <button className={secondary} onClick={() => setReviewingAttempt(current => current === idOf(item) ? '' : idOf(item))}>{reviewingAttempt === idOf(item) ? 'Hide answers' : 'Review writing'}</button>}
            </div>
            {(role === 'admin' || (role === 'teacher' && section === 'attempts')) && section === 'attempts' && reviewingAttempt === idOf(item) && <AttemptAnswerReview attemptId={idOf(item)} role={role} approved={() => { setReviewingAttempt(''); setExpanded(item); done() }} />}
            {editor?.item === item && <Editor key={editor.action.label} action={editor.action} item={item} path={editor.action.endpoint ?? (role === 'teacher' && section === 'attempts' ? `/admin/exam-attempts/${idOf(item)}` : `${endpoint}/${idOf(item)}`)} close={() => setEditor(undefined)} done={() => { if (section === 'attempts') setExpanded(item); done() }} />}
          </li>
        })}
      </ul>
    )}
    {!loading && !error && !records.length && (search
      ? <p className={`${panel} p-6 text-muted`}>No records match this search.</p>
      : <Loading empty>No records to display yet.</Loading>)}
    {pagination(data ?? null) && (pages > 1 || page > 1) && <nav className="flex flex-wrap items-center gap-3" aria-label="Pagination"><button className={secondary} onClick={() => setPage(p => p - 1)} disabled={page <= 1}>Previous</button><p className="text-sm">Page {page} of {Math.max(1, pages)}</p><button className={secondary} onClick={() => setPage(p => p + 1)} disabled={page >= pages}>Next</button></nav>}
  </section>
}

const detailFields: Record<string, string[]> = {
  students: ['email', 'phone', 'currentLevel', 'currentBatch'],
  teachers: ['email', 'phone'],
  admins: ['email', 'phone'],
  admissions: ['email', 'phone', 'requestedLevel', 'message'],
  batches: ['teacher', 'level', 'startDate', 'endDate', 'description'],
  enrollments: ['student', 'batch', 'startDate', 'endDate'],
  'academic-history': ['level', 'batch', 'startDate', 'endDate'],
  sessions: ['program', 'testNumber', 'accessOpensAt', 'accessClosesAt', 'timezone'],
  examinations: ['program', 'testNumber', 'accessOpensAt', 'accessClosesAt', 'timezone'],
  papers: ['subject', 'program', 'testNumber', 'durationMinutes', 'instructions'],
  templates: ['program', 'version', 'description'],
  finance: ['student', 'amount', 'currency', 'date', 'description'],
  syllabus: ['level', 'description'],
  resources: ['description', 'levels', 'visibility'],
  audit: ['actor', 'action', 'resourceType', 'createdAt'],
  'level-results': ['program', 'test1', 'test2', 'combinedScore', 'outcome'],
}

function RecordDetails({ section, item }: { section: string; item: Item }) {
  if (section === 'attempts' || section === 'results') return <AttemptDetails item={item} />
  const fields = detailFields[section] ?? Object.keys(item).filter(key =>
    !ignored.test(key) && hasUsefulDetail(item[key]) && !isItem(item[key]) && !Array.isArray(item[key])
  ).slice(0, 5)
  const details = Object.fromEntries(fields.map(key => {
    const value = item[key]
    return [key, isItem(value) ? titleOf(value) : value]
  }).filter(([, value]) => hasUsefulDetail(value)))
  return <Details item={Object.keys(details).length ? details : { name: titleOf(item), status: item.status }} />
}

function AttemptDetails({ item }: { item: Item }) {
  const fr = useLanguage() === 'fr'
  const student = isItem(item.student) ? item.student : {}
  const session = isItem(item.examSession) ? item.examSession : {}
  const scores = rowsOf(item.subjects).filter(subject => typeof subject.score === 'number')
  return <div className="grid gap-3 text-sm">
    <Details item={{
      student: { name: [student.firstName, student.lastName].filter(Boolean).join(' '), email: student.email },
      examSession: { name: session.name, program: session.program, testNumber: session.testNumber, testDate: session.accessOpensAt },
    }} />
    {scores.length > 0 && <section>
      <h4 className="mb-2 font-bold">{fr ? 'Notes par matière' : 'Subject scores'}</h4>
      <dl className="flex flex-wrap gap-2">{scores.map(subject =>
        <div key={String(subject.code)} className="flex items-center gap-3 border border-line bg-raised px-3 py-2">
          <dt>{display(subject.code)}</dt>
          <dd className="font-bold tabular-nums text-highlight">{display(subject.score)}{typeof subject.maximumScore === 'number' && ' / ' + subject.maximumScore}</dd>
        </div>
      )}</dl>
    </section>}
  </div>
}

function AttemptAnswerReview({ attemptId, role, approved }: { attemptId: string; role: Role; approved: () => void }) {
  const reduced = useReducedMotion()
  const { data, error, loading } = useData<Item>(`/${role === 'teacher' ? 'teacher' : 'admin'}/exam-attempts/${encodeURIComponent(attemptId)}`)
  const papers = rowsOf(data?.paperSnapshots ?? null).filter(paper => paper.subject === 'EE')
  const subjects = rowsOf(data?.subjects ?? null)
  const writing = subjects.find(subject => subject.code === 'EE')
  const responses = new Map(rowsOf(writing?.answers).map(answer => [String(answer.questionId), answer.response]))
  const hasWriting = papers.some(paper => rowsOf(paper.exercises).some(exercise =>
    rowsOf(exercise.questions).some(question => {
      const response = responses.get(idOf(question))
      return typeof response === 'string' && response.trim().length > 0
    })
  ))
  return <motion.section initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .24 }} className={`${panel} grid gap-3 p-4`} aria-label="Read-only submitted answers">
    <h4 className="font-bold">Student answers · read-only</h4>
    <p className="text-sm text-muted">Responses can be reviewed for grading but cannot be edited here.</p>
    <Notice error={error} />
    {loading && <Loading>Loading submitted answers…</Loading>}
    {papers.map((paper, paperIndex) => {
      const code = String(paper.subject ?? '')
      const subject = subjects.find(item => item.code === code)
      const answers = rowsOf(subject?.answers ?? null)
      return <article key={idOf(paper) || paperIndex} className="grid gap-3 border-t border-line pt-3">
        <div><h5 className="font-bold">{human(code)} · {display(paper.title)}</h5><p className="text-sm text-muted">Subject status: {human(String(subject?.status ?? 'not started'))}</p></div>
        {rowsOf(paper.exercises ?? null).map((exercise, exerciseIndex) => <section key={idOf(exercise) || exerciseIndex} className="grid gap-2">
          <h6 className="font-bold">{String(exercise.title ?? exercise.name ?? `Exercise ${exercise.exerciseNumber ?? exerciseIndex + 1}`)}</h6>
          {typeof exercise.content === 'string' && <p className="whitespace-pre-wrap text-sm">{exercise.content}</p>}
          {role === 'admin' && typeof exercise.adminReference === 'string' && <p className="whitespace-pre-wrap text-sm text-muted">{exercise.adminReference}</p>}
          {rowsOf(exercise.questions ?? null).map((question, questionIndex) => {
            const saved = answers.find(answer => String(answer.questionId ?? '') === idOf(question))
            const response = saved?.response
            const selectedIds = Array.isArray(response) ? response.map(String) : typeof response === 'string' ? [response] : []
            const options = rowsOf(question.options ?? null)
            const selectedLabels = options.filter(option => selectedIds.includes(String(option.optionId))).map(option => String(option.text ?? option.optionId))
            const rawResponse = Array.isArray(response) ? response.join(', ') : typeof response === 'string' || typeof response === 'number' ? String(response) : ''
            const answerText = selectedLabels.length ? selectedLabels.join(', ') : rawResponse.trim() || (saved ? 'Blank' : 'Blank · no response saved')
            return <div key={idOf(question) || questionIndex} className="grid gap-1 border border-line bg-raised p-3">
              <p>{display(question.questionNumber)}. {String(question.prompt ?? '')}</p>
              <p className="whitespace-pre-wrap break-words text-sm"><strong>Student answer:</strong> {answerText}</p>
            </div>
          })}
        </section>)}
      </article>
    })}
    {role === 'admin' && hasWriting && writing?.score == null && ['submitted', 'pending_review'].includes(String(writing?.status)) &&
      <WritingReview attemptId={attemptId} approved={approved} />}
    {!loading && !error && !papers.length && <p className="text-sm text-muted">No answer paper snapshots were recorded for this attempt.</p>}
  </motion.section>
}

export function Progression() {
  const { id } = useParams()
  const { data, error, loading } = useData<Item>(`/teacher/students/${encodeURIComponent(id ?? '')}/progression`)
  return <Page title="Student progression"><Link className={secondary} to="/teacher/students">Back to students</Link><div className="mt-4"><Notice error={error} />{loading && <Loading>Loading progression…</Loading>}{data && <Details item={data} />}</div></Page>
}

