// Catálogo de PRODUCTOS REALES de Mercadona para cada ingrediente (actualización 1.0.1).
// Se carga antes que la aplicación y sustituye el envase y el precio genéricos de cada alimento por el producto real.
//
// Fuente: precios de la tienda online de Mercadona recogidos por comparadores públicos (RadarSuper, PrecioCesta,
// FACUA, Cestio, Findit…), consultados entre septiembre y el 27-nov-2026. Mercadona no publica una API oficial,
// así que los precios pueden variar según el código postal y cambian con frecuencia. Corrígelos en Más → Precios.
//
// Campos: n = nombre del producto · g = gramos por unidad de compra · price = € por unidad de compra
//         url = ficha en tienda.mercadona.es (solo si se ha comprobado) · v = formato y precio comprobados
//         loose = se vende a peso (g = tramo de compra y price = precio de ese tramo) · d = fecha del dato
import { FOODS } from './foods.js';

const P = (n, g, price, o = {}) => ({ n, g, price, v: true, d: 'nov-2026', ...o });
const kg = (n, perKg, step, o = {}) => P(n, step, +(perKg * step / 1000).toFixed(3), { loose: true, ...o });
const U = (n, g, price, o = {}) => P(n, g, price, { v: false, d: 'sin dato', ...o }); // sin verificar: pendiente de confirmar
const T = 'https://tienda.mercadona.es/product/';

export const PRODUCTS = {
  // Frutas y verduras
  patata: P('Patatas (malla 3 kg)', 3000, 4.65),
  boniato: kg('Batata', 2.55, 500),
  cebolla: P('Cebollas (malla 1 kg)', 1000, 1.50),
  ajo: U('Ajos (malla)', 100, 1.2),
  zanahoria: P('Zanahorias (bolsa 1 kg)', 1000, 1.20),
  calabacin: kg('Calabacín verde', 1.90, 500, { url: T + '69338/calabacin-verde-pieza' }),
  calabaza: kg('Calabaza cacahuete cortada a trozos', 3.50, 500, { d: 'oct-2026' }),
  brocoli: kg('Brócoli', 2.00, 500),
  coliflor: kg('Coliflor', 2.05, 500),
  espinacas: P('Espinacas cortadas y lavadas (300 g)', 300, 1.30, { url: T + '69730/espinacas-cortadas-paquete', d: 'oct-2026' }),
  judias_verdes: P('Judía verde plana (350 g)', 350, 2.00, { d: 'oct-2026' }),
  champinon: P('Champiñones laminados limpios (320 g)', 320, 2.11, { url: T + '69519/champinon-laminado-limpio-bandeja' }),
  pimiento: kg('Pimiento rojo', 2.90, 500),
  puerro: P('Puerros (450 g)', 450, 2.16, { d: 'oct-2026' }),
  tomate: kg('Tomate pera', 2.30, 500),
  lechuga: P('Lechuga iceberg (1 ud)', 400, 0.90),
  pepino: kg('Pepino', 1.85, 500),
  guisantes: P('Guisante fino Hacendado ultracongelado (1 kg)', 1000, 1.55),
  limon: P('Limones (bolsa 1 kg)', 1000, 2.20),
  // Fruta
  manzana: kg('Manzanas Golden', 1.80, 1000),
  platano: kg('Banana', 1.55, 1000),
  naranja: P('Naranjas (malla 3 kg)', 3000, 4.65),
  mandarina: P('Mandarinas (malla 2 kg)', 2000, 3.50),
  pera: kg('Peras Conferencia', 2.30, 1000),
  kiwi: kg('Kiwis verdes', 4.55, 500),
  fresas: U('Fresas (bandeja)', 500, 2.5),
  melocoton: U('Melocotón amarillo', 1000, 2.6, { loose: true }),
  uvas: U('Uva blanca sin semillas', 500, 2.8, { loose: true }),
  melon: U('Melón piel de sapo', 1500, 3.3, { loose: true }),
  // Carne y pescado
  pollo_pechuga: P('Filetes pechuga de pollo (bandeja 520 g)', 520, 4.00, { url: T + '2787/filetes-pechuga-pollo-bandeja' }),
  pollo_muslo: P('Contramuslos de pollo sin piel (bandeja 790 g)', 790, 3.32, { url: T + '2777/contramuslos-pollo-sin-piel-bandeja', d: 'sep-2026' }),
  pollo_picado: P('Preparado de carne picada de pollo (500 g)', 500, 3.95, { url: T + '35774/preparado-carne-picada-pollo-bandeja' }),
  ternera_estofar: U('Ternera para guisar (bandeja)', 500, 6.5),
  cerdo_lomo: P('Filetes de lomo de cerdo cabeza (650 g)', 650, 4.10, { d: 'sep-2026' }),
  merluza: U('Filetes de merluza del Cabo sin piel Hacendado ultracongelados', 400, 5.5, { url: T + '62228/filetes-merluza-cabo-sin-piel-hacendado-ultracongelados-paquete' }),
  salmon: U('Lomos de salmón sin piel Hacendado congelados (2 ud, 250 g)', 250, 5.5),
  bacalao: P('Filetes de bacalao MareDeus ultracongelado, en su punto de sal (370 g)', 370, 7.40, { url: T + '24016/filetes-bacalao-maredeus-ultracongelado-punto-sal-paquete' }),
  // Huevos y lácteos
  huevo: P('Huevos medianos M (12 ud)', 660, 2.85, { url: T + '31505/huevos-medianos-m-paquete' }),
  leche: P('Leche entera Hacendado (1 L)', 1000, 1.15),
  queso_rallado: U('Queso rallado 4 quesos Hacendado', 200, 2.0, { url: T + '21581/queso-rallado-4-quesos-hacendado-paquete' }),
  queso_fresco: P('Queso fresco Burgos natural Hacendado (250 g)', 250, 1.15),
  yogur: U('Yogur natural Hacendado (pack 6)', 750, 1.5, { url: T + '22313/yogur-natural-hacendado-pack-6' }),
  // Despensa
  aceite: P('Aceite de oliva virgen extra Hacendado (1 L)', 900, 4.10),
  arroz: P('Arroz redondo Hacendado (1 kg)', 1000, 1.15, { url: T + '5044/arroz-redondo-hacendado-paquete' }),
  pasta: P('Macarrón Hacendado (500 g)', 500, 0.85),
  cuscus: P('Cous cous mediano Hacendado (1 kg)', 1000, 1.95),
  lentejas: P('Lenteja pardina Hacendado (1 kg)', 1000, 1.85, { url: T + '5330/lenteja-pardina-hacendado-categoria-extra-paquete' }),
  garbanzos_secos: U('Garbanzo pedrosillano Hacendado (1 kg)', 1000, 1.90),
  garbanzos_bote: P('Garbanzo cocido Hacendado (tarro 570 g, 400 g escurridos)', 400, 0.75, { url: T + '26039/garbanzo-cocido-hacendado-tarro' }),
  alubias_bote: U('Alubia cocida blanca Hacendado (tarro 570 g, 400 g escurridos)', 400, 0.47, { d: 'dato antiguo' }),
  tomate_triturado: P('Tomate triturado Hacendado (bote 800 g)', 800, 1.00),
  atun_lata: P('Atún claro al natural Hacendado (pack 360 g)', 360, 4.20, { url: T + '18018/atun-claro-natural-hacendado' }),
  caldo: U('Caldo de verduras Hacendado (brik 1 L)', 1000, 1.0, { url: T + '7032/caldo-verduras-hacendado-brick' }),
  harina: U('Harina de trigo (1 kg)', 1000, 1.0),
  pan_rallado: U('Pan rallado (500 g)', 500, 1.2),
  // Panadería
  pan: U('Barra de pan', 400, 0.6),
  masa_pizza: P('Masa fresca pizza Hacendado (560 g)', 560, 2.20, { url: T + '13985/masa-fresca-pizza-hacendado' }),
};

const fmtStep = g => g >= 1000 ? `${g / 1000} kg` : `${g} g`;
let applied = 0;
for (const [id, p] of Object.entries(PRODUCTS)) {
  const f = FOODS[id];
  if (!f) { console.warn('products.js: ingrediente desconocido', id); continue; }
  const label = p.n + (p.loose ? ` (a peso, ${fmtStep(p.g)})` : '') + (p.v ? '' : ' ⚠ por confirmar');
  f.prod = p; f.pack = { g: p.g, label }; f.price = p.price; applied++;
}
export const PRODUCTS_APPLIED = applied;
