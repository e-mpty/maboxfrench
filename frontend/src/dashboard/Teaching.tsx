import { useState, useEffect, useRef, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { api } from '../api'
import { field, panel, primary, secondary, danger, Icon, Loading } from '../ui'
import { useLanguage } from '../localization'
import Viewer from './TeachingViewer'

export type Attachment = {
  kind: 'pdf' | 'video' | 'audio'
  title: string
  description: string
  name?: string
  pages?: number
  duration?: number
  status?: string
  size?: number
  format?: string
}
export type Lesson = {
  _id: string
  title: string
  description: string
  category: string
  level: string
  updatedAt: string
  files: Attachment[]
  published?: boolean
  teachers?: string[]
  everyone?: boolean
  revision?: number
}
export type Session = { token: string; lesson: Lesson }
type Teacher = { _id: string; firstName: string; lastName: string; email: string }
type Log = {
  _id: string
  at: string
  name: string
  title?: string
  allowed: boolean
  changes?: string
  action: string
  seconds?: number
  session?: string
}
type List = { items: Lesson[]; more: boolean; categories: string[] }
type Events = { items: Log[]; more: boolean; actions: string[]; resources: Lesson[] }
const levels = ['A1', 'A2', 'B1', 'B2', 'TCF', 'TEF']
const subjects = [
  'Grammaire',
  'Vocabulaire',
  'Expression écrite',
  'Expression orale',
  'Compréhension écrite',
  'Compréhension orale',
  'Prononciation',
  'Civilisation',
  'Général',
]
const row = 'flex flex-wrap items-center gap-2'
const base = '/teaching'
function useText() {
  const fr = useLanguage() === 'fr'
  return (en: string, french: string) => (fr ? french : en)
}
function status(key: string, fr: boolean) {
  const words: Record<string, string> = {
    processing: 'Traitement',
    ready: 'Prêt',
    failed: 'Échec',
    created: 'Création',
    updated: 'Modification',
    publish: 'Publication',
    unpublish: 'Dépublication',
    opened: 'Ouverture',
    closed: 'Fermeture',
    active: 'Actif',
    deleted: 'Suppression',
    access: 'Autorisations',
    denied: 'Accès refusé',
    expired: 'Session expirée',
    retry: 'Nouvel essai',
    download: 'Téléchargement',
    'rapid navigation': 'Navigation rapide',
    'rate limit': 'Limite de requêtes',
    'play audio': 'Lecture audio',
    'play video': 'Lecture vidéo',
  }
  return fr ? (words[key] ?? key) : key
}
export default function Teaching({ admin }: { admin: boolean }) {
  const t = useText(),
    fr = useLanguage() === 'fr'
  const [list, setList] = useState<List>()
  const [logs, setLogs] = useState<Events>()
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [editing, edit] = useState<Lesson | null>()
  const [session, view] = useState<Session>()
  const [activity, showActivity] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1)
  const [version, refresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [loading, load] = useState(true)
  const query = new URLSearchParams({ ...filters, page: String(page) }).toString()
  const reload = () => refresh((v) => v + 1)
  useEffect(() => {
    if (!admin) return
    api<Teacher[]>(base + '/teachers')
      .then(setTeachers)
      .catch((e) => fail(e.message))
  }, [admin, version])
  useEffect(() => {
    if (session || editing !== undefined) return
    let live = true
    load(true)
    const id = setTimeout(async () => {
      try {
        if (activity) {
          const result = await api<Events>(base + '/activity?' + query)
          if (live) setLogs(result)
        } else {
          const result = await api<List>(base + '?' + query)
          if (live) setList(result)
        }
      } catch (e) {
        if (live) fail((e as Error).message)
      } finally {
        if (live) load(false)
      }
    }, 180)
    return () => {
      live = false
      clearTimeout(id)
    }
  }, [query, activity, version, session, editing])
  useEffect(() => {
    if (
      !activity &&
      !session &&
      editing === undefined &&
      list?.items.some((l) => l.files.some((f) => f.status === 'processing'))
    ) {
      const timer = setTimeout(reload, 5000)
      return () => clearTimeout(timer)
    }
  }, [list, activity, session, editing])
  async function perform(fn: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    fail('')
    try {
      await fn()
      reload()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  function filter(key: string, value: string) {
    setPage(1)
    setFilters({ ...filters, [key]: value })
  }
  function select(key: string, title: string, values: (string | [string, string])[]) {
    return (
      <select aria-label={title} className={field} value={filters[key] ?? ''} onChange={(e) => filter(key, e.target.value)}>
        <option value="">{title}</option>
        {values.map((v) =>
          Array.isArray(v) ? (
            <option key={v[0]} value={v[0]}>
              {v[1]}
            </option>
          ) : (
            <option key={v}>{v}</option>
          ),
        )}
      </select>
    )
  }
  if (session)
    return (
      <Viewer
        session={session}
        close={(message) => {
          view(undefined)
          fail(message || '')
        }}
      />
    )
  const current = activity ? logs : list
  return (
    <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4 min-w-0">
      <header className={row}>
        <h2 className="text-2xl mr-auto">{t('Teaching Resources', 'Ressources pédagogiques')}</h2>
        {admin && editing === undefined && (
          <>
            <button
              className={secondary}
              onClick={() => {
                showActivity(!activity)
                setPage(1)
                setFilters({})
                fail('')
              }}
            >
              <Icon name="history-line" />
              {activity ? t('Library', 'Bibliothèque') : t('Activity', 'Activité')}
            </button>
            {!activity && (
              <button
                className={primary}
                onClick={() => {
                  fail('')
                  edit(null)
                }}
              >
                <Icon name="add-line" />
                {t('New resource', 'Nouvelle ressource')}
              </button>
            )}
          </>
        )}
      </header>
      {error && (
        <p role="alert" className="text-danger">
          {error}{' '}
          <button
            className="underline"
            onClick={() => {
              fail('')
              reload()
            }}
          >
            {t('Retry', 'Réessayer')}
          </button>
        </p>
      )}
      {editing !== undefined && admin ? (
        <Editor
          item={editing}
          teachers={teachers}
          categories={list?.categories ?? []}
          cancel={() => {
            edit(undefined)
            fail('')
          }}
          done={() => {
            edit(undefined)
            setPage(1)
            setFilters({})
            reload()
          }}
        />
      ) : (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-2">
            {activity ? (
              <>
                {select(
                  'user',
                  t('Teacher', 'Enseignant'),
                  teachers.map((u) => [u._id, u.firstName + ' ' + u.lastName]),
                )}
                {select(
                  'resource',
                  t('Resource', 'Ressource'),
                  (logs?.resources ?? []).map((l) => [l._id, l.title]),
                )}
                {select(
                  'action',
                  t('Event', 'Événement'),
                  (logs?.actions ?? []).map((k) => [k, status(k, fr)]),
                )}
                <input
                  aria-label="Date UTC"
                  className={field}
                  type="date"
                  value={filters.date ?? ''}
                  onChange={(e) => filter('date', e.target.value)}
                />
              </>
            ) : (
              <>
                <input
                  type="search"
                  aria-label={t('Search', 'Rechercher')}
                  maxLength={120}
                  placeholder={t('Search by title', 'Rechercher un titre')}
                  className={field}
                  value={filters.q ?? ''}
                  onChange={(e) => filter('q', e.target.value)}
                />
                {select('level', t('Level', 'Niveau'), levels)}
                {select('category', t('Subject', 'Matière'), list?.categories ?? [])}
                {select('kind', t('Format', 'Format'), [
                  ['pdf', 'PDF'],
                  ['audio', 'Audio'],
                  ['video', t('Video', 'Vidéo')],
                ])}
                {select('sort', t('Latest first', 'Plus récents'), [['title', 'A–Z']])}
              </>
            )}
          </div>
          {loading ? (
            <Loading />
          ) : !current?.items.length ? (
            <p className={panel + ' p-5 text-muted'}>
              {activity
                ? t('No activity for these filters.', 'Aucune activité pour ces filtres.')
                : t('No teaching resources available.', 'Aucune ressource pédagogique disponible.')}
            </p>
          ) : (
            <div className={panel + ' divide-y divide-line'}>
              {activity
                ? logs?.items.map((l) => (
                    <div key={l._id} className="grid gap-1 p-3 sm:grid-cols-3 text-sm">
                      <strong>
                        {l.name} · {l.title}
                      </strong>
                      <span className={l.allowed ? '' : 'text-danger'}>
                        {status(l.action, fr)} {l.changes} {l.session} {l.seconds != null && l.seconds + ' s'}
                      </span>
                      <time>{new Date(l.at).toLocaleString()}</time>
                    </div>
                  ))
                : list?.items.map((l) => {
                    const url = base + '/' + l._id
                    const ready = l.files.every((f) => !f.status || f.status === 'ready')
                    const action = (action: string) => perform(() => api(url, 'PATCH', { action, revision: l.revision }))
                    return (
                      <article key={l._id} className="flex flex-wrap items-center gap-3 p-4 hover:bg-raised">
                        <Icon name="file-pdf-2-line" />
                        <div className="min-w-0 flex-1 basis-56">
                          <h3 className="text-lg font-bold">{l.title}</h3>
                          <p className="text-sm line-clamp-2">{l.description}</p>
                          <p className="text-sm text-muted">
                            {l.level} · {l.category} · {l.files[0].pages ?? '…'} pages · Audio ×{' '}
                            {l.files.filter((f) => f.kind === 'audio').length} · {t('Video', 'Vidéo')} ×{' '}
                            {l.files.filter((f) => f.kind === 'video').length} · {new Date(l.updatedAt).toLocaleDateString()}
                          </p>
                          {admin && (
                            <small className="text-highlight">
                              {l.published ? t('Published', 'Publié') : t('Draft', 'Brouillon')} ·{' '}
                              {l.everyone
                                ? t('All teachers', 'Tous les enseignants')
                                : l.teachers?.length + ' ' + t('assigned', 'affecté(s)')}{' '}
                              · {Array.from(new Set(l.files.map((f) => status(f.status!, fr)))).join(', ')}
                            </small>
                          )}
                        </div>
                        <fieldset disabled={busy} className={row}>
                          {ready && (
                            <button
                              className={secondary}
                              onClick={() => perform(async () => view(await api<Session>(url + '/view', 'POST')))}
                            >
                              <Icon name="eye-line" />
                              {t('View', 'Voir')}
                            </button>
                          )}
                          {admin && (
                            <>
                              <button
                                className={secondary}
                                title={t('Edit and assign', 'Modifier et attribuer')}
                                onClick={() => {
                                  fail('')
                                  edit(l)
                                }}
                              >
                                <Icon name="edit-line" />
                              </button>
                              {ready && (
                                <button
                                  className={secondary}
                                  onClick={() => {
                                    if (!l.published || confirm(t('Unpublish this resource?', 'Retirer cette ressource ?')))
                                      action(l.published ? 'unpublish' : 'publish')
                                  }}
                                >
                                  {l.published ? t('Unpublish', 'Retirer') : t('Publish', 'Publier')}
                                </button>
                              )}
                              {l.files.some((f) => f.status === 'failed') && (
                                <button className={secondary} onClick={() => action('retry')}>
                                  {t('Retry', 'Réessayer')}
                                </button>
                              )}
                              <button
                                className={danger}
                                title={t('Delete', 'Supprimer')}
                                onClick={() => {
                                  if (
                                    confirm(
                                      t(
                                        'Delete this resource and all files?',
                                        'Supprimer la ressource et tous ses fichiers ?',
                                      ),
                                    )
                                  )
                                    perform(() => api(url, 'DELETE'))
                                }}
                              >
                                <Icon name="delete-bin-line" />
                              </button>
                            </>
                          )}
                        </fieldset>
                      </article>
                    )
                  })}
            </div>
          )}
          <div className={row}>
            <button disabled={page === 1} className={secondary} onClick={() => setPage(page - 1)}>
              ← {t('Previous', 'Précédent')}
            </button>
            {page}
            <button className={secondary} disabled={!current?.more} onClick={() => setPage(page + 1)}>
              {t('Next', 'Suivant')} →
            </button>
          </div>
        </>
      )}
    </motion.section>
  )
}
type Draft = Attachment & { key: number; index?: number; file?: File }
function Editor({
  item,
  teachers,
  categories,
  cancel,
  done,
}: {
  item: Lesson | null
  teachers: Teacher[]
  categories: string[]
  cancel: () => void
  done: () => void
}) {
  const t = useText(),
    fr = useLanguage() === 'fr'
  const counter = useRef(20)
  const [files, set] = useState<Draft[]>(() =>
    item
      ? item.files.map((f, index) => ({ ...f, index, key: index }))
      : [{ kind: 'pdf', key: 0, title: 'PDF', description: '' }],
  )
  const [everyone, all] = useState(!!item?.everyone)
  const [ids, choose] = useState(item?.teachers ?? [])
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const url = base + (item ? '/' + item._id : '')
  const access = { revision: item?.revision ?? 0, everyone, teachers: everyone ? [] : ids }
  async function run(fn: () => Promise<void>) {
    wait(true)
    fail('')
    try {
      await fn()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const payload = new FormData()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    if (files.reduce((n, f) => n + (f.file?.size ?? 0), 0) > 256 * 1024 ** 2)
      return fail(t('Maximum upload is 256 MB.', 'Limite de 256 Mo.'))
    if (
      item &&
      item.files.some((_, i) => !files.some((f) => f.index === i)) &&
      !confirm(t('Replace or remove the selected originals?', 'Remplacer ou supprimer les originaux sélectionnés ?'))
    )
      return
    payload.append(
      'metadata',
      JSON.stringify({
        ...values,
        ...access,
        files: files.map(({ kind, title, description, index, file }, i) => {
          if (file) payload.append('file' + i, file)
          return { kind, title, description, index }
        }),
      }),
    )
    run(async () => {
      await api(url + '/upload', 'POST', payload)
      done()
    })
  }
  function update(i: number, changes: Partial<Draft>) {
    set(files.map((f, j) => (i === j ? { ...f, ...changes } : f)))
  }
  function move(i: number, to: number) {
    const next = files.slice()
    next.splice(to, 0, ...next.splice(i, 1))
    set(next)
  }
  return (
    <form onSubmit={save} className={panel + ' p-4'}>
      <fieldset disabled={busy} className="grid gap-4 min-w-0">
        <div className={row}>
          <h3 className="mr-auto text-xl">
            {item ? t('Edit resource', 'Modifier la ressource') : t('New resource', 'Nouvelle ressource')}
          </h3>
          <button type="button" className={secondary} onClick={cancel}>
            {t('Cancel', 'Annuler')}
          </button>
        </div>
        <label>
          {t('Title', 'Titre')}
          <input required name="title" className={field} defaultValue={item?.title} maxLength={120} />
        </label>
        <label>
          Description
          <textarea name="description" className={field} defaultValue={item?.description} maxLength={3000} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            {t('Level', 'Niveau')}
            <select name="level" className={field} defaultValue={item?.level}>
              {levels.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Subject or custom category', 'Matière ou catégorie personnalisée')}
            <input
              name="category"
              list="subjects"
              required
              className={field}
              defaultValue={item?.category}
              maxLength={120}
            />
            <datalist id="subjects">
              {Array.from(new Set([...subjects, ...categories])).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </datalist>
          </label>
        </div>
        <section className="grid gap-2 border-y border-line py-3">
          <h4>{t('Teacher access', 'Accès des enseignants')}</h4>
          <label>
            <input type="checkbox" checked={everyone} onChange={(e) => all(e.target.checked)} />{' '}
            {t('All teachers', 'Tous les enseignants')}
          </label>
          {!everyone && (
            <div className="max-h-44 overflow-auto grid gap-1">
              {ids
                .filter((id) => !teachers.some((u) => u._id === id))
                .map((id) => (
                  <label key={id}>
                    <input type="checkbox" checked onChange={() => choose(ids.filter((v) => v !== id))} />{' '}
                    {t('Unavailable teacher', 'Enseignant indisponible')} · {id.slice(-6)}
                  </label>
                ))}
              {teachers.map((u) => (
                <label key={u._id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(u._id)}
                    onChange={(e) => choose(e.target.checked ? [...ids, u._id] : ids.filter((id) => id !== u._id))}
                  />{' '}
                  {u.firstName} {u.lastName} · {u.email}
                </label>
              ))}
            </div>
          )}
          {item && (
            <button
              type="button"
              className={secondary + ' justify-self-start'}
              onClick={() => {
                if (confirm(t('Apply access changes only and close?', 'Appliquer uniquement les droits et fermer ?')))
                  run(async () => {
                    await api(url, 'PATCH', { action: 'access', ...access })
                    done()
                  })
              }}
            >
              {t('Apply access only', 'Appliquer les droits uniquement')}
            </button>
          )}
        </section>
        <p className="text-sm text-muted">
          {t(
            'PDF up to 50 MB and 150 pages. Media up to 90 minutes each. Upload up to 256 MB per save. New files require publication after processing.',
            'PDF de 50 Mo et 150 pages maximum. Médias de 90 min maximum. Limite de 256 Mo par envoi. Publiez après le traitement des nouveaux fichiers.',
          )}
        </p>
        {files.map((f, i) => (
          <section key={f.key} className="grid gap-2 bg-raised p-3 min-w-0">
            <div className={row}>
              <strong className="mr-auto">
                {i ? i + ' · ' + (f.kind === 'audio' ? 'Audio' : t('Video', 'Vidéo')) : 'PDF'}
              </strong>
              {i > 0 && (
                <>
                  <button
                    type="button"
                    className={secondary}
                    aria-label={t('Move up', 'Monter')}
                    disabled={i === 1}
                    onClick={() => move(i, i - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={secondary}
                    aria-label={t('Move down', 'Descendre')}
                    disabled={i === files.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={danger}
                    onClick={() => {
                      if (confirm(t('Remove attachment?', 'Supprimer ce fichier ?'))) set(files.filter((a) => a !== f))
                    }}
                  >
                    {t('Remove', 'Supprimer')}
                  </button>
                </>
              )}
            </div>
            {i > 0 && (
              <>
                <input
                  required
                  maxLength={120}
                  className={field}
                  placeholder={t('Title', 'Titre')}
                  value={f.title}
                  onChange={(e) => update(i, { title: e.target.value })}
                />
                <input
                  className={field}
                  placeholder="Description"
                  maxLength={500}
                  value={f.description}
                  onChange={(e) => update(i, { description: e.target.value })}
                />
              </>
            )}
            {f.index !== undefined && (
              <div className={row}>
                <small>
                  {f.name} · {Math.ceil((f.size ?? 0) / 1024)} KB · {status(f.status!, fr)}{' '}
                  {f.duration && Math.round(f.duration) + ' s'}
                </small>
                {f.status === 'ready' && (
                  <button
                    type="button"
                    className={secondary}
                    onClick={() =>
                      run(async () => {
                        const blob = await api<Blob>(url + '/original/' + f.index, 'GET', undefined, false, true)
                        const a = document.createElement('a')
                        a.href = URL.createObjectURL(blob)
                        a.download = f.name!
                        a.click()
                        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
                      })
                    }
                  >
                    {t('Download original', 'Télécharger l’original')}
                  </button>
                )}
              </div>
            )}
            <label>
              {f.index !== undefined ? t('Replace file', 'Remplacer le fichier') : t('File', 'Fichier')}
              <input
                type="file"
                className={field}
                required={f.index === undefined}
                accept={i === 0 ? '.pdf' : f.kind === 'audio' ? '.mp3,.wav,.m4a,.ogg' : '.mp4,.webm'}
                onChange={(e) => update(i, { file: e.target.files?.[0], index: undefined })}
              />
            </label>
          </section>
        ))}
        <div className={row}>
          {(['audio', 'video'] as const).map((kind) => (
            <button
              type="button"
              key={kind}
              disabled={files.length >= 16}
              className={secondary}
              onClick={() => set([...files, { key: counter.current++, kind, title: '', description: '' }])}
            >
              + {kind === 'audio' ? 'Audio' : t('Video', 'Vidéo')}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {busy ? (
          <Loading>{t('Saving…', 'Enregistrement…')}</Loading>
        ) : (
          <button className={primary}>{t('Save resource', 'Enregistrer la ressource')}</button>
        )}
      </fieldset>
    </form>
  )
}
