import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { useLanguage } from '../localization'
import { api, apiUrl } from '../api'
import { Loading, Asset, Icon, Notice, Page, field, panel, primary, secondary } from '../ui'
import { display, human, idOf, isItem, rowsOf, titleOf, useData, type Dataset, type Item } from './shared'
export function Download({ id, featured = false }: { id: string; featured?: boolean }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const actionClass = featured
    ? 'inline-flex min-h-10 w-full items-center justify-center gap-2 bg-accent px-3 text-center text-sm text-on-accent motion-safe:transition-colors hover:bg-accent-hover disabled:opacity-60'
    : secondary
  return <><button className={actionClass} disabled={busy} onClick={async () => {
    setBusy(true); setError('')
    try {
      const { url } = await api<{ url: string }>(`/resources/${id}/download`)
      const destination = new URL(apiUrl(url))
      if (destination.protocol !== 'https:' && destination.protocol !== 'http:') throw new Error('Invalid download link.')
      window.location.assign(destination.href)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }}>{featured ? <Asset file="f3a5262264412264.svg" className="size-6" /> : <Icon name="download-line" />}{busy ? 'Preparing…' : 'Download'}</button><Notice error={error} /></>
}

export function PaymentBillDownload({ id, label = 'Download payment bill' }: { id: string; label?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setBusy(true)
    setError('')
    try {
      const result = await api<{ url: string }>(`/financial-records/${encodeURIComponent(id)}/bill/download`)
      window.location.assign(apiUrl(result.url))
    } catch (reason) { setError((reason as Error).message) }
    finally { setBusy(false) }
  }
  return <span className="inline-grid gap-1"><button type="button" className={secondary} disabled={busy} onClick={download}>{busy ? 'Preparing PDF…' : label}</button>{error && <span role="alert" className="text-xs text-red-500">{error}</span>}</span>
}

export function PaymentBillUpload({ id, hasBill, onUploaded }: { id: string; hasBill: boolean; onUploaded: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) { setError('Choose a PDF file first.'); return }
    const body = new FormData()
    body.append('file', file)
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await api(`/financial-records/${encodeURIComponent(id)}/bill`, 'POST', body)
      setFile(null)
      setMessage('Payment bill uploaded.')
      onUploaded()
    } catch (reason) { setError((reason as Error).message) }
    finally { setBusy(false) }
  }
  return <form className="grid gap-1 border-t border-line pt-2" onSubmit={submit}><label className="grid gap-1 text-xs text-muted">{hasBill ? 'Replace payment bill (PDF)' : 'Upload payment bill (PDF)'}<input className={`${field} text-sm`} type="file" accept="application/pdf,.pdf" onChange={event => { setFile(event.target.files?.[0] ?? null); setMessage(''); setError('') }} /></label><button className={secondary} type="submit" disabled={busy || !file}>{busy ? 'Uploading…' : hasBill ? 'Replace bill' : 'Upload bill'}</button>{message && <p role="status" className="text-xs text-muted">{message}</p>}{error && <p role="alert" className="text-xs text-red-500">{error}</p>}</form>
}

export function StudentLibrary() {
  const [revision, setRevision] = useState(0)
  const reduced = useReducedMotion()
  const profile = useData<Item>('/student/profile', revision)
  const syllabus = useData<Dataset>('/student/syllabus', revision)
  const resources = useData<Dataset>('/student/resources', revision)
  const syllabi = rowsOf(syllabus.data ?? null)
  const modules = syllabi.flatMap(item => Array.isArray(item.modules) ? item.modules.filter(isItem) : []).sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
  const resourceItems = rowsOf(resources.data ?? null)
  const level = typeof profile.data?.currentLevel === 'string' ? profile.data.currentLevel : ''
  const description = syllabi.find(item => typeof item.description === 'string' && item.description.trim())?.description
  const errors = [profile.error, syllabus.error, resources.error].filter((value): value is string => Boolean(value))
  const loading = profile.loading || syllabus.loading || resources.loading

  if (loading) return <Loading />

  function fileDetails(resource: Item) {
    const file = isItem(resource.file) ? resource.file : {}
    const size = typeof file.size === 'number' && file.size > 0
      ? file.size < 1_000_000 ? `${Math.max(1, Math.round(file.size / 1000))} KB` : `${(file.size / 1_000_000).toFixed(1)} MB`
      : ''
    return [human(String(resource.type ?? 'document')), size].filter(Boolean).join(' · ')
  }

  return <section className="min-w-0">
    <header className="flex min-h-[208px] flex-col justify-center gap-2 border-b border-line bg-canvas px-4 py-6 sm:px-5">
      <h2 className="text-2xl">{level ? `All ${level} RESOURCES` : 'Your learning resources'}</h2>
      <p className="max-w-2xl text-muted">{typeof description === 'string' && description.trim() ? description : 'Your course syllabus and learning materials, organized in one place.'}</p>
    </header>
    <div className="grid gap-2 p-2 sm:grid-cols-2">
      <motion.section
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="min-h-[419px] min-w-0 border border-line p-2.5"
        aria-labelledby="student-syllabus-title"
      >
        <h3 id="student-syllabus-title" className="flex h-10 items-center border-b border-line text-2xl">Syllabus</h3>
        {syllabi.map((item, index) => <h4 key={idOf(item) || index} className="mt-3 text-sm text-muted">{titleOf(item)}</h4>)}
        {modules.length ? <ul className="mt-2 grid content-start gap-1.5 py-1">
          {modules.map((module, index) => <motion.li
            key={`${String(module.order ?? index)}:${String(module.title ?? index)}`}
            initial={reduced ? false : { opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22, delay: Math.min(index * 0.035, 0.28) }}
            className="border-l-2 border-transparent py-1.5 text-sm leading-6 transition-colors hover:border-accent hover:pl-2"
            title={typeof module.description === 'string' ? module.description : undefined}
          >{display(module.title)}</motion.li>)}
        </ul> : !errors.length && <Loading empty>Your syllabus will appear here when it is published.</Loading>}
      </motion.section>
      <section className="grid min-h-[419px] min-w-0 content-start gap-2 border border-line p-2.5" aria-label="Learning resources">
        {resourceItems.length ? resourceItems.map((resource, index) => {
          const file = isItem(resource.file) ? resource.file : {}
          const isPdf = typeof file.contentType === 'string' && file.contentType.toLowerCase() === 'application/pdf'
          return <motion.article
            key={idOf(resource) || index}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: Math.min(index * 0.06, 0.3) }}
            whileHover={reduced ? undefined : { y: -2 }}
            className="grid gap-2 bg-raised p-2"
          >
            <div className="flex min-h-[58px] items-center gap-2">
              {isPdf ? <Asset file="30f2479b46a34692.svg" className="size-9 shrink-0" /> : <Icon name="file-text-line" />}
              <div className="min-w-0">
                <h3 className="truncate text-base">{titleOf(resource)}</h3>
                <p className="text-sm text-muted">{fileDetails(resource)}</p>
              </div>
            </div>
            <Download id={idOf(resource)} featured />
          </motion.article>
        }) : !errors.length && <Loading empty>Resources for your level will appear here when they are available.</Loading>}
      </section>
    </div>
    {errors.length > 0 && <div className="grid gap-2 px-4 pb-3"><Notice error={errors[0]} /><button className={`${secondary} justify-self-start`} onClick={() => setRevision(value => value + 1)}>Try again</button></div>}
  </section>
}

const resultLabels: Record<string, string> = { EE: 'Expression écrite', CE: 'Compréhension écrite', CO: 'Compréhension orale', EO: 'Expression orale', GRAMMAIRE: 'Grammaire' }
function shortDate(value: unknown, includeYear = true) {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return ''
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', ...(includeYear ? { year: 'numeric' } : {}) }).format(date)
}
export function currencyValue(value: unknown, currency: string) {
  if (typeof value !== 'number') return '—'
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value) }
  catch { return `${currency} ${value.toLocaleString()}` }
}
function scoreOutOfTen(score: unknown, maximum: unknown) {
  if (typeof score !== 'number') return '—'
  return typeof maximum === 'number' && maximum > 0 ? (score / maximum * 10).toFixed(1) : String(score)
}
function resultTime(item: Item) {
  const date = item.publishedAt ?? item.updatedAt ?? item.createdAt
  return typeof date === 'string' ? Date.parse(date) || 0 : 0
}
function recordTime(item: Item) {
  return typeof item.date === 'string' ? Date.parse(item.date) || 0 : 0
}

const motivationalMessages = [
  ['Every new word brings you closer to your first conversation.', 'Chaque nouveau mot vous rapproche de votre première conversation.'],
  ['Try one sentence out loud today. Start with something you love.', 'Dites une phrase à voix haute aujourd’hui. Parlez de ce que vous aimez.'],
  ['A mistake gives you something specific to practise.', 'Une erreur vous montre précisément quoi travailler.'],
  ['Five minutes of French today is a step forward.', 'Cinq minutes de français aujourd’hui, c’est déjà un pas en avant.'],
  ['Recognised a word in a song? That counts as progress.', 'Vous avez reconnu un mot dans une chanson ? C’est un progrès.'],
  ['Tell yourself in French what you did this morning.', 'Racontez votre matinée en français.'],
  ['Try using a word you learned yesterday in a new sentence.', 'Utilisez un mot appris hier dans une nouvelle phrase.'],
  ['It’s fine to pause while you find the right word.', 'Prenez le temps de chercher le mot juste.'],
  ['Read a familiar passage again and notice what feels easier.', 'Relisez un passage et repérez ce qui vous paraît plus facile.'],
  ['You can say a lot with a few well-chosen words.', 'Quelques mots bien choisis peuvent en dire long.'],
  ['Ask one question in French today. See where it takes you.', 'Posez une question en français aujourd’hui. Où vous mènera-t-elle ?'],
  ['Listen again. You may catch something new this time.', 'Écoutez encore une fois. Vous repérerez peut-être un nouveau détail.'],
  ['One short conversation can make the next one easier.', 'Une courte conversation peut faciliter la suivante.'],
  ['Try describing the view from your window in French.', 'Essayez de décrire en français la vue depuis votre fenêtre.'],
  ['Your accent is part of your story. Keep speaking.', 'Votre accent fait partie de votre histoire. Continuez à parler.'],
  ['Forgot a word? Try explaining it with words you know.', 'Un mot vous échappe ? Décrivez-le avec les mots que vous connaissez.'],
  ['Take a moment to notice how much you already understand.', 'Prenez le temps de remarquer tout ce que vous comprenez déjà.'],
  ['Write one line about something that made you smile today.', 'Écrivez une phrase sur ce qui vous a fait sourire aujourd’hui.'],
  ['Returning after a break? Start with a phrase you enjoy.', 'Vous reprenez après une pause ? Commencez par une phrase que vous aimez.'],
  ['Think of one thing you can say now that you couldn’t say last month.', 'Pensez à une chose que vous savez dire aujourd’hui et qui vous échappait le mois dernier.'],
] as const

function Motivation() {
  const fr = useLanguage() === 'fr'
  const [index, setIndex] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setIndex(i => (i + 1) % motivationalMessages.length), 20 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])
  return <p key={index} className="content-arrive text-sm text-muted">{motivationalMessages[index][fr ? 1 : 0]}</p>
}

function ExamStart({ exam }: { exam: Item }) {
  const fr = useLanguage() === 'fr'
  const online = new Date(String(exam.accessOpensAt ?? ''))
  const oral = new Date(String(isItem(exam.oralExam) ? exam.oralExam.scheduledAt ?? '' : ''))
  const locale = fr ? 'fr-FR' : 'en-GB'
  let timeZone = typeof exam.timezone === 'string' && exam.timezone.trim() || 'UTC'
  try { new Intl.DateTimeFormat(locale, { timeZone }) } catch { timeZone = 'UTC' }
  const start = Number.isFinite(online.getTime()) ? online : oral
  if (!Number.isFinite(start.getTime())) return null
  const date = start.toLocaleDateString(locale, { timeZone, day: 'numeric', month: 'short', year: 'numeric' }).toLowerCase()
  const time = start.toLocaleTimeString('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hour12: true }).replace(/\s/g, '')
  return <time dateTime={start.toISOString()} className="mt-1 whitespace-nowrap text-sm text-muted">{date} | {time}</time>
}

export function StudentOverview() {
  const [revision, setRevision] = useState(0)
  const reduced = useReducedMotion()
  const { data, error, loading } = useData<Item>('/student/dashboard', revision)
  const profile = isItem(data?.profile) ? data.profile : {}
  const enrollment = isItem(data?.enrollment) ? data.enrollment : null
  const batch = enrollment && isItem(enrollment.batch) ? enrollment.batch : isItem(profile.currentBatch) ? profile.currentBatch : null
  const financialSummary = isItem(data?.financialSummary) ? data.financialSummary : null
  const spending = financialSummary && isItem(financialSummary.studentSpendingByCurrency)
    ? Object.entries(financialSummary.studentSpendingByCurrency).find(([, amount]) => typeof amount === 'number')
    : undefined
  const paymentRecords = rowsOf(financialSummary?.records ?? null).sort((a, b) => recordTime(b) - recordTime(a))
  const paymentBills = paymentRecords.filter(item => isItem(item.bill))
  const latestPayment = paymentRecords[0]
  const currentLevel = typeof profile.currentLevel === 'string' ? profile.currentLevel : typeof enrollment?.level === 'string' ? enrollment.level : ''
  const programSyllabi = rowsOf(data?.syllabus ?? null).filter(item => !currentLevel || item.level === currentLevel)
  const syllabus = programSyllabi[0]
  const courseType = typeof batch?.name === 'string' && batch.name.trim()
    ? batch.name
    : enrollment ? 'Current course' : 'French learning'
  const courseCode = currentLevel.startsWith('TCF') ? 'TCF' : currentLevel.startsWith('TEF') ? 'TEF' : currentLevel || 'FR'
  const courseTitle = typeof syllabus?.title === 'string' && syllabus.title.trim()
    ? syllabus.title
    : courseCode === 'TCF' || courseCode === 'TEF' ? 'Exam preparation' : 'Current course'
  const courseDescription = [batch?.description, syllabus?.description]
    .find((text): text is string => typeof text === 'string' && !!text.trim())
    ?? 'Your course plan, enrollment, and learning progress in one place.'
  const allResults = rowsOf(data?.results ?? null).sort((a, b) => resultTime(b) - resultTime(a))
  const latestResult = allResults.find(item => item.status === 'published')
  const previousResult = latestResult && allResults.find(item =>
    item !== latestResult && item.status === 'published' && item.program === latestResult.program && item.testNumber === latestResult.testNumber,
  )
  const latestScoreValue = latestResult?.totalScore
  const previousScoreValue = previousResult?.totalScore
  const trendLabel = typeof latestScoreValue === 'number' && typeof previousScoreValue === 'number'
    ? latestScoreValue > previousScoreValue ? 'Increasing' : latestScoreValue < previousScoreValue ? 'Decreasing' : 'Stable'
    : 'Latest result'
  const resultForTest = (number: number) => allResults.find(item =>
    Number(item.testNumber) === number && (!currentLevel || item.program === currentLevel),
  ) ?? allResults.find(item => Number(item.testNumber) === number)
  const levelResults = rowsOf(data?.levelResults ?? null)
  const progression = levelResults.find(item => !currentLevel || item.program === currentLevel) ?? levelResults[0]
  const nextExam = rowsOf(data?.examinations ?? null)[0]
  const enrollmentStart = shortDate(enrollment?.startDate)
  const enrollmentEnd = shortDate(enrollment?.endDate)
  const endTime = typeof enrollment?.endDate === 'string' ? Date.parse(enrollment.endDate) : NaN
  const remainingDays = Number.isFinite(endTime) ? Math.max(0, Math.ceil((endTime - Date.now()) / 86_400_000)) : null
  const latestScore = typeof latestResult?.totalScore === 'number'
    ? scoreOutOfTen(latestResult.totalScore, latestResult.maximumScore)
    : currentLevel || '—'

  return <section className="grid min-w-0 gap-4 p-3 sm:p-4">
    <Notice error={error} />
    {loading && <Loading>Loading your dashboard…</Loading>}
    {error && <button className={`${secondary} justify-self-start`} onClick={() => setRevision(value => value + 1)}>Try again</button>}
    {data && <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1.2fr_1fr]">
        <motion.article initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="grid min-h-[111px] content-center border border-line bg-raised px-3 py-2">
          <p className="truncate font-heading text-5xl font-bold tabular-nums">{spending ? currencyValue(spending[1], spending[0]) : '—'}</p>
          <p className="flex items-center gap-2 text-sm text-muted"><Asset file="5d42e8ebcd088b09.svg" className="size-6" />Spending</p>
        </motion.article>
        <motion.article initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.04 }} className="grid min-h-[111px] content-center border border-line bg-raised px-3 py-2">
          <p className="truncate font-heading text-5xl font-bold tabular-nums">{latestScore}</p>
          {latestResult && <p className="text-sm text-muted">{currentLevel || display(latestResult.program)} · {trendLabel}</p>}
          <Motivation />
        </motion.article>
        <Link to="/student/examinations" className="grid min-h-[111px] content-center border border-line px-3 py-2 text-center hover:border-highlight md:col-span-2 xl:col-span-1">
          <p className="text-sm text-muted">Next test</p>
          {nextExam ? <>
            <p className="font-heading text-xl font-bold text-highlight">{display(nextExam.program)} · TEST{display(nextExam.testNumber)}</p>
            <ExamStart exam={nextExam} />
          </> : <p className="font-heading text-2xl font-bold text-highlight">No upcoming test</p>}
        </Link>
      </div>

      <div className="grid gap-4 border-t border-line pt-4 xl:grid-cols-[minmax(0,373fr)_minmax(0,553fr)]">
        <motion.article initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }} className="grid min-h-[360px] content-start border border-line p-2 sm:p-3 xl:min-h-[508px]">
          <p className="mb-3 border border-accent py-2 text-center text-sm text-highlight">{courseType}</p>
          <h2 className="break-words text-center font-batch text-[clamp(3rem,8vw,6rem)] leading-none text-muted">{courseCode}</h2>
          <div className="mt-4 border-t border-line pt-3">
            <h3 className="text-base">{courseTitle}</h3>
            <p className="mt-1 whitespace-pre-line wrap-anywhere text-sm leading-6 text-muted">{courseDescription}</p>
          </div>
        </motion.article>

        <div className="grid content-start gap-4">
          <article className="grid gap-2 border border-line p-3 sm:p-4">
            <h3 className="text-sm">My current subscription</h3>
            <p className="truncate font-heading text-3xl font-bold">{enrollment && latestPayment && typeof latestPayment.amount === 'number' && typeof latestPayment.currency === 'string' ? currencyValue(latestPayment.amount, latestPayment.currency) : enrollment ? courseCode : 'No active subscription'}</p>
            {enrollment ? <>
              <p className="text-sm text-muted">Date: {enrollmentStart || '—'} to {enrollmentEnd || 'Ongoing'}</p>
              <p className="text-sm text-muted">{remainingDays === null ? 'No end date set' : `Remaining days: ${remainingDays}`}</p>
              <p className="text-sm text-muted">{typeof latestPayment?.description === 'string' ? latestPayment.description : `Status: ${human(String(enrollment.status ?? 'active'))}`}</p>
            </> : <p className="text-sm text-muted">Your active course subscription will appear here.</p>}
            {paymentBills.length > 0 && <div className="grid gap-2 border-t border-line pt-3"><h4 className="text-sm font-bold">Payment bills</h4>{paymentBills.slice(0, 3).map(item => <div key={idOf(item)} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate text-muted">{display(item.date)} | {String(item.description ?? 'Payment')}</span><PaymentBillDownload id={idOf(item)} label="Download PDF" /></div>)}</div>}
            <Link to="/student/finance" className={`${primary} w-full`}>View payment details</Link>
          </article>
          <article className="grid gap-2 border border-line p-3 sm:p-4">
            <h3 className="text-sm">Progression</h3>
            <p className="font-heading text-3xl font-bold tabular-nums">{progression ? scoreOutOfTen(progression.combinedScore, progression.maximumScore) : currentLevel || '—'}</p>
            <p className="text-sm text-muted">{progression ? `${display(progression.program)} · ${human(String(progression.outcome ?? ''))}` : 'Published test results will update your progression.'}</p>
          </article>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[1, 2].map(number => {
          const result = resultForTest(number)
          const subjects = Array.isArray(result?.subjects) ? result.subjects.filter(isItem) : []
          const id = result ? idOf(result) : ''
          return <motion.article key={number} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: number * 0.04 }} className="grid content-start gap-3 border border-line p-3 sm:p-4">
            <header className="flex items-start justify-between gap-3 border-b border-line pb-2">
              <div><h3 className="font-heading text-5xl font-bold uppercase">Test{number}</h3><p className="text-2xl font-bold text-success">{currentLevel || (typeof result?.program === 'string' ? result.program : 'French')}</p></div>
              <p className="font-heading text-5xl font-bold tabular-nums text-info">{result ? scoreOutOfTen(result.totalScore, result.maximumScore) : '—'}</p>
            </header>
            {subjects.length ? <ul className="grid gap-2">{subjects.map((subject, index) => {
              const label = typeof subject.name === 'string' && subject.name.trim() ? subject.name : resultLabels[String(subject.code)] ?? human(String(subject.code ?? 'Subject'))
              const score = typeof subject.score === 'number' ? `${subject.score}${typeof subject.maximumScore === 'number' ? ` / ${subject.maximumScore}` : ''}` : 'Pending'
              return <li key={`${String(subject.code ?? index)}:${index}`} className="flex min-h-10 items-center justify-between gap-3 border border-line px-2 text-sm"><span className="min-w-0 truncate">{label}</span><span className="shrink-0 font-bold tabular-nums">{score}</span></li>
            })}</ul> : <p className="text-sm text-muted">No subject scores have been released yet.</p>}
            <Link to={id ? `/student/results/${id}` : '/student/examinations'} className={`${primary} w-full`}>{id ? 'View more details' : 'View tests'}</Link>
          </motion.article>
        })}
      </div>
    </>}
  </section>
}

export function StudentResult() {
  const fr = useLanguage() === 'fr'
  const { id } = useParams()
  const [revision, setRevision] = useState(0)
  const { data, error, loading } = useData<Item>(`/student/exam-results/${encodeURIComponent(id ?? '')}`, revision)
  const subjects = Array.isArray(data?.subjects) ? data.subjects.filter(isItem) : []
  return <Page title="Exam results" intro={data ? `${display(data.program)} · Test ${display(data.testNumber)}` : undefined}>
    <Link className={secondary} to="/student/results">Back to results</Link>
    <div className="mt-4 grid gap-5"><Notice error={error} />{loading && <Loading>Loading result…</Loading>}{error && <button className={`${secondary} justify-self-start`} onClick={() => setRevision(v => v + 1)}>Try again</button>}
    {data && <><header className={`${panel} p-5`}><h2 className="text-2xl">Overall result</h2><p className="mt-1 text-muted">{human(String(data.status ?? ''))}</p><p className="mt-3 font-heading text-5xl font-bold">{typeof data.totalScore === 'number' ? data.totalScore : 'Pending'}</p></header>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{subjects.map(subject => {
      const code = String(subject.code ?? '')
      return <article key={code} className="grid gap-2 border border-line p-3"><p className="border-b border-line py-4 text-center font-heading text-6xl font-bold">{code === 'GRAMMAIRE' ? 'GR' : code}</p><h2 className="text-xl">{resultLabels[code] ?? code}</h2><p className="text-muted">{human(String(subject.status ?? ''))}</p><p className="bg-raised p-2 text-center font-heading font-bold">{typeof subject.score === 'number' ? `${subject.score}${typeof subject.maximumScore === 'number' ? ` / ${subject.maximumScore}` : ''}` : 'No score released'}</p>
        {code === 'EE' && typeof subject.feedback === 'string' && subject.feedback && <p className="whitespace-pre-line wrap-anywhere text-sm">{subject.feedback}</p>}
        {typeof subject.estimatedNclc === 'number' && <p className="text-sm text-muted">{fr ? 'Estimation NCLC' : 'Estimated NCLC'} {subject.estimatedNclc} · {fr ? 'Exercice uniquement, sans certification officielle TCF ou TEF.' : 'Practice only. No official TCF or TEF certification.'}</p>}
      </article>
    })}</div>{!subjects.length && <p className="text-muted">No subject scores have been released yet.</p>}</>}
    </div>
  </Page>
}

