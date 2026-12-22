/**
 * Utility pura per la gestione semantica delle icone/emoji per alimenti e prodotti per la casa in PantryAI.
 */

export interface ItemEmojiGroup {
  id: string;
  title: string;
  emojis: string[];
}

export const ITEM_EMOJI_GROUPS: ItemEmojiGroup[] = [
  {
    id: "food",
    title: "Alimenti & Bevande",
    emojis: [
      "🥛", "🧀", "🥚", "🧈", "🥣",
      "🍎", "🍌", "🍊", "🍋", "🍓", "🍇", "🥑",
      "🍅", "🥔", "🧅", "🥕", "🥗", "🥒", "🍄", "🥦",
      "🍞", "🥐", "🍕", "🍝", "🍚",
      "🥩", "🍗", "🥓", "🌭", "🍔",
      "🐟", "🦐", "🫘",
      "🍪", "🍫", "🍰", "🍨", "🍯",
      "☕", "🍵", "🧃", "💧", "🍺", "🍷", "🫒", "🥫", "❄️",
    ],
  },
  {
    id: "cleaning",
    title: "Pulizia & Bucato",
    emojis: ["🧹", "🧼", "🧽", "🧺", "🫧", "🪣", "🧴", "🗑️", "🧤", "🪠", "🪟"],
  },
  {
    id: "personal_care",
    title: "Igiene & Cura Persona",
    emojis: ["🧴", "🧼", "🪥", "🪒", "🧻", "🛁", "🩹", "💊", "💄", "💅", "🪮", "🌸"],
  },
  {
    id: "kitchen_consumables",
    title: "Cucina & Consumo",
    emojis: ["🧻", "🥡", "🍴", "🍽️", "🧊", "🧂", "🍳", "🥢", "🍶"],
  },
  {
    id: "home_maintenance",
    title: "Casa & Piccola Manutenzione",
    emojis: ["💡", "🔋", "🕯️", "🔌", "🪛", "🔨", "🔧", "✂️", "📦", "🪴", "💐", "🔑", "🔥"],
  },
  {
    id: "pets",
    title: "Animali Domestici",
    emojis: ["🐾", "🐶", "🐱", "🦴", "🐕", "🐈", "🦜", "🐰", "🐟", "🐹"],
  },
];

export const POPULAR_FOOD_EMOJIS: string[] = ITEM_EMOJI_GROUPS.flatMap((group) => group.emojis);
export const POPULAR_ITEM_EMOJIS: string[] = POPULAR_FOOD_EMOJIS;

export const FOOD_EMOJI_KEYWORDS: Record<string, string> = {
  // Latticini & Uova
  latte: "🥛",
  latticini: "🥛",
  yogurt: "🥣",
  panna: "🥛",
  burro: "🧈",
  formaggio: "🧀",
  parmigiano: "🧀",
  grana: "🧀",
  mozzarella: "🧀",
  ricotta: "🧀",
  gorgonzola: "🧀",
  stracchino: "🧀",
  caciotta: "🧀",
  pecorino: "🧀",
  fontina: "🧀",
  provola: "🧀",
  scamorza: "🧀",
  uova: "🥚",
  uovo: "🥚",

  // Frutta
  mela: "🍎",
  mele: "🍎",
  pera: "🍐",
  pere: "🍐",
  banana: "🍌",
  banane: "🍌",
  arancia: "🍊",
  arance: "🍊",
  mandarino: "🍊",
  mandarini: "🍊",
  clementina: "🍊",
  limone: "🍋",
  limoni: "🍋",
  fragola: "🍓",
  fragole: "🍓",
  uva: "🍇",
  anguria: "🍉",
  cocomero: "🍉",
  melone: "🍈",
  pesca: "🍑",
  pesche: "🍑",
  albicocca: "🍑",
  albicocche: "🍑",
  ciliegia: "🍒",
  ciliegie: "🍒",
  kiwi: "🥝",
  ananas: "🍍",
  mango: "🥭",
  avocado: "🥑",
  mirtilli: "🫐",
  more: "🫐",
  lamponi: "🍓",

  // Verdura & Ortaggi
  pomodoro: "🍅",
  pomodori: "🍅",
  passata: "🍅",
  pelati: "🍅",
  salsa: "🍅",
  patata: "🥔",
  patate: "🥔",
  cipolla: "🧅",
  cipolle: "🧅",
  scalogno: "🧅",
  aglio: "🧄",
  carota: "🥕",
  carote: "🥕",
  insalata: "🥗",
  lattuga: "🥗",
  rucola: "🥗",
  spinaci: "🥬",
  bietola: "🥬",
  verdura: "🥬",
  verdure: "🥬",
  zucchina: "🥒",
  zucchine: "🥒",
  cetriolo: "🥒",
  cetrioli: "🥒",
  melanzana: "🍆",
  melanzane: "🍆",
  peperone: "🫑",
  peperoni: "🫑",
  fungo: "🍄",
  funghi: "🍄",
  champignon: "🍄",
  porcini: "🍄",
  broccolo: "🥦",
  broccoli: "🥦",
  cavolfiore: "🥦",
  cavolo: "🥬",
  mais: "🌽",
  sedano: "🥬",
  finocchio: "🥬",
  carciofo: "🥬",
  carciofi: "🥬",
  asparagi: "🥬",
  zucca: "🎃",

  // Pane, Farinacei & Cereali
  pane: "🍞",
  pagnotta: "🍞",
  baguette: "🥖",
  toast: "🍞",
  focaccia: "🍕",
  pizza: "🍕",
  croissant: "🥐",
  cornetto: "🥐",
  brioche: "🥐",
  pasta: "🍝",
  spaghetti: "🍝",
  penne: "🍝",
  fusilli: "🍝",
  rigatoni: "🍝",
  tagliatelle: "🍝",
  lasagna: "🍝",
  lasagne: "🍝",
  gnocchi: "🍝",
  tortellini: "🥟",
  ravioli: "🥟",
  riso: "🍚",
  risotto: "🍚",
  basmati: "🍚",
  farina: "🌾",
  cereali: "🥣",
  muesli: "🥣",
  avena: "🥣",
  orzo: "🌾",
  farro: "🌾",

  // Carne & Salumi
  carne: "🥩",
  manzo: "🥩",
  vitello: "🥩",
  maiale: "🥩",
  bistecca: "🥩",
  hamburger: "🍔",
  svizzera: "🍔",
  macinato: "🥩",
  pollo: "🍗",
  tacchino: "🍗",
  fuso: "🍗",
  petto: "🍗",
  prosciutto: "🥓",
  speck: "🥓",
  pancetta: "🥓",
  bacon: "🥓",
  salame: "🥓",
  salsiccia: "🌭",
  salsicce: "🌭",
  wurstel: "🌭",
  mortadella: "🥓",
  bresaola: "🥓",

  // Pesce & Frutti di mare
  pesce: "🐟",
  salmone: "🐟",
  tonno: "🐟",
  merluzzo: "🐟",
  branzino: "🐟",
  orata: "🐟",
  trota: "🐟",
  pescespada: "🐟",
  platessa: "🐟",
  gambero: "🦐",
  gamberi: "🦐",
  scampi: "🦐",
  cozze: "🦪",
  vongole: "🦪",
  calamaro: "🦑",
  calamari: "🦑",
  polpo: "🐙",

  // Legumi
  fagioli: "🫘",
  ceci: "🫘",
  lenticchie: "🫘",
  piselli: "🫘",
  soia: "🫘",
  fave: "🫘",

  // Dolci, Snack & Colazione
  biscotti: "🍪",
  biscotto: "🍪",
  cookie: "🍪",
  cookies: "🍪",
  cioccolato: "🍫",
  cioccolata: "🍫",
  nutella: "🍫",
  cacao: "🍫",
  torta: "🍰",
  torte: "🍰",
  crostata: "🍰",
  muffin: "🧁",
  pasticcino: "🧁",
  gelato: "🍨",
  ghiacciolo: "🍧",
  marmellata: "🍯",
  confettura: "🍯",
  miele: "🍯",
  caramelle: "🍬",
  gomme: "🍬",
  popcorn: "🍿",
  patatine: "🥔",
  snack: "🥨",
  cracker: "🍘",
  fette: "🍞",

  // Condimenti, Salse & Oli
  olio: "🫒",
  olive: "🫒",
  aceto: "🫒",
  sale: "🧂",
  pepe: "🧂",
  spezie: "🧂",
  origano: "🌿",
  basilico: "🌿",
  rosmarino: "🌿",
  maionese: "🥫",
  ketchup: "🥫",
  senape: "🥫",

  // Bevande (chiavi già normalizzate senza accenti)
  caffe: "☕",
  espresso: "☕",
  cappuccino: "☕",
  te: "🍵",
  tisana: "🍵",
  acqua: "💧",
  succo: "🧃",
  aranciata: "🧃",
  spremuta: "🧃",
  cola: "🥤",
  bibita: "🥤",
  birra: "🍺",
  vino: "🍷",
  spumante: "🍾",
  prosecco: "🍾",

  // Pulizia, Detersivi & Bucato
  detersivo: "🫧",
  detersivi: "🫧",
  ammorbidente: "🧴",
  candeggina: "🧴",
  sgrassatore: "🫧",
  anticalcare: "🫧",
  lavastoviglie: "🫧",
  brillantante: "🫧",
  bucato: "🧺",
  lavatrice: "🧺",
  igienizzante: "🧴",
  disinfettante: "🧴",
  "candeggina delicata": "🧴",
  alcol: "🧴",
  alcool: "🧴",
  spugna: "🧽",
  spugne: "🧽",
  spugnetta: "🧽",
  spugnette: "🧽",
  panno: "🧽",
  panni: "🧽",
  microfibra: "🧽",
  scopa: "🧹",
  scope: "🧹",
  paletta: "🧹",
  mocio: "🧹",
  spazzolone: "🧹",
  secchio: "🪣",
  guanti: "🧤",
  sacchetto: "🗑️",
  sacchetti: "🗑️",
  spazzatura: "🗑️",
  immondizia: "🗑️",
  pattumiera: "🗑️",
  umido: "🗑️",
  differenziata: "🗑️",
  sacchi: "🗑️",
  aspirapolvere: "🧹",
  deumidificatore: "🫧",
  profumatore: "🌸",
  "deodorante ambienti": "🌸",
  vetri: "🪟",
  vetril: "🪟",

  // Igiene & Cura Persona
  bagnoschiuma: "🧴",
  docciaschiuma: "🧴",
  sapone: "🧼",
  saponetta: "🧼",
  shampoo: "🧴",
  balsamo: "🧴",
  crema: "🧴",
  lozione: "🧴",
  idratante: "🧴",
  dentifricio: "🪥",
  spazzolino: "🪥",
  spazzolini: "🪥",
  collutorio: "🧴",
  "filo interdentale": "🪥",
  "carta igienica": "🧻",
  cartaigenica: "🧻",
  fazzoletti: "🧻",
  fazzoletto: "🧻",
  scottex: "🧻",
  asciugatutto: "🧻",
  rotolone: "🧻",
  assorbenti: "🌸",
  assorbente: "🌸",
  tampax: "🌸",
  proteggislip: "🌸",
  salviette: "🧻",
  salviettine: "🧻",
  dischetti: "🫧",
  cotone: "🫧",
  struccante: "🧴",
  rasoio: "🪒",
  rasoi: "🪒",
  lametta: "🪒",
  lamette: "🪒",
  "schiuma da barba": "🪒",
  dopobarba: "🧴",
  deodorante: "🧴",
  profumo: "🧴",
  cerotti: "🩹",
  cerotto: "🩹",
  garza: "🩹",
  medicinale: "💊",
  medicinali: "💊",
  farmaco: "💊",
  farmaci: "💊",
  tachipirina: "💊",
  aspirina: "💊",
  antidolorifico: "💊",
  pettine: "🪮",
  spazzola: "🪮",
  smalto: "💅",
  solvente: "💅",
  acetone: "💅",
  trucco: "💄",
  rossetto: "💄",
  mascara: "💄",

  // Cucina & Articoli di Consumo
  pellicola: "🧻",
  alluminio: "🧻",
  stagnola: "🧻",
  "carta forno": "🧻",
  cartaforno: "🧻",
  cannucce: "🥤",
  cannuccia: "🥤",
  stuzzicadenti: "🥢",
  tovaglioli: "🧻",
  tovagliolo: "🧻",
  "piatti plastica": "🍽️",
  "piatti monouso": "🍽️",
  "bicchieri plastica": "🥤",
  "posate plastica": "🍴",
  "sacchetti gelo": "❄️",
  "sacchetti freezer": "❄️",

  // Casa, Manutenzione & Fai-da-te
  lampadina: "💡",
  lampadine: "💡",
  lampada: "💡",
  pila: "🔋",
  pile: "🔋",
  batteria: "🔋",
  batterie: "🔋",
  stilo: "🔋",
  ministilo: "🔋",
  candela: "🕯️",
  candele: "🕯️",
  fiammiferi: "🔥",
  fiammifero: "🔥",
  accendino: "🔥",
  colla: "📦",
  attack: "📦",
  nastro: "📦",
  adesivo: "📦",
  forbici: "✂️",
  forbicine: "✂️",
  cacciavite: "🪛",
  martello: "🔨",
  chiave: "🔑",
  chiavi: "🔑",
  lucchetto: "🔑",
  pianta: "🪴",
  piante: "🪴",
  terriccio: "🪴",
  concime: "🪴",
  fiori: "💐",

  // Animali Domestici
  croccantini: "🐾",
  crocchette: "🐾",
  crocche: "🐾",
  lettiera: "🐾",
  sabbietta: "🐾",
  "cibo cane": "🐾",
  "cibo gatto": "🐾",
  scatoletta: "🐾",
  scatolette: "🐾",
  cane: "🐾",
  gatto: "🐾",
  cucciolo: "🐾",
  guinzaglio: "🐾",
  collare: "🐾",
  ciotola: "🐾",
  osso: "🦴",
  ossi: "🦴",
  "snack cane": "🦴",
  "snack gatto": "🦴",
};

export const CATEGORY_FALLBACK_EMOJIS: Record<string, string> = {
  "Frutta e Verdura": "🥦",
  Frutta: "🍎",
  Verdura: "🥬",
  "Carne e Pesce": "🥩",
  Carne: "🥩",
  Pesce: "🐟",
  "Latticini e Uova": "🧀",
  Latticini: "🥛",
  Dispensa: "🥫",
  "Pasta e Riso": "🍝",
  Surgelati: "❄️",
  Freezer: "❄️",
  "Dolci e Snack": "🍪",
  Colazione: "🥐",
  Bevande: "🧃",
  Condimenti: "🫒",
  Spezie: "🧂",
  "Pane e Sostituti": "🍞",
  Legumi: "🫘",
  Pulizia: "🧹",
  "Pulizia e Casa": "🧹",
  "Pulizia Casa": "🧹",
  Detersivi: "🫧",
  Bucato: "🧺",
  Igiene: "🧴",
  "Igiene e Bellezza": "🧴",
  "Igiene e Cura Persona": "🧴",
  "Cura della Persona": "🧴",
  "Cura Persona": "🧴",
  Bagno: "🧼",
  Casa: "🏠",
  "Cucina & Consumo": "🧻",
  "Materiali Consumo": "🧻",
  "Articoli Consumo": "🧻",
  Animali: "🐾",
  "Animali Domestici": "🐾",
  "Pet Care": "🐾",
  Manutenzione: "💡",
  "Piccola Manutenzione": "💡",
  "Fai da Te": "🔧",
  Altro: "🍽️",
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Precompila le frasi multi-parola ordinate per lunghezza decrescente
const MULTI_WORD_ENTRIES: Array<{ regex: RegExp; emoji: string }> = Object.entries(
  FOOD_EMOJI_KEYWORDS
)
  .filter(([kw]) => kw.includes(" "))
  .sort(([a], [b]) => b.length - a.length)
  .map(([kw, emoji]) => ({
    regex: new RegExp(`\\b${escapeRegex(kw)}\\b`),
    emoji,
  }));

// Chiavi a singola parola di lunghezza >= 4 per match parziale/prefisso sicuro
const LONG_SINGLE_WORD_ENTRIES: Array<[string, string]> = Object.entries(FOOD_EMOJI_KEYWORDS).filter(
  ([kw]) => !kw.includes(" ") && kw.length >= 4
);

/**
 * Risolve l'emoji o icona migliore per un prodotto con priorità deterministica a 3 livelli:
 * 1. Frasi multi-parola \b...\b ordinate per lunghezza decrescente ("sacchetti gelo" -> ❄️, "snack cane" -> 🦴)
 * 2. Match esatto su singolo token
 * 3. Match parziale/prefisso solo per chiavi con lunghezza >= 4 (evita "Polpette"/"Torte" -> 🍵 e "Pesto rosso" -> 🦴)
 */
export function getFoodIcon(
  productName?: string,
  category?: string,
  customIcon?: string | null
): string {
  if (customIcon && customIcon.trim() !== "") {
    return customIcon.trim();
  }

  if (productName) {
    const cleanName = productName
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    // Livello 1: frasi multi-parola ordinate per lunghezza decrescente
    for (const entry of MULTI_WORD_ENTRIES) {
      if (entry.regex.test(cleanName)) {
        return entry.emoji;
      }
    }

    const words = cleanName.split(" ").filter(Boolean);

    // Livello 2: match esatto su singolo token
    for (const word of words) {
      if (Object.prototype.hasOwnProperty.call(FOOD_EMOJI_KEYWORDS, word) && !word.includes(" ")) {
        return FOOD_EMOJI_KEYWORDS[word]!;
      }
    }

    // Livello 3: match parziale/prefisso solo per chiavi e token >= 4 caratteri
    for (const word of words) {
      if (word.length < 4) continue;
      for (const [kw, emoji] of LONG_SINGLE_WORD_ENTRIES) {
        if (word.startsWith(kw) || kw.startsWith(word)) {
          return emoji;
        }
        if (
          word.length >= 5 &&
          kw.length >= 5 &&
          Math.abs(word.length - kw.length) <= 1 &&
          word.slice(0, -1) === kw.slice(0, -1)
        ) {
          return emoji;
        }
      }
    }
  }

  // Fallback su categoria
  if (category && category.trim()) {
    const trimmedCat = category.trim();
    if (CATEGORY_FALLBACK_EMOJIS[trimmedCat]) {
      return CATEGORY_FALLBACK_EMOJIS[trimmedCat]!;
    }
    for (const [catName, emoji] of Object.entries(CATEGORY_FALLBACK_EMOJIS)) {
      if (trimmedCat.toLowerCase().includes(catName.toLowerCase())) {
        return emoji;
      }
    }
  }

  return "🍽️";
}

export const getItemIcon = getFoodIcon;
