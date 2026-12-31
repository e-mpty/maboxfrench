import { useLanguage } from '../localization'
import { PaperGenerator } from './ExamAssistance'
import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { DateTimePicker } from '../DateTimePicker'
import { Loading, Icon, Label, Notice, field, levels, primary, secondary } from '../ui'
import { display, human, idOf, isItem, rowsOf, titleOf, useData, type Dataset, type Item } from './shared'
import type { Role } from '../api'

type AccessCodeEntry = { student: { firstName?: string; lastName?: string; email?: string } | null; code: string; status: string; generatedAt: string }
type AccessCodeGeneration = { generated: number; items: AccessCodeEntry[] }
export type Input = { name: string; label?: string; kind?: string; options?: string[]; optional?: boolean; nullable?: boolean; maxLength?: number; allowEmpty?: boolean }
export type Action = { label: string; inputs?: Input[]; method: string; endpoint?: string; suffix?: string; payload?: Item; confirm?: boolean; file?: boolean; accessCodes?: boolean; disabled?: boolean }
type ReferenceCriteria = { level?: string; program?: string; testNumber?: number }
const input = (name: string, kind?: string, optional?: boolean, nullable = false): Input => ({ name, kind, optional, nullable })
const select = (name: string, options: string[], optional = false): Input => ({ name, options, optional })
const services: Input = { name: 'services', kind: 'pricing-services' }
const batchDescription: Input = { name: 'description', label: 'Batch description', kind: 'textarea', optional: true, allowEmpty: true, maxLength: 2000 }
const identity = [input('firstName'), input('lastName'), input('email', 'email'), input('phone', 'tel', true)]
const program = select('program', levels)
const subject = select('subject', ['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO'])
const socialIconOptions = ['facebook', 'instagram', 'youtube', 'whatsapp', 'x', 'linkedin', 'tiktok', 'discord', 'telegram', 'twitch', 'reddit', 'snapchat', 'pinterest', 'messenger', 'wechat', 'weibo', 'skype', 'line', 'mastodon', 'threads']
const referenceEndpoints = {
  'student-reference': '/users?role=student&status=active&limit=100',
  'teacher-reference': '/users?role=teacher&status=active&limit=100',
  'batch-reference': '/batches?limit=100',
  'template-reference': '/test-templates',
  'paper-reference': '/question-papers',
} as const
type ReferenceKind = keyof typeof referenceEndpoints
const isReferenceKind = (kind: string): kind is ReferenceKind => Object.prototype.hasOwnProperty.call(referenceEndpoints, kind)
export const createActions: Record<string, Action> = {
  'website-pricing': { label: 'Add pricing plan', method: 'POST', inputs: [input('nameEn'), input('nameFr'), input('audienceEn', 'text', true), input('audienceFr', 'text', true), input('descriptionEn', 'textarea', true), input('descriptionFr', 'textarea', true), input('level'), input('price', 'number'), input('currency'), input('billingEn'), input('billingFr'), services, input('buttonEn'), input('buttonFr'), input('destination'), select('highlighted', ['false', 'true']), select('visible', ['true', 'false']), input('order', 'number', true)] },
  'website-social': { label: 'Add social link', method: 'POST', inputs: [input('platform'), { ...select('icon', socialIconOptions), label: 'RemixIcon social icon' }, input('url', 'url'), select('visible', ['true', 'false']), input('order', 'number', true)] },
  'website-contacts': { label: 'Add contact', method: 'POST', inputs: [select('type', ['phone', 'email']), input('value'), input('labelEn', 'text', true), input('labelFr', 'text', true), select('visible', ['true', 'false']), input('order', 'number', true)] },
  'website-testimonials': { label: 'Add testimonial', method: 'POST', inputs: [input('name'), input('roleEn', 'text', true), input('roleFr', 'text', true), input('textEn', 'textarea'), input('textFr', 'textarea'), input('destinationUrl', 'url', true), select('visible', ['true', 'false']), input('order', 'number', true)] },
  'website-videos': { label: 'Add video', method: 'POST', file: true, inputs: [input('titleEn'), input('titleFr'), input('descriptionEn', 'textarea', true), input('descriptionFr', 'textarea', true), select('source', ['youtube', 'upload']), { ...input('url', 'url', true), label: 'Video link' }, { ...input('file', 'file', true), label: 'Upload video file' }, { ...select('homepageSlot', ['none', 'tcf_speaking', 'student_view', 'teacher_view']), label: 'Homepage destination' }, select('visible', ['true', 'false']), input('order', 'number', true)] },
  'website-announcements': { label: 'Add announcement', method: 'POST', inputs: [input('titleEn'), input('titleFr'), input('messageEn', 'textarea'), input('messageFr', 'textarea'), select('published', ['false', 'true']), select('visible', ['true', 'false']), input('startsAt', 'datetime-local', true), input('expiresAt', 'datetime-local', true), input('durationMinutes', 'number', true), input('order', 'number', true)] },
  'website-resources': { label: 'Add public resource', method: 'POST', file: true, inputs: [select('category', ['tests', 'notes', 'videos', 'audio', 'websites', 'books']), select('type', ['pdf', 'document', 'audio', 'video', 'website', 'book', 'other']), input('titleEn'), input('titleFr'), input('descriptionEn', 'textarea', true), input('descriptionFr', 'textarea', true), select('source', ['upload', 'external_url']), input('url', 'url', true), input('thumbnailUrl', 'url', true), input('file', 'file', true), select('visible', ['true', 'false']), input('order', 'number', true)] },
  students: { label: 'Create student', method: 'POST', payload: { role: 'student' }, inputs: [...identity, { name: 'password', label: 'Temporary password (12+ characters)', kind: 'password' }, { name: 'currentLevel', label: 'Current level', options: levels, optional: true }, input('currentBatch', 'batch-reference', true)] },
  teachers: { label: 'Create teacher', method: 'POST', payload: { role: 'teacher' }, inputs: [...identity, { name: 'password', label: 'Temporary password (12+ characters)', kind: 'password' }] },
  admins: { label: 'Create admin', method: 'POST', payload: { role: 'admin' }, inputs: [...identity, { name: 'password', label: 'Temporary password (12+ characters)', kind: 'password' }] },
  batches: { label: 'Create batch', method: 'POST', inputs: [input('name'), batchDescription, select('level', levels), input('timezone'), input('startDate', 'date'), input('endDate', 'date'), input('teacher', 'teacher-reference', true)] },
  enrollments: { label: 'Enroll student', method: 'POST', inputs: [input('student', 'student-reference'), input('batch', 'batch-reference'), input('startDate', 'date'), input('endDate', 'date', true)] },
  syllabus: { label: 'Create syllabus', method: 'POST', inputs: [select('level', levels), input('title'), input('description', 'textarea', true), { name: 'modules', label: 'Modules', kind: 'modules', optional: true }] },
  resources: { label: 'Upload resource', method: 'POST', file: true, inputs: [input('title'), input('description', 'textarea', true), select('type', ['document', 'practical', 'audio', 'video', 'other']), { name: 'levels', label: 'Available levels (none means all levels)', kind: 'levels', optional: true }, select('visibility', ['students_and_teachers', 'students', 'teachers']), input('file', 'file')] },
  templates: { label: 'Create exam template', method: 'POST', inputs: [program, { name: 'tests', label: 'Tests and subjects', kind: 'tests' }] },
  papers: { label: 'Create question paper', method: 'POST', inputs: [program, input('testNumber', 'number'), subject, input('title'), input('instructions', 'textarea', true), input('durationMinutes', 'number'), { name: 'exercises', label: 'Exercises and questions', kind: 'exercises', optional: true }, { name: 'resources', label: 'Listening audio recordings (optional)', kind: 'audio-resources', optional: true }] },
  sessions: { label: 'Create exam session', method: 'POST', inputs: [input('name'), program, input('testNumber', 'number'), input('template', 'template-reference'), { name: 'papers', kind: 'paper-list', optional: true }, input('timezone', 'text', true), { name: 'oralExam', label: 'Oral exam details', kind: 'oral-exam', optional: true }] },
  finance: { label: 'Create financial record', method: 'POST', inputs: [input('amount', 'number'), input('currency'), input('date', 'date'), input('description', 'textarea'), select('type', ['revenue', 'expense']), input('category'), input('student', 'student-reference', true)] },
}
const patch = (label: string, inputs: Input[], suffix?: string): Action => ({ label, method: 'PATCH', inputs, suffix })
const change = (label: string, status: string, suffix = ''): Action => ({ label, method: 'PATCH', suffix, payload: { status }, confirm: true })
const archive: Action = { label: 'Archive', method: 'DELETE', confirm: true }
export function rowActions(section: string, item: Item, role: Role = 'admin'): Action[] {
  if (section.startsWith('website-')) {
    const create = createActions[section]
    const remove = { ...archive, label: 'Delete' }
    if (section === 'website-pricing') return [
      patch('Manage services', [services]),
      { ...create, label: 'Edit', method: 'PATCH' },
      remove,
    ]
    if (section === 'website-videos') return [
      { ...create, label: 'Edit', method: 'PATCH' },
      patch('Choose homepage destination', [{ ...select('homepageSlot', ['none', 'tcf_speaking', 'student_view', 'teacher_view']), label: 'Homepage destination' }]),
      remove,
    ]
    return [{ ...create, label: 'Edit', method: 'PATCH' }, remove]
  }
  switch (section) {
    case 'admissions': return [
      patch('Edit notes', [input('adminNotes', 'textarea')], '/notes'),
      ...(item.status === 'pending' ? [change('Accept request', 'accepted', '/status'), { ...patch('Accept and create student', [input('password', 'password'), input('currentBatch', 'batch-reference', true)], '/status'), payload: { status: 'accepted', createStudent: true } }, change('Reject request', 'rejected', '/status')] : []),
    ]
    case 'users': case 'students': case 'teachers': case 'admins': return [
      ...(role === 'admin' && item.role === 'student' && item.status === 'active' && !item.currentBatch && !item.currentEnrollment && idOf(item) ? [{
        ...createActions.enrollments,
        label: 'Add to batch',
        endpoint: '/enrollments',
        payload: { student: idOf(item) },
        inputs: createActions.enrollments.inputs?.filter(field => field.name !== 'student'),
      }] : []),
      patch('Edit contact information', identity), patch('Change account status', [select('status', ['active', 'inactive', 'suspended'])], '/status'), { ...patch('Set temporary password', [input('password', 'password')], '/reset-password'), method: 'POST' }, { label: 'Archive account', method: 'PATCH', suffix: '/archive', confirm: true }]
    case 'batches': return [patch('Edit batch', [input('name'), batchDescription, input('timezone'), input('startDate', 'date'), input('endDate', 'date'), input('teacher', 'teacher-reference', true, true)]), patch('Change batch status', [select('status', ['planned', 'active', 'completed', 'archived'])], '/status')]
    case 'enrollments': return [patch('Change enrollment dates', [input('startDate', 'date'), input('endDate', 'date', true)]), patch('Change enrollment status', [select('status', ['active', 'completed', 'withdrawn'])], '/status')]
    case 'syllabus': return [patch('Edit syllabus', [input('title'), input('description', 'textarea', true), { name: 'modules', label: 'Modules', kind: 'modules', optional: true }]), change('Publish syllabus', 'published'), archive]
    case 'resources': return [patch('Edit resource', [input('title'), input('description', 'textarea', true), select('type', ['document', 'practical', 'audio', 'video', 'other']), { name: 'levels', label: 'Available levels (none means all levels)', kind: 'levels', optional: true }, select('visibility', ['students_and_teachers', 'students', 'teachers'])]), archive]
    case 'templates': return [...(item.status === 'draft' ? [patch('Edit tests', [{ name: 'tests', label: 'Tests and subjects', kind: 'tests' }]), change('Activate template', 'active')] : []), { label: 'Create new version', method: 'POST', suffix: '/new-version', confirm: true }]
    case 'papers': return [...(item.status === 'draft' ? [patch('Edit question paper', [input('title'), input('instructions', 'textarea', true), input('durationMinutes', 'number'), { name: 'exercises', label: 'Exercises and questions', kind: 'exercises', optional: true }, { name: 'resources', label: 'Listening audio recordings (optional)', kind: 'audio-resources', optional: true }]), change('Publish paper', 'published')] : []), archive]
    case 'sessions': return [
      ...(item.status === 'draft' ? [
        patch('Edit exam session', [input('name'), input('timezone', 'text', true), { name: 'papers', kind: 'paper-list', optional: true }, { name: 'oralExam', label: 'Oral exam details', kind: 'oral-exam', optional: true }]),
        { label: 'Assign students', method: 'POST', suffix: '/assign-students', inputs: [{ name: 'studentIds', label: 'Students', kind: 'student-list' }] },
        { label: 'Schedule exam', method: 'POST', suffix: '/schedule', inputs: [input('timezone'), input('accessOpensAt', 'datetime-local'), input('accessClosesAt', 'datetime-local'), input('totalDurationMinutes', 'number'), input('breakMinutes', 'number', true)] },
        { label: 'Cancel session', method: 'POST', suffix: '/cancel', confirm: true },
      ] : []),
      ...(item.status === 'scheduled' && new Date(String(item.accessOpensAt ?? '')).getTime() > Date.now() ? [
        patch('Change exam timing', [input('timezone'), input('accessOpensAt', 'datetime-local'), input('accessClosesAt', 'datetime-local'), input('totalDurationMinutes', 'number'), input('breakMinutes', 'number')], '/timing'),
      ] : []),
      { label: 'Generate Access Code', method: 'POST', suffix: '/access-codes/generate', accessCodes: true, disabled: ['A1', 'A2'].includes(String(item.program)) || ['draft', 'cancelled'].includes(String(item.status)) },
      ...(item.status === 'scheduled' ? [{ label: 'Cancel session', method: 'POST', suffix: '/cancel', confirm: true }] : [])
    ]
    case 'attempts': return [{ label: 'Grade subject', method: 'POST', suffix: '/grade', inputs: [select('subject', role === 'teacher' ? ['EE', 'EO'] : ['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO']), input('score', 'number'), input('feedback', 'textarea', true)] }]
    case 'finance': return [patch('Edit financial record', [input('amount', 'number'), input('currency'), input('date', 'date'), input('description', 'textarea'), select('type', ['revenue', 'expense']), input('category'), input('student', 'student-reference', true, true)]), { label: 'Delete financial record', method: 'DELETE', confirm: true }]
    case 'results': return item.status === 'published' ? [] : [
      patch('Update scores', [{ name: 'subjects', label: 'Subject scores', kind: 'result-subjects' }]),
      { label: item.status === 'confirmed' ? 'Publish result' : 'Confirm result', method: 'POST', suffix: item.status === 'confirmed' ? '/publish' : '/confirm', confirm: true },
    ]
    default: return []
  }
}

const structuredKinds = new Set(['modules', 'levels', 'tests', 'exercises', 'paper-list', 'student-list', 'oral-exam', 'result-subjects', 'audio-resources'])
const recordsOf = (value: unknown): Item[] => Array.isArray(value) ? value.filter(isItem) : []
const textOf = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : ''
const defaultStructured = (kind: string, value: unknown): unknown => {
  if (kind === 'audio-resources') return recordsOf(value).map(resource => ({ ...resource, _originalSource: textOf(resource.source) }))
  if (value !== undefined && value !== null) return value
  if (kind === 'oral-exam') return { tasks: [] }
  return []
}

function useReferenceOptions(kind: ReferenceKind, criteria?: ReferenceCriteria) {
  const { data, error, loading } = useData<Dataset>(referenceEndpoints[kind])
  const records = rowsOf(data ?? null)
  const options = records
    .filter(item => kind === 'batch-reference' ? item.status !== 'archived' : kind === 'template-reference' ? item.status === 'active' : kind === 'paper-reference' ? item.status === 'published' : item.status === 'active')
    .filter(item => !criteria?.level || item.level === criteria.level || item.currentLevel === criteria.level)
    .filter(item => !criteria?.program || item.program === criteria.program || (kind === 'student-reference' && item.currentLevel === criteria.program))
    .filter(item => criteria?.testNumber === undefined || (kind === 'template-reference' ? recordsOf(item.tests).some(test => test.testNumber === criteria.testNumber) : item.testNumber === criteria.testNumber))
    .map(item => {
      const id = idOf(item)
      if (kind === 'template-reference' || kind === 'paper-reference') return { value: id, label: '' }
      const name = [textOf(item.firstName), textOf(item.lastName)].filter(Boolean).join(' ')
      const label = kind === 'batch-reference'
        ? `${display(item.name)} · ${display(item.level)} · ${display(item.status)}`
        : `${name || display(item.email)} · ${display(item.email)}${item.currentLevel ? ` · ${display(item.currentLevel)}` : ''}`
      return { value: id, label }
    })
    .filter(option => option.value)
  return { options, records, error, loading }
}

function ReferenceSelect({ kind, name, label, optional, initial, autoFocus, criteria }: { kind: ReferenceKind; name: string; label: string; optional?: boolean; initial: string; autoFocus?: boolean; criteria?: ReferenceCriteria }) {
  const { options, records, error, loading } = useReferenceOptions(kind, criteria)
  const [value, setValue] = useState(initial)
  const hasCriteria = Boolean(criteria?.level || criteria?.program || criteria?.testNumber !== undefined)
  const unavailableInitial = initial && !hasCriteria && !options.some(option => option.value === initial)
  const valueAvailable = options.some(option => option.value === value)
  useEffect(() => {
    if (!loading && !error && hasCriteria && value && !valueAvailable) setValue('')
  }, [error, hasCriteria, loading, value, valueAvailable])
  if (kind === 'template-reference') return <>
    <input type="hidden" name={name} value={valueAvailable ? value : ''} />
    <SessionPicker template {...{ records, options, loading, error, criteria }} selected={valueAvailable ? [value] : []} choose={setValue} />
  </>
  return <div className="grid gap-1.5">
    <Label title={label}><select autoFocus={autoFocus} name={name} className={field} value={value} onChange={event => setValue(event.target.value)} required={!optional} disabled={loading || !!error}>
      {optional ? <option value="">No selection</option> : <option value="" disabled>{loading ? 'Loading options…' : 'Select an option'}</option>}
      {unavailableInitial && <option value={initial}>Current linked record</option>}
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></Label>
    <Notice error={error} />
    {!loading && !error && !options.length && <p className="text-sm text-muted">No matching records are available.</p>}
  </div>
}

function SessionPicker({ template = false, records, options, loading, error, criteria, selected, choose }: {
  template?: boolean; records: Item[]; options: { value: string }[]; loading: boolean; error?: string
  criteria?: ReferenceCriteria; selected: string[]; choose: (id: string) => void
}) {
  const fr = useLanguage() === 'fr'
  const [query, search] = useState('')
  const title = template ? (fr ? 'Modèles actifs' : 'Active templates') : (fr ? 'Sujets publiés' : 'Published question papers')
  const placeholder = template ? (fr ? 'Rechercher un modèle' : 'Search templates') : (fr ? 'Rechercher un sujet' : 'Search papers')
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const available = new Set(options.map(o => o.value))
  const rows = records.filter(r => r.status === (template ? 'active' : 'published')).map(r => {
    const id = idOf(r)
    const tests = recordsOf(r.tests)
    const skills = [...new Set(tests.flatMap(t => recordsOf(t.subjects).map(s => textOf(s.code))))]
    const heading = template ? textOf(r.program) + ' · v' + textOf(r.version) : textOf(r.title)
    const detail = template ? [...tests.map(t => 'Test ' + textOf(t.testNumber)), ...skills].join(' · ')
      : [r.program, 'Test ' + textOf(r.testNumber), r.subject, textOf(r.durationMinutes) + ' min'].join(' · ')
    return { id, heading, detail, compatible: available.has(id), checked: selected.includes(id) }
  }).filter(r => normalize(r.heading + ' ' + r.detail).includes(normalize(query.trim())))
    .sort((a,b) => Number(b.compatible) - Number(a.compatible))
  const scope = [criteria?.program, criteria?.testNumber && 'Test ' + criteria.testNumber].filter(Boolean).join(' · ')
  return <section className="grid min-w-0 gap-3 border border-line bg-panel p-3" aria-label={title}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 font-bold"><Icon name={template ? 'layout-grid-line' : 'file-list-3-line'} />{title}</h4>
      <span className="text-sm text-muted" aria-live="polite">{selected.length} {fr ? 'sélectionné(s)' : 'selected'} · {available.size} {fr ? 'disponible(s)' : 'available'}</span>
    </div>
    <div className="relative">
      <span className="absolute inset-y-0 left-3 flex items-center text-muted"><Icon name="search-line" /></span>
      <input type="search" className={field + ' pl-10!'} aria-label={placeholder} placeholder={placeholder} value={query}
        onChange={e => search(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
    </div>
    {loading ? <Loading /> : error ? <Notice error={error} /> : <>
      {!available.size && <div className="flex items-start gap-2 border-l-2 border-highlight bg-raised p-3 text-sm">
        <Icon name="information-line" /><div><strong>{scope}</strong><p>{template
          ? (fr ? 'Activez un modèle pour ce programme et ce test ou changez de sélection.' : 'Activate a template for this program and test, or change your selection.')
          : (fr ? 'Publiez les sujets correspondants ou ajoutez-les plus tard.' : 'Publish matching papers or add them to this session later.')}</p></div>
      </div>}
      {query.trim() && !rows.length && <button type="button" className={secondary} onClick={() => search('')}>
        <Icon name="close-line" />{fr ? 'Aucun résultat · Effacer la recherche' : 'No results · Clear search'}
      </button>}
      {!!rows.length && <div className="grid max-h-64 gap-2 overflow-y-auto">
        {rows.map(row => <label key={row.id} className={'flex min-w-0 items-center gap-3 border p-3 text-sm ' +
          (!row.compatible ? 'border-line text-muted' : row.checked ? 'cursor-pointer border-highlight bg-highlight/10' : 'cursor-pointer border-control-line bg-raised hover:border-highlight')}>
          <input type={template ? 'radio' : 'checkbox'} name={template ? '_templateChoice' : undefined}
            className="size-4 shrink-0 accent-[var(--color-highlight)]" disabled={!row.compatible} checked={row.checked} onChange={() => choose(row.id)} />
          <span className="grid min-w-0 gap-1 break-words"><strong>{row.heading}</strong><span className="text-muted">{row.detail}</span></span>
          {!row.compatible && <span className="ml-auto text-xs">{fr ? 'Autre programme ou test' : 'Different program or test'}</span>}
        </label>)}
      </div>}
    </>}
  </section>
}

function ReferenceListField({ kind, value, onChange, criteria }: { kind: 'paper-list' | 'student-list'; value: unknown; onChange: (value: unknown) => void; criteria?: ReferenceCriteria }) {
  const referenceKind = kind === 'paper-list' ? 'paper-reference' : 'student-reference'
  const { options, records, error, loading } = useReferenceOptions(referenceKind, criteria)
  const selected = Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []
  useEffect(() => {
    if (loading || error) return
    const available = new Set(options.map(option => option.value))
    const filtered = selected.filter(id => available.has(id))
    if (filtered.length !== selected.length) onChange(filtered)
  }, [error, loading, options, selected, onChange])
  if (kind === 'paper-list') return <SessionPicker {...{ records, options, loading, error, criteria, selected }}
    choose={id => onChange(selected.includes(id) ? selected.filter(key => key !== id) : [...selected, id])} />
  const label = 'Active students'
  return <fieldset className="grid gap-2">
    <legend className="text-sm">{label}</legend>
    {loading && <Loading>Loading options…</Loading>}
    <Notice error={error} />
    {!loading && !error && !options.length && <p className="text-sm text-muted">No matching records are available.</p>}
    <div className="grid max-h-56 gap-1 overflow-y-auto">
      {options.map(option => <label key={option.value} className="flex min-h-11 items-center gap-2 border border-control-line bg-raised px-3 text-sm">
        <input className="size-4 rounded-none accent-[var(--color-highlight)]" type="checkbox" checked={selected.includes(option.value)} disabled={loading || !!error} onChange={event => onChange(event.target.checked ? [...selected, option.value] : selected.filter(id => id !== option.value))} />
        <span className="min-w-0 break-words">{option.label}</span>
      </label>)}
    </div>
  </fieldset>
}

function FieldInput({ label, value, onChange, type = 'text', required = false, min }: { label: string; value: unknown; onChange: (value: string) => void; type?: string; required?: boolean; min?: number }) {
  if (type === 'date' || type === 'datetime-local') return <Label title={label}><DateTimePicker value={textOf(value)} onChange={onChange} includeTime={type === 'datetime-local'} required={required} /></Label>
  return <Label title={label}><input className={field} type={type} value={textOf(value)} onChange={e => onChange(e.target.value)} required={required} min={min} /></Label>
}

function FieldArea({ label, value, onChange }: { label: string; value: unknown; onChange: (value: string) => void }) {
  return <Label title={label}><textarea className={field} rows={3} value={textOf(value)} onChange={e => onChange(e.target.value)} /></Label>
}

function PricingServices({ item }: { item?: Item }) {
  const [rows, setRows] = useState(() => {
    const en = Array.isArray(item?.featuresEn) ? item.featuresEn : []
    const fr = Array.isArray(item?.featuresFr) ? item.featuresFr : []
    return Array.from({ length: Math.max(en.length, fr.length) }, (_, index) => ({
      id: index, en: textOf(en[index]), fr: textOf(fr[index]),
    }))
  })
  return <fieldset className="grid min-w-0 gap-3">
    <legend className="mb-2 font-bold">Services</legend>
    {rows.map(row => <div key={row.id} className="grid min-w-0 items-end gap-2 border border-line p-3 md:grid-cols-[1fr_1fr_auto]">
      <Label title="English"><input className={field} name="featuresEn" lang="en" required pattern=".*\S.*" maxLength={300} defaultValue={row.en} /></Label>
      <Label title="French"><input className={field} name="featuresFr" lang="fr" required pattern=".*\S.*" maxLength={300} defaultValue={row.fr} /></Label>
      <button type="button" className={secondary} onClick={() => setRows(rows.filter(entry => entry.id !== row.id))}>Remove service</button>
    </div>)}
    <button type="button" className={secondary + ' justify-self-start'} disabled={rows.length >= 30}
      onClick={() => setRows([...rows, { id: (rows.at(-1)?.id ?? -1) + 1, en: '', fr: '' }])}>Add service</button>
  </fieldset>
}

function StructuredField({ kind, value, onChange, criteria }: { kind: string; value: unknown; onChange: (value: unknown) => void; criteria?: ReferenceCriteria }) {
  const rows = recordsOf(value)
  const updateRows = (next: Item[]) => onChange(next)
  if (kind === 'audio-resources') return <AudioResourcesField value={value} onChange={onChange} />
   if (kind === 'levels') return <fieldset className="grid gap-2"><legend className="text-sm">Select levels (leave all unchecked for every level)</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{levels.map(levelName => <label key={levelName} className="flex min-h-11 items-center gap-2 border border-control-line bg-raised px-3 text-sm"><input className="size-4 rounded-none accent-[var(--color-highlight)]" type="checkbox" checked={Array.isArray(value) && value.includes(levelName)} onChange={e => onChange(e.target.checked ? [...(Array.isArray(value) ? value : []), levelName] : (Array.isArray(value) ? value : []).filter(entry => entry !== levelName))} />{levelName}</label>)}</div></fieldset>
  if (kind === 'paper-list' || kind === 'student-list') return <ReferenceListField kind={kind} value={value} onChange={onChange} criteria={criteria} />
  if (kind === 'oral-exam') {
    const exam = isItem(value) ? value : {}
    const tasks = recordsOf(exam.tasks)
    const updateExam = (key: string, next: unknown) => onChange({ ...exam, [key]: next })
    return <fieldset className="grid gap-3 border border-line p-3"><legend className="px-1 text-sm font-bold">Oral exam appointment</legend>
      {criteria?.program === 'TCF Canada' && !tasks.length && !exam.meetingLink && !exam.totalDurationMinutes &&
        <button type="button" className={secondary + ' justify-self-start'} onClick={() => onChange({
          ...exam, meetingLink: 'https://meet.google.com/test-placeholder', totalDurationMinutes: 12,
          tasks: [
            { durationMinutes: 2, instructions: 'Présentez-vous et décrivez une activité que vous pratiquez régulièrement.' },
            { durationMinutes: 6, instructions: 'Vous souhaitez louer un vélo pour le week-end. Après deux minutes de préparation, interrogez le loueur sur les tarifs, le matériel et les conditions de location.' },
            { durationMinutes: 4, instructions: 'Faut-il limiter la circulation automobile en centre-ville ? Défendez votre opinion avec des exemples.' },
          ],
        })}>Load TCF speaking practice (test link)</button>}
      {exam.meetingLink === 'https://meet.google.com/test-placeholder' && <p role="status">Test placeholder only. Replace it with a real Google Meet link before scheduling.</p>}
      <FieldInput label="Google Meet link" value={exam.meetingLink} onChange={next => updateExam('meetingLink', next)} type="url" />
      <FieldInput label="Scheduled at" value={exam.scheduledAt} onChange={next => updateExam('scheduledAt', next)} type="datetime-local" />
      <FieldInput label="Total duration (minutes)" value={exam.totalDurationMinutes} onChange={next => updateExam('totalDurationMinutes', next)} type="number" />
      <div className="grid gap-3"><h4 className="font-bold">Tasks</h4>{tasks.map((task, index) => <div key={index} className="grid gap-2 border border-line p-3 sm:grid-cols-[1fr_180px_auto]">
        <FieldArea label={`Task ${index + 1} instructions`} value={task.instructions} onChange={next => updateExam('tasks', tasks.map((row, i) => i === index ? { ...row, instructions: next } : row))} />
        <FieldInput label="Duration (minutes)" value={task.durationMinutes} onChange={next => updateExam('tasks', tasks.map((row, i) => i === index ? { ...row, durationMinutes: next } : row))} type="number" />
        <button type="button" className={secondary} onClick={() => updateExam('tasks', tasks.filter((_, i) => i !== index))}>Remove</button>
      </div>)}<button type="button" className={secondary} onClick={() => updateExam('tasks', [...tasks, { instructions: '', durationMinutes: '' }])}>Add oral task</button></div>
    </fieldset>
  }
  if (kind === 'modules') return <div className="grid gap-3"><h4 className="text-sm font-bold">Syllabus modules</h4>{rows.map((row, index) => <div key={index} className="grid gap-2 border border-line p-3 sm:grid-cols-[1fr_1fr_120px_auto]">
    <FieldInput label={`Module ${index + 1} title`} value={row.title} onChange={next => updateRows(rows.map((item, i) => i === index ? { ...item, title: next } : item))} required />
    <FieldInput label="Description" value={row.description} onChange={next => updateRows(rows.map((item, i) => i === index ? { ...item, description: next } : item))} />
    <FieldInput label="Order" value={row.order ?? index} onChange={next => updateRows(rows.map((item, i) => i === index ? { ...item, order: next } : item))} type="number" />
    <button type="button" className={secondary} onClick={() => updateRows(rows.filter((_, i) => i !== index))}>Remove</button>
  </div>)}<button type="button" className={secondary} onClick={() => updateRows([...rows, { title: '', description: '', order: rows.length }])}>Add module</button></div>
  if (kind === 'tests') return <div className="grid gap-3"><h4 className="text-sm font-bold">Test configuration</h4>{rows.map((test, testIndex) => {
    const subjects = recordsOf(test.subjects)
    const updateTest = (key: string, next: unknown) => updateRows(rows.map((row, i) => i === testIndex ? { ...row, [key]: next } : row))
    return <fieldset key={testIndex} className="grid gap-3 border border-line p-3"><legend className="px-1 font-bold">Test {testIndex + 1}</legend>
      <div className="grid gap-2 sm:grid-cols-3"><Label title="Test number"><select className={field} value={textOf(test.testNumber ?? testIndex + 1)} onChange={e => updateTest('testNumber', e.target.value)}><option value="1">Test 1</option><option value="2">Test 2</option></select></Label><FieldInput label="Maximum score" value={test.maximumScore ?? 100} onChange={next => updateTest('maximumScore', next)} type="number" required /><FieldInput label="Duration (minutes)" value={test.durationMinutes} onChange={next => updateTest('durationMinutes', next)} type="number" /></div>
      <div className="grid gap-2">{subjects.map((subjectRow, subjectIndex) => <div key={subjectIndex} className="grid gap-2 border border-line p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto]">
        <Label title="Subject"><select className={field} value={textOf(subjectRow.code)} onChange={e => updateTest('subjects', subjects.map((row, i) => i === subjectIndex ? { ...row, code: e.target.value } : row))}>{['GRAMMAIRE', 'EE', 'EO', 'CE', 'CO'].map(code => <option key={code}>{code}</option>)}</select></Label>
        <FieldInput label="Name" value={subjectRow.name} onChange={next => updateTest('subjects', subjects.map((row, i) => i === subjectIndex ? { ...row, name: next } : row))} required />
        <FieldInput label="Maximum score" value={subjectRow.maximumScore ?? 25} onChange={next => updateTest('subjects', subjects.map((row, i) => i === subjectIndex ? { ...row, maximumScore: next } : row))} type="number" required />
        <Label title="Grading type"><select className={field} value={textOf(subjectRow.gradingType ?? 'manual')} onChange={e => updateTest('subjects', subjects.map((row, i) => i === subjectIndex ? { ...row, gradingType: e.target.value } : row))}>{['automatic', 'manual', 'automatic_or_manual'].map(type => <option key={type} value={type}>{human(type)}</option>)}</select></Label>
        <FieldInput label="Duration (minutes)" value={subjectRow.durationMinutes} onChange={next => updateTest('subjects', subjects.map((row, i) => i === subjectIndex ? { ...row, durationMinutes: next } : row))} type="number" />
        <button type="button" className={secondary} onClick={() => updateTest('subjects', subjects.filter((_, i) => i !== subjectIndex))}>Remove</button>
      </div>)}
      <div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={() => updateTest('subjects', [...subjects, { code: 'GRAMMAIRE', name: '', maximumScore: 25, gradingType: 'manual' }])}>Add subject</button><button type="button" className={secondary} onClick={() => updateRows(rows.filter((_, i) => i !== testIndex))}>Remove test</button></div></div>
    </fieldset>
  })}<button type="button" className={secondary} onClick={() => updateRows([...rows, { testNumber: rows.some(row => row.testNumber === 1 || row.testNumber === '1') ? 2 : 1, maximumScore: 100, subjects: [] }])}>Add test</button></div>
  if (kind === 'result-subjects') return <div className="grid gap-2">{rows.map((row, index) => <div key={index} className="grid gap-2 border border-line p-3 sm:grid-cols-[1fr_1fr_1fr]">
    <FieldInput label="Subject code" value={row.code} onChange={next => updateRows(rows.map((item, i) => i === index ? { ...item, code: next } : item))} required />
    <FieldInput label="Score" value={row.score} onChange={next => updateRows(rows.map((item, i) => i === index ? { ...item, score: next } : item))} type="number" required />
    <p className="self-end pb-3 text-sm text-muted">Status will be set to Confirmed</p>
  </div>)}<button type="button" className={secondary} onClick={() => updateRows([...rows, { code: 'EE', score: '' }])}>Add subject score</button></div>
  if (kind === 'exercises') return <div className="grid gap-3"><h4 className="text-sm font-bold">Exercises</h4>{rows.map((exercise, exerciseIndex) => {
    const questions = recordsOf(exercise.questions)
    const updateExercise = (key: string, next: unknown) => updateRows(rows.map((row, i) => i === exerciseIndex ? { ...row, [key]: next } : row))
    return <fieldset key={exerciseIndex} className="grid gap-3 border border-line p-3"><legend className="px-1 font-bold">Exercise {exerciseIndex + 1}</legend>
      <div className="grid gap-2 sm:grid-cols-2"><FieldInput label="Name" value={exercise.name} onChange={next => updateExercise('name', next)} /><FieldInput label="Title" value={exercise.title} onChange={next => updateExercise('title', next)} /><FieldInput label="Content heading" value={exercise.contentHeading} onChange={next => updateExercise('contentHeading', next)} /><FieldInput label="Duration (minutes)" value={exercise.durationMinutes} onChange={next => updateExercise('durationMinutes', next)} type="number" /><FieldArea label="Instructions" value={exercise.instructions} onChange={next => updateExercise('instructions', next)} /><FieldArea label="Marking notes (admin only)" value={exercise.adminReference} onChange={next => updateExercise('adminReference', next)} /><FieldArea label="Exercise content" value={exercise.content} onChange={next => updateExercise('content', next)} /></div>
      <div className="grid gap-3"><h5 className="font-bold">Questions</h5>{questions.map((question, questionIndex) => {
        const options = recordsOf(question.options)
        const choice = question.type === 'single_choice' || question.type === 'multiple_choice'
        const updateQuestion = (key: string, next: unknown) => updateExercise('questions', questions.map((row, i) => i === questionIndex ? { ...row, [key]: next } : row))
        const answerIds = Array.isArray(question.correctAnswer) ? question.correctAnswer.map(textOf) : question.correctAnswer ? [textOf(question.correctAnswer)] : []
        return <fieldset key={questionIndex} className="grid gap-2 border border-line p-3"><legend className="px-1">Question {questionIndex + 1}</legend>
          <div className="grid gap-2 sm:grid-cols-2"><FieldArea label="Prompt" value={question.prompt} onChange={next => updateQuestion('prompt', next)} /><Label title="Question type"><select className={field} value={textOf(question.type ?? 'short_text')} onChange={e => { const type = e.target.value; updateExercise('questions', questions.map((row, i) => { if (i !== questionIndex) return row; const answer = type === 'multiple_choice' ? (Array.isArray(row.correctAnswer) ? row.correctAnswer : row.correctAnswer ? [row.correctAnswer] : []) : type === 'single_choice' ? (Array.isArray(row.correctAnswer) ? row.correctAnswer[0] ?? '' : row.correctAnswer) : ''; return { ...row, type, correctAnswer: answer } })) }}>{['single_choice', 'multiple_choice', 'short_text', 'long_text'].map(type => <option key={type} value={type}>{human(type)}</option>)}</select></Label><FieldInput label="Points" value={question.points ?? 1} onChange={next => updateQuestion('points', next)} type="number" /><FieldInput label="Resource key (optional)" value={question.resourceKey} onChange={next => updateQuestion('resourceKey', next)} /></div>
          {choice && <div className="grid gap-2"><h6 className="text-sm font-bold">Answer options</h6>{options.map((option, optionIndex) => <div key={optionIndex} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]"><FieldInput label="Option ID" value={option.optionId} onChange={next => updateQuestion('options', options.map((row, i) => i === optionIndex ? { ...row, optionId: next } : row))} required /><FieldInput label="Option text" value={option.text} onChange={next => updateQuestion('options', options.map((row, i) => i === optionIndex ? { ...row, text: next } : row))} required /><button type="button" className={secondary} onClick={() => { const nextOptions = options.filter((_, i) => i !== optionIndex); updateQuestion('options', nextOptions); updateQuestion('correctAnswer', answerIds.filter(id => nextOptions.some(row => row.optionId !== option.optionId && row.optionId === id))) }}>Remove</button></div>)}
            <button type="button" className={secondary} onClick={() => updateQuestion('options', [...options, { optionId: String.fromCharCode(65 + options.length), text: '' }])}>Add option</button>
             <fieldset className="grid gap-1"><legend className="text-sm">Correct answer{question.type === 'multiple_choice' ? 's' : ''}</legend>{options.map(option => <label key={textOf(option.optionId)} className="flex min-h-10 items-center gap-2 text-sm"><input className={question.type === 'multiple_choice' ? 'size-4 rounded-none accent-[var(--color-highlight)]' : ''} type={question.type === 'multiple_choice' ? 'checkbox' : 'radio'} name={`answer-${exerciseIndex}-${questionIndex}`} checked={answerIds.includes(textOf(option.optionId))} onChange={e => updateQuestion('correctAnswer', question.type === 'multiple_choice' ? (e.target.checked ? [...answerIds, textOf(option.optionId)] : answerIds.filter(id => id !== option.optionId)) : textOf(option.optionId))} />{textOf(option.optionId)} — {textOf(option.text) || 'Option text not entered'}</label>)}</fieldset>
          </div>}
          <button type="button" className={`${secondary} justify-self-start`} onClick={() => updateExercise('questions', questions.filter((_, i) => i !== questionIndex))}>Remove question</button>
        </fieldset>
      })}<button type="button" className={secondary} onClick={() => updateExercise('questions', [...questions, { questionNumber: questions.length + 1, prompt: '', type: 'short_text', options: [], points: 1 }])}>Add question</button></div>
      <button type="button" className={`${secondary} justify-self-start`} onClick={() => updateRows(rows.filter((_, i) => i !== exerciseIndex))}>Remove exercise</button>
    </fieldset>
  })}<button type="button" className={secondary} onClick={() => updateRows([...rows, { exerciseNumber: rows.length + 1, questions: [], resourceKeys: [] }])}>Add exercise</button></div>
  return null
}

function AudioResourcesField({ value, onChange }: { value: unknown; onChange: (value: unknown) => void }) {
  const resources = recordsOf(value)
  const update = (index: number, patch: Item) => onChange(resources.map((resource, i) => i === index ? { ...resource, ...patch } : resource))
  const remove = (index: number) => onChange(resources.filter((_, i) => i !== index))
  return <section className="grid gap-3 border border-line p-3">
    <p className="text-sm text-muted">Optional audio for Listening papers. External URLs must be reachable by students.</p>
    {resources.map((resource, index) => {
      const source = resource.source === 'upload' ? 'upload' : 'external_url'
      const persistedUpload = Boolean(resource._id && resource._originalSource === 'upload')
      const selectedFile = typeof File !== 'undefined' && resource.file instanceof File ? resource.file : undefined
      return <fieldset key={textOf(resource._id) || textOf(resource._clientId) || index} className="grid gap-2 border border-line p-3">
        <legend className="px-1 text-sm font-bold">Recording {index + 1}</legend>
        <FieldInput label="Title" value={resource.title} onChange={next => update(index, { title: next })} required />
        <Label title="Source"><select className={field} value={source} onChange={event => update(index, { source: event.target.value })}>
          <option value="external_url">External audio URL</option>
          <option value="upload">Upload audio file</option>
        </select></Label>
        {source === 'external_url' ? <>
          <FieldInput label="Audio URL (HTTP or HTTPS)" value={resource.url} onChange={next => update(index, { url: next })} type="url" required />
          <Label title="Audio MIME type"><select className={field} value={textOf(resource.mimeType || 'audio/mpeg')} onChange={event => update(index, { mimeType: event.target.value })} required>
            {['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm'].map(type => <option key={type}>{type}</option>)}
          </select></Label>
        </> : <>
          {resource.originalFilename && <p className="text-sm text-muted">Current file: {textOf(resource.originalFilename)}</p>}
          <Label title="Audio file"><input
            key={`${textOf(resource._id) || textOf(resource._clientId) || index}:${selectedFile?.name ?? ''}`}
            className={field}
            type="file"
            accept=".mp3,.wav,.m4a,.aac,.ogg,.webm,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/webm"
            required={!persistedUpload && !selectedFile}
            onChange={event => update(index, { file: event.currentTarget.files?.[0] })}
          /></Label>
          {selectedFile && <p className="text-sm text-muted">Selected: {selectedFile.name}</p>}
        </>}
        <div className="grid gap-2 sm:grid-cols-2">
          <FieldInput label="Duration in seconds (optional)" value={resource.durationSeconds} onChange={next => update(index, { durationSeconds: next })} type="number" min={1} />
          <FieldInput label="Display order (0 is first)" value={resource.order ?? index} onChange={next => update(index, { order: next })} type="number" min={0} required />
        </div>
        <button type="button" className={`${secondary} justify-self-start`} onClick={() => remove(index)}>Remove recording</button>
      </fieldset>
    })}
    <button type="button" className={secondary} onClick={() => onChange([...resources, {
      _clientId: crypto.randomUUID(),
      title: '',
      source: 'external_url',
      url: '',
      mimeType: 'audio/mpeg',
      durationSeconds: '',
      order: resources.length,
      _originalSource: ''
    }])}>Add audio recording</button>
  </section>
}

function serializeStructured(kind: string, value: unknown): unknown {
  const rows = recordsOf(value)
  if (kind === 'audio-resources') return []
  if (kind === 'levels') return Array.isArray(value) ? value : []
  if (kind === 'paper-list' || kind === 'student-list') return Array.isArray(value) ? value.map(textOf).filter(Boolean) : []
  if (kind === 'modules') return rows.map((row, index) => ({ title: textOf(row.title), ...(textOf(row.description) ? { description: textOf(row.description) } : {}), order: Number(row.order ?? index) }))
  if (kind === 'tests') return rows.map(test => ({ testNumber: Number(test.testNumber), maximumScore: Number(test.maximumScore || 100), ...(textOf(test.durationMinutes) ? { durationMinutes: Number(test.durationMinutes) } : {}), subjects: recordsOf(test.subjects).map(subjectRow => ({ code: textOf(subjectRow.code), name: textOf(subjectRow.name), maximumScore: Number(subjectRow.maximumScore || 25), gradingType: textOf(subjectRow.gradingType || 'manual'), ...(textOf(subjectRow.durationMinutes) ? { durationMinutes: Number(subjectRow.durationMinutes) } : {}) })) }))
  if (kind === 'result-subjects') return rows.map(row => ({ code: textOf(row.code), score: Number(row.score), status: 'confirmed' }))
  if (kind === 'oral-exam') {
    if (!isItem(value)) return undefined
    const tasks = recordsOf(value.tasks).filter(task => textOf(task.instructions)).map(task => ({ instructions: textOf(task.instructions), durationMinutes: Number(task.durationMinutes) }))
    const scheduledAt = textOf(value.scheduledAt)
    return Object.keys(value).length ? { meetingLink: textOf(value.meetingLink), ...(scheduledAt ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}), totalDurationMinutes: Number(value.totalDurationMinutes), tasks } : undefined
  }
  if (kind === 'exercises') return rows.map(exercise => ({
    exerciseNumber: Number(exercise.exerciseNumber),
    ...(textOf(exercise.name) ? { name: textOf(exercise.name) } : {}),
    ...(textOf(exercise.title) ? { title: textOf(exercise.title) } : {}),
    ...(textOf(exercise.contentHeading) ? { contentHeading: textOf(exercise.contentHeading) } : {}),
    ...(textOf(exercise.adminReference) ? { adminReference: textOf(exercise.adminReference) } : {}),
    ...(textOf(exercise.content) ? { content: textOf(exercise.content) } : {}),
    ...(textOf(exercise.instructions) ? { instructions: textOf(exercise.instructions) } : {}),
    ...(textOf(exercise.durationMinutes) ? { durationMinutes: Number(exercise.durationMinutes) } : {}),
    resourceKeys: Array.isArray(exercise.resourceKeys) ? exercise.resourceKeys.filter((entry): entry is string => typeof entry === 'string' && Boolean(entry)) : [],
    questions: recordsOf(exercise.questions).map(question => ({
      questionNumber: Number(question.questionNumber),
      prompt: textOf(question.prompt),
      type: textOf(question.type || 'short_text'),
      options: recordsOf(question.options).map(option => ({ optionId: textOf(option.optionId), text: textOf(option.text) })),
      ...(question.correctAnswer !== undefined && question.correctAnswer !== '' ? { correctAnswer: question.correctAnswer } : {}),
      points: Number(question.points ?? 1),
      ...(textOf(question.audioResourceId) ? { audioResourceId: textOf(question.audioResourceId) } : {}),
      ...(textOf(question.resourceKey) ? { resourceKey: textOf(question.resourceKey) } : {}),
    })),
  }))
  return value
}

export function Editor({ action, path, item, close, done }: { action: Action; path: string; item?: Item; close: () => void; done: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const creatingPaper = action === createActions.papers
  const fr = useLanguage() === 'fr'
  const [generating, setGenerating] = useState(false)
  const hasRoleField = action.inputs?.some(param => param.name === 'role') ?? false
  const hasAudioResources = action.inputs?.some(param => param.kind === 'audio-resources') ?? false
  const [createdRecord, setCreatedRecord] = useState<Item | null>(null)
  const [generatedCodes, setGeneratedCodes] = useState<AccessCodeEntry[]>()
  const [newCodesCount, setNewCodesCount] = useState(0)
  const [savedAudioResources, setSavedAudioResources] = useState<Item[]>(() => recordsOf(item?.resources))
  const [pickerValues, setPickerValues] = useState<Record<string, string>>(() => Object.fromEntries((action.inputs ?? []).filter(param => ['date', 'datetime-local'].includes(param.kind ?? '')).map(param => [param.name, textOf(item?.[param.name])])) )
  const [formContext, setFormContext] = useState<Record<string, string>>(() => ({
    role: textOf(item?.role) || 'student',
    subject: textOf(item?.subject),
    currentLevel: textOf(item?.currentLevel),
    program: textOf(item?.program) || action.inputs?.find(param => param.name === 'program')?.options?.[0] || '',
    testNumber: textOf(item?.testNumber),
  }))
  const [structured, setStructured] = useState<Record<string, unknown>>(() => Object.fromEntries((action.inputs ?? []).filter(param => structuredKinds.has(param.kind ?? '')).map(param => [param.name, defaultStructured(param.kind ?? '', item?.[param.name])])))
  function referenceCriteria(name: string, kind: ReferenceKind): ReferenceCriteria | undefined {
    if (kind === 'batch-reference' && name === 'currentBatch') {
      const level = hasRoleField ? formContext.currentLevel : item?.requestedLevel
      return typeof level === 'string' && level ? { level } : undefined
    }
    if (kind === 'template-reference' && formContext.program) return { program: formContext.program, testNumber: Number(formContext.testNumber) || undefined }
    if (kind === 'paper-reference' || kind === 'student-reference') {
      const program = kind === 'student-reference' ? textOf(item?.program) : formContext.program
      if (!program) return undefined
      const testNumber = Number(formContext.testNumber)
      return kind === 'paper-reference'
        ? { program, ...(Number.isInteger(testNumber) && testNumber > 0 ? { testNumber } : {}) }
        : { program }
    }
    return undefined
  }
  async function saveAudioResources(paperPath: string, value: unknown) {
    let drafts = recordsOf(value)
    let saved = [...savedAudioResources]
    const draftIds = new Set(drafts.map(resource => textOf(resource._id)).filter(Boolean))
    for (const resource of [...saved]) {
      const id = textOf(resource._id)
      if (!id || draftIds.has(id)) continue
      await api(`${paperPath}/audio-resources/${id}`, 'DELETE')
      saved = saved.filter(item => textOf(item._id) !== id)
      setSavedAudioResources(saved)
    }

    for (let index = 0; index < drafts.length; index += 1) {
      const draft = drafts[index]
      const id = textOf(draft._id)
      const existing = saved.find(resource => textOf(resource._id) === id)
      const source = draft.source === 'upload' ? 'upload' : 'external_url'
      const title = textOf(draft.title).trim()
      const url = textOf(draft.url).trim()
      const mimeType = textOf(draft.mimeType || 'audio/mpeg')
      const order = Number(draft.order ?? index)
      const durationText = textOf(draft.durationSeconds)
      const durationSeconds = durationText ? Number(durationText) : undefined
      const file = typeof File !== 'undefined' && draft.file instanceof File ? draft.file : undefined
      if (source === 'upload' && !file && (!existing || existing.source !== 'upload')) {
        throw new Error(`Select an audio file for recording ${index + 1}.`)
      }
      const changed = !existing || Boolean(file) || existing.source !== source ||
        textOf(existing.title) !== title || Number(existing.order ?? 0) !== order ||
        textOf(existing.durationSeconds) !== textOf(durationSeconds) ||
        (source === 'external_url' && (textOf(existing.url) !== url || textOf(existing.mimeType) !== mimeType))
      if (!changed) continue

      const endpoint = `${paperPath}/audio-resources${id ? `/${id}` : ''}`
      const method = id ? 'PATCH' : 'POST'
      const durationValue = durationSeconds ?? null
      let payload: Item | FormData
      if (source === 'upload' && file) {
        const formData = new FormData()
        formData.append('file', file)
        formData.append('title', title)
        formData.append('order', String(order))
        formData.append('durationSeconds', durationValue === null ? '' : String(durationValue))
        payload = formData
      } else if (source === 'external_url') {
        payload = { source, title, url, mimeType, order, durationSeconds: durationValue }
      } else {
        payload = { title, order, durationSeconds: durationValue }
      }
      const resource = await api<Item>(endpoint, method, payload)
      const normalized = { ...resource, _originalSource: textOf(resource.source), _clientId: draft._clientId }
      saved = id ? saved.map(value => textOf(value._id) === id ? normalized : value) : [...saved, normalized]
      drafts = drafts.map((value, i) => i === index ? { ...normalized, file: undefined } : value)
      setSavedAudioResources(saved)
      setStructured(current => ({ ...current, resources: drafts }))
    }

    const ordered = [...drafts].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    const orderedIds = ordered.map(resource => textOf(resource._id))
    if (orderedIds.length && orderedIds.every(Boolean)) {
      await api(`${paperPath}/audio-resources/order`, 'PATCH', { resourceIds: orderedIds })
      drafts = ordered.map((resource, order) => ({ ...resource, order }))
      saved = saved.map(resource => {
        const order = orderedIds.indexOf(textOf(resource._id))
        return order < 0 ? resource : { ...resource, order }
      })
      setSavedAudioResources(saved)
      setStructured(current => ({ ...current, resources: drafts }))
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (generating) return
    setBusy(true)
    setError('')
    try {
      const raw = new FormData(e.currentTarget)
      const data = { ...action.payload }
      for (const param of action.inputs ?? []) {
        if (param.kind === 'pricing-services') {
          // Send empty arrays too, so removing the final service clears both languages.
          for (const key of ['featuresEn', 'featuresFr']) data[key] = raw.getAll(key).map(value => String(value).trim())
          continue
        }
        const value = raw.get(param.name)
        if (param.kind === 'template-reference' && !value) throw new Error(fr ? 'Sélectionnez un modèle actif pour ce programme et ce test.' : 'Select an active template for this program and test.')
        if (structuredKinds.has(param.kind ?? '')) {
          if (param.kind === 'audio-resources') continue
          const structuredValue = structured[param.name]
          if (param.optional && Array.isArray(structuredValue) && !structuredValue.length) continue
          if (param.optional && param.kind === 'oral-exam' && (!isItem(structuredValue) || !Object.values(structuredValue).some(entry => entry !== '' && entry != null && (!Array.isArray(entry) || entry.length)))) continue
          if ((param.kind === 'student-list' || (param.kind === 'paper-list' && !param.optional)) && (!Array.isArray(structuredValue) || !structuredValue.length)) throw new Error(`Select at least one ${param.kind === 'student-list' ? 'student' : 'question paper'}.`)
          data[param.name] = serializeStructured(param.kind ?? '', structuredValue)
          continue
        }
        if (value === '' || value === null) {
          if (param.allowEmpty && value === '') data[param.name] = ''
          else if (param.nullable && value === '') data[param.name] = null
          continue
        }
        data[param.name] = param.kind === 'number' ? Number(value) : param.kind === 'datetime-local' ? new Date(String(value)).toISOString() : value
      }
      const body = action.file ? new FormData() : data
      if (body instanceof FormData) Object.entries(data).forEach(([key, value]) => {
        if (Array.isArray(value)) value.forEach(entry => body.append(key, String(entry)))
        else body.append(key, value instanceof File ? value : String(value))
      })
      if (action.accessCodes) {
        const result = await api<AccessCodeGeneration>(path + (action.suffix ?? ''), action.method, data)
        setGeneratedCodes(result.items)
        setNewCodesCount(result.generated)
        return
      }
      let paperId = item ? idOf(item) : createdRecord ? idOf(createdRecord) : ''
      if (hasAudioResources && action.method === 'POST' && paperId) {
        const update = { ...data }
        delete update.program
        delete update.testNumber
        delete update.subject
        await api(`${path}/${paperId}`, 'PATCH', update)
      } else {
        const result = await api<Item>(path + (action.suffix ?? ''), action.method, body)
        if (hasAudioResources && action.method === 'POST') {
          paperId = idOf(result)
          if (!paperId) throw new Error('Question paper was created, but its identifier was not returned.')
          setCreatedRecord(result)
        }
      }
      if (hasAudioResources && paperId) {
        await saveAudioResources(item ? path : `${path}/${paperId}`, structured.resources)
      }
      done()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const submitLabel = busy
    ? action.accessCodes ? 'Generating…' : 'Saving…'
    : action.accessCodes ? generatedCodes ? 'Refresh codes' : 'Generate codes'
      : action.confirm ? 'Confirm' : 'Save'
  return <form onSubmit={submit} className="content-arrive my-3 grid min-w-0 gap-3 border border-highlight bg-canvas p-3 sm:p-4">
    <h3 className="text-lg">{action.label}</h3>{action.confirm && <p className="text-muted">Confirm this change to the record.</p>}
    <fieldset disabled={generating} className="contents">
    {action.inputs?.map(({ name, label, kind, options, optional, maxLength }, index) => {
      if (hasRoleField && formContext.role !== 'student' && ['currentLevel', 'currentBatch'].includes(name)) return null
      if (kind === 'pricing-services') return <PricingServices key={name} item={item} />
      if (creatingPaper && ['title','instructions','durationMinutes'].includes(name)) {
        const props = { name, className: field, required: !optional, value: formContext[name] ?? '',
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            const value = event.target.value
            setFormContext(current => ({ ...current, [name]: value }))
          } }
        return <div key={name} className="grid gap-3">
          {name === 'title' && !createdRecord && ['B1','B2','TCF Canada','TEF Canada'].includes(formContext.program) && ['CE','EE'].includes(formContext.subject) &&
            <PaperGenerator key={formContext.program + formContext.subject} program={formContext.program} subject={formContext.subject}
              pending={setGenerating} replace={recordsOf(structured.exercises).length > 0}
              apply={paper => {
                setFormContext(current => ({ ...current, title: paper.title, instructions: paper.instructions, durationMinutes: String(paper.durationMinutes) }))
                setStructured(current => ({ ...current, exercises: paper.exercises }))
              }} />}
          <Label title={human(name)}>{kind === 'textarea' ? <textarea {...props} rows={3} /> : <input {...props} type={kind} />}</Label>
        </div>
      }
      const value = item?.[name]
      if (kind === 'date' || kind === 'datetime-local') return <div key={name} className="grid gap-1.5"><Label title={label ?? human(name)}><DateTimePicker name={name} value={pickerValues[name] ?? textOf(value)} onChange={next => setPickerValues(current => ({ ...current, [name]: next }))} includeTime={kind === 'datetime-local'} required={!optional} /></Label></div>
      const dateValue = typeof value === 'string' && kind === 'date' ? value.slice(0, 10) : undefined
      const initial = dateValue ?? (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean' ? String(value) : '')
      const fieldKind = kind ?? ''
      const referenceKind = isReferenceKind(fieldKind) ? fieldKind : undefined
      return <div key={name} className="grid gap-1.5">{label && structuredKinds.has(fieldKind) ? <span className="text-sm">{label}</span> : null}{structuredKinds.has(fieldKind) ? <StructuredField kind={fieldKind} value={structured[name]} onChange={next => setStructured(current => ({ ...current, [name]: next }))} criteria={fieldKind === 'oral-exam' ? { program: formContext.program } : fieldKind === 'paper-list' || fieldKind === 'student-list' ? referenceCriteria(name, fieldKind === 'paper-list' ? 'paper-reference' : 'student-reference') : undefined} /> : referenceKind ? <ReferenceSelect kind={referenceKind} name={name} label={label ?? human(name)} optional={optional} initial={initial} autoFocus={index === 0} criteria={referenceCriteria(name, referenceKind)} /> : <Label title={label ?? human(name)}>{options ? <select autoFocus={index === 0} name={name} className={field} defaultValue={options.includes(initial) ? initial : optional ? '' : options[0]} required={!optional} onChange={event => { if (['role', 'currentLevel', 'program', 'subject'].includes(name)) setFormContext(current => ({ ...current, [name]: event.target.value })) }}>{optional && <option value="">No selection</option>}{options.map(option => <option key={option} value={option}>{option}</option>)}</select> : kind === 'textarea' ? <textarea autoFocus={index === 0} name={name} className={field} defaultValue={initial} required={!optional} maxLength={maxLength} rows={3} /> : <input autoFocus={index === 0} name={name} type={kind || 'text'} step={['amount', 'score', 'price'].includes(name) ? 'any' : undefined} className={field} defaultValue={kind === 'file' || kind === 'password' ? undefined : initial} minLength={kind === 'password' ? 12 : undefined} required={!optional} onChange={event => { if (name === 'testNumber') setFormContext(current => ({ ...current, testNumber: event.target.value })) }} />}</Label>}</div>
    })}
    </fieldset>
    {generatedCodes && <section className="grid gap-3 border border-line p-3" aria-label="Generated student access codes">
      <p className="font-bold">Codes for {generatedCodes.length} students · {newCodesCount} newly generated</p>
      <p className="text-sm text-muted">Share each code only with the matching student.</p>
      {generatedCodes.length ? generatedCodes.map((entry, index) => {
        const studentName = [entry.student?.firstName, entry.student?.lastName].filter(Boolean).join(' ')
        return <article key={`${entry.student?.email ?? 'student'}-${index}`} className="grid gap-1 border border-line bg-raised p-3">
          <p className="font-bold">{studentName || entry.student?.email || 'Student'}</p>
          {studentName && entry.student?.email && <p className="text-sm text-muted">{entry.student.email}</p>}
          <code className="break-all font-mono">{entry.code}</code>
          <p className="text-xs text-muted">Status: {human(entry.status)}</p>
        </article>
      }) : <p className="text-sm text-muted">No assigned students have access codes.</p>}
    </section>}
    <Notice error={error} /><div className="flex flex-wrap gap-2"><button className={primary} disabled={busy || generating}>{submitLabel}</button><button type="button" className={secondary} disabled={busy} onClick={close}>{action.accessCodes ? 'Close' : 'Cancel'}</button></div>
  </form>
}

