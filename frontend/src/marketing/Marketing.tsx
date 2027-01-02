import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useLanguage, tr } from '../localization'
import { Icon, Loading, Notice, field, panel, primary, secondary } from '../ui'
import { marketingPages } from './navigation'
import type { Content, Data, Post, Settings } from './types'
import { Library, Templates } from './Assets'
import Editor from './Editor'
import Publications from './Publications'

const base = '/admin/marketing'
const errors: Record<string, string> = {
  'Refresh before editing': 'Actualisez la page avant de modifier la publication.',
  'Invalid attachment count': 'Vérifiez le nombre de fichiers pour chaque compte.',
  'Reconnect account': 'Reconnectez le compte.',
  'Reconnect with Facebook video access': 'Reconnectez le compte avec l’autorisation vidéo Facebook.',
  'Approval required': 'L’approbation est obligatoire.',
  'Choose a future time': 'Choisissez une date future.',
  'Publishing disabled': 'La publication est désactivée sur le serveur.',
  'Authorization expired': 'L’autorisation a expiré. Recommencez la connexion.',
  'No eligible accounts': 'Aucun compte admissible. Vérifiez les autorisations Meta.',
  'Meta request failed': 'Échec de la requête Meta. Vérifiez les autorisations.',
  'Consent required': 'Le consentement est obligatoire.',
  'Unsupported platform format': 'Format non pris en charge pour cette plateforme.',
  'Shorten caption or hashtags': 'Raccourcissez la légende ou les mots-dièse.',
  'Check image size, ratio and type': 'Vérifiez la taille, le format et les proportions des images.',
  'Media unavailable': 'Fichier indisponible.',
  'Cancel or reconcile first': 'Annulez ou vérifiez d’abord la publication.',
  'Publication running': 'Publication en cours.',
  'Account mismatch': 'Ce contenu appartient à un autre compte.',
}

export default function Marketing({ page }: { page: string }) {
  const language = useLanguage()
  const t = (en: string, fr: string) => (language === 'fr' ? fr : en)
  const explain = (message: string) => t(message, errors[message] || 'Opération impossible. Vérifiez les champs et réessayez.')
  const navigate = useNavigate()
  const [query] = useSearchParams()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const callback = useRef<Promise<unknown> | null>(null)
  const selectedId = query.get('edit')
  const refresh = useCallback(async () => {
    setData(await api<Data>(base + (selectedId ? '?edit=' + encodeURIComponent(selectedId) : '')))
  }, [selectedId])
  useEffect(() => {
    if (page === 'accounts' && query.get('code') && !callback.current) {
      callback.current = api(base + '/callback', 'POST', { code: query.get('code'), state: query.get('state') })
      window.history.replaceState(window.history.state, '', location.pathname)
    }
    if (query.has('error')) setError(t('Connection canceled', 'Connexion annulée'))
    void (callback.current || Promise.resolve())
      .catch((e) => setError(explain(e.message)))
      .then(refresh)
      .catch((e) => setError(explain(e.message)))
  }, [page, refresh])
  useEffect(() => {
    if (!['overview', 'posts', 'calendar', 'analytics'].includes(page)) return
    const timer = setInterval(() => {
      if (!document.hidden) void refresh().catch((e) => setError(explain(e.message)))
    }, 30000)
    return () => clearInterval(timer)
  }, [page, refresh])
  async function run(path: string, body: unknown) {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const result = await api<string>(base + path, 'POST', body)
      if (path === '/connect') {
        location.assign(result)
        return
      }
      await refresh()
      setSuccess(
        path.startsWith('/accounts/') && typeof result === 'string' && result !== 'connected'
          ? t('Access check failed. Reconnect this account.', 'Vérification échouée. Reconnectez le compte.')
          : t('Updated', 'Mise à jour effectuée')
      )
    } catch (e) {
      const message = explain((e as Error).message)
      setError(message)
      throw new Error(message)
    } finally {
      setBusy(false)
    }
  }
  async function save(content: Content, post?: Post) {
    const saved = await api<Post>(base + '/posts' + (post ? '/' + post._id : ''), post ? 'PATCH' : 'POST', {
      content,
      version: post?.__v,
    })
    setData((d) => (d ? { ...d, posts: [saved, ...d.posts.filter((p) => p._id !== saved._id)] } : d))
    return saved
  }
  const current = marketingPages.find(([k]) => k === page)!
  const edit = data?.posts.find((p) => p._id === query.get('edit'))
  const title = edit ? t('Edit post', 'Modifier la publication') : tr(current[1], language)
  const handle = (path: string, body: unknown) => {
    void run(path, body).catch(() => {})
  }
  return (
    <section className="grid min-w-0 gap-4" data-no-translate="">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to={base + '-overview'} className="text-sm text-muted hover:text-highlight">
            Marketing /
          </Link>
          <h2 className="text-2xl">{title}</h2>
        </div>
        {!['create', 'ai'].includes(page) && (
          <Link to={base + '-create'} className={primary}>
            <Icon name="add-line" />
            {tr('Create Post', language)}
          </Link>
        )}
      </header>
      <Notice error={error} success={success} />
      {!data ? (
        error ? (
          <button className={secondary} onClick={() => void refresh().catch((e) => setError(explain(e.message)))}>
            {t('Retry', 'Réessayer')}
          </button>
        ) : (
          <Loading />
        )
      ) : page === 'create' || page === 'ai' ? (
        query.has('edit') && !edit ? (
          <Notice error={t('Post unavailable', 'Publication indisponible')} />
        ) : (
          <Editor
            key={query.get('edit') || page}
            data={data}
            post={edit}
            studio={page === 'ai'}
            save={save}
            refresh={refresh}
            close={() => navigate(base + '-posts')}
          />
        )
      ) : page === 'media' ? (
        <Library data={data} refresh={refresh} />
      ) : page === 'templates' ? (
        <Templates data={data} refresh={refresh} />
      ) : page === 'settings' ? (
        <Preferences data={data} busy={busy} submit={handle} />
      ) : page === 'accounts' ? (
        <>
          <div className={panel + ' grid gap-3 p-4'}>
            <h3 className="text-xl">Facebook · Instagram</h3>
            <p className="text-sm text-muted">
              {data.meta
                ? t(
                    'Connect a Page and its linked professional Instagram account. Enable each destination after reviewing permissions.',
                    'Connectez une Page et son compte Instagram professionnel associé. Activez chaque destination après vérification des autorisations.'
                  )
                : t(
                    'Configure the Meta app and token encryption key on the server first.',
                    'Configurez d’abord l’application Meta et la clé de chiffrement sur le serveur.'
                  )}
            </p>
            <button
              className={primary + ' justify-self-start'}
              disabled={!data.meta || busy}
              onClick={() => handle('/connect', {})}
            >
              {t('Connect or renew access', 'Connecter ou renouveler l’accès')}
            </button>
          </div>
          {!data.accounts.length && <p>{t('No connected accounts', 'Aucun compte connecté')}</p>}
          {data.accounts.map((a) => (
            <article key={a._id} className={panel + ' grid gap-2 p-4'}>
              <h3 className="text-xl">{a.name}</h3>
              <p>
                {a.platform} · {a.externalId}
              </p>
              <p>
                {a.health === 'connected' ? t('Connected', 'Connecté') : t('Reconnect required', 'Reconnexion nécessaire')} ·{' '}
                {a.enabled ? t('Enabled', 'Activé') : t('Disabled', 'Désactivé')}{' '}
                {a.expires && new Date(a.expires).toLocaleString(language)}
              </p>
              <div className="flex flex-wrap gap-2">
                {[a.enabled ? 'disable' : 'enable', 'test', 'disconnect'].map((action) => (
                  <button
                    className={secondary}
                    key={action}
                    disabled={busy || a.health === 'disconnected'}
                    onClick={() => {
                      if (action !== 'disconnect' || confirm(t('Remove saved access?', 'Supprimer l’accès enregistré ?')))
                        handle('/accounts/' + a._id, { action })
                    }}
                  >
                    {
                      (
                        {
                          enable: t('Enable', 'Activer'),
                          disable: t('Disable', 'Désactiver'),
                          test: t('Test access', 'Tester l’accès'),
                          disconnect: t('Disconnect', 'Déconnecter'),
                        } as Record<string, string>
                      )[action]
                    }
                  </button>
                ))}
              </div>
            </article>
          ))}
        </>
      ) : (
        <Publications page={page} data={data} run={run} busy={busy} />
      )}
    </section>
  )
}
function Preferences({ data, busy, submit }: { data: Data; busy: boolean; submit: (path: string, body: Settings) => void }) {
  const fr = useLanguage() === 'fr'
  const t = (en: string, f: string) => (fr ? f : en)
  const [v, set] = useState(data.settings)
  const labels = {
    brand: t('Brand', 'Marque'),
    contact: t('Contact information', 'Coordonnées'),
    language: t('Publication language', 'Langue des publications'),
    tone: t('Tone', 'Ton'),
    audience: t('Audience', 'Public'),
    timezone: t('Time zone (IANA)', 'Fuseau horaire (IANA)'),
    hashtags: t('Hashtags', 'Mots-dièse'),
    cta: t('Call to action', 'Appel à l’action'),
    model: t('Gemini model', 'Modèle Gemini'),
    dailyLimit: t('AI calls per UTC day (0 disables)', 'Appels IA par jour UTC (0 désactive)'),
    retries: t('Automatic retries for rate limits', 'Nouvelles tentatives après limitation'),
  }
  return (
    <form
      className={panel + ' grid gap-4 p-4'}
      onSubmit={(e) => {
        e.preventDefault()
        submit('/settings', v)
      }}
    >
      <h3 className="text-xl">{t('Publishing defaults', 'Paramètres de publication')}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(labels).map(([k, label]) => {
          const value = v[k as keyof typeof labels],
            number = typeof value === 'number'
          return (
            <label key={k}>
              {label}
              <input
                className={field}
                type={number ? 'number' : 'text'}
                min={0}
                max={k === 'retries' ? 5 : 200}
                value={value}
                onChange={(e) => set({ ...v, [k]: number ? Number(e.target.value) : e.target.value })}
              />
            </label>
          )
        })}
        <label>
          {t('Template', 'Modèle')}
          <select className={field} value={v.template} onChange={(e) => set({ ...v, template: e.target.value })}>
            <option value="">—</option>
            {data.presets.map((d) => (
              <option key={d.name}>{d.name}</option>
            ))}
            {data.templates.map((x) => (
              <option key={x._id} value={x._id}>
                {x.design.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Size', 'Dimensions')}
          <select className={field} value={v.size} onChange={(e) => set({ ...v, size: e.target.value })}>
            {data.presets[0]?.sizes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <h3>{t('Default accounts', 'Comptes par défaut')}</h3>
      {data.accounts
        .filter((a) => a.enabled)
        .map((a) => (
          <label key={a._id}>
            <input
              type="checkbox"
              checked={v.accounts.includes(a._id)}
              onChange={(e) =>
                set({ ...v, accounts: e.target.checked ? [...v.accounts, a._id] : v.accounts.filter((k) => k !== a._id) })
              }
            />{' '}
            {a.name} · {a.platform}
          </label>
        ))}
      <label>
        <input type="checkbox" checked={v.notifications} onChange={() => set({ ...v, notifications: !v.notifications })} />{' '}
        {t('Show activity alerts', 'Afficher les alertes')}
      </label>
      <label>
        <input type="checkbox" checked={v.analytics} onChange={() => set({ ...v, analytics: !v.analytics })} />{' '}
        {t('Sync Meta metrics', 'Synchroniser les statistiques Meta')}
      </label>
      <p className="text-sm text-muted">
        Gemini · {data.ai ? t('Configured', 'Configuré') : t('Disabled on server', 'Désactivé sur le serveur')} · {data.used}/
        {data.settings.dailyLimit} · n8n ·{' '}
        {data.heartbeat ? new Date(data.heartbeat).toLocaleString() : t('No heartbeat', 'Aucune activité')}
      </p>
      <button disabled={busy} className={primary}>
        {t('Save settings', 'Enregistrer les paramètres')}
      </button>
    </form>
  )
}
