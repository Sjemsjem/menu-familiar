// Tabla de alimentos: nutrición por 100 g (valores orientativos de tablas de composición),
// formato de envase "producto tipo" de Mercadona y precio ESTIMADO editable por la familia.
import { PRODUCTS } from './products.js';
export const SECTIONS = ['Frutas y verduras', 'Carnicería', 'Pescadería', 'Huevos y lácteos', 'Despensa', 'Panadería', 'Congelados'];
const FV = 'Frutas y verduras', CA = 'Carnicería', PE = 'Pescadería', HL = 'Huevos y lácteos', DE = 'Despensa', PA = 'Panadería', CO = 'Congelados';
const A = [1,2,3,4,5,6,7,8,9,10,11,12];
const M = (a, b) => { const r = []; for (let m = a; ; m = m % 12 + 1) { r.push(m); if (m === b) break; } return r; };
// F(id, nombre, emoji, sección, grupo, kcal, prot, grasa, hidr, fibra, hierro(mg), calcio(mg), gramos envase, etiqueta envase, precio €, opciones)
const F = (id, name, emoji, sect, grp, k, p, f, c, fib, fe, ca, packG, packLabel, price, o = {}) =>
  ({ id, name, emoji, sect, grp, per100: { k, p, f, c, fib, fe, ca }, pack: { g: packG, label: packLabel }, price, ...o });
export const FOODS_LIST = [
  // Verduras y hortalizas
  F('patata','Patata','🥔',FV,'tuberculo',77,2,.1,17,2.2,.8,12,3000,'Patatas (malla 3 kg)',3.5,{season:A}),
  F('boniato','Boniato','🍠',FV,'tuberculo',86,1.6,.1,20,3,.6,30,1000,'Boniato (aprox. 1 kg)',2.2,{season:[9,10,11,12,1,2,3]}),
  F('cebolla','Cebolla','🧅',FV,'verdura',40,1.1,.1,9,1.7,.2,23,1000,'Cebolla (malla 1 kg)',1.3,{season:A}),
  F('ajo','Ajo','🧄',FV,'verdura',149,6.4,.5,33,2.1,1.7,181,100,'Ajos (malla)',1.2,{season:A}),
  F('zanahoria','Zanahoria','🥕',FV,'verdura',41,.9,.2,10,2.8,.3,33,1000,'Zanahorias (bolsa 1 kg)',1.2,{season:A}),
  F('calabacin','Calabacín','🥒',FV,'verdura',17,1.2,.3,3,1,.4,16,500,'Calabacín (aprox. 500 g)',1.2,{season:M(5,10)}),
  F('calabaza','Calabaza','🎃',FV,'verdura',26,1,.1,6.5,.5,.8,21,500,'Calabaza (porción 500 g)',1.4,{season:M(9,1)}),
  F('brocoli','Brócoli','🥦',FV,'verdura',34,2.8,.4,7,2.6,.7,47,500,'Brócoli (aprox. 500 g)',1.8,{season:M(10,4)}),
  F('coliflor','Coliflor','🥦',FV,'verdura',25,1.9,.3,5,2,.4,22,800,'Coliflor (unidad)',2.0,{season:M(10,3)}),
  F('espinacas','Espinacas','🥬',FV,'verdura',23,2.9,.4,3.6,2.2,2.7,99,300,'Espinacas frescas (bolsa 300 g)',1.5,{season:M(10,5)}),
  F('judias_verdes','Judías verdes','🫛',FV,'verdura',31,1.8,.2,7,2.7,1,37,500,'Judías verdes (bandeja 500 g)',2.0,{season:M(5,10)}),
  F('champinon','Champiñón','🍄',FV,'verdura',22,3.1,.3,3.3,1,.5,3,500,'Champiñón laminado (500 g)',2.2,{season:A}),
  F('pimiento','Pimiento','🫑',FV,'verdura',31,1,.3,6,2.1,.4,7,500,'Pimientos (aprox. 500 g)',2.2,{season:M(6,10)}),
  F('puerro','Puerro','🥬',FV,'verdura',61,1.5,.3,14,1.8,2.1,59,500,'Puerros (manojo)',1.5,{season:M(9,4)}),
  F('tomate','Tomate','🍅',FV,'verdura',18,.9,.2,3.9,1.2,.3,10,1000,'Tomate (aprox. 1 kg)',2.4,{season:M(6,10)}),
  F('lechuga','Lechuga','🥬',FV,'verdura',15,1.4,.2,2.9,1.3,.9,36,300,'Lechuga (unidad)',.9,{season:A}),
  F('pepino','Pepino','🥒',FV,'verdura',15,.7,.1,3.6,.5,.3,16,300,'Pepino (unidad)',.8,{season:M(5,9)}),
  F('guisantes','Guisantes (congelados)','🟢',CO,'verdura',81,5.4,.4,14,5.1,1.5,25,450,'Guisantes congelados (450 g)',1.6,{season:A}),
  F('limon','Limón','🍋',FV,'fruta',29,1.1,.3,9,2.8,.6,26,500,'Limones (malla)',1.3,{season:A,staple:true}),
  // Fruta
  F('manzana','Manzana','🍎',FV,'fruta',52,.3,.2,14,2.4,.1,6,1000,'Manzanas (bolsa 1 kg)',2.2,{season:M(9,4),unitG:180}),
  F('platano','Plátano','🍌',FV,'fruta',89,1.1,.3,23,2.6,.3,5,1000,'Plátanos (aprox. 1 kg)',2.0,{season:A,unitG:120}),
  F('naranja','Naranja','🍊',FV,'fruta',47,.9,.1,12,2.4,.1,40,2000,'Naranjas (malla 2 kg)',2.5,{season:M(11,4),unitG:200}),
  F('mandarina','Mandarina','🍊',FV,'fruta',53,.8,.3,13,1.8,.1,37,1000,'Mandarinas (malla 1 kg)',2.0,{season:M(10,2),unitG:90}),
  F('pera','Pera','🍐',FV,'fruta',57,.4,.1,15,3.1,.2,9,1000,'Peras (aprox. 1 kg)',2.4,{season:M(8,1),unitG:180}),
  F('kiwi','Kiwi','🥝',FV,'fruta',61,1.1,.5,15,3,.3,34,500,'Kiwis (bandeja)',2.0,{season:M(11,4),unitG:90}),
  F('fresas','Fresas','🍓',FV,'fruta',32,.7,.3,7.7,2,.4,16,500,'Fresas (bandeja 500 g)',2.5,{season:M(3,6)}),
  F('melocoton','Melocotón','🍑',FV,'fruta',39,.9,.3,10,1.5,.3,6,1000,'Melocotones (aprox. 1 kg)',2.6,{season:M(6,9),unitG:150}),
  F('uvas','Uvas','🍇',FV,'fruta',69,.7,.2,18,.9,.4,10,500,'Uvas sin pepitas (bandeja)',2.5,{season:M(8,10)}),
  F('melon','Melón','🍈',FV,'fruta',34,.8,.2,8,.9,.2,9,1500,'Melón (pieza)',2.5,{season:M(6,9)}),
  F('fruta','Fruta de temporada','🍎',FV,'fruta',52,.3,.2,14,2.4,.1,6,1000,'Fruta de temporada',2.2,{season:A,virtual:true}),
  // Carne
  F('pollo_pechuga','Pechuga de pollo','🍗',CA,'carne',110,23,1.5,0,0,.4,5,500,'Pechuga de pollo (bandeja 500 g)',4.2),
  F('pollo_muslo','Contramuslo de pollo','🍗',CA,'carne',140,19,7,0,0,.9,10,700,'Contramuslos de pollo (bandeja)',3.9),
  F('pollo_picado','Pollo picado','🍗',CA,'carne',150,19,8,0,0,.9,10,400,'Carne picada de pollo (400 g)',3.4),
  F('ternera_estofar','Ternera para estofar','🥩',CA,'carne',140,21,6,0,0,2.2,10,500,'Ternera para guisar (500 g)',6.5),
  F('cerdo_lomo','Lomo de cerdo','🥩',CA,'carne',145,21,6.5,0,0,.7,5,500,'Lomo de cerdo fileteado (500 g)',4.5),
  // Pescado
  F('merluza','Merluza','🐟',PE,'pescado',71,16.5,.9,0,0,.6,15,400,'Filetes de merluza (400 g)',5.5),
  F('salmon','Salmón','🐟',PE,'pescado',208,20,13,0,0,.3,10,300,'Lomos de salmón (300 g)',5.5),
  F('bacalao','Bacalao desalado','🐟',PE,'pescado',82,18,.7,0,0,.4,10,400,'Bacalao desalado (400 g)',6.0),
  // Huevos y lácteos
  F('huevo','Huevo','🥚',HL,'huevo',143,12.6,9.9,.7,0,1.8,56,660,'Huevos (docena)',2.8,{unitG:55}),
  F('leche','Leche entera','🥛',HL,'lacteo',63,3.2,3.6,4.7,0,.05,120,1000,'Leche entera (1 L)',1.0),
  F('queso_rallado','Queso rallado','🧀',HL,'lacteo',320,24,25,1,0,.3,800,200,'Queso rallado (200 g)',2.0),
  F('queso_fresco','Queso fresco','🧀',HL,'lacteo',175,13,12,3,0,.2,200,250,'Queso fresco (250 g)',2.2),
  F('yogur','Yogur natural','🥣',HL,'lacteo',61,3.5,3.3,4.7,0,.1,120,500,'Yogures naturales (pack 4)',1.5),
  // Despensa
  F('aceite','Aceite de oliva','🫒',DE,'grasa',884,0,100,0,0,.4,1,900,'Aceite de oliva (1 L)',9.0,{staple:true}),
  F('arroz','Arroz','🍚',DE,'cereal',350,7,.7,78,1.3,.8,10,1000,'Arroz (1 kg)',1.5),
  F('pasta','Pasta','🍝',DE,'cereal',355,12.5,1.5,72,3,1.3,22,500,'Pasta (paquete 500 g)',1.1),
  F('cuscus','Cuscús','🍲',DE,'cereal',360,12,1.5,73,2.5,1,25,500,'Cuscús (500 g)',1.6),
  F('lentejas','Lentejas secas','🫘',DE,'legumbre',340,24,1.4,54,11,7,56,1000,'Lentejas pardinas (1 kg)',2.2),
  F('garbanzos_secos','Garbanzos secos','🫘',DE,'legumbre',360,20,5,55,15,6,105,1000,'Garbanzos secos (1 kg)',2.4),
  F('garbanzos_bote','Garbanzos cocidos','🫘',DE,'legumbre',125,8,2.6,16,5,2.5,50,400,'Garbanzos cocidos (bote, 400 g escurridos)',1.0),
  F('alubias_bote','Alubias cocidas','🫘',DE,'legumbre',100,7,.5,14,5,2,60,400,'Alubias cocidas (bote, 400 g escurridas)',1.0),
  F('tomate_triturado','Tomate triturado','🍅',DE,'verdura',24,1.3,.2,4.2,1.5,.9,18,800,'Tomate triturado (brik 800 g)',1.1),
  F('atun_lata','Atún al natural','🥫',DE,'pescado',110,25,1,0,0,1,10,156,'Atún al natural (pack 3 latas, 156 g)',3.0),
  F('caldo','Caldo (casero o brik)','🍲',DE,'otros',5,.3,.1,.7,0,0,5,1000,'Caldo de verduras (brik 1 L)',1.0),
  F('harina','Harina de trigo','🌾',DE,'cereal',350,10,1,73,3,1,15,1000,'Harina de trigo (1 kg)',1.0,{staple:true}),
  F('pan_rallado','Pan rallado','🍞',DE,'cereal',360,12,3,72,3,2,60,500,'Pan rallado (500 g)',1.2),
  // Panadería
  F('pan','Pan','🥖',PA,'cereal',265,9,3,50,3,2,20,400,'Barra de pan (400 g)',.6),
  F('masa_pizza','Masa de pizza','🍕',PA,'cereal',270,8,4,50,2.5,2,20,400,'Masa de pizza fresca (aprox. 400 g)',1.6),
  // Solo para el cálculo nutricional del menú escolar (no se compran)
  F('croquetas','Croquetas','🧆','','otros',220,7,13,18,1,.6,60,0,'',0,{school:true}),
  F('empanado','Pescado/pollo empanado','🍤','','otros',200,12,10,15,1,.6,20,0,'',0,{school:true}),
  F('salchicha','Salchicha','🌭','','otros',270,12,24,2,0,1,15,0,'',0,{school:true}),
  F('jamon_cocido','Jamón cocido','🥓','','carne',110,17,4,1,0,.8,10,0,'',0,{school:true}),
  F('flan','Flan / natillas','🍮','','lacteo',118,3.5,3.3,19,0,.2,100,0,'',0,{school:true}),
  F('verdura_mix','Verdura variada','🥗','','verdura',35,2.5,.3,6,2.5,.8,40,0,'',0,{school:true}),
];
export const FOODS = Object.fromEntries(FOODS_LIST.map(f => [f.id, f]));
// Producto real de Mercadona: sustituye el envase y el precio genéricos
for (const f of FOODS_LIST) { const pr = PRODUCTS[f.id]; if (pr) { f.prod = pr; f.pack = { g: pr.g, label: pr.n }; f.price = pr.price; } }
export const FRUIT_ORDER = ['mandarina','naranja','manzana','pera','kiwi','fresas','melocoton','uvas','melon','platano'];
export const inSeason = (id, month) => { const f = FOODS[id]; return !f?.season || f.season.length === 12 || f.season.includes(month); };
export const isSeasonal = id => { const f = FOODS[id]; return !!f?.season && f.season.length < 12; };
export function seasonalFruits(month, n = 3) {
  const inS = FRUIT_ORDER.filter(id => id !== 'platano' && inSeason(id, month)).slice(0, n);
  return inS.length >= 2 ? inS : [...inS, 'platano', 'manzana'].filter((v, i, a) => a.indexOf(v) === i).slice(0, Math.max(2, inS.length + 1));
}
// Enlace de búsqueda del producto (siempre funciona; Mercadona exige elegir código postal en su web)
export const mercadonaSearch = name => 'https://www.google.com/search?q=' + encodeURIComponent('site:tienda.mercadona.es ' + name);
