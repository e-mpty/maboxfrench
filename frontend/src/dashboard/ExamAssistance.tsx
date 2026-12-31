import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { useLanguage } from '../localization'
import { Icon, Label, Loading, Notice, field, primary, secondary } from '../ui'
import { useData } from './shared'

type Usage = { enabled: boolean; period: string; requests: number; limit: number; estimatedUsd: number; budget: number; failures: number }
type Skill = { code: string; maximumScore: number; durationMinutes?: number }
type Template = { _id: string; program: string; status: string; version: number; tests: { testNumber: number; subjects: Skill[] }[] }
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

export function PaperGenerator({ created }: { created: (title: string) => void }) {
  const fr = useLanguage() === 'fr'
  const [open, setOpen] = useState(false)
  return <div>
    <button type="button" className={secondary} aria-expanded={open} onClick={() => setOpen(!open)}>
      <Icon name="sparkling-line" />{fr ? 'Générer avec l’IA' : 'Generate with AI'}
    </button>
    {open && <GenerationForm created={title => { setOpen(false); created(title) }} />}
  </div>
}

function GenerationForm({ created }: { created: (title: string) => void }) {
  const fr = useLanguage() === 'fr'
  const budget = useBudget()
  const { data, error, loading } = useData<Template[]>('/test-templates')
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const options = (data ?? []).filter(t => t.status === 'active' && ['B1', 'B2', 'TCF Canada', 'TEF Canada'].includes(t.program))
    .flatMap(t => t.tests.flatMap(test => test.subjects.filter(s => ['EE', 'CE'].includes(s.code)).map(skill => ({
      id: [t._id, test.testNumber, skill.code].join('-'), template: t, testNumber: test.testNumber, skill,
    }))))
  const selected = options.find(o => o.id === choice)
  const reading = selected?.skill.code === 'CE'
  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || busy || !budget.enabled) return
    const form = new FormData(event.currentTarget)
    setBusy(true); setIssue('')
    try {
      const paper = await api<{ title: string }>(root + '/papers', 'POST', {
        template: selected.template._id, testNumber: selected.testNumber, subject: selected.skill.code,
        durationMinutes: Number(form.get('duration')), count: Number(form.get('count')), topic: form.get('topic'),
      })
      created(paper.title)
    } catch (e) { setIssue((e as Error).message); budget.refresh() }
    finally { setBusy(false) }
  }
  return <form className={formStyle + ' mt-3'} onSubmit={generate}>
    {budget.info}
    <Notice error={issue || error} />
    {loading ? <Loading /> : !options.length && !error ? <p>{fr ? 'Activez un modèle avec EE ou CE.' : 'Activate a template with EE or CE first.'}</p> :
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <Label title={fr ? 'Modèle actif, test et compétence' : 'Active template, test and skill'}>
          <select required className={field} value={choice} onChange={e => setChoice(e.target.value)}>
            <option value="">{fr ? 'Choisir un modèle' : 'Select a template'}</option>
            {options.map(o => <option key={o.id} value={o.id}>{o.template.program} v{o.template.version} · Test {o.testNumber} · {o.skill.code} · {o.skill.maximumScore} pts</option>)}
          </select>
        </Label>
        {selected && <div key={choice} className="grid gap-3 sm:grid-cols-2">
          <Label title={reading ? (fr ? 'Questions de lecture' : 'Reading questions') : (fr ? 'Tâches écrites' : 'Writing tasks')}>
            <input className={field} name="count" required type="number" min={1} max={reading ? 40 : 6} defaultValue={reading ? 5 : selected.template.program === 'TEF Canada' ? 2 : 3} />
          </Label>
          <Label title={fr ? 'Durée (minutes)' : 'Duration (minutes)'}>
            <input className={field} name="duration" required type="number" min={1} max={1440} defaultValue={selected.skill.durationMinutes} readOnly={!!selected.skill.durationMinutes} />
          </Label>
        </div>}
        <Label title={fr ? 'Thème facultatif, sans données personnelles' : 'Optional topic, without personal information'}>
          <input className={field} name="topic" maxLength={600} />
        </Label>
        <p className="text-sm text-muted">{fr ? 'Vérifiez les consignes, le barème et les réponses avant publication.' : 'Check the instructions, marking notes and answers before publishing.'}</p>
        <button className={primary + ' justify-self-start'} disabled={!selected || !budget.enabled || busy}>{fr ? 'Créer un brouillon' : 'Generate draft'}</button>
      </fieldset>}
    {busy && <Loading />}
  </form>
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
