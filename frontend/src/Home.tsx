import { marketingItems } from './marketing/navigation'
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Outlet, ScrollRestoration, useLocation, useSearchParams } from 'react-router-dom'
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useAuthReady, useSession } from './Account'
import { useData } from './dashboard/shared'
import { api, downloadResource, apiUrl, getSession, subscribeSession } from './api'
import { useSyncExternalStore } from 'react'
import { observeLocalization, setLanguage, tr, useLanguage } from './localization'
import { assets as a, features, illustrations } from './home-art'
import { updatePageMetadata } from './seo'
import { Loading, Asset, Icon, Label, Layers, Notice, Page, contentWidth, field, levels, panel, primary, secondary } from './ui'
type WebsiteItem = Record<string, unknown> & { _id?: string }
type WebsiteSections = Record<string, WebsiteItem[]>
let pendingContent: Promise<WebsiteSections> | undefined
function useWebsiteContent(enabled = true, watchAnnouncements = false) {
  const [state, setState] = useState<{ data: WebsiteSections; loading: boolean; error?: string }>({ data: {}, loading: true })
  const [revision, setRevision] = useState(0)
  const hasAnnouncement = !!state.data.announcements?.length
  useEffect(() => {
    if (!enabled || !watchAnnouncements || !hasAnnouncement) return
    const refresh = () => {
      if (!document.hidden) setRevision(value => value + 1)
    }
    const timer = window.setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [enabled, watchAnnouncements, hasAnnouncement])
  useEffect(() => {
    if (!enabled) {
      setState({ data: {}, loading: true })
      return
    }
    let active = true
    // The header, page and footer request the same content on first render.
    pendingContent ??= api<WebsiteSections>('/website-content/public', 'GET', undefined, true)
      .finally(() => { pendingContent = undefined })
    pendingContent.then(
      data => { if (active) setState({ data, loading: false }) },
      error => { if (active) setState({ data: {}, loading: false, error: error.message }) },
    )
    return () => { active = false }
  }, [enabled, revision])
  return state
}
const localized = (item: WebsiteItem, key: string, language: string) => String(item[`${key}${language === 'fr' ? 'Fr' : 'En'}`] ?? '')

function VideoGhost({ label, className = '' }: { label: string; className?: string }) {
  const reduced = useReducedMotion()
  return <div className={`relative grid aspect-video w-full place-items-center overflow-hidden bg-raised ${className}`} aria-label={label} role="img">
    <motion.div className="absolute inset-0 bg-line" aria-hidden="true" animate={reduced ? undefined : { opacity: [0.08, 0.45, 0.08] }} transition={{ duration: 2.4, ease: 'easeInOut', repeat: Infinity }} />
    <span aria-hidden="true" className="relative z-10 grid size-16 place-items-center rounded-full bg-white text-black"><Icon name="play-fill" /></span>
    <span className="sr-only">{label}</span>
  </div>
}

function VideoPreview({ loading, video, label, language, className = '' }: { loading: boolean; video?: WebsiteItem; label: string; language: string; className?: string }) {
  if (loading) return <div className={`grid aspect-video w-full place-items-center bg-raised ${className}`}><Loading /></div>
  if (!video) return <VideoGhost label={label} className={className} />
  const url = typeof video.url === 'string' ? video.url : ''
  let youtubeId = ''
  if (video.source === 'youtube' && url) {
    try {
      const parsed = new URL(url)
      youtubeId = parsed.hostname.includes('youtu.be') ? parsed.pathname.slice(1) : parsed.searchParams.get('v') ?? ''
    } catch { youtubeId = '' }
  }
  const title = localized(video, 'title', language) || label
  if (youtubeId) return <iframe loading="lazy" title={title} className={`aspect-video w-full ${className}`} src={`https://www.youtube-nocookie.com/embed/${youtubeId}`} allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen />
  if (video.source === 'upload' && url) return <video className={`aspect-video w-full bg-black ${className}`} controls preload="metadata" src={apiUrl(url)} aria-label={title} />
  return <VideoGhost label={label} className={className} />
}

const socialRemixIcons: Record<string, string> = {
  facebook: 'facebook-fill', instagram: 'instagram-fill', youtube: 'youtube-fill', whatsapp: 'whatsapp-fill',
  x: 'twitter-x-fill', twitter: 'twitter-x-fill', linkedin: 'linkedin-fill', tiktok: 'tiktok-fill',
  discord: 'discord-fill', telegram: 'telegram-fill', twitch: 'twitch-fill', reddit: 'reddit-fill',
  snapchat: 'snapchat-fill', pinterest: 'pinterest-fill', messenger: 'messenger-fill', wechat: 'wechat-fill',
  weibo: 'weibo-fill', skype: 'skype-fill', line: 'line-fill', mastodon: 'mastodon-fill', threads: 'threads-fill',
}
const socialIconName = (value: unknown) => {
  const key = String(value ?? '').toLowerCase()
  return socialRemixIcons[key] ?? (Object.values(socialRemixIcons).includes(key) ? key : 'share-fill')
}

const programs = [
  ['A1', 'Beginner 1', 'Start learning French from scratch. Develop a solid understanding of basic grammar, essential vocabulary, sentence construction, and everyday expressions. Learn to introduce yourself, ask simple questions, and communicate basic personal information.'],
  ['A2', 'Beginner 2', 'Build on your A1 knowledge and explore more advanced grammatical structures and vocabulary. Learn to construct longer sentences, describe everyday situations, express your needs, and communicate with greater independence in familiar contexts.'],
  ['B1', 'Intermediate 1', 'Move beyond basic communication and develop the ability to express opinions, explain ideas, describe experiences, and participate in meaningful conversations. Strengthen your writing skills and begin practicing structured language exercises through our online platform.'],
  ['B2', 'Intermediate 2', 'Explore more complex grammatical structures, enrich your vocabulary, and refine your ability to communicate effectively in different situations. Learn to develop arguments, justify opinions, express nuanced ideas, and produce more structured spoken and written French.'],
  ['TCF/TEF', 'TCF/TEF Exam preparation', 'Familiarize yourself with the TCF and TEF examination formats through structured lessons and realistic mock tests. Practice all four language skills: listening, reading, writing, and speaking. Learn exam strategies, improve your time management, identify your weaknesses, and monitor your progress.'],
]
const welcomeMessages = [
  { fr: 'Apprenez le français avec confiance.', en: 'Learn French with confidence.' },
  { fr: 'Préparez-vous au TCF et au TEF.', en: 'Prepare for the TCF and TEF.' },
]
const tagline = 'A structured, practical approach to learning French.'
const floatingFrenchWords = [
  { word: 'Parler', position: 'left-[8%] top-[18%] text-2xl', rotation: 4 },
  { word: 'Écouter', position: 'right-[9%] top-[25%] text-xl', rotation: -6 },
  { word: 'Écrire', position: 'right-[5%] top-[60%] text-2xl', rotation: -10 },
  { word: 'Sourire', position: 'left-[10%] bottom-[17%] text-xl', rotation: -7 },
  { word: 'Découvrir', position: 'right-[32%] bottom-[15%] text-xl', rotation: 5 },
]
const navClass = ({ isActive }: { isActive: boolean }) => `inline-flex min-h-11 items-center px-2 underline-offset-8 motion-safe:transition-colors hover:text-highlight ${isActive ? 'decoration-accent underline' : ''}`
const accentAura = 'aura isolate rounded-none text-accent duration-4000 motion-reduce:animate-none'
const siteWidth = contentWidth
const homeWidth = `${siteWidth} md:max-lg:px-[30px]`
const pricingWidth = 'mx-auto w-full max-w-[1440px] px-3 md:px-[30px] lg:px-[clamp(62px,calc(11vw-51px),108px)]'
const publicLinks = [
  ['/', 'Home', 'dashboard-line'], ['/#demo', 'Demo', 'slideshow-line'],
  ['/exams', 'Exams', 'file-list-3-line'], ['/about', 'About', 'information-line'], ['/pricing', 'Pricing', 'price-tag-3-line'],
]
const tabletQuery = () => window.matchMedia('(min-width: 48rem)')
function subscribeTablet(callback: () => void) {
  const query = tabletQuery()
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

function SiteNav({ links, mobile = false, active, home = false }: { links: string[][]; mobile?: boolean; active: string; home?: boolean }) {
  return <nav aria-label={mobile ? 'Mobile navigation' : 'Main navigation'} data-mobile-nav={mobile || undefined} className={mobile ? 'fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t border-line bg-canvas px-2 pb-[env(safe-area-inset-bottom)] md:hidden print:hidden' : 'hidden items-center justify-center md:flex'}>
    {links.map(([to, label, icon]) => {
      const current = active === to
      return <Link key={to} to={to} aria-current={current ? (to.includes('#') ? 'location' : 'page') : undefined} className={mobile ? `flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-center text-sm leading-tight outline-offset-[-3px] hover:text-highlight ${current ? 'text-highlight' : 'text-ink'}` : `${navClass({ isActive: current })} ${home && to === '/#demo' ? 'md:max-lg:hidden' : ''}`}>{mobile && <Icon name={icon} />}{label}</Link>
    })}
  </nav>
}

function NavGlyph({ file, className }: { file: string; className?: string }) {
  return <span aria-hidden="true" className={`block size-6 shrink-0 bg-current mask-contain mask-center mask-no-repeat forced-colors:[forced-color-adjust:none] ${className ?? ''}`} style={{ maskImage: `url("${import.meta.env.BASE_URL}assets/mabox/${file}")` }} />
}

export function Shell() {
  const { pathname, hash } = useLocation()
  const workspace = /^\/(student|admin|teacher)(\/|$)/.test(pathname)
  const { data: website } = useWebsiteContent(!workspace, true)
  const announcement = website.announcements?.[0]
  const announcementVersion = announcement ? JSON.stringify([announcement._id, announcement.titleEn, announcement.titleFr, announcement.messageEn, announcement.messageFr, announcement.startsAt, announcement.expiresAt, announcement.published]) : ''
  // Only mount the animated banner after checking this exact version.
  const [visibleAnnouncement, setVisibleAnnouncement] = useState('')
  useEffect(() => {
    if (!announcement?._id) return
    try {
      const dismissed = localStorage.getItem(`mabox-announcement-${announcement._id}`)
      setVisibleAnnouncement(dismissed === announcementVersion ? '' : announcementVersion)
    } catch {
      setVisibleAnnouncement(announcementVersion)
    }
  }, [announcement?._id, announcementVersion])
  const session = useSyncExternalStore(subscribeSession, getSession)
  const language = useLanguage()
  const home = pathname === '/'
  const tablet = useSyncExternalStore(subscribeTablet, () => tabletQuery().matches)
  const [accountName, setAccountName] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark' | null>(() => {
    try { const value = localStorage.getItem('mabox-theme'); return value === 'light' || value === 'dark' ? value : null } catch { return null }
  })
  const light = theme === 'light' || (theme === null && pathname === '/pricing' && tablet)
  const examRoom = pathname.startsWith('/student/exam/')
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = navRef.current
    if (!examRoom || !nav) return
    const root = document.documentElement
    const observer = new ResizeObserver(() => {
      root.style.setProperty('--exam-nav-height', `${nav.offsetHeight}px`)
    })
    observer.observe(nav)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--exam-nav-height')
    }
  }, [examRoom])
  const studentWorkspace = session?.role === 'student' && workspace && !examRoom
  const authPage = /^\/(login|forgot-password|reset-password|account\/password)$/.test(pathname)
  const showFooter = !workspace && !authPage
  useEffect(() => {
    document.documentElement.lang = examRoom ? 'fr' : language
    if (examRoom) return
    return observeLocalization(language)
  }, [examRoom, language])
  useEffect(() => { updatePageMetadata(pathname, language) }, [pathname, language])
  useEffect(() => {
    if (!session) {
      setAccountName('')
      return
    }
    let active = true
    api<{ firstName?: unknown; lastName?: unknown }>('/auth/me').then(profile => {
      const name = [profile.firstName, profile.lastName]
        .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
        .map(part => part.trim())
        .join(' ')
      if (active) setAccountName(name)
    }).catch(error => {
      if (active) {
        setAccountName('')
        console.error('Unable to load the authenticated account name for navigation.', error)
      }
    })
    return () => { active = false }
  }, [session?.accessToken, session?.role])
  const workspaceLinks = session?.role === 'student' ? [
    ['/student', 'Dashboard', 'dashboard-line'], ['/student/examinations', 'Exams', 'file-list-3-line'], ['/student/resources', 'Resources', 'folder-line'],
  ] : session ? [[`/${session.role}`, 'Dashboard', 'dashboard-line']] : []

  const mobileLinks = authPage || examRoom ? [] : workspace ? workspaceLinks : publicLinks.filter(([to]) => to !== '/about')
  const desktopLinks = workspace && !examRoom ? workspaceLinks.slice(0, 1) : examRoom ? [['/student/examinations', 'Salle d’examen', 'file-list-3-line']] : [publicLinks[0], publicLinks[2], publicLinks[1], publicLinks[4]]
  const active = studentWorkspace ? '/student' : pathname === '/' && hash === '#demo' ? '/#demo' : pathname
  const sectionTitle = activeWorkspaceTitle(pathname)
  const width = studentWorkspace ? contentWidth : home ? homeWidth : pathname === '/pricing' ? pricingWidth : siteWidth
  document.documentElement.dataset.theme = light ? 'mabox-light' : 'mabox-dark'
  function toggle() {
    setTheme(light ? 'dark' : 'light')
    try { localStorage.setItem('mabox-theme', light ? 'dark' : 'light') } catch { /* theme still works in this tab */ }
  }
  return <MotionConfig reducedMotion="user">
    <a className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-canvas focus:p-3" href="#main">{examRoom ? 'Passer au contenu' : tr('Skip to content', language)}</a>
    <header ref={navRef} className="sticky top-0 z-40 bg-canvas text-ink print:static"><div className={width}><div className="relative flex min-h-12 flex-wrap items-center justify-between gap-x-2 border-b border-line pb-1 pt-2">
      <Link to="/" className="order-1 flex min-h-11 w-[30vw] max-w-[142px] sm:w-[142px] min-w-0 shrink-0 items-center" aria-label="Mabox French home"><Asset file={light ? '5577fc69cd033790.svg' : a.Maboxfrench11} alt="Mabox French" className="h-[27px] w-full object-contain object-left" /></Link>
      {sectionTitle && !examRoom ? <p aria-live="polite" className="order-3 w-full truncate px-2 text-center text-sm text-muted md:absolute md:left-1/2 md:top-1/2 md:order-none md:w-auto md:max-w-[40%] md:-translate-x-1/2 md:-translate-y-1/2">{tr(sectionTitle, language)}</p> : <div className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 md:block"><SiteNav links={desktopLinks} active={active} home={home} /></div>}
      <div className="order-2 ml-auto flex min-w-0 flex-1 items-center justify-end gap-1 md:max-w-[30%]">
        {!examRoom && <div role="group" aria-label={tr('Language', language)} className="flex shrink-0 items-center text-xs font-bold"><button type="button" aria-pressed={language === 'fr'} onClick={() => setLanguage('fr')} className={`min-h-11 px-1.5 ${language === 'fr' ? 'text-highlight' : 'text-muted hover:text-ink'}`}>FR</button><span aria-hidden="true" className="text-muted">|</span><button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')} className={`min-h-11 px-1.5 ${language === 'en' ? 'text-highlight' : 'text-muted hover:text-ink'}`}>EN</button></div>}
        <button type="button" role="switch" aria-checked={light} aria-label={examRoom ? (light ? 'Mode sombre' : 'Mode clair') : tr('Light mode', language)} onClick={toggle} className="hidden shrink-0 md:flex min-h-11 min-w-11 items-center justify-center gap-2 px-1 hover:text-highlight">
          <span aria-hidden="true" className="relative grid size-6 shrink-0 place-items-center">
            <NavGlyph file={a.LucideMoon} className={`absolute inset-0 motion-safe:transition-[opacity,rotate,scale] motion-safe:duration-300 motion-safe:ease-out ${light ? 'opacity-0 motion-safe:-rotate-45 motion-safe:scale-75' : 'opacity-100'}`} />
            <NavGlyph file="db78a63d6e1674a0.svg" className={`absolute inset-0 motion-safe:transition-[opacity,rotate,scale] motion-safe:duration-300 motion-safe:ease-out ${light ? 'opacity-100' : 'opacity-0 motion-safe:rotate-45 motion-safe:scale-75'}`} />
          </span>
          <span aria-hidden="true" className={`flex w-7 border border-current p-1 ${light ? 'justify-end' : 'justify-start'}`}><span className="size-2 bg-current" /></span>
        </button>
        <Link to={session ? `/${session.role}` : '/login'} aria-label={session ? accountName || `${session.role} dashboard` : 'Login'} className="flex min-h-11 min-w-0 items-center justify-end gap-1 px-1 hover:text-highlight sm:gap-2 [&>svg]:shrink-0 [&>img]:shrink-0"><span className={session ? 'min-w-0 truncate text-xs sm:text-sm' : ''}>{session ? accountName || 'Dashboard' : 'Login'}</span><NavGlyph file={light ? '1474cd674f1f6057.svg' : a.LucideUserRound} /></Link>
      </div>
    </div></div></header>
    <AnimatePresence>
      {announcement && visibleAnnouncement === announcementVersion && !workspace && !authPage && !examRoom && (
        <motion.aside
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
          aria-live="polite"
        >
          <div className={`${width} mx-auto py-3`}>
            <div className={`${accentAura} announcement-aura aura-dual aura-md mx-auto block w-full max-w-[900px]`}>
              <div className="grid gap-3 bg-panel px-4 py-3 text-center text-ink sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <strong>{localized(announcement, 'title', language)}</strong>
                  <p className="text-sm text-muted">{localized(announcement, 'message', language)}</p>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button type="button" className={`${secondary} min-w-11`} aria-label={language === 'fr' ? 'Fermer l’annonce' : 'Dismiss announcement'} onClick={() => { const id = String(announcement._id); setVisibleAnnouncement(''); try { localStorage.setItem(`mabox-announcement-${id}`, announcementVersion) } catch {} }}>×</button>
                </div>
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
    <div key={pathname} className="motion-safe:animate-page-arrive"><Suspense fallback={<Loading />}><Outlet /></Suspense></div>
    {showFooter && <Footer light={light} compact={examRoom} width={width} home={home} />}
    {mobileLinks.length > 0 && <><div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] md:hidden print:hidden" /><SiteNav links={mobileLinks} active={active} mobile /></>}
    <ScrollRestoration />
  </MotionConfig>
}

function activeWorkspaceTitle(pathname: string) {
  const parts = pathname.split('/').filter(Boolean)
  const role = parts[0]
  if (!['student', 'teacher', 'admin'].includes(role)) return pathname === '/account/password' ? 'Change password' : ''
  const section = parts[1]
  if (!section || section === 'dashboard') return 'Dashboard'
  if (role === 'student') {
    const labels: Record<string, string> = {
      profile: 'Profile', enrollments: 'Subscription / Enrollments', 'academic-history': 'Subscription / Academic history',
      finance: 'Subscription / Payment history', 'financial-records': 'Subscription / Payment history', resources: 'Resources', syllabus: 'Resources / Syllabus',
      examinations: 'Tests / Examinations', 'exam-results': 'Tests / Exam results', results: 'Tests / Exam results', 'level-result': 'Tests / Level results',
    }
    if (section === 'results' && parts.length > 2) return 'Tests / Exam result'
    if (section === 'exam') return 'Examination'
    return labels[section] ?? 'Dashboard'
  }
  if (role === 'teacher') {
    const labels: Record<string, string> = { students: 'Classes / My students', progression: 'Classes / Student progression', resources: 'Resources', syllabus: 'Resources / Syllabus' }
    return labels[section] ?? 'Dashboard'
  }
  const marketing = marketingItems.find(([key])=>key === section)
  if (marketing) return 'Marketing / ' + tr(marketing[1])
  const accountLabels: Record<string, string> = { students: 'Students', teachers: 'Teachers', admins: 'Admins', admissions: 'Admissions', batches: 'Batches', enrollments: 'Enrollment' }
  if (section in accountLabels) return `Accounts / ${accountLabels[section]}`
  const labels: Record<string, string> = {
    'testimonial-review': 'Testimonial submissions', syllabus: 'Learning / Syllabus', resources: 'Learning / Resources', templates: 'Exams / Exam templates', papers: 'Exams / Question papers',
    sessions: 'Exams / Exam sessions', attempts: 'Exams / Exam attempts', results: 'Exams / Exam results', finance: 'Operations / Finance', audit: 'Operations / Audit log',
  }
  return labels[section] ?? 'Dashboard'
}

function TestimonialForm() {
  const fr = useLanguage() === 'fr'
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'invalid' | 'error'>('idle')
  const student = useSession()?.role === 'student'
  const [remaining, setRemaining] = useState<number>()
  useEffect(() => {
    if (!student || state === 'busy' || state === 'invalid') return
    let active = true
    api<{ remaining: number }>('/testimonials/remaining').then(result => {
      if (active) setRemaining(result.remaining)
    }).catch(() => { /* Submission still enforces the limit. */ })
    return () => { active = false }
  }, [student, state])
  const full = student && remaining === 0
  const reduced = useReducedMotion()
  useEffect(() => {
    if (state === 'idle' || state === 'busy') return
    const timer = window.setTimeout(() => setState('idle'), 30_000)
    return () => window.clearTimeout(timer)
  }, [state])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const content = String(new FormData(form).get('content') ?? '').trim()
    if (!content || content.length > 4000) return setState('invalid')
    if (state === 'busy' || full) return
    setState('busy')
    try {
      await api('/testimonials', 'POST', { content })
      form.reset()
      setState('sent')
    } catch { setState('error') }
  }
  const submitLabel = fr ? 'Envoyer mon témoignage' : 'Submit testimonial'
  return <form className="grid max-w-sm gap-1.5 pt-1" onSubmit={submit}>
    <div className="flex flex-wrap items-center justify-between gap-1">
      <h2 className="text-base text-accent">{fr ? 'Partagez votre expérience' : 'Share your experience'}</h2>
      {student && remaining !== undefined && <span className="text-xs text-muted">{fr ? 'Restants' : 'Remaining'}: {remaining}/3</span>}
    </div>
    <div className="flex items-start gap-1.5">
      <textarea name="content" aria-label={fr ? 'Votre témoignage' : 'Your testimonial'} placeholder={fr ? 'Votre témoignage' : 'Your testimonial'}
        className={field + ' resize-y'} rows={1} maxLength={4000} required disabled={full} readOnly={state === 'busy'} onChange={() => setState('idle')} />
      <button className="grid size-11 shrink-0 place-items-center bg-accent text-on-accent hover:bg-accent-hover disabled:opacity-60" aria-label={submitLabel} title={submitLabel} disabled={full || state === 'busy'}>
        <Icon name="send-plane-line" />
      </button>
    </div>
    <p className="text-xs text-muted">{fr ? 'Votre nom et votre avis seront publics après validation.' : 'Your name and review will be public after approval.'}</p>
    <div role="status" className="text-sm empty:hidden">
      {state === 'busy' && <Loading />}
      {full && state !== 'sent' && <p>{fr ? 'Limite de trois témoignages atteinte.' : 'You have reached the three-testimonial limit.'}</p>}
      <AnimatePresence initial={false}>
        {state !== 'idle' && state !== 'busy' && (!full || state === 'sent') && <motion.div key={state}
          initial={{ opacity: 0, y: reduced ? 0 : 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduced ? 0 : -3, transition: { duration: reduced ? 0 : 0.16 } }}
          transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
          className={state === 'sent'
            ? 'flex items-start gap-2 border-l-2 border-success bg-success/10 px-3 py-2 text-success [html[data-theme=mabox-light]_&]:text-emerald-800'
            : 'flex items-start gap-2 border-l-2 border-danger bg-raised px-3 py-2 text-ink'}>
          <Icon name={state === 'sent' ? 'checkbox-circle-line' : 'error-warning-line'} />
          <span>{state === 'sent'
            ? (fr ? 'Témoignage envoyé, en attente de validation par un administrateur.' : 'Testimonial submitted and awaiting administrator approval.')
            : state === 'invalid'
              ? (fr ? 'Saisissez un témoignage de 1 à 4 000 caractères.' : 'Enter a testimonial of 1 to 4,000 characters.')
              : (fr ? 'Échec de l’envoi. Veuillez réessayer.' : 'Submission failed. Please try again.')}</span>
        </motion.div>}
      </AnimatePresence>
    </div>
  </form>
}

function Footer({ light, compact, width, home }: { light: boolean; compact: boolean; width: string; home: boolean }) {
  const [year, setYear] = useState(() => new Date().getFullYear())
  useEffect(() => {
    let timer: number
    function scheduleUpdate() {
      const now = new Date()
      setYear(now.getFullYear())
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = window.setTimeout(scheduleUpdate, midnight.getTime() - now.getTime())
    }
    scheduleUpdate()
    return () => window.clearTimeout(timer)
  }, [])
  const { data: content } = useWebsiteContent()
  const language = useLanguage()
  const session = useSession()
  const socials = content.social ?? []
  const contacts = content.contacts ?? []
  return <footer className={`${width} pb-4 pt-3 print:hidden`}>{!compact && <div className={`grid gap-x-8 gap-y-7 border-t border-line px-4 py-5 md:grid-cols-[1.1fr_1fr] xl:grid-cols-[1.35fr_1fr_.75fr] ${home ? 'md:max-lg:grid-cols-[minmax(0,1.34fr)_minmax(0,1fr)] md:max-lg:pt-3' : ''}`}>
    <div className="min-w-0 space-y-2 text-subtle md:row-span-2 xl:row-span-1"><Link to="/" className="inline-flex min-h-11 items-center"><Asset file={light ? '0ee5f5968be01bce.svg' : a.Maboxfrench111} alt="Mabox French" /></Link><p>{language === 'fr' ? 'Apprenez le français en travaillant ou en étudiant' : 'Learn French while doing your job or your studies'}</p>{socials.length > 0 && <nav className="flex flex-wrap gap-2" aria-label="Mabox French social channels">{socials.map((item, index) => <a key={String(item._id ?? index)} className="grid size-11 place-items-center bg-accent text-on-accent hover:bg-accent-hover" aria-label={String(item.platform)} href={String(item.url)} target="_blank" rel="noopener noreferrer"><Icon name={socialIconName(item.icon)} /></a>)}</nav>}{session && !session.mustChangePassword && <TestimonialForm />}</div>
    {contacts.length > 0 && <div className="grid content-start text-subtle"><h2 className="text-2xl text-accent">{language === 'fr' ? 'Contact' : 'Contact'}</h2><p className="max-w-xs text-sm text-muted">{language === 'fr' ? 'Pour toute question sur les cours, les abonnements ou les examens, contactez-nous.' : 'For help with classes, subscriptions, or exams, contact us.'}</p>{contacts.map((item, index) => { const value = String(item.value ?? ''); const type = String(item.type ?? ''); const label = localized(item, 'label', language); return <a key={String(item._id ?? index)} className="flex min-h-11 items-center gap-2 hover:text-highlight" href={type === 'email' ? `mailto:${value}` : `tel:${value.replace(/[^+\d]/g, '')}`}><Icon name={type === 'email' ? 'mail-line' : 'phone-line'} />{label && <span>{label}:</span>}{value}</a> })}<p className="flex min-h-11 items-center gap-2"><Icon name="time-line" />Mon/Sat - 10AM/7PM</p></div>}
    <div className="grid content-start text-subtle"><h2 className="text-2xl text-accent">{language === 'fr' ? 'Liens utiles' : 'Quick links'}</h2><Link to="/about" className="flex min-h-11 items-center hover:text-highlight">{language === 'fr' ? 'À propos' : 'About Us'}</Link><Link to="/resources" className="flex min-h-11 items-center hover:text-highlight">{language === 'fr' ? 'Ressources' : 'Resources'}</Link><Link to="/exams" className="flex min-h-11 items-center hover:text-highlight">{language === 'fr' ? 'Examens' : 'Exams'}</Link><Link to="/privacy" className="flex min-h-11 items-center hover:text-highlight">{language === 'fr' ? 'Politique de confidentialité' : 'Privacy Policy'}</Link></div>
  </div>}<p className="border-t border-line py-3 text-center text-sm text-muted">Copyright © {year} Mabox French. All rights reserved.</p></footer>
}
function DecorationTitle({ title, id }: { title: string; id?: string }) {
  const [first = '', ...rest] = [...title.trim()]
  return <h2 id={id} className="text-center text-[clamp(1.75rem,5vw,3rem)] leading-none md:max-lg:text-4xl"><span className="font-initial text-[clamp(3.75rem,10vw,8rem)] leading-[.85] font-normal text-highlight md:max-lg:text-[128px]">{first}</span>{rest.join('')}</h2>
}
function Art({ index }: { index: number }) {
  const { width, height, layers } = illustrations[index]
  return <div className={index === 6 ? 'absolute left-[-56.3%] top-[2.1%] w-[256%]' : 'relative mx-auto w-full max-w-[284.667px]'} style={{ aspectRatio: `${width}/${height}` }}>
    <Layers layers={layers} />
  </div>
}

function WelcomeMessage() {
  const [welcomeIndex, setWelcomeIndex] = useState(0)
  const [welcomeEnglish, setWelcomeEnglish] = useState(false)
  const [typedWelcome, setTypedWelcome] = useState('')
  const [deletingWelcome, setDeletingWelcome] = useState(false)
  const reduced = useReducedMotion()
  const welcomeText = welcomeMessages[welcomeIndex][welcomeEnglish ? 'en' : 'fr']
  useEffect(() => {
    if (reduced) {
      setTypedWelcome(welcomeText)
      const timer = window.setTimeout(() => {
        setTypedWelcome('')
        if (welcomeEnglish) {
          setWelcomeEnglish(false)
          setWelcomeIndex(index => (index + 1) % welcomeMessages.length)
        } else setWelcomeEnglish(true)
      }, 3200)
      return () => window.clearTimeout(timer)
    }

    if (deletingWelcome && typedWelcome.length > 0) {
      const timer = window.setTimeout(() => setTypedWelcome(text => text.slice(0, -1)), 38)
      return () => window.clearTimeout(timer)
    }
    if (deletingWelcome) {
      const timer = window.setTimeout(() => {
        setDeletingWelcome(false)
        if (welcomeEnglish) {
          setWelcomeEnglish(false)
          setWelcomeIndex(index => (index + 1) % welcomeMessages.length)
        } else setWelcomeEnglish(true)
      }, 320)
      return () => window.clearTimeout(timer)
    }
    if (typedWelcome.length < welcomeText.length) {
      const timer = window.setTimeout(() => setTypedWelcome(welcomeText.slice(0, typedWelcome.length + 1)), 80)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => setDeletingWelcome(true), 1600)
    return () => window.clearTimeout(timer)
  }, [deletingWelcome, reduced, typedWelcome, welcomeEnglish, welcomeText])
  return (
    <div className="flex min-h-10 max-w-full items-center justify-center gap-2 md:gap-[18px]" aria-label="French and English messages">
      <Asset file={welcomeEnglish ? a.OpenmojiFlagEngland : a.OpenmojiFlagFrance} className="size-6 shrink-0" />
      <p lang={welcomeEnglish ? 'en' : 'fr'} className="min-w-0 border-l border-line pl-2.5 text-center font-quote text-sm italic md:text-base">
        <span aria-hidden="true">{typedWelcome || '\u00a0'}<span className="ml-0.5 inline-block h-[1em] w-px translate-y-0.5 bg-current motion-safe:animate-pulse" /></span>
        <span className="sr-only">{welcomeText}</span>
      </p>
    </div>
  )
}

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia('(min-width: 64rem)')
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}

function FloatingWords() {
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia('(min-width: 64rem)').matches)
  const [wordPhase, setWordPhase] = useState(0)
  const [wordTrajectories, setWordTrajectories] = useState(() => floatingFrenchWords.map(({ rotation }) => ({ x: 0, y: 0, rotation })))
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!desktop || reduced) return
    const timer = window.setInterval(() => {
      setWordPhase(phase => phase + 1)
      setWordTrajectories(floatingFrenchWords.map(({ rotation }) => ({
        x: Math.round((Math.random() - 0.5) * 64),
        y: Math.round((Math.random() - 0.5) * 44),
        rotation: rotation + Math.round((Math.random() - 0.5) * 12),
      })))
    }, 2600)
    return () => window.clearInterval(timer)
  }, [desktop, reduced])
  if (!desktop) return null
  return (
    <div className="pointer-events-none absolute inset-0 hidden font-heading font-bold text-line [html[data-theme=mabox-light]_&]:text-muted lg:block" aria-hidden="true">
      {floatingFrenchWords.map(({ word, position }, index) => {
        const visible = (wordPhase + index) % 4 !== 0
        const trajectory = wordTrajectories[index]
        return <motion.span
          key={word}
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={reduced ? { opacity: visible ? 0.55 : 0, x: 0, y: 0, rotate: floatingFrenchWords[index].rotation } : { opacity: visible ? 0.55 : 0, x: trajectory.x, y: trajectory.y, rotate: trajectory.rotation }}
          transition={{ opacity: { duration: 0.75, ease: 'easeInOut' }, x: { duration: 2.4, ease: 'easeInOut' }, y: { duration: 2.4, ease: 'easeInOut' }, rotate: { duration: 2.4, ease: 'easeInOut' } }}
          className={`absolute select-none whitespace-nowrap ${position}`}
        >{word}</motion.span>
      })}
    </div>
  )
}

export function Home() {
  const { data: website, loading } = useWebsiteContent()
  const language = useLanguage()
  const homepageVideo = (slot: string) => website.videos?.find(video => video.homepageSlot === slot)
  const reduced = useReducedMotion()
  const scrollReveal = {
    initial: reduced ? false : { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 'some' as const },
    transition: { duration: reduced ? 0 : 0.36, ease: 'easeOut' as const },
  }
  return <main id="main" data-node-id="8002:55" data-tablet-node-id="8413:5133" className="relative isolate overflow-clip">
    <div className={`${homeWidth} space-y-4 md:max-lg:space-y-2.5`}>
      <section className="relative flex flex-col items-center gap-4 overflow-hidden border-b border-line py-5 md:px-2.5 md:max-lg:py-2.5 lg:pb-5 lg:pt-6" aria-label="Mabox French online courses" data-node-id="8006:3">
        <h1>
          <picture className="[html[data-theme=mabox-light]_&]:hidden"><source media="(min-width: 48rem) and (width < 64rem)" srcSet={`${import.meta.env.BASE_URL}assets/mabox/44cbd400d7010cad.svg`} /><Asset file={a.MaboxfrenchLogoVariant5} alt="Mabox French" className="h-auto w-[668px] max-w-full md:max-lg:w-auto" /></picture>
          <Asset file="5577fc69cd033790.svg" alt="Mabox French" className="hidden h-auto w-[668px] max-w-full md:max-lg:w-auto [html[data-theme=mabox-light]_&]:block" />
        </h1>
        <div className="flex flex-wrap items-center justify-center gap-3" aria-label="Course levels">{[[a.A1, 'A1'], [a.A2, 'A2'], [a.B1, 'B1'], [a.B2, 'B2'], [a.Tef, 'TEF'], [a.Tcf, 'TCF']].map(([file, name]) => <a href="#batches" className="flex min-h-11 items-center" key={name}><Asset file={file} alt={name} className={name === 'TCF' ? '[html[data-theme=mabox-light]_&]:brightness-0' : undefined} /></a>)}</div>
        <WelcomeMessage />
        <div className="relative mt-2 w-full max-w-[448px] pt-8 md:max-lg:mt-0 md:max-lg:pt-9"><Asset file={a.ChatQuoteFill} className="absolute left-0 top-0 size-6 [html[data-theme=mabox-light]_&]:invert" /><blockquote className={`${panel} px-3 py-1.5 text-center font-quote text-base italic text-muted md:max-lg:py-[3px]`}>Every great dream deserves a chance.<br />We turn people's dreams into reality.</blockquote></div>
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 py-1 md:max-lg:py-2">
          <span className={`${accentAura} aura-sm`}><Link to="/#demo" className={`btn ${primary} h-auto rounded-none px-2 text-base font-normal shadow-none`}><Asset file={a.RemixSlideshowFill} className="size-6" />Book a Demo Class</Link></span>
          <Link to="/pricing" className={`${secondary} !border-ink !bg-transparent !px-2 text-base`}><Asset file={a.RemixEye2Line} className="size-6 [html[data-theme=mabox-light]_&]:invert" />View our prices</Link>
        </div>
        <FloatingWords />
      </section>
      <motion.section {...scrollReveal} id="about" className="scroll-mt-5 space-y-3">
        <DecorationTitle title={tr('Why choose us', language)} />
        <p className="text-center font-mono text-sm md:text-base">{tr('Meet the best and the most interactive and effective way to learn online', language)}</p>
        <div className="mx-auto grid max-w-[810px] gap-5 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-12">
          <div className="grid justify-items-center gap-4 text-center md:justify-items-end md:text-right"><h3 className="text-3xl">{tr('Speak With Cofidense', language)}</h3><article className={`${panel} grid max-w-md gap-2 p-4 text-left`}><h4 className="text-xl">TCF <span className="text-highlight">SPEAKING</span> Sample</h4><p className="text-sm text-muted">{tr('We offer a well-structured teaching approach. Easy to follow and efficient.', language)}</p><p className="text-sm text-muted">{tr('The development of our syllabus (grammar, vocabulary) along with the exercises.', language)}</p></article></div>
          <VideoPreview loading={loading} video={homepageVideo('tcf_speaking')} label={tr('Preview: TCF Speaking Sample', language)} language={language} className="md:aspect-[3/4]" />
        </div>
        <p className="py-3 text-center font-quote text-sm italic text-muted">{tr('Meet the best and the most interactive and effective way to learn online', language)}</p>
        <div className="grid gap-6">{features.map(([title, ...copy], index) => <motion.article initial={reduced ? false : { y: 10, opacity: .78 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true, amount: .12 }} transition={{ duration: .3 }} key={title} className="relative grid items-center border border-line bg-raised md:grid-cols-[minmax(0,284.667px)_minmax(0,1fr)] md:max-lg:min-h-[305px] md:max-lg:items-start md:max-lg:gap-2.5 lg:grid-cols-[minmax(0,24%)_minmax(0,1fr)_minmax(0,16%)]">
          <div className="p-4 md:p-0"><Art index={index} /></div><div className="relative z-10 grid h-full content-start gap-3 bg-panel px-6 py-5 md:max-lg:py-[13px]"><h3 className="text-2xl leading-8 md:max-lg:text-xl/7">{title}</h3>{copy.map(part => <p key={part} className="text-muted">{part}</p>)}</div>
          <span aria-hidden="true" className="hidden select-none text-center font-number text-[clamp(5rem,15vw,15rem)] leading-none font-bold text-detail lg:block">{index + 1}</span>
        </motion.article>)}</div>
      </motion.section>
      <motion.section {...scrollReveal} className="mx-auto max-w-[1100px] space-y-4" aria-labelledby="class-view-title">
        <header className="mx-auto max-w-3xl space-y-2 text-center">
          <DecorationTitle id="class-view-title" title={tr('Want to have a look?', language)} />
          <p className="font-quote text-sm italic text-muted">{tr("We don't make unrealistic promises.", language)} {tr('We deliver exactly what you pay for.', language)}</p>
          <p className="text-muted">{tr("Take a look at our classes from both the teacher's and the student's perspectives and see the learning experience for yourself.", language)}</p>
        </header>
        <div className="grid gap-4">
          <article className="grid border border-line bg-panel md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <VideoPreview loading={loading} video={homepageVideo('student_view')} label={tr('Preview: View from student side', language)} language={language} className="md:aspect-[3/2]" />
            <div className="grid content-start gap-2 p-4"><h3 className="text-xl">{tr('View from student side', language)}</h3><p className="text-sm text-muted">{tr('Here, you can watch a B1-level student participating in a speaking class and putting into practice the vocabulary and grammar skills acquired from the A1 level.', language)}</p><p className="text-sm text-muted">{tr('The topic focuses on expressing an opinion and sharing personal experiences after visiting a restaurant.', language)}</p></div>
          </article>
          <article className="grid border border-line bg-panel md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <VideoPreview loading={loading} video={homepageVideo('teacher_view')} label={tr('Preview: View from teacher side', language)} language={language} className="md:aspect-[3/2]" />
            <div className="grid content-start gap-2 p-4"><h3 className="text-xl">{tr('View from teacher side', language)}</h3><p className="text-sm text-muted">{tr('Here, you can watch a tutor teaching a B2-level student how to use the infinitive in French.', language)}</p><p className="text-sm text-muted">{tr('The lesson focuses on understanding the different uses of the infinitive, learning the grammatical rules, and applying them correctly in everyday communication.', language)}</p></div>
          </article>
        </div>
      </motion.section>
      <motion.section {...scrollReveal} id="batches" className="scroll-mt-5"><DecorationTitle title={tr('Available batches', language)} /><p className="mx-auto mt-4 max-w-5xl text-center font-mono text-sm md:text-base">Our French courses follow a progressive learning path, with each level building upon the knowledge and skills acquired in the previous one. Before moving to the next level, students must demonstrate a good understanding of the current level through assessments and practical exercises.<br />This ensures that every student develops strong foundations and progresses with confidence.</p><ProgramCards /></motion.section>
      {!!website.testimonials?.length && <motion.section {...scrollReveal} className="min-w-0 space-y-3">
        <DecorationTitle title={tr('What people say', language)} />
        <div className="flex snap-x items-start justify-center-safe gap-3 overflow-x-auto pb-1">
          {website.testimonials.map((review, index) => {
            const name = String(review.name ?? '')
            const initial = name.trim().slice(0, 1).toLocaleUpperCase(language)
            const role = localized(review, 'role', language)
            return <blockquote key={String(review._id ?? index)} className={`${panel} w-[min(85vw,300px)] max-w-full shrink-0 snap-start p-3 text-sm wrap-anywhere`}>
              <p className="text-muted">“{localized(review, 'text', language)}”</p>
              <footer className="mt-2 flex items-center gap-2">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-accent bg-raised font-heading text-highlight">{initial || '?'}</span>
                <div className="min-w-0"><strong>{name}</strong>{role && <span className="block text-xs text-muted">{role}</span>}</div>
                {typeof review.destinationUrl === 'string' && review.destinationUrl && <a className="ml-auto inline-flex min-h-11 shrink-0 items-center text-highlight hover:underline" href={review.destinationUrl} target="_blank" rel="noopener noreferrer">{language === 'fr' ? 'Voir' : 'View'}</a>}
              </footer>
            </blockquote>
          })}
        </div>
      </motion.section>}      <motion.section {...scrollReveal} id="demo" className="mx-auto max-w-[896px] scroll-mt-5 py-5 md:max-lg:pt-9"><h2 className="mb-6 text-center text-[clamp(1.6rem,4vw,2.25rem)] md:max-lg:text-3xl">Request A Free Demo Class</h2><div className="grid items-center gap-4 lg:grid-cols-[minmax(0,40%)_minmax(0,1fr)] lg:gap-0"><div className="relative mx-auto hidden aspect-[357/659] w-full max-w-[180px] self-center overflow-hidden border border-r-0 border-line bg-canvas lg:block lg:max-w-none" aria-label="Start Demo illustration" role="img"><Art index={6} /></div><AdmissionForm home /></div></motion.section>
    </div>
  </main>
}

function ProgramCards() {
  return <div className="mx-auto flex max-w-[1020px] flex-wrap justify-center gap-3 py-8 md:max-lg:max-w-[650px] md:max-lg:gap-2.5 md:max-lg:py-9">
    {programs.map(([level, title, copy], index) => <article key={level} className="flex w-full max-w-[320px] flex-col border border-line bg-canvas p-3 sm:basis-[calc(50%-12px)] md:max-lg:basis-[320px] md:max-lg:p-2 lg:basis-[calc(33.33%-12px)]">
      <h3 className={`grid h-[141px] place-items-center ${index === 4 ? 'font-heading text-[clamp(2rem,4vw,3.5rem)] md:max-lg:text-6xl' : 'font-batch text-[clamp(3.25rem,7vw,6rem)] font-normal md:max-lg:text-7xl'} ${index < 2 ? 'text-[#00a4f2] [html[data-theme=mabox-light]_&]:text-[#0072ab]' : 'text-[#ff104e] [html[data-theme=mabox-light]_&]:text-[#b8103d]'}`}>{level}</h3><strong>{title}</strong>
      <div className="my-2 grid gap-1 text-sm text-muted"><p className="flex items-center gap-2"><Asset file={a.RemixCalendarLine} className="size-4 [html[data-theme=mabox-light]_&]:invert" />Duration: 2 months</p><p className="flex items-center gap-2"><Asset file={a.RemixTeamFill} className="size-4 [html[data-theme=mabox-light]_&]:invert" />Flexible class size</p></div>
      <p className="mb-3 grow border-t border-line pt-2 text-sm text-muted md:max-lg:min-h-[225px] md:max-lg:text-base">{copy}</p>
      <Link className={`${primary} md:max-lg:text-base md:max-lg:font-normal`} to={`/contact?level=${encodeURIComponent(level === 'TCF/TEF' ? 'TCF Canada' : level)}`}>Book for {level} Class</Link>
    </article>)}
  </div>
}

function DemoField({ file, enabled, children }: { file: string; enabled: boolean; children: ReactNode }) {
  return <span className="relative block min-w-0">{enabled && <Asset file={file} className="pointer-events-none absolute left-2 top-2.5 hidden md:max-lg:block" />}{children}</span>
}

const Calendar = lazy(() => import('./DateTimePicker').then(module => ({ default: module.DateTimePicker })))

function DemoDate(props: React.ComponentProps<typeof Calendar>) {
  const container = useRef<HTMLDivElement>(null)
  const [nearby, setNearby] = useState(false)
  useEffect(() => {
    if (!container.current || !window.IntersectionObserver) {
      setNearby(true)
      return
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setNearby(true)
        observer.disconnect()
      }
    }, { rootMargin: '600px' })
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [])
  const placeholder = <input className={field + ' ' + (props.className ?? '')} placeholder="DD/MM/YYYY" readOnly />
  return <div ref={container} className="min-w-0">
    {nearby ? <Suspense fallback={placeholder}><Calendar {...props} /></Suspense> : placeholder}
  </div>
}

export function AdmissionForm({ home = false }: { home?: boolean }) {
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [demoDate, setDemoDate] = useState('')
  const [startingDate, setStartingDate] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const { firstName, lastName, email, phone, requestedLevel, date, starting, reason } = Object.fromEntries(new FormData(form))
    const plan = plans.find(item => item.name === params.get('plan'))
    const message = [plan && `Pricing inquiry: ${plan.name}`, date && `Preferred demo date: ${date}`, starting && `Preferred start date: ${starting}`, reason].filter(Boolean).join('\n')
    setBusy(true); setError(''); setSuccess('')
    try { await api('/admission-requests', 'POST', { firstName, lastName, email, requestedLevel, ...(phone ? { phone } : {}), ...(message ? { message } : {}) }, true); form.reset(); setDemoDate(''); setStartingDate(''); setSuccess('Request received. The Mabox team will contact you; this does not confirm a booking.') }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const initial = params.get('level') ?? ''
  const today = new Date()
  const minDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const iconField = `${field} ${home ? 'md:max-lg:pl-12' : ''}`
  return <form onSubmit={submit} className={`${panel} grid gap-3 p-5 ${home ? 'md:max-lg:gap-[15px] md:max-lg:px-[19px] md:max-lg:py-[17px] md:max-lg:[&_label]:text-base md:max-lg:[&_label]:gap-1' : ''}`}>
    <div className="grid gap-3 min-[480px]:grid-cols-2"><Label title="First name"><DemoField file={a.LucideUserRound1} enabled={home}><input className={iconField} name="firstName" autoComplete="given-name" placeholder="First name" required maxLength={100} /></DemoField></Label><Label title="Last name"><DemoField file={a.LucideUserRound1} enabled={home}><input className={iconField} name="lastName" autoComplete="family-name" placeholder="Last name" required maxLength={100} /></DemoField></Label></div>
    <Label title="Phone"><DemoField file={a.LucideUserRound1} enabled={home}><input className={iconField} name="phone" type="tel" autoComplete="tel" placeholder="Enter your phone number" maxLength={32} /></DemoField></Label>
    <Label title="Email"><DemoField file={a.LucideMail} enabled={home}><input className={iconField} name="email" type="email" autoComplete="email" placeholder="Enter your email" required maxLength={254} /></DemoField></Label>
    <Label title="Course level"><select name="requestedLevel" className={field} required defaultValue={levels.includes(initial) ? initial : ''}><option value="" disabled>Select your preferred level</option>{levels.map(level => <option key={level}>{level}</option>)}</select></Label>
    <Label title="Preferred demo date"><DemoField file={a.LucideMail} enabled={home}><DemoDate name="date" value={demoDate} onChange={setDemoDate} minDate={minDate} className={iconField} /></DemoField></Label>
    <Label title="Starting date"><DemoField file={a.LucideMail} enabled={home}><DemoDate name="starting" value={startingDate} onChange={setStartingDate} minDate={minDate} className={iconField} /></DemoField></Label>
    <Label title="Reason"><DemoField file={a.LucideMail} enabled={home}><textarea className={iconField} name="reason" placeholder="Why learn French?" rows={2} maxLength={3800} /></DemoField></Label>
    <Notice error={error} success={success} /><motion.button whileTap={{ scale: .98 }} disabled={busy} className={`${primary} justify-self-end ${home ? 'md:max-lg:text-base md:max-lg:font-normal' : ''}`}><Asset file={a.LucideHandCoins} className={home ? 'size-5 md:max-lg:size-auto' : 'size-5'} />{busy ? 'Submitting…' : 'Request a demo'}</motion.button>
  </form>
}
const standardFeatures = ['Basic components library', 'Community support', '1GB storage space']
const plans = [
  { name: 'VIP', audience: 'TCF/TEF', level: 'TCF Canada', price: '$172.45', features: ['One to one class', '1/2 Saturday include', 'Syllabus', 'Self studies materials'] },
  { name: 'Premium', audience: 'B1/B2', level: 'B1', price: '$129.97', features: ['Up to 3 Students in the class', ...standardFeatures] },
  { name: 'Standard', audience: 'A1/A2', level: 'A1', price: '$97', features: ['Up to 5 students in the class', ...standardFeatures] },
]
export function Privacy() {
  const language = useLanguage()
  const french = language === 'fr'
  return <Page centered title={french ? 'Politique de confidentialité' : 'Privacy Policy'} intro={french ? 'Vos informations personnelles sont protégées et utilisées uniquement pour vous accompagner.' : 'Your personal information is protected and used only to support your learning and account.'}>
    <section className={`${panel} mx-auto grid max-w-3xl gap-4 p-5 text-muted sm:p-6`}>
      <p>{french ? 'Nous protégeons les informations de votre compte et de votre parcours. Nous les utilisons pour gérer les cours, les abonnements, les examens et les demandes d’assistance.' : 'We keep your account and learning information protected. We use it to manage classes, subscriptions, exams, and support requests.'}</p>
      <p>{french ? 'L’accès aux informations est réservé aux membres de l’équipe autorisés qui en ont besoin pour vous accompagner. Les justificatifs de paiement sont conservés dans un espace privé et ne sont accessibles qu’à vous et aux membres autorisés de l’équipe.' : 'Access is limited to authorized team members who need the information to support you. Payment bills are stored privately and can only be accessed by you and authorized team members.'}</p>
      <p>{french ? 'Si vous avez une question sur vos informations ou souhaitez demander une correction, contactez-nous.' : 'If you have a question about your information or would like to request a correction, please contact us.'}</p>
    </section>
  </Page>
}

export function Pricing() {
  const { data: content, loading, error } = useWebsiteContent()
  const language = useLanguage()
  const plans = content.pricing ?? []
  return <main id="main" data-node-id="8413:2953" className={`${pricingWidth} pb-4 pt-2`}>
    <header className="text-center"><h1 className="text-[clamp(2.25rem,11.5vw,3rem)] leading-none md:text-6xl xl:text-7xl">{language === 'fr' ? 'Nos tarifs' : 'Our pricing'}</h1><p className="mt-5 text-ink">{language === 'fr' ? 'Découvrez nos formules' : 'Check out our affordable pricing plans'}</p></header>
    {loading && <Loading />}<Notice error={error} />
    <div className="mx-auto mt-8 flex max-w-[1140px] flex-wrap items-stretch justify-center gap-5">
      {plans.map((plan, index) => {
        const highlighted = plan.highlighted === true
        const features = Array.isArray(plan[`features${language === 'fr' ? 'Fr' : 'En'}`]) ? plan[`features${language === 'fr' ? 'Fr' : 'En'}`] as string[] : []
        const destination = String(plan.destination ?? '/contact')
        const content = <article key={String(plan._id ?? index)} className={`flex w-full min-w-0 max-w-[360px] flex-col border bg-panel content-arrive px-5 pt-5 font-mono text-ink ${highlighted ? 'min-h-[450px] border-accent/40 pb-[calc(1.25rem-var(--aura-padding))]' : 'min-h-[425px] border-line pb-5'}`}>
          <h2 className={highlighted ? 'text-3xl leading-none text-accent' : 'text-xl'}>{localized(plan, 'name', language)}</h2>
          <p className="mt-2 text-sm text-subtle">{localized(plan, 'audience', language)}</p>
          <p className="my-2 font-price text-4xl font-bold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: String(plan.currency ?? 'USD') }).format(Number(plan.price ?? 0))}</p>
          <p className="text-muted">{localized(plan, 'billing', language)}</p>
          {localized(plan, 'description', language) && <p className="mt-3 text-sm text-muted">{localized(plan, 'description', language)}</p>}
          <ul className="my-5 grid grow content-start gap-3 border-t border-line pt-4">{features.map(feature => <li key={feature} className="flex items-start gap-3 text-sm sm:text-base"><Asset file="c7b5469da4b9d94c.svg" className="size-6 shrink-0 [html[data-theme=mabox-dark]_&]:invert" />{feature}</li>)}</ul>
          <Link className={highlighted ? primary : 'inline-flex min-h-11 items-center justify-center gap-2 bg-neutral-action px-4 py-2 text-center text-sm font-bold text-on-neutral-action motion-safe:transition-colors hover:bg-neutral-action-hover'} to={destination.startsWith('/') && !destination.startsWith('//') ? destination : '/contact'}>{localized(plan, 'button', language)}<NavGlyph file="9991fb9fabd6b6e7.svg" /></Link>
        </article>
        return highlighted ? <div key={String(plan._id ?? index)} className={`${accentAura} aura-dual aura-md flex w-full max-w-[380px] justify-center`}>{content}</div> : content
      })}
    </div>
    {!loading && !error && !plans.length && <p className="mx-auto mt-8 max-w-xl text-center text-muted">{language === 'fr' ? 'Aucune formule tarifaire n’est publiée pour le moment.' : 'No pricing plans are published yet.'}</p>}
    <p className="mx-auto mt-4 text-center text-sm text-muted">{language === 'fr' ? 'Confirmez les tarifs et disponibilités avec Mabox. La demande de formule ne déclenche aucun paiement.' : 'Confirm current prices and availability with Mabox. Selecting a plan sends you to an inquiry form; it won’t charge you.'}</p>
  </main>
}

export function About() {
  const language = useLanguage()
  const fr = language === 'fr'
  return <Page centered title={fr ? 'À propos de Mabox French' : 'About Mabox French'} intro={fr ? 'Une formation privée pour apprendre le français et se préparer au TCF et au TEF.' : 'A private institution for learning French and preparing for the TCF and TEF.'}>
    <div className="mx-auto grid max-w-3xl gap-4">
      <article className={`${panel} grid gap-3 p-5`}><h2 className="text-2xl">{fr ? 'Notre approche' : 'Our approach'}</h2><p className="text-muted">{fr ? 'Depuis plus de cinq ans, nous enseignons le français avec une approche structurée, pratique et orientée vers les examens. Les cours aident les apprenants à développer leurs compétences et à suivre leurs progrès.' : 'For more than five years, we have taught French through a structured, practical, and exam-oriented approach. Our courses help learners develop their skills and follow their progress.'}</p><p className="text-muted">{fr ? 'Nous préparons les apprenants au TCF et au TEF et travaillons les compétences nécessaires à leur parcours.' : 'We prepare learners for the TCF and TEF and work on the skills they need for their learning goals.'}</p></article>
      <article className={`${panel} grid gap-3 p-5`}><h2 className="text-2xl">{fr ? 'Apprentissage et progression' : 'Learning and progress'}</h2><p className="text-muted">{fr ? 'Notre plateforme associe des cours, des exercices et des évaluations pour soutenir une progression régulière en français.' : 'Our platform brings together lessons, practice, and assessments to support steady progress in French.'}</p><Link className={`${primary} justify-self-start`} to="/exams">{fr ? 'Découvrir les examens' : 'Explore examinations'}</Link></article>
    </div>
  </Page>
}

export function ResourceAccess({ children }: { children: ReactNode }) {
  const ready = useAuthReady()
  const session = useSession()
  const fr = useLanguage() === 'fr'
  if (!ready) return <Loading />
  if (session?.mustChangePassword) return <Navigate to="/account/password" replace />
  if (session) return <>{children}</>
  return <Page centered title={fr ? 'Accès restreint' : 'Access Restricted'}>
    <div className="mx-auto grid max-w-xl justify-items-center gap-5 py-8 text-center">
      <span className="text-4xl text-highlight"><Icon name="lock-line" /></span>
      <p>{fr ? 'Nous sommes désolés, mais nos ressources pédagogiques sont exclusivement réservées aux élèves inscrits. Inscrivez-vous à l’un de nos cours de français pour accéder à nos supports et ressources pédagogiques.' : "We're sorry, but our learning resources are exclusively available to enrolled students. Please enroll in one of our French courses to gain access to our educational materials and learning resources."}</p>
      <div className="flex flex-wrap justify-center gap-3"><Link className={primary} to="/#batches">{fr ? 'Voir les cours' : 'View Courses'}</Link><Link className={secondary} to="/login">{fr ? 'Se connecter' : 'Sign In'}</Link></div>
    </div>
  </Page>
}

export function PublicResources() {
  const { data, loading, error } = useData<WebsiteItem[]>('/website-content/resources')
  const [failed, setFailed] = useState(false)
  const language = useLanguage()
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const labels: Record<string, string> = language === 'fr' ? { all: 'Toutes les ressources', tests: 'Tests', notes: 'Notes', videos: 'Vidéos', audio: 'Audio', websites: 'Sites recommandés', books: 'Livres recommandés' } : { all: 'All resources', tests: 'Tests', notes: 'Notes', videos: 'Videos', audio: 'Audio', websites: 'Recommended websites', books: 'Recommended books' }
  const items = (data ?? []).filter(item => (category === 'all' || item.category === category) && `${localized(item, 'title', language)} ${localized(item, 'description', language)} ${item.category ?? ''}`.toLowerCase().includes(query.toLowerCase()))
  async function download(item: WebsiteItem) {
    setFailed(false)
    try { await downloadResource('/website-content/resources/' + item._id + '/download') }
    catch { setFailed(true) }
  }
  return <Page centered title={language === 'fr' ? 'Ressources' : 'Resources'} intro={language === 'fr' ? 'Parcourez les ressources publiées par Mabox French.' : 'Browse resources published by Mabox French.'}>
    <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label={language === 'fr' ? 'Catégories de ressources' : 'Resource categories'} className="grid content-start gap-1">{Object.entries(labels).map(([key, label]) => <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)} className={`min-h-11 border px-3 text-left ${category === key ? 'border-accent bg-raised text-highlight' : 'border-line hover:bg-raised'}`}>{label}</button>)}</nav>
      <section className="grid content-start gap-3"><label className="grid gap-1 text-sm">{language === 'fr' ? 'Rechercher' : 'Search'}<input className={field} value={query} onChange={event => setQuery(event.target.value)} /></label>
        {loading && <Loading />}<Notice error={error} />
        {failed && <Notice error={language === 'fr' ? 'Téléchargement impossible.' : 'Download failed.'} />}
        {items.map((item, index) => <article key={String(item._id ?? index)} className={`${panel} content-arrive grid gap-2 p-4`}>{typeof item.thumbnailUrl === 'string' && item.thumbnailUrl && <img loading="lazy" decoding="async" src={item.thumbnailUrl} alt="" className="max-h-48 w-full object-cover" />}<div className="flex items-start justify-between gap-3"><h2 className="text-xl">{localized(item, 'title', language)}</h2><span className="shrink-0 text-xs text-muted">{labels[String(item.category)] ?? item.category}</span></div><p className="text-sm text-muted">{localized(item, 'description', language)}</p>{item.source === 'upload' ? <button className={secondary + ' justify-self-start'} onClick={() => download(item)}>{language === 'fr' ? 'Télécharger' : 'Download'}</button> : <a className={secondary + ' justify-self-start'} href={String(item.url)} target="_blank" rel="noopener noreferrer">{language === 'fr' ? 'Ouvrir la ressource' : 'Open resource'}</a>}</article>)}
        {!loading && !error && !items.length && <p className={`${panel} p-5 text-muted`}>{language === 'fr' ? 'Aucune ressource publiée ne correspond à votre recherche.' : 'No published resources match your search.'}</p>}
      </section>
    </div>
  </Page>
}
export function Contact() {
  const [params] = useSearchParams()
  const plan = plans.find(item => item.name === params.get('plan'))
  return <Page centered title={plan ? `Request ${plan.name} pricing` : 'Request A Free Demo Class'} intro={plan ? 'Share your contact details so Mabox can confirm pricing and availability.' : 'Tell us about your goals and preferred level. The Mabox team will be in touch.'}><div className="mx-auto max-w-2xl"><AdmissionForm /></div></Page>
}
