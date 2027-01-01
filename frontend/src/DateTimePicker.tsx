import { useEffect, useState } from 'react'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import './DateTimePicker.css'
import { fr } from 'date-fns/locale/fr'
import { useLanguage } from './localization'
import { field } from './ui'

type DateTimePickerProps = {
  value?: string
  onChange?: (value: string) => void
  name?: string
  includeTime?: boolean
  required?: boolean
  minDate?: string
  className?: string
}

function parseDate(value: string | undefined, includeTime: boolean): Date | null {
  if (!value) return null
  if (includeTime) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return null
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
}

function dateOnlyValue(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

export function DateTimePicker({ value = '', onChange, name, includeTime = false, required = false, minDate, className }: DateTimePickerProps) {
  const language = useLanguage()
  const selected = parseDate(value, includeTime)
  const minimum = parseDate(minDate, false) ?? undefined
  const [draftTime, setDraftTime] = useState('09:00')
  useEffect(() => {
    if (selected && includeTime) setDraftTime(`${String(selected.getHours()).padStart(2, '0')}:${String(selected.getMinutes()).padStart(2, '0')}`)
  }, [value, includeTime])
  function combineDateAndTime(date: Date, time: string): Date {
    const [hours, minutes] = time.split(':').map(Number)
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours || 0, minutes || 0)
  }
  function updateDate(date: Date | null) {
    if (!date) {
      onChange?.('')
      return
    }
    onChange?.(includeTime ? combineDateAndTime(date, draftTime).toISOString() : dateOnlyValue(date))
  }
  function updateTime(time: string) {
    setDraftTime(time)
    if (selected && time) onChange?.(combineDateAndTime(selected, time).toISOString())
  }

  return <>
    <div className={includeTime ? 'grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2' : 'w-full'}>
      <DatePicker
        selected={selected}
        onChange={updateDate}
        dateFormat="dd/MM/yyyy"
        locale={language === 'fr' ? fr : undefined}
        minDate={minimum}
        required={required}
        placeholderText="DD/MM/YYYY"
        calendarStartDay={1}
        showPopperArrow={false}
        popperClassName="z-[100]"
        calendarClassName="mabox-calendar"
        wrapperClassName="block w-full"
        className={`${field} ${className ?? ''}`}
        autoComplete="off"
        ariaLabelClose={language === 'fr' ? 'Fermer le calendrier' : 'Close calendar'}
        renderCustomHeader={({ date, changeMonth, changeYear, decreaseMonth, increaseMonth, prevMonthButtonDisabled, nextMonthButtonDisabled }) => {
          const currentYear = new Date().getFullYear()
          const years = Array.from({ length: 121 }, (_, index) => currentYear - 100 + index)
          const months = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-US', { month: 'long' }).format(new Date(2024, index, 1)))
          return <div className="mabox-calendar-header">
            <button type="button" className="mabox-calendar-nav" onClick={decreaseMonth} disabled={prevMonthButtonDisabled} aria-label={language === 'fr' ? 'Mois précédent' : 'Previous month'}>‹</button>
            <div className="mabox-calendar-selects">
              <select className="mabox-calendar-select mabox-calendar-month" value={date.getMonth()} onChange={event => changeMonth(Number(event.target.value))} aria-label={language === 'fr' ? 'Mois' : 'Month'}>{months.map((month, index) => <option key={month} value={index}>{month}</option>)}</select>
              <select className="mabox-calendar-select mabox-calendar-year" value={date.getFullYear()} onChange={event => changeYear(Number(event.target.value))} aria-label={language === 'fr' ? 'Année' : 'Year'}>{years.map(year => <option key={year} value={year}>{year}</option>)}</select>
            </div>
            <button type="button" className="mabox-calendar-nav" onClick={increaseMonth} disabled={nextMonthButtonDisabled} aria-label={language === 'fr' ? 'Mois suivant' : 'Next month'}>›</button>
          </div>
        }}
      />
      {includeTime && <label><span className="sr-only">{language === 'fr' ? 'Heure' : 'Time'}</span><input className={field} type="time" step={60} value={selected ? `${String(selected.getHours()).padStart(2, '0')}:${String(selected.getMinutes()).padStart(2, '0')}` : draftTime} onChange={event => updateTime(event.target.value)} required={required} /></label>}
    </div>
    {name && <input type="hidden" name={name} value={value} />}
  </>
}
