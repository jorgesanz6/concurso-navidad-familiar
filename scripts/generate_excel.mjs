import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { culturaQuestions } from './data/cultura.mjs';
import { deportesQuestions } from './data/deportes.mjs';
import { geografiaQuestions } from './data/geografia.mjs';
import { historiaQuestions } from './data/historia.mjs';
import { cienciasQuestions } from './data/ciencias.mjs';
import { pasapalabraQuestions } from './data/pasapalabra.mjs';
import { imageQuestions } from './data/imagenes_questions.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(rootDir, 'data');
const imagesDir = path.join(dataDir, 'imagenes');
const manifestPath = path.join(__dirname, 'data', 'downloaded_images.json');

fs.mkdirSync(dataDir, { recursive: true });

const REQUIRED_TRIVIAL_FIELDS = [
  'categoria',
  'pregunta_es',
  'opcion_a_es',
  'opcion_b_es',
  'opcion_c_es',
  'opcion_d_es',
  'pregunta_en',
  'opcion_a_en',
  'opcion_b_en',
  'opcion_c_en',
  'opcion_d_en',
  'pregunta_pt',
  'opcion_a_pt',
  'opcion_b_pt',
  'opcion_c_pt',
  'opcion_d_pt',
  'correcta',
];

const REQUIRED_PASAPALABRA_FIELDS = [
  'ronda_jugador',
  'letra',
  'categoria',
  'pista_es',
  'respuesta_es',
  'pista_en',
  'respuesta_en',
  'pista_pt',
  'respuesta_pt',
];

const CATEGORIES = ['Cultura', 'Deportes', 'Geografía', 'Historia', 'Ciencias'];
const VOWELS = ['A', 'E', 'I', 'O', 'U'];

function stripAccentsUpper(str) {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

const manifest = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  : {};

const allTrivial = [
  ...culturaQuestions.map((q) => ({ ...q, imagen: '' })),
  ...deportesQuestions.map((q) => ({ ...q, imagen: '' })),
  ...geografiaQuestions.map((q) => ({ ...q, imagen: '' })),
  ...historiaQuestions.map((q) => ({ ...q, imagen: '' })),
  ...cienciasQuestions.map((q) => ({ ...q, imagen: '' })),
  ...imageQuestions.map((q) => {
    const { wikiSlug, ...rest } = q;
    return { ...rest, imagen: manifest[wikiSlug] || '' };
  }),
];

const errors = [];
const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
const byCategoryImages = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
const seenQuestions = new Set();

allTrivial.forEach((q, idx) => {
  for (const field of REQUIRED_TRIVIAL_FIELDS) {
    if (!q[field] || String(q[field]).trim() === '') {
      errors.push(`Trivial row ${idx + 1}: missing field ${field}`);
    }
  }
  if (!CATEGORIES.includes(q.categoria)) {
    errors.push(`Trivial row ${idx + 1}: invalid category ${q.categoria}`);
  } else {
    byCategory[q.categoria] += 1;
    if (q.imagen) byCategoryImages[q.categoria] += 1;
  }
  if (q.imagen && !fs.existsSync(path.join(imagesDir, q.imagen))) {
    errors.push(`Trivial row ${idx + 1}: missing image file ${q.imagen}`);
  }
  if (!['A', 'B', 'C', 'D'].includes(q.correcta)) {
    errors.push(`Trivial row ${idx + 1}: invalid correcta ${q.correcta}`);
  }
  const key = stripAccentsUpper(q.pregunta_es);
  if (seenQuestions.has(key)) {
    errors.push(`Trivial row ${idx + 1}: duplicate question detected`);
  }
  seenQuestions.add(key);
});

for (const cat of CATEGORIES) {
  if (byCategory[cat] !== 100) {
    errors.push(`Category ${cat} has ${byCategory[cat]} questions, expected 100`);
  }
  if (byCategoryImages[cat] !== 15) {
    errors.push(`Category ${cat} has ${byCategoryImages[cat]} image questions, expected 15`);
  }
}

if (pasapalabraQuestions.length !== 100) {
  errors.push(`Pasapalabra has ${pasapalabraQuestions.length} questions, expected 100`);
}

const TOTAL_PASA_ROUNDS = 20;
const roundStats = Object.fromEntries(
  Array.from({ length: TOTAL_PASA_ROUNDS }, (_, i) => [i + 1, { vowels: new Set(), cats: new Set() }])
);
const seenPasaAnswers = new Set();

pasapalabraQuestions.forEach((p, idx) => {
  for (const field of REQUIRED_PASAPALABRA_FIELDS) {
    if (p[field] === undefined || p[field] === null || String(p[field]).trim() === '') {
      errors.push(`Pasapalabra row ${idx + 1}: missing field ${field}`);
    }
  }
  const letter = stripAccentsUpper(p.letra);
  if (!VOWELS.includes(letter)) {
    errors.push(`Pasapalabra row ${idx + 1}: invalid vowel ${p.letra}`);
  }
  if (!CATEGORIES.includes(p.categoria)) {
    errors.push(`Pasapalabra row ${idx + 1}: invalid category ${p.categoria}`);
  }
  for (const lang of ['es', 'en', 'pt']) {
    const ansFirst = stripAccentsUpper(p[`respuesta_${lang}`]).charAt(0);
    if (ansFirst !== letter) {
      errors.push(`Pasapalabra row ${idx + 1} (${lang}): answer does not start with ${letter}`);
    }
  }
  const ansKey = stripAccentsUpper(p.respuesta_es);
  if (seenPasaAnswers.has(ansKey)) {
    errors.push(`Pasapalabra row ${idx + 1}: duplicate answer detected`);
  }
  seenPasaAnswers.add(ansKey);

  if (roundStats[p.ronda_jugador]) {
    roundStats[p.ronda_jugador].vowels.add(letter);
    roundStats[p.ronda_jugador].cats.add(p.categoria);
  } else {
    errors.push(`Pasapalabra row ${idx + 1}: invalid ronda_jugador ${p.ronda_jugador}`);
  }
});

for (let r = 1; r <= TOTAL_PASA_ROUNDS; r++) {
  if (roundStats[r].vowels.size !== 5) {
    errors.push(`Pasapalabra round ${r} has ${roundStats[r].vowels.size} vowels, expected 5`);
  }
  if (roundStats[r].cats.size !== 5) {
    errors.push(`Pasapalabra round ${r} has ${roundStats[r].cats.size} categories, expected 5`);
  }
}

if (errors.length > 0) {
  console.error('Validation errors:');
  errors.forEach((e) => console.error(' -', e));
  process.exit(1);
}

// Build main workbook
const trivialRows = allTrivial.map((q, i) => ({
  id: i + 1,
  ...q,
}));

const pasapalabraRows = pasapalabraQuestions.map((p, i) => ({
  id: i + 1,
  ...p,
}));

const wb = XLSX.utils.book_new();
const wsTrivial = XLSX.utils.json_to_sheet(trivialRows);
const wsPasa = XLSX.utils.json_to_sheet(pasapalabraRows);
XLSX.utils.book_append_sheet(wb, wsTrivial, 'Trivial');
XLSX.utils.book_append_sheet(wb, wsPasa, 'Pasapalabra');
XLSX.writeFile(wb, path.join(dataDir, 'preguntas_navidad_blanco.xlsx'));

// Build template workbook with 2 generic example rows
const tplWb = XLSX.utils.book_new();
const tplTrivial = [
  {
    id: 1,
    categoria: 'Cultura',
    pregunta_es: 'Ejemplo: ¿Cuál es la capital de Francia?',
    opcion_a_es: 'Madrid',
    opcion_b_es: 'París',
    opcion_c_es: 'Roma',
    opcion_d_es: 'Lisboa',
    pregunta_en: 'Example: What is the capital of France?',
    opcion_a_en: 'Madrid',
    opcion_b_en: 'Paris',
    opcion_c_en: 'Rome',
    opcion_d_en: 'Lisbon',
    pregunta_pt: 'Exemplo: Qual é a capital da França?',
    opcion_a_pt: 'Madri',
    opcion_b_pt: 'Paris',
    opcion_c_pt: 'Roma',
    opcion_d_pt: 'Lisboa',
    correcta: 'B',
    imagen: '',
  },
];
const tplPasa = [
  {
    id: 1,
    ronda_jugador: 1,
    letra: 'A',
    categoria: 'Geografía',
    pista_es: 'Con la A: Continente donde se encuentra el Polo Sur.',
    respuesta_es: 'Antártida',
    pista_en: 'Starts with A: Continent where the South Pole is located.',
    respuesta_en: 'Antarctica',
    pista_pt: 'Com a A: Continente onde fica o Polo Sul.',
    respuesta_pt: 'Antártida',
  },
];
XLSX.utils.book_append_sheet(tplWb, XLSX.utils.json_to_sheet(tplTrivial), 'Trivial');
XLSX.utils.book_append_sheet(tplWb, XLSX.utils.json_to_sheet(tplPasa), 'Pasapalabra');
XLSX.writeFile(tplWb, path.join(dataDir, 'plantilla_preguntas.xlsx'));

console.log('Validation passed!');
console.log('Trivial total:', allTrivial.length, byCategory);
console.log('Trivial with images:', Object.values(byCategoryImages).reduce((a, b) => a + b, 0), byCategoryImages);
console.log('Pasapalabra total:', pasapalabraQuestions.length);
