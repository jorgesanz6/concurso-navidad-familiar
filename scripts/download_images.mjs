import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageQuestions } from './data/imagenes_questions.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const imagesDir = path.join(rootDir, 'data', 'imagenes');
const manifestPath = path.join(__dirname, 'data', 'downloaded_images.json');

fs.mkdirSync(imagesDir, { recursive: true });

const HEADERS = {
  'User-Agent': 'NavidadFamiliaBlancoQuiz/1.0 (local-family-game)',
  Accept: 'application/json',
};

function getExtFromMimeOrUrl(contentType, url) {
  if (contentType?.includes('png')) return 'png';
  if (contentType?.includes('webp')) return 'webp';
  if (contentType?.includes('svg')) return 'svg';
  if (url.toLowerCase().includes('.png')) return 'png';
  if (url.toLowerCase().includes('.webp')) return 'webp';
  if (url.toLowerCase().includes('.svg')) return 'svg';
  return 'jpg';
}

async function fetchImageForSlug(slug, index) {
  const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`;
  const res = await fetch(summaryUrl, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`Summary HTTP ${res.status}`);
  }
  const data = await res.json();
  const rawThumb = data.thumbnail?.source || data.originalimage?.source;
  if (!rawThumb) {
    throw new Error('No thumbnail in summary');
  }

  // Try upscaled 800px thumb first, fall back to rawThumb
  const upscaled = rawThumb.replace(/\/\d+px-/, '/800px-');
  let imgRes = await fetch(upscaled, { headers: { 'User-Agent': HEADERS['User-Agent'] } });
  if (!imgRes.ok && upscaled !== rawThumb) {
    imgRes = await fetch(rawThumb, { headers: { 'User-Agent': HEADERS['User-Agent'] } });
  }
  if (!imgRes.ok) {
    throw new Error(`Image HTTP ${imgRes.status}`);
  }

  const ctype = imgRes.headers.get('content-type') || '';
  if (!ctype.startsWith('image/')) {
    throw new Error(`Invalid content-type: ${ctype}`);
  }

  const buf = Buffer.from(await imgRes.arrayBuffer());
  if (buf.length < 1500) {
    throw new Error(`Image too small: ${buf.length} bytes`);
  }

  const ext = getExtFromMimeOrUrl(ctype, imgRes.url || rawThumb);
  const filename = `img_${String(index + 1).padStart(2, '0')}.${ext}`;
  fs.writeFileSync(path.join(imagesDir, filename), buf);
  return filename;
}

async function main() {
  let manifest = {};
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch {
      manifest = {};
    }
  }
  const failures = [];

  for (let i = 0; i < imageQuestions.length; i++) {
    const q = imageQuestions[i];
    const existing = manifest[q.wikiSlug];
    if (existing && fs.existsSync(path.join(imagesDir, existing))) {
      continue;
    }
    try {
      const filename = await fetchImageForSlug(q.wikiSlug, i);
      manifest[q.wikiSlug] = filename;
    } catch (err) {
      failures.push({ index: i + 1, reason: err?.message || 'unknown' });
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  const okCount = Object.keys(manifest).length;
  console.log(`Image download complete: ${okCount}/${imageQuestions.length} verified.`);
  if (failures.length > 0) {
    console.error('Failed items:', failures);
    process.exit(1);
  }
}

main();
