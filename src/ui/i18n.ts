import { LANGUAGES, type Language, type Level } from '../types';

/** Each language's own name, used for the language buttons and the parent-area picker. */
export const LANGUAGE_NAME: Record<Language, string> = {
  en: 'English',
  pt: 'Português (Brasil)',
  fr: 'Français',
  es: 'Español (España)',
};

/** Parent-area language when the parent hasn't chosen one: the browser's, else English. */
export function browserLanguage(): Language {
  const tags = typeof navigator === 'undefined' ? [] : [...(navigator.languages ?? []), navigator.language];
  for (const tag of tags) {
    const base = tag?.slice(0, 2).toLowerCase();
    if ((LANGUAGES as readonly string[]).includes(base)) return base as Language;
  }
  return 'en';
}

/** Text a child can meet during a lesson (mostly labels for screen readers). Follows the lesson language. */
export interface LessonStrings {
  level: Record<Level, string>;
  back: string;
  noSpeech: string;
  leaveLesson: string;
  keepPlaying: string;
  leave: string;
  wordOf: (n: number, total: number) => string;
  yourSpelling: string;
  yourTry: string;
  correctSpelling: string;
  check: string;
  hearWord: string;
  hearSentence: string;
  hearMeaning: string;
  showAnswer: string;
  nextWord: string;
  keyboard: string;
  backspace: string;
  accentsFor: (letter: string) => string;
  results: { perfect: string; great: string; nice: string; keepGoing: string };
  scoreOf: (correct: number, total: number) => string;
  stars: (n: number) => string;
  continue: string;
}

export const LESSON_TEXT: Record<Language, LessonStrings> = {
  en: {
    level: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
    back: 'Back',
    noSpeech:
      'This browser cannot speak words aloud. Ask a grown-up for help (Medium and Hard need sound).',
    leaveLesson: 'Leave lesson?',
    keepPlaying: 'Keep playing',
    leave: 'Leave',
    wordOf: (n, t) => `Word ${n} of ${t}`,
    yourSpelling: 'Your spelling',
    yourTry: 'Your try',
    correctSpelling: 'Correct spelling',
    check: 'Check my spelling',
    hearWord: 'Hear the word again',
    hearSentence: 'Hear the sentence',
    hearMeaning: 'Hear what it means in English',
    showAnswer: 'Show the answer',
    nextWord: 'Next word',
    keyboard: 'Keyboard',
    backspace: 'Backspace',
    accentsFor: (l) => `Accents for ${l}`,
    results: {
      perfect: 'Perfect! Amazing!',
      great: 'Great job!',
      nice: 'Nice work!',
      keepGoing: 'Good try! Keep going!',
    },
    scoreOf: (c, t) => `${c} out of ${t}`,
    stars: (n) => `${n} first-try stars`,
    continue: 'Continue',
  },
  pt: {
    level: { easy: 'Fácil', medium: 'Médio', hard: 'Difícil' },
    back: 'Voltar',
    noSpeech:
      'Este navegador não consegue falar as palavras. Peça ajuda a um adulto (Médio e Difícil precisam de som).',
    leaveLesson: 'Sair da lição?',
    keepPlaying: 'Continuar jogando',
    leave: 'Sair',
    wordOf: (n, t) => `Palavra ${n} de ${t}`,
    yourSpelling: 'Sua resposta',
    yourTry: 'Sua tentativa',
    correctSpelling: 'Escrita correta',
    check: 'Conferir',
    hearWord: 'Ouvir a palavra de novo',
    hearSentence: 'Ouvir a frase',
    hearMeaning: 'Ouvir o significado em inglês',
    showAnswer: 'Mostrar a resposta',
    nextWord: 'Próxima palavra',
    keyboard: 'Teclado',
    backspace: 'Apagar',
    accentsFor: (l) => `Acentos para ${l}`,
    results: {
      perfect: 'Perfeito! Incrível!',
      great: 'Muito bem!',
      nice: 'Bom trabalho!',
      keepGoing: 'Boa tentativa! Continue!',
    },
    scoreOf: (c, t) => `${c} de ${t}`,
    stars: (n) => `${n} estrelas de primeira`,
    continue: 'Continuar',
  },
  fr: {
    level: { easy: 'Facile', medium: 'Moyen', hard: 'Difficile' },
    back: 'Retour',
    noSpeech:
      'Ce navigateur ne peut pas lire les mots à voix haute. Demande de l’aide à un adulte (Moyen et Difficile ont besoin du son).',
    leaveLesson: 'Quitter la leçon ?',
    keepPlaying: 'Continuer à jouer',
    leave: 'Quitter',
    wordOf: (n, t) => `Mot ${n} sur ${t}`,
    yourSpelling: 'Ta réponse',
    yourTry: 'Ton essai',
    correctSpelling: 'Bonne orthographe',
    check: 'Vérifier',
    hearWord: 'Réécouter le mot',
    hearSentence: 'Écouter la phrase',
    hearMeaning: 'Écouter le sens en anglais',
    showAnswer: 'Montrer la réponse',
    nextWord: 'Mot suivant',
    keyboard: 'Clavier',
    backspace: 'Effacer',
    accentsFor: (l) => `Accents pour ${l}`,
    results: {
      perfect: 'Parfait ! Incroyable !',
      great: 'Super travail !',
      nice: 'Bien joué !',
      keepGoing: 'Bel essai ! Continue !',
    },
    scoreOf: (c, t) => `${c} sur ${t}`,
    stars: (n) => `${n} étoiles du premier coup`,
    continue: 'Continuer',
  },
  es: {
    level: { easy: 'Fácil', medium: 'Medio', hard: 'Difícil' },
    back: 'Atrás',
    noSpeech:
      'Este navegador no puede decir las palabras en voz alta. Pide ayuda a un adulto (Medio y Difícil necesitan sonido).',
    leaveLesson: '¿Salir de la lección?',
    keepPlaying: 'Seguir jugando',
    leave: 'Salir',
    wordOf: (n, t) => `Palabra ${n} de ${t}`,
    yourSpelling: 'Tu respuesta',
    yourTry: 'Tu intento',
    correctSpelling: 'Forma correcta',
    check: 'Revisar',
    hearWord: 'Escuchar la palabra otra vez',
    hearSentence: 'Escuchar la oración',
    hearMeaning: 'Escuchar el significado en inglés',
    showAnswer: 'Mostrar la respuesta',
    nextWord: 'Siguiente palabra',
    keyboard: 'Teclado',
    backspace: 'Borrar',
    accentsFor: (l) => `Acentos para ${l}`,
    results: {
      perfect: '¡Perfecto! ¡Increíble!',
      great: '¡Muy bien!',
      nice: '¡Buen trabajo!',
      keepGoing: '¡Buen intento! ¡Sigue así!',
    },
    scoreOf: (c, t) => `${c} de ${t}`,
    stars: (n) => `${n} estrellas al primer intento`,
    continue: 'Continuar',
  },
};

/** Parent-area copy (R-PAR-3). Follows DeviceSettings.uiLang. */
export interface ParentStrings {
  title: string;
  back: string;
  noSpeech: string;
  language: string;
  languageHelp: string;
  languageAuto: string;
  voice: string;
  voiceHelp: string;
  voiceAuto: string;
  test: string;
  testFor: (lang: string) => string;
  noUsVoices: string;
  sound: string;
  sfx: string;
  ambient: string;
  install: string;
  installed: string;
  installWhy: string;
  iosSteps: [string, string, string];
  installBtn: string;
  installMenu: string;
  deletePlayer: string;
  deleteWarn: (name: string) => [string, string];
  deleteBtn: (name: string) => string;
  deleteYes: string;
  cancel: string;
}

export const PARENT_TEXT: Record<Language, ParentStrings> = {
  en: {
    title: 'Parent area',
    back: 'Back',
    noSpeech:
      'Speech is not available in this browser, so words cannot be read aloud. Medium and Hard lessons need sound. Try Safari, Chrome or Edge.',
    language: 'Language',
    languageHelp:
      'The language of this parent area. Children choose the language of each lesson with the flags before they pick a level.',
    languageAuto: 'Automatic (browser language)',
    voice: 'Voice',
    voiceHelp:
      'Choose the voice that reads the words. Automatic uses a natural AI voice when online, and the device voice when offline. You can also pick one of this device’s voices for English lessons. Lessons in other languages always use the best voice available for that language.',
    voiceAuto: 'Automatic (natural AI voice)',
    test: 'Test',
    testFor: (l) => `Test ${l}`,
    noUsVoices: 'No US English voices were found. The device default will be used.',
    sound: 'Sound',
    sfx: 'Sound effects',
    ambient: 'Gentle background music',
    install: 'Install this app',
    installed: 'This app is installed. Nice! Your progress is better protected.',
    installWhy:
      'Installing the app helps protect progress, because browsers are less likely to clear saved data for installed apps. It also lets the game work offline.',
    iosSteps: ['Tap the Share button in Safari.', 'Choose Add to Home Screen.', 'Tap Add.'],
    installBtn: 'Install',
    installMenu:
      'Use your browser menu and choose Install app (or Add to Home Screen) if it is offered.',
    deletePlayer: 'Delete player',
    deleteWarn: () => ['Delete ', ' and all of their pandas and progress. This cannot be undone.'],
    deleteBtn: (n) => `Delete ${n}`,
    deleteYes: 'Yes, delete everything',
    cancel: 'Cancel',
  },
  pt: {
    title: 'Área dos pais',
    back: 'Voltar',
    noSpeech:
      'A fala não está disponível neste navegador, então as palavras não podem ser lidas em voz alta. As lições Médio e Difícil precisam de som. Experimente o Safari, o Chrome ou o Edge.',
    language: 'Idioma',
    languageHelp:
      'O idioma desta área dos pais. As crianças escolhem o idioma de cada lição pelas bandeiras, antes de escolher o nível.',
    languageAuto: 'Automático (idioma do navegador)',
    voice: 'Voz',
    voiceHelp:
      'Escolha a voz que lê as palavras. Automático usa uma voz natural de IA quando há internet, e a voz do aparelho quando não há. Você também pode escolher uma das vozes deste aparelho para as lições em inglês. As lições nos outros idiomas sempre usam a melhor voz disponível para o idioma.',
    voiceAuto: 'Automático (voz natural de IA)',
    test: 'Testar',
    testFor: (l) => `Testar ${l}`,
    noUsVoices: 'Nenhuma voz em inglês americano foi encontrada. A voz padrão do aparelho será usada.',
    sound: 'Som',
    sfx: 'Efeitos sonoros',
    ambient: 'Música de fundo suave',
    install: 'Instalar o app',
    installed: 'O app está instalado. Ótimo! O progresso fica mais protegido.',
    installWhy:
      'Instalar o app ajuda a proteger o progresso, porque os navegadores tendem a não apagar os dados de apps instalados. Também permite jogar sem internet.',
    iosSteps: [
      'Toque no botão Compartilhar do Safari.',
      'Escolha Adicionar à Tela de Início.',
      'Toque em Adicionar.',
    ],
    installBtn: 'Instalar',
    installMenu:
      'Use o menu do navegador e escolha Instalar app (ou Adicionar à tela inicial), se aparecer.',
    deletePlayer: 'Apagar jogador',
    deleteWarn: () => ['Apagar ', ' e todos os seus pandas e progresso. Isso não pode ser desfeito.'],
    deleteBtn: (n) => `Apagar ${n}`,
    deleteYes: 'Sim, apagar tudo',
    cancel: 'Cancelar',
  },
  fr: {
    title: 'Espace parents',
    back: 'Retour',
    noSpeech:
      'La synthèse vocale n’est pas disponible dans ce navigateur : les mots ne peuvent pas être lus à voix haute. Les leçons Moyen et Difficile ont besoin du son. Essayez Safari, Chrome ou Edge.',
    language: 'Langue',
    languageHelp:
      'La langue de cet espace parents. Les enfants choisissent la langue de chaque leçon avec les drapeaux, avant de choisir le niveau.',
    languageAuto: 'Automatique (langue du navigateur)',
    voice: 'Voix',
    voiceHelp:
      'Choisissez la voix qui lit les mots. Automatique utilise une voix d’IA naturelle en ligne, et la voix de l’appareil hors ligne. Vous pouvez aussi choisir une voix de cet appareil pour les leçons en anglais. Les leçons dans les autres langues utilisent toujours la meilleure voix disponible pour la langue.',
    voiceAuto: 'Automatique (voix d’IA naturelle)',
    test: 'Tester',
    testFor: (l) => `Tester ${l}`,
    noUsVoices: 'Aucune voix en anglais américain n’a été trouvée. La voix par défaut sera utilisée.',
    sound: 'Son',
    sfx: 'Effets sonores',
    ambient: 'Musique de fond douce',
    install: 'Installer l’application',
    installed: 'L’application est installée. Super ! La progression est mieux protégée.',
    installWhy:
      'Installer l’application aide à protéger la progression, car les navigateurs effacent moins souvent les données des applications installées. Le jeu fonctionne aussi hors ligne.',
    iosSteps: [
      'Touchez le bouton Partager dans Safari.',
      'Choisissez Sur l’écran d’accueil.',
      'Touchez Ajouter.',
    ],
    installBtn: 'Installer',
    installMenu:
      'Ouvrez le menu du navigateur et choisissez Installer l’application (ou Ajouter à l’écran d’accueil) si c’est proposé.',
    deletePlayer: 'Supprimer le joueur',
    deleteWarn: () => ['Supprimer ', ' ainsi que tous ses pandas et sa progression. C’est définitif.'],
    deleteBtn: (n) => `Supprimer ${n}`,
    deleteYes: 'Oui, tout supprimer',
    cancel: 'Annuler',
  },
  es: {
    title: 'Zona de padres',
    back: 'Atrás',
    noSpeech:
      'La voz no está disponible en este navegador, así que las palabras no se pueden leer en voz alta. Las lecciones Medio y Difícil necesitan sonido. Prueba Safari, Chrome o Edge.',
    language: 'Idioma',
    languageHelp:
      'El idioma de esta zona de padres. Los niños eligen el idioma de cada lección con las banderas, antes de elegir el nivel.',
    languageAuto: 'Automático (idioma del navegador)',
    voice: 'Voz',
    voiceHelp:
      'Elige la voz que lee las palabras. Automático usa una voz natural de IA con conexión a internet, y la voz del dispositivo sin conexión. También puedes elegir una de las voces de este dispositivo para las lecciones en inglés. Las lecciones en los otros idiomas siempre usan la mejor voz disponible para ese idioma.',
    voiceAuto: 'Automático (voz natural de IA)',
    test: 'Probar',
    testFor: (l) => `Probar ${l}`,
    noUsVoices: 'No se encontraron voces en inglés de EE. UU. Se usará la voz predeterminada del dispositivo.',
    sound: 'Sonido',
    sfx: 'Efectos de sonido',
    ambient: 'Música de fondo suave',
    install: 'Instalar la aplicación',
    installed: 'La aplicación está instalada. ¡Genial! El progreso queda mejor protegido.',
    installWhy:
      'Instalar la aplicación ayuda a proteger el progreso, porque los navegadores suelen no borrar los datos de las aplicaciones instaladas. También permite jugar sin conexión.',
    iosSteps: [
      'Toca el botón Compartir en Safari.',
      'Elige Añadir a pantalla de inicio.',
      'Toca Añadir.',
    ],
    installBtn: 'Instalar',
    installMenu:
      'Abre el menú del navegador y elige Instalar aplicación (o Añadir a pantalla de inicio) si aparece.',
    deletePlayer: 'Borrar jugador',
    deleteWarn: () => ['Borrar a ', ' y todos sus pandas y su progreso. Esto no se puede deshacer.'],
    deleteBtn: (n) => `Borrar a ${n}`,
    deleteYes: 'Sí, borrar todo',
    cancel: 'Cancelar',
  },
};
