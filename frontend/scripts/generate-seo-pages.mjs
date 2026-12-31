import fs from 'node:fs'
import path from 'node:path'
import pages from '../src/seo-pages.json' with { type: 'json' }

const dist = path.resolve('dist')
const origin = 'https://maboxfrench.in'
const socialImage = `${origin}/favicon_io/android-chrome-512x512.png`
const templatePath = path.join(dist, 'index.html')
const template = fs.readFileSync(templatePath, 'utf8')

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

function replaceMeta(html, attribute, name, content) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const tag = new RegExp(`<meta\\s+${attribute}="${escapedName}"\\s+content="[^"]*"\\s*\\/>`, 'i')
  const replacement = `<meta ${attribute}="${name}" content="${escapeHtml(content)}" />`
  if (!tag.test(html)) return html.replace('</head>', `    ${replacement}\n  </head>`)
  return html.replace(tag, replacement)
}

for (const [route, locales] of Object.entries(pages)) {
  if (route === '/') continue
  const seo = locales.en
  const canonical = `${origin}${route}/`
  let html = template
  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`)
  html = replaceMeta(html, 'name', 'description', seo.description)
  html = replaceMeta(html, 'property', 'og:title', seo.title)
  html = replaceMeta(html, 'property', 'og:description', seo.description)
  html = replaceMeta(html, 'property', 'og:url', canonical)
  html = replaceMeta(html, 'property', 'og:image', socialImage)
  html = replaceMeta(html, 'name', 'twitter:title', seo.title)
  html = replaceMeta(html, 'name', 'twitter:description', seo.description)
  html = replaceMeta(html, 'name', 'twitter:image', socialImage)
  html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/>/i, `<link rel="canonical" href="${canonical}" />`)
  if (!html.includes(`href="${canonical}"`)) throw new Error(`Canonical URL was not generated for ${route}`)

  const routeDirectory = path.join(dist, route.slice(1))
  fs.mkdirSync(routeDirectory, { recursive: true })
  fs.writeFileSync(path.join(routeDirectory, 'index.html'), html)
}
