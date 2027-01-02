import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { api } from '../api'
import { useLanguage } from '../localization'
import { Icon, Label, Notice, danger, field, panel, primary, secondary } from '../ui'
import type { Content, Data, Design, Media, Post } from './types'

type Context = { data: Data; refresh: () => Promise<void> }
type Selection = { value: string[]; onChange: (ids: string[]) => void }
const base = '/admin/marketing'
const row = 'flex flex-wrap items-center gap-2'
const section = panel + ' grid min-w-0 content-start gap-3 p-3 sm:p-4'
const columns = 'grid min-w-0 gap-3 sm:grid-cols-2'
const dimensions = ['1080x1080', '1080x1350', '1080x1920', '1200x630']
const presetLabels: Record<string, string> = {
  'Word of the day': 'Mot du jour',
  Grammar: 'Grammaire',
  Conjugation: 'Conjugaison',
  'Common mistakes': 'Erreurs fréquentes',
  Expressions: 'Expressions',
  Quiz: 'Quiz',
  Courses: 'Cours',
  Admissions: 'Admissions',
  Testimonials: 'Témoignages',
  Motivation: 'Motivation',
  Announcement: 'Annonce',
  'Educational carousel': 'Carrousel pédagogique',
}
const errors: Record<string, string> = {
  'Too many files selected.': 'Trop de fichiers sélectionnés.',
  'Media in use': 'Ce fichier est utilisé par une publication ou un modèle.',
  'Unsupported file': 'Ce format de fichier est incompatible.',
  'Cannot inspect media. Check ffprobe and file format': 'Impossible de vérifier le fichier. Vérifiez le format et ffprobe.',
  'Invalid dimensions': 'Dimensions incorrectes.',
  'Invalid image': 'Image incorrecte.',
  'Use H.264 MP4 with AAC audio': 'Utilisez un fichier MP4 H.264 avec une piste audio AAC.',
  'Increase text contrast': 'Augmentez le contraste du texte.',
  'Shorten text to fit': 'Raccourcissez le texte ou choisissez un plus grand format.',
  'Shorten brand details': 'Raccourcissez les coordonnées dans les paramètres.',
  'Image unavailable': 'Image indisponible.',
  'Graphic text required': 'Ajoutez du texte au visuel.',
  'Unsupported template size': 'Ce modèle ne prend pas en charge ce format.',
}

function useText() {
  const french = useLanguage() === 'fr'
  return (en: string, fr: string) => (french ? fr : en)
}

function useTask() {
  const t = useText()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  async function run(action: () => Promise<void>, message = '') {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await action()
      setSuccess(message)
    } catch (e) {
      const reason = (e as Error).message
      setError(t(reason, errors[reason] ?? 'Opération impossible. Vérifiez les données et réessayez.'))
    } finally {
      setBusy(false)
    }
  }
  return { busy, run, notice: <Notice error={error} success={success} /> }
}

function BlobImage({ blob, alt, className, video = false }: { blob: Blob; alt: string; className: string; video?: boolean }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const local = URL.createObjectURL(blob)
    setUrl(local)
    return () => URL.revokeObjectURL(local)
  }, [blob])
  if (!url) return null
  return video ? (
    <video src={url} aria-label={alt} controls className={className} />
  ) : (
    <img src={url} alt={alt} className={className} />
  )
}

// Authenticated files stay in memory for the lifetime of a visible preview.
export function MediaPreview({ media, compact = false }: { media: Media; compact?: boolean }) {
  const t = useText()
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  const [result, setResult] = useState<{ id: string; blob?: Blob }>()
  const video = media.mime.startsWith('video/')
  const id = media._id
  useEffect(() => {
    if (!ref.current || !('IntersectionObserver' in window)) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!visible || (video && compact) || result?.id === id) return
    let active = true
    void api<Blob>(base + '/media/' + id, 'GET', undefined, false, true).then(
      (blob) => {
        if (active) setResult({ id, blob })
      },
      () => {
        if (active) setResult({ id })
      }
    )
    return () => {
      active = false
    }
  }, [compact, id, result?.id, video, visible])
  return (
    <span ref={ref} className="grid min-h-12 w-full place-items-center overflow-hidden bg-canvas text-muted">
      {compact && video ? (
        <span className="grid min-h-24 place-items-center text-2xl">
          <Icon name="film-line" />
        </span>
      ) : result?.id !== id ? (
        <span className="block min-h-12 w-full bg-raised motion-safe:animate-pulse" />
      ) : result.blob ? (
        <BlobImage
          blob={result.blob}
          alt={media.name}
          video={video}
          className={compact ? 'h-28 w-full object-contain' : 'max-h-[52vh] w-full object-contain'}
        />
      ) : (
        <span className="text-xs">{t('Preview unavailable', 'Aperçu indisponible')}</span>
      )}
    </span>
  )
}

export function Thumbnail({ id, media }: { id: string; media: Media[] }) {
  const item = media.find((m) => m._id === id)
  return item ? <MediaPreview compact media={item} /> : null
}

function Upload({
  refresh,
  onUploaded,
  remaining,
  lock,
}: Pick<Context, 'refresh'> & { onUploaded?: (ids: string[]) => void; remaining: number; lock?: (locked: boolean) => void }) {
  const t = useText()
  const { run, busy, notice } = useTask()
  const [progress, setProgress] = useState(0)
  async function upload(files: File[]) {
    if (!files.length) return
    setProgress(0)
    lock?.(true)
    await run(
      async () => {
        if (files.length > remaining) throw Error('Too many files selected.')
        const ids: string[] = []
        try {
          for (const file of files) {
            if (file.size > 100 * 1024 * 1024 || !['image/jpeg', 'image/png', 'video/mp4'].includes(file.type))
              throw Error('Unsupported file')
            const body = new FormData()
            body.append('file', file)
            const uploaded = await api<Media>(base + '/media', 'POST', body, false, false, (percent) =>
              setProgress(Math.round((ids.length * 100 + percent) / files.length))
            )
            ids.push(uploaded._id)
          }
        } finally {
          if (ids.length) {
            onUploaded?.(ids)
            await refresh()
          }
        }
      },
      t('Upload complete.', 'Importation terminée.')
    )
    lock?.(false)
  }
  return (
    <div className="grid min-w-0 gap-2">
      <label
        className={secondary + ' relative cursor-pointer border-dashed focus-within:outline-2 focus-within:outline-highlight'}
      >
        <Icon name="upload-cloud-line" />
        {t('Upload media', 'Importer des fichiers')}
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,video/mp4"
          disabled={busy || remaining < 1}
          className="sr-only"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            void upload(files)
          }}
        />
      </label>
      <p className="text-xs text-muted">JPEG · PNG · MP4 (H.264/AAC) · {t('100 MB per file', '100 Mo par fichier')}</p>
      {busy && (
        <progress aria-label={t('Uploading', 'Importation')} className="w-full accent-accent" value={progress} max={100} />
      )}
      {notice}
    </div>
  )
}

function localDay(date: string) {
  const d = new Date(date)
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

function Browser({ media, selected, pick }: { media: Media[]; selected: string[]; pick: (item: Media) => void }) {
  const t = useText()
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [source, setSource] = useState('')
  const [folder, setFolder] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [limit, setLimit] = useState(8)
  const list = media.filter(
    (m) =>
      m.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      m.mime.startsWith(type) &&
      (!source || m.source === source) &&
      (!folder || m.folder === folder) &&
      (!from || localDay(m.createdAt) >= from) &&
      (!to || localDay(m.createdAt) <= to)
  )
  return (
    <div className="grid min-w-0 gap-3">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className={field}
        aria-label={t('Search library', 'Rechercher un fichier')}
        placeholder={t('Search by name', 'Rechercher par nom')}
      />
      <details className="group">
        <summary className="cursor-pointer text-sm text-highlight">
          {t('Filters', 'Filtres')} · {list.length}/{media.length}
        </summary>
        <div className={columns + ' mt-3'}>
          <Label title={t('File type', 'Type de fichier')}>
            <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t('All files', 'Tous les fichiers')}</option>
              <option value="image">Images</option>
              <option value="video">{t('Videos', 'Vidéos')}</option>
            </select>
          </Label>
          <Label title="Source">
            <select className={field} value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="">{t('All sources', 'Toutes les sources')}</option>
              <option value="upload">{t('Uploads', 'Importations')}</option>
              <option value="graphic">{t('Graphics', 'Visuels')}</option>
            </select>
          </Label>
          <Label title={t('From', 'Du')}>
            <input type="date" className={field} value={from} onChange={(e) => setFrom(e.target.value)} />
          </Label>
          <Label title={t('To', 'Au')}>
            <input type="date" className={field} value={to} onChange={(e) => setTo(e.target.value)} />
          </Label>
          <Label title={t('Folder', 'Dossier')}>
            <select className={field} value={folder} onChange={(e) => setFolder(e.target.value)}>
              <option value="">{t('All folders', 'Tous les dossiers')}</option>
              {Array.from(new Set(media.map((m) => m.folder).filter(Boolean))).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </Label>
          <button
            type="button"
            className={secondary + ' self-end'}
            onClick={() => {
              setQuery('')
              setType('')
              setSource('')
              setFrom('')
              setTo('')
              setFolder('')
            }}
          >
            {t('Reset', 'Réinitialiser')}
          </button>
        </div>
      </details>
      {!list.length && <p className="py-4 text-sm text-muted">{t('No files found.', 'Aucun fichier trouvé.')}</p>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(8.5rem,100%),1fr))] gap-2">
        {list.slice(0, limit).map((m) => (
          <button
            key={m._id}
            type="button"
            aria-pressed={selected.includes(m._id)}
            className="grid min-w-0 content-start gap-2 border border-line p-2 text-left text-sm hover:border-highlight aria-pressed:border-highlight aria-pressed:bg-raised"
            onClick={() => pick(m)}
          >
            <MediaPreview media={m} compact />
            <span className="truncate font-bold">
              {selected.includes(m._id) && '✓ '}
              {m.name}
            </span>
            <span className="text-xs text-muted">
              {m.width} × {m.height} · {m.mime.split('/')[1].toUpperCase()}
            </span>
          </button>
        ))}
      </div>
      {list.length > limit && (
        <button type="button" className={secondary} onClick={() => setLimit(limit + 8)}>
          {t('Load more', 'Afficher plus')}
        </button>
      )}
    </div>
  )
}

function MediaDetails({
  item,
  refresh,
  close,
  owner,
}: { item: Media; close: () => void; owner?: string } & Pick<Context, 'refresh'>) {
  const t = useText()
  const [name, setName] = useState(item.name)
  const [folder, setFolder] = useState(item.folder ?? '')
  const { busy, run, notice } = useTask()
  const path = base + '/media/' + item._id
  const dirty = name !== item.name || folder !== (item.folder ?? '')
  useDiscardProtection(dirty)
  return (
    <fieldset className={section} disabled={busy}>
      <div className={row + ' justify-between'}>
        <h3 className="text-xl">{t('File details', 'Détails du fichier')}</h3>
        <button
          type="button"
          className={secondary}
          onClick={() => {
            if (!dirty || confirm(t('Discard unsaved changes?', 'Abandonner les modifications ?'))) close()
          }}
        >
          {t('Close', 'Fermer')}
        </button>
      </div>
      <MediaPreview media={item} />
      <p className="text-sm text-muted">
        {item.mime} · {item.width} × {item.height} · {(item.bytes / 1048576).toFixed(2)} {t('MB', 'Mo')}{' '}
        {item.duration ? '· ' + item.duration.toFixed(1) + ' s' : ''} · {localDay(item.createdAt)}
      </p>
      <p className="text-sm text-muted">
        {item.source === 'upload' ? t('Upload', 'Importation') : t('Graphic', 'Visuel')} {owner && '· ' + owner}
      </p>
      <div className={columns}>
        <Label title={t('File name', 'Nom du fichier')}>
          <input className={field} maxLength={140} value={name} onChange={(e) => setName(e.target.value)} />
        </Label>
        <Label title={t('Folder', 'Dossier')}>
          <input className={field} maxLength={80} value={folder} onChange={(e) => setFolder(e.target.value)} />
        </Label>
      </div>
      <div className={row}>
        <button
          type="button"
          className={primary}
          disabled={!name.trim()}
          onClick={() =>
            run(
              async () => {
                await api(path, 'PATCH', { name, folder })
                await refresh()
              },
              t('File updated.', 'Fichier mis à jour.')
            )
          }
        >
          {t('Save changes', 'Enregistrer')}
        </button>
        <button
          type="button"
          className={danger}
          onClick={() => {
            if (confirm(t('Remove this file from the library?', 'Retirer ce fichier de la bibliothèque ?')))
              void run(async () => {
                await api(path, 'DELETE')
                await refresh()
                close()
              })
          }}
        >
          {t('Delete', 'Supprimer')}
        </button>
      </div>
      {notice}
    </fieldset>
  )
}

export function Library({ data, refresh }: Context) {
  const [selected, setSelected] = useState('')
  const item = data.media.find((m) => m._id === selected)
  return (
    <div className="grid gap-4">
      <Upload refresh={refresh} remaining={Number.MAX_SAFE_INTEGER} />
      {item ? (
        <MediaDetails
          key={selected}
          item={item}
          owner={data.owners[item.owner]}
          refresh={refresh}
          close={() => setSelected('')}
        />
      ) : (
        <Browser media={data.media} selected={[]} pick={(m) => setSelected(m._id)} />
      )}
    </div>
  )
}

export function MediaPicker({ data, value, onChange, refresh }: Context & Selection) {
  const t = useText()
  const [uploading, setUploading] = useState(false)
  function move(from: number, to: number) {
    const copy = value.slice()
    copy.splice(to, 0, copy.splice(from, 1)[0])
    onChange(copy)
  }
  return (
    <fieldset className="grid min-w-0 gap-3" disabled={uploading}>
      {value.map((id, i) => (
        <div key={id + i} className="flex flex-wrap items-center gap-1 border-b border-line pb-2">
          <span className="min-w-24 flex-1 truncate text-sm">
            {i + 1}. {data.media.find((m) => m._id === id)?.name ?? t('Unavailable', 'Indisponible')}
          </span>
          <button
            type="button"
            className={secondary}
            aria-label={t('Move up', 'Monter')}
            disabled={!i}
            onClick={() => move(i, i - 1)}
          >
            ↑
          </button>
          <button
            type="button"
            className={secondary}
            aria-label={t('Move down', 'Descendre')}
            disabled={i === value.length - 1}
            onClick={() => move(i, i + 1)}
          >
            ↓
          </button>
          <button
            type="button"
            className={secondary}
            aria-label={t('Remove', 'Retirer')}
            onClick={() => onChange(value.filter((_, index) => index !== i))}
          >
            ×
          </button>
        </div>
      ))}
      <Upload
        refresh={refresh}
        lock={setUploading}
        remaining={10 - value.length}
        onUploaded={(ids) => onChange([...value, ...ids])}
      />
      <details>
        <summary className="cursor-pointer py-2 text-sm font-bold text-highlight">
          {t('Choose from library', 'Choisir dans la bibliothèque')} · {value.length}/10
        </summary>
        <Browser
          selected={value}
          media={data.media}
          pick={(m) => {
            if (value.includes(m._id)) onChange(value.filter((id) => id !== m._id))
            else if (value.length < 10) onChange([...value, m._id])
          }}
        />
      </details>
    </fieldset>
  )
}

type Artwork = { design: Design; size: string; type: string; headline: string; body: string; cta: string; post?: string }

function GraphicPreview({
  images,
  save,
  label,
  disabled,
}: {
  images: Artwork[]
  save: () => Promise<void>
  label: string
  disabled?: boolean
}) {
  const t = useText()
  const [preview, setPreview] = useState<{ key: string; blobs: Blob[] }>()
  const [progress, setProgress] = useState('')
  const { busy, run, notice } = useTask()
  const key = JSON.stringify(images)
  const current = preview?.key === key ? preview : undefined
  function render() {
    void run(async () => {
      const blobs: Blob[] = []
      for (const image of images) {
        setProgress(t('Rendering', 'Création') + ' ' + (blobs.length + 1) + '/' + images.length)
        blobs.push(await api<Blob>(base + '/graphics', 'POST', image, false, true))
      }
      setPreview({ key, blobs })
    })
  }
  return (
    <div className="grid min-w-0 gap-3" aria-busy={busy}>
      {current && (
        <div className={images.length > 1 ? columns : 'grid min-w-0'}>
          {current.blobs.map((blob, i) => (
            <figure key={i} className="grid gap-1 bg-canvas p-2">
              <BlobImage blob={blob} className="mx-auto max-h-[54vh] w-full object-contain" alt={images[i].headline} />
              <figcaption className="text-center text-xs text-muted">
                {i + 1} / {images.length} · {images[i].size} · {images[i].type.toUpperCase()}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <div className={row}>
        <button type="button" className={secondary} disabled={!images.length || !images[0].size || busy} onClick={render}>
          <Icon name="eye-line" />
          {current ? t('Render again', 'Recréer') : t('Preview', 'Aperçu')}
        </button>
        <button
          type="button"
          className={primary}
          disabled={busy || disabled || !current}
          onClick={() => {
            setProgress(t('Saving…', 'Enregistrement…'))
            void run(
              async () => {
                await save()
                setPreview(undefined)
              },
              t('Saved.', 'Enregistré.')
            )
          }}
        >
          {label}
        </button>
      </div>
      {busy && (
        <p role="status" className="text-sm text-muted">
          {progress}
        </p>
      )}
      {!busy && !current && (
        <p className="text-xs text-muted">
          {t('Preview the latest changes before saving.', 'Vérifiez l’aperçu des dernières modifications avant d’enregistrer.')}
        </p>
      )}
      {notice}
    </div>
  )
}

function Sizes({ sizes, size, select }: { sizes: string[]; size: string; select: (size: string) => void }) {
  const t = useText()
  return (
    <Label title={t('Dimensions in pixels', 'Dimensions en pixels')}>
      <select className={field} value={size} onChange={(e) => select(e.target.value)}>
        {sizes.map((s) => (
          <option key={s} value={s}>
            {s.replace('x', ' × ')}
          </option>
        ))}
      </select>
    </Label>
  )
}

export function GraphicEditor({
  data,
  post,
  content,
  onAdd,
  refresh,
}: Context & {
  post?: Post
  content: Content
  onAdd: (ids: string[]) => void
}) {
  const t = useText()
  const [choice, setChoice] = useState(data.settings.template)
  const [size, setSize] = useState(data.settings.size)
  const [type, setType] = useState('jpeg')
  const [slideMode, setSlideMode] = useState('all')
  const [overrides, setOverrides] = useState<Partial<Pick<Artwork, 'headline' | 'body' | 'cta'>>>({})
  const [saved, setSaved] = useState<Record<string, string>>({})
  const designs = [
    ...data.templates
      .filter((item) => item.design.enabled)
      .map((item) => ({ key: item._id, design: item.design, name: item.design.name })),
    ...data.presets.map((d) => ({ key: d.name, design: d, name: t(d.name, presetLabels[d.name] ?? d.name) })),
  ]
  const selected = designs.find((o) => o.key === choice) ?? designs[0]
  if (!selected) return <Notice error={t('No templates available.', 'Aucun modèle disponible.')} />
  const design = selected.design
  const headline = overrides.headline ?? (content.headline || content.title)
  const body = overrides.body ?? (content.graphicBody || content.body)
  const cta = overrides.cta ?? content.cta
  const mode =
    slideMode === 'all' || slideMode === 'single' || content.slides[Number(slideMode)] !== undefined ? slideMode : 'all'
  const useSlides = mode !== 'single' && content.slides.length > 0
  const items = useSlides ? (mode === 'all' ? content.slides : [content.slides[Number(mode)]]) : [body]
  const actualSize = design.sizes.includes(size) ? size : design.sizes[0]
  const images = items.map((text) => ({ design, size: actualSize, type, headline, body: text, cta, post: post?._id }))
  async function attach() {
    const ids: string[] = []
    try {
      for (const image of images) {
        const key = JSON.stringify(image)
        if (saved[key] && data.media.some((m) => m._id === saved[key])) {
          ids.push(saved[key])
          continue
        }
        const media = await api<Media>(base + '/graphics', 'POST', { ...image, save: true })
        ids.push(media._id)
        setSaved((previous) => ({ ...previous, [key]: media._id }))
      }
      onAdd(ids)
    } finally {
      if (ids.length) await refresh()
    }
  }
  return (
    <div className={section}>
      <div className={row + ' justify-between'}>
        <h3 className="text-xl">{t('Branded graphic', 'Visuel de marque')}</h3>
        <button type="button" className={secondary} onClick={() => setOverrides({})}>
          {t('Use post text', 'Reprendre le texte de la publication')}
        </button>
      </div>
      <Label title={t('Template', 'Modèle')}>
        <select className={field} value={selected.key} onChange={(e) => setChoice(e.target.value)}>
          {designs.map((o) => (
            <option key={o.key} value={o.key}>
              {o.name}
            </option>
          ))}
        </select>
      </Label>
      <div className={columns}>
        <Sizes sizes={design.sizes} size={actualSize} select={setSize} />
        <Label title="Format">
          <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="jpeg">JPEG</option>
            <option value="png">PNG</option>
          </select>
        </Label>
      </div>
      {content.slides.length > 0 && (
        <Label title={t('Images to create', 'Images à créer')}>
          <select className={field} value={mode} onChange={(e) => setSlideMode(e.target.value)}>
            <option value="all">
              {t('Create one image per carousel slide', 'Créer une image par diapositive')} ({content.slides.length})
            </option>
            <option value="single">{t('Single graphic from the post', 'Visuel unique de la publication')}</option>
            {content.slides.map((_, index) => (
              <option key={index} value={index}>
                {t('Slide ', 'Diapositive ')}
                {index + 1}
              </option>
            ))}
          </select>
        </Label>
      )}
      <details open={headline.length > 200 || cta.length > 140 || (!useSlides && body.length > 1200) || undefined}>
        <summary className="cursor-pointer text-sm text-highlight">
          {t('Customize text for this image only', 'Personnaliser le texte de cette image uniquement')}
        </summary>
        <div className="mt-3 grid gap-3">
          <Label title={t('Graphic headline', 'Titre du visuel')}>
            <input
              className={field}
              maxLength={200}
              value={headline}
              onChange={(e) => setOverrides({ ...overrides, headline: e.target.value })}
            />
          </Label>
          {!useSlides && (
            <Label title={t('Graphic text', 'Texte du visuel')}>
              <textarea
                className={field}
                rows={4}
                maxLength={1200}
                value={body}
                onChange={(e) => setOverrides({ ...overrides, body: e.target.value })}
              />
            </Label>
          )}
          <Label title={t('Call to action', 'Appel à l’action')}>
            <input
              className={field}
              maxLength={140}
              value={cta}
              onChange={(e) => setOverrides({ ...overrides, cta: e.target.value })}
            />
          </Label>
        </div>
      </details>
      {headline.length > 200 || cta.length > 140 || items.some((s) => s.length > 1200) ? (
        <Notice
          error={t(
            'Shorten the title to 200 characters, each slide to 1200, and the call to action to 140.',
            'Limitez le titre à 200 caractères, chaque diapositive à 1 200 et l’appel à l’action à 140.'
          )}
        />
      ) : (
        <GraphicPreview images={images} save={attach} label={t('Save and attach', 'Enregistrer et joindre')} />
      )}
    </div>
  )
}

function useDiscardProtection(changed: boolean) {
  const t = useText()
  useBlocker(() => changed && !window.confirm(t('Discard unsaved changes?', 'Abandonner les modifications ?')))
  useEffect(() => {
    if (!changed) return
    const protect = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', protect)
    return () => window.removeEventListener('beforeunload', protect)
  }, [changed])
}

function TemplateForm({ data, refresh, initial, id, close }: Context & { initial: Design; id?: string; close: () => void }) {
  const t = useText()
  const [design, setDesign] = useState(initial)
  const [size, setSize] = useState(initial.sizes[0])
  const [headline, setHeadline] = useState('Bonjour !')
  const [body, setBody] = useState(
    t('A greeting you can use throughout the day.', 'Une salutation à employer tout au long de la journée.')
  )
  const [cta, setCta] = useState(t('Learn French with Mabox', 'Apprenez le français avec Mabox'))
  const changed = JSON.stringify(initial) !== JSON.stringify(design)
  useDiscardProtection(changed)
  const update = (patch: Partial<Design>) => setDesign((current) => ({ ...current, ...patch }))
  const preview = {
    design: { ...design, enabled: true },
    headline,
    body,
    cta,
    type: 'jpeg',
    size: design.sizes.includes(size) ? size : design.sizes[0],
  }
  async function save() {
    await api(base + '/templates', 'POST', { id, design })
    await refresh()
    close()
  }
  return (
    <div className="grid min-w-0 gap-4">
      <div className={row + ' justify-between'}>
        <h3 className="text-xl">{id ? t('Edit template', 'Modifier le modèle') : t('New template', 'Nouveau modèle')}</h3>
        <button
          type="button"
          className={secondary}
          onClick={() => {
            if (!changed || confirm(t('Discard unsaved changes?', 'Abandonner les modifications ?'))) close()
          }}
        >
          {t('Cancel', 'Annuler')}
        </button>
      </div>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        <div className={section}>
          <Label title={t('Template name', 'Nom du modèle')}>
            <input className={field} value={design.name} maxLength={100} onChange={(e) => update({ name: e.target.value })} />
          </Label>
          <label className={row + ' text-sm'}>
            <input type="checkbox" checked={design.enabled} onChange={(e) => update({ enabled: e.target.checked })} />
            {t('Available in editor', 'Disponible dans l’éditeur')}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['background', 'foreground', 'accent'] as const).map((key) => (
              <Label
                key={key}
                title={key === 'background' ? t('Background', 'Fond') : key === 'foreground' ? t('Text', 'Texte') : 'Accent'}
              >
                <input
                  className="h-11 w-full cursor-pointer"
                  type="color"
                  value={design[key]}
                  onChange={(e) => update({ [key]: e.target.value })}
                />
                <span className="font-mono text-xs text-muted">{design[key]}</span>
              </Label>
            ))}
          </div>
          <div className={columns}>
            <Label title={t('Typeface', 'Police')}>
              <select className={field} value={design.font} onChange={(e) => update({ font: e.target.value })}>
                <option value="sans-serif">Sans serif</option>
                <option value="serif">Serif</option>
                <option value="monospace">Monospace</option>
              </select>
            </Label>
            <Label title={t('Alignment', 'Alignement')}>
              <select className={field} value={design.layout} onChange={(e) => update({ layout: e.target.value })}>
                <option value="left">{t('Left', 'Gauche')}</option>
                <option value="center">{t('Center', 'Centré')}</option>
              </select>
            </Label>
          </div>
          {(['image', 'logo'] as const).map((key) => (
            <Label key={key} title={key === 'image' ? t('Background image', 'Image de fond') : 'Logo'}>
              <select className={field} value={design[key]} onChange={(e) => update({ [key]: e.target.value })}>
                <option value="">{key === 'image' ? t('No image', 'Aucune image') : 'Mabox French'}</option>
                {data.media
                  .filter((m) => m.mime.startsWith('image/'))
                  .map((m) => (
                    <option value={m._id} key={m._id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </Label>
          ))}
          <Label title={t('Headline pattern', 'Modèle de titre')}>
            <input
              className={field}
              maxLength={200}
              value={design.headline}
              onChange={(e) => update({ headline: e.target.value })}
            />
          </Label>
          <Label title={t('Text pattern', 'Modèle de texte')}>
            <textarea className={field} maxLength={600} value={design.body} onChange={(e) => update({ body: e.target.value })} />
          </Label>
          <p className="text-xs text-muted">
            {t(
              'Use {headline} in the title and {body} in the text to insert the post copy.',
              'Insérez {headline} dans le titre et {body} dans le texte pour reprendre la publication.'
            )}
          </p>
          <fieldset className="grid grid-cols-2 gap-2 text-sm">
            <legend className="mb-2">{t('Available sizes', 'Formats disponibles')}</legend>
            {dimensions.map((s) => (
              <label className={row} key={s}>
                <input
                  type="checkbox"
                  checked={design.sizes.includes(s)}
                  disabled={design.sizes.length === 1 && design.sizes[0] === s}
                  onChange={(e) =>
                    update({ sizes: e.target.checked ? [...design.sizes, s] : design.sizes.filter((v) => v !== s) })
                  }
                />
                {s}
              </label>
            ))}
          </fieldset>
        </div>
        <div className={section}>
          <h4 className="text-xl">{t('Preview sample', 'Exemple de rendu')}</h4>
          <Sizes size={preview.size} sizes={design.sizes} select={setSize} />
          <Label title={t('Headline', 'Titre')}>
            <input className={field} maxLength={200} value={headline} onChange={(e) => setHeadline(e.target.value)} />
          </Label>
          <Label title={t('Text', 'Texte')}>
            <textarea className={field} maxLength={1200} value={body} onChange={(e) => setBody(e.target.value)} />
          </Label>
          <Label title={t('Call to action', 'Appel à l’action')}>
            <input className={field} maxLength={140} value={cta} onChange={(e) => setCta(e.target.value)} />
          </Label>
          {!design.name.trim() ? (
            <Notice error={t('Enter a name first.', 'Saisissez d’abord un nom.')} />
          ) : (
            <GraphicPreview images={[preview]} save={save} label={t('Save template', 'Enregistrer le modèle')} />
          )}
        </div>
      </div>
    </div>
  )
}

export function Templates({ data, refresh }: Context) {
  const t = useText()
  const [edit, setEdit] = useState<{ initial: Design; id?: string }>()
  const { busy, run, notice } = useTask()
  if (edit) return <TemplateForm {...edit} data={data} refresh={refresh} close={() => setEdit(undefined)} />
  function card(design: Design, id?: string) {
    const name = id ? design.name : t(design.name, presetLabels[design.name] ?? design.name)
    return (
      <article key={id ?? design.name} className={section}>
        <div
          className="flex min-h-28 items-center border-l-4 p-4 text-xl font-bold"
          style={{
            color: design.foreground,
            backgroundColor: design.background,
            borderColor: design.accent,
            fontFamily: design.font,
            justifyContent: design.layout === 'center' ? 'center' : 'start',
          }}
        >
          {name}
        </div>
        <p className="text-xs text-muted">
          {!design.enabled && t('Disabled · ', 'Désactivé · ')}
          {design.sizes.join(' · ')}
        </p>
        <div className={row}>
          {id && (
            <button type="button" className={secondary} onClick={() => setEdit({ id, initial: design })}>
              {t('Edit', 'Modifier')}
            </button>
          )}
          <button
            type="button"
            className={secondary}
            onClick={() => setEdit({ initial: { ...design, name: (id ? name + t(' copy', ' (copie)') : name).slice(0, 100) } })}
          >
            {id ? t('Duplicate', 'Dupliquer') : t('Customize', 'Personnaliser')}
          </button>
          {id && (
            <button
              type="button"
              className={secondary}
              disabled={busy}
              onClick={() => {
                if (confirm(t('Delete this template?', 'Supprimer ce modèle ?')))
                  void run(
                    async () => {
                      await api(base + '/templates/' + id, 'DELETE')
                      await refresh()
                    },
                    t('Template deleted.', 'Modèle supprimé.')
                  )
              }}
            >
              {t('Delete', 'Supprimer')}
            </button>
          )}
        </div>
      </article>
    )
  }
  return (
    <div className="grid min-w-0 gap-4">
      <div className={row + ' justify-between'}>
        <h3 className="text-xl">{t('Your templates', 'Vos modèles')}</h3>
        {data.presets[0] && (
          <button type="button" className={primary} onClick={() => setEdit({ initial: { ...data.presets[0], name: '' } })}>
            <Icon name="add-line" />
            {t('New template', 'Nouveau modèle')}
          </button>
        )}
      </div>
      {notice}
      {data.templates.length ? (
        <div className={columns}>{data.templates.map((item) => card(item.design, item._id))}</div>
      ) : (
        <p className="text-sm text-muted">
          {t('Customize a preset or start a new template.', 'Personnalisez un modèle prédéfini ou créez le vôtre.')}
        </p>
      )}
      <h3 className="text-xl">{t('Presets', 'Modèles prédéfinis')}</h3>
      <div className={columns}>{data.presets.map((d) => card(d))}</div>
    </div>
  )
}
