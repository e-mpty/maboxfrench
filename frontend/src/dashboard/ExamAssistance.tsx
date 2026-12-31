import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { useLanguage } from '../localization'
import { Icon, Label, Loading, Notice, field, primary, secondary } from '../ui'
import { useData } from './shared'

type Usage = { enabled: boolean; period: string; requests: number; limit: number; estimatedUsd: number; budget: number; failures: number }
type Proposal = { score: number; maximumScore: number; feedback: string; reviewVersion: number }
const root = '/admin/exam-assistance'
const formStyle = 'content-arrive grid min-w-0 gap-3 border border-highlight bg-panel p-4'

function useBudget() {
  const fr = useLanguage() === 'fr'
  const [revision, refresh] = useState(0)
  const { data, loading, error } = useData<Usage>(root + '/usage', revision)
  const info = loading ? <Loading /> : error ? <Notice error={error} /> : !data?.enabled
    ? <p className="text-sm text-muted">{fr ? 'Assistance non configurée. Les outils manuels restent disponibles.' : 'Assistance is not configured. Manual tools remain available.'}</p>
    : <p className="text-sm text-muted">{data.period} UTC · {data.requests}/{data.limit} {fr ? 'requêtes' : 'requests'} · {fr ? 'Coût estimé' : 'Estimated cost'} ${data.estimatedUsd.toFixed(4)} / ${data.budget} USD · {data.failures} {fr ? 'échecs' : 'failures'}</p>
  return { info, enabled: !!data?.enabled && data.requests < data.limit && data.estimatedUsd < data.budget, refresh: () => refresh(n => n + 1) }
}

type Preview = { title: string; instructions: string; durationMinutes: number; exercises: unknown[] }

export function PaperGenerator({ program, subject, replace, apply, pending }: {
  program: string; subject: string; replace: boolean
  apply: (paper: Preview) => void; pending: (value: boolean) => void
}) {
  const fr = useLanguage() === 'fr'
  const budget = useBudget()
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const [success, setSuccess] = useState('')
  const [prompt, setPrompt] = useState('')
  const [difficulty, setDifficulty] = useState(program === 'B1' ? 'B1' : 'B2')
  const reading = subject === 'CE'
  const format = reading ? 'TEF CE · 40 QCM · 60 min · ' + (fr ? '4 requêtes' : '4 requests')
    : program === 'TEF Canada' ? 'TEF · A (25 min) + B (35 min)'
    : program === 'TCF Canada' ? 'TCF · ' + (fr ? '3 tâches' : '3 tasks') + ' · 60 min'
    : fr ? '2 messages descriptifs (15 min chacun) + texte argumentatif (30 min)'
    : '2 descriptive messages (15 min each) + argumentative text (30 min)'
  async function generate(form: HTMLFormElement) {
    setIssue(''); setSuccess('')
    const fields = new FormData(form)
    const testNumber = Number(fields.get('testNumber'))
    if (![1, 2].includes(testNumber)) return setIssue(fr ? 'Choisissez le test 1 ou 2.' : 'Enter test number 1 or 2.')
    if ((replace || fields.get('title') || fields.get('instructions') || fields.get('durationMinutes')) &&
      !window.confirm(fr ? 'Remplacer le titre, les consignes, la durée et les exercices ?' : 'Replace the title, instructions, duration and exercises?')) return
    setBusy(true); pending(true)
    try {
      const paper = await api<Preview>(root + '/preview', 'POST', {
        program, subject, testNumber, prompt, ...(reading ? { difficulty } : {}),
      })
      apply(paper)
      setSuccess(fr ? 'Sujet généré. Vérifiez les exercices ci-dessous puis enregistrez.' : 'Paper generated. Review the exercises below, then save.')
    } catch (e) { setIssue((e as Error).message) }
    finally { setBusy(false); pending(false); budget.refresh() }
  }
  return <section className={formStyle}>
    <strong>{format}</strong>
    {reading && <Label title={fr ? 'Difficulté' : 'Difficulty'}>
      <select className={field} value={difficulty} onChange={e => setDifficulty(e.target.value)}>
        {['A1','A2','B1','B2','C1','C2'].map(level => <option key={level}>{level}</option>)}
      </select>
    </Label>}
    <Label title={fr ? 'Consignes supplémentaires (facultatif)' : 'Additional prompt (optional)'}>
      <textarea className={field} rows={3} maxLength={1200} value={prompt} onChange={e => setPrompt(e.target.value)}
        placeholder={fr ? 'Thème, contexte, vocabulaire… Sans données personnelles.' : 'Topic, setting, vocabulary… Leave out personal information.'} />
    </Label>
    <button type="button" className={secondary + ' justify-self-start'} disabled={!budget.enabled || busy}
      onClick={e => generate(e.currentTarget.form!)}>
      <Icon name="sparkling-line" />{busy ? (fr ? 'Génération…' : 'Generating…') : (fr ? 'Générer avec l’IA' : 'Generate with AI')}
    </button>
    {busy && <Loading />}
    <Notice error={issue} success={success} />
    {budget.info}
  </section>
}

export function WritingReview({ attemptId, approved }: { attemptId: string; approved: () => void }) {
  const fr = useLanguage() === 'fr'
  const budget = useBudget()
  const [proposal, setProposal] = useState<Proposal>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const path = '/admin/exam-attempts/' + encodeURIComponent(attemptId)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true); setError('')
    try {
      if (proposal) {
        await api(path + '/grade', 'POST', { subject: 'EE', reviewVersion: proposal.reviewVersion,
          score: Number(form.get('score')), feedback: form.get('feedback') })
        approved()
      } else {
        setProposal(await api<Proposal>(path + '/writing-review', 'POST', { subject: 'EE' }))
      }
    } catch (e) { setError((e as Error).message) }
    finally { if (!proposal) budget.refresh(); setBusy(false) }
  }
  return <form className={formStyle} onSubmit={submit}>
    <h5 className="font-bold">{fr ? 'Correction assistée · EE' : 'Assisted grading · EE'}</h5>
    {budget.info}
    <Notice error={error} />
    {!proposal ? <>
      <p className="text-sm text-muted">{fr ? 'Les sujets et réponses seront envoyés à Gemini. Google peut utiliser le contenu de l’offre gratuite pour améliorer ses produits. Évaluez manuellement les réponses confidentielles.' : 'Tasks and answers go to Gemini. Google may use free-tier content to improve its products. Grade confidential responses manually.'}</p>
      <button className={secondary} disabled={!budget.enabled || busy}>{fr ? 'Proposer une correction avec l’IA' : 'Suggest corrections with AI'}</button>
    </> : <fieldset disabled={busy} className="grid min-w-0 gap-3">
      <p>{fr ? 'Vérifiez et modifiez la proposition. Seule votre approbation enregistre la note et les commentaires.' : 'Review and edit the suggestion. Only approval saves the mark and feedback.'}</p>
      <Label title={(fr ? 'Note proposée' : 'Suggested mark') + ' / ' + proposal.maximumScore}>
        <input className={field} type="number" min="0" max={proposal.maximumScore} step="0.01" name="score" required defaultValue={proposal.score} />
      </Label>
      <Label title={fr ? 'Commentaires pour l’élève' : 'Student feedback'}>
        <textarea className={field} name="feedback" rows={10} maxLength={4000} required defaultValue={proposal.feedback} />
      </Label>
      <label className="flex items-center gap-2"><input type="checkbox" required />{fr ? 'J’ai vérifié la note et les commentaires.' : 'I have reviewed the mark and feedback.'}</label>
      <div className="flex flex-wrap gap-2">
        <button className={primary}>{fr ? 'Approuver et enregistrer la note' : 'Approve and save grade'}</button>
        <button type="button" className={secondary} onClick={() => { setProposal(undefined); setError('') }}>{fr ? 'Ignorer' : 'Discard'}</button>
      </div>
    </fieldset>}
    {busy && <Loading />}
  </form>
}
