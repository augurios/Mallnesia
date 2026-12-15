// The food court's restaurants (restaurant_* in ./pieces.mts): the brands and their printed artwork, as SVG documents
// rendered to JPEG at build time (scripts/build-props.mts, `images`), like the movie posters (./posters.mts).
//
// Every brand here is invented (CLAUDE.md, content guidelines: no real names). They are *inspired* by the kind of
// chain a Costa Rican food court has (a burger chain in red and yellow, a flame-grilled one, toasted subs, fried
// chicken, pizza, sushi, Chinese, tacos, ice cream, a local soda with casados, coffee, smoothies, hot dogs,
// shawarma), but use no real chain's name, logo, mascot, slogan or lettering. In-world text is Costa Rican Spanish,
// prices in colones. Names and menus are proposals for Augusto to change: everything a player reads is in BRANDS.
//
// Each brand gives four pictures: the fascia band behind its sign, the sign itself (a lightbox standing off the
// fascia), the three menu boards on the back wall and the graphic wrapped round the front counter. All of them carry
// baked grime (grime()): night, an old mall, lights off; nothing here is clean.

/** What a unit's kitchen has in it (scripts/kit/pieces.mts builds the equipment for each). */
export type Kitchen = "burger" | "grill" | "subs" | "chicken" | "pizza" | "sushi" | "chinese" | "tacos" | "helados" | "soda" | "coffee" | "batidos" | "hotdog" | "shawarma";
/** The simple drawn mark beside the name on the sign and the counter. */
type Icon = "burger" | "flame" | "sub" | "drumstick" | "slice" | "wave" | "lantern" | "taco" | "snow" | "wheel" | "cup" | "palm" | "sausage" | "sun" | "fries" | "moon" | "wheat" | "cone";

export interface Brand {
  id: string;
  name: string; // on the sign, in capitals
  tag: string; // the line under it
  kitchen: Kitchen;
  icon: Icon;
  /** Colours for the artwork: main (fascia, sign), accent, ink (lettering on main), light (boards). */
  main: string;
  accent: string;
  ink: string;
  light: string;
  /** Lettering: a heavy sans, a heavy italic sans, or a serif italic. */
  type: "bold" | "italic" | "serif";
  /** Fascia pattern behind the sign. */
  pattern: "stripes" | "check" | "waves" | "plain" | "carreta" | "dots";
  /** Materials (scripts/blockout/palette.mts) for the counter's body and the accent row in the back wall's tiles. */
  body: string;
  tile: string;
  /** Three menu boards: a heading and its items with prices (colones). */
  menu: [string, [string, number][]][];
  /** The slogan on the counter. */
  slogan: string;
}

export const BRANDS: Brand[] = [
  {
    id: "burguesia", name: "BURGUESÍA", tag: "HAMBURGUESAS", kitchen: "burger", icon: "burger",
    main: "#c4231c", accent: "#f4b81c", ink: "#f8c622", light: "#fff4d6", type: "bold", pattern: "stripes", body: "kick", tile: "mos_red",
    menu: [["COMBOS", [["Burguesía clásica", 3950], ["Doble queso", 4650], ["Pollo crujiente", 4250], ["Combo junior", 2950]]], ["ACOMPAÑAMIENTOS", [["Papas grandes", 1650], ["Aros de cebolla", 1850], ["Nuggets x6", 2250], ["Ensalada", 1950]]], ["BEBIDAS Y POSTRES", [["Refresco", 1150], ["Batido de vainilla", 1950], ["Cono", 650], ["Pie de manzana", 1250]]]],
    slogan: "¡Pedí la tuya!",
  },
  {
    id: "brasa", name: "BRASA BURGER", tag: "A LA PARRILLA", kitchen: "grill", icon: "flame",
    main: "#4a2412", accent: "#f07a1a", ink: "#ffd9a6", light: "#2a160c", type: "italic", pattern: "plain", body: "rest_brown", tile: "cin_orange",
    menu: [["A LA PARRILLA", [["Brasa doble", 4950], ["Brasa con tocineta", 5250], ["Brasa BBQ", 4750], ["Brasa pollo", 4350]]], ["COMBOS", [["Combo #1", 5650], ["Combo #2", 5950], ["Combo familiar", 14900], ["Combo niños", 3250]]], ["EXTRAS", [["Papas rústicas", 1750], ["Chili con queso", 1950], ["Refresco grande", 1350], ["Sundae", 1150]]]],
    slogan: "Hecha al fuego",
  },
  {
    id: "tostadero", name: "EL TOSTADERO", tag: "SUBS TOSTADOS AL HORNO", kitchen: "subs", icon: "sub",
    main: "#1d1f1c", accent: "#7c9a2e", ink: "#e9dfc4", light: "#f2ead6", type: "serif", pattern: "plain", body: "mos_black", tile: "rest_green",
    menu: [["SUBS CLÁSICOS", [["Italiano", 3850], ["Pavo y queso", 3650], ["Atún", 3450], ["Vegetariano", 3150]]], ["SUBS DE LA CASA", [["Res al pesto", 4450], ["Pollo chipotle", 4250], ["Tres quesos", 3950], ["Jamón y piña", 3750]]], ["SOPAS Y BEBIDAS", [["Sopa del día", 2250], ["Papas tostadas", 950], ["Té frío", 1150], ["Galleta", 750]]]],
    slogan: "Siempre tostado",
  },
  {
    id: "pollo", name: "POLLO CROCANTE", tag: "RECETA DE LA CASA", kitchen: "chicken", icon: "drumstick",
    main: "#f08c00", accent: "#ffd31a", ink: "#4a1f05", light: "#fff3d6", type: "bold", pattern: "dots", body: "cin_orange", tile: "rest_yellow",
    menu: [["COMBOS", [["2 piezas + papas", 3650], ["3 piezas + papas", 4650], ["Tiras x5", 3950], ["Sándwich crocante", 3450]]], ["PARA COMPARTIR", [["Balde 8 piezas", 11900], ["Balde 12 piezas", 16500], ["Alitas x10", 6950], ["Familiar", 19900]]], ["ACOMPAÑAMIENTOS", [["Puré con salsa", 1150], ["Ensalada de repollo", 1150], ["Maíz dulce", 1050], ["Refresco", 1150]]]],
    slogan: "¡Crocante de verdad!",
  },
  {
    id: "nonna", name: "PIZZA NONNA", tag: "PIZZA AL HORNO", kitchen: "pizza", icon: "slice",
    main: "#1f6b35", accent: "#c4231c", ink: "#fbf6ea", light: "#fbf6ea", type: "serif", pattern: "check", body: "rest_green", tile: "mos_red",
    menu: [["PORCIONES", [["Queso", 1650], ["Pepperoni", 1850], ["Suprema", 2150], ["Hawaiana", 1950]]], ["PIZZAS ENTERAS", [["Mediana", 7950], ["Grande", 9950], ["Familiar", 12900], ["Media y media", 10500]]], ["COMBOS", [["2 porciones + refresco", 4450], ["Calzone", 3950], ["Palitos de ajo", 1950], ["Refresco", 1150]]]],
    slogan: "Como la de la nonna",
  },
  {
    id: "kaze", name: "SUSHI KAZE", tag: "ROLLS · TEPPANYAKI", kitchen: "sushi", icon: "wave",
    main: "#141414", accent: "#e8501b", ink: "#f6f1e7", light: "#141414", type: "bold", pattern: "waves", body: "mos_black", tile: "mos_orange",
    menu: [["ROLLS", [["California x10", 2850], ["Tempura x10", 3450], ["Philadelphia x10", 3650], ["Kaze especial", 4250]]], ["TEPPANYAKI", [["Pollo", 3950], ["Res", 4650], ["Camarón", 5250], ["Mixto", 5650]]], ["EXTRAS", [["Gyozas x5", 2450], ["Sopa miso", 1350], ["Arroz frito", 2150], ["Té verde", 950]]]],
    slogan: "Fresco todos los días",
  },
  {
    id: "dragon", name: "DRAGÓN DORADO", tag: "COMIDA CHINA", kitchen: "chinese", icon: "lantern",
    main: "#9e1418", accent: "#d9a520", ink: "#f2cf6a", light: "#fff1d0", type: "serif", pattern: "plain", body: "kick", tile: "rest_yellow",
    menu: [["PLATOS", [["Arroz cantonés", 3450], ["Chop suey", 3650], ["Pollo agridulce", 3950], ["Res con brócoli", 4250]]], ["COMBOS", [["1 plato + arroz", 3950], ["2 platos + arroz", 4950], ["Combo dorado", 5650], ["Familiar", 15900]]], ["EXTRAS", [["Wantán frito", 1650], ["Rollo primavera", 950], ["Sopa wantán", 2250], ["Té frío", 1050]]]],
    slogan: "Sabor de la suerte",
  },
  {
    id: "tacoloco", name: "TACO LOCO", tag: "TAQUERÍA", kitchen: "tacos", icon: "taco",
    main: "#5a2a85", accent: "#e3177a", ink: "#ffe14a", light: "#2c1342", type: "italic", pattern: "dots", body: "rest_purple", tile: "rest_purple",
    menu: [["TACOS", [["Al pastor x3", 3250], ["Carne asada x3", 3650], ["Pollo x3", 3150], ["Pescado x3", 3850]]], ["BURRITOS", [["Clásico", 3450], ["Supremo", 3950], ["Vegetariano", 3150], ["Quesadilla", 2950]]], ["EXTRAS", [["Nachos con queso", 2450], ["Guacamole", 1250], ["Frijoles molidos", 950], ["Horchata", 1250]]]],
    slogan: "¡Loco por los tacos!",
  },
  {
    id: "polar", name: "HELADOS POLAR", tag: "HELADOS · CAFÉ", kitchen: "helados", icon: "snow",
    main: "#2a86d1", accent: "#ffffff", ink: "#ffffff", light: "#eaf5ff", type: "bold", pattern: "waves", body: "rest_blue", tile: "rest_blue",
    menu: [["HELADOS", [["Una bola", 1250], ["Dos bolas", 2150], ["Tres bolas", 2850], ["Copa polar", 3450]]], ["ESPECIALES", [["Banana split", 3650], ["Malteada", 2650], ["Sundae", 1950], ["Granizado", 1650]]], ["CAFÉ", [["Americano", 1150], ["Capuchino", 1650], ["Afogato", 2250], ["Chocolate caliente", 1550]]]],
    slogan: "El frío más rico",
  },
  {
    id: "tica", name: "SODA LA TICA", tag: "COMIDA TÍPICA", kitchen: "soda", icon: "wheel",
    main: "#f1e3bd", accent: "#c4231c", ink: "#7a1b12", light: "#f6ecd2", type: "serif", pattern: "carreta", body: "cin_orange", tile: "mos_red",
    menu: [["CASADOS", [["Casado con pollo", 3950], ["Casado con bistec", 4450], ["Casado con pescado", 4650], ["Casado vegetariano", 3650]]], ["TÍPICOS", [["Gallo pinto completo", 3250], ["Olla de carne", 4250], ["Arroz con pollo", 3450], ["Empanadas x2", 1650]]], ["NATURALES", [["Cas", 1050], ["Mora", 1050], ["Tamarindo", 1050], ["Agua dulce", 950]]]],
    slogan: "Como en la casa",
  },
  {
    id: "altura", name: "CAFÉ ALTURA", tag: "CAFÉ DE ALTURA · REPOSTERÍA", kitchen: "coffee", icon: "cup",
    main: "#3a2316", accent: "#c98a4b", ink: "#f3e6d0", light: "#f3e6d0", type: "serif", pattern: "plain", body: "rest_brown", tile: "rest_brown",
    menu: [["CAFÉ", [["Espresso", 1050], ["Americano", 1250], ["Capuchino", 1750], ["Latte", 1850]]], ["FRÍOS", [["Frappé de café", 2450], ["Frappé de mocca", 2650], ["Café frío", 1950], ["Té chai", 1850]]], ["REPOSTERÍA", [["Queque de zanahoria", 1650], ["Croissant", 1250], ["Galleta", 850], ["Pan de banano", 1450]]]],
    slogan: "Cultivado a 1.600 m",
  },
  {
    id: "tropical", name: "BATIDOS TROPICAL", tag: "BATIDOS · ENSALADAS DE FRUTA", kitchen: "batidos", icon: "palm",
    main: "#6db33f", accent: "#ec4c7c", ink: "#ffffff", light: "#f3fbe9", type: "italic", pattern: "stripes", body: "rest_green", tile: "rest_green",
    menu: [["BATIDOS EN AGUA", [["Fresa", 1450], ["Mango", 1450], ["Piña", 1350], ["Guanábana", 1550]]], ["EN LECHE", [["Fresa en leche", 1750], ["Banano", 1650], ["Mora", 1750], ["Papaya", 1650]]], ["FRUTA", [["Ensalada de frutas", 2250], ["Copa con helado", 2650], ["Granola", 1950], ["Pipa fría", 1250]]]],
    slogan: "¡Pura fruta!",
  },
  {
    id: "dogos", name: "DOGOS DON CHALO", tag: "PERROS CALIENTES", kitchen: "hotdog", icon: "sausage",
    main: "#f5c400", accent: "#d0281e", ink: "#1b3a8a", light: "#fff8d6", type: "bold", pattern: "check", body: "rest_yellow", tile: "rest_blue",
    menu: [["PERROS", [["Clásico", 1650], ["Con chile", 1950], ["Con queso", 1950], ["Jumbo", 2450]]], ["COMBOS", [["Perro + papas + refresco", 3450], ["2 perros + refresco", 3950], ["Jumbo + papas", 3850], ["Infantil", 2250]]], ["EXTRAS", [["Papas", 1150], ["Papas con queso", 1550], ["Refresco", 1050], ["Limonada", 1150]]]],
    slogan: "Desde siempre",
  },
  {
    id: "sahara", name: "SHAWARMA SAHARA", tag: "COMIDA ÁRABE", kitchen: "shawarma", icon: "sun",
    main: "#1d3f73", accent: "#e0a83e", ink: "#f5dfa8", light: "#f7efdc", type: "serif", pattern: "plain", body: "rest_blue", tile: "rest_yellow",
    menu: [["SHAWARMAS", [["Pollo", 3250], ["Res", 3650], ["Mixto", 3850], ["Falafel", 2950]]], ["PLATOS", [["Plato shawarma", 4450], ["Kebab", 4650], ["Hummus con pan", 2650], ["Tabule", 2250]]], ["EXTRAS", [["Papas", 1150], ["Pan pita", 650], ["Baklava", 1350], ["Limonada con hierbabuena", 1350]]]],
    slogan: "El sabor del desierto",
  },
  {
    id: "papa", name: "PAPA DORADA", tag: "PAPAS · SALCHIPAPAS", kitchen: "burger", icon: "fries",
    main: "#1c1a17", accent: "#f2b705", ink: "#f2b705", light: "#fff6d8", type: "bold", pattern: "stripes", body: "rest_yellow", tile: "rest_yellow",
    menu: [["PAPAS", [["Papas clásicas", 1450], ["Papas con queso", 1950], ["Papas con chili", 2250], ["Papas gajo", 1750]]], ["SALCHIPAPAS", [["Salchipapa", 2450], ["Salchipapa doble", 3250], ["Pollopapa", 2950], ["Familiar", 6950]]], ["SALSAS Y BEBIDAS", [["Salsa de la casa", 350], ["Guacamole", 650], ["Refresco", 1050], ["Limonada", 1150]]]],
    slogan: "¡Doraditas!",
  },
  {
    id: "luna", name: "CREPAS LUNA", tag: "CREPAS · WAFFLES", kitchen: "coffee", icon: "moon",
    main: "#22305e", accent: "#f08aa8", ink: "#fbe9ef", light: "#fbf3f6", type: "serif", pattern: "dots", body: "cin_navy", tile: "food_pink",
    menu: [["CREPAS DULCES", [["Nutella y banano", 2850], ["Fresas con crema", 2950], ["Dulce de leche", 2650], ["Manzana canela", 2650]]], ["CREPAS SALADAS", [["Jamón y queso", 2950], ["Pollo y hongos", 3450], ["Caprese", 3250], ["Atún", 3150]]], ["WAFFLES Y CAFÉ", [["Waffle clásico", 2450], ["Waffle con helado", 3250], ["Capuchino", 1650], ["Chocolate", 1550]]]],
    slogan: "Dulce de noche",
  },
  {
    id: "fogon", name: "EL FOGÓN", tag: "POLLO ASADO A LA LEÑA", kitchen: "chicken", icon: "flame",
    main: "#7a2a12", accent: "#f2a43a", ink: "#fbe3b8", light: "#fbf0dc", type: "serif", pattern: "carreta", body: "rest_brown", tile: "cin_orange",
    menu: [["POLLO ASADO", [["Cuarto de pollo", 2950], ["Medio pollo", 4950], ["Pollo entero", 8950], ["Pechuga", 3450]]], ["COMBOS", [["Cuarto + arroz + ensalada", 3950], ["Medio + papas", 5950], ["Familiar", 13900], ["Niños", 2650]]], ["ACOMPAÑAMIENTOS", [["Arroz", 950], ["Ensalada", 950], ["Plátano maduro", 950], ["Natural", 1050]]]],
    slogan: "Asado como antes",
  },
  {
    id: "espiga", name: "LA ESPIGA", tag: "PANADERÍA · REPOSTERÍA", kitchen: "coffee", icon: "wheat",
    main: "#efe2c4", accent: "#a8692a", ink: "#5a3416", light: "#f7efdc", type: "serif", pattern: "plain", body: "rest_brown", tile: "food_cream",
    menu: [["PANES", [["Pan casero", 950], ["Pan de maíz", 1250], ["Cachitos x3", 1150], ["Empanada de piña", 850]]], ["REPOSTERÍA", [["Tres leches", 1850], ["Queque seco", 1250], ["Orejas x3", 1050], ["Prestiño", 950]]], ["BEBIDAS", [["Café negro", 850], ["Café con leche", 1150], ["Chocolate", 1250], ["Agua dulce", 850]]]],
    slogan: "Recién horneado",
  },
  {
    id: "yogurin", name: "YOGURÍN", tag: "YOGURT HELADO", kitchen: "helados", icon: "cone",
    main: "#f6f2f8", accent: "#9b4fc9", ink: "#6a2d98", light: "#faf6fc", type: "bold", pattern: "waves", body: "rest_purple", tile: "rest_purple",
    menu: [["YOGURT", [["Pequeño", 1650], ["Mediano", 2250], ["Grande", 2850], ["Litro", 5950]]], ["TOPPINGS", [["Frutas", 450], ["Granola", 350], ["Chocolate", 450], ["Gomitas", 350]]], ["BATIDOS", [["Batido de yogurt", 2450], ["Smoothie", 2250], ["Parfait", 2650], ["Agua", 650]]]],
    slogan: "¡Ligero y rico!",
  },
  // the second round, for the row up the diagonal hall (2026-12-13)
  {
    id: "marazul", name: "MAR AZUL", tag: "MARISCOS · CEVICHES", kitchen: "soda", icon: "wave",
    main: "#0e4f7a", accent: "#f2c14e", ink: "#f7f1df", light: "#eef6fb", type: "italic", pattern: "waves", body: "rest_blue", tile: "rest_blue",
    menu: [["CEVICHES", [["Ceviche de pescado", 3450], ["Ceviche mixto", 3950], ["Ceviche de camarón", 4250], ["Coctel de camarón", 4650]]], ["PLATOS", [["Arroz con camarones", 4450], ["Filete al ajillo", 4950], ["Pescado entero frito", 5950], ["Sopa de mariscos", 5250]]], ["EXTRAS", [["Patacones", 1450], ["Ensalada", 950], ["Limonada", 1150], ["Natural de piña", 1050]]]],
    slogan: "Del Pacífico a su mesa",
  },
  {
    id: "arepera", name: "LA AREPERA", tag: "AREPAS · EMPANADAS", kitchen: "soda", icon: "sun",
    main: "#f2c230", accent: "#1f3f8f", ink: "#9e1b1b", light: "#fff7da", type: "bold", pattern: "stripes", body: "rest_yellow", tile: "rest_blue",
    menu: [["AREPAS", [["Reina pepiada", 2950], ["Carne mechada", 3150], ["Pollo y queso", 2950], ["Dominó", 2650]]], ["EMPANADAS", [["De queso", 1250], ["De carne", 1350], ["De pollo", 1350], ["Combo x3", 3450]]], ["BEBIDAS", [["Papelón con limón", 1250], ["Jugo de mora", 1150], ["Café negro", 850], ["Refresco", 1050]]]],
    slogan: "Rellenas de verdad",
  },
  {
    id: "wok", name: "WOK FUEGO", tag: "COMIDA ASIÁTICA AL WOK", kitchen: "chinese", icon: "lantern",
    main: "#1a1a1a", accent: "#e23a2a", ink: "#ffcf3a", light: "#fff3e0", type: "bold", pattern: "plain", body: "mos_black", tile: "mos_red",
    menu: [["AL WOK", [["Tallarines con pollo", 3650], ["Tallarines con res", 3950], ["Arroz frito especial", 3450], ["Vegetales salteados", 2950]]], ["BOWLS", [["Bowl teriyaki", 3850], ["Bowl picante", 3850], ["Bowl de camarón", 4450], ["Bowl mixto", 4250]]], ["EXTRAS", [["Rollitos x3", 1450], ["Sopa agripicante", 1950], ["Té de jazmín", 950], ["Refresco", 1050]]]],
    slogan: "Directo del fuego",
  },
  {
    id: "rancho", name: "RANCHO BBQ", tag: "COSTILLAS · AHUMADOS", kitchen: "grill", icon: "flame",
    main: "#5b3a1e", accent: "#d9a441", ink: "#f6e3bf", light: "#f8efdc", type: "serif", pattern: "check", body: "rest_brown", tile: "rest_brown",
    menu: [["AHUMADOS", [["Costillas media", 5950], ["Costillas entera", 9950], ["Cerdo desmechado", 4650], ["Pechuga ahumada", 4450]]], ["SÁNDWICHES", [["Desmechado BBQ", 3650], ["Brisket", 4250], ["Pollo BBQ", 3450], ["Doble rancho", 4950]]], ["ACOMPAÑAMIENTOS", [["Frijoles BBQ", 1150], ["Elote asado", 1050], ["Papas rústicas", 1450], ["Té frío", 1150]]]],
    slogan: "Ahumado lento",
  },
  {
    id: "churros", name: "CHURROS DOÑA FLOR", tag: "CHURROS · CHOCOLATE", kitchen: "coffee", icon: "cup",
    main: "#7b1e3a", accent: "#f2b36d", ink: "#fbe8d0", light: "#fdf3e6", type: "serif", pattern: "dots", body: "kick", tile: "food_pink",
    menu: [["CHURROS", [["Churros x6", 1650], ["Churros x12", 2950], ["Rellenos de cajeta", 1950], ["Rellenos de chocolate", 1950]]], ["PARA MOJAR", [["Chocolate espeso", 1450], ["Dulce de leche", 650], ["Leche condensada", 550], ["Canela y azúcar", 350]]], ["BEBIDAS", [["Café con leche", 1150], ["Capuchino", 1650], ["Chocolate frío", 1550], ["Agua", 650]]]],
    slogan: "Calientitos, como siempre",
  },
  {
    id: "pasta", name: "PASTA FRESCA", tag: "PASTAS · LASAÑAS", kitchen: "pizza", icon: "wheat",
    main: "#f4efe2", accent: "#2f7a3b", ink: "#b5281f", light: "#fbf8ef", type: "serif", pattern: "check", body: "rest_green", tile: "rest_green",
    menu: [["PASTAS", [["Spaghetti boloñesa", 3650], ["Fettuccine Alfredo", 3850], ["Penne arrabbiata", 3450], ["Ravioles de queso", 3950]]], ["AL HORNO", [["Lasaña de carne", 4250], ["Lasaña de pollo", 4150], ["Canelones", 3950], ["Macarrones gratinados", 3450]]], ["EXTRAS", [["Pan de ajo", 1250], ["Ensalada César", 2250], ["Tiramisú", 1950], ["Té frío", 1150]]]],
    slogan: "Hecha hoy",
  },
  {
    id: "verde", name: "BOWL VERDE", tag: "ENSALADAS · BOWLS", kitchen: "batidos", icon: "palm",
    main: "#2e6b4f", accent: "#c7e05a", ink: "#f3f8e8", light: "#f3f8e8", type: "bold", pattern: "plain", body: "rest_green", tile: "rest_green",
    menu: [["ENSALADAS", [["César con pollo", 3650], ["Griega", 3250], ["De atún", 3450], ["Verde de la casa", 2950]]], ["BOWLS", [["Quinoa y aguacate", 3950], ["Pollo teriyaki", 3850], ["Salmón", 4950], ["Vegano", 3650]]], ["BEBIDAS", [["Jugo verde", 1650], ["Agua de pipa", 1250], ["Kombucha", 1850], ["Té frío", 1150]]]],
    slogan: "Fresco y ligero",
  },
  {
    id: "alitas", name: "ALITAS 506", tag: "ALITAS · DEDOS DE POLLO", kitchen: "chicken", icon: "drumstick",
    main: "#d8401c", accent: "#1e1e1e", ink: "#fff1d6", light: "#fff4e4", type: "italic", pattern: "stripes", body: "kick", tile: "mos_orange",
    menu: [["ALITAS", [["Alitas x6", 3250], ["Alitas x12", 5950], ["Alitas x24", 10900], ["Boneless x10", 4450]]], ["SALSAS EXTRA", [["BBQ", 450], ["Búfalo", 450], ["Miel mostaza", 450], ["Chile panameño", 450]]], ["COMBOS", [["6 alitas + papas", 4250], ["Dedos de pollo + papas", 3950], ["Combo para dos", 8950], ["Refresco", 1050]]]],
    slogan: "Picantes de verdad",
  },
  {
    id: "donas", name: "DONA FELIZ", tag: "DONAS · CAFÉ", kitchen: "coffee", icon: "cone",
    main: "#f7b6c8", accent: "#6b3a1e", ink: "#5a2a14", light: "#fff2f6", type: "bold", pattern: "dots", body: "rest_purple", tile: "food_pink",
    menu: [["DONAS", [["Glaseada", 850], ["Chocolate", 950], ["Rellena de crema", 1150], ["Media docena", 4950]]], ["ESPECIALES", [["Dona de la casa", 1350], ["Dona con sprinkles", 1050], ["Docena surtida", 8950], ["Mini donas x10", 2250]]], ["CAFÉ", [["Café americano", 1050], ["Latte", 1650], ["Frappé", 2250], ["Chocolate", 1350]]]],
    slogan: "Un antojo redondito",
  },
  {
    id: "pupusas", name: "PUPUSAS LA CEIBA", tag: "PUPUSAS · TAMALES", kitchen: "soda", icon: "wheel",
    main: "#2f5d2a", accent: "#e8b13a", ink: "#fbf1d6", light: "#fbf5e4", type: "serif", pattern: "carreta", body: "rest_green", tile: "rest_yellow",
    menu: [["PUPUSAS", [["Revuelta", 1250], ["Queso con loroco", 1350], ["Frijol con queso", 1150], ["Chicharrón", 1250]]], ["TÍPICOS", [["Tamal de cerdo", 1650], ["Tamal de pollo", 1550], ["Enchiladas x2", 1950], ["Plátano con crema", 1650]]], ["BEBIDAS", [["Horchata", 1150], ["Tamarindo", 1050], ["Café chorreado", 850], ["Agua dulce", 850]]]],
    slogan: "Hechas a mano",
  },
  // the walk-in sub shop on floor 2 (the small open restaurant by the secret door; scripts/kit/pieces.mts, walkin_*)
  {
    id: "submarino", name: "EL SUBMARINO", tag: "SUBS ARMADOS A SU GUSTO", kitchen: "subs", icon: "sub",
    main: "#0d3b66", accent: "#f4a259", ink: "#fdf6e3", light: "#fdf6e3", type: "bold", pattern: "waves", body: "rest_blue", tile: "rest_blue",
    menu: [["SUBS 15 CM", [["Jamón y queso", 2650], ["Pollo teriyaki", 3250], ["Albóndigas", 3150], ["Atún", 2950]]], ["SUBS 30 CM", [["Jamón y queso", 4450], ["Pollo teriyaki", 5250], ["Albóndigas", 5150], ["El Submarino", 5950]]], ["COMBOS", [["Hacelo combo", 1650], ["Galleta", 650], ["Papas tostadas", 850], ["Refresco", 1050]]]],
    slogan: "Armado a su gusto",
  },
];

const SANS = "Helvetica Neue, Helvetica, Arial, sans-serif";
const SERIF = "Georgia, Times New Roman, serif";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const rngOf = (s: string) => {
  let seed = [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7) || 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
/** An SVG document drawn on a w x h canvas, rendered at `scale` of that (the pictures are drawn at a size that is easy
 *  to lay out and rendered smaller: every brand's four pictures are its piece's download). */
const svg = (w: number, h: number, body: string, scale = 1) => `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * scale)}" height="${Math.round(h * scale)}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const font = (b: Brand) => (b.type === "serif" ? `font-family="${SERIF}" font-style="italic" font-weight="700"` : `font-family="${SANS}" font-weight="900"${b.type === "italic" ? ' font-style="italic"' : ""}`);
const lum = (c: string) => (0.3 * parseInt(c.slice(1, 3), 16) + 0.59 * parseInt(c.slice(3, 5), 16) + 0.11 * parseInt(c.slice(5, 7), 16)) / 255;
/** The first of the colours that stands out on bg (or the last). */
const legible = (bg: string, ...cs: string[]) => cs.find((c) => Math.abs(lum(c) - lum(bg)) > 0.3) ?? cs[cs.length - 1];
/** Colones, as the shops write them: ₡ and a point between thousands. */
const price = (n: number) => `₡${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

/**
 * Years of a food court on a printed or acrylic face: grease darkening toward the bottom, a dirty vignette, smudges
 * (fingers and splashes, blurred), fine scratches and a few chips. Deterministic per key. `strength` 0 to 1.
 */
export function grime(w: number, h: number, key: string, strength = 1): string {
  const r = rngOf(key);
  const id = `g${key.replace(/[^a-z0-9]/gi, "")}`;
  let out = `<defs><linearGradient id="${id}v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2016" stop-opacity="${0.1 * strength}"/><stop offset="0.6" stop-color="#2a2016" stop-opacity="0"/><stop offset="1" stop-color="#2a2016" stop-opacity="${0.35 * strength}"/></linearGradient>`;
  out += `<radialGradient id="${id}r" cx="50%" cy="50%" r="75%"><stop offset="0.55" stop-color="#1a140e" stop-opacity="0"/><stop offset="1" stop-color="#1a140e" stop-opacity="${0.4 * strength}"/></radialGradient>`;
  out += `<filter id="${id}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${Math.max(2, w / 250)}"/></filter></defs>`;
  out += `<rect width="${w}" height="${h}" fill="url(#${id}v)"/><rect width="${w}" height="${h}" fill="url(#${id}r)"/>`;
  out += `<g filter="url(#${id}b)">`;
  for (let k = 0; k < 14; k++) out += `<ellipse cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" rx="${(w * (0.01 + r() * 0.05)).toFixed(0)}" ry="${(h * (0.02 + r() * 0.1)).toFixed(0)}" fill="#2a2016" fill-opacity="${(0.05 + r() * 0.12) * strength}"/>`;
  // drips: thin streaks running down from the top edge (grease, rain from a leak)
  for (let k = 0; k < 5; k++) { const x = r() * w; out += `<rect x="${x.toFixed(0)}" y="0" width="${(2 + r() * 5).toFixed(0)}" height="${(h * (0.2 + r() * 0.6)).toFixed(0)}" fill="#2a2016" fill-opacity="${0.12 * strength}"/>`; }
  out += `</g>`;
  for (let k = 0; k < 10; k++) {
    const x = r() * w;
    const y = r() * h;
    const a = (r() - 0.5) * 1.2;
    const l = w * (0.02 + r() * 0.08);
    out += `<line x1="${x.toFixed(0)}" y1="${y.toFixed(0)}" x2="${(x + Math.cos(a) * l).toFixed(0)}" y2="${(y + Math.sin(a) * l).toFixed(0)}" stroke="#ffffff" stroke-opacity="${0.12 * strength}" stroke-width="1"/>`;
  }
  for (let k = 0; k < 4; k++) out += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() < 0.5 ? r() * h * 0.1 : h - r() * h * 0.1).toFixed(0)}" r="${(1.5 + r() * 3).toFixed(1)}" fill="#3a3a36" fill-opacity="${0.6 * strength}"/>`;
  return out;
}

/** The brand's mark, drawn in a box of size s at (x, y): simple shapes in its colours. */
function icon(b: Brand, x: number, y: number, s: number): string {
  const c = (v: number) => (v * s).toFixed(1);
  const g = (inner: string) => `<g transform="translate(${x} ${y})">${inner}</g>`;
  const { accent: A, ink: I, main: M } = b;
  switch (b.icon) {
    case "burger": return g(`<path d="M${c(0.1)} ${c(0.42)} Q${c(0.5)} ${c(0.02)} ${c(0.9)} ${c(0.42)} Z" fill="${A}"/><rect x="${c(0.08)} " y="${c(0.47)}" width="${c(0.84)}" height="${c(0.1)}" rx="${c(0.05)}" fill="#6b3416"/><path d="M${c(0.06)} ${c(0.6)} L${c(0.94)} ${c(0.6)} L${c(0.86)} ${c(0.66)} L${c(0.72)} ${c(0.62)} L${c(0.58)} ${c(0.67)} L${c(0.44)} ${c(0.62)} L${c(0.28)} ${c(0.67)} L${c(0.14)} ${c(0.62)} Z" fill="#7cc242"/><path d="M${c(0.1)} ${c(0.7)} L${c(0.9)} ${c(0.7)} Q${c(0.9)} ${c(0.88)} ${c(0.5)} ${c(0.88)} Q${c(0.1)} ${c(0.88)} ${c(0.1)} ${c(0.7)} Z" fill="${A}"/>`);
    case "flame": return g(`<path d="M${c(0.5)} ${c(0.02)} C${c(0.62)} ${c(0.25)} ${c(0.9)} ${c(0.38)} ${c(0.86)} ${c(0.66)} C${c(0.82)} ${c(0.9)} ${c(0.62)} ${c(0.98)} ${c(0.5)} ${c(0.98)} C${c(0.3)} ${c(0.98)} ${c(0.12)} ${c(0.86)} ${c(0.14)} ${c(0.62)} C${c(0.16)} ${c(0.42)} ${c(0.32)} ${c(0.36)} ${c(0.3)} ${c(0.18)} C${c(0.42)} ${c(0.26)} ${c(0.46)} ${c(0.16)} ${c(0.5)} ${c(0.02)} Z" fill="${A}"/><path d="M${c(0.5)} ${c(0.42)} C${c(0.58)} ${c(0.56)} ${c(0.72)} ${c(0.62)} ${c(0.68)} ${c(0.78)} C${c(0.64)} ${c(0.92)} ${c(0.36)} ${c(0.92)} ${c(0.32)} ${c(0.76)} C${c(0.3)} ${c(0.62)} ${c(0.44)} ${c(0.6)} ${c(0.5)} ${c(0.42)} Z" fill="#ffd34a"/>`);
    case "sub": return g(`<rect x="${c(0.04)}" y="${c(0.36)}" width="${c(0.92)}" height="${c(0.3)}" rx="${c(0.15)}" fill="#c98a3a"/><path d="M${c(0.08)} ${c(0.56)} L${c(0.92)} ${c(0.56)} L${c(0.92)} ${c(0.6)} L${c(0.08)} ${c(0.6)} Z" fill="${A}"/>${[0.22, 0.4, 0.58, 0.76].map((t) => `<path d="M${c(t)} ${c(0.4)} l${c(0.06)} ${c(0.08)}" stroke="#7a4a1a" stroke-width="${c(0.02)}"/>`).join("")}`);
    case "drumstick": return g(`<ellipse cx="${c(0.42)}" cy="${c(0.42)}" rx="${c(0.3)}" ry="${c(0.26)}" fill="#c76a14" transform="rotate(-35 ${c(0.42)} ${c(0.42)})"/><rect x="${c(0.58)}" y="${c(0.6)}" width="${c(0.1)}" height="${c(0.26)}" fill="#fff6e0" transform="rotate(-35 ${c(0.63)} ${c(0.73)})"/><circle cx="${c(0.8)}" cy="${c(0.82)}" r="${c(0.07)}" fill="#fff6e0"/><circle cx="${c(0.86)}" cy="${c(0.74)}" r="${c(0.07)}" fill="#fff6e0"/>`);
    case "slice": return g(`<path d="M${c(0.1)} ${c(0.12)} Q${c(0.5)} ${c(0.0)} ${c(0.9)} ${c(0.12)} L${c(0.5)} ${c(0.96)} Z" fill="#f2c14a"/><path d="M${c(0.1)} ${c(0.12)} Q${c(0.5)} ${c(0.0)} ${c(0.9)} ${c(0.12)} L${c(0.86)} ${c(0.2)} Q${c(0.5)} ${c(0.1)} ${c(0.14)} ${c(0.2)} Z" fill="#b8742a"/>${[[0.38, 0.32], [0.6, 0.36], [0.48, 0.56], [0.52, 0.78]].map(([px, py]) => `<circle cx="${c(px)}" cy="${c(py)}" r="${c(0.07)}" fill="${A}"/>`).join("")}`);
    case "wave": return g(`<circle cx="${c(0.5)}" cy="${c(0.5)}" r="${c(0.46)}" fill="${A}"/><path d="M${c(0.1)} ${c(0.62)} Q${c(0.3)} ${c(0.3)} ${c(0.52)} ${c(0.48)} Q${c(0.66)} ${c(0.6)} ${c(0.58)} ${c(0.36)} Q${c(0.8)} ${c(0.42)} ${c(0.9)} ${c(0.62)} L${c(0.9)} ${c(0.8)} L${c(0.1)} ${c(0.8)} Z" fill="${M}"/>`);
    case "lantern": return g(`<rect x="${c(0.46)}" y="${c(0.0)}" width="${c(0.08)}" height="${c(0.12)}" fill="${A}"/><ellipse cx="${c(0.5)}" cy="${c(0.5)}" rx="${c(0.38)}" ry="${c(0.34)}" fill="${A}"/>${[0.3, 0.5, 0.7].map((t) => `<path d="M${c(t)} ${c(0.18)} Q${c(t + (t - 0.5) * 0.5)} ${c(0.5)} ${c(t)} ${c(0.82)}" stroke="${M}" stroke-width="${c(0.03)}" fill="none"/>`).join("")}<rect x="${c(0.3)}" y="${c(0.12)}" width="${c(0.4)}" height="${c(0.08)}" rx="${c(0.03)}" fill="${I}"/><rect x="${c(0.3)}" y="${c(0.8)}" width="${c(0.4)}" height="${c(0.08)}" rx="${c(0.03)}" fill="${I}"/><path d="M${c(0.5)} ${c(0.88)} l0 ${c(0.1)}" stroke="${A}" stroke-width="${c(0.04)}"/>`);
    case "taco": return g(`<path d="M${c(0.04)} ${c(0.8)} A${c(0.46)} ${c(0.46)} 0 0 1 ${c(0.96)} ${c(0.8)} Z" fill="#f2c14a"/>${[0.2, 0.38, 0.56, 0.74].map((t) => `<circle cx="${c(t + 0.05)}" cy="${c(0.5 - Math.sin(t * Math.PI) * 0.08)}" r="${c(0.08)}" fill="${t < 0.4 ? "#7cc242" : A}"/>`).join("")}<path d="M${c(0.04)} ${c(0.8)} A${c(0.46)} ${c(0.46)} 0 0 1 ${c(0.96)} ${c(0.8)}" stroke="#c98a3a" stroke-width="${c(0.04)}" fill="none"/>`);
    case "snow": return g([0, 60, 120].map((a) => `<g transform="rotate(${a} ${c(0.5)} ${c(0.5)})"><path d="M${c(0.5)} ${c(0.04)} L${c(0.5)} ${c(0.96)}" stroke="${I}" stroke-width="${c(0.07)}" stroke-linecap="round"/><path d="M${c(0.38)} ${c(0.14)} L${c(0.5)} ${c(0.26)} L${c(0.62)} ${c(0.14)} M${c(0.38)} ${c(0.86)} L${c(0.5)} ${c(0.74)} L${c(0.62)} ${c(0.86)}" stroke="${I}" stroke-width="${c(0.05)}" fill="none" stroke-linecap="round"/></g>`).join(""));
    case "wheel": return g(`<circle cx="${c(0.5)}" cy="${c(0.5)}" r="${c(0.46)}" fill="${A}"/><circle cx="${c(0.5)}" cy="${c(0.5)}" r="${c(0.36)}" fill="#f6b21c"/>${Array.from({ length: 8 }, (_, k) => `<path d="M${c(0.5)} ${c(0.5)} L${c(0.5 + 0.36 * Math.cos((k * Math.PI) / 4))} ${c(0.5 + 0.36 * Math.sin((k * Math.PI) / 4))}" stroke="${A}" stroke-width="${c(0.05)}"/>`).join("")}${Array.from({ length: 8 }, (_, k) => `<circle cx="${c(0.5 + 0.24 * Math.cos((k + 0.5) * Math.PI / 4))}" cy="${c(0.5 + 0.24 * Math.sin((k + 0.5) * Math.PI / 4))}" r="${c(0.05)}" fill="#2a7a3a"/>`).join("")}<circle cx="${c(0.5)}" cy="${c(0.5)}" r="${c(0.09)}" fill="#1a3a8a"/>`);
    case "cup": return g(`<path d="M${c(0.16)} ${c(0.38)} L${c(0.76)} ${c(0.38)} L${c(0.7)} ${c(0.86)} Q${c(0.46)} ${c(0.94)} ${c(0.22)} ${c(0.86)} Z" fill="${I}"/><path d="M${c(0.74)} ${c(0.46)} Q${c(0.96)} ${c(0.46)} ${c(0.9)} ${c(0.62)} Q${c(0.84)} ${c(0.74)} ${c(0.71)} ${c(0.72)}" stroke="${I}" stroke-width="${c(0.06)}" fill="none"/>${[0.34, 0.46, 0.58].map((t) => `<path d="M${c(t)} ${c(0.3)} Q${c(t - 0.06)} ${c(0.2)} ${c(t)} ${c(0.12)}" stroke="${A}" stroke-width="${c(0.035)}" fill="none" stroke-linecap="round"/>`).join("")}`);
    case "palm": return g(`<circle cx="${c(0.5)}" cy="${c(0.5)}" r="${c(0.46)}" fill="${A}"/><path d="M${c(0.5)} ${c(0.9)} Q${c(0.54)} ${c(0.6)} ${c(0.5)} ${c(0.36)}" stroke="#5a3a1a" stroke-width="${c(0.06)}" fill="none"/>${[-70, -30, 10, 50, 90, 130].map((a) => `<path d="M${c(0.5)} ${c(0.36)} q${c(0.2 * Math.cos((a * Math.PI) / 180))} ${c(-0.2 + 0.12 * Math.sin((a * Math.PI) / 180))} ${c(0.34 * Math.cos((a * Math.PI) / 180))} ${c(0.02 + 0.22 * Math.sin(((a - 90) * Math.PI) / 360))}" stroke="#2f8a3a" stroke-width="${c(0.07)}" fill="none" stroke-linecap="round"/>`).join("")}`);
    case "sausage": return g(`<rect x="${c(0.04)}" y="${c(0.44)}" width="${c(0.92)}" height="${c(0.3)}" rx="${c(0.15)}" fill="#e8b45a"/><rect x="${c(0.0)}" y="${c(0.38)}" width="${c(1.0)}" height="${c(0.16)}" rx="${c(0.08)}" fill="#a8401e"/><path d="M${c(0.1)} ${c(0.44)} Q${c(0.2)} ${c(0.36)} ${c(0.3)} ${c(0.44)} T${c(0.5)} ${c(0.44)} T${c(0.7)} ${c(0.44)} T${c(0.9)} ${c(0.44)}" stroke="${M}" stroke-width="${c(0.04)}" fill="none"/>`);
    case "fries": return g(`${[0.22, 0.32, 0.42, 0.52, 0.62, 0.72].map((t, k) => `<rect x="${c(t)}" y="${c(0.06 + (k % 3) * 0.06)}" width="${c(0.07)}" height="${c(0.5)}" rx="${c(0.02)}" fill="${A}" transform="rotate(${(k - 2.5) * 5} ${c(t)} ${c(0.6)})"/>`).join("")}<path d="M${c(0.14)} ${c(0.42)} L${c(0.86)} ${c(0.42)} L${c(0.76)} ${c(0.96)} L${c(0.24)} ${c(0.96)} Z" fill="#d0281e"/>`);
    case "moon": return g(`<circle cx="${c(0.5)}" cy="${c(0.5)}" r="${c(0.44)}" fill="${A}"/><circle cx="${c(0.66)}" cy="${c(0.4)}" r="${c(0.38)}" fill="${M}"/>${[[0.78, 0.74], [0.86, 0.6], [0.7, 0.86]].map(([px, py]) => `<circle cx="${c(px)}" cy="${c(py)}" r="${c(0.03)}" fill="${I}"/>`).join("")}`);
    case "wheat": return g(`<path d="M${c(0.5)} ${c(0.98)} L${c(0.5)} ${c(0.1)}" stroke="${A}" stroke-width="${c(0.04)}"/>${[0.2, 0.34, 0.48, 0.62].map((t) => `<ellipse cx="${c(0.4)}" cy="${c(t)}" rx="${c(0.07)}" ry="${c(0.12)}" fill="${A}" transform="rotate(-30 ${c(0.4)} ${c(t)})"/><ellipse cx="${c(0.6)}" cy="${c(t)}" rx="${c(0.07)}" ry="${c(0.12)}" fill="${A}" transform="rotate(30 ${c(0.6)} ${c(t)})"/>`).join("")}<ellipse cx="${c(0.5)}" cy="${c(0.08)}" rx="${c(0.06)}" ry="${c(0.1)}" fill="${A}"/>`);
    case "cone": return g(`<path d="M${c(0.3)} ${c(0.5)} L${c(0.7)} ${c(0.5)} L${c(0.5)} ${c(0.98)} Z" fill="#d9a050"/><path d="M${c(0.26)} ${c(0.52)} Q${c(0.22)} ${c(0.36)} ${c(0.36)} ${c(0.32)} Q${c(0.36)} ${c(0.14)} ${c(0.52)} ${c(0.16)} Q${c(0.56)} ${c(0.02)} ${c(0.62)} ${c(0.16)} Q${c(0.8)} ${c(0.22)} ${c(0.72)} ${c(0.36)} Q${c(0.82)} ${c(0.48)} ${c(0.74)} ${c(0.52)} Z" fill="${A}"/>`);
    case "sun": return g(`${Array.from({ length: 12 }, (_, k) => `<path d="M${c(0.5)} ${c(0.5)} L${c(0.5 + 0.48 * Math.cos((k * Math.PI) / 6 - 0.13))} ${c(0.5 + 0.48 * Math.sin((k * Math.PI) / 6 - 0.13))} L${c(0.5 + 0.48 * Math.cos((k * Math.PI) / 6 + 0.13))} ${c(0.5 + 0.48 * Math.sin((k * Math.PI) / 6 + 0.13))} Z" fill="${A}"/>`).join("")}<circle cx="${c(0.5)}" cy="${c(0.5)}" r="${c(0.28)}" fill="${A}"/><circle cx="${c(0.5)}" cy="${c(0.5)}" r="${c(0.2)}" fill="${M}"/>`);
  }
}

/** The fascia band behind the sign: the brand's colour with its pattern, its full width (4.5 m over 1.25 m). */
export const FASCIA_PX: [number, number] = [1440, 360];
export function fasciaSvg(b: Brand): string {
  const [w, h] = FASCIA_PX;
  let p = `<rect width="${w}" height="${h}" fill="${b.main}"/>`;
  if (b.pattern === "stripes") p += `<rect y="${h - 70}" width="${w}" height="26" fill="${b.accent}"/><rect y="${h - 34}" width="${w}" height="12" fill="${b.accent}"/>`;
  if (b.pattern === "check") for (let x = 0; x < w; x += 40) for (const [y, o] of [[h - 80, 0], [h - 40, 40]] as const) if (((x + o) / 40) % 2 === 0) p += `<rect x="${x}" y="${y}" width="40" height="40" fill="${b.accent}"/>`;
  if (b.pattern === "waves") for (let k = 0; k < 3; k++) p += `<path d="M0 ${h - 20 - k * 26} ${Array.from({ length: 19 }, (_, i) => `Q${i * 80 + 40} ${h - 40 - k * 26} ${i * 80 + 80} ${h - 20 - k * 26}`).join(" ")}" stroke="${b.accent}" stroke-opacity="${0.8 - k * 0.25}" stroke-width="7" fill="none"/>`;
  if (b.pattern === "dots") for (let x = 30; x < w; x += 60) p += `<circle cx="${x}" cy="${h - 40}" r="14" fill="${b.accent}"/>`;
  if (b.pattern === "carreta") {
    // the painted oxcart's geometry (a Costa Rican folk motif): a border of triangles and diamonds in its colours
    for (let x = 0; x < w; x += 60) p += `<path d="M${x} ${h - 16} L${x + 30} ${h - 70} L${x + 60} ${h - 16} Z" fill="${b.accent}"/><path d="M${x + 30} ${h - 62} L${x + 42} ${h - 40} L${x + 30} ${h - 18} L${x + 18} ${h - 40} Z" fill="#f6b21c"/>`;
    p += `<rect y="${h - 16}" width="${w}" height="16" fill="#2a7a3a"/>`;
  }
  if (b.pattern === "plain") p += `<rect y="${h - 24}" width="${w}" height="8" fill="${b.accent}"/>`;
  return svg(w, h, p + grime(w, h, `${b.id}f`, 0.8), 0.75);
}

/** The sign: name, its line and the mark, on the lightbox's acrylic face (3.3 m over 0.8 m). */
export const SIGN_PX: [number, number] = [1320, 320];
export function signSvg(b: Brand): string {
  const [w, h] = SIGN_PX;
  const x = 310;
  // sized to fit: heavy capitals run about 0.7 of their size wide, the serif's a little more
  const size = Math.min(150, (w - x - 40) / (b.name.length * (b.type === "serif" ? 0.76 : 0.7)));
  let p = `<rect width="${w}" height="${h}" fill="${b.main}"/><rect x="10" y="10" width="${w - 20}" height="${h - 20}" fill="none" stroke="${b.accent}" stroke-width="6" rx="18"/>`;
  p += icon(b, 40, 40, 240);
  p += `<text x="${x}" y="${Math.round(h / 2 + size * 0.28)}" ${font(b)} font-size="${size.toFixed(0)}" fill="${b.ink}">${esc(b.name)}</text>`;
  p += `<text x="${x + 4}" y="${h - 34}" font-family="${SANS}" font-weight="700" font-size="34" letter-spacing="6" fill="${legible(b.main, b.accent, b.ink)}">${esc(b.tag)}</text>`;
  return svg(w, h, p + grime(w, h, `${b.id}s`, 0.6), 0.8);
}

/** The three menu boards, side by side in one picture (each 1.3 m over 0.84 m). */
export const MENU_PX: [number, number] = [1800, 388];
export function menuSvg(b: Brand): string {
  const [w, h] = MENU_PX;
  const pw = w / 3;
  const dark = parseInt(b.light.slice(1, 3), 16) < 120;
  const bg = b.light;
  const text = dark ? "#f4efe4" : "#221c16";
  // prices in the brand's colour where it shows on the board, else its accent, else the text's
  const priceInk = [dark ? b.accent : b.main, b.accent, text].find((c) => Math.abs(lum(c) - lum(bg)) > 0.35) ?? text;
  let p = "";
  b.menu.forEach(([head, items], k) => {
    const x0 = k * pw;
    p += `<rect x="${x0}" width="${pw}" height="${h}" fill="${bg}"/>`;
    p += `<rect x="${x0}" width="${pw}" height="62" fill="${b.main}"/><rect x="${x0}" y="62" width="${pw}" height="6" fill="${b.accent}"/>`;
    p += `<text x="${x0 + pw / 2}" y="46" text-anchor="middle" ${font(b)} font-size="38" fill="${b.ink}">${esc(head)}</text>`;
    items.forEach(([name, n], i) => {
      const y = 112 + i * 68;
      // a picture of the dish: a plate with something on it, in the brand's colours
      p += `<circle cx="${x0 + 52}" cy="${y - 10}" r="26" fill="${dark ? "#3a3530" : "#e7dfcf"}"/><ellipse cx="${x0 + 52}" cy="${y - 12}" rx="17" ry="12" fill="${[b.accent, "#c98a3a", "#7cc242", b.main][(i + k) % 4]}"/>`;
      p += `<text x="${x0 + 92}" y="${y}" font-family="${SANS}" font-weight="700" font-size="27" fill="${text}">${esc(name)}</text>`;
      p += `<text x="${x0 + pw - 24}" y="${y}" text-anchor="end" font-family="${SANS}" font-weight="900" font-size="30" fill="${priceInk}">${price(n)}</text>`;
      p += `<line x1="${x0 + 92}" y1="${y + 16}" x2="${x0 + pw - 24}" y2="${y + 16}" stroke="${text}" stroke-opacity="0.15" stroke-width="2"/>`;
    });
    p += `<rect x="${x0}" width="${pw}" height="${h}" fill="none" stroke="#000" stroke-opacity="0.5" stroke-width="6"/>`;
  });
  return svg(w, h, p + grime(w, h, `${b.id}m`, 0.7), 0.75);
}

/** The graphic on the front counter (4.3 m over 0.82 m). */
export const COUNTER_PX: [number, number] = [1600, 306];
export function counterSvg(b: Brand): string {
  const [w, h] = COUNTER_PX;
  let p = `<rect width="${w}" height="${h}" fill="${b.main}"/>`;
  p += `<path d="M0 ${h * 0.72} Q${w * 0.5} ${h * 0.5} ${w} ${h * 0.72} L${w} ${h} L0 ${h} Z" fill="${b.accent}" fill-opacity="0.9"/>`;
  p += icon(b, w * 0.5 - 520, 50, 150);
  p += `<text x="${w * 0.5 - 340}" y="${h * 0.48}" ${font(b)} font-size="86" fill="${b.ink}">${esc(b.slogan)}</text>`;
  p += `<text x="${w - 40}" y="${h - 30}" text-anchor="end" font-family="${SANS}" font-weight="800" font-size="30" letter-spacing="5" fill="${legible(b.accent, b.main, b.ink, "#1b1b1b")}">${esc(b.name)}</text>`;
  return svg(w, h, p + grime(w, h, `${b.id}c`, 1), 0.7);
}

/** The vacant unit's fascia: bare primer where a sign hung, its ghost outline, and the holes its bolts left. */
export function vacantFasciaSvg(): string {
  const [w, h] = FASCIA_PX;
  let p = `<rect width="${w}" height="${h}" fill="#bdb6a8"/>`;
  p += `<rect x="${(w - 1060) / 2}" y="70" width="1060" height="257" fill="#cfc9bc" rx="14"/><rect x="${(w - 1060) / 2}" y="70" width="1060" height="257" fill="none" stroke="#7d7568" stroke-opacity="0.5" stroke-width="5" rx="14"/>`;
  for (const [x, y] of [[200, 82], [1240, 82], [200, 315], [1240, 315], [720, 82], [720, 315]]) p += `<circle cx="${x}" cy="${y}" r="5" fill="#2a2620"/><circle cx="${x + 3}" cy="${y + 9}" r="3" fill="#6e5a3a" fill-opacity="0.6"/>`;
  return svg(w, h, p + grime(w, h, "vacantf", 1));
}

/** The paper taped to the vacant unit's shutter (A3, portrait). */
export const PAPER_PX: [number, number] = [594, 840];
export function vacantPaperSvg(): string {
  const [w, h] = PAPER_PX;
  let p = `<rect width="${w}" height="${h}" fill="#f2efe6"/>`;
  p += `<text x="${w / 2}" y="190" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="128" fill="#c4231c">SE</text>`;
  p += `<text x="${w / 2}" y="330" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="112" fill="#c4231c" textLength="${w - 70}" lengthAdjust="spacingAndGlyphs">ALQUILA</text>`;
  p += `<rect x="60" y="380" width="${w - 120}" height="6" fill="#1b1b1b"/>`;
  p += `<text x="${w / 2}" y="470" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="44" fill="#1b1b1b">LOCAL COMERCIAL</text>`;
  p += `<text x="${w / 2}" y="540" text-anchor="middle" font-family="${SANS}" font-weight="500" font-size="34" fill="#1b1b1b">Información en la</text>`;
  p += `<text x="${w / 2}" y="590" text-anchor="middle" font-family="${SANS}" font-weight="500" font-size="34" fill="#1b1b1b">Administración</text>`;
  p += `<text x="${w / 2}" y="640" text-anchor="middle" font-family="${SANS}" font-weight="500" font-size="34" fill="#1b1b1b">del centro comercial</text>`;
  // tape at the corners, yellowed, and the sun's fade
  for (const [x, y, a] of [[10, 0, -20], [w - 120, 0, 18], [10, h - 40, 15], [w - 120, h - 40, -15]]) p += `<rect x="${x}" y="${y}" width="110" height="36" fill="#e8d9a0" fill-opacity="0.75" transform="rotate(${a} ${x + 55} ${y + 18})"/>`;
  return svg(w, h, p + grime(w, h, "vacantp", 1));
}

// ---- the walk-in sub shop's prints (scripts/kit/pieces.mts, walkin_*) ----------------------------------------------

const subBrand = () => BRANDS.find((b) => b.id === "submarino")!;
/** A sub, drawn from the side: the bread, a frill of lettuce, tomato, cheese and meat, the top with its cuts. */
const subArt = (x: number, y: number, w: number) => {
  const h = w * 0.3;
  return `<rect x="${x}" y="${y + h * 0.45}" width="${w}" height="${h * 0.5}" rx="${h * 0.25}" fill="#d49a4e"/>` +
    `<path d="M${x + w * 0.03} ${y + h * 0.5} ${Array.from({ length: 14 }, (_, k) => `Q${x + w * (0.03 + (k + 0.5) * 0.067)} ${y + h * (k % 2 ? 0.62 : 0.36)} ${x + w * (0.03 + (k + 1) * 0.067)} ${y + h * 0.5}`).join(" ")}" stroke="#6db33f" stroke-width="${h * 0.12}" fill="none"/>` +
    Array.from({ length: 5 }, (_, k) => `<ellipse cx="${x + w * (0.14 + k * 0.18)}" cy="${y + h * 0.47}" rx="${w * 0.07}" ry="${h * 0.08}" fill="#d0281e"/>`).join("") +
    `<rect x="${x + w * 0.05}" y="${y + h * 0.36}" width="${w * 0.9}" height="${h * 0.08}" fill="#f2c230"/><rect x="${x + w * 0.04}" y="${y + h * 0.27}" width="${w * 0.92}" height="${h * 0.1}" rx="${h * 0.04}" fill="#c9786a"/>` +
    `<path d="M${x} ${y + h * 0.3} Q${x + w * 0.5} ${y - h * 0.25} ${x + w} ${y + h * 0.3} Z" fill="#e0a85c"/>` +
    Array.from({ length: 4 }, (_, k) => `<path d="M${x + w * (0.2 + k * 0.18)} ${y + h * 0.05} l${w * 0.08} ${-h * 0.06}" stroke="#f4d39a" stroke-width="${h * 0.04}" stroke-linecap="round"/>`).join("");
};

/** The soda tower's front panel: six flavours (none of them a real brand), the shop's strip at its foot. */
export const SODA_PX: [number, number] = [600, 360];
export function sodaSvg(): string {
  const [w, h] = SODA_PX;
  const b = subBrand();
  let p = `<rect width="${w}" height="${h}" fill="#15171c"/><text x="${w / 2}" y="54" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="46" letter-spacing="8" fill="#f4f1ea">REFRESCOS</text>`;
  const flavours: [string, string][] = [["COLA", "#5a1d12"], ["NARANJA", "#f07a1a"], ["UVA", "#6a2d98"], ["LIMÓN", "#9fc43a"], ["GINGER", "#d9b44a"], ["TÉ FRÍO", "#8a4b1e"]];
  flavours.forEach(([name, c], k) => {
    const x = 20 + k * 95;
    p += `<rect x="${x}" y="80" width="85" height="200" rx="10" fill="${c}"/><circle cx="${x + 42}" cy="150" r="26" fill="#ffffff" fill-opacity="0.25"/><circle cx="${x + 34}" cy="140" r="8" fill="#ffffff" fill-opacity="0.5"/>`;
    p += `<text x="${x + 42}" y="262" text-anchor="middle" font-family="${SANS}" font-weight="800" font-size="${name.length > 6 ? 15 : 18}" fill="#ffffff">${esc(name)}</text>`;
  });
  p += `<rect y="${h - 62}" width="${w}" height="62" fill="${b.main}"/><text x="${w / 2}" y="${h - 22}" text-anchor="middle" font-family="${SANS}" font-weight="800" font-size="30" letter-spacing="4" fill="${b.accent}">HIELO · RELLENO GRATIS</text>`;
  return svg(w, h, p + grime(w, h, "soda", 0.9), 0.8);
}

/** The shop's promotional posters, in snap frames on its walls (portrait, 600 x 850). */
export const PROMO_PX: [number, number] = [600, 850];
export const PROMOS: Record<string, () => string> = {
  // a new sub
  nuevo: () => {
    const [w, h] = PROMO_PX;
    const b = subBrand();
    let p = `<rect width="${w}" height="${h}" fill="${b.main}"/><circle cx="${w / 2}" cy="430" r="250" fill="${b.accent}" fill-opacity="0.18"/>`;
    p += `<rect x="40" y="40" width="210" height="70" rx="12" fill="#d0281e"/><text x="145" y="90" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="44" fill="#ffffff">¡NUEVO!</text>`;
    p += `<text x="${w / 2}" y="210" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="70" fill="${b.ink}">POLLO BBQ</text><text x="${w / 2}" y="262" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="26" letter-spacing="2" fill="${b.accent}">AHUMADO, CON CEBOLLA CRUJIENTE</text>`;
    p += subArt(60, 360, 480);
    p += `<text x="${w / 2}" y="640" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="34" fill="${b.ink}">15 cm</text><text x="${w / 2}" y="730" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="96" fill="${b.accent}">₡3.450</text>`;
    p += `<text x="${w / 2}" y="810" text-anchor="middle" font-family="${SANS}" font-weight="600" font-size="20" fill="${b.ink}" fill-opacity="0.7">Por tiempo limitado. Imagen de referencia.</text>`;
    return svg(w, h, p + grime(w, h, "promo1", 1), 0.75);
  },
  // the sub of the day, a week of them
  del_dia: () => {
    const [w, h] = PROMO_PX;
    const b = subBrand();
    let p = `<rect width="${w}" height="${h}" fill="#fdf6e3"/><rect width="${w}" height="170" fill="${b.accent}"/>`;
    p += `<text x="${w / 2}" y="80" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="58" fill="${b.main}">EL SUB</text><text x="${w / 2}" y="145" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="58" fill="${b.main}">DEL DÍA</text>`;
    const week: [string, string][] = [["LUNES", "Jamón y queso"], ["MARTES", "Atún"], ["MIÉRCOLES", "Albóndigas"], ["JUEVES", "Pollo teriyaki"], ["VIERNES", "El Submarino"], ["SÁBADO", "Pavo"], ["DOMINGO", "Vegetariano"]];
    week.forEach(([d, s], k) => {
      const y = 230 + k * 76;
      p += `<text x="50" y="${y}" font-family="${SANS}" font-weight="900" font-size="30" fill="${b.main}">${d}</text><text x="${w - 50}" y="${y}" text-anchor="end" font-family="${SANS}" font-weight="600" font-size="30" fill="#2a2a2a">${esc(s)}</text><line x1="50" y1="${y + 20}" x2="${w - 50}" y2="${y + 20}" stroke="${b.main}" stroke-opacity="0.2" stroke-width="2"/>`;
    });
    p += `<rect y="${h - 110}" width="${w}" height="110" fill="${b.main}"/><text x="${w / 2}" y="${h - 42}" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="54" fill="${b.accent}">15 cm ₡2.450</text>`;
    return svg(w, h, p + grime(w, h, "promo2", 1), 0.75);
  },
  // the combo
  combo: () => {
    const [w, h] = PROMO_PX;
    const b = subBrand();
    let p = `<rect width="${w}" height="${h}" fill="${b.accent}"/><path d="M0 560 Q300 470 600 560 L600 850 L0 850 Z" fill="${b.main}"/>`;
    p += `<text x="${w / 2}" y="120" text-anchor="middle" font-family="${SANS}" font-weight="900" font-style="italic" font-size="80" fill="${b.main}">¡HACELO</text><text x="${w / 2}" y="210" text-anchor="middle" font-family="${SANS}" font-weight="900" font-style="italic" font-size="96" fill="#ffffff">COMBO!</text>`;
    p += subArt(40, 300, 330);
    p += `<path d="M420 280 L520 280 L505 470 L435 470 Z" fill="#d0281e"/><rect x="415" y="262" width="110" height="22" rx="6" fill="#f4f1ea"/><path d="M470 262 L490 200" stroke="#f4f1ea" stroke-width="8"/>`; // a cup with its straw
    p += `${Array.from({ length: 6 }, (_, k) => `<rect x="${345 + k * 11}" y="${370 + (k % 2) * 14}" width="8" height="90" fill="#f2c230"/>`).join("")}<path d="M330 420 L420 420 L405 520 L345 520 Z" fill="#c4231c"/>`; // the fries in their box
    p += `<text x="${w / 2}" y="640" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="34" fill="${b.ink}">papas + refresco</text><text x="${w / 2}" y="750" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="104" fill="${b.accent}">+₡1.650</text>`;
    return svg(w, h, p + grime(w, h, "promo3", 1), 0.75);
  },
  // the bread, baked here
  pan: () => {
    const [w, h] = PROMO_PX;
    const b = subBrand();
    let p = `<rect width="${w}" height="${h}" fill="#3a2316"/><circle cx="${w / 2}" cy="400" r="230" fill="#f4a259" fill-opacity="0.15"/>`;
    for (let k = 0; k < 4; k++) p += `<rect x="${90 + (k % 2) * 30}" y="${270 + k * 70}" width="${420 - (k % 2) * 60}" height="56" rx="28" fill="${k % 2 ? "#c98a3a" : "#e0a85c"}"/>${Array.from({ length: 4 }, (_, j) => `<path d="M${150 + j * 80 + (k % 2) * 20} ${282 + k * 70} l40 30" stroke="#f4d39a" stroke-width="6" stroke-linecap="round"/>`).join("")}`;
    p += `<text x="${w / 2}" y="140" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-weight="700" font-size="62" fill="#fdf6e3">Pan horneado</text><text x="${w / 2}" y="200" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-weight="700" font-size="44" fill="${b.accent}">aquí, todos los días</text>`;
    p += `<text x="${w / 2}" y="660" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="30" letter-spacing="3" fill="#fdf6e3">BLANCO · INTEGRAL · ORÉGANO</text><text x="${w / 2}" y="710" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="30" letter-spacing="3" fill="#fdf6e3">QUESO · AJO</text>`;
    p += `<text x="${w / 2}" y="800" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="40" letter-spacing="6" fill="${b.accent}">EL SUBMARINO</text>`;
    return svg(w, h, p + grime(w, h, "promo4", 1), 0.75);
  },
};
