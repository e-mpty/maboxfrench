import 'dotenv/config';
import argon2 from 'argon2';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { AuditLog } from '../src/models/audit-log.js';
import { ExamAccessCode, ExamAttempt, ExamSession, QuestionPaper, TestTemplate } from '../src/models/exam.js';
import { User } from '../src/models/user.js';
import { decryptCode, generateSessionAccessCodes } from '../src/services/exam-service.js';

if (!['development', 'test'].includes(env.NODE_ENV)) throw new Error('This B2 demo seed is restricted to development and test environments.');

const demoEmail = 'sophie.martin.b2.demo@example.test';
const demoPassword = 'Sophie-B2-Demo-2026!';
const demoSessionName = 'DEMO - B2 French Listening - 38 questions';
const optionIds = ['A', 'B', 'C', 'D'];
const question = (prompt, correctIndex, ...options) => ({
  questionNumber: 0,
  prompt,
  type: 'single_choice',
  options: options.map((text, index) => ({ optionId: optionIds[index], text })),
  correctAnswer: optionIds[correctIndex],
  points: 1,
  resourceKey: 'demo-audio-unavailable'
});

const scenarios = [
  ['Protection du littoral', 'Une chronique explique que la commune restaure les dunes et limite la circulation automobile près de la plage. Les associations soutiennent le projet, mais demandent un suivi scientifique des travaux.', [
    question('Quelle mesure la commune met-elle en place ?', 1, 'Construire un nouveau parking sur la plage.', 'Restaurer les dunes et limiter les voitures.', 'Interdire toute activité touristique.', 'Déplacer les habitants du littoral.'),
    question('Quelle réserve les associations expriment-elles ?', 2, 'Le projet coûte trop peu cher.', 'Les dunes ne sont pas menacées.', 'Les travaux doivent être évalués scientifiquement.', 'La circulation automobile devrait augmenter.')
  ]],
  ['Transports urbains', 'Un reportage présente une nouvelle ligne de tramway. Elle reliera les quartiers périphériques au centre, tandis qu’une voie réservée aux bus sera expérimentée pendant six mois.', [
    question('Quel est l’objectif principal de la nouvelle ligne ?', 0, 'Mieux relier les quartiers périphériques au centre.', 'Remplacer toutes les lignes de bus.', 'Réduire les déplacements à pied.', 'Faciliter le stationnement en centre-ville.'),
    question('Pourquoi la voie de bus est-elle expérimentale ?', 3, 'Parce qu’elle sera réservée aux touristes.', 'Parce que les bus ne circulent pas le week-end.', 'Parce qu’elle doit être construite avant le tram.', 'Parce que son efficacité sera évaluée après six mois.')
  ]],
  ['Intelligence artificielle au travail', 'Lors d’un entretien, une chercheuse estime que l’IA peut automatiser certaines tâches répétitives. Elle insiste toutefois sur la formation des salariés et sur la nécessité de garder une décision humaine.', [
    question('Selon la chercheuse, que peut faire l’IA ?', 2, 'Supprimer le besoin de toute formation.', 'Prendre seule toutes les décisions importantes.', 'Automatiser certaines tâches répétitives.', 'Garantir la création de tous les emplois.'),
    question('Quelle condition la chercheuse juge-t-elle essentielle ?', 1, 'Remplacer les salariés rapidement.', 'Former les équipes et conserver un contrôle humain.', 'Interdire les outils numériques au bureau.', 'Confier les décisions aux logiciels.')
  ]],
  ['Réforme de l’éducation', 'Une directrice d’école décrit un programme de tutorat entre élèves. Les premiers résultats montrent moins d’absences, mais elle précise que l’étude porte sur un petit nombre d’établissements.', [
    question('Quel effet positif est observé ?', 3, 'Les classes sont devenues plus grandes.', 'Les résultats sont identiques partout.', 'Les élèves ont moins de devoirs.', 'Les absences ont diminué.'),
    question('Pourquoi la directrice reste-t-elle prudente ?', 0, 'L’étude concerne encore peu d’établissements.', 'Le programme n’a pas été testé.', 'Les absences ont fortement augmenté.', 'Les élèves refusent le tutorat.')
  ]],
  ['Télétravail et vie professionnelle', 'Un sondage indique que de nombreux salariés apprécient la flexibilité du télétravail. En revanche, plusieurs répondants disent manquer d’échanges informels et souhaitent conserver quelques journées au bureau.', [
    question('Quel avantage du télétravail est mentionné ?', 1, 'La disparition de toutes les réunions.', 'Une plus grande flexibilité.', 'Une promotion garantie.', 'La suppression des horaires.'),
    question('Que souhaitent plusieurs répondants ?', 2, 'Travailler exclusivement la nuit.', 'Ne plus rencontrer leurs collègues.', 'Garder certains jours de présence au bureau.', 'Abandonner toute flexibilité.')
  ]],
  ['Intégration culturelle', 'Une association propose des ateliers de conversation et un accompagnement administratif aux nouveaux arrivants. Elle souligne que les échanges fonctionnent mieux lorsque les habitants du quartier y participent aussi.', [
    question('Quels services l’association propose-t-elle ?', 0, 'Des ateliers de langue et une aide administrative.', 'Des logements gratuits sans accompagnement.', 'Des cours réservés aux enfants.', 'Des démarches entièrement automatisées.'),
    question('Quel rôle les habitants peuvent-ils jouer ?', 3, 'Ils doivent prendre en charge les démarches officielles.', 'Ils remplacent les animateurs de l’association.', 'Ils limitent les échanges avec les nouveaux arrivants.', 'Ils participent aux rencontres du quartier.')
  ]],
  ['Réseaux sociaux et information', 'Un journaliste rappelle qu’une image très partagée peut être ancienne ou sortie de son contexte. Il conseille de vérifier la date, l’origine et les sources avant de la relayer.', [
    question('Quel risque le journaliste signale-t-il ?', 2, 'Les images en ligne sont toujours truquées.', 'Les sources officielles sont impossibles à consulter.', 'Une image populaire peut être ancienne ou mal contextualisée.', 'Les réseaux sociaux suppriment toutes les dates.'),
    question('Que recommande-t-il avant de partager une image ?', 1, 'Se fier uniquement au nombre de partages.', 'Vérifier sa date, son origine et ses sources.', 'Retirer les commentaires des lecteurs.', 'La republier sur plusieurs plateformes.')
  ]],
  ['Prévention en santé publique', 'Une médecin explique qu’une campagne de dépistage est proposée dans plusieurs centres mobiles. Le dépistage ne remplace pas une consultation, mais il facilite un premier repérage pour les personnes éloignées des soins.', [
    question('Quel est l’intérêt des centres mobiles ?', 0, 'Faciliter un premier dépistage près des habitants.', 'Remplacer tous les médecins généralistes.', 'Éviter toute consultation ultérieure.', 'Réserver les soins aux grandes villes.'),
    question('Quelle limite la médecin rappelle-t-elle ?', 3, 'Le dépistage n’est proposé qu’aux spécialistes.', 'Les centres ne se déplacent jamais.', 'La campagne interdit les consultations.', 'Le dépistage ne remplace pas un avis médical.')
  ]],
  ['Consommation responsable', 'Une enquête montre que les clients lisent davantage les étiquettes, mais qu’ils ne comprennent pas toujours les labels environnementaux. Une coopérative veut donc afficher l’origine et les conditions de production de façon plus claire.', [
    question('Quelle difficulté rencontrent certains clients ?', 1, 'Ils ne trouvent aucun produit local.', 'Ils ne comprennent pas toujours les labels.', 'Ils refusent de lire les étiquettes.', 'Ils connaissent déjà tous les producteurs.'),
    question('Que veut améliorer la coopérative ?', 2, 'Le nombre de publicités en magasin.', 'La vitesse du passage en caisse.', 'La clarté des informations sur l’origine et la production.', 'Le prix des produits importés.')
  ]],
  ['Tourisme durable', 'Un village limite les autocars dans son centre historique et met en place une navette électrique. Les commerçants espèrent préserver le patrimoine sans réduire la durée de séjour des visiteurs.', [
    question('Quelle solution est mise en place pour les visiteurs ?', 3, 'Un péage à l’entrée de chaque hôtel.', 'Une fermeture complète du village.', 'Des visites uniquement à vélo.', 'Une navette électrique.'),
    question('Quel équilibre le village cherche-t-il ?', 0, 'Protéger le patrimoine tout en maintenant l’activité touristique.', 'Fermer les commerces pour réduire les séjours.', 'Augmenter le passage des autocars.', 'Remplacer les habitants par des visiteurs.')
  ]],
  ['Logement en ville', 'Une urbaniste présente la transformation de bureaux inoccupés en logements. Elle précise que les travaux sont coûteux et que les bâtiments doivent d’abord être adaptés aux normes de sécurité.', [
    question('Que propose l’urbaniste ?', 2, 'Construire des bureaux supplémentaires.', 'Démolir tous les bâtiments anciens.', 'Transformer des bureaux vides en logements.', 'Interdire les rénovations en centre-ville.'),
    question('Quel obstacle est mentionné ?', 1, 'Les bureaux sont tous déjà occupés.', 'Les coûts et les adaptations de sécurité.', 'Les habitants refusent tout logement.', 'Les normes de sécurité ont été supprimées.')
  ]],
  ['Inégalités économiques', 'Une économiste observe que l’accès au logement et aux transports pèse davantage sur les ménages modestes. Elle recommande de coordonner les aides plutôt que de traiter chaque difficulté séparément.', [
    question('Quelles dépenses touchent particulièrement les ménages modestes ?', 0, 'Le logement et les transports.', 'Les loisirs à l’étranger.', 'Les abonnements aux musées.', 'Les équipements sportifs professionnels.'),
    question('Quelle approche l’économiste recommande-t-elle ?', 3, 'Supprimer les aides existantes.', 'Traiter chaque difficulté sans coordination.', 'Se limiter à une baisse des tarifs culturels.', 'Mieux coordonner les dispositifs d’aide.')
  ]],
  ['Recherche scientifique', 'Un laboratoire étudie des matériaux capables de stocker l’énergie plus longtemps. Les premiers essais sont encourageants, mais les chercheurs doivent encore vérifier la stabilité et le coût à grande échelle.', [
    question('Que cherche à améliorer le laboratoire ?', 1, 'La vitesse des transports publics.', 'Le stockage de l’énergie.', 'La production de plastique.', 'La qualité des réseaux sociaux.'),
    question('Quelles vérifications restent nécessaires ?', 2, 'La popularité du projet auprès des médias.', 'Le nombre de visiteurs du laboratoire.', 'La stabilité et le coût à grande échelle.', 'La possibilité de supprimer les essais.')
  ]],
  ['Musées et médiation culturelle', 'Un musée organise des visites en soirée avec des médiateurs. Cette formule attire un public plus jeune, mais l’équipe veut aussi maintenir des visites adaptées aux familles et aux personnes âgées.', [
    question('Quel public la nouvelle formule attire-t-elle davantage ?', 3, 'Les groupes scolaires uniquement.', 'Les touristes étrangers exclusivement.', 'Les chercheurs du musée.', 'Un public plus jeune.'),
    question('Pourquoi le musée conserve-t-il plusieurs formats ?', 0, 'Pour répondre aux besoins de publics différents.', 'Pour réduire l’accès aux collections.', 'Pour supprimer les visites guidées.', 'Pour réserver les soirées aux familles.')
  ]],
  ['Énergies renouvelables', 'Une région finance des panneaux solaires sur les bâtiments publics. Un ingénieur rappelle que la production varie selon la météo et que le réseau doit pouvoir stocker ou redistribuer l’électricité.', [
    question('Où les panneaux solaires sont-ils installés ?', 2, 'Sur les véhicules privés.', 'Uniquement dans les zones agricoles.', 'Sur des bâtiments publics.', 'Dans les salles de spectacle seulement.'),
    question('Pourquoi le réseau doit-il évoluer ?', 1, 'La production reste identique chaque jour.', 'La production dépend notamment de la météo.', 'Les panneaux ne produisent jamais d’électricité.', 'La région a cessé de financer le projet.')
  ]],
  ['Formation professionnelle', 'Un centre de formation ouvre des cours du soir pour les adultes en reconversion. Les entreprises locales proposent des stages, mais les organisateurs précisent qu’un stage ne garantit pas automatiquement un emploi.', [
    question('À qui s’adressent les cours du soir ?', 0, 'Aux adultes qui envisagent une reconversion.', 'Aux retraités sans projet professionnel.', 'Aux entreprises qui veulent fermer.', 'Aux élèves qui refusent toute formation.'),
    question('Quelle précision est donnée sur les stages ?', 3, 'Ils sont obligatoires pour toutes les entreprises.', 'Ils durent toujours plusieurs années.', 'Ils remplacent les cours.', 'Ils ne garantissent pas un emploi.')
  ]],
  ['Agriculture et alimentation', 'Une agricultrice diversifie ses cultures pour mieux résister aux périodes sèches. Elle vend une partie de sa récolte à une cantine locale, ce qui sécurise un débouché sans couvrir toute sa production.', [
    question('Pourquoi l’agricultrice diversifie-t-elle ses cultures ?', 1, 'Pour réduire le nombre de clients.', 'Pour mieux résister aux périodes sèches.', 'Pour éviter toute vente locale.', 'Pour dépendre d’une seule récolte.'),
    question('Que représente le contrat avec la cantine ?', 2, 'Une garantie de vente de toute la récolte.', 'Un financement pour construire une école.', 'Un débouché utile, mais partiel.', 'Une obligation d’abandonner les autres clients.')
  ]],
  ['Vie quotidienne et liens sociaux', 'Une émission s’intéresse aux jardins partagés. Les participants y cultivent des légumes, mais disent surtout apprécier les rencontres entre voisins et le partage de compétences.', [
    question('Qu’est-ce que les participants apprécient particulièrement ?', 0, 'Les rencontres et l’échange de savoir-faire.', 'La compétition entre les parcelles.', 'L’absence de contact avec les voisins.', 'La vente obligatoire des récoltes.'),
    question('Quelle est l’idée principale du reportage ?', 3, 'Les jardins partagés servent uniquement à produire.', 'Les voisins préfèrent éviter les activités communes.', 'Les légumes sont importés par la mairie.', 'Le jardin est aussi un lieu de lien social.')
  ]],
  ['Services publics et démarches', 'Une mairie regroupe plusieurs démarches sur un portail numérique. Pour éviter d’exclure les personnes peu à l’aise avec Internet, elle maintient un accueil téléphonique et des permanences en personne.', [
    question('Quel changement la mairie annonce-t-elle ?', 2, 'La fermeture de tous ses services.', 'La suppression des démarches administratives.', 'Le regroupement de démarches sur un portail numérique.', 'Le remplacement des agents par une application.'),
    question('Pourquoi des permanences sont-elles maintenues ?', 1, 'Pour aider les personnes peu à l’aise avec Internet.', 'Pour empêcher l’usage du portail.', 'Pour réserver le service aux entreprises.', 'Pour réduire les horaires d’accueil.')
  ]]
];

for (const scenario of scenarios) scenario[2].forEach((item, index) => { item.questionNumber = index + 1; });
const questions = scenarios.flatMap(([, , items]) => items);
if (questions.length !== 38) throw new Error(`Expected 38 questions, got ${questions.length}.`);

await mongoose.connect(env.MONGODB_URI);
try {
  const admin = await User.findOne({ role: 'admin', status: 'active' }).select('_id');
  if (!admin) throw new Error('An active admin is required to seed the demo.');

  let student = await User.findOne({ email: demoEmail });
  if (!student) {
    student = await User.create({
      firstName: 'Sophie', lastName: 'Martin', email: demoEmail, role: 'student', status: 'active', currentLevel: 'B2',
      passwordHash: await argon2.hash(demoPassword, { type: argon2.argon2id }), mustChangePassword: false
    });
  }

  let template = await TestTemplate.findOne({ program: 'B2', version: 1 });
  if (!template) {
    const subjects = [
      { code: 'EE', name: 'Expression écrite', maximumScore: 25, gradingType: 'manual', durationMinutes: 45 },
      { code: 'EO', name: 'Expression orale', maximumScore: 25, gradingType: 'manual', durationMinutes: 10 },
      { code: 'CO', name: 'Compréhension orale', maximumScore: 25, gradingType: 'automatic', durationMinutes: 35 },
      { code: 'CE', name: 'Compréhension écrite', maximumScore: 25, gradingType: 'automatic', durationMinutes: 35 }
    ];
    template = await TestTemplate.create({
      program: 'B2', version: 1, status: 'active', createdBy: admin._id,
      tests: [1, 2].map(testNumber => ({ testNumber, maximumScore: 100, durationMinutes: 95, subjects }))
    });
  }

  const paperTitle = 'DEMO - B2 Listening - 38 varied questions';
  let paper = await QuestionPaper.findOne({ program: 'B2', testNumber: 2, subject: 'CO', title: paperTitle });
  if (!paper) {
    paper = await QuestionPaper.create({
      program: 'B2', testNumber: 2, subject: 'CO', title: paperTitle, instructions: 'Simulation de compréhension orale B2. Aucun fichier audio n’est requis en mode démonstration.', durationMinutes: 35,
      status: 'published', version: 1, createdBy: admin._id,
      exercises: scenarios.map(([title, content, items], index) => ({
        exerciseNumber: index + 1, title, contentHeading: 'Résumé de la chronique', content,
        instructions: 'Lisez le contexte de démonstration, puis choisissez la réponse la plus précise.', questions: items
      }))
    });
  }

  const previous = await ExamSession.findOne({ name: demoSessionName, program: 'B2' });
  const sessionName = previous && await ExamAttempt.exists({ examSession: previous._id, student: student._id })
    ? `${demoSessionName} - Replay ${new Date().toISOString()}`
    : demoSessionName;
  let session = await ExamSession.findOne({ name: sessionName, program: 'B2' });
  if (!session) {
    const test = template.tests.find(item => item.testNumber === 2);
    const now = new Date();
    const opensAt = new Date(now.getTime() - 60_000);
    const closesAt = new Date(now.getTime() + 24 * 60 * 60_000);
    session = await ExamSession.create({
      name: sessionName, program: 'B2', testNumber: 2, template: template._id, papers: [paper._id], students: [student._id],
      timezone: 'Asia/Kolkata', accessOpensAt: opensAt, accessClosesAt: closesAt, totalDurationMinutes: paper.durationMinutes, breakMinutes: 0,
      status: 'scheduled', createdBy: admin._id,
      configurationSnapshot: { template: template.toObject(), papers: [paper.toObject()], subjects: test.subjects.map(item => item.code), totalDurationMinutes: paper.durationMinutes, breakMinutes: 0 }
    });
    await AuditLog.create([
      { actor: admin._id, action: 'exam_session.create', resourceType: 'exam_session', resourceId: session.id },
      { actor: admin._id, action: 'exam_session.assign_students', resourceType: 'exam_session', resourceId: session.id, changes: { count: 1 } },
      { actor: admin._id, action: 'exam_session.schedule', resourceType: 'exam_session', resourceId: session.id, changes: { accessOpensAt: opensAt, accessClosesAt: closesAt } }
    ]);
  }

  await generateSessionAccessCodes(session);
  const access = await ExamAccessCode.findOne({ examSession: session._id, student: student._id }).select('+encryptedCode');
  console.log(JSON.stringify({
    environment: env.NODE_ENV, student: { name: `${student.firstName} ${student.lastName}`, email: demoEmail, password: demoPassword, status: 'Not Started' },
    session: { id: session.id, name: session.name, testNumber: session.testNumber, accessOpensAt: session.accessOpensAt, accessClosesAt: session.accessClosesAt, totalDurationMinutes: session.totalDurationMinutes },
    paper: { id: paper.id, title: paper.title, questionCount: questions.length }, accessCode: decryptCode(access.encryptedCode)
  }, null, 2));
} finally {
  await mongoose.disconnect();
}
