/**
 * Utility per la gestione semantica delle icone SVG (e retrocompatibilità emoji)
 * per alimenti e prodotti per la casa in PantryAI.
 *
 * Architettura Ibrida MIT (100% locale / offline PWA):
 * - Iconito Food (`iconito:*`): 120 icone dedicate agli ingredienti di dispensa
 * - Microsoft Fluent Emoji Flat (`fluent:*`): 95 icone di completamento per frutta/verdura extra
 *   e reparti casa, pulizia, igiene, cucina, manutenzione e animali domestici.
 */

export type FoodIconPack = "iconito" | "fluent";

export interface FoodIconDefinition {
  id: string;
  src: string;
  label: string;
  pack: FoodIconPack;
  /** Parole chiave opzionali per la ricerca rapida nel selettore icone */
  tags?: string;
}

export interface ItemIconGroup {
  id: string;
  title: string;
  icons: string[];
}

export interface ItemEmojiGroup {
  id: string;
  title: string;
  emojis: string[];
}

export type ResolvedFoodIconAsset =
  | {
      type: "svg";
      id: string;
      src: string;
      label: string;
    }
  | {
      type: "emoji";
      value: string;
    };

function iconitoDef(slug: string, label: string, tags?: string): [string, FoodIconDefinition] {
  const id = `iconito:${slug}`;
  return [id, { id, src: `/icons/food/iconito/${slug}.svg`, label, pack: "iconito", tags }];
}

function fluentDef(slug: string, label: string, tags?: string): [string, FoodIconDefinition] {
  const id = `fluent:${slug}`;
  return [id, { id, src: `/icons/food/fluent/${slug}.svg`, label, pack: "fluent", tags }];
}

/**
 * Registro completo delle 215 icone SVG locali (120 Iconito Food + 95 Fluent Emoji Flat).
 */
export const FOOD_ICON_REGISTRY: Record<string, FoodIconDefinition> = Object.fromEntries([
  // --- ICONITO FOOD (120 icone MIT) ---
  // Latticini & Uova
  iconitoDef("milk", "Latte", "latticini bevanda"),
  iconitoDef("cheese", "Formaggio", "parmigiano grana mozzarella ricotta pecorino"),
  iconitoDef("butter", "Burro", "margarina latticini"),
  iconitoDef("yogurt", "Yogurt", "kefir skyr colazione"),
  iconitoDef("cream", "Panna", "besciamella crema latte"),
  iconitoDef("egg", "Uova", "uovo albume"),
  iconitoDef("fried-egg-dish", "Uovo al tegamino", "frittata"),

  // Frutta (Iconito)
  iconitoDef("apple", "Mela", "mele frutta"),
  iconitoDef("banana", "Banana", "banane frutta"),
  iconitoDef("orange", "Arancia", "arance mandarino clementina agrumi"),
  iconitoDef("lemon", "Limone", "limoni agrumi"),
  iconitoDef("lime", "Lime", "agrumi"),
  iconitoDef("strawberry", "Fragola", "fragole lamponi frutti di bosco"),
  iconitoDef("blueberry", "Mirtilli", "more frutti di bosco"),
  iconitoDef("grape", "Uva", "acini frutta"),
  iconitoDef("watermelon", "Anguria", "cocomero estate"),

  // Verdura, Ortaggi & Erbe Aromatiche (Iconito)
  iconitoDef("tomato", "Pomodoro", "pomodori passata pelati salsa"),
  iconitoDef("potato", "Patata", "patate tuberi"),
  iconitoDef("onion", "Cipolla", "cipolle scalogno porro"),
  iconitoDef("garlic", "Aglio", "spicchio"),
  iconitoDef("carrot", "Carota", "carote"),
  iconitoDef("broccoli", "Broccolo", "broccoli cavolfiore"),
  iconitoDef("cucumber", "Cetriolo", "cetrioli"),
  iconitoDef("zucchini", "Zucchina", "zucchine"),
  iconitoDef("bell-pepper", "Peperone", "peperoni"),
  iconitoDef("mushroom", "Fungo", "funghi champignon porcini"),
  iconitoDef("lettuce", "Lattuga", "insalata verde"),
  iconitoDef("spinach", "Spinaci", "bietola erbette foglie"),
  iconitoDef("kale", "Cavolo nero", "verza cavolo riccio"),
  iconitoDef("corn", "Mais", "pannocchia"),
  iconitoDef("salad", "Insalata", "rucola misticanza"),
  iconitoDef("coleslaw", "Cavolo / Insalata", "verza contorno"),
  iconitoDef("basil", "Basilico", "erbe aromatiche pesto"),
  iconitoDef("oregano", "Origano", "erbe aromatiche spezie"),
  iconitoDef("rosemary", "Rosmarino", "erbe aromatiche spezie"),
  iconitoDef("parsley", "Prezzemolo", "erbe aromatiche"),
  iconitoDef("mint", "Menta", "erbe aromatiche"),
  iconitoDef("thyme", "Timo", "maggiorana erbe aromatiche"),
  iconitoDef("cilantro", "Coriandolo", "erbe aromatiche"),

  // Pane, Pasta & Cereali (Iconito)
  iconitoDef("bread", "Pane", "pagnotta toast fette biscottate"),
  iconitoDef("baguette", "Baguette", "filone pane"),
  iconitoDef("croissant", "Cornetto", "croissant brioche colazione"),
  iconitoDef("croissant-sweet", "Brioche farcita", "colazione dolce"),
  iconitoDef("banana-bread", "Plumcake", "pan brioche dolce"),
  iconitoDef("french-toast", "Toast / Pane in cassetta", "colazione"),
  iconitoDef("pancake", "Pancake", "colazione"),
  iconitoDef("waffle", "Waffle", "colazione"),
  iconitoDef("flour", "Farina", "semola amido lievito"),
  iconitoDef("oats", "Avena", "fiocchi muesli cereali granola"),
  iconitoDef("quinoa", "Quinoa", "couscous bulgur cereali"),
  iconitoDef("rice", "Riso", "risotto basmati"),
  iconitoDef("rice-bowl", "Riso cotto", "ciotola riso"),
  iconitoDef("pasta", "Pasta secca", "penne fusilli rigatoni maccheroni"),
  iconitoDef("pasta-dish", "Spaghetti / Primo", "tagliatelle sugo"),
  iconitoDef("lasagna", "Lasagne", "pasta al forno cannelloni"),
  iconitoDef("noodles", "Noodles", "spaghetti di riso"),
  iconitoDef("ramen", "Ramen / Brodo", "zuppa noodles"),
  iconitoDef("tortilla", "Piadina / Tortilla", "wrap"),
  iconitoDef("dumpling", "Ravioli / Tortellini", "gnocchi pasta fresca"),

  // Carne & Salumi (Iconito)
  iconitoDef("beef", "Carne rossa / Manzo", "bistecca vitello macinato tagliata"),
  iconitoDef("pork", "Maiale", "braciola lonza arista"),
  iconitoDef("lamb", "Agnello", "costolette carne"),
  iconitoDef("chicken", "Pollo", "petto fesa pollo"),
  iconitoDef("chicken-wing", "Alette / Cosce di pollo", "fuso sovracoscia"),
  iconitoDef("turkey", "Tacchino", "arrosto pollame"),
  iconitoDef("bacon", "Pancetta / Bacon", "guanciale lardo"),
  iconitoDef("ham", "Prosciutto / Salumi", "speck bresaola mortadella salame"),
  iconitoDef("sausage", "Salsiccia", "wurstel salamino"),
  iconitoDef("meatball", "Polpette", "ragu carne"),

  // Pesce & Frutti di Mare (Iconito)
  iconitoDef("fish", "Pesce", "merluzzo orata branzino trota platessa"),
  iconitoDef("salmon", "Salmone", "filetto pesce"),
  iconitoDef("tuna", "Tonno", "trancio pesce"),
  iconitoDef("shrimp", "Gamberi", "scampi mazzancolle crostacei"),
  iconitoDef("squid", "Calamari", "seppie totani"),
  iconitoDef("sushi", "Sushi", "pesce crudo"),

  // Legumi, Tofu & Frutta Secca (Iconito)
  iconitoDef("bean", "Fagioli", "legumi borlotti cannellini"),
  iconitoDef("chickpea", "Ceci", "hummus legumi"),
  iconitoDef("lentil", "Lenticchie", "legumi"),
  iconitoDef("tofu", "Tofu", "seitan tempeh proteine vegetali"),
  iconitoDef("almond", "Mandorle", "frutta secca"),
  iconitoDef("peanut", "Arachidi", "burro di arachidi frutta secca"),
  iconitoDef("walnut", "Noci", "nocciole pistacchi frutta secca"),

  // Condimenti, Oli & Dispensa (Iconito)
  iconitoDef("olive", "Olive", "aperitivo"),
  iconitoDef("olive-oil", "Olio d'oliva", "olio evo semi"),
  iconitoDef("vinegar", "Aceto", "balsamico condimento"),
  iconitoDef("mayonnaise", "Maionese / Salse", "ketchup senape"),
  iconitoDef("honey", "Miele / Marmellata", "confettura"),
  iconitoDef("maple-syrup", "Sciroppo d'acero", "agave topping"),
  iconitoDef("sugar", "Zucchero", "dolcificante canna"),

  // Dolci & Snack (Iconito)
  iconitoDef("cookie", "Biscotti", "frollini cookie"),
  iconitoDef("chocolate", "Cioccolato", "cacao nutella crema spalmabile"),
  iconitoDef("cake", "Torta", "crostata dolce"),
  iconitoDef("chocolate-cake", "Torta al cioccolato", "sacher dolce"),
  iconitoDef("cheesecake", "Cheesecake", "dolce"),
  iconitoDef("brownie", "Brownie", "merendina dolce"),
  iconitoDef("cupcake", "Muffin / Cupcake", "pasticcino"),
  iconitoDef("donut", "Ciambella", "bombolone"),
  iconitoDef("pie", "Crostata", "torta salata quiche"),
  iconitoDef("candy", "Caramelle", "gomme dolciumi"),
  iconitoDef("ice-cream", "Gelato", "cono sorbetto"),

  // Bevande (Iconito)
  iconitoDef("coffee", "Caffè", "espresso cappuccino moka cialde"),
  iconitoDef("tea", "Tè / Tisana", "infuso camomilla"),
  iconitoDef("water", "Acqua", "naturale frizzante"),
  iconitoDef("juice", "Succo di frutta", "spremuta aranciata"),
  iconitoDef("smoothie", "Frullato / Smoothie", "centrifuga"),
  iconitoDef("soda", "Bibita / Cola", "gassosa aranciata"),
  iconitoDef("beer", "Birra", "bionda ipa"),
  iconitoDef("wine", "Vino", "rosso bianco"),
  iconitoDef("cocktail", "Aperitivo / Cocktail", "spritz liquore"),

  // Piatti Pronti & Street Food (Iconito)
  iconitoDef("pizza", "Pizza / Focaccia", "pinsa calzone"),
  iconitoDef("burger", "Hamburger", "svizzera panino"),
  iconitoDef("sandwich", "Tramezzino / Panino", "club sandwich"),
  iconitoDef("fries", "Patatine", "chips snack"),
  iconitoDef("taco", "Taco", "messicano"),
  iconitoDef("burrito", "Burrito", "wrap"),
  iconitoDef("enchilada", "Enchilada", "piatto pronto"),
  iconitoDef("curry", "Curry / Spezzatino", "piatto pronto"),
  iconitoDef("pad-thai", "Pad Thai", "piatto etnico"),
  iconitoDef("soup", "Zuppa / Minestrone", "vellutata brodo"),
  iconitoDef("stew", "Stufato / Ragù", "pentola piatto pronto"),

  // --- FLUENT EMOJI FLAT (95 icone MIT — Frutta/Verdura extra & Casa) ---
  // Frutta extra
  fluentDef("pear", "Pera", "pere frutta"),
  fluentDef("tangerine", "Mandarino", "clementina arancia agrumi"),
  fluentDef("melon", "Melone", "frutta estate"),
  fluentDef("peach", "Pesca / Albicocca", "nettarina frutta"),
  fluentDef("cherries", "Ciliegie", "amarene frutta"),
  fluentDef("kiwi-fruit", "Kiwi", "frutta"),
  fluentDef("pineapple", "Ananas", "frutta tropicale"),
  fluentDef("mango", "Mango", "frutta tropicale"),
  fluentDef("avocado", "Avocado", "guacamole"),
  fluentDef("coconut", "Cocco", "latte di cocco"),
  fluentDef("green-apple", "Mela verde", "granny smith"),
  fluentDef("chestnut", "Castagne", "marroni autunno"),

  // Verdura, Mare & Dispensa extra
  fluentDef("eggplant", "Melanzana", "melanzane verdura"),
  fluentDef("leafy-green", "Verdure a foglia", "sedano finocchio carciofi asparagi cavolo"),
  fluentDef("hot-pepper", "Peperoncino", "piccante spezie"),
  fluentDef("ginger-root", "Zenzero", "curcuma radice"),
  fluentDef("pea-pod", "Piselli / Fagiolini", "fave edamame legumi"),
  fluentDef("jack-o-lantern", "Zucca", "ortaggi autunno"),
  fluentDef("canned-food", "Scatolame / Conserve", "pelati sugo tonno in scatola"),
  fluentDef("jar", "Barattolo / Vasetto", "conserve sottolio pesto"),
  fluentDef("salt", "Sale & Spezie", "pepe paprika curry"),
  fluentDef("popcorn", "Popcorn", "snack cinema"),
  fluentDef("pretzel", "Snack salati / Taralli", "brezel salatini"),
  fluentDef("rice-cracker", "Cracker / Gallette", "grissini sostituti pane"),
  fluentDef("shaved-ice", "Granita / Ghiacciolo", "surgelati"),
  fluentDef("soft-ice-cream", "Gelato soft", "dolce"),
  fluentDef("bagel", "Bagel / Ciambella salata", "pane"),
  fluentDef("flatbread", "Focaccia / Pane pita", "naan pane"),
  fluentDef("hot-dog", "Wurstel / Hot Dog", "salsiccia"),
  fluentDef("oyster", "Cozze / Vongole", "ostriche molluschi"),
  fluentDef("crab", "Granchio", "crostacei mare"),
  fluentDef("lobster", "Aragosta / Astice", "crostacei"),
  fluentDef("octopus", "Polpo", "piovra mare"),
  fluentDef("sheaf-of-rice", "Cereali / Orzo / Farro", "grano spiga"),
  fluentDef("bottle-with-popping-cork", "Spumante / Prosecco", "champagne"),
  fluentDef("beverage-box", "Succo in brick", "estathe bevanda"),
  fluentDef("cup-with-straw", "Bibita / Bicchiere", "cannucce"),
  fluentDef("teacup-without-handle", "Tè verde / Matcha", "infuso"),
  fluentDef("teapot", "Teiera / Infusi", "tè"),
  fluentDef("bowl-with-spoon", "Cereali / Ciotola", "zuppa colazione"),
  fluentDef("fork-and-knife-with-plate", "Altro / Piatto generico", "cibo alimento"),
  fluentDef("fork-and-knife", "Posate", "stoviglie"),
  fluentDef("takeout-box", "Contenitore / Takeaway", "cibo pronto"),
  fluentDef("chopsticks", "Bacchette / Stuzzicadenti", "cucina"),
  fluentDef("cooking", "Padella / Cottura", "cucina"),
  fluentDef("sake", "Salsa di soia / Bottiglia", "condimento"),
  fluentDef("ice", "Ghiaccio", "cubetti freezer"),
  fluentDef("snowflake", "Surgelati / Freezer", "congelato sacchetti gelo"),
  fluentDef("herb", "Erbe aromatiche", "spezie fresche"),
  fluentDef("droplet", "Acqua / Liquidi", "goccia"),

  // Pulizia & Bucato
  fluentDef("broom", "Scopa / Pulizia", "paletta mocio aspirapolvere"),
  fluentDef("soap", "Sapone", "saponetta bagno"),
  fluentDef("sponge", "Spugna / Panni", "microfibra piatti"),
  fluentDef("basket", "Bucato / Lavatrice", "cesto panni"),
  fluentDef("bubbles", "Detersivo / Sgrassatore", "lavastoviglie anticalcare brillantante"),
  fluentDef("bucket", "Secchio", "pulizia pavimenti"),
  fluentDef("lotion-bottle", "Flacone / Ammorbidente", "shampoo bagnoschiuma candeggina crema"),
  fluentDef("wastebasket", "Sacchetti Spazzatura", "pattumiera umido differenziata"),
  fluentDef("gloves", "Guanti", "pulizia casa"),
  fluentDef("plunger", "Sturalavandini", "idraulica bagno"),
  fluentDef("window", "Vetri / Vetril", "pulizia vetri"),

  // Igiene & Cura Persona
  fluentDef("toothbrush", "Spazzolino / Dentifricio", "igiene orale filo interdentale"),
  fluentDef("razor", "Rasoio / Lamette", "barba depilazione"),
  fluentDef("roll-of-paper", "Carta Igienica / Scottex", "fazzoletti tovaglioli pellicola carta forno alluminio"),
  fluentDef("bathtub", "Bagno / Doccia", "igiene"),
  fluentDef("adhesive-bandage", "Cerotti / Garza", "pronto soccorso"),
  fluentDef("pill", "Farmaci / Medicinali", "integratori vitamine tachipirina"),
  fluentDef("lipstick", "Trucco / Cosmetici", "rossetto mascara"),
  fluentDef("nail-polish", "Smalto / Unghie", "acetone solvente"),
  fluentDef("hair-pick", "Pettine / Spazzola", "capelli"),
  fluentDef("cherry-blossom", "Profumatore / Cura Persona", "assorbenti deodorante ambiente"),

  // Casa, Manutenzione & Categorie
  fluentDef("light-bulb", "Lampadine / Luce", "illuminazione casa"),
  fluentDef("battery", "Pile / Batterie", "stilo ministilo"),
  fluentDef("candle", "Candele", "profumate casa"),
  fluentDef("electric-plug", "Elettricità / Prese", "cavi adattatori"),
  fluentDef("screwdriver", "Cacciavite", "fai da te manutenzione"),
  fluentDef("hammer", "Martello", "attrezzi fai da te"),
  fluentDef("wrench", "Chiave / Attrezzi", "manutenzione fai da te"),
  fluentDef("scissors", "Forbici", "cancelleria"),
  fluentDef("package", "Dispensa / Scatole / Nastro", "colla imballaggio"),
  fluentDef("potted-plant", "Piante / Giardinaggio", "terriccio concime"),
  fluentDef("bouquet", "Fiori", "casa"),
  fluentDef("key", "Chiavi / Lucchetto", "casa"),
  fluentDef("fire", "Accendino / Fiammiferi", "fuoco barbecue"),
  fluentDef("house", "Casa", "generico"),
  fluentDef("label", "Etichetta / Categoria", "generico"),

  // Animali Domestici
  fluentDef("paw-prints", "Animali / Croccantini", "pet care lettiera scatolette"),
  fluentDef("dog-face", "Cane", "cibo cane cucciolo"),
  fluentDef("cat-face", "Gatto", "cibo gatto lettiera"),
  fluentDef("bone", "Osso / Snack Cane", "biscotti cani"),
  fluentDef("dog", "Cane (intero)", "guinzaglio"),
  fluentDef("cat", "Gatto (intero)", "micio"),
  fluentDef("parrot", "Uccelli / Pappagallo", "semi mangime"),
  fluentDef("rabbit-face", "Coniglio", "fieno roditori"),
  fluentDef("hamster", "Criceto / Roditori", "mangime"),
]);

/**
 * Gruppi organizzati per il selettore icone SVG in Prodotti e Categorie.
 */
export const ITEM_ICON_GROUPS: ItemIconGroup[] = [
  {
    id: "dairy_eggs",
    title: "Latticini & Uova",
    icons: [
      "iconito:milk", "iconito:cheese", "iconito:butter", "iconito:yogurt",
      "iconito:cream", "iconito:egg", "iconito:fried-egg-dish",
    ],
  },
  {
    id: "fruit",
    title: "Frutta",
    icons: [
      "iconito:apple", "fluent:green-apple", "fluent:pear", "iconito:banana",
      "iconito:orange", "fluent:tangerine", "iconito:lemon", "iconito:lime",
      "iconito:strawberry", "iconito:blueberry", "iconito:grape", "iconito:watermelon",
      "fluent:melon", "fluent:peach", "fluent:cherries", "fluent:kiwi-fruit",
      "fluent:pineapple", "fluent:mango", "fluent:avocado", "fluent:coconut",
      "fluent:chestnut",
    ],
  },
  {
    id: "vegetables_herbs",
    title: "Verdura & Erbe Aromatiche",
    icons: [
      "iconito:tomato", "iconito:potato", "iconito:onion", "iconito:garlic",
      "iconito:carrot", "iconito:broccoli", "iconito:zucchini", "iconito:cucumber",
      "iconito:bell-pepper", "fluent:hot-pepper", "fluent:eggplant", "iconito:mushroom",
      "iconito:lettuce", "iconito:spinach", "iconito:kale", "iconito:salad",
      "fluent:leafy-green", "iconito:corn", "fluent:jack-o-lantern", "fluent:ginger-root",
      "iconito:basil", "iconito:oregano", "iconito:rosemary", "iconito:parsley",
      "iconito:mint", "iconito:thyme", "iconito:cilantro", "fluent:herb",
    ],
  },
  {
    id: "bread_pasta_grains",
    title: "Pane, Pasta & Cereali",
    icons: [
      "iconito:bread", "iconito:baguette", "fluent:flatbread", "fluent:bagel",
      "iconito:croissant", "iconito:pasta", "iconito:pasta-dish", "iconito:lasagna",
      "iconito:dumpling", "iconito:rice", "iconito:rice-bowl", "iconito:noodles",
      "iconito:flour", "iconito:oats", "iconito:quinoa", "fluent:sheaf-of-rice",
      "iconito:pizza", "iconito:tortilla", "iconito:pancake", "iconito:waffle",
    ],
  },
  {
    id: "meat_fish",
    title: "Carne, Salumi & Pesce",
    icons: [
      "iconito:beef", "iconito:pork", "iconito:lamb", "iconito:chicken",
      "iconito:chicken-wing", "iconito:turkey", "iconito:ham", "iconito:bacon",
      "iconito:sausage", "fluent:hot-dog", "iconito:burger", "iconito:meatball",
      "iconito:fish", "iconito:salmon", "iconito:tuna", "iconito:shrimp",
      "iconito:squid", "fluent:oyster", "fluent:octopus", "fluent:crab",
      "fluent:lobster", "iconito:sushi",
    ],
  },
  {
    id: "legumes_pantry",
    title: "Legumi, Condimenti & Dispensa",
    icons: [
      "iconito:bean", "iconito:chickpea", "iconito:lentil", "fluent:pea-pod",
      "iconito:tofu", "iconito:almond", "iconito:peanut", "iconito:walnut",
      "iconito:olive-oil", "iconito:olive", "iconito:vinegar", "iconito:mayonnaise",
      "fluent:salt", "iconito:sugar", "iconito:honey", "iconito:maple-syrup",
      "fluent:canned-food", "fluent:jar", "iconito:soup", "iconito:stew",
      "fluent:snowflake", "fluent:ice",
    ],
  },
  {
    id: "sweets_drinks",
    title: "Dolci, Snack & Bevande",
    icons: [
      "iconito:cookie", "iconito:chocolate", "iconito:cake", "iconito:chocolate-cake",
      "iconito:cheesecake", "iconito:brownie", "iconito:cupcake", "iconito:donut",
      "iconito:pie", "iconito:candy", "iconito:ice-cream", "fluent:shaved-ice",
      "fluent:popcorn", "fluent:pretzel", "fluent:rice-cracker", "iconito:fries",
      "iconito:coffee", "iconito:tea", "iconito:water", "fluent:droplet",
      "iconito:juice", "fluent:beverage-box", "iconito:smoothie", "iconito:soda",
      "iconito:beer", "iconito:wine", "fluent:bottle-with-popping-cork", "iconito:cocktail",
    ],
  },
  {
    id: "cleaning",
    title: "Pulizia & Bucato",
    icons: [
      "fluent:broom", "fluent:bubbles", "fluent:sponge", "fluent:soap",
      "fluent:lotion-bottle", "fluent:basket", "fluent:bucket", "fluent:wastebasket",
      "fluent:gloves", "fluent:plunger", "fluent:window",
    ],
  },
  {
    id: "personal_care",
    title: "Igiene & Cura Persona",
    icons: [
      "fluent:roll-of-paper", "fluent:toothbrush", "fluent:razor", "fluent:bathtub",
      "fluent:adhesive-bandage", "fluent:pill", "fluent:lipstick", "fluent:nail-polish",
      "fluent:hair-pick", "fluent:cherry-blossom",
    ],
  },
  {
    id: "home_kitchen_pets",
    title: "Casa, Cucina & Animali",
    icons: [
      "fluent:fork-and-knife-with-plate", "fluent:fork-and-knife", "fluent:takeout-box",
      "fluent:cooking", "fluent:chopsticks", "fluent:light-bulb", "fluent:battery",
      "fluent:candle", "fluent:electric-plug", "fluent:screwdriver", "fluent:hammer",
      "fluent:wrench", "fluent:scissors", "fluent:package", "fluent:potted-plant",
      "fluent:bouquet", "fluent:key", "fluent:fire", "fluent:house",
      "fluent:paw-prints", "fluent:dog-face", "fluent:cat-face", "fluent:bone",
      "fluent:parrot", "fluent:rabbit-face", "fluent:hamster",
    ],
  },
];

/**
 * Alias retrocompatibile per eventuali consumer che leggono `ITEM_EMOJI_GROUPS`.
 */
export const ITEM_EMOJI_GROUPS: ItemEmojiGroup[] = ITEM_ICON_GROUPS.map((g) => ({
  id: g.id,
  title: g.title,
  emojis: g.icons,
}));

export const POPULAR_FOOD_EMOJIS: string[] = ITEM_ICON_GROUPS.flatMap((group) => group.icons);
export const POPULAR_ITEM_EMOJIS: string[] = POPULAR_FOOD_EMOJIS;

/**
 * Mappa di conversione diretta da tutte le vecchie emoji Unicode salvate su Firestore
 * alle rispettive icone SVG locali (Iconito Food + Fluent Emoji Flat).
 */
export const EMOJI_TO_ICON_ID: Record<string, string> = {
  // Latticini & Uova
  "🥛": "iconito:milk",
  "🧀": "iconito:cheese",
  "🥚": "iconito:egg",
  "🧈": "iconito:butter",
  "🥣": "fluent:bowl-with-spoon",

  // Frutta
  "🍎": "iconito:apple",
  "🍏": "fluent:green-apple",
  "🍐": "fluent:pear",
  "🍌": "iconito:banana",
  "🍊": "iconito:orange",
  "🍋": "iconito:lemon",
  "🍋‍🟩": "iconito:lime",
  "🍓": "iconito:strawberry",
  "🍇": "iconito:grape",
  "🍉": "iconito:watermelon",
  "🍈": "fluent:melon",
  "🍑": "fluent:peach",
  "🍒": "fluent:cherries",
  "🥝": "fluent:kiwi-fruit",
  "🍍": "fluent:pineapple",
  "🥭": "fluent:mango",
  "🥑": "fluent:avocado",
  "🫐": "iconito:blueberry",
  "🥥": "fluent:coconut",
  "🌰": "fluent:chestnut",

  // Verdura & Ortaggi
  "🍅": "iconito:tomato",
  "🥔": "iconito:potato",
  "🧅": "iconito:onion",
  "🧄": "iconito:garlic",
  "🥕": "iconito:carrot",
  "🥗": "iconito:salad",
  "🥬": "fluent:leafy-green",
  "🥒": "iconito:cucumber",
  "🍆": "fluent:eggplant",
  "🫑": "iconito:bell-pepper",
  "🌶️": "fluent:hot-pepper",
  "🌶": "fluent:hot-pepper",
  "🍄": "iconito:mushroom",
  "🥦": "iconito:broccoli",
  "🌽": "iconito:corn",
  "🎃": "fluent:jack-o-lantern",
  "🫚": "fluent:ginger-root",
  "🌿": "iconito:basil",

  // Pane, Pasta & Cereali
  "🍞": "iconito:bread",
  "🥖": "iconito:baguette",
  "🥐": "iconito:croissant",
  "🍕": "iconito:pizza",
  "🍝": "iconito:pasta",
  "🥟": "iconito:dumpling",
  "🍚": "iconito:rice",
  "🌾": "fluent:sheaf-of-rice",
  "🥯": "fluent:bagel",
  "🫓": "fluent:flatbread",
  "🥞": "iconito:pancake",
  "🧇": "iconito:waffle",
  "🍜": "iconito:ramen",

  // Carne, Salumi & Pesce
  "🥩": "iconito:beef",
  "🍔": "iconito:burger",
  "🍗": "iconito:chicken",
  "🥓": "iconito:bacon",
  "🌭": "fluent:hot-dog",
  "🐟": "iconito:fish",
  "🦐": "iconito:shrimp",
  "🦪": "fluent:oyster",
  "🦑": "iconito:squid",
  "🐙": "fluent:octopus",
  "🦀": "fluent:crab",
  "🦞": "fluent:lobster",
  "🍣": "iconito:sushi",

  // Legumi, Condimenti & Dolci
  "🫘": "iconito:bean",
  "🫛": "fluent:pea-pod",
  "🥜": "iconito:peanut",
  "🍪": "iconito:cookie",
  "🍫": "iconito:chocolate",
  "🍰": "iconito:cake",
  "🧁": "iconito:cupcake",
  "🍩": "iconito:donut",
  "🥧": "iconito:pie",
  "🍨": "iconito:ice-cream",
  "🍧": "fluent:shaved-ice",
  "🍦": "fluent:soft-ice-cream",
  "🍯": "iconito:honey",
  "🍬": "iconito:candy",
  "🍿": "fluent:popcorn",
  "🥨": "fluent:pretzel",
  "🍘": "fluent:rice-cracker",
  "🫒": "iconito:olive",
  "🧂": "fluent:salt",
  "🥫": "fluent:canned-food",
  "🫙": "fluent:jar",

  // Bevande
  "☕": "iconito:coffee",
  "☕️": "iconito:coffee",
  "🍵": "iconito:tea",
  "💧": "fluent:droplet",
  "🧃": "fluent:beverage-box",
  "🥤": "fluent:cup-with-straw",
  "🍺": "iconito:beer",
  "🍷": "iconito:wine",
  "🍾": "fluent:bottle-with-popping-cork",
  "🍸": "iconito:cocktail",

  // Freezer, Cucina & Generici
  "❄️": "fluent:snowflake",
  "❄": "fluent:snowflake",
  "🧊": "fluent:ice",
  "🍽️": "fluent:fork-and-knife-with-plate",
  "🍽": "fluent:fork-and-knife-with-plate",
  "🍴": "fluent:fork-and-knife",
  "🥡": "fluent:takeout-box",
  "🍳": "fluent:cooking",
  "🥢": "fluent:chopsticks",
  "🍶": "fluent:sake",
  "🏷️": "fluent:label",
  "🏷": "fluent:label",
  "🏠": "fluent:house",

  // Pulizia, Igiene, Casa & Animali
  "🧹": "fluent:broom",
  "🧼": "fluent:soap",
  "🧽": "fluent:sponge",
  "🧺": "fluent:basket",
  "🫧": "fluent:bubbles",
  "🪣": "fluent:bucket",
  "🧴": "fluent:lotion-bottle",
  "🗑️": "fluent:wastebasket",
  "🗑": "fluent:wastebasket",
  "🧤": "fluent:gloves",
  "🪠": "fluent:plunger",
  "🪟": "fluent:window",
  "🪥": "fluent:toothbrush",
  "🪒": "fluent:razor",
  "🧻": "fluent:roll-of-paper",
  "🛁": "fluent:bathtub",
  "🩹": "fluent:adhesive-bandage",
  "💊": "fluent:pill",
  "💄": "fluent:lipstick",
  "💅": "fluent:nail-polish",
  "🪮": "fluent:hair-pick",
  "🌸": "fluent:cherry-blossom",
  "💡": "fluent:light-bulb",
  "🔋": "fluent:battery",
  "🕯️": "fluent:candle",
  "🕯": "fluent:candle",
  "🔌": "fluent:electric-plug",
  "🪛": "fluent:screwdriver",
  "🔨": "fluent:hammer",
  "🔧": "fluent:wrench",
  "✂️": "fluent:scissors",
  "✂": "fluent:scissors",
  "📦": "fluent:package",
  "🪴": "fluent:potted-plant",
  "💐": "fluent:bouquet",
  "🔑": "fluent:key",
  "🔥": "fluent:fire",
  "🐾": "fluent:paw-prints",
  "🐶": "fluent:dog-face",
  "🐱": "fluent:cat-face",
  "🦴": "fluent:bone",
  "🐕": "fluent:dog",
  "🐈": "fluent:cat",
  "🦜": "fluent:parrot",
  "🐰": "fluent:rabbit-face",
  "🐹": "fluent:hamster",
};

/**
 * Dizionario semantico italiano/inglese ad alta precisione (Iconito Food + Fluent Flat).
 * Sfrutta le icone specifiche di Iconito (olio d'oliva, yogurt, farina, pasta secca,
 * salmone, tonno, zucchine, spinaci, basilico, rosmarino, lenticchie, ceci, tofu, ecc.).
 */
export const FOOD_ICON_KEYWORDS: Record<string, string> = {
  // --- LATTICINI & UOVA ---
  latte: "iconito:milk",
  latticini: "iconito:milk",
  kefir: "iconito:yogurt",
  skyr: "iconito:yogurt",
  yogurt: "iconito:yogurt",
  panna: "iconito:cream",
  besciamella: "iconito:cream",
  burro: "iconito:butter",
  margarina: "iconito:butter",
  formaggio: "iconito:cheese",
  formaggi: "iconito:cheese",
  parmigiano: "iconito:cheese",
  grana: "iconito:cheese",
  mozzarella: "iconito:cheese",
  mozzarelle: "iconito:cheese",
  ricotta: "iconito:cheese",
  gorgonzola: "iconito:cheese",
  stracchino: "iconito:cheese",
  caciotta: "iconito:cheese",
  pecorino: "iconito:cheese",
  fontina: "iconito:cheese",
  provola: "iconito:cheese",
  scamorza: "iconito:cheese",
  mascarpone: "iconito:cream",
  philadelphia: "iconito:cheese",
  feta: "iconito:cheese",
  asiago: "iconito:cheese",
  emmental: "iconito:cheese",
  uova: "iconito:egg",
  uovo: "iconito:egg",
  albume: "iconito:egg",
  frittata: "iconito:fried-egg-dish",

  // --- FRUTTA ---
  "mela verde": "fluent:green-apple",
  mela: "iconito:apple",
  mele: "iconito:apple",
  pera: "fluent:pear",
  pere: "fluent:pear",
  banana: "iconito:banana",
  banane: "iconito:banana",
  arancia: "iconito:orange",
  arance: "iconito:orange",
  mandarino: "fluent:tangerine",
  mandarini: "fluent:tangerine",
  clementina: "fluent:tangerine",
  clementine: "fluent:tangerine",
  limone: "iconito:lemon",
  limoni: "iconito:lemon",
  lime: "iconito:lime",
  fragola: "iconito:strawberry",
  fragole: "iconito:strawberry",
  lamponi: "iconito:strawberry",
  lampone: "iconito:strawberry",
  uva: "iconito:grape",
  anguria: "iconito:watermelon",
  cocomero: "iconito:watermelon",
  melone: "fluent:melon",
  pesca: "fluent:peach",
  pesche: "fluent:peach",
  albicocca: "fluent:peach",
  albicocche: "fluent:peach",
  ciliegia: "fluent:cherries",
  ciliegie: "fluent:cherries",
  kiwi: "fluent:kiwi-fruit",
  ananas: "fluent:pineapple",
  mango: "fluent:mango",
  avocado: "fluent:avocado",
  cocco: "fluent:coconut",
  castagna: "fluent:chestnut",
  castagne: "fluent:chestnut",
  mirtilli: "iconito:blueberry",
  mirtillo: "iconito:blueberry",
  more: "iconito:blueberry",

  // --- VERDURA, ORTAGGI & ERBE AROMATICHE ---
  pomodoro: "iconito:tomato",
  pomodori: "iconito:tomato",
  pomodorini: "iconito:tomato",
  passata: "iconito:tomato",
  pelati: "fluent:canned-food",
  salsa: "iconito:tomato",
  patatine: "iconito:fries",
  patata: "iconito:potato",
  patate: "iconito:potato",
  cipolla: "iconito:onion",
  cipolle: "iconito:onion",
  scalogno: "iconito:onion",
  porro: "iconito:onion",
  aglio: "iconito:garlic",
  carota: "iconito:carrot",
  carote: "iconito:carrot",
  insalata: "iconito:salad",
  rucola: "iconito:salad",
  misticanza: "iconito:salad",
  lattuga: "iconito:lettuce",
  spinaci: "iconito:spinach",
  spinacio: "iconito:spinach",
  bietola: "iconito:spinach",
  erbette: "iconito:spinach",
  "cavolo nero": "iconito:kale",
  verza: "iconito:kale",
  cavolo: "iconito:kale",
  verdura: "fluent:leafy-green",
  verdure: "fluent:leafy-green",
  zucchina: "iconito:zucchini",
  zucchine: "iconito:zucchini",
  cetriolo: "iconito:cucumber",
  cetrioli: "iconito:cucumber",
  melanzana: "fluent:eggplant",
  melanzane: "fluent:eggplant",
  peperoncino: "fluent:hot-pepper",
  peperoncini: "fluent:hot-pepper",
  peperone: "iconito:bell-pepper",
  peperoni: "iconito:bell-pepper",
  fungo: "iconito:mushroom",
  funghi: "iconito:mushroom",
  champignon: "iconito:mushroom",
  porcini: "iconito:mushroom",
  broccolo: "iconito:broccoli",
  broccoli: "iconito:broccoli",
  cavolfiore: "iconito:broccoli",
  mais: "iconito:corn",
  zenzero: "fluent:ginger-root",
  sedano: "fluent:leafy-green",
  finocchio: "fluent:leafy-green",
  finocchi: "fluent:leafy-green",
  carciofo: "fluent:leafy-green",
  carciofi: "fluent:leafy-green",
  asparagi: "fluent:leafy-green",
  zucca: "fluent:jack-o-lantern",
  basilico: "iconito:basil",
  origano: "iconito:oregano",
  rosmarino: "iconito:rosemary",
  prezzemolo: "iconito:parsley",
  menta: "iconito:mint",
  timo: "iconito:thyme",
  maggiorana: "iconito:thyme",
  coriandolo: "iconito:cilantro",
  salvia: "fluent:herb",
  alloro: "fluent:herb",

  // --- PANE, FARINACEI, PASTA & CEREALI ---
  pane: "iconito:bread",
  pagnotta: "iconito:bread",
  baguette: "iconito:baguette",
  toast: "iconito:french-toast",
  "fette biscottate": "iconito:bread",
  fette: "iconito:bread",
  bagel: "fluent:bagel",
  focaccia: "fluent:flatbread",
  piadina: "iconito:tortilla",
  piadine: "iconito:tortilla",
  tortilla: "iconito:tortilla",
  pizza: "iconito:pizza",
  pinsa: "iconito:pizza",
  croissant: "iconito:croissant",
  cornetto: "iconito:croissant",
  cornetti: "iconito:croissant",
  brioche: "iconito:croissant-sweet",
  pancake: "iconito:pancake",
  waffle: "iconito:waffle",
  lasagna: "iconito:lasagna",
  lasagne: "iconito:lasagna",
  spaghetti: "iconito:pasta-dish",
  tagliatelle: "iconito:pasta-dish",
  pasta: "iconito:pasta",
  penne: "iconito:pasta",
  fusilli: "iconito:pasta",
  rigatoni: "iconito:pasta",
  maccheroni: "iconito:pasta",
  farfalle: "iconito:pasta",
  gnocchi: "iconito:dumpling",
  tortellini: "iconito:dumpling",
  ravioli: "iconito:dumpling",
  noodles: "iconito:noodles",
  ramen: "iconito:ramen",
  riso: "iconito:rice",
  risotto: "iconito:rice",
  basmati: "iconito:rice",
  farina: "iconito:flour",
  semola: "iconito:flour",
  lievito: "iconito:flour",
  avena: "iconito:oats",
  muesli: "iconito:oats",
  granola: "iconito:oats",
  cereali: "fluent:bowl-with-spoon",
  quinoa: "iconito:quinoa",
  couscous: "iconito:quinoa",
  orzo: "fluent:sheaf-of-rice",
  farro: "fluent:sheaf-of-rice",

  // --- CARNE & SALUMI ---
  "petto di pollo": "iconito:chicken",
  "alette di pollo": "iconito:chicken-wing",
  carne: "iconito:beef",
  manzo: "iconito:beef",
  vitello: "iconito:beef",
  bistecca: "iconito:beef",
  macinato: "iconito:beef",
  tagliata: "iconito:beef",
  maiale: "iconito:pork",
  lonza: "iconito:pork",
  braciola: "iconito:pork",
  agnello: "iconito:lamb",
  hamburger: "iconito:burger",
  svizzera: "iconito:burger",
  polpette: "iconito:meatball",
  pollo: "iconito:chicken",
  fuso: "iconito:chicken-wing",
  coscia: "iconito:chicken-wing",
  alette: "iconito:chicken-wing",
  petto: "iconito:chicken",
  tacchino: "iconito:turkey",
  prosciutto: "iconito:ham",
  speck: "iconito:ham",
  salame: "iconito:ham",
  mortadella: "iconito:ham",
  bresaola: "iconito:ham",
  affettati: "iconito:ham",
  salumi: "iconito:ham",
  pancetta: "iconito:bacon",
  guanciale: "iconito:bacon",
  bacon: "iconito:bacon",
  salsiccia: "iconito:sausage",
  salsicce: "iconito:sausage",
  wurstel: "fluent:hot-dog",

  // --- PESCE & FRUTTI DI MARE ---
  salmone: "iconito:salmon",
  tonno: "iconito:tuna",
  pesce: "iconito:fish",
  merluzzo: "iconito:fish",
  branzino: "iconito:fish",
  orata: "iconito:fish",
  trota: "iconito:fish",
  pescespada: "iconito:fish",
  platessa: "iconito:fish",
  sgombro: "iconito:fish",
  alici: "iconito:fish",
  acciughe: "iconito:fish",
  gambero: "iconito:shrimp",
  gamberi: "iconito:shrimp",
  gamberetti: "iconito:shrimp",
  scampi: "iconito:shrimp",
  cozze: "fluent:oyster",
  vongole: "fluent:oyster",
  ostriche: "fluent:oyster",
  calamaro: "iconito:squid",
  calamari: "iconito:squid",
  seppia: "iconito:squid",
  seppie: "iconito:squid",
  polpo: "fluent:octopus",
  granchio: "fluent:crab",
  aragosta: "fluent:lobster",
  sushi: "iconito:sushi",

  // --- LEGUMI, TOFU & FRUTTA SECCA ---
  fagioli: "iconito:bean",
  fagiolo: "iconito:bean",
  ceci: "iconito:chickpea",
  hummus: "iconito:chickpea",
  lenticchie: "iconito:lentil",
  piselli: "fluent:pea-pod",
  fagiolini: "fluent:pea-pod",
  fave: "fluent:pea-pod",
  edamame: "fluent:pea-pod",
  soia: "iconito:tofu",
  tofu: "iconito:tofu",
  seitan: "iconito:tofu",
  mandorle: "iconito:almond",
  mandorla: "iconito:almond",
  arachidi: "iconito:peanut",
  noccioline: "iconito:peanut",
  noci: "iconito:walnut",
  noce: "iconito:walnut",
  nocciole: "iconito:walnut",
  pistacchi: "iconito:walnut",

  // --- DOLCI, SNACK & COLAZIONE ---
  "torta al cioccolato": "iconito:chocolate-cake",
  cheesecake: "iconito:cheesecake",
  brownie: "iconito:brownie",
  biscotti: "iconito:cookie",
  biscotto: "iconito:cookie",
  frollini: "iconito:cookie",
  cookie: "iconito:cookie",
  cookies: "iconito:cookie",
  cioccolato: "iconito:chocolate",
  cioccolata: "iconito:chocolate",
  nutella: "iconito:chocolate",
  cacao: "iconito:chocolate",
  crostata: "iconito:pie",
  torta: "iconito:cake",
  plumcake: "iconito:banana-bread",
  muffin: "iconito:cupcake",
  cupcake: "iconito:cupcake",
  pasticcino: "iconito:cupcake",
  ciambella: "iconito:donut",
  donut: "iconito:donut",
  gelato: "iconito:ice-cream",
  ghiacciolo: "fluent:shaved-ice",
  granita: "fluent:shaved-ice",
  marmellata: "iconito:honey",
  confettura: "iconito:honey",
  miele: "iconito:honey",
  "sciroppo d acero": "iconito:maple-syrup",
  zucchero: "iconito:sugar",
  caramelle: "iconito:candy",
  gomme: "iconito:candy",
  popcorn: "fluent:popcorn",
  snack: "fluent:pretzel",
  taralli: "fluent:pretzel",
  salatini: "fluent:pretzel",
  cracker: "fluent:rice-cracker",
  gallette: "fluent:rice-cracker",
  grissini: "fluent:rice-cracker",

  // --- CONDIMENTI, SALSE, OLI & PIATTI PRONTI ---
  "olio d oliva": "iconito:olive-oil",
  "olio evo": "iconito:olive-oil",
  olio: "iconito:olive-oil",
  olive: "iconito:olive",
  oliva: "iconito:olive",
  aceto: "iconito:vinegar",
  sale: "fluent:salt",
  pepe: "fluent:salt",
  spezie: "fluent:salt",
  paprika: "fluent:salt",
  maionese: "iconito:mayonnaise",
  ketchup: "iconito:mayonnaise",
  senape: "iconito:mayonnaise",
  pesto: "fluent:jar",
  sugo: "fluent:jar",
  zuppa: "iconito:soup",
  minestrone: "iconito:soup",
  vellutata: "iconito:soup",
  brodo: "iconito:soup",
  stufato: "iconito:stew",
  ragu: "iconito:stew",
  curry: "iconito:curry",
  panino: "iconito:sandwich",
  tramezzino: "iconito:sandwich",
  burrito: "iconito:burrito",
  taco: "iconito:taco",

  // --- BEVANDE ---
  caffe: "iconito:coffee",
  caffè: "iconito:coffee",
  espresso: "iconito:coffee",
  cappuccino: "iconito:coffee",
  orzo_solubile: "iconito:coffee",
  te: "iconito:tea",
  tè: "iconito:tea",
  tisana: "iconito:tea",
  camomilla: "iconito:tea",
  infuso: "iconito:tea",
  acqua: "iconito:water",
  succo: "iconito:juice",
  aranciata: "iconito:juice",
  spremuta: "iconito:juice",
  frullato: "iconito:smoothie",
  smoothie: "iconito:smoothie",
  cola: "iconito:soda",
  bibita: "iconito:soda",
  birra: "iconito:beer",
  vino: "iconito:wine",
  spumante: "fluent:bottle-with-popping-cork",
  prosecco: "fluent:bottle-with-popping-cork",
  champagne: "fluent:bottle-with-popping-cork",
  aperitivo: "iconito:cocktail",
  spritz: "iconito:cocktail",

  // --- PULIZIA, DETERSIVI & BUCATO ---
  detersivo: "fluent:bubbles",
  detersivi: "fluent:bubbles",
  ammorbidente: "fluent:lotion-bottle",
  candeggina: "fluent:lotion-bottle",
  "candeggina delicata": "fluent:lotion-bottle",
  sgrassatore: "fluent:bubbles",
  anticalcare: "fluent:bubbles",
  lavastoviglie: "fluent:bubbles",
  brillantante: "fluent:bubbles",
  bucato: "fluent:basket",
  lavatrice: "fluent:basket",
  igienizzante: "fluent:lotion-bottle",
  disinfettante: "fluent:lotion-bottle",
  alcol: "fluent:lotion-bottle",
  alcool: "fluent:lotion-bottle",
  spugna: "fluent:sponge",
  spugne: "fluent:sponge",
  spugnetta: "fluent:sponge",
  spugnette: "fluent:sponge",
  panno: "fluent:sponge",
  panni: "fluent:sponge",
  microfibra: "fluent:sponge",
  scopa: "fluent:broom",
  scope: "fluent:broom",
  paletta: "fluent:broom",
  mocio: "fluent:broom",
  spazzolone: "fluent:broom",
  aspirapolvere: "fluent:broom",
  secchio: "fluent:bucket",
  guanti: "fluent:gloves",
  sacchetto: "fluent:wastebasket",
  sacchetti: "fluent:wastebasket",
  spazzatura: "fluent:wastebasket",
  immondizia: "fluent:wastebasket",
  pattumiera: "fluent:wastebasket",
  umido: "fluent:wastebasket",
  differenziata: "fluent:wastebasket",
  sacchi: "fluent:wastebasket",
  deumidificatore: "fluent:bubbles",
  profumatore: "fluent:cherry-blossom",
  "deodorante ambienti": "fluent:cherry-blossom",
  vetri: "fluent:window",
  vetril: "fluent:window",

  // --- IGIENE & CURA PERSONA ---
  bagnoschiuma: "fluent:lotion-bottle",
  docciaschiuma: "fluent:lotion-bottle",
  sapone: "fluent:soap",
  saponetta: "fluent:soap",
  shampoo: "fluent:lotion-bottle",
  balsamo: "fluent:lotion-bottle",
  crema: "fluent:lotion-bottle",
  lozione: "fluent:lotion-bottle",
  idratante: "fluent:lotion-bottle",
  dentifricio: "fluent:toothbrush",
  spazzolino: "fluent:toothbrush",
  spazzolini: "fluent:toothbrush",
  "filo interdentale": "fluent:toothbrush",
  collutorio: "fluent:lotion-bottle",
  "carta igienica": "fluent:roll-of-paper",
  cartaigenica: "fluent:roll-of-paper",
  fazzoletti: "fluent:roll-of-paper",
  fazzoletto: "fluent:roll-of-paper",
  scottex: "fluent:roll-of-paper",
  asciugatutto: "fluent:roll-of-paper",
  rotolone: "fluent:roll-of-paper",
  salviette: "fluent:roll-of-paper",
  salviettine: "fluent:roll-of-paper",
  assorbenti: "fluent:cherry-blossom",
  assorbente: "fluent:cherry-blossom",
  tampax: "fluent:cherry-blossom",
  proteggislip: "fluent:cherry-blossom",
  dischetti: "fluent:bubbles",
  cotone: "fluent:bubbles",
  struccante: "fluent:lotion-bottle",
  rasoio: "fluent:razor",
  rasoi: "fluent:razor",
  lametta: "fluent:razor",
  lamette: "fluent:razor",
  "schiuma da barba": "fluent:razor",
  dopobarba: "fluent:lotion-bottle",
  deodorante: "fluent:lotion-bottle",
  profumo: "fluent:lotion-bottle",
  cerotti: "fluent:adhesive-bandage",
  cerotto: "fluent:adhesive-bandage",
  garza: "fluent:adhesive-bandage",
  medicinale: "fluent:pill",
  medicinali: "fluent:pill",
  farmaco: "fluent:pill",
  farmaci: "fluent:pill",
  tachipirina: "fluent:pill",
  aspirina: "fluent:pill",
  antidolorifico: "fluent:pill",
  integratore: "fluent:pill",
  vitamine: "fluent:pill",
  pettine: "fluent:hair-pick",
  spazzola: "fluent:hair-pick",
  smalto: "fluent:nail-polish",
  solvente: "fluent:nail-polish",
  acetone: "fluent:nail-polish",
  trucco: "fluent:lipstick",
  rossetto: "fluent:lipstick",
  mascara: "fluent:lipstick",

  // --- CUCINA & CONSUMO ---
  "carta forno": "fluent:roll-of-paper",
  cartaforno: "fluent:roll-of-paper",
  pellicola: "fluent:roll-of-paper",
  alluminio: "fluent:roll-of-paper",
  stagnola: "fluent:roll-of-paper",
  tovaglioli: "fluent:roll-of-paper",
  tovagliolo: "fluent:roll-of-paper",
  cannucce: "fluent:cup-with-straw",
  cannuccia: "fluent:cup-with-straw",
  "bicchieri plastica": "fluent:cup-with-straw",
  stuzzicadenti: "fluent:chopsticks",
  "piatti plastica": "fluent:fork-and-knife-with-plate",
  "piatti monouso": "fluent:fork-and-knife-with-plate",
  "posate plastica": "fluent:fork-and-knife",
  "sacchetti gelo": "fluent:snowflake",
  "sacchetti freezer": "fluent:snowflake",

  // --- CASA, MANUTENZIONE & FAI-DA-TE ---
  lampadina: "fluent:light-bulb",
  lampadine: "fluent:light-bulb",
  lampada: "fluent:light-bulb",
  pila: "fluent:battery",
  pile: "fluent:battery",
  batteria: "fluent:battery",
  batterie: "fluent:battery",
  stilo: "fluent:battery",
  ministilo: "fluent:battery",
  candela: "fluent:candle",
  candele: "fluent:candle",
  fiammiferi: "fluent:fire",
  fiammifero: "fluent:fire",
  accendino: "fluent:fire",
  colla: "fluent:package",
  attack: "fluent:package",
  nastro: "fluent:package",
  adesivo: "fluent:package",
  forbici: "fluent:scissors",
  forbicine: "fluent:scissors",
  cacciavite: "fluent:screwdriver",
  martello: "fluent:hammer",
  chiave: "fluent:key",
  chiavi: "fluent:key",
  lucchetto: "fluent:key",
  pianta: "fluent:potted-plant",
  piante: "fluent:potted-plant",
  terriccio: "fluent:potted-plant",
  concime: "fluent:potted-plant",
  fiori: "fluent:bouquet",

  // --- ANIMALI DOMESTICI ---
  "cibo cane": "fluent:dog-face",
  "cibo gatto": "fluent:cat-face",
  "snack cane": "fluent:bone",
  "snack gatto": "fluent:cat-face",
  croccantini: "fluent:paw-prints",
  crocchette: "fluent:paw-prints",
  crocche: "fluent:paw-prints",
  lettiera: "fluent:cat-face",
  sabbietta: "fluent:cat-face",
  scatoletta: "fluent:paw-prints",
  scatolette: "fluent:paw-prints",
  cane: "fluent:dog-face",
  gatto: "fluent:cat-face",
  cucciolo: "fluent:paw-prints",
  guinzaglio: "fluent:dog",
  collare: "fluent:paw-prints",
  ciotola: "fluent:paw-prints",
  osso: "fluent:bone",
  ossi: "fluent:bone",
};

/** Alias retrocompatibile */
export const FOOD_EMOJI_KEYWORDS: Record<string, string> = FOOD_ICON_KEYWORDS;

export const CATEGORY_FALLBACK_ICONS: Record<string, string> = {
  // Alimenti
  "Frutta e Verdura": "iconito:broccoli",
  "Frutta": "iconito:apple",
  "Verdura": "fluent:leafy-green",
  "Carne e Pesce": "iconito:beef",
  "Carne": "iconito:beef",
  "Pesce": "iconito:fish",
  "Latticini e Uova": "iconito:cheese",
  "Latticini": "iconito:milk",
  "Dispensa": "fluent:canned-food",
  "Pasta e Riso": "iconito:pasta",
  "Pasta": "iconito:pasta",
  "Surgelati": "fluent:snowflake",
  "Freezer": "fluent:snowflake",
  "Dolci e Snack": "iconito:cookie",
  "Dolci": "iconito:cake",
  "Snack": "fluent:pretzel",
  "Colazione": "iconito:croissant",
  "Bevande": "iconito:juice",
  "Condimenti": "iconito:olive-oil",
  "Spezie": "fluent:salt",
  "Pane e Sostituti": "iconito:bread",
  "Legumi": "iconito:bean",

  // Casa, Pulizia & Manutenzione
  "Pulizia": "fluent:broom",
  "Pulizia e Casa": "fluent:broom",
  "Pulizia Casa": "fluent:broom",
  "Detersivi": "fluent:bubbles",
  "Bucato": "fluent:basket",
  "Igiene": "fluent:lotion-bottle",
  "Igiene e Bellezza": "fluent:lotion-bottle",
  "Igiene e Cura Persona": "fluent:lotion-bottle",
  "Cura della Persona": "fluent:lotion-bottle",
  "Cura Persona": "fluent:lotion-bottle",
  "Bagno": "fluent:soap",
  "Casa": "fluent:house",
  "Cucina & Consumo": "fluent:roll-of-paper",
  "Materiali Consumo": "fluent:roll-of-paper",
  "Articoli Consumo": "fluent:roll-of-paper",
  "Animali": "fluent:paw-prints",
  "Animali Domestici": "fluent:paw-prints",
  "Pet Care": "fluent:paw-prints",
  "Manutenzione": "fluent:light-bulb",
  "Piccola Manutenzione": "fluent:light-bulb",
  "Fai da Te": "fluent:wrench",
  "Altro": "fluent:fork-and-knife-with-plate",
};

/** Alias retrocompatibile */
export const CATEGORY_FALLBACK_EMOJIS: Record<string, string> = CATEGORY_FALLBACK_ICONS;

// Pre-ordina le chiavi per lunghezza decrescente per evitare falsi match parziali (es. "zucchina" prima di "zucca")
const MULTI_WORD_KEYWORDS = Object.entries(FOOD_ICON_KEYWORDS)
  .filter(([kw]) => kw.includes(" "))
  .sort((a, b) => b[0].length - a[0].length);

const PARTIAL_SINGLE_KEYWORDS = Object.entries(FOOD_ICON_KEYWORDS)
  .filter(([kw]) => !kw.includes(" ") && kw.length >= 4)
  .sort((a, b) => b[0].length - a[0].length);

// Set di emoji legacy che erano assegnate automaticamente dal vecchio backfill (per auto-upgrade intelligente)
const GENERIC_LEGACY_AUTO_EMOJIS = new Set([
  "🥛", "🧀", "🥚", "🧈", "🥣", "🍎", "🍐", "🍌", "🍊", "🍋", "🍓", "🍇", "🍉", "🍈", "🍑",
  "🍒", "🥝", "🍍", "🥭", "🥑", "🫐", "🍅", "🥔", "🧅", "🧄", "🥕", "🥗", "🥬", "🥒", "🍆",
  "🫑", "🍄", "🥦", "🌽", "🎃", "🍞", "🥖", "🍕", "🥐", "🍝", "🥟", "🍚", "🌾", "🥩", "🍔",
  "🍗", "🥓", "🌭", "🐟", "🦐", "🦪", "🦑", "🐙", "🫘", "🍪", "🍫", "🍰", "🧁", "🍨", "🍧",
  "🍯", "🍬", "🍿", "🥨", "🍘", "🫒", "🧂", "🌿", "🥫", "☕", "🍵", "💧", "🧃", "🥤", "🍺",
  "🍷", "🍾", "🫧", "🧴", "🧺", "🧽", "🧹", "🪣", "🧤", "🗑️", "🌸", "🪟", "🧼", "🪥", "🧻",
  "🪒", "🩹", "💊", "🪮", "💅", "💄", "🥢", "🍽️", "🍽", "🍴", "❄️", "❄", "💡", "🔋", "🕯️",
  "🔥", "📦", "✂️", "🪛", "🔨", "🔑", "🪴", "💐", "🐾", "🦴",
]);

function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Risolve l'icona migliore basandosi esclusivamente sul nome prodotto e categoria
 * (usato sia per nuovi prodotti sia per l'upgrade automatico di vecchie emoji generiche).
 */
export function resolveSemanticFoodIcon(productName?: string, category?: string): string {
  if (productName) {
    const cleanName = normalizeSearchText(productName);
    if (cleanName) {
      // 1. Frasi multi-parola esatte (es. "olio evo", "carta forno", "petto di pollo")
      for (const [phrase, iconId] of MULTI_WORD_KEYWORDS) {
        if (cleanName.includes(phrase)) {
          return iconId;
        }
      }

      // 2. Corrispondenza esatta parola-per-parola
      const words = cleanName.split(" ").filter(Boolean);
      for (const word of words) {
        if (FOOD_ICON_KEYWORDS[word]) {
          return FOOD_ICON_KEYWORDS[word];
        }
      }

      // 3. Corrispondenza parziale sulle chiavi >= 4 caratteri (dalla più lunga alla più corta)
      for (const [kw, iconId] of PARTIAL_SINGLE_KEYWORDS) {
        if (cleanName.includes(kw)) {
          return iconId;
        }
      }
    }
  }

  // 4. Fallback su categoria
  if (category && category.trim()) {
    const trimmedCat = category.trim();
    if (CATEGORY_FALLBACK_ICONS[trimmedCat]) {
      return CATEGORY_FALLBACK_ICONS[trimmedCat];
    }
    const lowerCat = trimmedCat.toLowerCase();
    for (const [catName, iconId] of Object.entries(CATEGORY_FALLBACK_ICONS)) {
      if (lowerCat.includes(catName.toLowerCase())) {
        return iconId;
      }
    }
  }

  return "fluent:fork-and-knife-with-plate";
}

/**
 * Normalizza qualsiasi stringa icona (ID canonico o vecchia emoji) nel corrispondente ID SVG se noto.
 */
export function normalizeIconIdentifier(icon?: string | null): string | null {
  if (!icon || !icon.trim()) return null;
  const trimmed = icon.trim();
  if (FOOD_ICON_REGISTRY[trimmed]) {
    return trimmed;
  }
  if (EMOJI_TO_ICON_ID[trimmed]) {
    return EMOJI_TO_ICON_ID[trimmed];
  }
  return trimmed;
}

/**
 * Risolve l'icona SVG migliore per una categoria di dispensa,
 * supportando sia i nuovi ID (`iconito:*`/`fluent:*`) sia le vecchie emoji in `pantryCategoryIcons`.
 */
export function getCategoryIcon(category: string, customCategoryIcon?: string | null): string {
  if (customCategoryIcon && customCategoryIcon.trim() !== "") {
    return normalizeIconIdentifier(customCategoryIcon) || "fluent:label";
  }
  const trimmed = category.trim();
  if (CATEGORY_FALLBACK_ICONS[trimmed]) {
    return CATEGORY_FALLBACK_ICONS[trimmed];
  }
  const lower = trimmed.toLowerCase();
  for (const [catName, iconId] of Object.entries(CATEGORY_FALLBACK_ICONS)) {
    if (lower.includes(catName.toLowerCase())) {
      return iconId;
    }
  }
  return "fluent:label";
}

/**
 * Risolve l'icona migliore per un prodotto (alimentare o per la casa).
 * Ordine di priorità:
 * 1. ID icona SVG personalizzato esplicito (`iconito:*` o `fluent:*`) salvato su Firestore
 * 2. Retrocompatibilità smart per prodotti con vecchia emoji salvata su Firestore:
 *    - Se la vecchia emoji coincide con la vecchia mappatura generica, promuove automaticamente
 *      all'icona semantica più precisa (es. "Olio EVO" con "🫒" -> `iconito:olive-oil`,
 *      "Yogurt Greco" con "🥣" -> `iconito:yogurt`, "Salmone" con "🐟" -> `iconito:salmon`).
 *    - Se l'utente aveva impostato manualmente un'emoji diversa, la converte nella sua versione SVG.
 * 3. Corrispondenza semantica con il nome del prodotto
 * 4. Fallback per categoria di appartenenza
 * 5. Fallback generico `fluent:fork-and-knife-with-plate`
 */
export function getFoodIcon(
  productName?: string,
  category?: string,
  customIcon?: string | null
): string {
  const trimmedCustom = customIcon?.trim();

  if (trimmedCustom) {
    // 1. Nuovo ID SVG esplicito: rispettalo sempre
    if (FOOD_ICON_REGISTRY[trimmedCustom]) {
      return trimmedCustom;
    }

    // 2. Vecchia emoji salvata su Firestore: upgrade intelligente
    if (GENERIC_LEGACY_AUTO_EMOJIS.has(trimmedCustom)) {
      const semanticMatch = resolveSemanticFoodIcon(productName, category);
      // Se il nome del prodotto ha un match semantico specifico (es. yogurt, olio, salmone, farina, zucchina)
      // usiamo l'icona Iconito/Fluent più precisa invece della vecchia emoji generica di backfill
      if (productName && semanticMatch !== "fluent:fork-and-knife-with-plate") {
        const legacyConverted = EMOJI_TO_ICON_ID[trimmedCustom];
        // Promuove quando la vecchia emoji era una categoria generica (es. 🥣, 🫒, 🐟, 🥬, 🥒, 🌾, 🫘, 🌿, 🥩, 🍗, 🥓, 🥫, 🍽️)
        const BROAD_LEGACY_EMOJIS = new Set([
          "🥣", "🫒", "🐟", "🥬", "🥒", "🌾", "🫘", "🌿", "🥩", "🍗", "🥓",
          "🥫", "🍽️", "🍽", "🍝", "🍞", "🍰", "🐾", "🧴", "🫧",
        ]);
        if (BROAD_LEGACY_EMOJIS.has(trimmedCustom) || legacyConverted === semanticMatch) {
          return semanticMatch;
        }
      }
      if (EMOJI_TO_ICON_ID[trimmedCustom]) {
        return EMOJI_TO_ICON_ID[trimmedCustom];
      }
    }

    if (EMOJI_TO_ICON_ID[trimmedCustom]) {
      return EMOJI_TO_ICON_ID[trimmedCustom];
    }

    // Emoji esotica personalizzata dall'utente: mantienila intatta
    return trimmedCustom;
  }

  return resolveSemanticFoodIcon(productName, category);
}

/**
 * Converte qualsiasi identificatore (ID canonico SVG o vecchia emoji) nell'asset renderizzabile da `<FoodIcon />`.
 */
export function resolveFoodIconAsset(iconValue?: string | null): ResolvedFoodIconAsset {
  const trimmed = iconValue?.trim();
  if (!trimmed) {
    const fallback = FOOD_ICON_REGISTRY["fluent:fork-and-knife-with-plate"]!;
    return { type: "svg", id: fallback.id, src: fallback.src, label: fallback.label };
  }

  const direct = FOOD_ICON_REGISTRY[trimmed];
  if (direct) {
    return { type: "svg", id: direct.id, src: direct.src, label: direct.label };
  }

  const mappedId = EMOJI_TO_ICON_ID[trimmed];
  if (mappedId && FOOD_ICON_REGISTRY[mappedId]) {
    const mapped = FOOD_ICON_REGISTRY[mappedId]!;
    return { type: "svg", id: mapped.id, src: mapped.src, label: mapped.label };
  }

  return { type: "emoji", value: trimmed };
}

export const getItemIcon = getFoodIcon;
