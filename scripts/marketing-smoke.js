// Local browser smoke test for a production frontend build. All API responses are fixtures.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { settings } from '../src/marketing/models.js'
import { presets } from '../src/marketing/media.js'
const browser = process.env.CHROME_BIN
if (!browser) throw Error('Set CHROME_BIN to your local Chrome or Edge binary')
const html = await readFile('frontend/dist/index.html', 'utf8')
const app = express()
app.use((_req, res, next) => {
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:"
  )
  next()
})
app.use('/assets', express.static('frontend/dist/assets'))
const fixture = {
  posts: [],
  media: [],
  accounts: [],
  settings: settings.parse({}),
  presets,
  templates: [],
  generations: [],
  used: 0,
  owners: {},
  meta: false,
  ai: false,
  publishing: false,
}
app.use('/api/v1', (req, res) =>
  res.json({
    success: true,
    data:
      req.path === '/auth/refresh'
        ? { role: 'admin', accessToken: 'fixture', mustChangePassword: false }
        : req.path === '/admin/marketing'
          ? fixture
          : {},
  })
)
app.use((req, res) =>
  res.type('html').send(
    html.replace(
      '<head>',
      `<head><script>
localStorage.setItem('mabox-language',location.search.includes('fr')?'fr':'en')
localStorage.setItem('mabox-theme',location.search.includes('fr')?'light':'dark')
onload=async()=>{
 const seen=[]; await new Promise(r=>setTimeout(r,1200))
 for(const key of ['overview','create','ai','posts','calendar','media','templates','accounts','analytics','settings']){
  const a=document.querySelector('a[href="/admin/marketing-'+key+'"]')
  if(!a){seen.push('missing-'+key);break}
  if(key!=='overview')a.click()
  for(let wait=0;wait<40;wait++){await new Promise(r=>setTimeout(r,150)); if(location.pathname.endsWith('-'+key)&&document.querySelector('main section[data-no-translate]')?.querySelector('button, article, input, select, details'))break}
  const title=document.querySelector('main section[data-no-translate] h2')
  const panel=title?.closest('section')
  if(!title||panel.scrollWidth>panel.clientWidth+2||!panel.querySelector('button, article, input, select, details')){seen.push('error-'+key+'-'+panel?.scrollWidth+'-'+panel?.clientWidth);break}
  seen.push(key)
 }
 document.body.setAttribute('data-tested',seen.join(','))
}
</script>`
    )
  )
)
const server = app.listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
try {
  for (const [width, language] of [
    [480, 'fr'],
    [800, 'en'],
    [1440, 'en'],
  ]) {
    const profile = await mkdtemp(join(tmpdir(), 'mabox-marketing-'))
    try {
      const { stdout } = await promisify(execFile)(
        browser,
        [
          '--headless',
          '--no-first-run',
          '--disable-gpu',
          '--disable-background-networking',
          '--user-data-dir=' + profile,
          '--window-size=' + width + ',900',
          '--virtual-time-budget=75000',
          '--dump-dom',
          'http://127.0.0.1:' + server.address().port + '/admin/marketing-overview?' + language,
        ],
        { timeout: 45000, maxBuffer: 5e6, windowsHide: true }
      )
      const tested = stdout.match(/data-tested="([^"]*)"/)?.[1]
      console.info(width, language, tested)
      if (tested?.split(',').length !== 10 || !tested.endsWith(',settings')) {
        console.info(stdout.match(/<main[\s\S]*?<\/main>/)?.[0]?.slice(-650))
        process.exitCode = 1
      }
    } finally {
      await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 })
    }
  }
} finally {
  server.close()
}
