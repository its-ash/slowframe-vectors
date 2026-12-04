import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VECTORS_DIR = path.join(ROOT, 'vectors');
const DOCS_DIR = path.join(ROOT, 'docs');
const DOCS_VECTORS_DIR = path.join(DOCS_DIR, 'vectors');
const META_PATH = path.join(VECTORS_DIR, 'catalog.meta.json');
const CHECK_ONLY = process.argv.includes('--check');
const BASE_URL = 'https://vectors.itsash.in';
const CUSTOM_DOMAIN = 'vectors.itsash.in';

const FORBIDDEN_PATTERNS = [
  { re: /<script\b/i, reason: 'contains forbidden <script> tag' },
  { re: /\bon[a-z]+\s*=/i, reason: 'contains forbidden inline event handler' },
  { re: /<foreignObject\b/i, reason: 'contains forbidden <foreignObject> element' },
  { re: /javascript:/i, reason: 'contains forbidden javascript: URI' },
];

function titleCase(slug) {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function extractParts(svg) {
  const parts = [];
  const seen = new Set();
  const re = /<g\b[^>]*\bid=["']([a-zA-Z][a-zA-Z0-9_-]*)["'][^>]*>/g;
  let m;
  while ((m = re.exec(svg)) !== null) {
    const id = m[1];
    if (!seen.has(id)) {
      seen.add(id);
      parts.push(id);
    }
  }
  return parts;
}

function extractViewBox(svg) {
  const m = svg.match(/\bviewBox=["']([^"']+)["']/i);
  return m ? m[1].trim() : null;
}

function extractTokens(svg) {
  const tokens = new Set();
  const re = /var\((--sf-[a-z0-9-]+)/gi;
  let m;
  while ((m = re.exec(svg)) !== null) {
    tokens.add(m[1]);
  }
  return [...tokens].sort();
}

async function readCatalogMeta() {
  try {
    const raw = await fs.readFile(META_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function collectSvgFiles(dir, relBase = '') {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...await collectSvgFiles(full, rel));
    } else if (entry.name.endsWith('.svg')) {
      files.push({ full, rel });
    }
  }
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

async function main() {
  const metaMap = await readCatalogMeta();
  const files = await collectSvgFiles(VECTORS_DIR);
  const items = [];
  const errors = [];
  const seenIds = new Set();

  for (const file of files) {
    const segs = file.rel.split('/');
    const category = segs.length > 1 ? segs[0] : 'general';
    const id = path.basename(file.rel, '.svg');

    if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(id)) {
      errors.push(`${file.rel}: invalid vector id "${id}" (use lowercase kebab-case)`);
      continue;
    }
    if (seenIds.has(id)) {
      errors.push(`${file.rel}: duplicate vector id "${id}"`);
      continue;
    }
    seenIds.add(id);

    const svg = await fs.readFile(file.full, 'utf8');
    if (!/<svg\b/i.test(svg) || !/<\/svg>\s*$/i.test(svg.trim())) {
      errors.push(`${file.rel}: malformed SVG root element`);
      continue;
    }
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.re.test(svg)) {
        errors.push(`${file.rel}: ${rule.reason}`);
      }
    }

    const viewBox = extractViewBox(svg);
    if (!viewBox) {
      errors.push(`${file.rel}: missing viewBox attribute`);
      continue;
    }

    const parts = extractParts(svg);
    const tokens = extractTokens(svg);
    const meta = metaMap[id] && typeof metaMap[id] === 'object' ? metaMap[id] : {};
    const autoTags = [...new Set([category, ...id.split('-'), ...parts.flatMap((p) => p.split('-'))])].filter((t) => t.length >= 2);
    const tags = [...new Set([...(Array.isArray(meta.tags) ? meta.tags : []), ...autoTags])].map((t) => String(t).toLowerCase());

    const relPath = `vectors/${file.rel}`;
    items.push({
      id,
      name: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : titleCase(id),
      category,
      description: typeof meta.description === 'string' && meta.description.trim()
        ? meta.description.trim()
        : `Rigged ${titleCase(id)} vector with ${parts.length} animatable layers.`,
      tags,
      parts,
      tokens,
      viewBox,
      bytes: Buffer.byteLength(svg, 'utf8'),
      path: relPath,
      url: `${BASE_URL}/${relPath}`,
    });
  }

  if (errors.length) {
    console.error('Vector validation failed:\n' + errors.map((e) => `  - ${e}`).join('\n'));
    process.exit(1);
  }

  const categories = [...new Set(items.map((i) => i.category))].sort();
  const manifest = {
    schemaVersion: 1,
    name: 'slowframe-vectors',
    homepage: `${BASE_URL}/`,
    generatedAt: new Date().toISOString(),
    count: items.length,
    categories,
    vectors: items,
  };

  if (CHECK_ONLY) {
    console.log(`Validated ${items.length} vectors across ${categories.length} categories.`);
    return;
  }

  const jsonText = `${JSON.stringify(manifest, null, 2)}\n`;
  await fs.writeFile(path.join(ROOT, 'index.json'), jsonText, 'utf8');
  await fs.mkdir(DOCS_DIR, { recursive: true });
  await fs.writeFile(path.join(DOCS_DIR, 'index.json'), jsonText, 'utf8');
  await fs.writeFile(path.join(DOCS_DIR, '.nojekyll'), '', 'utf8');
  await fs.writeFile(path.join(DOCS_DIR, 'CNAME'), `${CUSTOM_DOMAIN}\n`, 'utf8');

  await fs.rm(DOCS_VECTORS_DIR, { recursive: true, force: true });
  for (const file of files) {
    const dest = path.join(DOCS_VECTORS_DIR, file.rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(file.full, dest);
  }

  console.log(`Built index.json + docs/ for ${items.length} rigged vectors (${categories.join(', ')}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
