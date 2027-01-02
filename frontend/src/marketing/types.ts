export type Platform = 'facebook' | 'instagram'
export type Format = 'text' | 'link' | 'image' | 'carousel' | 'video' | 'reel'
export type Copy = { caption: string; hashtags: string; cta: string; link: string; media: string[]; format: Format }
export type Target = Partial<Copy> & { account: string }
export type Content = Copy & {
  title: string
  body: string
  category: string
  language: string
  level: string
  headline: string
  graphicBody: string
  slides: string[]
  consent: boolean
  utm: boolean
  targets: Target[]
}
export type Job = {
  _id: string
  account: string
  platform: Platform
  due: string
  state: string
  attempts: number
  published?: string
  remoteId?: string
  url?: string
  error?: string
  landings?: number
  inquiries?: number
  metrics?: Record<string, number>
}
export type Post = {
  _id: string
  __v: number
  owner: string
  content: Content
  ai: boolean
  revision: number
  approvedRevision?: number
  status: string
  history?: { revision: number; content: Content }[]
  decisions: { action: string; at: string; owner: string }[]
  jobs: Job[]
  createdAt: string
  updatedAt: string
}
export type Account = {
  _id: string
  platform: Platform
  externalId: string
  name: string
  enabled: boolean
  video?: boolean
  health: string
  expires?: string
}
export type Media = {
  _id: string
  owner: string
  name: string
  folder?: string
  source: string
  mime: string
  width: number
  height: number
  bytes: number
  duration?: number
  createdAt: string
  ai?: boolean
}
export type Design = {
  name: string
  background: string
  foreground: string
  accent: string
  font: string
  layout: string
  image: string
  logo: string
  headline: string
  body: string
  enabled: boolean
  sizes: string[]
}
export type Template = { _id: string; design: Design }
export type Generation = {
  _id: string
  post: string
  field: string
  model: string
  result?: Record<string, string | string[]>
  error?: string
  tokens?: number
  createdAt: string
}
export type Settings = {
  accounts: string[]
  language: string
  tone: string
  audience: string
  template: string
  size: string
  timezone: string
  hashtags: string
  cta: string
  provider: string
  model: string
  dailyLimit: number
  retries: number
  notifications: boolean
  analytics: boolean
  brand: string
  contact: string
}
export type Data = {
  posts: Post[]
  accounts: Account[]
  media: Media[]
  templates: Template[]
  presets: Design[]
  generations: Generation[]
  settings: Settings
  meta: boolean
  ai: boolean
  publishing: boolean
  heartbeat?: string
  used: number
  owners: Record<string, string>
}
