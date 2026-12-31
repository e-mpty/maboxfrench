const origin = 'https://maboxfrench.in'
const socialImage = `${origin}/favicon_io/android-chrome-512x512.png`

type SeoCopy = { title: string; description: string }

const publicPages: Record<string, { en: SeoCopy; fr: SeoCopy }> = {
  '/': {
    en: { title: 'Online French Classes & TCF/TEF Prep | Mabox French', description: 'Learn French online with live, interactive classes for A1, A2, B1, and B2. Build your speaking skills and prepare for TCF and TEF exams with Mabox French.' },
    fr: { title: 'Cours de français en ligne et préparation TCF/TEF | Mabox French', description: 'Apprenez le français en ligne avec des cours interactifs A1, A2, B1 et B2. Développez votre expression orale et préparez les examens TCF et TEF avec Mabox French.' },
  },
  '/exams': {
    en: { title: 'TCF & TEF Exam Preparation Online | Mabox French', description: 'Explore TCF and TEF exam preparation with practice in listening, reading, writing, and speaking, plus structured mock exams from Mabox French.' },
    fr: { title: 'Préparation aux examens TCF et TEF en ligne | Mabox French', description: 'Découvrez la préparation TCF et TEF avec des exercices de compréhension orale et écrite, d’expression écrite et orale, et des examens blancs.' },
  },
  '/pricing': {
    en: { title: 'French Course & TCF/TEF Preparation Pricing | Mabox French', description: 'Compare Mabox French online class options for A1, A2, B1, B2, and TCF/TEF preparation. Ask our team about the right course for your goals.' },
    fr: { title: 'Tarifs des cours de français et préparation TCF/TEF | Mabox French', description: 'Comparez les cours en ligne A1, A2, B1, B2 et la préparation TCF/TEF de Mabox French. Contactez notre équipe pour choisir votre parcours.' },
  },
  '/about': {
    en: { title: 'About Mabox French | Learn French Online', description: 'Meet Mabox French and discover our live online French classes, small-group learning approach, and TCF/TEF exam preparation.' },
    fr: { title: 'À propos de Mabox French | Apprendre le français en ligne', description: 'Découvrez Mabox French, nos cours de français en ligne, notre approche en petits groupes et notre préparation aux examens TCF et TEF.' },
  },
  '/resources': {
    en: { title: 'French Learning Resources & Practice | Mabox French', description: 'Browse French learning resources, practice materials, and exam preparation content published by Mabox French.' },
    fr: { title: 'Ressources et exercices pour apprendre le français | Mabox French', description: 'Parcourez les ressources, supports d’exercice et contenus de préparation aux examens publiés par Mabox French.' },
  },
  '/privacy': {
    en: { title: 'Privacy Policy | Mabox French', description: 'Read how Mabox French protects account and contact information used for classes and exam preparation.' },
    fr: { title: 'Politique de confidentialité | Mabox French', description: 'Découvrez comment Mabox French protège les informations de compte et de contact utilisées pour les cours et la préparation aux examens.' },
  },
  '/contact': {
    en: { title: 'Book a Free French Demo Class | Contact Mabox French', description: 'Tell Mabox French about your learning goals and preferred level to request a free online French demo class.' },
    fr: { title: 'Demander un cours d’essai gratuit | Contacter Mabox French', description: 'Présentez vos objectifs et votre niveau à Mabox French pour demander un cours d’essai gratuit en ligne.' },
  },
}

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
  const canonicalPath = path === '/register' ? '/contact' : path
  const copy = publicPages[canonicalPath]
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
