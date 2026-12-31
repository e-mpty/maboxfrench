import publicPages from './seo-pages.json'

const origin = 'https://maboxfrench.in'
const socialImage = `${origin}/favicon_io/android-chrome-512x512.png`

type SeoCopy = { title: string; description: string }
const pageCopy = publicPages as Record<string, { en: SeoCopy; fr: SeoCopy }>

function setMeta(selector: string, attribute: 'name' | 'property', key: string, content: string) {
  let meta = document.head.querySelector<HTMLMetaElement>(selector)
  if (!meta) {
    meta = document.createElement('meta')
    meta.setAttribute(attribute, key)
    document.head.append(meta)
  }
  meta.content = content
}

export function updatePageMetadata(pathname: string, language: string) {
  const path = pathname.replace(/\/+$/, '') || '/'
  const contentPath = path === '/register' ? '/contact' : path
  const canonicalPath = contentPath === '/' ? '/' : `${contentPath}/`
  const copy = pageCopy[contentPath]
  const indexable = Boolean(copy) && path !== '/register'
  const text = copy?.[language === 'fr' ? 'fr' : 'en'] ?? {
    title: 'Mabox French | Online French Classes',
    description: 'Learn French online with Mabox French and explore TCF/TEF exam preparation.',
  }
  const canonical = `${origin}${canonicalPath}`
  const robots = indexable ? 'index, follow, max-image-preview:large' : 'noindex, nofollow'

  document.title = text.title
  setMeta('meta[name="description"]', 'name', 'description', text.description)
  setMeta('meta[name="robots"]', 'name', 'robots', robots)
  setMeta('meta[property="og:type"]', 'property', 'og:type', 'website')
  setMeta('meta[property="og:site_name"]', 'property', 'og:site_name', 'Mabox French')
  setMeta('meta[property="og:url"]', 'property', 'og:url', canonical)
  setMeta('meta[property="og:title"]', 'property', 'og:title', text.title)
  setMeta('meta[property="og:description"]', 'property', 'og:description', text.description)
  setMeta('meta[property="og:image"]', 'property', 'og:image', socialImage)
  setMeta('meta[property="og:image:alt"]', 'property', 'og:image:alt', 'Mabox French')
  setMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image')
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', text.title)
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', text.description)
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', socialImage)

  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'canonical'
    document.head.append(link)
  }
  link.href = canonical
}
