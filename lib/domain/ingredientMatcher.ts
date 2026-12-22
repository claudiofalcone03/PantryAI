export interface MatchableProduct {
  productId?: string;
  productName: string;
}

/**
 * Mappatura lemmi irregolari per alimenti italiani (plurale -> singolare)
 */
const IRREGULAR_SINGULARS: Record<string, string> = {
  uova: "uovo",
  asparagi: "asparago",
  funghi: "fungo",
  fagioli: "fagiolo",
  piselli: "pisello",
  ceci: "cece",
  pomodori: "pomodoro",
  limoni: "limone",
  arance: "arancia",
  pesche: "pesca",
  noci: "noce",
  mandorle: "mandorla",
  nocciole: "nocciola",
  patate: "patata",
  carote: "carota",
  mele: "mela",
  pere: "pera",
  banane: "banana",
  fragole: "fragola",
  cipolle: "cipolla",
  zucchine: "zucchina",
  melanzane: "melanzana",
  spicchi: "spicchio",
  cetrioli: "cetriolo",
  peperoni: "peperone",
  carciofi: "carciofo",
  spinaci: "spinacio",
  finocchi: "finocchio",
  biscotti: "biscotto",
};

/**
 * Singolari italiani terminanti in -e che non devono MAI essere mutati in -a
 */
const PRESERVED_E_SINGULARS = new Set<string>([
  ...Object.values(IRREGULAR_SINGULARS).filter((w) => w.endsWith("e")),
  "salmone",
  "pane",
  "latte",
  "pesce",
  "sale",
  "pepe",
  "miele",
  "carne",
  "maiale",
  "senape",
  "maionese",
  "integrale",
  "vegetale",
  "glutine",
  "caffelatte",
  "fette",
  "zenzere",
  "origane",
  "peperoncino",
  "sedano",
  "scalogno",
  "margarina",
  "bevanda",
  "crème",
]);

/**
 * Suffissi maschili/neutri italiani singolari che terminano in -e
 */
const SINGULAR_E_SUFFIXES = [
  "one",
  "ale",
  "ele",
  "ile",
  "ole",
  "ule",
  "ame",
  "ume",
  "ore",
  "ese",
  "nte",
  "tte",
  "sce",
  "ece",
  "oce",
  "ice",
  "ane",
  "ine",
];

/**
 * Parole di misura, contenitori e rumore culinario (esclusi qualificatori dietetici!)
 */
const UNITS_AND_NOISE_WORDS = new Set([
  // Unità metriche
  "g", "gr", "grammi", "kg", "chili", "chilogrammi", "mg",
  "l", "lt", "litri", "litro", "ml", "millilitri", "cl", "dl",
  // Contenitori e confezioni
  "pezzo", "pezzi", "pz", "pzo", "confezione", "confezioni", "conf",
  "vasetto", "vasetti", "barattolo", "barattoli", "tubetto", "tubetti",
  "bustina", "bustine", "busta", "buste", "scatoletta", "scatolette",
  "lattina", "lattine", "pacco", "pacchi", "bottiglia", "bottiglie",
  // Tagli e porzioni
  "fetta", "fette", "fettina", "fettine", "spicchio", "spicchi",
  "cucchiaio", "cucchiai", "cucchiaino", "cucchiaini",
  "bicchiere", "bicchieri", "tazza", "tazze", "ciotola",
  "pizzico", "pizzichi", "manciata", "manciate", "rametto", "rametti",
  "foglia", "foglie", "filo", "goccia", "gocce", "cubetto", "cubetti",
  // Indicazioni accessorie
  "qb", "circa", "abbondante", "fresco", "fresca",
  "freschi", "fresche", "cotto", "cotta", "crudo", "cruda", "macinato",
  "macinata", "tritato", "tritata", "tagliato", "tagliata",
  "pelato", "pelati", "interi",
]);

/**
 * Frasi di rumore multi-parola da rimuovere prima della tokenizzazione
 */
const MULTI_WORD_NOISE_REGEX =
  /\b(?:q\.?\s*b\.?|quanto\s+basta|a\s+dadini|a\s+fette|a\s+cubetti|a\s+piacere|a\s+pezzetti)\b/gi;

/**
 * Elisioni italiane comuni (d', un', dell', all', l')
 */
const ELISION_REGEX = /\b(?:d|un|dell|all|l)['’]/gi;

/**
 * Preposizioni e articoli italiani (nota: "senza" NON è stop-word per sicurezza dietetica)
 */
const STOP_WORDS = new Set([
  "di", "d", "del", "dello", "della", "dei", "degli", "delle",
  "da", "in", "con", "su", "per", "tra", "fra", "a", "al", "allo",
  "alla", "ai", "agli", "alle", "un", "uno", "una", "il",
  "lo", "la", "i", "gli", "le", "e", "ed", "o", "oppure",
]);

const PLANT_QUALIFIERS = new Set([
  "soia",
  "avena",
  "mandorla",
  "cocco",
  "vegetale",
  "vegano",
  "vegana",
  "nocciola",
]);

const DAIRY_FAT_QUALIFIERS = new Set([
  "intero",
  "intera",
  "scremato",
  "scremata",
  "parzialmente",
  "vaccino",
]);

interface DietaryVariantProfile {
  lactoseFree: boolean;
  glutenFree: boolean;
  plantVariants: Set<string>;
  dairyVariants: Set<string>;
}

function extractDietaryProfile(raw: string): DietaryVariantProfile {
  const lower = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const lactoseFree = /\b(?:senza\s+lattosio|delattosat[oaie]|alta\s+digeribilita|zymil)\b/.test(
    lower
  );
  const glutenFree = /\b(?:senza\s+glutine|gluten\s+free)\b/.test(lower);

  const tokens = lower.split(/\s+/).filter(Boolean).map(singularizeItalianWord);
  const plantVariants = new Set<string>();
  const dairyVariants = new Set<string>();

  for (const token of tokens) {
    if (PLANT_QUALIFIERS.has(token)) {
      plantVariants.add(token);
    }
    if (DAIRY_FAT_QUALIFIERS.has(token)) {
      dairyVariants.add(token);
    }
  }

  return { lactoseFree, glutenFree, plantVariants, dairyVariants };
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const val of a) {
    if (!b.has(val)) return false;
  }
  return true;
}

/**
 * Blocca il matching tra varianti dieteticamente o allergenicamente incompatibili
 * (es. "Latte Intero" NON deve mai matchare "Latte di soia" o "Latte senza lattosio").
 */
function hasDietaryMismatch(a: DietaryVariantProfile, b: DietaryVariantProfile): boolean {
  if (a.glutenFree !== b.glutenFree) return true;
  if (a.lactoseFree !== b.lactoseFree) return true;
  if (!setsEqual(a.plantVariants, b.plantVariants)) return true;

  if (a.dairyVariants.size > 0 && (b.plantVariants.size > 0 || b.lactoseFree)) return true;
  if (b.dairyVariants.size > 0 && (a.plantVariants.size > 0 || a.lactoseFree)) return true;

  return false;
}

/**
 * Normalizza una singola parola italiana riconducendola al singolare,
 * preservando i sostantivi singolari in -e (es. limone, peperone, cece, noce, salmone, pane, latte, pesce).
 */
export function singularizeItalianWord(word: string): string {
  const clean = word.toLowerCase().trim();
  if (clean.length <= 3) return clean;

  if (IRREGULAR_SINGULARS[clean]) {
    return IRREGULAR_SINGULARS[clean]!;
  }

  if (PRESERVED_E_SINGULARS.has(clean)) {
    return clean;
  }

  // Regole desinenze plurali femminili con consonante dura
  if (clean.endsWith("che")) return clean.slice(0, -3) + "ca";
  if (clean.endsWith("ghe")) return clean.slice(0, -3) + "ga";

  // Preserva singolari maschili/neutri in -e (limone, peperone, salmone, integrale, vegetale...)
  if (clean.endsWith("e")) {
    if (SINGULAR_E_SUFFIXES.some((suffix) => clean.endsWith(suffix))) {
      return clean;
    }
    return clean.slice(0, -1) + "a";
  }

  if (clean.endsWith("i")) {
    return clean.slice(0, -1) + "o";
  }

  return clean;
}

/**
 * Pulisce una stringa ingrediente rimuovendo quantità, unità, frasi rumore, stop-word e normalizzando le parole.
 * Preserva i qualificatori dietetici essenziali (intero, scremato, senza lattosio, soia, avena, mandorla, senza glutine, integrale, vegetale).
 */
export function normalizeFoodItem(raw: string): {
  normalized: string;
  tokens: string[];
} {
  if (!raw) return { normalized: "", tokens: [] };

  // 1. Rimuovi note tra parentesi es. (400g) o (facoltativo)
  let clean = raw.replace(/\([^)]*\)/g, " ");

  // 2. Rimuovi frasi di rumore multi-parola prima della tokenizzazione
  clean = clean.replace(MULTI_WORD_NOISE_REGEX, " ");

  // 3. Rimuovi elisioni comuni (d', un', dell', all', l')
  clean = clean.replace(ELISION_REGEX, " ");

  // 4. Rimuovi numeri e frazioni es. "4", "1/2", "0.5", "1,5"
  clean = clean.replace(/\b\d+(?:[.,/]\d+)?\b/g, " ");

  // 5. Rimuovi caratteri speciali e punteggiatura
  clean = clean.replace(/[^\p{L}\s'’]/gu, " ");

  // 6. Normalizza apostrofi residui
  clean = clean.replace(/['’]/g, " ");

  // 7. Tokenizza e filtra parole
  const rawTokens = clean
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const meaningfulTokens = rawTokens
    .filter((t) => !UNITS_AND_NOISE_WORDS.has(t) && !STOP_WORDS.has(t) && t.length > 1)
    .map(singularizeItalianWord);

  return {
    normalized: meaningfulTokens.join(" "),
    tokens: meaningfulTokens,
  };
}

/**
 * Confronta due token alimentari evitando false sottostringhe casuali.
 */
export function isTokenMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const minLen = Math.min(a.length, b.length);
  const lenDiff = Math.abs(a.length - b.length);
  if (minLen >= 4 && lenDiff <= 1 && (a.startsWith(b) || b.startsWith(a))) {
    return true;
  }
  return false;
}

/**
 * Calcola il Dice Coefficient tra due set di token.
 */
function calculateTokenOverlap(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  let matches = 0;
  for (const token of tokensA) {
    if (tokensB.some((b) => isTokenMatch(token, b))) {
      matches++;
    }
  }

  return (2 * matches) / (tokensA.length + tokensB.length);
}

export interface PantryMatchResult<T extends MatchableProduct = MatchableProduct> {
  matched: boolean;
  matchedProduct?: T;
  confidence: number;
  reason?: string;
}

/**
 * Cerca un alimento specificato nella lista dei prodotti della dispensa
 * utilizzando matching esatto, lemmatizzazione italiana, token overlap e guardie dietetiche.
 */
export function findPantryMatch<T extends MatchableProduct>(
  ingredientName: string,
  pantryProducts: T[]
): PantryMatchResult<T> {
  if (!ingredientName || !pantryProducts || pantryProducts.length === 0) {
    return { matched: false, confidence: 0 };
  }

  const ingParsed = normalizeFoodItem(ingredientName);
  if (ingParsed.tokens.length === 0) {
    return { matched: false, confidence: 0 };
  }
  const ingDietary = extractDietaryProfile(ingredientName);

  let bestProduct: T | undefined = undefined;
  let highestScore = 0;
  let matchReason = "";

  for (const product of pantryProducts) {
    if (!product.productName) continue;

    const prodDietary = extractDietaryProfile(product.productName);
    if (hasDietaryMismatch(ingDietary, prodDietary)) {
      continue;
    }

    const prodParsed = normalizeFoodItem(product.productName);
    if (prodParsed.tokens.length === 0) continue;

    // 1. Match Esatto Normalizzato
    if (ingParsed.normalized === prodParsed.normalized) {
      return {
        matched: true,
        matchedProduct: product,
        confidence: 1.0,
        reason: `Match esatto con ${product.productName}`,
      };
    }

    // 2. Controllo inclusione di tutti i token chiave dell'ingrediente nel prodotto
    const allIngTokensInProd = ingParsed.tokens.every((token) =>
      prodParsed.tokens.some((pToken) => isTokenMatch(token, pToken))
    );

    if (allIngTokensInProd && ingParsed.tokens.length > 0) {
      const ratio = ingParsed.tokens.length / prodParsed.tokens.length;
      if (ratio >= 0.5) {
        const score = 0.85 + 0.1 * ratio;
        if (score > highestScore) {
          highestScore = score;
          bestProduct = product;
          matchReason = `Contiene tutti i termini in ${product.productName}`;
        }
      }
      continue;
    }

    // 3. Controllo token overlap semantico
    const overlapScore = calculateTokenOverlap(ingParsed.tokens, prodParsed.tokens);
    if (overlapScore > highestScore) {
      highestScore = overlapScore;
      bestProduct = product;
      matchReason = `Corrispondenza semantica (${Math.round(overlapScore * 100)}%) con ${product.productName}`;
    }
  }

  const CONFIDENCE_THRESHOLD = 0.65;
  const isMatched = highestScore >= CONFIDENCE_THRESHOLD && bestProduct !== undefined;

  return {
    matched: isMatched,
    matchedProduct: isMatched ? bestProduct : undefined,
    confidence: highestScore,
    reason: matchReason,
  };
}
