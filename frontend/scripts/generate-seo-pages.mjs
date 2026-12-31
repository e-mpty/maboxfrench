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

// React replaces this public preview on mount. Keep links usable without JavaScript.
const links = Object.entries(pages).map(([route, { en }]) => {
  const label = route === '/' ? 'Mabox French' : en.title.split(' | ')[0]
  return `<li><a href="${route === '/' ? '/' : route + '/'}">${escapeHtml(label)}</a></li>`
}).join('\n')

for (const [route, locales] of Object.entries(pages)) {
  const seo = locales.en
  const preview = `<main class="mx-auto max-w-3xl p-6">
    <h1 class="text-3xl">${escapeHtml(seo.title.split(' | ')[0])}</h1>
    <p class="my-4">${escapeHtml(seo.description)}</p>
    <p lang="fr" class="my-4">${escapeHtml(locales.fr.description)}</p>
    <nav aria-label="Mabox French"><ul class="grid gap-2 underline">${links}</ul></nav>
  </main>`
  let html = template.replace('<div id="root"></div>', () => `<div id="root">${preview}</div>`)
  if (!html.includes(preview)) throw new Error(`Missing public preview for ${route}`)
  const canonical = route === '/' ? `${origin}/` : `${origin}${route}/`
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
