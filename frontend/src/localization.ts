import { marketingLabels } from './marketing/navigation'
import { useSyncExternalStore } from 'react'

export type Language = 'fr' | 'en'
const key = 'mabox-language'
const french: Record<string, string> = {
  ...marketingLabels,
  'Approved': 'Approuvé',
  'Testimonial submissions': 'Témoignages reçus', 'Approve testimonial': 'Approuver le témoignage', 'Reject testimonial': 'Rejeter le témoignage',
  'Marking notes (admin only)': 'Consignes de correction (administration uniquement)',
  'Edit': 'Modifier', 'Delete': 'Supprimer', 'Archive': 'Archiver', 'Visible': 'Visible', 'Hidden': 'Masqué',
  'Edit tests': 'Modifier les tests', 'Activate template': 'Activer le modèle', 'Create new version': 'Créer une version',
  'Edit batch': 'Modifier le groupe', 'Change batch status': 'Modifier le statut du groupe',
  'Published': 'Publié', 'Draft': 'Brouillon',
  'Batch description': 'Description du groupe', 'Current course': 'Cours actuel',
  'Start date and time': 'Date et heure de début', 'Duration (minutes, including breaks)': 'Durée (minutes, pauses comprises)',
  'Every new word brings you closer to your first conversation.': 'Chaque nouveau mot vous rapproche de votre première conversation.',
  'Manage services': 'Gérer les services', 'Services': 'Services',
  'Add service': 'Ajouter un service', 'Remove service': 'Supprimer le service',
  'Home': 'Accueil', 'Demo': 'Démo', 'Exams': 'Examens', 'Pricing': 'Tarifs', 'Contact': 'Contact', 'Contact Us': 'Nous contacter',
  'Login': 'Connexion', 'Sign In': 'Se connecter', 'Log out': 'Se déconnecter', 'Dashboard': 'Tableau de bord',
  'Profile': 'Profil', 'Subscription': 'Abonnement', 'Enrollments': 'Inscriptions', 'Enrollment': 'Inscription',
  'Academic history': 'Historique scolaire', 'Payments': 'Paiements', 'Payment history': 'Historique des paiements',
  'Tests': 'Examens', 'Examinations': 'Examens', 'Exam results': 'Résultats d’examen', 'Level results': 'Résultats de niveau',
  'Resources': 'Ressources', 'Teaching Resources': 'Ressources pédagogiques', 'Learning Resources': 'Ressources pédagogiques', 'Syllabus': 'Programme', 'Learning': 'Apprentissage',
  'Students': 'Élèves', 'Teachers': 'Enseignants', 'Admins': 'Administrateurs', 'Accounts': 'Comptes', 'Admissions': 'Candidatures',
  'Batches': 'Groupes', 'Classes': 'Cours', 'My students': 'Mes élèves', 'Overview': 'Vue d’ensemble',
  'Save': 'Enregistrer', 'Save changes': 'Enregistrer les modifications', 'Cancel': 'Annuler', 'Close': 'Fermer',
  'Search': 'Rechercher', 'Clear': 'Effacer', 'Filter': 'Filtrer', 'View details': 'Voir les détails', 'View result': 'Voir le résultat',
  'Download': 'Télécharger', 'Preparing…': 'Préparation…', 'Loading…': 'Chargement…', 'Loading': 'Chargement', 'Try again': 'Réessayer',
  'Create account': 'Créer un compte', 'Create student': 'Créer un compte élève', 'Create teacher': 'Créer un compte enseignant',
  'Add to batch': 'Ajouter au groupe', 'Batch': 'Groupe', 'Start date': 'Date de début', 'End date': 'Date de fin',
  'Create admin': 'Créer un compte administrateur', 'Edit contact information': 'Modifier les coordonnées',
  'Change account status': 'Modifier le statut du compte', 'Set temporary password': 'Définir un mot de passe temporaire',
  'Archive account': 'Archiver le compte', 'Change password': 'Modifier le mot de passe', 'Password': 'Mot de passe',
  'Current password': 'Mot de passe actuel', 'New password (at least 12 characters)': 'Nouveau mot de passe (12 caractères minimum)',
  'Email': 'E-mail', 'First name': 'Prénom', 'Last name': 'Nom', 'Phone': 'Téléphone', 'Status': 'Statut',
  'Active': 'Actif', 'Inactive': 'Inactif', 'Pending': 'En attente', 'Completed': 'Terminé', 'No records to display yet.': 'Aucun enregistrement à afficher.',
  'No active subscription': 'Aucun abonnement actif', 'View payment details': 'Voir les détails du paiement',
  'My current subscription': 'Mon abonnement actuel', 'Spending': 'Dépenses', 'Progression': 'Progression', 'Next test': 'Prochain examen',
  'No upcoming test': 'Aucun examen à venir', 'View tests': 'Voir les examens', 'View more details': 'Voir plus de détails',
  'Your learning resources': 'Vos ressources pédagogiques', 'Your course syllabus and learning materials, organized in one place.': 'Votre programme et vos supports de cours réunis au même endroit.',
  'Load TCF speaking practice (test link)': 'Charger un oral TCF (lien de test)',
  'Test placeholder only. Replace it with a real Google Meet link before scheduling.': 'Lien de test uniquement. Remplacez-le par un vrai lien Google Meet avant la programmation.',
  'Create and activate a template for this program first.': 'Créez et activez un modèle pour ce programme.',
  'No published papers match this selection. Publish matching drafts in Question papers or add them to this session later.': 'Aucun sujet publié ne correspond à cette sélection. Publiez vos brouillons ou ajoutez les sujets à cette session plus tard.',
  'No syllabus has been published yet.': 'Aucun programme n’a encore été publié.', 'No matching records are available.': 'Aucun enregistrement correspondant n’est disponible.',
  'Previous': 'Précédent', 'Next': 'Suivant', 'Page': 'Page', 'of': 'sur', 'Record ID': 'Identifiant',
  'Bienvenue': 'Bienvenue', 'Sign in to access your Mabox dashboard.': 'Connectez-vous pour accéder à votre espace Mabox.',
  'Forgot password?': 'Mot de passe oublié ?', 'Request admission': 'Demander une inscription',
  'Learn French with confidence, one step at a time.': 'Apprenez le français avec confiance, pas à pas.',
  'French opens new doors.': 'Le français ouvre de nouvelles portes.', 'Learn French while doing your job or your studies': 'Apprenez le français pendant vos études ou votre travail',
  'Our House': 'Notre établissement', 'View all': 'Tout afficher', 'Finance': 'Finances', 'Audit log': 'Journal d’audit',
  'Exam templates': 'Modèles d’examen', 'Question papers': 'Sujets d’examen', 'Exam sessions': 'Sessions d’examen', 'Exam attempts': 'Tentatives d’examen',
  'Search by name or email': 'Rechercher par nom ou e-mail', 'Filter by name, level or status': 'Filtrer par nom, niveau ou statut',
  'Are you sure?': 'Confirmer cette action ?', 'Changes saved.': 'Modifications enregistrées.', 'Select an option': 'Sélectionner une option',
  'French': 'Français', 'English': 'Anglais', 'Language': 'Langue', 'Workspace menu': 'Menu de l’espace',
  'Light mode': 'Mode clair', 'Skip to content': 'Passer au contenu', 'Close workspace menu': 'Fermer le menu de l’espace',
  'Accounts / Students': 'Comptes / Élèves', 'Accounts / Teachers': 'Comptes / Enseignants', 'Accounts / Admins': 'Comptes / Administrateurs',
  'Accounts / Admissions': 'Comptes / Candidatures', 'Accounts / Batches': 'Comptes / Groupes', 'Accounts / Enrollment': 'Comptes / Inscriptions',
  'Subscription / Enrollments': 'Abonnement / Inscriptions', 'Subscription / Academic history': 'Abonnement / Historique scolaire',
  'Subscription / Payment history': 'Abonnement / Historique des paiements', 'Tests / Examinations': 'Examens / Épreuves',
  'Tests / Exam results': 'Examens / Résultats', 'Tests / Level results': 'Examens / Résultats de niveau', 'Tests / Exam result': 'Examens / Résultat',
  'Classes / My students': 'Cours / Mes élèves', 'Classes / Student progression': 'Cours / Progression de l’élève',
  'Resources / Syllabus': 'Ressources / Programme', 'Learning / Syllabus': 'Apprentissage / Programme', 'Learning / Resources': 'Apprentissage / Ressources',
  'Exams / Exam templates': 'Examens / Modèles d’examen', 'Exams / Question papers': 'Examens / Sujets', 'Exams / Exam sessions': 'Examens / Sessions',
  'Exams / Exam attempts': 'Examens / Tentatives', 'Exams / Exam results': 'Examens / Résultats', 'Operations / Finance': 'Opérations / Finances',
  'Operations / Audit log': 'Opérations / Journal d’audit', 'Examination': 'Examen',
  'Email or password is incorrect': 'L’adresse e-mail ou le mot de passe est incorrect.',
  'Authentication is required': 'Une authentification est requise.', 'Authentication is no longer valid': 'Cette authentification n’est plus valide.',
  'Refresh token is invalid or expired': 'La session a expiré ou n’est plus valide.', 'Too many authentication attempts': 'Trop de tentatives de connexion.',
  'Could not reach the Mabox API. Check your connection and try again.': 'Impossible de joindre le service Mabox. Vérifiez votre connexion et réessayez.',
  'The Mabox API is not reachable. Check the configured API URL and try again.': 'Le service Mabox est inaccessible. Vérifiez l’adresse API configurée et réessayez.',
}

const publicFrench: Record<string, string> = {
  'Main navigation': 'Navigation principale', 'Mobile navigation': 'Navigation mobile', 'Mabox French online courses': 'Cours de français en ligne Mabox',
  'French and English messages': 'Messages en français et en anglais', 'Course levels': 'Niveaux de cours',
  'Meet the best and the most interactive and effective way to learn online': 'Découvrez une méthode en ligne efficace et interactive pour apprendre.',
  'Every great dream deserves a chance.': 'Chaque grand rêve mérite une chance.', "We turn people's dreams into reality.": 'Nous aidons chacun à réaliser ses rêves.',
  'Book a Demo Class': 'Réserver un cours d’essai', 'View our prices': 'Voir nos tarifs', 'Why choose us': 'Pourquoi nous choisir', 'hy choose us': 'ourquoi nous choisir',
  'Speak With Cofidense': 'Parlez avec confiance', 'SPEAKING': 'EXPRESSION ORALE', 'Want to have a look?': 'Envie de découvrir nos cours ?', 'ant to have a look?': 'Envie de découvrir nos cours ?',
  "We don't make unrealistic promises.": 'Nous ne faisons pas de promesses irréalistes.', 'We deliver exactly what you pay for.': 'Nous fournissons exactement le service prévu.',
  "Take a look at our classes from both the teacher's and the student's perspectives and see the learning experience for yourself.": 'Découvrez nos cours du point de vue des enseignants et des élèves.',
  'Available batches': 'Groupes disponibles', 'vailable batches': 'roupes disponibles', 'What people say': 'Ce que disent nos élèves', 'hat people say': 'e que disent nos élèves',
  'Our French courses follow a progressive learning path, with each level building upon the knowledge and skills acquired in the previous one. Before moving to the next level, students must demonstrate a good understanding of the current level through assessments and practical exercises.': 'Nos cours de français suivent un parcours progressif : chaque niveau s’appuie sur les acquis du précédent. Avant de passer au niveau suivant, les élèves démontrent leur maîtrise au moyen d’évaluations et d’exercices pratiques.',
  'This ensures that every student develops strong foundations and progresses with confidence.': 'Ainsi, chaque élève acquiert de solides bases et progresse avec confiance.',
  'A Mabox learner': 'Un élève de Mabox', 'Student feedback': 'Témoignage d’élève', 'The teaching style it’s really amazing.': 'La méthode d’enseignement est formidable.', 'I love it...': 'J’adore...',
  'Request A Free Demo Class': 'Demander un cours d’essai gratuit', 'Start Demo illustration': 'Illustration du cours d’essai',
  'This recording hasn’t been supplied. You can request a live demo instead.': 'Cet enregistrement n’est pas disponible. Vous pouvez demander un cours d’essai en direct.',
  'Preview: TCF Speaking Sample': 'Aperçu : exemple d’expression orale TCF', 'Preview: View from student side': 'Aperçu : point de vue de l’élève', 'Preview: View from teacher side': 'Aperçu : point de vue de l’enseignant',
  'TCF Speaking Sample': 'Exemple d’expression orale TCF', 'View from student side': 'Point de vue de l’élève', 'View from teacher side': 'Point de vue de l’enseignant',
  'We offer a well-structured teaching approach. Easy to follow and efficient.': 'Nous proposons une méthode pédagogique structurée, facile à suivre et efficace.', 'The development of our syllabus (grammar, vocabulary) along with the exercises.': 'Découvrez notre programme de grammaire et de vocabulaire accompagné d’exercices.',
  'Here, you can watch a B1-level student participating in a speaking class and putting into practice the vocabulary and grammar skills acquired from the A1 level.': 'Observez un élève B1 participer à un cours oral et mettre en pratique le vocabulaire et la grammaire acquis depuis le niveau A1.',
  'The topic focuses on expressing an opinion and sharing personal experiences after visiting a restaurant.': 'Le sujet invite à exprimer une opinion et à raconter une expérience personnelle après une visite au restaurant.',
  'Here, you can watch a tutor teaching a B2-level student how to use the infinitive in French.': 'Observez un enseignant expliquer à un élève B2 l’emploi de l’infinitif en français.',
  'The lesson focuses on understanding the different uses of the infinitive, learning the grammatical rules, and applying them correctly in everyday communication.': 'La leçon présente les emplois de l’infinitif, les règles de grammaire et leur application dans la communication courante.',
  'Beginner 1': 'Débutant 1', 'Beginner 2': 'Débutant 2', 'Intermediate 1': 'Intermédiaire 1', 'Intermediate 2': 'Intermédiaire 2', 'TCF/TEF Exam preparation': 'Préparation aux examens TCF/TEF',
  'Start learning French from scratch. Develop a solid understanding of basic grammar, essential vocabulary, sentence construction, and everyday expressions. Learn to introduce yourself, ask simple questions, and communicate basic personal information.': 'Commencez le français depuis les bases. Maîtrisez la grammaire élémentaire, le vocabulaire essentiel et les expressions courantes. Apprenez à vous présenter, poser des questions simples et communiquer des informations personnelles.',
  'Build on your A1 knowledge and explore more advanced grammatical structures and vocabulary. Learn to construct longer sentences, describe everyday situations, express your needs, and communicate with greater independence in familiar contexts.': 'Approfondissez vos acquis A1 et découvrez des structures grammaticales et un vocabulaire plus avancés. Apprenez à construire des phrases longues, décrire des situations courantes, exprimer vos besoins et communiquer avec autonomie.',
  'Move beyond basic communication and develop the ability to express opinions, explain ideas, describe experiences, and participate in meaningful conversations. Strengthen your writing skills and begin practicing structured language exercises through our online platform.': 'Dépassez la communication de base : exprimez vos opinions, expliquez vos idées, décrivez vos expériences et participez à des conversations approfondies. Renforcez votre expression écrite grâce à nos exercices en ligne.',
  'Explore more complex grammatical structures, enrich your vocabulary, and refine your ability to communicate effectively in different situations. Learn to develop arguments, justify opinions, express nuanced ideas, and produce more structured spoken and written French.': 'Approfondissez des structures grammaticales complexes, enrichissez votre vocabulaire et affinez votre communication. Apprenez à développer des arguments, justifier vos opinions et structurer vos prises de parole et vos textes.',
  'Familiarize yourself with the TCF and TEF examination formats through structured lessons and realistic mock tests. Practice all four language skills: listening, reading, writing, and speaking. Learn exam strategies, improve your time management, identify your weaknesses, and monitor your progress.': 'Familiarisez-vous avec les formats TCF et TEF grâce à des cours structurés et des examens blancs. Entraînez les quatre compétences, développez vos stratégies, gérez votre temps et suivez vos progrès.',
  'Duration: 2 months': 'Durée : 2 mois', 'Flexible class size': 'Taille de groupe flexible',
  'Book for A1 Class': 'Réserver le cours A1', 'Book for A2 Class': 'Réserver le cours A2', 'Book for B1 Class': 'Réserver le cours B1', 'Book for B2 Class': 'Réserver le cours B2', 'Book for TCF/TEF Class': 'Réserver le cours TCF/TEF',
  'Our Pricing': 'Nos tarifs', 'Check out our affordable pricing plans': 'Découvrez nos formules à prix abordable', 'Recommended for TCF/TEF': 'Recommandé pour le TCF/TEF', 'Recommended for B1/B2': 'Recommandé pour les niveaux B1/B2', 'Recommended for A1/A2': 'Recommandé pour les niveaux A1/A2', 'Billed per month': 'Facturé par mois',
  'One to one class': 'Cours individuel', '1/2 Saturday include': 'Deux samedis inclus par mois', 'Self studies materials': 'Supports pour le travail personnel', 'Up to 3 Students in the class': 'Jusqu’à 3 élèves par cours', 'Up to 5 students in the class': 'Jusqu’à 5 élèves par cours', 'Basic components library': 'Bibliothèque de ressources de base', 'Community support': 'Assistance de la communauté', '1GB storage space': '1 Go de stockage', 'Subscribe': 'S’abonner', 'Purchase': 'Choisir cette formule',
  'Confirm current prices and availability with Mabox. Selecting a plan sends you to an inquiry form; it won’t charge you.': 'Confirmez les tarifs et disponibilités auprès de Mabox. Le choix d’une formule ouvre un formulaire et ne déclenche aucun paiement.',
  'Experience the most interactive': 'Découvrez une expérience interactive', 'Practice your French online': 'Pratiquez le français en ligne', 'Subscribe now to start': 'Abonnez-vous pour commencer', 'Access Exam Room': 'Accéder à la salle d’examen', 'Open Dashboard': 'Ouvrir le tableau de bord', 'Login To Access Exam Room': 'Connectez-vous pour accéder à la salle d’examen',
  'FROM B1 LEVEL': 'À PARTIR DU NIVEAU B1', 'Write your test directly on our website': 'Passez votre épreuve directement sur notre site', 'Practice on the website in an exam-style setting. A1 and A2 students can open assigned question papers from their workspace.': 'Entraînez-vous sur le site dans des conditions proches d’un examen. Les élèves A1 et A2 peuvent ouvrir leurs sujets depuis leur espace.', 'Ask about supporting Mabox': 'Nous contacter pour soutenir Mabox', 'A student taking an online test': 'Un élève passe un test en ligne', 'Example layout of a French exam paper': 'Exemple de sujet d’examen de français',
  'Quick Link': 'Liens rapides', 'About Us': 'À propos', 'Mon - Sat / 10AM - 10PM': 'Lun. au sam. / 10 h à 22 h', 'Contact Mabox on WhatsApp': 'Contacter Mabox sur WhatsApp', 'All rights reserved.': 'Tous droits réservés.',
  'Enter your phone number': 'Saisissez votre numéro de téléphone', 'Enter your email': 'Saisissez votre adresse e-mail', 'Course level': 'Niveau de cours', 'Select your preferred level': 'Choisissez votre niveau', 'Preferred demo date': 'Date souhaitée pour le cours d’essai', 'Starting date': 'Date de début souhaitée', 'Reason': 'Motif', 'Why learn French?': 'Pourquoi apprendre le français ?', 'Submitting…': 'Envoi…', 'Request a demo': 'Demander un cours d’essai', 'Request received. The Mabox team will contact you; this does not confirm a booking.': 'Votre demande est reçue. L’équipe Mabox vous contactera ; elle ne confirme pas une réservation.',
}

const homeFrench: Record<string, string> = {
  'Online TCF & TEF Mock Exams': 'Examens blancs TCF et TEF en ligne',
  'Take realistic TCF and TEF mock exams directly on our website. Familiarize yourself with the exam format, improve your time management and typing speed, identify your weaknesses, and track your progress through regular practice.': 'Passez des examens blancs TCF et TEF réalistes sur notre site. Familiarisez-vous avec leur format, gérez mieux votre temps, améliorez votre vitesse de frappe et suivez vos progrès grâce à un entraînement régulier.',
  'Build confidence and prepare for the official examination.': 'Gagnez en confiance et préparez-vous à l’examen officiel.',
  'Small Classes, More Individual Attention': 'Petits groupes, accompagnement personnalisé',
  'With a maximum of 4 students per class, we ensure a comfortable and interactive learning environment where everyone gets more opportunities to speak and participate. Small groups allow our teachers to give personalized attention, correct mistakes, provide individual feedback, and adapt lessons to each student’s needs. This means more speaking time, better interaction, and faster progress.': 'Avec quatre élèves maximum par cours, chacun dispose de plus d’occasions de parler et de participer. Les petits groupes permettent à nos enseignants de corriger les erreurs, de donner des conseils personnalisés et d’adapter les leçons aux besoins de chaque élève. Vous bénéficiez ainsi de davantage de pratique orale, d’échanges et de progrès.',
  'Live, Interactive Classes – Not Recorded Lessons': 'Des cours interactifs en direct, pas des vidéos enregistrées',
  'We believe learning a language requires real interaction, not just watching recorded videos. Our live classes give you direct access to your teacher, who is there to answer your questions, clarify doubts, correct mistakes, and guide your progress. Participate in discussions, practice speaking, receive instant feedback, and improve your pronunciation in real time. Every class is an opportunity to interact, ask questions, and actively use French rather than simply listening to a lesson.': 'Pour apprendre une langue, il faut échanger et ne pas seulement regarder des vidéos. Pendant nos cours en direct, votre enseignant répond à vos questions, corrige vos erreurs et accompagne vos progrès. Participez aux discussions, entraînez-vous à parler et améliorez votre prononciation avec des retours immédiats.',
  'Learn French from a Native, Bilingual Teacher': 'Apprenez le français avec un enseignant natif bilingue',
  'Learn French with a native French speaker who is also bilingual in English. Benefit from authentic pronunciation, natural expressions, and a deeper understanding of French language and culture. With explanations available in both languages, complex grammar concepts become easier to understand. Develop your listening and speaking skills, improve your accent, and learn to communicate more naturally in real-life situations.': 'Apprenez avec un locuteur natif français également bilingue en anglais. Profitez d’une prononciation authentique, d’expressions naturelles et d’une meilleure compréhension de la langue et de la culture françaises. Les explications dans les deux langues facilitent la grammaire et vous aident à communiquer avec naturel.',
  'Complete Learning Resources for Self-Study': 'Des ressources complètes pour étudier en autonomie',
  'Access a wide range of learning materials to continue practicing French beyond the classroom. From grammar notes and vocabulary lists to exercises, study guides, and exam preparation resources, everything you need is available in one place. Study at your own pace, review lessons whenever you want, reinforce what you learn in class, and take greater control of your progress.': 'Retrouvez des supports variés pour continuer à pratiquer après le cours : grammaire, vocabulaire, exercices, guides et ressources de préparation aux examens. Étudiez à votre rythme, révisez les leçons et prenez en main votre progression.',
  'Focus on Learning, We’ll Take Care of the Notes': 'Concentrez-vous sur le cours, nous partageons les notes',
  'No need to worry about taking notes during class! Focus entirely on listening, participating, and interacting with your teacher. All class notes and learning materials will be shared with you after each session, so you can review the lessons, revise important concepts, and concentrate on learning without distractions.': 'Concentrez-vous sur l’écoute, la participation et les échanges avec votre enseignant. Les notes et les supports vous seront transmis après chaque séance afin que vous puissiez revoir les notions importantes sans distraction.',
  'Learn French while doing your job or your studies': 'Apprenez le français pendant vos études ou votre travail',
  'No exam papers are available during the current examination period.': 'Aucun sujet n’est disponible pendant la période d’examen actuelle.', 'Print paper': 'Imprimer le sujet',
  'Exam': 'Examen', 'EXAM': 'EXAMEN', 'FROM B1 LEVEL': 'À PARTIR DU NIVEAU B1', 'Experience the most interactive': 'Découvrez une expérience interactive',
  'Subscribe now to start': 'Abonnez-vous pour commencer', 'Login To Access Exam Room': 'Connectez-vous pour accéder à la salle d’examen',
  'Loading examination details…': 'Chargement des détails de l’examen…', 'Instructions': 'Consignes', 'Open exam room': 'Ouvrir la salle d’examen',
  'About Us': 'À propos', 'Resources': 'Ressources', 'Pricing': 'Tarifs', 'Contact Us': 'Nous contacter',
  'Mon - Sat / 10AM - 10PM': 'Lun. au sam. / 10 h à 22 h', 'Learn French with confidence, one step at a time.': 'Apprenez le français avec confiance, pas à pas.',
}

let language: Language = (() => {
  try { return localStorage.getItem(key) === 'en' ? 'en' : 'fr' } catch { return 'fr' }
})()
const listeners = new Set<() => void>()
export const getLanguage = () => language
export function subscribeLanguage(callback: () => void) {
  listeners.add(callback)
  return () => { listeners.delete(callback) }
}
export function setLanguage(next: Language) {
  language = next
  try { localStorage.setItem(key, next) } catch { /* preference still applies in this tab */ }
  listeners.forEach(callback => callback())
}
export const useLanguage = () => useSyncExternalStore(subscribeLanguage, getLanguage)
export const tr = (value: string, current = language) => current === 'fr' ? publicFrench[value] ?? homeFrench[value] ?? french[value] ?? value : value

type LocalizedValue = { source: string; translated: string }
const textValues = new WeakMap<Text, LocalizedValue>()
const attributeValues = new WeakMap<Element, Map<string, LocalizedValue>>()
const ignoredTags = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE'])

function applyNode(node: Node, current: Language) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
  let text: Node | null
  while ((text = walker.nextNode())) {
    const parent = text.parentElement
    if (!parent || ignoredTags.has(parent.tagName) || parent.closest('[data-no-translate]')) continue
    const textNode = text as Text
    const present = textNode.data
    let record = textValues.get(textNode)
    if (!record || present !== record.translated) {
      record = { source: present, translated: present }
      textValues.set(textNode, record)
    }
    const translated = tr(record.source, current)
    if (present !== translated) {
      record.translated = translated
      textNode.data = translated
    } else record.translated = translated
  }
  const elements = node instanceof Element ? [node, ...node.querySelectorAll('*')] : [...node.childNodes].flatMap(child => child instanceof Element ? [child, ...child.querySelectorAll('*')] : [])
  for (const element of elements) {
    if (element.closest('[data-no-translate]')) continue
    let records = attributeValues.get(element)
    if (!records) { records = new Map(); attributeValues.set(element, records) }
    for (const attribute of ['placeholder', 'aria-label', 'title']) {
      const present = element.getAttribute(attribute)
      if (present === null) continue
      let record = records.get(attribute)
      if (!record || present !== record.translated) { record = { source: present, translated: present }; records.set(attribute, record) }
      const translated = tr(record.source, current)
      if (present !== translated) element.setAttribute(attribute, translated)
      record.translated = translated
    }
  }
}

export function observeLocalization(current: Language) {
  applyNode(document.body, current)
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData' && record.target.parentElement) applyNode(record.target.parentElement, current)
      else if (record.type === 'attributes') applyNode(record.target, current)
      else for (const added of record.addedNodes) applyNode(added, current)
    }
  })
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title'] })
  return () => observer.disconnect()
}
