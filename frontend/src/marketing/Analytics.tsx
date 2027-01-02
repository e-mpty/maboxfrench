import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../localization'
import { field, panel } from '../ui'
import type { Job, Post } from './types'

type Delivery = { p: Post; j: Job }
type Interval = 'day' | 'week' | 'month'
type Group = { key: string; title: string; entries: Delivery[] }
type Metric = 'likes' | 'comments' | 'shares' | 'saved' | 'views' | 'reach' | 'impressions' | 'clicks' | 'engagement'
const metrics: Record<Metric, [string, string]> = {
  likes: ['Likes and reactions', 'Mentions J’aime et réactions'],
  comments: ['Comments', 'Commentaires'],
  shares: ['Shares', 'Partages'],
  saved: ['Saves', 'Enregistrements'],
  views: ['Views', 'Vues'],
  reach: ['Reach', 'Couverture'],
  impressions: ['Impressions', 'Impressions'],
  clicks: ['Link clicks', 'Clics sur les liens'],
  engagement: ['Engagement rate', 'Taux d’engagement'],
}
const card = panel + ' min-w-0 p-4'
const keys = Object.keys(metrics) as Metric[]
const present = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

// Never combine a numerator from one destination with reach from another.
function measure(entries: Delivery[], metric: Metric) {
  let total = 0,
    reach = 0,
    count = 0
  for (const { j } of entries) {
    const values = j.metrics
    if (!values) continue
    if (metric === 'engagement') {
      if (!present(values.likes) || !present(values.comments) || !present(values.reach) || !values.reach) continue
      total += values.likes + values.comments
      reach += values.reach
    } else {
      if (!present(values[metric])) continue
      total += values[metric]
    }
    count++
  }
  return { value: !count ? null : metric === 'engagement' ? total / reach : total, count }
}
function groups(entries: Delivery[], keyOf: (row: Delivery) => string, labelOf: (row: Delivery) => string) {
  const map = new Map<string, Group>()
  for (const entry of entries) {
    const key = keyOf(entry)
    if (!map.has(key)) map.set(key, { key, title: labelOf(entry), entries: [] })
    map.get(key)!.entries.push(entry)
  }
  return [...map.values()]
}
function periods(entries: Delivery[], zone: string, interval: Interval) {
  const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
  const counts = new Map<string, number>()
  for (const { j } of entries) {
    if (!j.published || !Number.isFinite(Date.parse(j.published))) continue
    let key = calendar.format(new Date(j.published))
    if (interval === 'month') key = key.slice(0, 7) + '-01'
    if (interval === 'week') {
      const monday = new Date(key + 'T00:00Z')
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
      key = monday.toISOString().slice(0, 10)
    }
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return [...counts].sort(([a], [b]) => b.localeCompare(a))
}
export default function Analytics({ jobs, zone }: { jobs: Delivery[]; zone: string }) {
  const lang = useLanguage(),
    fr = lang === 'fr'
  const t = (en: string, french: string) => (fr ? french : en)
  const [interval, setInterval] = useState<Interval>('week')
  const [metric, setMetric] = useState<Metric>('likes')
  const number = new Intl.NumberFormat(lang)
  const percent = new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 1 })
  const label = (k: Metric) => t(...metrics[k])
  const display = (value: number | null, k: Metric) =>
    value === null ? '—' : k === 'engagement' ? percent.format(value) : number.format(value)
  const live = jobs.filter(({ j }) => j.state === 'published')
  const failed = jobs.filter(({ j }) => j.state === 'failed' && j.error !== 'uncertain').length
  const uncertain = jobs.filter(({ j }) => j.state === 'failed' && j.error === 'uncertain').length
  const completed = live.length + failed
  const rate = (n: number) => (completed ? percent.format(n / completed) : '—')
  const stats = keys.map((key) => ({ key, ...measure(live, key) }))
  const posts = groups(
    live,
    ({ p }) => p._id,
    ({ p }) => p.content.title
  )
  const categories = groups(
    live,
    ({ p }) => p.content.category,
    ({ p }) => p.content.category || t('Uncategorized', 'Sans catégorie')
  )
  const frequency = periods(live, zone, interval)
  const peak = frequency.reduce((max, [, n]) => Math.max(max, n), 1)
  const dates = new Intl.DateTimeFormat(lang, {
    timeZone: 'UTC',
    day: interval === 'month' ? undefined : 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const ranked = (rows: Group[], post: boolean) => {
    const measured = rows
      .map((row) => ({ ...row, ...measure(row.entries, metric) }))
      .filter((r) => r.value !== null)
      .sort((a, b) => b.value! - a.value!)
    return (
      <section className={card}>
        <h4 className="mb-2 text-xl">
          {post ? t('Top posts', 'Meilleures publications') : t('Top categories', 'Meilleures catégories')}
        </h4>
        {!measured.length ? (
          <p className="text-sm text-muted">{t('No data for this metric.', 'Aucune donnée pour cet indicateur.')}</p>
        ) : (
          <ol>
            {measured.slice(0, 5).map((item, i) => (
              <li
                key={item.key}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-3 border-t border-line py-3 text-sm"
              >
                <span className="tabular-nums text-muted">{i + 1}</span>
                <div className="min-w-0 wrap-anywhere">
                  {post ? (
                    <Link className="font-bold hover:text-highlight hover:underline" to={'/admin/marketing-posts?id=' + item.key}>
                      {item.title}
                    </Link>
                  ) : (
                    <strong>{item.title}</strong>
                  )}
                  <p className="mt-1 text-xs text-muted">
                    {t('Destinations reporting', 'Destinations avec données')} · {item.count}/{item.entries.length}
                  </p>
                </div>
                <strong className="text-highlight tabular-nums">{display(item.value, metric)}</strong>
              </li>
            ))}
          </ol>
        )}
      </section>
    )
  }
  return (
    <div className="grid min-w-0 gap-4" data-no-translate="">
      <section className="grid gap-3">
        <h3 className="text-xl">{t('Publishing results', 'Résultats de diffusion')}</h3>
        <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            [t('Published posts', 'Publications diffusées'), number.format(posts.length)],
            [t('Published destinations', 'Destinations publiées'), number.format(live.length)],
            [t('Success rate', 'Taux de réussite'), rate(live.length)],
            [t('Failure rate', 'Taux d’échec'), rate(failed)],
          ].map(([title, value]) => (
            <div key={title} className="border border-line bg-raised p-4">
              <dt className="text-sm text-muted">{title}</dt>
              <dd className="mt-2 text-3xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted">
          {t(
            'Each account counts as one destination per post. Rates use only confirmed outcomes.',
            'Chaque compte représente une destination par publication. Les taux ne prennent en compte que les résultats confirmés.'
          )}{' '}
          {t('Confirmed failures', 'Échecs confirmés')} · {number.format(failed)}
        </p>
        {!!uncertain && (
          <Link className="text-sm font-bold text-highlight underline" to="/admin/marketing-posts">
            {t('Review unconfirmed deliveries', 'Vérifier les envois non confirmés')} · {number.format(uncertain)}
          </Link>
        )}
      </section>
      {!live.length ? (
        <p className={card + ' text-muted'}>
          {t('No published destinations match these filters.', 'Aucune diffusion ne correspond à ces filtres.')}
        </p>
      ) : (
        <>
          <section className={card}>
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-xl">{t('Publishing frequency', 'Fréquence de publication')}</h3>
                <p className="text-sm text-muted">
                  {t('Published destinations by active period', 'Destinations publiées par période active')} · {zone}
                </p>
              </div>
              <select
                className={field + ' sm:max-w-48'}
                aria-label={t('Group by', 'Regrouper par')}
                value={interval}
                onChange={(e) => setInterval(e.target.value as Interval)}
              >
                <option value="day">{t('Day', 'Jour')}</option>
                <option value="week">{t('Week of Monday', 'Semaine du lundi')}</option>
                <option value="month">{t('Month', 'Mois')}</option>
              </select>
            </div>
            <dl className="grid max-h-64 gap-2 overflow-y-auto pr-2">
              {frequency.map(([date, n]) => (
                <div key={date} className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-2 text-sm tabular-nums">
                  <dt>
                    <time dateTime={date}>{dates.format(new Date(date + 'T00:00Z'))}</time>
                  </dt>
                  <dd className="col-span-2 flex items-center gap-3">
                    <div aria-hidden="true" className="grow bg-raised">
                      <div className="h-2 bg-accent" style={{ width: (n / peak) * 100 + '%' }} />
                    </div>
                    <strong>{number.format(n)}</strong>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <section className={card}>
            <h3 className="text-xl">{t('Audience activity', 'Activité du public')}</h3>
            <p className="my-2 text-sm text-muted">
              {t(
                'A dash means unavailable. Totals count only reporting destinations. Reach may include the same person more than once.',
                'Un tiret indique une donnée indisponible. Les totaux concernent les destinations ayant transmis des données. La couverture peut inclure une personne plusieurs fois.'
              )}
            </p>
            <dl className="grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-3">
              {stats.map(({ key, value, count }) => (
                <div className="bg-panel p-3" key={key}>
                  <dt className="text-sm">{label(key)}</dt>
                  <dd className="my-1 text-2xl font-bold tabular-nums">{display(value, key)}</dd>
                  {count > 0 && (
                    <dd className="text-xs text-muted">
                      {count}/{live.length} {t('destinations', 'destinations')}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted">
              {t(
                'Engagement divides reactions and comments by reach, using only destinations reporting all three with positive reach.',
                'Le taux d’engagement divise la somme des réactions et commentaires par la couverture. Il inclut les destinations ayant déclaré les trois mesures avec une couverture positive.'
              )}
            </p>
          </section>
          {stats.some((s) => s.count > 0) && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xl">{t('Rankings', 'Classements')}</h3>
                <label className="grid w-full gap-1 text-sm sm:max-w-64">
                  {t('Rank by', 'Classer par')}
                  <select className={field} value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
                    {stats.map((s) => (
                      <option key={s.key} value={s.key}>
                        {label(s.key)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid min-w-0 gap-3 xl:grid-cols-2">
                {ranked(posts, true)}
                {ranked(categories, false)}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
