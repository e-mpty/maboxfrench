import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { api, apiUrl, getSession } from '../api'
import { useLanguage } from '../localization'
import { Loading, Icon, secondary, field } from '../ui'
import type { Attachment, Session } from './Teaching'

const transport =
  'grid size-9 place-items-center rounded-full text-ink hover:bg-raised hover:text-highlight transition-colors'
const bar = 'flex items-center flex-wrap gap-1'
const btn =
  'inline-grid place-items-center min-h-10 min-w-10 px-2 text-sm border border-line hover:text-highlight disabled:opacity-40'
function useText() {
  const fr = useLanguage() === 'fr'
  return (en: string, frText: string) => (fr ? frText : en)
}
function full(el: HTMLElement | null) {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void el?.requestFullscreen?.().catch(() => {})
}
function Page({ path, n, zoom = 0 }: { path: string; n: number; zoom?: number }) {
  const [src, set] = useState('')
  const [error, fail] = useState(false)
  const t = useText()
  useEffect(() => {
    let active = true,
      url = ''
    const timer = setTimeout(
      () =>
        api<Blob>(path + '/page/' + n, 'GET', undefined, false, true)
          .then((b) => {
            if (active) {
              url = URL.createObjectURL(b)
              set(url)
            }
          })
          .catch(() => {
            if (active) fail(true)
          }),
      90,
    )
    return () => {
      active = false
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [path, n])
  if (error)
    return <p role="alert">{t('Page unavailable. Reopen the resource.', 'Page indisponible. Rouvrez la ressource.')}</p>
  if (!src) return <Loading />
  return (
    <motion.img
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      draggable={false}
      src={src}
      alt={'Page ' + n}
      className={zoom ? 'max-w-none mx-auto' : 'w-full h-full object-contain'}
      style={zoom ? { width: zoom + '%' } : undefined}
    />
  )
}
export default function Viewer({ session, close }: { session: Session; close: (message?: string) => void }) {
  const t = useText()
  const root = useRef<HTMLDivElement>(null)
  const { lesson: l } = session
  const path = '/teaching/' + l._id + '/view/' + session.token
  const total = l.files[0].pages!
  const [page, go] = useState(1),
    [zoom, scale] = useState(0),
    [panel, show] = useState(true),
    [selected, choose] = useState(0)
  const [returning, restore] = useState(false)
  const [hidden, hide] = useState(document.hidden),
    [privacy, cover] = useState(false)
  const [fullscreen, expand] = useState(false)
  const expired = t('Access ended. Reopen the resource to continue.', 'Accès terminé. Rouvrez la ressource pour continuer.')
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    let active = true
    function pulse() {
      api(path + '/pulse', 'POST')
        .then(() => {
          if (active) {
            hide(document.hidden)
            restore(false)
          }
        })
        .catch(() => {
          if (active) latest.current(expired)
        })
    }
    function visibility() {
      hide(true)
      if (!document.hidden) {
        restore(true)
        pulse()
      }
    }
    function keys(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && ['p', 's'].includes(e.key.toLowerCase())) e.preventDefault()
      if ((e.target as HTMLElement).closest('input,select,textarea,video')) return
      if (['ArrowLeft', 'PageUp', 'ArrowRight', 'PageDown'].includes(e.key)) {
        e.preventDefault()
        go((v) => Math.min(total, Math.max(1, v + (['ArrowLeft', 'PageUp'].includes(e.key) ? -1 : 1))))
      }
    }
    const changed = () => expand(!!document.fullscreenElement)
    const timer = setInterval(() => {
      if (!document.hidden) pulse()
    }, 45000)
    document.addEventListener('visibilitychange', visibility)
    document.addEventListener('fullscreenchange', changed)
    document.addEventListener('keydown', keys)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visibility)
      document.removeEventListener('fullscreenchange', changed)
      document.removeEventListener('keydown', keys)
    }
  }, [path, total, expired])
  return (
    <div
      ref={root}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="grid gap-3 min-w-0 bg-canvas select-none print:hidden fullscreen:overflow-auto fullscreen:p-3"
    >
      <header className={bar}>
        <h2 className="mr-auto font-bold text-xl">{l.title}</h2>
        <button className={btn} onClick={() => cover(!privacy)}>
          {privacy ? t('Resume', 'Reprendre') : t('Hide', 'Masquer')}
        </button>
        <button className={btn} onClick={() => full(root.current)}>
          {fullscreen ? t('Exit fullscreen', 'Quitter le plein écran') : t('Fullscreen', 'Plein écran')}
        </button>
        <button
          className={secondary}
          onClick={() => {
            void api(path, 'DELETE').catch(() => {})
            close()
          }}
        >
          {t('Close', 'Fermer')}
        </button>
      </header>
      <p>{l.description}</p>
      {hidden || privacy ? (
        <div className="h-[60vh] bg-black">{returning && <Loading />}</div>
      ) : (
        <div className={'grid gap-2 min-w-0 ' + (panel && l.files.length > 1 ? 'xl:grid-cols-[minmax(0,1fr)_17rem]' : '')}>
          <div className="min-w-0 grid gap-2 content-start">
            <div className={bar}>
              <button
                className={btn}
                aria-label={t('Previous', 'Précédent')}
                disabled={page <= 1}
                onClick={() => go(page - 1)}
              >
                ←
              </button>
              <form
                key={page}
                onSubmit={(e) => {
                  e.preventDefault()
                  go(Number(new FormData(e.currentTarget).get('page')))
                }}
              >
                <input
                  aria-label="Page"
                  className="w-14 border border-line bg-raised p-1"
                  name="page"
                  type="number"
                  required
                  min={1}
                  max={total}
                  defaultValue={page}
                />{' '}
                / {total}
              </form>
              <button
                className={btn}
                aria-label={t('Next', 'Suivant')}
                disabled={page >= total}
                onClick={() => go(page + 1)}
              >
                →
              </button>
              <button
                className={btn}
                disabled={zoom === 50}
                aria-label={t('Zoom out', 'Réduire')}
                onClick={() => scale(Math.max(50, (zoom || 100) - 25))}
              >
                <Icon name="subtract-line" />
              </button>
              <button
                className={btn}
                disabled={zoom === 300}
                aria-label={t('Zoom in', 'Agrandir')}
                onClick={() => scale(Math.min(300, (zoom || 100) + 25))}
              >
                <Icon name="add-line" />
              </button>
              <button className={btn} onClick={() => scale(0)}>
                {t('Fit page', 'Page entière')}
              </button>
              <button className={btn} onClick={() => scale(100)}>
                {t('Fit width', 'Largeur')}
              </button>
              {l.files.length > 1 && (
                <button className={btn} aria-expanded={panel} onClick={() => show(!panel)}>
                  {t('Attachments', 'Pièces jointes')}
                </button>
              )}
            </div>
            <div className="flex h-[64dvh] min-w-0 gap-2 bg-raised border border-line">
              <div key={page} className="min-w-0 flex-1 overflow-auto">
                <Page path={path} n={page} zoom={zoom} />
              </div>
            </div>
          </div>
          {panel && l.files.length > 1 && (
            <motion.aside
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="border border-line p-2 min-w-0 space-y-2"
            >
              {l.files.slice(1).map((f, i) => (
                <button
                  key={i}
                  className={
                    'w-full flex items-center gap-2 p-2 text-left text-sm ' +
                    (selected === i + 1 ? 'bg-accent text-black' : 'bg-raised')
                  }
                  onClick={() => choose(i + 1)}
                >
                  <Icon name={f.kind === 'audio' ? 'headphone-line' : 'video-line'} />
                  {f.title}
                </button>
              ))}
              {selected > 0 && (
                <Player
                  key={selected}
                  path={path + '/stream/' + selected + '/'}
                  file={l.files[selected]}
                  step={(delta) => choose(1 + ((selected - 1 + delta + l.files.length - 1) % (l.files.length - 1)))}
                />
              )}
            </motion.aside>
          )}
        </div>
      )}
      <ConfidentialityWarning />
    </div>
  )
}
function ConfidentialityWarning() {
  const t = useText()
  return (
    <aside
      role="note"
      className="flex items-start gap-3 border-l-4 border-amber-500 bg-amber-500/10 px-4 py-3 text-sm text-ink"
    >
      <span className="mt-0.5 text-lg text-amber-600">
        <Icon name="alert-line" />
      </span>
      <div className="grid gap-1">
        <strong>{t('Confidential Teaching Materials', 'Supports pédagogiques confidentiels')}</strong>
        <p className="leading-relaxed">
          {t(
            'These resources belong to Mabox French Institute and are for authorized teaching only. Unauthorized downloading, reproduction, recording, redistribution or commercial use is prohibited.',
            'Ces ressources appartiennent à Mabox French Institute et sont réservées aux activités pédagogiques autorisées. Le téléchargement, la reproduction, l’enregistrement, la redistribution et l’utilisation commerciale sans autorisation sont interdits.',
          )}
        </p>
      </div>
    </aside>
  )
}
function stamp(v: number) {
  return Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0')
}
function Player({ file, path, step }: { file: Attachment; path: string; step: (delta: number) => void }) {
  const t = useText(),
    box = useRef<HTMLDivElement>(null),
    ref = useRef<HTMLVideoElement>(null)
  const [error, fail] = useState(false),
    [waiting, wait] = useState(true),
    [playing, play] = useState(false),
    [time, seek] = useState(0),
    [volume, level] = useState(1),
    [muted, mute] = useState(false),
    [retry, reload] = useState(0)
  const [qualities, setQualities] = useState<number[]>([])
  const hlsRef = useRef<import('hls.js').default | null>(null)
  const video = file.kind === 'video',
    duration = file.duration || 0
  useEffect(() => {
    const el = ref.current!
    let active = true,
      destroy = () => {}
    const url = apiUrl(path.slice(1))
    wait(true)
    fail(false)
    import('hls.js')
      .then(({ default: Hls }) => {
        if (!active) return
        if (!Hls.isSupported()) {
          fail(true)
          return
        }
        const hls = new Hls({
          enableWorker: false,
          maxBufferLength: 15,
          maxMaxBufferLength: 25,
          backBufferLength: 10,
          xhrSetup: async (xhr, src) => {
            if (!src.startsWith(url)) throw Error('Invalid stream')
            let token = getSession()?.accessToken
            if (token) {
              const payload = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
              if (JSON.parse(atob(payload)).exp * 1000 <= Date.now()) {
                await api(path.split('/stream/')[0] + '/pulse', 'POST')
                token = getSession()?.accessToken
              }
            }
            if (!token) throw Error('Sign in required')
            xhr.open('GET', src, true)
            xhr.setRequestHeader('Authorization', 'Bearer ' + token)
          },
        })
        hlsRef.current = hls
        hls.on(Hls.Events.MANIFEST_PARSED, () => setQualities(hls.levels.map((l) => l.height)))
        destroy = () => {
          hlsRef.current = null
          hls.destroy()
        }
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) fail(true)
        })
        hls.loadSource(url + 'index.m3u8')
        hls.attachMedia(el)
      })
      .catch(() => fail(true))
    return () => {
      active = false
      destroy()
    }
  }, [path, retry])
  function jump(n: number) {
    ref.current!.currentTime = Math.max(0, Math.min(n, duration))
  }
  return (
    <div ref={box} className="grid min-w-0 gap-2 border border-line bg-canvas p-3 content-center fullscreen:p-3">
      <div className="flex items-center gap-2">
        <span className="grid size-9 shrink-0 place-items-center bg-accent/20 text-highlight">
          <Icon name={video ? 'video-line' : 'music-2-line'} />
        </span>
        <div>
          <strong className="text-sm">{file.title}</strong>
          {file.description && <p className="text-xs text-muted">{file.description}</p>}
        </div>
      </div>
      <div className={video ? 'relative overflow-hidden bg-black' : 'hidden'}>
        <video
          ref={ref}
          className="w-full max-h-[72vh]"
          playsInline
          disablePictureInPicture
          disableRemotePlayback
          controlsList="nodownload noremoteplayback"
          onPlay={() => play(true)}
          onPause={() => play(false)}
          onWaiting={() => wait(true)}
          onCanPlay={() => wait(false)}
          onPlaying={() => wait(false)}
          onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
        />
        {video && (
          <img
            src={import.meta.env.BASE_URL + 'favicon_io/android-chrome-512x512.png'}
            alt=""
            draggable={false}
            className="pointer-events-none absolute bottom-[4%] left-[3%] w-[8%] max-w-20 opacity-55"
          />
        )}
      </div>
      {error ? (
        <button className={secondary} onClick={() => reload(retry + 1)}>
          {t('Playback failed. Retry', 'Échec de lecture. Réessayer')}
        </button>
      ) : (
        waiting && <Loading />
      )}
      <input
        aria-label={t('Position', 'Position')}
        className="h-1.5 mt-3 w-full cursor-pointer accent-highlight"
        type="range"
        min="0"
        max={duration}
        step=".1"
        value={time}
        onChange={(e) => jump(Number(e.target.value))}
      />
      <div className="flex justify-between text-xs text-muted tabular-nums">
        <span>{stamp(time)}</span>
        <span>{stamp(duration)}</span>
      </div>
      <div className="flex items-center justify-center gap-0.5 py-1 text-lg">
        <button className={transport} aria-label={t('Previous attachment', 'Fichier précédent')} onClick={() => step(-1)}>
          <Icon name="skip-back-line" />
        </button>
        <button
          className={transport}
          aria-label={t('Back 10 seconds', 'Reculer de 10 secondes')}
          onClick={() => jump(time - 10)}
        >
          <Icon name="replay-10-line" />
        </button>
        <button
          className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-xl text-black transition-transform hover:scale-105 active:scale-95"
          aria-label={playing ? 'Pause' : t('Play', 'Lire')}
          onClick={() => (playing ? ref.current!.pause() : void ref.current!.play().catch(() => fail(true)))}
        >
          <Icon name={playing ? 'pause-fill' : 'play-fill'} />
        </button>
        <button
          className={transport}
          aria-label={t('Forward 10 seconds', 'Avancer de 10 secondes')}
          onClick={() => jump(time + 10)}
        >
          <Icon name="forward-10-line" />
        </button>
        <button className={transport} aria-label={t('Next attachment', 'Fichier suivant')} onClick={() => step(1)}>
          <Icon name="skip-forward-line" />
        </button>
      </div>
      <div className={bar + ' border-t border-line pt-1'}>
        <button className={transport} title={t('Restart', 'Recommencer')} onClick={() => jump(0)}>
          <Icon name="restart-line" />
        </button>
        <button
          className={transport}
          title={t('Mute or unmute', 'Activer ou couper le son')}
          onClick={() => {
            ref.current!.muted = !muted
            mute(!muted)
          }}
        >
          <Icon name={muted ? 'volume-mute-line' : 'volume-up-line'} />
        </button>
        <input
          aria-label="Volume"
          type="range"
          className="min-w-0 w-16 flex-1 cursor-pointer accent-highlight"
          min="0"
          max="1"
          step=".05"
          value={volume}
          onChange={(e) => {
            ref.current!.volume = Number(e.target.value)
            level(Number(e.target.value))
          }}
        />
        {video && (
          <button className={btn} title={t('Toggle fullscreen', 'Plein écran')} onClick={() => full(box.current)}>
            <Icon name="fullscreen-line" />
          </button>
        )}
      </div>
      {qualities.length > 1 && (
        <select
          className={field}
          aria-label={t('Quality', 'Qualité')}
          defaultValue={-1}
          onChange={(e) => {
            if (hlsRef.current) hlsRef.current.currentLevel = Number(e.target.value)
          }}
        >
          <option value={-1}>Auto</option>
          {qualities.map((v, i) => (
            <option key={i} value={i}>
              {v}p
            </option>
          ))}
        </select>
      )}
      <select
        className="w-full border border-line bg-raised px-2 py-1 text-sm"
        aria-label={t('Playback speed', 'Vitesse de lecture')}
        defaultValue="1"
        onChange={(e) => {
          ref.current!.playbackRate = Number(e.target.value)
        }}
      >
        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => (
          <option value={v} key={v}>
            {v}×
          </option>
        ))}
      </select>
    </div>
  )
}
