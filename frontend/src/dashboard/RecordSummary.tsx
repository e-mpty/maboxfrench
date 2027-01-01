import { Icon } from '../ui'
import { tr, useLanguage } from '../localization'
import { display, human, isItem, titleOf, type Item } from './shared'

const fields: Record<string, string[]> = {
  students: ['email', 'currentLevel', 'phone'],
  teachers: ['email', 'phone'],
  admins: ['email', 'phone'],
  admissions: ['requestedLevel', 'email', 'phone'],
  batches: ['level', 'startDate', 'endDate'],
  enrollments: ['batch', 'level', 'startDate', 'endDate'],
  'academic-history': ['batch', 'startDate', 'endDate'],
  syllabus: ['level', 'modules'],
  resources: ['type', 'levels', 'visibility'],
  templates: ['version', 'tests'],
  papers: ['program', 'testNumber', 'subject', 'durationMinutes'],
  sessions: ['program', 'testNumber', 'accessOpensAt', 'students'],
  examinations: ['program', 'testNumber', 'accessOpensAt'],
  attempts: ['examSession', 'testCreatedAt'],
  results: ['program', 'testNumber', 'totalScore'],
  'level-results': ['program', 'totalScore'],
  finance: ['type', 'category', 'date'],
  audit: ['resourceType', 'createdAt'],
  'website-pricing': ['audienceEn', 'billingEn', 'featuresEn'],
  'website-social': ['url'],
  'website-contacts': ['type', 'labelEn'],
  'testimonial-review': ['createdAt'],
  'website-testimonials': ['roleEn', 'textEn'],
  'website-videos': ['source', 'homepageSlot'],
  'website-announcements': ['startsAt', 'expiresAt'],
  'website-resources': ['category', 'source'],
}

export function actionIcon(label: string) {
  if (/^Delete/.test(label)) return 'delete-bin-line'
  if (/^Archive/.test(label)) return 'archive-line'
  if (/^Edit|^Update/.test(label)) return 'edit-line'
  if (/password/i.test(label)) return 'lock-password-line'
  if (/status/i.test(label)) return 'toggle-line'
  if (/^Add to batch|^Assign|^Accept and create/.test(label)) return 'user-add-line'
  if (/^Manage services/.test(label)) return 'list-check-2'
  if (/^Reject|^Cancel/.test(label)) return 'close-circle-line'
  if (/^Approve testimonial|^Activate|^Accept|^Confirm/.test(label)) return 'checkbox-circle-line'
  if (/^Publish/.test(label)) return 'send-plane-line'
  if (/^Create new version/.test(label)) return 'file-copy-line'
  if (/^Generate/.test(label)) return 'key-line'
  if (/^Schedule|timing|dates/.test(label)) return 'calendar-line'
  if (/^Grade/.test(label)) return 'draft-line'
  return 'settings-3-line'
}

export function RecordSummary({ section, item, icon }: { section: string; item: Item; icon: string }) {
  const language = useLanguage()
  const localized = (key: string) => language === 'fr' ? item[key.replace(/En$/, 'Fr')] ?? item[key] : item[key]
  const student = isItem(item.student) ? titleOf(item.student) : ''
  const name = section === 'finance' ? item.description || item.category
    : section.startsWith('website-') ? localized('nameEn') || localized('titleEn')
    : ['attempts', 'enrollments', 'results'].includes(section) ? student : ''
  const heading = String(name || titleOf(item))
  const details: string[] = []
  const amount = section === 'website-pricing' ? item.price : item.amount
  if (typeof amount === 'number') {
    const money = item.currency === 'USD' ? '$' + amount.toFixed(2) : [amount, item.currency].join(' ')
    details.push(money)
  }
  for (const key of fields[section] ?? ['email', 'level', 'createdAt']) {
    const value = localized(key)
    if (value == null || value === '' || value === heading || /^[a-f\d]{24}$/i.test(String(value))) continue
    if (key === 'examSession' && isItem(value)) {
      details.push(display(value), String(value.program ?? ''), 'Test ' + display(value.testNumber))
    } else if (Array.isArray(value)) {
      if (key === 'levels') details.push(value.join(', '))
      else {
        const label = tr(key === 'featuresEn' ? 'Services' : human(key), language).toLowerCase()
        details.push(value.length + ' ' + (value.length === 1 ? label.replace(/s$/, '') : label))
      }
    } else if (key === 'version') details.push('v' + String(value))
    else if (key === 'testNumber') details.push('Test ' + String(value))
    else if (key === 'durationMinutes') details.push(String(value) + ' min')
    else if (key === 'totalScore') details.push('Score ' + String(value))
    else if (key === 'homepageSlot') details.push(human(String(value)))
    else details.push(display(value))
  }
  const status = item.studentOutcome ?? item.status ?? (item.visible === false ? 'hidden'
    : item.published === false ? 'draft' : item.published === true ? 'published' : item.visible === true ? 'visible' : '')
  return <>
    <div className="flex min-w-0 flex-[1_1_14rem] items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center border border-line bg-raised text-highlight"><Icon name={icon} /></span>
      <div className="min-w-0">
        <h3 className="wrap-anywhere font-heading text-base">{heading}</h3>
        {!!details.length && <p className="line-clamp-2 wrap-anywhere text-sm text-muted">{details.filter(Boolean).join(' · ')}</p>}
      </div>
    </div>
    {!!status && <span className="flex items-center gap-1.5 text-xs font-bold">
      <span aria-hidden="true" className={`size-2 rounded-full ${['active', 'published', 'visible', 'completed'].includes(String(status)) ? 'bg-accent' : 'bg-muted'}`} />
      {human(String(status))}
    </span>}
  </>
}
