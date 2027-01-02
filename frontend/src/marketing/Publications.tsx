import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLanguage, tr } from '../localization'
import { field, panel, primary, secondary, Notice } from '../ui'
import { wall, utc } from './time'
import Analytics from './Analytics'
import type { Data, Post, Job } from './types'
import { PostPreview } from './Editor'
import { Thumbnail } from './Assets'
const path = '/admin/marketing-'
const states: Record<string, string[]> = {
  draft: ['Draft', 'Brouillon'],
  pending: ['Awaiting approval', 'En attente'],
  approved: ['Approved', 'Approuvé'],
  scheduled: ['Scheduled', 'Planifié'],
  publishing: ['Publishing', 'En cours'],
  published: ['Published', 'Publié'],
  partial: ['Partially published', 'Publication partielle'],
  failed: ['Failed', 'Échec'],
  rejected: ['Rejected', 'Refusé'],
  canceled: ['Canceled', 'Annulé'],
  archived: ['Archived', 'Archivé'],
  queued: ['Queued', 'En file'],
  running: ['Sending', 'Envoi en cours'],
}
type Props = { page: string; data: Data; run: (path: string, body: unknown) => Promise<void>; busy: boolean }
const words = (fr: boolean) => (en: string, french: string) => (fr ? french : en)
const badge = (s: string) =>
  'text-xs font-bold uppercase tracking-wide ' +
  (['failed', 'rejected'].includes(s) ? 'text-danger' : s === 'published' ? 'text-success' : 'text-highlight')
const actionNames: Record<string, string[]> = {
  approve: ['Approve', 'Approuver'],
  pending: ['Request review', 'Demander une vérification'],
  reject: ['Reject', 'Refuser'],
  draft: ['Return to draft', 'Remettre en brouillon'],
  publish: ['Publish now', 'Publier maintenant'],
  schedule: ['Schedule', 'Planifier'],
  cancel: ['Cancel schedule', 'Annuler la planification'],
  reschedule: ['Reschedule', 'Replanifier'],
  archive: ['Archive', 'Archiver'],
  duplicate: ['Duplicate', 'Dupliquer'],
  delete: ['Delete', 'Supprimer'],
  retry: ['Retry', 'Réessayer'],
  reconcile: ['Verify remote post', 'Vérifier la publication distante'],
}
function Review({ post: p, data, busy, run }: Props & { post: Post }) {
  const fr = useLanguage() === 'fr',
    t = words(fr),
    zone = data.settings.timezone
  const [times, setTimes] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const editable = ['draft', 'pending', 'approved', 'rejected', 'canceled'].includes(p.status)
  const canSend = p.status === 'approved' || (!p.ai && p.status === 'draft')
  const canMove = p.status === 'scheduled' && p.jobs.every((j) => j.state === 'queued' && !j.attempts)
  const failures: Record<string, string> = {
    denied: t(
      'Meta rejected this request. Review content and permissions.',
      'Meta a refusé la requête. Vérifiez le contenu et les autorisations.'
    ),
    expired: t('Account access expired', 'Accès au compte expiré'),
    limited: t('Rate limit reached', 'Limite de requêtes atteinte'),
    processing: t('Media processing failed', 'Échec du traitement du fichier'),
    invalid: t('Review the account and attachments', 'Vérifiez le compte et les fichiers'),
  }
  const label = (action: string) => actionNames[action][fr ? 1 : 0]
  const when = (account: string) => times[account] ?? (canMove ? wall(p.jobs.find((j) => j.account === account)!.due, zone) : '')
  async function act(action: string, account?: string) {
    setError('')
    let schedule = {}
    if (['schedule', 'reschedule'].includes(action)) {
      try {
        schedule = Object.fromEntries(p.content.targets.map((a) => [a.account, utc(when(a.account), zone)]))
      } catch {
        setError(t('Choose a valid future time for each account', 'Choisissez une heure future valide pour chaque compte'))
        return
      }
    }
    const remoteId =
      action === 'reconcile'
        ? prompt(
            t(
              'Confirm this exact post on the platform, then enter its ID',
              'Vérifiez cette publication sur la plateforme et saisissez son identifiant'
            )
          )
        : undefined
    if (remoteId === null || !confirm(label(action) + ' · ' + p.content.title + ' ?')) return
    try {
      await run('/posts/' + p._id + '/action', { version: p.__v, action, times: schedule, account, remoteId })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const button = (action: string, account?: string) => (
    <button
      key={action}
      disabled={busy || (['publish', 'schedule', 'reschedule', 'retry'].includes(action) && !data.publishing)}
      className={['approve', 'publish', 'schedule'].includes(action) ? primary : secondary}
      onClick={() => void act(action, account)}
    >
      {label(action)}
    </button>
  )
  return (
    <div className="mt-4 grid min-w-0 gap-4">
      <PostPreview content={p.content} data={data} />
      <p className="text-sm text-muted">
        {data.owners[p.owner]} · {t('Revision', 'Révision')} {p.revision} ·{' '}
        {p.ai ? t('AI assisted', 'Assisté par IA') : t('Manual', 'Manuel')}
      </p>
      <div className="flex flex-wrap gap-2">
        {editable && (
          <Link className={secondary} to={path + 'create?edit=' + p._id}>
            {t('Edit', 'Modifier')}
          </Link>
        )}
        {button('duplicate')}
        {editable && p.status !== 'approved' && button('approve')}
        {p.status === 'draft' && button('pending')}
        {editable && p.status !== 'rejected' && button('reject')}
        {editable && p.status !== 'draft' && button('draft')}
        {p.status === 'scheduled' && button('cancel')}
        {!['publishing', 'scheduled', 'archived'].includes(p.status) && button('archive')}
        {(editable || ['archived', 'failed'].includes(p.status)) &&
          !p.jobs.some((j) => j.remoteId || j.error === 'uncertain') &&
          button('delete')}
      </div>
      {(canSend || canMove) && (
        <section className="grid gap-3 border-t border-line pt-3">
          <h4>
            {t('Publication time', 'Heure de publication')} · {zone}
          </h4>
          {!data.publishing && (
            <p className="text-sm text-muted">
              {t('Publishing disabled on the server', 'Publication désactivée sur le serveur')}
            </p>
          )}
          {!p.content.targets.length ? (
            <p>{t('Edit this post to select an account', 'Modifiez la publication pour choisir un compte')}</p>
          ) : (
            <>
              {p.content.targets.map((a) => (
                <label key={a.account}>
                  {data.accounts.find((x) => x._id === a.account)?.name}
                  <input
                    className={field}
                    type="datetime-local"
                    value={when(a.account)}
                    onChange={(e) => setTimes({ ...times, [a.account]: e.target.value })}
                  />
                </label>
              ))}
              <div className="flex flex-wrap gap-2">
                {canSend && button('publish')}
                {button(canMove ? 'reschedule' : 'schedule')}
              </div>
            </>
          )}
        </section>
      )}
      {p.jobs.map((j) => (
        <section key={j._id} className="grid gap-2 border-t border-line pt-2">
          <p>
            {data.accounts.find((x) => x._id === j.account)?.name} · {j.platform} ·{' '}
            <span className={badge(j.state)}>{states[j.state]?.[fr ? 1 : 0]}</span> ·{' '}
            {wall(j.published || j.due, zone).replace('T', ' ')} {zone} · {t('Attempts', 'Tentatives')} {j.attempts}
          </p>
          {j.url && (
            <a className="text-highlight underline" href={j.url} target="_blank" rel="noreferrer">
              {j.remoteId}
            </a>
          )}
          {j.error && (
            <p>
              {j.error === 'uncertain'
                ? t(
                    'Check the platform before taking any further action. Automatic retry blocked.',
                    'Vérifiez la plateforme avant toute action. Nouvelle tentative bloquée.'
                  )
                : failures[j.error] || j.error}
            </p>
          )}
          {j.state === 'failed' && p.status !== 'archived' && button(j.error === 'uncertain' ? 'reconcile' : 'retry', j.account)}
        </section>
      ))}
      <Notice error={error} />
      {p.decisions.length > 0 && (
        <details>
          <summary className="cursor-pointer">{t('Activity', 'Historique')}</summary>
          {p.decisions.map((d, i) => (
            <p className="text-sm" key={i}>
              {wall(d.at, zone).replace('T', ' ')} ·{' '}
              {actionNames[d.action]?.[fr ? 1 : 0] ||
                (fr
                  ? ({ create: 'Création', edit: 'Modification', generate: 'Génération' } as Record<string, string>)[d.action]
                  : d.action)}{' '}
              · {data.owners[d.owner] || d.owner}
            </p>
          ))}
        </details>
      )}
    </div>
  )
}
const add = (date: string, n: number) => new Date(Date.parse(date + 'T00:00Z') + 86400000 * n).toISOString().slice(0, 10)
export default function Publications(props: Props) {
  const { data, page } = props,
    lang = useLanguage(),
    fr = lang === 'fr',
    t = words(fr)
  const [query] = useSearchParams(),
    zone = data.settings.timezone
  const [f, set] = useState<Record<string, string>>({ status: query.get('status') || '' })
  const [view, setView] = useState('month'),
    [date, setDate] = useState(wall(new Date().toISOString(), zone).slice(0, 10))
  const name = (s: string) => states[s]?.[fr ? 1 : 0] || s
  const account = (k: string) => data.accounts.find((a) => a._id === k)
  const target = (key: string) => !f.account || f.account === key
  const matches = (key: string) => target(key) && (!f.platform || account(key)?.platform === f.platform)
  const day = (stamp: string) => wall(stamp, zone).slice(0, 10)
  const matchJob = (p: Post, j: Job) => {
    const stamp = f.dateType === 'published' ? j.published : f.dateType === 'scheduled' ? j.due : p.createdAt
    const format = p.content.targets.find((target) => target.account === j.account)?.format ?? p.content.format
    return (
      matches(j.account) &&
      (!f.format || format === f.format) &&
      stamp &&
      (!f.from || day(stamp) >= f.from) &&
      (!f.to || day(stamp) <= f.to)
    )
  }
  const posts = data.posts.filter((p) => {
    const c = p.content
    const dates =
      f.dateType === 'scheduled'
        ? p.jobs.map((j) => j.due)
        : f.dateType === 'published'
          ? p.jobs.flatMap((j) => (j.published ? [j.published] : []))
          : [p.createdAt]
    return (
      (!f.search || [c.title, c.caption, c.body, c.hashtags].join(' ').toLowerCase().includes(f.search.toLowerCase())) &&
      (!f.status || p.status === f.status) &&
      (!f.mode || p.ai === (f.mode === 'AI')) &&
      ((!f.platform && !f.account) || c.targets.some((a) => matches(a.account))) &&
      (!f.format || c.format === f.format || c.targets.some((a) => a.format === f.format)) &&
      (['category', 'level', 'language'] as const).every((k) => !f[k] || f[k] === c[k]) &&
      dates.some((d) => (!f.from || day(d) >= f.from) && (!f.to || day(d) <= f.to))
    )
  })
  const jobs = posts.flatMap((p) => p.jobs.filter((j) => matchJob(p, j)).map((j) => ({ p, j })))
  const select = (key: string, label: string, values: string[], display: (s: string) => string = (v) => v) => (
    <label key={key} className="min-w-0 text-sm">
      {label}
      <select className={field} value={f[key] || ''} onChange={(e) => set({ ...f, [key]: e.target.value })}>
        <option value="">{t('All', 'Tous')}</option>
        {[...new Set(values.filter(Boolean))].map((s) => (
          <option key={s} value={s}>
            {display(s)}
          </option>
        ))}
      </select>
    </label>
  )
  const filters = (
    <details className={panel + ' p-3'}>
      <summary className="cursor-pointer font-bold">
        {t('Filters', 'Filtres')} · {posts.length}
      </summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {select('status', t('Status', 'Statut'), Object.keys(states).slice(0, 11), name)}
        {select('platform', t('Platform', 'Plateforme'), ['facebook', 'instagram'])}
        {select(
          'account',
          t('Account', 'Compte'),
          data.accounts.map((a) => a._id),
          (s) => account(s)!.name
        )}
        {select('mode', t('Mode', 'Mode'), ['AI', 'Manual'], (s) => (s === 'AI' ? t('AI', 'IA') : t('Manual', 'Manuel')))}
        {(['category', 'level', 'language', 'format'] as const).map((k, i) =>
          select(
            k,
            [t('Category', 'Catégorie'), t('Level', 'Niveau'), t('Language', 'Langue'), 'Format'][i],
            data.posts.flatMap((p) =>
              k === 'format' ? [p.content.format, ...p.content.targets.map((a) => a.format || '')] : [p.content[k]]
            )
          )
        )}
        {select('dateType', t('Date field (default creation)', 'Date (création par défaut)'), ['scheduled', 'published'], name)}
        {['from', 'to'].map((k, i) => (
          <label key={k}>
            {i ? t('Until', 'Au') : t('From', 'Du')}
            <input className={field} type="date" value={f[k] || ''} onChange={(e) => set({ ...f, [k]: e.target.value })} />
          </label>
        ))}
        <button className={secondary} onClick={() => set({})}>
          {t('Reset', 'Réinitialiser')}
        </button>
      </div>
    </details>
  )
  const [expanded, expand] = useState<string[]>(() => (query.get('id') ? [query.get('id')!] : []))
  const row = (p: Post) => (
    <details
      key={p._id}
      open={expanded.includes(p._id)}
      onToggle={(e) => {
        const open = e.currentTarget.open
        expand((old) => (open === old.includes(p._id) ? old : open ? [...old, p._id] : old.filter((k) => k !== p._id)))
      }}
      className={panel + ' min-w-0 p-4'}
    >
      <summary className="cursor-pointer">
        <span className={badge(p.status)}>{name(p.status)}</span> · {p.content.title}
        <span className="mt-2 flex items-center gap-2 text-sm text-muted">
          {p.content.media[0] && <Thumbnail id={p.content.media[0]} media={data.media} />}
          {day(p.createdAt)} · {p.ai ? t('AI', 'IA') : t('Manual', 'Manuel')} ·{' '}
          {p.content.targets.map((a) => account(a.account)?.name).join(', ')}
        </span>
      </summary>
      {expanded.includes(p._id) && <Review {...props} post={p} />}
    </details>
  )
  const stat = (label: string, value: string | number) => (
    <article key={label} className="border border-line bg-raised p-4">
      <strong className="text-3xl tabular-nums">{value}</strong>
      <p className="text-sm text-muted">{label}</p>
    </article>
  )
  const empty = <p className={panel + ' p-5 text-muted'}>{t('No matching posts', 'Aucune publication correspondante')}</p>
  const attribution = (
    <div className="grid gap-3 sm:grid-cols-2">
      {(['landings', 'inquiries'] as const).map((k, i) => {
        const values = jobs.flatMap(({ j }) => (j[k] === undefined ? [] : [j[k]!]))
        return stat(
          i ? t('Tagged admission requests', 'Demandes attribuées') : t('Tagged page requests', 'Requêtes attribuées'),
          values.length ? values.reduce((a, b) => a + b, 0) : '—'
        )
      })}
    </div>
  )
  if (page === 'overview') {
    const recent = jobs
      .filter(({ j }) => j.published || j.error)
      .sort((a, b) => (b.j.published || b.p.updatedAt).localeCompare(a.j.published || a.p.updatedAt))
      .slice(0, 4)
    const measured = jobs.filter(({ j }) => typeof j.metrics?.likes === 'number')
    const upcoming = jobs
      .filter((x) => x.j.state === 'queued')
      .sort((a, b) => a.j.due.localeCompare(b.j.due))
      .slice(0, 5)
    return (
      <>
        {data.settings.notifications && (
          <>
            {(!data.heartbeat || Date.now() - Date.parse(data.heartbeat) > 180000) && (
              <p className={panel + ' p-3'}>
                {t(
                  'Automation offline. Check n8n before scheduling.',
                  'Automatisation hors ligne. Vérifiez n8n avant la planification.'
                )}
              </p>
            )}
            {data.accounts.some((a) => ['expired', 'reconnect', 'denied'].includes(a.health)) && (
              <Link to={path + 'accounts'} className="text-highlight">
                {t('Renew account access', 'Renouveler l’accès aux comptes')}
              </Link>
            )}
            {data.generations[0]?.error && <p>{t('Last generation failed', 'Échec de la dernière génération IA')}</p>}
          </>
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stat(t('Posts', 'Publications'), posts.length)}
          {['published', 'scheduled', 'draft', 'pending', 'failed', 'partial'].map((s) => (
            <Link key={s} to={path + 'posts?status=' + s}>
              {stat(name(s), posts.filter((p) => p.status === s).length)}
            </Link>
          ))}
          {stat(t('Connected accounts', 'Comptes connectés'), data.accounts.filter((a) => a.health === 'connected').length)}
        </div>
        <div className="flex flex-wrap gap-2">{marketingPagesLinks(lang)}</div>
        {attribution}
        <h3 className="text-xl">
          {t('Up next', 'À venir')} · {zone}
        </h3>
        {upcoming.length
          ? upcoming.map(({ j, p }) => (
              <Link key={j._id} className={panel + ' p-3'} to={path + 'posts?id=' + p._id}>
                {wall(j.due, zone).replace('T', ' ')} · {j.platform} · {p.content.title}
              </Link>
            ))
          : empty}
        {data.settings.notifications &&
          recent.map(({ p, j }) => (
            <Link key={j._id} className={panel + ' flex flex-wrap justify-between gap-2 p-3'} to={path + 'posts?id=' + p._id}>
              <span>
                {account(j.account)?.name} · {p.content.title}
              </span>
              <span className={badge(j.state)}>{name(j.state)}</span>
            </Link>
          ))}
        {measured.length > 0 &&
          stat(
            t('Reported reactions', 'Réactions mesurées'),
            measured.reduce((n, { j }) => n + (j.metrics?.likes || 0), 0)
          )}
        <h3 className="text-xl">{t('Recent activity', 'Activité récente')}</h3>
        {posts.length
          ? posts
              .slice()
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
              .slice(0, 5)
              .map(row)
          : empty}
      </>
    )
  }
  if (page === 'analytics')
    return (
      <>
        {filters}
        {attribution}
        <Analytics jobs={jobs} zone={zone} />
      </>
    )
  if (page === 'calendar') {
    const first = date.slice(0, 7) + '-01',
      start = view === 'month' ? first : view === 'week' ? add(date, -((new Date(date).getUTCDay() + 6) % 7)) : date
    const count =
      view === 'month' ? new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0)).getUTCDate() : view === 'week' ? 7 : 1
    const events = posts
      .flatMap((p) =>
        (p.jobs.length
          ? p.jobs
              .filter((j) => matchJob(p, j))
              .map((j) => ({ time: j.published || j.due, platform: j.platform, state: j.state }))
          : [{ time: p.createdAt, platform: '', state: p.status }]
        ).map((e) => ({ ...e, p }))
      )
      .sort((a, b) => a.time.localeCompare(b.time))
    return (
      <>
        {filters}
        <div className="flex flex-wrap items-center gap-2">
          {['month', 'week', 'day', 'list'].map((x, i) => (
            <button className={x === view ? primary : secondary} key={x} onClick={() => setView(x)}>
              {fr ? ['Mois', 'Semaine', 'Jour', 'Liste'][i] : x}
            </button>
          ))}
          <input
            type="date"
            aria-label="Date"
            className={field + ' max-w-44'}
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value)
            }}
          />
          {zone}
        </div>
        <div className={view === 'list' ? 'grid gap-2' : 'grid gap-1 ' + (count === 1 ? '' : 'sm:grid-cols-2 xl:grid-cols-7')}>
          {Array.from(
            new Set(view === 'list' ? events.map((e) => day(e.time)) : Array.from({ length: count }, (_, i) => add(start, i)))
          ).map((d, i) => (
            <section
              key={d}
              style={
                i === 0 && view === 'month'
                  ? ({ '--day': String(((new Date(d).getUTCDay() + 6) % 7) + 1) } as React.CSSProperties)
                  : undefined
              }
              className={panel + ' grid min-w-0 content-start gap-2 p-2 xl:col-start-[var(--day,auto)]'}
            >
              <strong className="text-sm">
                {new Date(d).toLocaleDateString(lang, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })}
              </strong>
              {events
                .filter((e) => day(e.time) === d)
                .map(({ p, time, state, platform }, n) => (
                  <Link key={n} to={path + 'posts?id=' + p._id} className="bg-raised p-2 text-sm">
                    <span className={badge(state)}>{name(state)}</span>
                    <br />
                    {wall(time, zone).slice(11)} {platform} · {p.content.title}
                  </Link>
                ))}
            </section>
          ))}
        </div>
      </>
    )
  }
  const visible = posts.filter((p) => !query.get('id') || p._id === query.get('id'))
  return (
    <>
      {query.has('id') && (
        <Link className="text-highlight" to={path + 'posts'}>
          {tr('All Posts', lang)}
        </Link>
      )}
      <input
        type="search"
        className={field}
        aria-label={t('Search', 'Rechercher')}
        placeholder={t('Search posts', 'Rechercher une publication')}
        value={f.search || ''}
        onChange={(e) => set({ ...f, search: e.target.value })}
      />
      {filters}
      {visible.length ? visible.map(row) : empty}
    </>
  )
}
function marketingPagesLinks(lang: 'en' | 'fr') {
  return [
    ['ai', 'AI Studio'],
    ['calendar', 'Content Calendar'],
    ['accounts', 'Social Accounts'],
    ['analytics', 'Analytics'],
  ].map(([key, title]) => (
    <Link key={key} className={secondary} to={path + key}>
      {tr(title, lang)}
    </Link>
  ))
}
