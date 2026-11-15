/**
 * Utility per la gestione semantica delle icone/emoji per alimenti e prodotti per la casa in PantryAI.
 * Include mapping lessicale italiano/inglese per alimenti, prodotti per la pulizia, igiene,
 * cura della persona, articoli di consumo cucina, animali e piccola manutenzione.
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
      "☕", "🍵", "🧃", "💧", "🍺", "🍷", "🫒", "🥫", "❄️"
    ]
  },
  {
    id: "cleaning",
    title: "Pulizia & Bucato",
    emojis: [
      "🧹", "🧼", "🧽", "🧺", "🫧", "🪣", "🧴", "🗑️", "🧤", "🪠", "🪟"
    ]
  },
  {
    id: "personal_care",
    title: "Igiene & Cura Persona",
    emojis: [
      "🧴", "🧼", "🪥", "🪒", "🧻", "🛁", "🩹", "💊", "💄", "💅", "🪮", "🌸"
    ]
  },
  {
    id: "kitchen_consumables",
    title: "Cucina & Consumo",
    emojis: [
      "🧻", "🥡", "🍴", "🍽️", "🧊", "🧂", "🍳", "🥢", "🍶"
    ]
  },
  {
    id: "home_maintenance",
    title: "Casa & Piccola Manutenzione",
    emojis: [
      "💡", "🔋", "🕯️", "🔌", "🪛", "🔨", "🔧", "✂️", "📦", "🪴", "💐", "🔑", "🔥"
    ]
  },
  {
    id: "pets",
    title: "Animali Domestici",
    emojis: [
      "🐾", "🐶", "🐱", "🦴", "🐕", "🐈", "🦜", "🐰", "🐟", "🐹"
    ]
  }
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

  // Bevande
  caffe: "☕",
  caffè: "☕",
  espresso: "☕",
  cappuccino: "☕",
  te: "🍵",
  tè: "🍵",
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

  // --- COSE PER LA CASA ---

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
  // Alimenti
  "Frutta e Verdura": "🥦",
  "Frutta": "🍎",
  "Verdura": "🥬",
  "Carne e Pesce": "🥩",
  "Carne": "🥩",
  "Pesce": "🐟",
  "Latticini e Uova": "🧀",
  "Latticini": "🥛",
  "Dispensa": "🥫",
  "Pasta e Riso": "🍝",
  "Surgelati": "❄️",
  "Freezer": "❄️",
  "Dolci e Snack": "🍪",
  "Colazione": "🥐",
  "Bevande": "🧃",
  "Condimenti": "🫒",
  "Spezie": "🧂",
  "Pane e Sostituti": "🍞",
  "Legumi": "🫘",

  // Casa, Pulizia & Manutenzione
  "Pulizia": "🧹",
  "Pulizia e Casa": "🧹",
  "Pulizia Casa": "🧹",
  "Detersivi": "🫧",
  "Bucato": "🧺",
  "Igiene": "🧴",
  "Igiene e Bellezza": "🧴",
  "Igiene e Cura Persona": "🧴",
  "Cura della Persona": "🧴",
  "Cura Persona": "🧴",
  "Bagno": "🧼",
  "Casa": "🏠",
  "Cucina & Consumo": "🧻",
  "Materiali Consumo": "🧻",
  "Articoli Consumo": "🧻",
  "Animali": "🐾",
  "Animali Domestici": "🐾",
  "Pet Care": "🐾",
  "Manutenzione": "💡",
  "Piccola Manutenzione": "💡",
  "Fai da Te": "🔧",
  "Altro": "🍽️",
};

/**
 * Risolve l'emoji o icona migliore per un prodotto (alimentare o per la casa).
 * Ordine di priorità:
 * 1. Icona personalizzata esplicita (se presente su Firestore)
 * 2. Corrispondenza semantica con il nome del prodotto
 * 3. Fallback per categoria di appartenenza
 * 4. Fallback generico standard '🍽️'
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
      .replace(/[^a-z0-9\s]/g, " ");

    const words = cleanName.split(/\s+/).filter(Boolean);

    // 1. Cerca prima corrispondenza esatta di parole
    for (const word of words) {
      if (FOOD_EMOJI_KEYWORDS[word]) {
        return FOOD_EMOJI_KEYWORDS[word];
      }
    }

    // 2. Cerca corrispondenza parziale (es. "mozzarelle" -> "mozzarella", "candeggine" -> "candeggina")
    for (const [kw, emoji] of Object.entries(FOOD_EMOJI_KEYWORDS)) {
      if (cleanName.includes(kw)) {
        return emoji;
      }
    }
  }

  // 3. Fallback su categoria
  if (category && category.trim()) {
    const trimmedCat = category.trim();
    if (CATEGORY_FALLBACK_EMOJIS[trimmedCat]) {
      return CATEGORY_FALLBACK_EMOJIS[trimmedCat];
    }
    for (const [catName, emoji] of Object.entries(CATEGORY_FALLBACK_EMOJIS)) {
      if (trimmedCat.toLowerCase().includes(catName.toLowerCase())) {
        return emoji;
      }
    }
  }

  // 4. Default generale
  return "🍽️";
}

export const getItemIcon = getFoodIcon;
