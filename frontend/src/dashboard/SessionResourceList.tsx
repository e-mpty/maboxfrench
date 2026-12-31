import { useId, useState } from 'react'
import { useLanguage } from '../localization'
import { Icon, Loading, Notice, field, secondary } from '../ui'
import { idOf, rowsOf, type Item } from './shared'

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function SessionResourceList({ template = false, records, options, loading, error, criteria, selected, choose }: {
  template?: boolean; records: Item[]; options: { value: string }[]; loading: boolean; error?: string
  criteria?: { program?: string; testNumber?: number }; selected: string[]; choose: (id: string) => void
}) {
  const fr = useLanguage() === 'fr'
  const [query, search] = useState('')
  const headingId = useId()
  const title = template ? (fr ? 'Modèles' : 'Templates') : (fr ? 'Sujets' : 'Question papers')
  const status = template ? (fr ? 'Actif' : 'Active') : (fr ? 'Publié' : 'Published')
  const placeholder = template ? (fr ? 'Rechercher un modèle' : 'Search templates') : (fr ? 'Rechercher un sujet' : 'Search papers')
  const available = new Set(options.map(o => o.value))
  const rows = records.filter(r => r.status === (template ? 'active' : 'published')).map(r => {
    const id = idOf(r)
    const tests = rowsOf(r.tests)
    const skills = [...new Set(tests.flatMap(t => rowsOf(t.subjects).map(s => String(s.code))))]
    const heading = String(template ? r.program : r.title)
    const detail = template ? [...tests.map(t => 'Test ' + String(t.testNumber)), ...skills].join(' · ')
      : [r.program, 'Test ' + String(r.testNumber), String(r.durationMinutes) + ' min'].join(' · ')
    return { id, heading, detail, badge: template ? 'v' + String(r.version) : String(r.subject), compatible: available.has(id), checked: selected.includes(id) }
  }).filter(r => normalize(r.heading + ' ' + r.detail + ' ' + r.badge).includes(normalize(query.trim())))
    .sort((a,b) => Number(b.compatible) - Number(a.compatible))
  const scope = [criteria?.program, criteria?.testNumber && 'Test ' + criteria.testNumber].filter(Boolean).join(' · ')
  return <section className="grid min-w-0 gap-3 rounded-lg border border-line bg-panel p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 id={headingId} className="flex items-center gap-2 font-bold"><Icon name={template ? 'layout-grid-line' : 'file-list-3-line'} />{title}</h4>
      <span className="text-sm text-muted" aria-live="polite">{selected.length} {fr ? 'sélectionné(s)' : 'selected'} · {available.size} {fr ? 'disponible(s)' : 'available'}</span>
    </div>
    <div className="relative min-w-0">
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
      {!!rows.length && <ul className="m-0 grid max-h-72 min-w-0 list-none gap-2 overflow-y-auto p-0" aria-labelledby={headingId}>
        {rows.map(row => <li key={row.id} className="min-w-0">
          <label className={'flex min-h-16 items-center gap-3 rounded-md border px-3 py-2.5 focus-within:ring-2 focus-within:ring-highlight ' +
            (!row.compatible ? 'border-line text-muted' : row.checked ? 'cursor-pointer border-highlight bg-highlight/10' : 'cursor-pointer border-control-line bg-raised hover:border-highlight')}>
            <span className="grid size-10 shrink-0 place-items-center rounded-md border border-line bg-panel text-sm font-bold">{row.badge}</span>
            <span className="grid min-w-0 flex-1 gap-1 text-sm">
              <strong className="break-words">{row.heading}</strong>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="rounded-full border border-line bg-panel px-2 py-0.5">{status}</span>
                <span>{row.detail}</span>
              </span>
              {!row.compatible && <span className="text-xs">{fr ? 'Autre programme ou test' : 'Different program or test'}</span>}
            </span>
            <input type={template ? 'radio' : 'checkbox'} name={template ? '_templateChoice' : undefined}
              className="size-5 shrink-0 accent-[var(--color-highlight)]" disabled={!row.compatible} checked={row.checked} onChange={() => choose(row.id)} />
          </label>
        </li>)}
      </ul>}
    </>}
  </section>
}
