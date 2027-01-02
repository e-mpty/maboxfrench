import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { api } from '../api'
import { useLanguage } from '../localization'
import { field, panel, primary, secondary, Icon, Label, Notice } from '../ui'
import { GraphicEditor, MediaPicker, MediaPreview } from './Assets'
import type { Account, Content, Copy, Data, Format, Post, Target } from './types'

type Props = {
  data: Data
  post?: Post
  studio: boolean
  save: (content: Content, post?: Post) => Promise<Post>
  refresh: () => Promise<void>
  close: () => void
}
type Translator = (en: string, fr: string) => string
function useText(): Translator {
  const lang = useLanguage()
  return (en, fr) => (lang === 'fr' ? fr : en)
}
const formats: Record<Format, [string, string]> = {
  text: ['Text only', 'Texte seul'],
  link: ['Link', 'Lien'],
  image: ['Single image', 'Image unique'],
  carousel: ['Carousel', 'Carrousel'],
  video: ['Video', 'Vidéo'],
  reel: ['Reel', 'Reel'],
}
const categories: Record<string, string> = {
  'French vocabulary': 'Vocabulaire français',
  'French grammar': 'Grammaire française',
  'French conjugation': 'Conjugaison française',
  'French pronunciation': 'Prononciation française',
  'Common French mistakes': 'Erreurs fréquentes en français',
  'French expressions': 'Expressions françaises',
  'French idioms': 'Expressions idiomatiques',
  'French culture': 'Culture française',
  'A1 educational content': 'Cours A1',
  'A2 educational content': 'Cours A2',
  'B1 educational content': 'Cours B1',
  'B2 educational content': 'Cours B2',
  'TCF Canada preparation': 'Préparation au TCF Canada',
  'TEF Canada preparation': 'Préparation au TEF Canada',
  'Exam preparation strategies': 'Stratégies de préparation aux examens',
  'Interactive quizzes': 'Quiz interactifs',
  'Course promotions': 'Promotions de cours',
  'Admission announcements': 'Annonces d’admission',
  'Student success stories': 'Témoignages de réussite',
  'Motivational content': 'Motivation',
  'General announcements': 'Annonces générales',
}
const audiences = {
  'Beginner French learners': 'Débutants',
  'Intermediate French learners': 'Intermédiaires',
  'Advanced French learners': 'Avancés',
  'TCF candidates': 'Candidats au TCF',
  'TEF candidates': 'Candidats au TEF',
  'Prospective students': 'Futurs élèves',
  'Existing students': 'Élèves inscrits',
  'General audiences': 'Grand public',
}
const tones = {
  Professional: 'Professionnel',
  Educational: 'Pédagogique',
  Friendly: 'Amical',
  Formal: 'Formel',
  Promotional: 'Promotionnel',
  Motivational: 'Motivant',
  Conversational: 'Conversationnel',
}
const languages = { English: 'Anglais', French: 'Français', 'Bilingual French and English': 'Français et anglais' }
const levels = { 'All levels': 'Tous niveaux', A1: 'A1', A2: 'A2', B1: 'B1', B2: 'B2', TCF: 'TCF', TEF: 'TEF' }
const platforms = ['facebook', 'instagram'] as const
const platformLabel = { facebook: 'Facebook', instagram: 'Instagram' }
const parts: Record<string, [string, string]> = {
  all: ['Complete draft', 'Brouillon complet'],
  title: ['Internal title', 'Titre interne'],
  body: ['Post text', 'Texte de la publication'],
  caption: ['Caption', 'Légende'],
  hashtags: ['Hashtags', 'Mots-dièses'],
  cta: ['Call to action', 'Appel à l’action'],
  headline: ['Graphic headline', 'Titre du visuel'],
  graphicBody: ['Graphic text', 'Texte du visuel'],
  slides: ['Carousel slides', 'Diapositives du carrousel'],
  slide: ['One slide', 'Une diapositive'],
  facebook: ['Facebook caption', 'Légende Facebook'],
  instagram: ['Instagram caption', 'Légende Instagram'],
}
const tabNames = {
  copy: ['Content', 'Contenu'],
  ai: ['AI Studio', 'Studio IA'],
  assets: ['Media & graphics', 'Médias et visuels'],
  accounts: ['Destinations', 'Destinations'],
  preview: ['Preview', 'Aperçu'],
} as const
type Tab = keyof typeof tabNames
const section = panel + ' grid min-w-0 content-start gap-4 p-3 sm:p-5'
const split = 'grid min-w-0 gap-3 sm:grid-cols-2'
const checkStyle = 'flex items-center gap-2 text-sm [&_input]:size-4 [&_input]:shrink-0 [&_input]:accent-accent'
const compact = 'min-h-10 text-sm font-bold text-highlight hover:underline disabled:opacity-50'

function Choice({
  label,
  options,
  value,
  change,
  custom = false,
}: {
  label: string
  options: Record<string, string>
  value: string
  change: (value: string) => void
  custom?: boolean
}) {
  const t = useText()
  const known = Object.hasOwn(options, value)
  return (
    <div className="grid content-start gap-2">
      <Label title={label}>
        <select className={field} value={known ? value : ''} onChange={(e) => change(e.target.value)}>
          {Object.entries(options).map(([en, fr]) => (
            <option key={en} value={en}>
              {t(en, fr)}
            </option>
          ))}
          {(custom || !known) && <option value="">{custom ? t('Custom', 'Personnalisé') : value}</option>}
        </select>
      </Label>
      {!known && custom && (
        <input
          className={field}
          maxLength={200}
          aria-label={label}
          placeholder={t('Enter your own', 'Saisir votre choix')}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </div>
  )
}
function formatPicker(value: Format, update: (value: Format) => void, t: Translator) {
  return (
    <Label title={t('Format', 'Format')}>
      <select className={field} value={value} onChange={(e) => update(e.target.value as Format)}>
        {Object.entries(formats).map(([key, labels]) => (
          <option key={key} value={key}>
            {t(...labels)}
          </option>
        ))}
      </select>
    </Label>
  )
}
function initialContent(data: Data): Content {
  const s = data.settings
  return {
    title: '',
    body: '',
    language: s.language,
    category: 'General announcements',
    level: 'All levels',
    caption: '',
    hashtags: s.hashtags,
    cta: s.cta,
    link: '',
    media: [],
    format: 'text',
    headline: '',
    graphicBody: '',
    slides: [],
    consent: false,
    utm: false,
    targets: s.accounts.filter((id) => data.accounts.some((a) => a._id === id && a.enabled)).map((account) => ({ account })),
  }
}

function trackedLink(content: Content, platform?: Account['platform']) {
  if (!content.link || !content.utm || !platform) return content.link
  try {
    const url = new URL(content.link)
    if (['maboxfrench.in', 'www.maboxfrench.in'].includes(url.hostname)) {
      url.searchParams.set('utm_source', platform)
      url.searchParams.set('utm_medium', 'social')
      url.searchParams.set('utm_campaign', 'campaign-id')
      return url.toString()
    }
  } catch {
    return content.link
  }
  return content.link
}
function warnings(data: Data, copy: Content, account: Account | undefined, message: string, t: Translator) {
  const issues: string[] = []
  const ig = account?.platform === 'instagram'
  if (account?.platform === 'facebook' && copy.format === 'video' && !account.video)
    issues.push(t('Reconnect with Facebook video access.', 'Reconnectez le compte avec l’autorisation vidéo Facebook.'))
  if (
    account &&
    (!account.enabled || account.health !== 'connected' || (account.expires && Date.parse(account.expires) <= Date.now()))
  )
    issues.push(t('Enable or reconnect this account.', 'Activez ou reconnectez ce compte.'))
  if (account && (ig ? !['image', 'carousel', 'reel'].includes(copy.format) : copy.format === 'reel'))
    issues.push(
      ig
        ? t('Use an image, carousel or Reel on Instagram.', 'Utilisez une image, un carrousel ou un Reel sur Instagram.')
        : t('Select Video for Facebook.', 'Sélectionnez Vidéo pour Facebook.')
    )
  if (copy.format === 'text' && !message.trim()) issues.push(t('Enter some text.', 'Saisissez du texte.'))
  if ((copy.link || copy.format === 'link') && !/^https:\/\/\S+$/i.test(copy.link))
    issues.push(t('Enter an HTTPS link.', 'Saisissez un lien HTTPS.'))
  if (ig && (message.length > 2200 || (message.match(/#/g) || []).length > 5))
    issues.push(
      t(
        'Keep the caption within 2,200 characters and five hashtags.',
        'Limitez la légende à 2 200 caractères et cinq mots-dièses.'
      )
    )
  const count = copy.media.length
  if (copy.format === 'carousel' ? count < 2 || count > 10 : count !== (['text', 'link'].includes(copy.format) ? 0 : 1))
    issues.push(t('Check the number of attachments for this format.', 'Vérifiez le nombre de médias pour ce format.'))
  for (const id of copy.media) {
    const m = data.media.find((m) => m._id === id)
    if (!m) {
      issues.push(t('Replace unavailable media.', 'Remplacez les médias indisponibles.'))
      continue
    }
    if (['video', 'reel'].includes(copy.format)) {
      if (
        m.mime !== 'video/mp4' ||
        !m.duration ||
        m.duration < 3 ||
        m.duration > 90 ||
        m.width < 540 ||
        m.width > 1920 ||
        (ig && Math.abs(m.width / m.height - 9 / 16) >= 0.01)
      )
        issues.push(
          t(
            'Use a 3–90 second MP4, 540–1,920 px wide. Use 9:16 for Reels.',
            'Utilisez un MP4 de 3 à 90 secondes, de 540 à 1 920 px de large. Choisissez 9:16 pour les Reels.'
          )
        )
    } else if (
      !m.mime.startsWith('image/') ||
      m.bytes > 8 * 1024 * 1024 ||
      m.width < 320 ||
      m.width > 1440 ||
      m.height < 200 ||
      (ig && (m.mime !== 'image/jpeg' || m.width / m.height < 0.8 || m.width / m.height > 1.91))
    )
      issues.push(
        t(
          'Use images up to 8 MB and 320–1,440 px wide. Instagram requires JPEG between 4:5 and 1.91:1.',
          'Utilisez des images de 8 Mo maximum et de 320 à 1 440 px de large. Instagram exige un JPEG entre 4:5 et 1,91:1.'
        )
      )
  }
  return Array.from(new Set(issues))
}

export function PostPreview({ data, content }: { data: Data; content: Content }) {
  const t = useText()
  const targets = content.targets.length ? content.targets : [{ account: '' }]
  return (
    <div data-no-translate="" className="grid min-w-0 gap-4">
      {!content.targets.length && (
        <p className="text-sm text-muted">
          {t('Select a destination before publishing.', 'Sélectionnez une destination avant la publication.')}
        </p>
      )}
      {targets.map((target) => {
        const account = data.accounts.find((a) => a._id === target.account)
        const copy = { ...content, ...target }
        const url = trackedLink(copy, account?.platform)
        const message = [copy.body, copy.caption, copy.cta, copy.hashtags, copy.format === 'link' ? '' : url]
          .filter(Boolean)
          .join('\n\n')
        const issues = warnings(data, copy, account, message, t)
        if (target.account && !account) issues.push(t('Account missing.', 'Compte introuvable.'))
        return (
          <article key={target.account} className={section}>
            <header className="flex flex-wrap items-center gap-3">
              <span className="grid size-10 place-items-center bg-raised text-xl text-highlight">
                <Icon
                  name={account?.platform === 'instagram' ? 'instagram-line' : account ? 'facebook-circle-line' : 'article-line'}
                />
              </span>
              <div className="min-w-0 grow">
                <h4 className="font-bold">{account?.name || data.settings.brand}</h4>
                <p className="text-xs text-muted">
                  {account && platformLabel[account.platform] + ' · '}
                  {t(...formats[copy.format])}
                </p>
              </div>
              <span className="text-xs tabular-nums text-muted">
                {message.length} {t('characters', 'caractères')}
              </span>
            </header>
            {message && <p className="whitespace-pre-wrap wrap-anywhere">{message}</p>}
            {copy.format === 'link' && <p className="wrap-anywhere text-sm text-highlight">{url}</p>}
            {copy.media.length > 0 && (
              <div className={copy.media.length > 1 ? split : 'mx-auto w-full max-w-md'}>
                {copy.media.map((id, i) => {
                  const media = data.media.find((m) => m._id === id)
                  return media ? (
                    <figure className="grid min-w-0 content-start gap-1" key={id + i}>
                      <MediaPreview media={media} />
                      <figcaption className="truncate text-xs text-muted">
                        {i + 1} · {media.name}
                      </figcaption>
                    </figure>
                  ) : null
                })}
              </div>
            )}
            {issues.map((issue) => (
              <Notice key={issue} error={issue} />
            ))}
          </article>
        )
      })}
    </div>
  )
}

function Destinations({
  data,
  content,
  change,
  refresh,
}: {
  data: Data
  content: Content
  change: (targets: Target[]) => void
  refresh: Props['refresh']
}) {
  const t = useText()
  function patch(account: string, fields: Partial<Copy>) {
    change(
      content.targets.map((old) => {
        if (old.account !== account) return old
        const target = { ...old, ...fields }
        for (const k of Object.keys(fields) as (keyof Copy)[]) if (fields[k] === undefined) delete target[k]
        return target
      })
    )
  }
  return (
    <section className={section}>
      <h3 className="text-xl">{t('Customize by account', 'Personnaliser par compte')}</h3>
      <p className="text-sm text-muted">
        {t(
          'Each account starts with your shared content. Select only the fields you want to change. Set separate delivery times in All Posts.',
          'Chaque compte reprend le contenu commun. Cochez les champs à adapter. Réglez les horaires dans Toutes les publications.'
        )}
      </p>
      {!data.accounts.length && (
        <p>
          {t(
            'Connect an account in Social Accounts. You can still save a draft.',
            'Connectez un compte dans Comptes sociaux. Vous pouvez déjà enregistrer un brouillon.'
          )}
        </p>
      )}
      {data.accounts.map((a) => {
        const target = content.targets.find((v) => v.account === a._id)
        const remove = () => change(content.targets.filter((v) => v.account !== a._id))
        return (
          <article key={a._id} className="grid min-w-0 gap-3 border border-line p-3">
            <label className={checkStyle}>
              <input
                type="checkbox"
                checked={!!target}
                disabled={!a.enabled && !target}
                onChange={(e) => {
                  if (e.target.checked) change([...content.targets, { account: a._id }])
                  else if (
                    !target ||
                    Object.keys(target).length === 1 ||
                    window.confirm(t('Discard this account’s custom settings?', 'Abandonner les réglages propres à ce compte ?'))
                  )
                    remove()
                }}
              />
              <strong>{a.name}</strong> · {platformLabel[a.platform]} {!a.enabled && t('(disabled)', '(désactivé)')}
            </label>
            {target && (
              <>
                {(['format', 'caption', 'hashtags', 'cta', 'link', 'media'] as const).map((key) => {
                  const label =
                    key === 'format'
                      ? t('Format', 'Format')
                      : key === 'media'
                        ? t('Media', 'Médias')
                        : key === 'link'
                          ? t('Link', 'Lien')
                          : t(...parts[key])
                  const override = target[key] !== undefined
                  return (
                    <div key={key} className="grid min-w-0 gap-2 border-t border-line pt-3">
                      <label className={checkStyle}>
                        <input
                          type="checkbox"
                          checked={override}
                          onChange={(e) => patch(a._id, { [key]: e.target.checked ? content[key] : undefined })}
                        />
                        {label}
                      </label>
                      {override &&
                        (key === 'format' ? (
                          formatPicker(target.format!, (v) => patch(a._id, { format: v }), t)
                        ) : key === 'media' ? (
                          <MediaPicker
                            data={data}
                            value={target.media!}
                            onChange={(media) => patch(a._id, { media })}
                            refresh={refresh}
                          />
                        ) : (
                          <textarea
                            aria-label={label + ' · ' + a.name}
                            className={field}
                            rows={key === 'caption' ? 3 : 1}
                            maxLength={key === 'caption' ? 12000 : key === 'link' ? 2000 : 300}
                            value={target[key]}
                            onChange={(e) => patch(a._id, { [key]: e.target.value })}
                          />
                        ))}
                    </div>
                  )
                })}
              </>
            )}
          </article>
        )
      })}
      {content.targets
        .filter((target) => !data.accounts.some((a) => a._id === target.account))
        .map((target) => (
          <button
            className={secondary}
            key={target.account}
            onClick={() => change(content.targets.filter((other) => other !== target))}
          >
            {t('Remove unavailable account', 'Retirer le compte indisponible')}
          </button>
        ))}
    </section>
  )
}

type Suggestions = Record<string, string | string[]>
export default function Editor({ data, post, studio, save, refresh, close }: Props) {
  const t = useText()
  const [tab, setTab] = useState<Tab>(studio ? 'ai' : 'copy')
  const [record, setRecord] = useState(post)
  const [content, setContent] = useState<Content>(() => post?.content ?? initialContent(data))
  const baseline = useRef(content)
  const dirty = JSON.stringify(content) !== JSON.stringify(baseline.current)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState<'' | 'save' | 'ai'>('')
  const [suggestions, setSuggestions] = useState<Suggestions>({})
  const [generatePart, setGeneratePart] = useState('all')
  const [designAfter, setDesignAfter] = useState(false)
  const [settings, setSettings] = useState({
    audience: data.settings.audience,
    tone: data.settings.tone,
    topic: content.title,
    instructions: '',
    country: '',
    length: '100–150 words',
    count: Math.max(1, content.slides.length),
    index: 0,
    tags: true,
    variants: false,
    platforms: platforms.filter((p) =>
      content.targets.some((target) => data.accounts.some((a) => a._id === target.account && a.platform === p))
    ),
  })
  const [slideIndex, setSlideIndex] = useState(0)
  const leaving = useRef(false)
  const discard = t('Leave without saving your draft changes?', 'Quitter sans enregistrer les changements ?')
  useBlocker(() => !leaving.current && Boolean(dirty || busy) && !window.confirm(discard))
  useEffect(() => {
    if (!dirty && !busy) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, busy])
  const update = (patch: Partial<Content>) => {
    setContent((old) => ({ ...old, ...patch }))
    setInfo('')
  }
  function leave() {
    leaving.current = true
    close()
  }
  const history = data.generations.filter((g) => g.post === record?._id && g.result)
  const failed = (e: unknown) => {
    const message = (e as Error).message
    if (/quota|limit/i.test(message)) return t(message, 'Le quota est épuisé. Réessayez plus tard.')
    if (/generation failed|AI is disabled/i.test(message))
      return t(message, 'La génération est indisponible. Vous pouvez continuer à écrire manuellement.')
    if (/testimonial|consent/i.test(message)) return t(message, 'Rédigez les témoignages autorisés manuellement.')
    if (/private information/i.test(message)) return t(message, 'Retirez les informations privées.')
    if (/refresh before|version|conflict|changed|stale/i.test(message))
      return t(message, 'La publication a changé. Copiez vos modifications avant de recharger.')
    return t(message, 'Échec de la requête. Vérifiez votre saisie et votre connexion.')
  }
  function commonOptions() {
    return (
      <>
        <Choice
          label={t('Category', 'Catégorie')}
          value={content.category}
          change={(category) => update({ category })}
          options={categories}
          custom
        />
        <Choice label={t('Level', 'Niveau')} value={content.level} change={(level) => update({ level })} options={levels} />
        <Choice
          label={t('Content language', 'Langue du contenu')}
          value={content.language}
          change={(language) => update({ language })}
          options={languages}
        />
        {formatPicker(content.format, (format) => update({ format }), t)}
      </>
    )
  }
  async function persist(action: 'save' | 'ai', exit = false) {
    if (busy) return
    setError('')
    setInfo('')
    const topic = settings.topic.trim() || content.title.trim()
    if (action === 'ai' && !topic) {
      setError(t('Enter a topic first.', 'Saisissez un sujet.'))
      return
    }
    if (action === 'ai' && generatePart === 'all' && settings.variants && !settings.platforms.length) {
      setError(t('Choose at least one target platform for captions.', 'Choisissez au moins une plateforme pour les légendes.'))
      return
    }
    const draft = action === 'ai' && !content.title.trim() ? { ...content, title: topic.slice(0, 300) } : content
    if (!draft.title.trim()) {
      setTab('copy')
      setError(t('An internal title is required.', 'Saisissez un titre interne.'))
      return
    }
    if (
      [draft.link, ...draft.targets.map((target) => target.link)].some(
        (url) => url && (!URL.canParse(url) || new URL(url).protocol !== 'https:')
      )
    ) {
      setError(t('Use HTTPS links in all destinations.', 'Utilisez des liens HTTPS pour toutes les destinations.'))
      return
    }
    if (
      record?.status === 'approved' &&
      (dirty || action === 'ai') &&
      !window.confirm(
        t(
          'Editing or generating a new version will require approval again. Continue?',
          'La nouvelle version devra être approuvée. Continuer ?'
        )
      )
    )
      return
    setBusy(action)
    try {
      const current = record && !dirty ? record : await save(draft, record)
      setRecord(current)
      baseline.current = current.content
      setContent((old) => (old === content ? current.content : old))
      if (action === 'save') {
        setInfo(
          t(
            'Draft saved. Review or schedule it from All Posts.',
            'Brouillon enregistré. Retrouvez-le dans Toutes les publications pour le valider ou le planifier.'
          )
        )
        if (exit) leave()
      } else {
        const response = await api<{ result: Suggestions; post: Post }>(
          '/admin/marketing/posts/' + current._id + '/generate',
          'POST',
          {
            ...settings,
            topic,
            version: current.__v,
            field: generatePart,
          }
        )
        setRecord(response.post)
        setSuggestions(response.result)
        setSlideIndex(settings.index)
        setInfo(
          t(
            'Suggestions ready. Check the facts before applying them.',
            'Suggestions disponibles. Vérifiez les informations avant de les appliquer.'
          )
        )
        await refresh()
      }
    } catch (e) {
      setError(failed(e))
    } finally {
      setBusy('')
    }
  }
  function apply(generated: Suggestions) {
    if (
      !window.confirm(
        t('Replace the selected fields with these suggestions?', 'Remplacer les champs choisis par ces suggestions ?')
      )
    )
      return
    const next = { ...content }
    const unavailable: string[] = []
    for (const [key, value] of Object.entries(generated)) {
      if (key === 'slides' && Array.isArray(value)) {
        next.slides = value
        continue
      }
      if (typeof value !== 'string') continue
      if (key === 'slide') {
        next.slides = [...next.slides]
        while (next.slides.length <= slideIndex) next.slides.push('')
        next.slides[slideIndex] = value
      } else if (key === 'facebook' || key === 'instagram') {
        const match = (target: Target) => data.accounts.some((a) => a._id === target.account && a.platform === key)
        if (!next.targets.some(match)) unavailable.push(platformLabel[key])
        next.targets = next.targets.map((target) => (match(target) ? { ...target, caption: value } : target))
      } else if (['title', 'body', 'caption', 'hashtags', 'cta', 'headline', 'graphicBody'].includes(key))
        Object.assign(next, { [key]: value })
    }
    update(next)
    setError(
      unavailable.length
        ? t('Choose a destination first for ', 'Sélectionnez d’abord un compte pour ') + unavailable.join(', ')
        : ''
    )
    if (!unavailable.length) {
      setInfo(
        t('Applied to your draft. Save when you finish editing.', 'Suggestions appliquées. Enregistrez après modification.')
      )
      if (designAfter && (generated.headline || generated.graphicBody || generated.slides || generated.slide)) setTab('assets')
    }
  }
  const disabledAI = !data.ai || !data.settings.dailyLimit
  const copyInput = (key: 'title' | 'body' | 'caption' | 'hashtags' | 'link' | 'cta' | 'headline' | 'graphicBody', rows = 1) => (
    <Label title={key === 'link' ? t('HTTPS link', 'Lien HTTPS') : t(...parts[key])}>
      {rows === 1 ? (
        <input
          className={field}
          required={key === 'title'}
          type={key === 'link' ? 'url' : 'text'}
          value={content[key]}
          maxLength={key === 'link' ? 2000 : 300}
          onChange={(e) => update({ [key]: e.target.value })}
        />
      ) : (
        <textarea
          className={field}
          rows={rows}
          maxLength={12000}
          value={content[key]}
          onChange={(e) => update({ [key]: e.target.value })}
        />
      )}
    </Label>
  )

  return (
    <div className="grid min-w-0 gap-4" data-no-translate="">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-muted">
              {record ? t('Revision', 'Version') + ' ' + record.revision : t('New draft', 'Nouveau brouillon')} ·{' '}
              {dirty
                ? t('Unsaved changes', 'Modifications non enregistrées')
                : record
                  ? t('Saved', 'Enregistré')
                  : t('Private', 'Privé')}
            </p>
            <h3 className="wrap-anywhere text-xl">{content.title || t('Untitled post', 'Publication sans titre')}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className={secondary}
              disabled={!!busy}
              onClick={() => {
                if (!dirty || window.confirm(discard)) leave()
              }}
            >
              {t('Close', 'Fermer')}
            </button>
            <button className={primary} disabled={!!busy} onClick={() => persist('save')}>
              <Icon name="save-line" />
              {busy === 'save' ? t('Saving…', 'Enregistrement…') : t('Save draft', 'Enregistrer le brouillon')}
            </button>
          </div>
        </div>
        <div
          role="group"
          aria-label={t('Editor sections', 'Sections de l’éditeur')}
          className="flex flex-wrap gap-1 border-b border-line pb-2"
        >
          {(Object.keys(tabNames) as Tab[]).map((key) => (
            <button
              key={key}
              disabled={busy === 'save'}
              aria-pressed={tab === key}
              className={
                'min-h-11 border-b-2 px-3 py-1 text-sm font-bold ' +
                (tab === key ? 'border-accent bg-raised text-highlight' : 'border-transparent text-muted hover:text-ink')
              }
              onClick={() => setTab(key)}
            >
              {t(tabNames[key][0], tabNames[key][1])}
            </button>
          ))}
        </div>
        <Notice success={info} error={error} />
        {busy === 'ai' && (
          <p role="status" className="text-sm text-highlight motion-safe:animate-pulse">
            {t('Generating suggestions. You can keep editing.', 'Génération en cours. Vous pouvez continuer à écrire.')}
          </p>
        )}
      </header>

      {tab === 'copy' && (
        <section className={section}>
          <h3 className="text-xl">{t('Shared content', 'Contenu commun')}</h3>
          {copyInput('title')}
          <div className={split}>{commonOptions()}</div>
          {copyInput('body', 6)}
          {copyInput('caption', 3)}
          <p className="text-sm text-muted">
            {t(
              'The text and caption appear together in the published post.',
              'Le texte et la légende apparaîtront ensemble dans la publication.'
            )}
          </p>
          <div className={split}>
            {copyInput('hashtags')}
            {copyInput('cta')}
          </div>
          {copyInput('link')}
          <label className={checkStyle}>
            <input type="checkbox" checked={content.utm} onChange={(e) => update({ utm: e.target.checked })} />
            {t('Add campaign tags to Mabox French links', 'Ajouter des paramètres de campagne aux liens Mabox French')}
          </label>
          <label className={checkStyle}>
            <input type="checkbox" checked={content.consent} onChange={(e) => update({ consent: e.target.checked })} />
            {t(
              'I have documented permission to publish any student stories or likenesses used.',
              'Je dispose d’une autorisation écrite pour publier les témoignages et images des élèves concernés.'
            )}
          </label>
          {!!record?.history?.length && (
            <details>
              <summary className="cursor-pointer py-2 font-bold">{t('Previous drafts', 'Versions précédentes')}</summary>
              {[...record.history].reverse().map((h) => (
                <div key={h.revision} className="flex items-center justify-between gap-2 border-t border-line py-1 text-sm">
                  <span>
                    {h.revision} · {h.content.title}
                  </span>
                  <button
                    className={compact}
                    onClick={() => {
                      if (
                        window.confirm(
                          t('Replace the current draft with this revision?', 'Remplacer le brouillon actuel par cette version ?')
                        )
                      )
                        update(h.content)
                    }}
                  >
                    {t('Restore', 'Restaurer')}
                  </button>
                </div>
              ))}
            </details>
          )}
        </section>
      )}

      {tab === 'ai' && (
        <section className={section}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xl">
              <Icon name="sparkling-line" />
              {t('AI Studio', 'Studio IA')}
            </h3>
            <span className="text-sm text-muted">
              {data.used}/{data.settings.dailyLimit} · {t('requests today', 'requêtes aujourd’hui')}
            </span>
          </div>
          <p className="text-sm text-muted">
            {t(
              'Generating saves your draft and sends the text to Gemini. Omit personal information and student data. Every AI-assisted post requires approval.',
              'La génération enregistre le brouillon et transmet le texte à Gemini. Excluez les données personnelles et les dossiers d’élèves. Une validation est obligatoire pour chaque publication assistée par IA.'
            )}
          </p>
          {disabledAI && (
            <Notice
              error={t(
                'Enable Gemini and set a daily limit in Settings. Manual editing is available.',
                'Activez Gemini et définissez une limite quotidienne dans Paramètres. La rédaction manuelle reste disponible.'
              )}
            />
          )}
          <Label title={t('Topic', 'Sujet')}>
            <input
              className={field}
              value={settings.topic}
              maxLength={500}
              placeholder={
                content.title || t('Example: choosing between être and avoir', 'Exemple : choisir entre être et avoir')
              }
              onChange={(e) => setSettings({ ...settings, topic: e.target.value })}
            />
          </Label>
          <div className={split}>
            {commonOptions()}
            <Choice
              label={t('Audience', 'Public')}
              options={audiences}
              value={settings.audience}
              change={(audience) => setSettings({ ...settings, audience })}
              custom
            />
            <Choice
              label={t('Tone', 'Ton')}
              options={tones}
              value={settings.tone}
              change={(tone) => setSettings({ ...settings, tone })}
              custom
            />
            <Label title={t('Target country or region', 'Pays ou région cible')}>
              <input
                className={field}
                value={settings.country}
                maxLength={100}
                onChange={(e) => setSettings({ ...settings, country: e.target.value })}
              />
            </Label>
            <Choice
              label={t('Length', 'Longueur')}
              value={settings.length}
              options={{ '30–50 words': '30–50 mots', '100–150 words': '100–150 mots', '200–300 words': '200–300 mots' }}
              change={(length) => setSettings({ ...settings, length: length.slice(0, 80) })}
              custom
            />
            {copyInput('cta')}
            <Label title={t('Slide count', 'Nombre de diapositives')}>
              <select
                className={field}
                value={settings.count}
                onChange={(e) => setSettings({ ...settings, count: Number(e.target.value) })}
              >
                {Array.from({ length: 10 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </Label>
          </div>
          <Label title={t('Custom instructions', 'Instructions personnalisées')}>
            <textarea
              rows={3}
              className={field}
              maxLength={2000}
              value={settings.instructions}
              onChange={(e) => setSettings({ ...settings, instructions: e.target.value })}
            />
          </Label>
          <fieldset className="flex flex-wrap gap-4">
            <legend className="mb-2 text-sm font-bold">{t('Target platforms', 'Plateformes cibles')}</legend>
            {platforms.map((p) => (
              <label className={checkStyle} key={p}>
                <input
                  type="checkbox"
                  checked={settings.platforms.includes(p)}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      platforms: e.target.checked ? [...settings.platforms, p] : settings.platforms.filter((v) => v !== p),
                    })
                  }
                />
                {platformLabel[p]}
              </label>
            ))}
          </fieldset>
          <div className={split}>
            <Label title={t('Generate or regenerate', 'Générer ou régénérer')}>
              <select className={field} value={generatePart} onChange={(e) => setGeneratePart(e.target.value)}>
                {Object.entries(parts).map(([key, labels]) => (
                  <option value={key} key={key}>
                    {t(...labels)}
                  </option>
                ))}
              </select>
            </Label>
            {generatePart === 'slide' && (
              <Label title={t('Slide number', 'Numéro de diapositive')}>
                <select
                  className={field}
                  value={settings.index}
                  onChange={(e) => setSettings({ ...settings, index: Number(e.target.value) })}
                >
                  {Array.from({ length: Math.min(10, content.slides.length + 1) }, (_, i) => (
                    <option key={i} value={i}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </Label>
            )}
            {generatePart === 'all' && (
              <div className="grid gap-2">
                <label className={checkStyle}>
                  <input
                    type="checkbox"
                    checked={settings.tags}
                    onChange={(e) => setSettings({ ...settings, tags: e.target.checked })}
                  />
                  {t('Include hashtags', 'Inclure les mots-dièses')}
                </label>
                <label className={checkStyle}>
                  <input
                    type="checkbox"
                    checked={settings.variants}
                    onChange={(e) => setSettings({ ...settings, variants: e.target.checked })}
                  />
                  {t('Include platform captions', 'Inclure les légendes par plateforme')}
                </label>
              </div>
            )}
          </div>
          {['all', 'slides', 'slide', 'headline', 'graphicBody'].includes(generatePart) && (
            <label className={checkStyle}>
              <input type="checkbox" checked={designAfter} onChange={(e) => setDesignAfter(e.target.checked)} />
              {t(
                'Open branded graphic generation after applying the copy',
                'Ouvrir la création de visuels après application du texte'
              )}
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              className={primary}
              disabled={!!busy || disabledAI || data.used >= data.settings.dailyLimit}
              onClick={() => persist('ai')}
            >
              {busy === 'ai' ? t('Generating…', 'Génération…') : t('Save and generate', 'Enregistrer et générer')}
            </button>
            <button className={secondary} onClick={() => setTab('assets')}>
              {t('Design a graphic', 'Créer un visuel')}
            </button>
          </div>
          <Notice error={error} />
          {Object.keys(suggestions).length > 0 && (
            <div className="grid gap-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold">{t('Review suggestions', 'Vérifier les suggestions')}</h4>
                <button className={secondary} onClick={() => apply(suggestions)}>
                  {t('Apply all', 'Tout appliquer')}
                </button>
              </div>
              {Object.entries(suggestions).map(([key, value]) => (
                <div key={key} className="bg-raised px-3 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm">{parts[key] ? t(...parts[key]) : key}</strong>
                    <button className={compact} onClick={() => apply({ [key]: value })}>
                      {t('Apply', 'Appliquer')}
                    </button>
                  </div>
                  {key === 'slide' && (
                    <Label title={t('Destination slide', 'Diapositive cible')}>
                      <select className={field} value={slideIndex} onChange={(e) => setSlideIndex(Number(e.target.value))}>
                        {Array.from({ length: Math.min(10, Math.max(slideIndex + 1, content.slides.length + 1)) }, (_, i) => (
                          <option key={i} value={i}>
                            {i + 1}
                          </option>
                        ))}
                      </select>
                    </Label>
                  )}
                  <p className="whitespace-pre-wrap wrap-anywhere text-sm">{Array.isArray(value) ? value.join('\n\n') : value}</p>
                </div>
              ))}
            </div>
          )}
          {record?.ai && history.length > 0 && (
            <details>
              <summary className="cursor-pointer font-bold">{t('Generation history', 'Historique de génération')}</summary>
              {history.map((g) => (
                <div key={g._id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line text-sm">
                  <span>
                    {parts[g.field] ? t(...parts[g.field]) : g.field} · {new Date(g.createdAt).toLocaleString()} · {g.model}
                  </span>
                  <button className={compact} onClick={() => setSuggestions(g.result!)}>
                    {t('Review', 'Examiner')}
                  </button>
                </div>
              ))}
            </details>
          )}
        </section>
      )}

      <div hidden={tab !== 'assets'}>
        <div className="grid min-w-0 gap-4">
          <section className={section}>
            <h3 className="text-xl">{t('Attachments', 'Pièces jointes')}</h3>
            {formatPicker(content.format, (format) => update({ format }), t)}
            <MediaPicker data={data} refresh={refresh} value={content.media} onChange={(media) => update({ media })} />
          </section>
          <section className={section}>
            <h3 className="text-xl">{t('Graphic content', 'Contenu du visuel')}</h3>
            {copyInput('headline')}
            {copyInput('graphicBody', 3)}
            {content.slides.map((slide, index) => (
              <div key={index} className="grid gap-1">
                <Label title={t('Slide ', 'Diapositive ') + (index + 1)}>
                  <textarea
                    className={field}
                    rows={3}
                    maxLength={1200}
                    value={slide}
                    onChange={(e) => update({ slides: content.slides.map((v, i) => (index === i ? e.target.value : v)) })}
                  />
                </Label>
                <button
                  className={compact + ' justify-self-end'}
                  onClick={() => update({ slides: content.slides.filter((_, i) => i !== index) })}
                >
                  {t('Remove slide', 'Retirer la diapositive')}
                </button>
              </div>
            ))}
            <button
              className={secondary + ' justify-self-start'}
              disabled={content.slides.length >= 10}
              onClick={() => update({ slides: [...content.slides, ''] })}
            >
              {t('Add a slide', 'Ajouter une diapositive')}
            </button>
            <GraphicEditor
              data={data}
              post={record}
              content={content}
              refresh={refresh}
              onAdd={(ids) => {
                if (new Set([...content.media, ...ids]).size > 10) {
                  setError(
                    t(
                      'Your graphics were saved in the media library. Remove attachments to stay within ten items.',
                      'Vos visuels sont dans la médiathèque. Retirez des médias pour respecter la limite de dix.'
                    )
                  )
                  return
                }
                setContent((old) => {
                  const media = Array.from(new Set([...old.media, ...ids])).slice(0, 10)
                  return { ...old, media, format: media.length > 1 ? 'carousel' : 'image' }
                })
              }}
            />
          </section>
        </div>
      </div>

      {tab === 'accounts' && (
        <Destinations data={data} refresh={refresh} content={content} change={(targets) => update({ targets })} />
      )}
      {tab === 'preview' && (
        <>
          <PostPreview data={data} content={content} />
          <p className="text-sm text-muted">
            {t(
              'Saving keeps this post private. Use All Posts to review, approve, schedule or publish.',
              'Le brouillon reste privé. Ouvrez Toutes les publications pour vérifier, approuver, planifier ou publier.'
            )}
          </p>
        </>
      )}
      <footer className="flex flex-wrap items-center justify-end gap-2">
        <button disabled={!!busy} className={secondary} onClick={() => persist('save')}>
          {t('Save draft', 'Enregistrer le brouillon')}
        </button>
        {tab === 'preview' ? (
          <button disabled={!!busy} className={primary} onClick={() => persist('save', true)}>
            {t('Save and open All Posts', 'Enregistrer et voir toutes les publications')}
          </button>
        ) : (
          <button
            className={primary}
            onClick={() => setTab(tab === 'ai' ? 'copy' : tab === 'copy' ? 'assets' : tab === 'assets' ? 'accounts' : 'preview')}
          >
            {tab === 'ai'
              ? t('Edit content', 'Modifier le contenu')
              : tab === 'copy'
                ? t('Media & graphics', 'Médias et visuels')
                : tab === 'assets'
                  ? t('Destinations', 'Destinations')
                  : t('Preview', 'Aperçu')}
            <Icon name="arrow-right-line" />
          </button>
        )}
      </footer>
    </div>
  )
}
