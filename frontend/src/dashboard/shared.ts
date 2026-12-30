import { useEffect, useState } from 'react'
import { api } from '../api'

export type Item = Record<string, unknown>
export type Dataset = Item | Item[] | null
export const isItem = (value: unknown): value is Item => typeof value === 'object' && value !== null && !Array.isArray(value)
export const pagination = (value: Dataset) => isItem(value) && isItem(value.pagination) ? value.pagination : null
export const rowsOf = (value: unknown): Item[] => Array.isArray(value) ? value.filter(isItem) : isItem(value) && Array.isArray(value.items) ? value.items.filter(isItem) : isItem(value) ? [value] : []
export const idOf = (item: Item) => String(item._id ?? item.id ?? '')
export function human(key: string) {
  const labels: Record<string, string> = { none: 'Not shown in homepage', tcf_speaking: 'Speak With Confidence · TCF Speaking Sample', student_view: 'Want to have a look? · Student view', teacher_view: 'Want to have a look? · Teacher view' }
  if (labels[key]) return labels[key]
  const value = key.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').trim()
  return value.charAt(0).toUpperCase() + value.slice(1)
}
export const display = (value: unknown): string => {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  if (isItem(value)) return String(value.title ?? value.name ?? (value.firstName ? `${value.firstName} ${value.lastName ?? ''}` : 'Details'))
  if (Array.isArray(value)) return `${value.length} records`
  return String(value)
}
export const titleOf = (item: Item) => String(item.title ?? item.name ?? item.nameEn ?? item.titleEn ?? item.platform ?? item.value ?? (item.firstName ? `${item.firstName} ${item.lastName ?? ''}` : item.program ?? item.level ?? item.action ?? (item.testNumber ? `Test ${item.testNumber}` : 'Record')))
export function useData<T>(path: string, revision = 0) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key: '' })
  const key = `${path}:${revision}`
  useEffect(() => {
    let active = true
    api<T>(path).then(data => { if (active) setState({ key, data }) }, e => { if (active) setState({ key, error: e.message }) })
    return () => { active = false }
  }, [key, path])
  return state.key === key ? { ...state, loading: false } : { loading: true, data: undefined, error: undefined }
}
