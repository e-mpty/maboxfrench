export const marketingPages = [
  ['overview', 'Overview', 'Vue d’ensemble', 'dashboard-line'],
  ['create', 'Create Post', 'Créer une publication', 'add-line'],
  ['ai', 'AI Studio', 'Studio IA', 'sparkling-line'],
  ['posts', 'All Posts', 'Toutes les publications', 'article-line'],
  ['calendar', 'Content Calendar', 'Calendrier éditorial', 'calendar-line'],
  ['media', 'Media Library', 'Médiathèque', 'image-line'],
  ['templates', 'Templates', 'Modèles', 'layout-line'],
  ['accounts', 'Social Accounts', 'Comptes sociaux', 'share-line'],
  ['analytics', 'Analytics', 'Statistiques', 'bar-chart-line'],
  ['settings', 'Settings', 'Paramètres', 'settings-3-line'],
]
export const marketingItems = marketingPages.map(([key, title, , icon]) => ['marketing-' + key, title, '/admin/marketing', icon])
export const marketingLabels = Object.fromEntries(marketingPages.map(([, en, fr]) => [en, fr]))
