import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { api, apiUrl } from './api'
import { useLanguage } from './localization'
import { useSession } from './Account'
import { display, human, useData } from './dashboard/shared'
import { Loading, Asset, Icon, Label, Layers, Notice, Page, contentWidth, field, panel, primary, secondary } from './ui'

type Session = { _id: string; name: string; program: string; testNumber: number; status: string; studentOutcome?: 'in_progress' | 'completed' | 'missed'; studentAttemptId?: string; accessOpensAt?: string; accessClosesAt?: string; oralExam?: { meetingLink?: string; scheduledAt?: string; totalDurationMinutes?: number; tasks?: { instructions: string; durationMinutes: number }[] } }
type Answer = string | string[]
type Subject = { code: string; status: string; submissionType?: 'student' | 'deadline'; expiresAt?: string; answers?: { questionId: string; response: Answer }[] }
type Attempt = { _id: string; examSession: string; status: string; expiresAt: string; subjects: Subject[]; oralExam?: Session['oralExam'] }
type Question = { _id: unknown; questionNumber: number; prompt: string; type: string; audioResourceId?: unknown; options?: { optionId: string; text: string }[] }
type AudioResource = { _id: string; type: 'audio'; title: string; source: 'upload' | 'external_url'; url?: string; mimeType: string; durationSeconds?: number; order: number }
type Paper = { _id: string; title: string; instructions?: string; durationMinutes: number; resources?: AudioResource[]; exercises: { _id: string; exerciseNumber: number; title?: string; name?: string; instructions?: string; contentHeading?: string; content?: string; questions: Question[] }[] }
const subjectTitles: Record<string, string> = { CE: 'Épreuve de compréhension écrite', CO: 'Épreuve de compréhension orale', EE: 'Épreuve d’expression écrite', EO: 'Épreuve d’expression orale', GRAMMAIRE: 'Épreuve de grammaire' }
export const subjectLabels: Record<string, string> = { EE: 'Expression écrite', CE: 'Compréhension écrite', CO: 'Compréhension orale', EO: 'Expression orale', GRAMMAIRE: 'Grammaire' }
const examHeadings: Record<string, string> = { EE: 'Examen d’expression écrite', CE: 'Examen de compréhension écrite', CO: 'Examen de compréhension orale', EO: 'Examen d’expression orale', GRAMMAIRE: 'Examen de grammaire' }
const subjectDescriptions: Record<string, string> = { EE: 'Rédigez une réponse claire et structurée au sujet proposé.', CE: 'Lisez les documents et répondez aux questions.', CO: 'Écoutez le document proposé et répondez aux questions.', EO: 'Échangez avec votre examinateur sur les sujets proposés.', GRAMMAIRE: 'Répondez aux questions de grammaire et d’usage du français.' }

function questionIdOf(value: unknown): string {
  if (typeof value === 'string') return /^[a-f\d]{24}$/i.test(value) ? value.toLowerCase() : ''
  if (!value || typeof value !== 'object') return ''
  const record = value as Record<string, unknown>
  if ([record.i0, record.i1, record.i2, record.i3].every(Number.isInteger)) {
    return [record.i0, record.i1, record.i2, record.i3].map(part => (Number(part) >>> 0).toString(16).padStart(6, '0')).join('')
  }
  for (const key of ['$oid', '_id', 'id']) {
    if (record[key] != null && record[key] !== value) {
      const nested = questionIdOf(record[key])
      if (nested) return nested
    }
  }
  const bytes = record.buffer ?? (record.type === 'Buffer' ? record.data : null)
  const entries = Array.isArray(bytes) ? bytes : bytes && typeof bytes === 'object'
    ? Object.keys(bytes).filter(key => /^\d+$/.test(key)).sort((a, b) => Number(a) - Number(b)).map(key => (bytes as Record<string, unknown>)[key])
    : null
  if (entries?.length === 12 && entries.every(byte => Number.isInteger(Number(byte)) && Number(byte) >= 0 && Number(byte) <= 255)) {
    return entries.map(byte => Number(byte).toString(16).padStart(2, '0')).join('')
  }
  return ''
}

const questionAnswerKey = (questionId: string, exerciseNumber: number, questionNumber: number) =>
  questionId || `question:${exerciseNumber}:${questionNumber}`
const examArt = [
  ['96d273758f851f21.svg', '4.53% 5.35% 5.99% 4.79%'],
  ['1c0aba3581d6194b.svg', '16.09% 9.6% 56.85% 69.8%', '-0.37% -0.49%'],
  ['d327f07735024fbd.svg', '11.88% 35.03% 38.39% 9.4%', '-0.2% -0.18%'],
  ['2cc0716447ce0ee2.svg', '4.8% 5.86% 30.46% 11.72%', '0 -0.12% -0.15% -0.12%'],
  ['3ba8f501b3ed811d.svg', '90.11% 5.33% 9.89% 10.07%', '-0.5px 0'],
  ['7c2f31fe7d2ca88e.svg', '34.78% 10.23% 7.9% 37.56%', '-0.17% -0.19%'],
  ['9dabb96b4508e138.svg', '82.57% 10.27% 6.37% 82.68%', '-0.9% -1.42%'],
  ['53308fc7dbd1af71.svg', '75.01% 34.69% 4.72% 25.46%', '-0.49% -0.25%'],
  ['dcff14d7774bb6c4.svg', '76.04% 76.86% 6.31% 12.48%', '-0.57% -0.94%'],
]
const basePath = (id?: string) => `/exam-attempts/${encodeURIComponent(id ?? '')}`
const lobbyPath = (id?: string) => `/student/exam/lobby/${encodeURIComponent(id ?? '')}`

function AudioPlayers({ resources }: { resources?: AudioResource[] }) {
  const recordings = [...(resources ?? [])].sort((a, b) => a.order - b.order)
  if (!recordings.length) return null
  return <section className="grid gap-3" aria-label="Enregistrements audio">
    {recordings.map(recording => <div key={recording._id} className={`${panel} grid gap-2 p-4`}>
      {recording.url ? <audio className="w-full" controls preload="none" src={apiUrl(recording.url)}>Votre navigateur ne prend pas en charge la lecture audio.</audio> : <p role="status" className="text-sm text-muted">Cet enregistrement est actuellement indisponible.</p>}
    </div>)}
  </section>
}

export function Exams() {
  const session = useSession()
  const language = useLanguage()
  const room = '/student/examinations'
  return <main id="main" data-node-id="8108:786" className={contentWidth}>
    <section className="mx-auto grid max-w-[1060px] items-center justify-items-center gap-2 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-5">
      <div role="img" aria-label="A student taking an online test" className="relative aspect-square w-full max-w-[300px] overflow-hidden md:max-w-[500px]"><Layers layers={examArt} /></div>
      <div className="grid justify-items-center gap-4 pb-5 text-center md:gap-6">
        <p className="font-heading font-bold italic">{language === 'fr' ? 'Une pratique interactive' : 'Experience interactive practice'}</p>
        <h1 className="text-[clamp(4.25rem,10vw,8rem)] leading-[.9] text-highlight">{language === 'fr' ? 'EXAMEN' : 'EXAM'}</h1>
        <p className="font-heading font-bold italic text-muted">{language === 'fr' ? 'Pratiquez le français en ligne' : 'Practice your French online'}</p>
        <div className="flex flex-wrap justify-center gap-3 lg:gap-7"><Link to="/pricing" className={primary}>{language === 'fr' ? 'Choisir une formule' : 'Subscribe now to start'}</Link><Link to={session?.role === 'student' ? room : session ? `/${session.role}` : '/login'} state={!session ? { from: room } : undefined} className={`${secondary} !border-ink !bg-transparent`}><Asset file="37aab8163e0974ec.svg" className="size-6 [html[data-theme=mabox-light]_&]:invert" />{session?.role === 'student' ? (language === 'fr' ? 'Salle d’examen' : 'Access Exam Room') : session ? (language === 'fr' ? 'Tableau de bord' : 'Open Dashboard') : (language === 'fr' ? 'Connexion à la salle d’examen' : 'Login To Access Exam Room')}</Link></div>
      </div>
    </section>
    <section className="mx-auto grid min-h-[240px] max-w-[810px] place-items-center gap-4 px-3 py-6 text-center"><div className="max-w-[720px] space-y-2"><h2 className="text-4xl">{language === 'fr' ? 'À PARTIR DU NIVEAU B1' : 'FROM B1 LEVEL'}</h2><h3 className="text-2xl text-highlight">{language === 'fr' ? 'Passez votre examen directement sur notre site' : 'Write your test directly on our website'}</h3><p className="text-lg text-muted">{language === 'fr' ? 'Entraînez-vous dans des conditions proches d’un examen. Les élèves A1 et A2 peuvent ouvrir les sujets qui leur sont attribués depuis leur espace.' : 'Practice on the website in an exam-style setting. A1 and A2 students can open assigned question papers from their workspace.'}</p></div></section>
    <section className="mx-auto max-w-[1000px] space-y-8 py-5" aria-labelledby="exam-format-title">
      <h2 id="exam-format-title" className="text-center text-3xl">{language === 'fr' ? 'Structure des examens' : 'Exam structure'}</h2>
      <ul className="timeline timeline-vertical timeline-snap-icon timeline-compact exam-timeline">
        <li><div className="timeline-start mb-4 max-w-3xl"><h3 className="text-xl font-bold">A1 / A2</h3><p className="text-sm text-muted">{language === 'fr' ? 'Deux tests de grammaire. Chaque test est noté sur 100; la moyenne de 70/100 est requise pour réussir.' : 'Two grammar tests. Each is scored out of 100; an average of 70/100 is required to pass.'}</p></div><div className="timeline-middle font-heading text-lg font-bold">1</div><hr /></li>
        <li><hr /><div className="timeline-middle font-heading text-lg font-bold">2</div><div className="timeline-end mb-4 max-w-3xl"><h3 className="text-xl font-bold">B1 / B2</h3><p className="text-sm text-muted">{language === 'fr' ? 'Quatre compétences: compréhension orale et écrite, expression orale et écrite. Chacune est notée sur 25; il faut obtenir au moins 15/25 dans chaque compétence.' : 'Four skills: listening, reading, writing, and speaking. Each is scored out of 25; at least 15/25 is required in every skill.'}</p></div><hr /></li>
        <li><hr /><div className="timeline-start mb-4 max-w-3xl"><h3 className="text-xl font-bold">TCF / TEF</h3><p className="text-sm text-muted">{language === 'fr' ? 'La plateforme propose une pratique des quatre compétences et des stratégies d’examen. Les activités Mabox sont des exercices internes et ne reproduisent pas nécessairement les formats officiels.' : 'The platform offers practice in all four skills and exam strategies. Mabox activities are internal practice and may differ from official test formats.'}</p></div><div className="timeline-middle font-heading text-lg font-bold">3</div></li>
      </ul>
    </section>
  </main>
}
function PrintPapers({ program }: { program: string }) {
  const { data, error, loading } = useData<Paper[]>(`/question-papers?program=${encodeURIComponent(program)}`)
  return <div className="grid gap-4">
    <Notice error={error} />
    {loading ? <Loading>Chargement des sujets…</Loading> : !error && !data?.length ? <p className="text-muted">Aucun sujet n’est disponible pendant la période d’examen actuelle.</p> : data?.map(paper => <details key={paper._id} className={`${panel} p-4`}><summary className="min-h-11 cursor-pointer py-2">{paper.title} · {paper.durationMinutes} min</summary><p className="whitespace-pre-wrap text-muted">{paper.instructions}</p><AudioPlayers resources={paper.resources} />{paper.exercises.map(exercise => <article key={exercise._id} className="space-y-2 pt-4"><h3>{exercise.title || exercise.name || `Exercice ${exercise.exerciseNumber}`}</h3><p className="whitespace-pre-wrap">{exercise.content}</p><p className="whitespace-pre-wrap text-muted">{exercise.instructions}</p>{exercise.questions.map(question => <div key={questionIdOf(question._id)}><p>{question.questionNumber}. {question.prompt}</p>{question.options?.map(option => <p key={option.optionId} className="pl-4 text-muted">{option.text}</p>)}</div>)}</article>)}<button className={`${secondary} mt-3 print:hidden`} onClick={() => window.print()}>Imprimer le sujet</button></details>)}
  </div>
}
export function AccessRoom() {
  const { id } = useParams()
  const navigate = useNavigate()
  const encoded = encodeURIComponent(id ?? '')
  const endpoint = `/exam-sessions/${encoded}`
  const { data, error, loading } = useData<Session>(endpoint)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  async function action(e: FormEvent) {
    e.preventDefault(); setBusy(true); setIssue('')
    try {
      const attempt = await api<Attempt>(`${endpoint}/enter`, 'POST', { code: code.trim() })
      navigate(lobbyPath(attempt._id))
    } catch (e) { setIssue((e as Error).message) } finally { setBusy(false) }
  }
  const downloadable = !!data && ['A1', 'A2'].includes(data.program)
  const closed = !!data?.studentOutcome
  const reduced = useReducedMotion()
  const pageTitle = closed ? data?.studentOutcome === 'in_progress' ? 'Épreuve en cours' : data?.studentOutcome === 'completed' ? 'Épreuve terminée' : 'Épreuve manquée' : downloadable ? 'Sujets d’examen' : 'Code d’accès à l’examen'
  const pageIntro = closed ? 'La période d’accès à l’examen est terminée.' : downloadable ? 'Ouvrez les sujets qui vous ont été attribués pendant la période d’examen.' : 'Saisissez le code d’accès fourni par votre examinateur pour accéder à vos examens.'
  return <Page centered title={pageTitle} intro={pageIntro}>
    <div data-node-id="8108:546" className="grid gap-5"><Notice error={error || issue} />{loading && <Loading>Chargement des détails de l’examen…</Loading>}
      {data && <><fieldset className="grid min-w-0 gap-2 border border-line px-5 pb-5"><legend className="px-2 font-heading font-bold">Instructions</legend><h2>{data.name}</h2><p className="text-muted">{data.program} · Test {data.testNumber} · {human(data.status)}</p><p className="text-muted">Opens: {display(data.accessOpensAt)} · Closes: {display(data.accessClosesAt)}</p></fieldset>
        {closed ? <motion.section role="status" aria-live="polite" initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: 'easeOut' }} className={`${panel} mx-auto grid w-full max-w-xl justify-items-center gap-2 border-highlight p-5 text-center`}>
          <Icon name={data.studentOutcome === 'completed' ? 'checkbox-circle-line' : 'time-line'} />
          <h2 className="text-2xl">{data.studentOutcome === 'in_progress' ? 'Test in progress' : data.studentOutcome === 'completed' ? 'Test completed' : 'Test missed'}</h2>
          <p className="text-muted">{data.studentOutcome === 'in_progress' ? 'La période d’accès est terminée, mais votre tentative commencée reste active.' : data.studentOutcome === 'completed' ? 'La période d’examen est terminée. Vos réponses ont été transmises à l’examinateur.' : 'La période d’examen est terminée et aucune épreuve n’a été commencée.'}</p>
          {data.studentOutcome === 'in_progress' && data.studentAttemptId && <Link className={primary} to={lobbyPath(data.studentAttemptId)}>Resume exam</Link>}
        </motion.section> : downloadable ? <PrintPapers program={data.program} /> : <form className="mx-auto grid w-full max-w-[409px] gap-3" onSubmit={e => { void action(e) }}>
          <div className={`${panel} p-3`}><Label title="Exam access code"><input className={`${field} bg-canvas font-sans`} value={code} onChange={e => setCode(e.target.value.toUpperCase())} required minLength={10} maxLength={16} pattern="(?:A1|A2|B1|B2|TCF|TEF)T[12]-[A-Z0-9]{6}" autoComplete="off" spellCheck={false} placeholder="B2T2-AVDN3Q" /></Label></div>
          <button className={primary} disabled={busy}>{busy ? 'Veuillez patienter…' : 'Commencer mon examen'}</button>
        </form>}
      </>}
      <Link to="/student/examinations" className={`${secondary} justify-self-center`}>Retour aux examens</Link>
    </div>
  </Page>
}

export function Speaking() {
  const { id } = useParams()
  const encoded = encodeURIComponent(id ?? '')
  const { data, error, loading } = useData<Session>(`/exam-sessions/${encoded}`)
  const oral = data?.oralExam
  const meet = oral?.meetingLink?.startsWith('https://meet.google.com/') ? oral.meetingLink : undefined
  return <Page centered title="Examen d’expression orale" intro="Préparez-vous à l’épreuve orale">
    <div className="grid gap-5"><Notice error={error} />{loading && <Loading>Chargement de l’épreuve orale…</Loading>}
    {oral ? <><fieldset className="grid min-w-0 gap-3 border border-line px-5 pb-5"><legend className="px-2 font-bold">Sujet</legend>
      {oral.tasks?.map((task, i) => <div key={i}><h2>Entretien · {i + 1}</h2><p className="mt-1 whitespace-pre-wrap text-muted">{task.instructions} · {task.durationMinutes} min</p></div>)}
    </fieldset>
    <p className="flex flex-wrap items-center justify-center gap-2"><Asset file="24fc578bb778c79b.svg" className="size-6 [html[data-theme=mabox-light]_&]:invert" />{oral.totalDurationMinutes ? `Temps de l’épreuve : ${oral.totalDurationMinutes} min · ` : ''}{display(oral.scheduledAt)}</p>
    <div><p className="mb-2 text-muted">Lien de l’entretien sur Google Meet</p>{meet ? <a className={`${secondary} w-full break-all text-highlight`} href={meet} target="_blank" rel="noreferrer">{meet}</a> : <p className={`${panel} p-4 text-muted`}>Aucun lien de réunion n’a été fourni.</p>}</div></> : data && <p className={`${panel} p-4 text-muted`}>Aucune session orale n’est prévue pour cet examen.</p>}
    <Link to={`/student/exam/${encoded}`} className={`${secondary} justify-self-start`}>Retour aux détails de l’examen</Link></div>
  </Page>
}

function Timer({ expiresAt, code }: { expiresAt: string; code?: string }) {
  const end = Date.parse(expiresAt)
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  const total = Math.max(0, Math.ceil((end - now) / 1000))
  const time = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
  if (code) return (
    <div className="sticky top-[var(--exam-nav-height,4rem)] z-30 min-w-0 justify-self-center py-2 print:static">
      <div className="aura aura-dual aura-md isolate block rounded-none text-accent duration-4000 shadow-lg motion-reduce:animate-none">
        <div role="timer" className="flex items-center gap-3 bg-panel px-4 py-2 text-ink sm:gap-4 sm:px-5">
          <span className="border-r border-line pr-3 font-heading text-xl font-bold text-highlight sm:pr-4">{code === 'GRAMMAIRE' ? 'GR' : code}</span>
          <span className="text-sm font-bold">{total ? 'Temps restant' : 'Le temps est écoulé'}</span>
          <span className="font-heading text-2xl font-bold leading-tight tabular-nums">{time}</span>
        </div>
      </div>
    </div>
  )
  return <p className="flex items-center justify-center gap-2 px-3 py-2 text-center font-heading font-bold tabular-nums"><Asset file="24fc578bb778c79b.svg" className="size-6 [html[data-theme=mabox-light]_&]:invert" />{total ? `Temps restant : ${time}` : 'Le temps est écoulé'}</p>
}
export function Lobby() {
  const { attemptId } = useParams()
  const location = useLocation()
  const reduced = useReducedMotion()
  const endpoint = basePath(attemptId)
  const [version, setVersion] = useState(0)
  const { data, error, loading } = useData<Attempt>(endpoint, version)
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const submission = location.state as { submittedSubject?: string; automatic?: boolean } | null
  const expired = useExpired(data?.expiresAt)
  const open = data?.status === 'in_progress' && !expired
  const lobbySubjects: Subject[] = [...(data?.subjects ?? []), ...(data?.oralExam ? [{ code: 'EO', status: 'scheduled' }] : [])]
  return <Page centered title="SALLE D’EXAMEN" intro="Choisissez une épreuve à commencer ou à reprendre. Une épreuve envoyée ne peut pas être rouverte.">
    <section data-node-id="8108:663" className="grid gap-4"><Notice error={error || issue} />{loading && <Loading>Chargement de la tentative d’examen…</Loading>}{data && <>
      {submission?.submittedSubject && <motion.div role="status" aria-live="polite" initial={reduced ? false : { opacity: 0, y: -10, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: .32, ease: 'easeOut' }} className={`${panel} flex items-center gap-3 border-highlight p-4`}>
        <Icon name="checkbox-circle-line" /><div><p className="font-bold">{subjectLabels[submission.submittedSubject] ?? submission.submittedSubject} : épreuve envoyée</p><p className="text-sm text-muted">{submission.automatic ? 'Le temps imparti est écoulé ; vos réponses enregistrées ont été envoyées automatiquement.' : 'Vos réponses ont été envoyées. Les questions sans réponse ont été laissées en blanc.'}</p></div>
      </motion.div>}
      <Timer expiresAt={data.expiresAt} />
      <fieldset className="min-w-0 border border-line px-5 pb-4"><legend className="px-2 font-bold">Instructions</legend><p className="text-muted">Le chronomètre d’une épreuve démarre lorsque vous l’ouvrez. Enregistrez vos réponses avant de quitter. État de la tentative : <strong>{human(data.status)}</strong></p></fieldset>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{lobbySubjects.map(subject => <article className="flex min-w-0 flex-col border border-line p-3 motion-safe:transition-colors hover:border-highlight" key={subject.code}>
        <p aria-hidden="true" className="grid min-h-32 place-items-center border-b border-line font-heading text-[clamp(3rem,8vw,7rem)] leading-none font-bold">{subject.code === 'GRAMMAIRE' ? 'GR' : subject.code}</p>
        <h2 className="mt-2 text-2xl">{subjectLabels[subject.code] || subject.code}</h2><p className="my-2 grow text-muted">{subjectDescriptions[subject.code]}</p>
        {subject.code === 'EO' ? open ? <Link className={primary} to={`/student/exam/${encodeURIComponent(data.examSession)}/speaking`}>Ouvrir l’épreuve orale</Link> : <p className="border border-line bg-raised px-4 py-3 text-center text-sm text-muted">{human(subject.status)}</p> : open && ['not_started', 'in_progress'].includes(subject.status) ? <Link className={primary} to={`${lobbyPath(attemptId)}/${subject.code}`}>{subject.status === 'not_started' ? 'Commencer l’épreuve' : 'Reprendre l’épreuve'}</Link> : <p className="border border-line bg-raised px-4 py-3 text-center text-sm text-muted">{subject.submissionType === 'deadline' ? 'Envoyée automatiquement à la fin du temps imparti' : human(subject.status)}</p>}
      </article>)}</div>
      {open && (confirm ? <div className={`${panel} grid gap-3 p-4`}><p>Envoyer l’examen maintenant ? Les épreuves non commencées seront marquées comme incomplètes.</p><div className="flex flex-wrap gap-2"><button className={primary} disabled={busy} onClick={async () => { setBusy(true); setIssue(''); try { await api(`${endpoint}/submit`, 'POST'); setConfirm(false); setVersion(v => v + 1) } catch (e) { setIssue((e as Error).message) } finally { setBusy(false) } }}>{busy ? 'Envoi…' : 'Confirmer l’envoi'}</button><button className={secondary} disabled={busy} onClick={() => setConfirm(false)}>Annuler</button></div></div> : <button className={`${secondary} justify-self-start`} onClick={() => setConfirm(true)}>Terminer l’examen</button>)}
    </>}<Link className={`${secondary} justify-self-start`} to={data ? `/student/exam/${data.examSession}` : '/student/examinations'}>Retour aux détails de l’examen</Link></section>
  </Page>
}

type ListeningQuestion = Question & { exerciseNumber: number; answerKey: string; audio?: AudioResource }
function ListeningQuiz({ paper, answers, onAnswer, onSave, onSubmit, busy, expired }: {
  paper: Paper
  answers: Record<string, Answer>
  onAnswer: (question: string, value: Answer) => void
  onSave: () => Promise<boolean>
  onSubmit: () => Promise<boolean>
  busy: boolean
  expired: boolean
}) {
  const reduced = useReducedMotion()
  const orderedResources = [...(paper.resources ?? [])].sort((a, b) => a.order - b.order)
  const flattenedQuestions = paper.exercises.flatMap(exercise => exercise.questions.map(question => ({ exercise, question })))
  const questions: ListeningQuestion[] = flattenedQuestions.map(({ exercise, question }, questionIndex) => {
    const id = questionIdOf(question._id)
    const audioId = questionIdOf(question.audioResourceId)
    return {
      ...question,
      exerciseNumber: exercise.exerciseNumber,
      audio: orderedResources.find(resource => resource._id === audioId) ?? (orderedResources.length === flattenedQuestions.length ? orderedResources[questionIndex] : orderedResources[exercise.exerciseNumber - 1]),
      answerKey: questionAnswerKey(id, exercise.exerciseNumber, question.questionNumber)
    }
  })
  const [currentIndex, setCurrentIndex] = useState(0)
  const [phase, setPhase] = useState<'enter' | 'idle' | 'exit'>('enter')
  const [finishing, setFinishing] = useState(false)
  const [audioProgress, setAudioProgress] = useState(0)
  const [audioDuration, setAudioDuration] = useState(0)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [answerWindowStarted, setAnswerWindowStarted] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(12)
  const audioRef = useRef<HTMLAudioElement>(null)
  const transitionLock = useRef(false)
  const current = questions[currentIndex]
  const selected = current ? answers[current.answerKey] : undefined

  async function submitAnswer() {
    if (!current || busy || expired || transitionLock.current) return
    transitionLock.current = true
    if (!await onSave()) {
      transitionLock.current = false
      return
    }
    setPhase('exit')
  }

  function animationComplete() {
    if (phase === 'enter') setPhase('idle')
    if (phase !== 'exit') return
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(index => index + 1)
      setPhase('enter')
      transitionLock.current = false
      return
    }
    setFinishing(true)
    void onSubmit().then(submitted => {
      if (!submitted) {
        setFinishing(false)
        setPhase('idle')
        transitionLock.current = false
      }
    })
  }

  useEffect(() => {
    setAudioProgress(0)
    setAudioDuration(0)
    setAudioBlocked(false)
    setAnswerWindowStarted(false)
    setSecondsLeft(12)
    const audio = audioRef.current
    if (!audio || !current?.audio?.url) return
    audio.load()
    const playWhenReady = () => void audio.play().catch(() => setAudioBlocked(true))
    if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) playWhenReady()
    else audio.addEventListener('canplay', playWhenReady, { once: true })
    return () => {
      audio.removeEventListener('canplay', playWhenReady)
      audio.pause()
    }
  }, [currentIndex, current?.audio?.url])

  useEffect(() => {
    if (!answerWindowStarted || phase === 'exit' || finishing || busy || expired) return
    if (secondsLeft <= 0) {
      void submitAnswer()
      return
    }
    const timer = window.setTimeout(() => setSecondsLeft(value => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [answerWindowStarted, secondsLeft, phase, finishing, busy, expired, selected])

  return <div className="grid gap-4">
    {expired && <Notice error="Le temps est écoulé. Retournez à la salle d’examen pour vérifier l’état de votre tentative." />}
    {questions.length === 0 || !current ? <p className={`${panel} p-4 text-muted`}>Aucune question d’écoute n’est disponible dans ce sujet.</p> : <>
      <audio
        key={`${current.answerKey}-${current.audio?._id ?? currentIndex}`}
        ref={audioRef}
        preload="auto"
        src={current.audio?.url ? apiUrl(current.audio.url) : undefined}
        onLoadedMetadata={event => {
          const duration = event.currentTarget.duration
          setAudioDuration(Number.isFinite(duration) && duration > 0 ? duration : current.audio?.durationSeconds ?? 0)
        }}
        onDurationChange={event => {
          const duration = event.currentTarget.duration
          if (Number.isFinite(duration) && duration > 0) setAudioDuration(duration)
        }}
        onTimeUpdate={event => {
          const audio = event.currentTarget
          setAudioProgress(audio.currentTime)
          if ((!Number.isFinite(audio.duration) || audio.duration <= 0) && audio.seekable.length) setAudioDuration(audio.seekable.end(audio.seekable.length - 1))
        }}
        onEnded={event => {
          setAudioProgress(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : audioProgress)
          setAnswerWindowStarted(true)
          setSecondsLeft(12)
        }}
        onError={() => setAudioBlocked(true)}
      />
      <div className="grid gap-2">
        <div className="h-2 overflow-hidden border border-line bg-raised" role="progressbar" aria-label="Progression audio" aria-valuemin={0} aria-valuemax={Math.max(1, audioDuration)} aria-valuenow={Math.min(audioProgress, audioDuration || audioProgress)}>
          <div className="h-full bg-highlight transition-[width] duration-150" style={{ width: `${audioDuration ? Math.min(100, audioProgress / audioDuration * 100) : 0}%` }} />
        </div>
        <div className="flex items-center justify-between text-sm font-bold">
          <span>Question {currentIndex + 1} / {questions.length}</span>
          <span aria-live="polite">Temps pour répondre : {answerWindowStarted ? `${secondsLeft} s` : '12 s'}</span>
        </div>
        {audioBlocked && current.audio?.url && <button type="button" className={secondary} onClick={() => { setAudioBlocked(false); void audioRef.current?.play().catch(() => setAudioBlocked(true)) }}>Lire l’audio</button>}
        {!current.audio?.url && <p role="alert" className="text-sm text-red-400">Audio indisponible pour cette question.</p>}
      </div>
      <div className={`${panel} relative overflow-hidden p-4`} aria-live="polite">
        <motion.div key={current.answerKey} initial={reduced ? false : { x: '100%', opacity: 0.45 }} animate={phase === 'exit' ? (reduced ? { opacity: 0 } : { x: '-100%', opacity: 0 }) : { x: 0, opacity: 1 }} transition={{ duration: reduced ? 0 : 0.42, ease: phase === 'exit' ? [0.4, 0, 1, 1] : [0.22, 1, 0.36, 1] }} onAnimationComplete={animationComplete} className="grid content-start gap-5">
          <h3 className="text-xl font-bold sm:text-2xl">{current.prompt}</h3>
          <fieldset disabled={busy || expired || phase === 'exit' || finishing} className="grid gap-2">
            <legend className="mb-2 text-sm text-muted">Choisissez la meilleure réponse.</legend>
            {current.options?.map(option => <label key={option.optionId} className={`flex min-h-12 cursor-pointer items-center gap-3 border px-3 py-2 transition-colors ${selected === option.optionId ? 'border-highlight bg-raised' : 'border-line hover:border-highlight'}`}>
              <input type="radio" name={current.answerKey} value={option.optionId} checked={selected === option.optionId} onChange={() => onAnswer(current.answerKey, option.optionId)} className="peer sr-only" />
              <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center border text-xs font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${selected === option.optionId ? 'border-accent bg-accent text-on-accent' : 'border-control-line'}`}>{selected === option.optionId ? '✓' : ''}</span>
              <span>{option.text}</span>
            </label>)}
          </fieldset>
        </motion.div>
      </div>
    </>}
  </div>
}
function useExpired(deadline?: string) {
  const [elapsed, setElapsed] = useState<string>()
  useEffect(() => {
    if (!deadline) return
    const ms = Date.parse(deadline) - Date.now()
    if (!Number.isFinite(ms) || ms <= 0) return
    const timeout = setTimeout(() => setElapsed(deadline), ms)
    return () => clearTimeout(timeout)
  }, [deadline])
  return !!deadline && (elapsed === deadline || Date.parse(deadline) <= Date.now())
}

const accents = Array.from('éèêëàâùûîïôç«»')
function WrittenAnswer({ prompt, value, change }: { prompt: string; value: string; change: (value: string) => void }) {
  const textarea = useRef<HTMLTextAreaElement>(null)
  const selection = useRef<{ start: number; end: number } | null>(null)
  const wordCount = value.trim() ? value.trim().split(/\s+/u).length : 0
  function insert(symbol: string) {
    const el = textarea.current
    if (!el) return
    const { start, end } = selection.current ?? { start: value.length, end: value.length }
    change(value.slice(0, start) + symbol + value.slice(end))
    const cursor = start + symbol.length
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(cursor, cursor); selection.current = { start: cursor, end: cursor } })
  }
  return <div className="grid gap-3">
    <div className="flex flex-wrap justify-center gap-1" role="group" aria-label="French characters">{accents.map(character => <button key={character} type="button" className="grid size-11 place-items-center border border-line bg-panel font-sans text-sm hover:border-highlight hover:bg-raised" aria-label={`Insert ${character}`} onClick={() => insert(character)}>{character}</button>)}</div>
    <Label title={prompt}><textarea ref={textarea} onSelect={e => { selection.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd } }} className={`${field} min-h-44`} placeholder="Start writing…" value={value} onChange={e => change(e.target.value)} /></Label>
    <p className="font-sans text-sm text-muted"><strong className="font-sans font-normal text-ink">{wordCount}</strong> {wordCount === 1 ? 'mot' : 'mots'}</p>
  </div>
}

function ExerciseIntro({ code, exercise }: { code: string; exercise: Paper['exercises'][number] }) {
  const useTitles = code === 'EE' || code === 'CE'
  const number = 'Exercice ' + exercise.exerciseNumber
  const title = exercise.title?.trim() || exercise.name?.trim()
  const heading = exercise.contentHeading?.trim()
  // Earlier generated writing tasks stored both labels in a single title.
  const combined = title?.match(/^(T[âa]che \d+|Section [AB])\s*·\s*(.+)$/i)
  const titleOnly = heading && title?.endsWith(' · ' + heading)
    ? title.slice(0, -(heading.length + 3)).trim()
    : title
  const primaryLabel = useTitles ? (combined?.[1] || titleOnly || number) : code
  const secondaryLabel = useTitles ? (heading || combined?.[2]) : number
  return <>
    <header className="flex flex-wrap items-center gap-3">
      <span className="min-w-[110px] max-w-full wrap-anywhere bg-accent px-3 py-2 text-center text-sm text-[#171717] sm:min-w-40">{primaryLabel}</span>
      {secondaryLabel && <span className="min-w-[110px] max-w-full wrap-anywhere bg-raised px-3 py-2 text-center text-sm sm:min-w-40">{secondaryLabel}</span>}
      {!useTitles && title && <h2 className="text-xl">{title}</h2>}
    </header>
    {((!useTitles && heading) || exercise.content || exercise.instructions) && <fieldset className="grid min-w-0 gap-2 border border-line px-4 pb-4">
      <legend className="px-2 font-heading font-bold">{code === 'EE' ? 'Sujet' : 'Texte'}</legend>
      {!useTitles && heading && <h3>{heading}</h3>}
      {exercise.content && <p className="whitespace-pre-wrap text-muted">{exercise.content}</p>}
      {exercise.instructions && <p className="whitespace-pre-wrap text-muted">{exercise.instructions}</p>}
    </fieldset>}
  </>
}

export function Test() {
  const { attemptId, code = '' } = useParams()
  const navigate = useNavigate()
  const endpoint = basePath(attemptId)
  const subjectPath = `${endpoint}/subjects/${encodeURIComponent(code)}`
  const [paper, setPaper] = useState<Paper>()
  const [subject, setSubject] = useState<Subject>()
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [saved, setSaved] = useState<Record<string, Answer>>({})
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const saveLock = useRef(false)
  const autoSubmitStarted = useRef(false)
  const expired = useExpired(subject?.expiresAt)
  const dirty = Object.keys(answers).filter(key => JSON.stringify(answers[key]) !== JSON.stringify(saved[key]))
  const dirtyKey = dirty.join('|')
  useEffect(() => {
    if (!dirty.length) return
    const listener = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', listener)
    return () => window.removeEventListener('beforeunload', listener)
  }, [dirty.length])
  function answer(question: string, value: Answer) { setAnswers(prev => ({ ...prev, [question]: value })) }
  async function open() {
    setBusy(true); setIssue('')
    try {
      const result = await api<{ subject: Subject; paper: Paper }>(`${subjectPath}/open`, 'POST')
      const existing = Object.fromEntries((result.subject.answers ?? []).map(item => [questionIdOf(item.questionId), item.response]).filter(([questionId]) => Boolean(questionId)))
      setPaper(result.paper); setSubject(result.subject); setAnswers(existing); setSaved(existing)
    } catch (e) { setIssue((e as Error).message) } finally { setBusy(false) }
  }
  const update = useCallback(async (submit: boolean): Promise<boolean> => {
    if (saveLock.current) return false
    const pending = Object.fromEntries(Object.keys(answers).filter(key => JSON.stringify(answers[key]) !== JSON.stringify(saved[key])).map(key => [key, answers[key]]))
    const questionLocations = new Map<string, { exerciseNumber: number; questionNumber: number; questionId?: string }>()
    for (const exercise of paper?.exercises ?? []) for (const question of exercise.questions) {
      const questionId = questionIdOf(question._id)
      questionLocations.set(questionAnswerKey(questionId, exercise.exerciseNumber, question.questionNumber), {
        exerciseNumber: exercise.exerciseNumber,
        questionNumber: question.questionNumber,
        ...(questionId ? { questionId } : {})
      })
    }
    setBusy(true); setIssue('')
    saveLock.current = true
    try {
      for (const [questionId, response] of Object.entries(pending)) {
        const location = questionLocations.get(questionId)
        if (!location) throw new Error('Could not identify this question. Reopen the subject and try again.')
        await api(`${endpoint}/answers`, 'PATCH', { ...location, response, subjectCode: code })
      }
      if (Object.keys(pending).length) setSaved(prev => ({ ...prev, ...pending }))
      if (submit) {
        await api(`${subjectPath}/submit`, 'POST')
        navigate(lobbyPath(attemptId), { replace: true, state: { submittedSubject: code } })
      }
      return true
    } catch (e) { setIssue((e as Error).message); return false } finally { saveLock.current = false; setBusy(false); if (submit) setSubmitting(false) }
  }, [answers, saved, paper, endpoint, code, subjectPath, navigate, attemptId])
  useEffect(() => {
    if (!paper || expired || !dirty.length) return
    const timer = window.setTimeout(() => { void update(false) }, 700)
    return () => window.clearTimeout(timer)
  }, [paper, expired, dirty.length, dirtyKey, update])
  useEffect(() => {
    if (!expired || subject?.status !== 'in_progress' || autoSubmitStarted.current) return
    autoSubmitStarted.current = true
    void (async () => {
      try {
        await api(`${subjectPath}/submit`, 'POST')
        navigate(lobbyPath(attemptId), { replace: true, state: { submittedSubject: code, automatic: true } })
      } catch (e) {
        setIssue((e as Error).message)
        autoSubmitStarted.current = false
      }
    })()
  }, [expired, subject?.status, subjectPath, navigate, attemptId, code])
  if (!subjectTitles[code]) return <Page title="Épreuve introuvable"><Link className={secondary} to={lobbyPath(attemptId)}>Retour à la salle d’examen</Link></Page>
  return <Page centered title={examHeadings[code]} intro={paper?.title ?? (code === 'CO' ? 'Écoutez les annonces et répondez aux questions' : undefined)}>
    <div className="grid gap-4"><Notice error={issue} />
      {!paper ? <div className={`${panel} grid justify-items-start gap-3 p-5`}><p>Le chronomètre de l’épreuve démarre à la première ouverture de ce sujet.</p><button className={primary} disabled={busy} onClick={open}>{busy ? 'Ouverture…' : 'Ouvrir ou reprendre l’épreuve'}</button></div> : <>
        {subject?.expiresAt && <Timer expiresAt={subject.expiresAt} code={code} />}
        {code === 'CO' ? <ListeningQuiz paper={paper} answers={answers} onAnswer={answer} onSave={() => update(false)} onSubmit={() => update(true)} busy={busy} expired={expired} /> : <>
        {paper.instructions && <p className="whitespace-pre-wrap text-muted">{paper.instructions}</p>}
        {expired && <Notice error="Le temps est écoulé. Retournez à la salle d’examen pour vérifier l’état de votre tentative." />}
        <fieldset disabled={submitting || expired} className="grid min-w-0 gap-8">{paper.exercises.map((exercise, index) => <article key={exercise._id ?? index} className="grid min-w-0 gap-4">
          <ExerciseIntro code={code} exercise={exercise} />
          {exercise.questions.map(question => {
            const questionId = questionIdOf(question._id)
            const answerKey = questionAnswerKey(questionId, exercise.exerciseNumber, question.questionNumber)
            const value = answers[answerKey]
            const prompt = `${question.questionNumber}. ${question.prompt}`
            const multiple = question.type === 'multiple_choice'
            return <div key={answerKey}>{question.type.endsWith('_choice') ? <fieldset className="min-w-0 border border-line px-4 pb-3"><legend className="px-2 font-heading font-bold">Question {question.questionNumber}</legend><p className="my-2 font-bold">{question.prompt}</p>{question.options?.map(option => {
              const selected = multiple ? Array.isArray(value) && value.includes(option.optionId) : value === option.optionId
              return <label key={option.optionId} className="relative flex min-h-11 cursor-pointer items-center gap-3 px-2 hover:bg-raised"><input className="peer absolute left-2 top-1/2 size-5 -translate-y-1/2 opacity-0" type={multiple ? 'checkbox' : 'radio'} name={answerKey} checked={selected} onChange={() => { const prior = Array.isArray(value) ? value : []; answer(answerKey, multiple ? selected ? prior.filter(v => v !== option.optionId) : [...prior, option.optionId] : option.optionId) }} /><span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center border text-xs font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${selected ? 'border-accent bg-accent text-on-accent' : 'border-control-line'}`}>{selected ? '✓' : ''}</span>{option.text}</label>
            })}</fieldset> : question.type === 'long_text' ? <WrittenAnswer prompt={prompt} value={typeof value === 'string' ? value : ''} change={content => answer(answerKey, content)} /> : <Label title={prompt}><input className={field} value={typeof value === 'string' ? value : ''} onChange={e => answer(answerKey, e.target.value)} /></Label>}</div>
          })}
        </article>)}</fieldset>
        <div className="flex flex-wrap gap-2"><button className={primary} disabled={busy || expired} onClick={() => setConfirm(true)}>Envoyer l’épreuve</button></div>
        {confirm && !expired && <div className={`${panel} grid gap-3 p-4`}><p>Vos réponses seront enregistrées et envoyées. Les questions sans réponse seront laissées en blanc. Vous ne pourrez plus les modifier ensuite.</p><div className="flex flex-wrap gap-2"><button className={primary} disabled={busy} onClick={() => { void update(true) }}>Confirmer l’envoi</button><button className={secondary} disabled={busy} onClick={() => setConfirm(false)}>Continuer l’épreuve</button></div></div>}
        </>}
      </>}
      <Link to={lobbyPath(attemptId)} onClick={e => { if (busy || (!expired && dirty.length && !window.confirm('Quitter sans enregistrer vos modifications ?'))) e.preventDefault() }} className={`${secondary} justify-self-start`}>Retour à la salle d’examen</Link>
    </div>
  </Page>
}
