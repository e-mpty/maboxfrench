import { useId, useState } from 'react'
import { useLanguage } from '../localization'
import { Icon, Loading, Notice, field, panel, secondary } from '../ui'
import { RecordSummary } from './RecordSummary'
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
  const placeholder = template ? (fr ? 'Rechercher un modèle' : 'Search templates') : (fr ? 'Rechercher un sujet' : 'Search papers')
  const available = new Set(options.map(o => o.value))
  const rows = records.filter(r => r.status === (template ? 'active' : 'published')).map(r => {
    const id = idOf(r)
    const tests = rowsOf(r.tests)
    const skills = [...new Set(tests.flatMap(t => rowsOf(t.subjects).map(s => String(s.code))))]
    const heading = String(template ? r.program : r.title)
    const detail = template ? [...tests.map(t => 'Test ' + String(t.testNumber)), ...skills].join(' · ')
      : [r.program, 'Test ' + String(r.testNumber), String(r.durationMinutes) + ' min'].join(' · ')
    return { id, item: r, heading, detail, badge: template ? 'v' + String(r.version) : String(r.subject), compatible: available.has(id), checked: selected.includes(id) }
  }).filter(r => normalize(r.heading + ' ' + r.detail + ' ' + r.badge).includes(normalize(query.trim())))
    .sort((a,b) => Number(b.compatible) - Number(a.compatible))
  const scope = [criteria?.program, criteria?.testNumber && 'Test ' + criteria.testNumber].filter(Boolean).join(' · ')
  return <section className="grid min-w-0 gap-2">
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
      {!!rows.length && <ul className={panel + ' min-w-0 max-h-80 divide-y divide-line overflow-y-auto'} aria-labelledby={headingId}>
        {rows.map(row => <li key={row.id} className={'relative flex min-w-0 items-center gap-3 p-3 sm:px-4 focus-within:bg-raised/40 ' +
          (!row.compatible ? 'text-muted' : row.checked ? 'bg-highlight/10' : 'hover:bg-raised/40')}>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
            <RecordSummary section={template ? 'templates' : 'papers'} item={row.item} icon={template ? 'file-copy-line' : 'file-list-3-line'} />
            {!row.compatible && <span className="text-xs text-muted">{fr ? 'Autre programme ou test' : 'Different program or test'}</span>}
          </div>
          <input type={template ? 'radio' : 'checkbox'} name={template ? '_templateChoice' : undefined}
            aria-label={[row.heading, row.detail, row.badge].join(' · ')}
            className="peer absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            disabled={!row.compatible} checked={row.checked} onChange={() => choose(row.id)} />
          <span aria-hidden="true" className="pointer-events-none grid size-6 shrink-0 place-items-center border border-control-line bg-raised text-highlight peer-checked:border-highlight peer-focus-visible:outline-2 peer-focus-visible:outline-highlight peer-disabled:opacity-40">
            {row.checked && <Icon name="check-line" />}
          </span>
        </li>)}
      </ul>}
    </>}
  </section>
}
