import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(rootDir, 'data');
const imagesDir = path.join(dataDir, 'imagenes');

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(imagesDir, { recursive: true });

// Create 3 harmless demo SVGs for spoiler-free visual question testing
fs.writeFileSync(
  path.join(imagesDir, 'demo_cultura.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" rx="16" fill="#1e1b4b"/><circle cx="160" cy="85" r="44" fill="#fbbf24"/><rect x="95" y="140" width="130" height="24" rx="8" fill="#a855f7"/><text x="160" y="157" font-family="sans-serif" font-size="14" font-weight="bold" fill="#fff" text-anchor="middle">DEMO CULTURA</text></svg>`
);
fs.writeFileSync(
  path.join(imagesDir, 'demo_geografia.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" rx="16" fill="#0c4a6e"/><polygon points="50,165 130,55 210,165" fill="#16a34a"/><polygon points="130,165 200,75 270,165" fill="#22c55e"/><circle cx="255" cy="48" r="22" fill="#fde047"/><text x="160" y="185" font-family="sans-serif" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">DEMO GEOGRAFIA</text></svg>`
);
fs.writeFileSync(
  path.join(imagesDir, 'demo_ciencias.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" rx="16" fill="#064e3b"/><circle cx="160" cy="95" r="18" fill="#38bdf8"/><ellipse cx="160" cy="95" rx="75" ry="26" fill="none" stroke="#fbbf24" stroke-width="3" transform="rotate(25 160 95)"/><ellipse cx="160" cy="95" rx="75" ry="26" fill="none" stroke="#34d399" stroke-width="3" transform="rotate(-25 160 95)"/><text x="160" y="182" font-family="sans-serif" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">DEMO CIENCIAS</text></svg>`
);
fs.writeFileSync(
  path.join(imagesDir, 'demo_deportes.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" rx="16" fill="#7c2d12"/><circle cx="160" cy="95" r="46" fill="#f8f5ee" stroke="#111827" stroke-width="4"/><polygon points="160,65 178,80 171,102 149,102 142,80" fill="#111827"/><text x="160" y="178" font-family="sans-serif" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">DEMO DEPORTES</text></svg>`
);
fs.writeFileSync(
  path.join(imagesDir, 'demo_historia.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" rx="16" fill="#422006"/><rect x="70" y="140" width="180" height="16" fill="#d4af37"/><rect x="90" y="75" width="16" height="65" fill="#ecd06f"/><rect x="152" y="75" width="16" height="65" fill="#ecd06f"/><rect x="214" y="75" width="16" height="65" fill="#ecd06f"/><polygon points="60,75 160,30 260,75" fill="#d4af37"/><text x="160" y="182" font-family="sans-serif" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">DEMO HISTORIA</text></svg>`
);

const DEMO_IMAGES = {
  'Cultura-1': 'demo_cultura.svg',
  'Deportes-1': 'demo_deportes.svg',
  'Geografía-1': 'demo_geografia.svg',
  'Historia-1': 'demo_historia.svg',
  'Ciencias-1': 'demo_ciencias.svg',
};

const CATEGORIES = ['Cultura', 'Deportes', 'Geografía', 'Historia', 'Ciencias'];
const OPTIONS = ['A', 'B', 'C', 'D'];

const demoTrivial = [];
let id = 1;
for (const cat of CATEGORIES) {
  for (let i = 1; i <= 3; i++) {
    const correcta = OPTIONS[(id - 1) % 4];
    demoTrivial.push({
      id,
      categoria: cat,
      pregunta_es: `[PRUEBA] ${cat} #${i}: Pregunta de prueba para verificar el concurso (la correcta es ${correcta}).`,
      opcion_a_es: `Opción A de prueba`,
      opcion_b_es: `Opción B de prueba`,
      opcion_c_es: `Opción C de prueba`,
      opcion_d_es: `Opción D de prueba`,
      pregunta_en: `[DEMO] ${cat} #${i}: Test question to try the quiz (correct is ${correcta}).`,
      opcion_a_en: `Test option A`,
      opcion_b_en: `Test option B`,
      opcion_c_en: `Test option C`,
      opcion_d_en: `Test option D`,
      pregunta_pt: `[TESTE] ${cat} #${i}: Pergunta de teste para experimentar o jogo (a correta é ${correcta}).`,
      opcion_a_pt: `Opção A de teste`,
      opcion_b_pt: `Opção B de teste`,
      opcion_c_pt: `Opção C de teste`,
      opcion_d_pt: `Opção D de teste`,
      correcta,
      imagen: DEMO_IMAGES[`${cat}-${i}`] || '',
    });
    id += 1;
  }
}

const demoPasapalabra = [
  // Ronda 1
  {
    id: 1, ronda_jugador: 1, letra: 'A', categoria: 'Cultura',
    pista_es: '[PRUEBA] Con la A: Color blanco o ser vivo como un perro o gato.', respuesta_es: 'Animal',
    pista_en: '[DEMO] Starts with A: Living creature such as a dog or cat.', respuesta_en: 'Animal',
    pista_pt: '[TESTE] Com a A: Ser vivo como um cachorro ou gato.', respuesta_pt: 'Animal',
  },
  {
    id: 2, ronda_jugador: 1, letra: 'E', categoria: 'Deportes',
    pista_es: '[PRUEBA] Con la E: Mamífero terrestre muy grande con trompa.', respuesta_es: 'Elefante',
    pista_en: '[DEMO] Starts with E: Very large land mammal with a trunk.', respuesta_en: 'Elephant',
    pista_pt: '[TESTE] Com a E: Mamífero terrestre muito grande com tromba.', respuesta_pt: 'Elefante',
  },
  {
    id: 3, ronda_jugador: 1, letra: 'I', categoria: 'Geografía',
    pista_es: '[PRUEBA] Con la I: Pensamiento o concepto que surge en la mente.', respuesta_es: 'Idea',
    pista_en: '[DEMO] Starts with I: A thought or suggestion in the mind.', respuesta_en: 'Idea',
    pista_pt: '[TESTE] Com a I: Pensamento ou conceito que surge na mente.', respuesta_pt: 'Ideia',
  },
  {
    id: 4, ronda_jugador: 1, letra: 'O', categoria: 'Historia',
    pista_es: '[PRUEBA] Con la O: Gran masa de agua salada que cubre la mayor parte de la Tierra.', respuesta_es: 'Océano',
    pista_en: '[DEMO] Starts with O: Huge body of salt water covering most of Earth.', respuesta_en: 'Ocean',
    pista_pt: '[TESTE] Com a O: Grande massa de água salgada que cobre a maior parte da Terra.', respuesta_pt: 'Oceano',
  },
  {
    id: 5, ronda_jugador: 1, letra: 'U', categoria: 'Ciencias',
    pista_es: '[PRUEBA] Con la U: Todo lo que existe en el espacio y el tiempo.', respuesta_es: 'Universo',
    pista_en: '[DEMO] Starts with U: Everything that exists in space and time.', respuesta_en: 'Universe',
    pista_pt: '[TESTE] Com a U: Tudo o que existe no espaço e no tempo.', respuesta_pt: 'Universo',
  },
  // Ronda 2
  {
    id: 6, ronda_jugador: 2, letra: 'A', categoria: 'Deportes',
    pista_es: '[PRUEBA] Con la A: Vehículo que vuela por el cielo con alas.', respuesta_es: 'Avión',
    pista_en: '[DEMO] Starts with A: Powered flying vehicle with wings.', respuesta_en: 'Airplane',
    pista_pt: '[TESTE] Com a A: Veículo que voa pelo céu com asas.', respuesta_pt: 'Avião',
  },
  {
    id: 7, ronda_jugador: 2, letra: 'E', categoria: 'Historia',
    pista_es: '[PRUEBA] Con la E: Cuerpo celeste que brilla con luz propia en el cielo nocturno.', respuesta_es: 'Estrella',
    pista_en: '[DEMO] Starts with E: Luminous celestial body (ejemplo de prueba: Star / Estrella / Estrela).', respuesta_en: 'Eclipses',
    pista_pt: '[TESTE] Com a E: Fenômeno astronômico quando um astro encobre outro.', respuesta_pt: 'Eclipse',
  },
  {
    id: 8, ronda_jugador: 2, letra: 'I', categoria: 'Cultura',
    pista_es: '[PRUEBA] Con la I: Porción de tierra rodeada de agua por todas partes.', respuesta_es: 'Isla',
    pista_en: '[DEMO] Starts with I: Piece of land surrounded by water.', respuesta_en: 'Island',
    pista_pt: '[TESTE] Com a I: Porção de terra cercada de água por todos os lados.', respuesta_pt: 'Ilha',
  },
  {
    id: 9, ronda_jugador: 2, letra: 'O', categoria: 'Ciencias',
    pista_es: '[PRUEBA] Con la O: Metal precioso de color amarillo brillante.', respuesta_es: 'Oro',
    pista_en: '[DEMO] Starts with O: Elemento de prueba (Orange / Oro / Ouro).', respuesta_en: 'Orange',
    pista_pt: '[TESTE] Com a O: Metal precioso de cor amarela brilhante.', respuesta_pt: 'Ouro',
  },
  {
    id: 10, ronda_jugador: 2, letra: 'U', categoria: 'Geografía',
    pista_es: '[PRUEBA] Con la U: Fruta pequeña de color morado o verde que crece en racimos.', respuesta_es: 'Uva',
    pista_en: '[DEMO] Starts with U: Objeto para protegerse de la lluvia (Umbrella).', respuesta_en: 'Umbrella',
    pista_pt: '[TESTE] Com a U: Fruta pequena que cresce em cachos.', respuesta_pt: 'Uva',
  },
  // Ronda 3
  {
    id: 11, ronda_jugador: 3, letra: 'A', categoria: 'Geografía',
    pista_es: '[PRUEBA] Con la A: Líquido transparente esencial para la vida (H2O).', respuesta_es: 'Agua',
    pista_en: '[DEMO] Starts with A: Invisible gas mixture we breathe.', respuesta_en: 'Air',
    pista_pt: '[TESTE] Com a A: Líquido transparente essencial para a vida (H2O).', respuesta_pt: 'Água',
  },
  {
    id: 12, ronda_jugador: 3, letra: 'E', categoria: 'Ciencias',
    pista_es: '[PRUEBA] Con la E: Capacidad de realizar un trabajo o producir movimiento.', respuesta_es: 'Energía',
    pista_en: '[DEMO] Starts with E: Capacity to do work or produce motion.', respuesta_en: 'Energy',
    pista_pt: '[TESTE] Com a E: Capacidade de realizar trabalho ou produzir movimento.', respuesta_pt: 'Energia',
  },
  {
    id: 13, ronda_jugador: 3, letra: 'I', categoria: 'Historia',
    pista_es: '[PRUEBA] Con la I: Estación más fría del año (Navidad en el hemisferio norte).', respuesta_es: 'Invierno',
    pista_en: '[DEMO] Starts with I: Frozen solid water.', respuesta_en: 'Ice',
    pista_pt: '[TESTE] Com a I: Estação mais fria do ano no hemisfério norte.', respuesta_pt: 'Inverno',
  },
  {
    id: 14, ronda_jugador: 3, letra: 'O', categoria: 'Cultura',
    pista_es: '[PRUEBA] Con la O: Número que va después del siete y antes del nueve.', respuesta_es: 'Ocho',
    pista_en: '[DEMO] Starts with O: Number between zero and two.', respuesta_en: 'One',
    pista_pt: '[TESTE] Com a O: Número que vem depois do sete e antes do nove.', respuesta_pt: 'Oito',
  },
  {
    id: 15, ronda_jugador: 3, letra: 'U', categoria: 'Deportes',
    pista_es: '[PRUEBA] Con la U: Vestimenta igual que llevan los jugadores de un mismo equipo.', respuesta_es: 'Uniforme',
    pista_en: '[DEMO] Starts with U: Matching outfit worn by players on the same team.', respuesta_en: 'Uniform',
    pista_pt: '[TESTE] Com a U: Vestimenta igual usada pelos jogadores de uma mesma equipe.', respuesta_pt: 'Uniforme',
  },
];

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(demoTrivial), 'Trivial');
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(demoPasapalabra), 'Pasapalabra');
const outPath = path.join(dataDir, 'preguntas_prueba_demo.xlsx');
XLSX.writeFile(wb, outPath);

console.log('Demo Excel created:', {
  totalTrivial: demoTrivial.length,
  totalPasapalabra: demoPasapalabra.length,
});
