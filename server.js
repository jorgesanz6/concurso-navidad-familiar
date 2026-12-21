import express from 'express';
import multer from 'multer';
import XLSX from 'xlsx';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
const imagesDir = path.join(dataDir, 'imagenes');
const soundsDir = path.join(dataDir, 'sonidos');
const distDir = path.join(__dirname, 'dist');
fs.mkdirSync(imagesDir, { recursive: true });
fs.mkdirSync(soundsDir, { recursive: true });
const isDemoMode = process.argv.includes('--demo');
const defaultExcelPath = path.join(
  dataDir,
  isDemoMode ? 'preguntas_prueba_demo.xlsx' : 'preguntas_navidad_blanco.xlsx'
);
const templateExcelPath = path.join(dataDir, 'plantilla_preguntas.xlsx');
const stateFilePath = path.join(dataDir, isDemoMode ? 'game-state-demo.json' : 'game-state.json');

const CATEGORIES = ['Cultura', 'Deportes', 'Geografía', 'Historia', 'Ciencias'];

function createInitialGameState() {
  return {
    phase: 'lobby',
    familyName: 'Familia Blanco',
    tvLangMode: 'ALL',
    muted: false,
    teams: [
      { id: 'team-1', name: 'Equipo A', participants: [], score: 0, stats: { correct: 0, wrong: 0, reboundsWon: 0, currentStreak: 0, bestStreak: 0 } },
      { id: 'team-2', name: 'Equipo B', participants: [], score: 0, stats: { correct: 0, wrong: 0, reboundsWon: 0, currentStreak: 0, bestStreak: 0 } },
    ],
    usedQuestionIds: [],
    wheelSpinning: false,
    wheelTargetCategory: null,
    trivialWinnerTeamId: null,
    halftimeReached: false,
    halftimeActive: false,
    halftimeRemaining: 300,
    halftimeRunning: false,
    testMode: false,
    rulesOpen: false,
    rulesLang: 'PT',
    currentRound: 0,
    playedTrivialByRound: {},
    playedPasaSetsByRound: {},
    audioTestTick: 0,
    timeUpTick: 0,
    youtubeMusicUrl: 'https://www.youtube.com/watch?v=ajPqWxOIjaI&t=230s',
    youtubeHalftimeUrl: 'https://www.youtube.com/watch?v=oPV4hTdpuB4',
    youtubeMusicVolume: 35,
    assignedTeamId: null,
    coinFlipActive: false,
    coinFlipFlipping: false,
    coinFlipWinnerTeamId: null,
    coinFlipTick: 0,
    trivial: {
      activeQuestion: null,
      stage: 'idle',
      activeTeamId: null,
      attemptedTeamIds: [],
      selectedOption: null,
      tensionUntil: null,
      timerTotal: 30,
      timerRemaining: 30,
      timerRunning: false,
      timerUpdatedAt: Date.now(),
      lastPointsDelta: null,
      lastMessage: null,
      buzzResults: [],
      buzzTick: 0,
    },
    pasapalabra: {
      stage: 'cover',
      countdownValue: 3,
      winningTeamId: null,
      players: [],
      activePlayerIndex: 0,
      activeVowelIndex: 0,
      timerRemaining: 60,
      timerRunning: false,
      timerUpdatedAt: Date.now(),
    },
  };
}

let questionBank = { trivial: [], pasapalabra: [] };
let gameState = createInitialGameState();
if (fs.existsSync(stateFilePath)) {
  try {
    const saved = JSON.parse(fs.readFileSync(stateFilePath, 'utf8'));
    if (saved && typeof saved === 'object') {
      const base = createInitialGameState();
      gameState = {
        ...base,
        ...saved,
        wheelSpinning: false,
        coinFlipActive: false,
        coinFlipFlipping: false,
        rulesOpen: false,
        halftimeRunning: false,
        trivial: { ...base.trivial, ...(saved.trivial || {}), timerRunning: false },
        pasapalabra: { ...base.pasapalabra, ...(saved.pasapalabra || {}), timerRunning: false },
      };
      console.log('Estado previo restaurado desde:', path.basename(stateFilePath));
    }
  } catch (err) {
    console.warn('No se pudo restaurar el estado guardado:', err.message);
  }
}
const sseClients = new Set();
let buzzerOpenedAt = null;
let firstBuzzAt = null;

function getLocalLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      const lower = name.toLowerCase();
      const isVirtual =
        lower.includes('vethernet') ||
        lower.includes('wsl') ||
        lower.includes('hyper-v') ||
        lower.includes('virtual') ||
        lower.includes('vmware') ||
        lower.includes('vbox') ||
        lower.includes('docker') ||
        lower.includes('tailscale') ||
        lower.includes('zerotier');
      const isWifiOrEth =
        lower.includes('wi-fi') ||
        lower.includes('wifi') ||
        lower.includes('wlan') ||
        lower.includes('ethernet');
      let score = 10;
      if (isVirtual) score -= 20;
      if (isWifiOrEth) score += 10;
      if (addr.address.startsWith('192.168.')) score += 5;
      candidates.push({ address: addr.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address || 'localhost';
}

function parseWorkbook(wb) {
  const trivialSheet = wb.Sheets['Trivial'];
  const pasaSheet = wb.Sheets['Pasapalabra'];
  if (!trivialSheet) {
    throw new Error('El archivo Excel debe contener una hoja llamada "Trivial".');
  }

  const rawTrivial = XLSX.utils.sheet_to_json(trivialSheet, { defval: '' });
  const trivial = rawTrivial
    .filter((row) => String(row.pregunta_es || '').trim() !== '')
    .map((row, idx) => ({
      id: Number(row.id) || idx + 1,
      categoria: String(row.categoria || 'Cultura').trim(),
      pregunta_es: String(row.pregunta_es || '').trim(),
      opcion_a_es: String(row.opcion_a_es || '').trim(),
      opcion_b_es: String(row.opcion_b_es || '').trim(),
      opcion_c_es: String(row.opcion_c_es || '').trim(),
      opcion_d_es: String(row.opcion_d_es || '').trim(),
      pregunta_en: String(row.pregunta_en || row.pregunta_es || '').trim(),
      opcion_a_en: String(row.opcion_a_en || row.opcion_a_es || '').trim(),
      opcion_b_en: String(row.opcion_b_en || row.opcion_b_es || '').trim(),
      opcion_c_en: String(row.opcion_c_en || row.opcion_c_es || '').trim(),
      opcion_d_en: String(row.opcion_d_en || row.opcion_d_es || '').trim(),
      pregunta_pt: String(row.pregunta_pt || row.pregunta_es || '').trim(),
      opcion_a_pt: String(row.opcion_a_pt || row.opcion_a_es || '').trim(),
      opcion_b_pt: String(row.opcion_b_pt || row.opcion_b_es || '').trim(),
      opcion_c_pt: String(row.opcion_c_pt || row.opcion_c_es || '').trim(),
      opcion_d_pt: String(row.opcion_d_pt || row.opcion_d_es || '').trim(),
      correcta: String(row.correcta || 'A').trim().toUpperCase(),
      imagen: String(row.imagen || '').trim(),
    }));

  if (trivial.length === 0) {
    throw new Error('La hoja "Trivial" no contiene preguntas válidas.');
  }

  let pasapalabra = [];
  if (pasaSheet) {
    const rawPasa = XLSX.utils.sheet_to_json(pasaSheet, { defval: '' });
    pasapalabra = rawPasa
      .filter((row) => String(row.pista_es || '').trim() !== '')
      .map((row, idx) => ({
        id: Number(row.id) || idx + 1,
        ronda_jugador: Number(row.ronda_jugador) || Math.floor(idx / 5) + 1,
        letra: String(row.letra || 'A').trim().toUpperCase(),
        categoria: String(row.categoria || 'Cultura').trim(),
        pista_es: String(row.pista_es || '').trim(),
        respuesta_es: String(row.respuesta_es || '').trim(),
        pista_en: String(row.pista_en || row.pista_es || '').trim(),
        respuesta_en: String(row.respuesta_en || row.respuesta_es || '').trim(),
        pista_pt: String(row.pista_pt || row.pista_es || '').trim(),
        respuesta_pt: String(row.respuesta_pt || row.respuesta_es || '').trim(),
      }));
  }

  return { trivial, pasapalabra };
}

function getBankSummary() {
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  for (const q of questionBank.trivial) {
    if (byCategory[q.categoria] !== undefined) {
      byCategory[q.categoria] += 1;
    } else {
      byCategory[q.categoria] = (byCategory[q.categoria] || 0) + 1;
    }
  }
  return {
    totalTrivial: questionBank.trivial.length,
    byCategory,
    totalPasapalabra: questionBank.pasapalabra.length,
    totalWithImages: questionBank.trivial.filter((q) => Boolean(q.imagen)).length,
  };
}

function broadcast(payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    res.write(data);
  }
}

// Auto-load default Excel on startup
if (fs.existsSync(defaultExcelPath)) {
  try {
    const wb = XLSX.readFile(defaultExcelPath);
    questionBank = parseWorkbook(wb);
    console.log(
      isDemoMode ? 'MODO PRUEBA (Demo - sin spoilers) cargado:' : 'Banco de preguntas cargado:',
      getBankSummary()
    );
  } catch (err) {
    console.error('Error al cargar el Excel inicial:', err.message);
  }
} else {
  console.warn('No se encontró el archivo Excel inicial en:', defaultExcelPath);
}

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(express.json({ limit: '5mb' }));
app.use('/api/images', express.static(imagesDir));
app.use('/api/sounds', express.static(soundsDir));

const SOUND_KEYS = [
  'ambiente',
  'ruleta',
  'categoria',
  'pulsador',
  'tension',
  'acierto',
  'fallo',
  'rebote',
  'tiempo_agotado',
  'victoria',
  'descanso',
];

app.get('/api/sounds-manifest', (_req, res) => {
  const manifest = {};
  try {
    const files = fs.readdirSync(soundsDir);
    for (const key of SOUND_KEYS) {
      const match = files.find((f) => {
        const lower = f.toLowerCase();
        return (
          lower === `${key}.mp3` ||
          lower === `${key}.wav` ||
          lower === `${key}.ogg` ||
          lower === `${key}.m4a`
        );
      });
      if (match) manifest[key] = match;
    }
  } catch {
    // ignore
  }
  res.json(manifest);
});

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  res.write(`data: ${JSON.stringify({ type: 'state', state: gameState })}\n\n`);
  res.write(`data: ${JSON.stringify({ type: 'bankSummary', summary: getBankSummary() })}\n\n`);

  const keepAlive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

app.get('/api/state', (_req, res) => {
  res.json(gameState);
});

app.post('/api/state', (req, res) => {
  if (!req.body || typeof req.body !== 'object') {
    return res.status(400).json({ error: 'Invalid game state payload' });
  }
  const prevTrivial = gameState.trivial || {};
  const nextTrivial = req.body.trivial || {};
  const enteringOpen =
    nextTrivial.stage === 'buzzer_open' &&
    (prevTrivial.stage !== 'buzzer_open' ||
      prevTrivial.activeQuestion?.id !== nextTrivial.activeQuestion?.id);
  if (enteringOpen) {
    buzzerOpenedAt = Date.now();
    firstBuzzAt = null;
    nextTrivial.buzzResults = [];
  } else if (nextTrivial.stage === 'idle' || nextTrivial.stage === 'revealed') {
    firstBuzzAt = null;
  }

  gameState = req.body;
  fs.promises.writeFile(stateFilePath, JSON.stringify(gameState, null, 2)).catch(() => {});
  broadcast({ type: 'state', state: gameState });
  res.json({ ok: true, state: gameState });
});

app.get('/api/network-info', async (_req, res) => {
  const ip = getLocalLanIp();
  const buzzerUrl = `http://${ip}:${PORT}/pulsador`;
  try {
    const qrSvg = await QRCode.toString(buzzerUrl, { type: 'svg', margin: 1, width: 220 });
    res.json({ ip, port: PORT, buzzerUrl, qrSvg });
  } catch {
    res.json({ ip, port: PORT, buzzerUrl, qrSvg: '' });
  }
});

app.post('/api/buzz', (req, res) => {
  const teamId = String(req.body?.teamId || '').trim();
  if (!teamId) {
    return res.status(400).json({ ok: false, error: 'Missing teamId' });
  }
  if (gameState.phase !== 'trivial') {
    return res.json({ ok: false, reason: 'not_trivial' });
  }
  const team = (gameState.teams || []).find((t) => t.id === teamId);
  if (!team) {
    return res.status(404).json({ ok: false, error: 'Team not found' });
  }

  const now = Date.now();
  const t = gameState.trivial || {};
  const openedAt = buzzerOpenedAt || t.timerUpdatedAt || now;
  const reactionMs = Math.max(0, now - openedAt);

  if (t.stage === 'buzzer_open' && !t.activeTeamId) {
    firstBuzzAt = now;
    const result = {
      teamId: team.id,
      teamName: team.name,
      reactionMs,
      deltaMs: 0,
      isWinner: true,
    };
    gameState = {
      ...gameState,
      trivial: {
        ...t,
        stage: 'team_answering',
        activeTeamId: team.id,
        selectedOption: null,
        timerTotal: 30,
        timerRemaining: 30,
        timerRunning: true,
        timerUpdatedAt: now,
        buzzTick: (t.buzzTick || 0) + 1,
        buzzResults: [result],
        lastMessage: `🔔 ${team.name} pulsó en ${(reactionMs / 1000).toFixed(2)}s — Responde (30s)`,
      },
    };
    fs.promises.writeFile(stateFilePath, JSON.stringify(gameState, null, 2)).catch(() => {});
    broadcast({ type: 'state', state: gameState });
    return res.json({ ok: true, isWinner: true, reactionMs, deltaMs: 0 });
  }

  if (t.stage === 'team_answering' && firstBuzzAt && now - firstBuzzAt <= 3000) {
    const existing = Array.isArray(t.buzzResults) ? t.buzzResults : [];
    if (!existing.some((r) => r.teamId === team.id)) {
      const deltaMs = Math.max(1, now - firstBuzzAt);
      const result = {
        teamId: team.id,
        teamName: team.name,
        reactionMs,
        deltaMs,
        isWinner: false,
      };
      gameState = {
        ...gameState,
        trivial: {
          ...t,
          buzzResults: [...existing, result],
        },
      };
      fs.promises.writeFile(stateFilePath, JSON.stringify(gameState, null, 2)).catch(() => {});
      broadcast({ type: 'state', state: gameState });
      return res.json({ ok: true, isWinner: false, reactionMs, deltaMs });
    }
    return res.json({ ok: true, isWinner: false, alreadyRecorded: true });
  }

  return res.json({ ok: false, reason: 'closed' });
});

app.get('/api/questions', (_req, res) => {
  res.json(questionBank);
});

app.get('/api/questions/summary', (_req, res) => {
  res.json(getBankSummary());
});

app.post('/api/upload-excel', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se recibió ningún archivo Excel.' });
    }
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const parsed = parseWorkbook(wb);
    questionBank = parsed;
    gameState = {
      ...gameState,
      usedQuestionIds: [],
      trivial: {
        ...createInitialGameState().trivial,
      },
    };
    const summary = getBankSummary();
    broadcast({ type: 'bankSummary', summary });
    broadcast({ type: 'state', state: gameState });
    res.json({ ok: true, summary });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al procesar el archivo Excel.' });
  }
});

app.get('/api/template', (_req, res) => {
  if (!fs.existsSync(templateExcelPath)) {
    return res.status(404).json({ error: 'Plantilla no encontrada' });
  }
  res.download(templateExcelPath, 'plantilla_preguntas_navidad_blanco.xlsx');
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(['/', '/admin', '/tv', '/pulsador', '*'], (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLocalLanIp();
  console.log(`\n🎄 La Navidad de la familia Blanco — Servidor activo`);
  console.log(`   Inicio:           http://localhost:${PORT}`);
  console.log(`   Moderador:        http://localhost:${PORT}/admin`);
  console.log(`   TV HDMI:          http://localhost:${PORT}/tv`);
  console.log(`   Pulsador Móvil:   http://${lanIp}:${PORT}/pulsador\n`);
});
