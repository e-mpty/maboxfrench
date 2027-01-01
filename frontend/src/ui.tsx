import { useState, type ReactNode, type ImgHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

export const primary = 'inline-flex min-h-11 items-center justify-center gap-2 border border-accent bg-accent px-4 py-2 text-center text-sm font-bold text-on-accent motion-safe:transition motion-safe:active:scale-[.98] hover:bg-accent-hover disabled:opacity-60'
export const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 border border-control-line bg-panel px-4 py-2 text-center text-sm text-ink motion-safe:transition motion-safe:active:scale-[.98] hover:border-highlight hover:bg-raised disabled:opacity-60'
export const danger = 'inline-flex min-h-11 items-center justify-center gap-2 border border-danger bg-danger px-4 py-2 text-center text-sm text-on-danger motion-safe:transition motion-safe:active:scale-[.98] hover:bg-danger-hover disabled:opacity-60'
export const field = 'w-full min-w-0 min-h-11 border border-control-line bg-raised px-3 py-2 text-base text-ink placeholder:text-muted motion-safe:transition-colors focus:border-highlight'
export const panel = 'border border-line bg-panel'
export const contentWidth = 'mx-auto w-full max-w-[1280px] px-3 sm:px-5 md:px-7'
export const levels = ['A1', 'A2', 'B1', 'B2', 'TCF Canada', 'TEF Canada']
export function Icon({ name }: { name: string }) { return <i className={`mabox-icon ri-${name} text-[1.2em] leading-none`} aria-hidden="true" /> }
export function Asset({ file, alt = '', ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { file: string }) {
  const [failed, setFailed] = useState('')
  return failed === file ? alt ? <span className="text-sm text-muted">{alt} — image unavailable</span> : null : <img {...props} src={`${import.meta.env.BASE_URL}assets/mabox/${file}`} alt={alt} onError={() => setFailed(file)} />
}
export function Layers({ layers }: { layers: ReadonlyArray<readonly string[]> }) {
  const [failed, setFailed] = useState(false)
  return <>{layers.map(([file, inset, correction]) => <div key={file} className="absolute" style={{ inset }}><div className="absolute" style={{ inset: correction || 0 }}><img src={`${import.meta.env.BASE_URL}assets/mabox/${file}`} alt="" loading="lazy" decoding="async" className="absolute inset-0 block h-full w-full max-w-none" onError={() => setFailed(true)} /></div></div>)}{failed && <span className="absolute bottom-0 left-0 bg-canvas px-2 py-1 text-sm text-muted">Part of this illustration is unavailable.</span>}</>
}
export function Label({ children, title }: { title: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm"><span className="wrap-anywhere">{title}</span>{children}</label>
}
export function Loading({ children = 'Loading…', empty = false }: { children?: ReactNode; empty?: boolean }) {
  return <div role="status" className="grid min-h-24 place-items-center py-4" title={typeof children === 'string' ? children : undefined}>
    <svg aria-hidden="true" className={empty ? 'w-14 text-muted' : 'w-20 text-highlight'} viewBox="0 0 100 48" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round">
      <path className={empty ? '' : 'infinity-track'} pathLength="100" d="M50 24 C36 6 30 5 23 5 A19 19 0 0 0 23 43 C30 43 36 42 50 24 S70 5 77 5 A19 19 0 0 1 77 43 C70 43 64 42 50 24 Z" />
    </svg>
    <span className="sr-only">{children}</span>
  </div>
}
export function Notice({ error, success }: { error?: string; success?: string }) {
  return <>{error && <p role="alert" className="min-w-0 wrap-anywhere border-l-2 border-[#ee6c75] bg-raised px-3 py-2 text-sm">{error}</p>}{success && <p role="status" className="min-w-0 wrap-anywhere border-l-2 border-highlight bg-raised px-3 py-2 text-sm">{success}</p>}</>
}
export function Page({ title, intro, children, centered = false }: { title: string; intro?: string; children: ReactNode; centered?: boolean }) {
  return <main id="main" className={`${contentWidth} min-h-[65vh] py-6 wrap-anywhere md:py-9`}><header className={centered ? 'text-center' : ''}><h1 className="text-[clamp(1.875rem,5vw,3.75rem)] leading-tight">{title}</h1>{intro && <p className={`mt-4 max-w-2xl text-muted ${centered ? 'mx-auto' : ''}`}>{intro}</p>}</header><div className="mt-5 md:mt-7">{children}</div></main>
}
export function Missing() { return <Page centered title="404 · Page not found" intro="This page may have moved or no longer exists. Check the address or return to Mabox French."><div className="flex flex-wrap justify-center gap-3"><Link className={primary} to="/">Back to Home</Link><Link className={secondary} to="/exams">Explore exams</Link></div></Page> }

