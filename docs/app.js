const STYLE_PALETTES = [
  {
    id: 'daylight',
    name: 'Daylight',
    dot: '#0071e3',
    stage: '#f3f4f8',
    tokens: {
      '--sf-primary': '#d6dde8',
      '--sf-surface': '#fbfcfe',
      '--sf-accent': '#0071e3',
      '--sf-accent2': '#0d9488',
      '--sf-ink': '#1d1d1f',
    },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    dot: '#6e7685',
    stage: '#15171c',
    tokens: {
      '--sf-primary': '#1c1f26',
      '--sf-surface': '#2a2f3a',
      '--sf-accent': '#5ac8fa',
      '--sf-accent2': '#34d399',
      '--sf-ink': '#f2f4f8',
    },
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    dot: '#38bdf8',
    stage: '#0b2242',
    tokens: {
      '--sf-primary': '#0f2d56',
      '--sf-surface': '#173f73',
      '--sf-accent': '#38bdf8',
      '--sf-accent2': '#bae6fd',
      '--sf-ink': '#f0f9ff',
    },
  },
  {
    id: 'pcb',
    name: 'Circuit PCB',
    dot: '#34d399',
    stage: '#051f16',
    tokens: {
      '--sf-primary': '#062c1e',
      '--sf-surface': '#123b2c',
      '--sf-accent': '#fbbf24',
      '--sf-accent2': '#34d399',
      '--sf-ink': '#f8fafc',
    },
  },
];

const HERO_FEATURED = [
  { id: 'ic-qfp-package', label: 'QFP Chip', parts: ['silicon-die', 'bond-wires', 'package-body', 'lid'] },
  { id: 'mosfet-nchannel', label: 'MOSFET', parts: ['gate-electrode', 'channel-glow', 'electrons', 'p-substrate'] },
  { id: 'atom-orbital', label: 'Atom', parts: ['nucleus', 'electrons', 'orbit-1', 'orbit-2'] },
  { id: 'rocket-launch', label: 'Rocket', parts: ['nose-cone', 'fuselage', 'window', 'flame-outer'] },
];

const CODE_SNIPPETS = {
  fetch: `const res = await fetch('https://vectors.itsash.in/index.json');
const { vectors } = await res.json();

const chip = vectors.find((v) => v.tags.includes('mosfet'));
const svg = await fetch(chip.url).then((r) => r.text());
// chip.parts -> ['p-substrate', 'gate-electrode', 'channel-glow', ...]`,
  html: `<img
  src="https://vectors.itsash.in/vectors/electronics/ic-qfp-package.svg"
  alt="QFP Integrated Circuit Cutaway"
  width="512"
  height="512"
/>`,
  css: `.vector-stage {
  --sf-primary: #d6dde8;
  --sf-surface: #fbfcfe;
  --sf-accent: #0071e3;
  --sf-accent2: #0d9488;
  --sf-ink: #1d1d1f;
}`,
};

const svgCache = new Map();
let manifest = null;
let activeCategory = 'all';
let activeQuery = '';
let activePalette = STYLE_PALETTES[0];
let activeHeroId = HERO_FEATURED[0].id;
let heroFocusedPart = null;
let activeVector = null;
let focusedPart = null;
let activeSnippetKey = 'fetch';
let toastTimer = null;
let supportsDisplayTransition;

const gridEl = document.getElementById('vector-grid');
const statusEl = document.getElementById('catalog-status');
const emptyEl = document.getElementById('empty-state');
const errorEl = document.getElementById('error-state');
const errorMsgEl = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-load');
const metricVectorsEl = document.getElementById('metric-vectors');
const metricLayersEl = document.getElementById('metric-layers');
const metricCategoriesEl = document.getElementById('metric-categories');
const heroTabsEl = document.getElementById('hero-vector-tabs');
const heroStageEl = document.getElementById('hero-stage');
const heroPartsEl = document.getElementById('hero-parts');
const heroAnimBtn = document.getElementById('hero-anim-toggle');
const heroInspectBtn = document.getElementById('hero-open-inspector');
const categoryTabsEl = document.getElementById('category-tabs');
const paletteBtnsEl = document.getElementById('palette-buttons');
const archTokenListEl = document.getElementById('arch-token-list');
const searchInputEl = document.getElementById('search-input');
const searchClearBtn = document.getElementById('search-clear');
const snippetTabsEl = document.getElementById('snippet-tabs');
const snippetCodeEl = document.getElementById('snippet-code');
const copySnippetBtn = document.getElementById('copy-snippet-btn');
const dialogEl = document.getElementById('inspector-dialog');
const dialogCloseBtn = document.getElementById('dialog-close-btn');
const inspectorStageEl = document.getElementById('inspector-stage');
const inspectorTitleEl = document.getElementById('inspector-title');
const inspectorCatEl = document.getElementById('inspector-category');
const inspectorDescEl = document.getElementById('inspector-desc');
const inspectorPartsEl = document.getElementById('inspector-parts');
const inspectorTagsEl = document.getElementById('inspector-tags');
const inspectorMetaEl = document.getElementById('inspector-meta');
const clearPartBtn = document.getElementById('clear-part-focus');
const toggleAnimBtn = document.getElementById('toggle-demo-anim');
const copySvgBtn = document.getElementById('copy-svg-btn');
const copyUrlBtn = document.getElementById('copy-url-btn');
const copyImgBtn = document.getElementById('copy-img-btn');
const downloadBtn = document.getElementById('download-svg-btn');
const toastEl = document.getElementById('toast');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2200);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied ${label}`);
  } catch {
    showToast(`Could not copy ${label}`);
  }
}

function wireTablistKeyboard(container) {
  container.addEventListener('keydown', (ev) => {
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    if (!tabs.length) return;
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;

    let next = -1;
    if (ev.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (ev.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = tabs.length - 1;

    if (next !== -1) {
      ev.preventDefault();
      tabs[next].focus();
      tabs[next].click();
    }
  });
}

function setupThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;

  const syncButton = () => {
    const isDark = document.documentElement.dataset.theme === 'dark';
    btn.setAttribute('aria-pressed', String(isDark));
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  };

  syncButton();

  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('sfv-theme', next);
    } catch {}
    syncButton();
  });

  window.addEventListener('storage', (ev) => {
    if (ev.key === 'sfv-theme') {
      document.documentElement.dataset.theme = ev.newValue === 'dark' ? 'dark' : 'light';
      syncButton();
    }
  });
}

function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeDialog(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const anims = dialog.getAnimations({ subtree: true });
    if (anims.length > 0) {
      await Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

function setupDialogControls() {
  dialogCloseBtn?.addEventListener('click', () => void closeDialog(dialogEl));

  dialogEl.addEventListener('cancel', (ev) => {
    if (!supportsTopLayerExit()) {
      ev.preventDefault();
      void closeDialog(dialogEl);
    }
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialogEl.addEventListener('click', (ev) => {
      if (ev.target !== dialogEl) return;
      const r = dialogEl.getBoundingClientRect();
      const inside =
        r.top <= ev.clientY &&
        ev.clientY <= r.top + r.height &&
        r.left <= ev.clientX &&
        ev.clientX <= r.left + r.width;
      if (!inside) void closeDialog(dialogEl);
    });
  }

  dialogEl.addEventListener('close', () => {
    dialogEl.returnValue = '';
    dialogEl.removeAttribute('data-closing');
    inspectorStageEl.classList.remove('is-animating', 'is-isolating');
    toggleAnimBtn.setAttribute('aria-pressed', 'false');
    toggleAnimBtn.textContent = 'Animate parts';
  });
}

function renderArchTokenLedger(palette) {
  if (!archTokenListEl) return;
  archTokenListEl.replaceChildren();
  for (const [prop, hex] of Object.entries(palette.tokens)) {
    const li = document.createElement('li');
    li.className = 'ledger-row';

    const left = document.createElement('span');
    left.className = 'token-key';
    const swatch = document.createElement('span');
    swatch.className = 'token-swatch';
    swatch.style.background = hex;
    const keyCode = document.createElement('code');
    keyCode.textContent = prop;
    left.append(swatch, keyCode);

    const val = document.createElement('code');
    val.className = 'tabular-nums';
    val.textContent = hex;

    li.append(left, val);
    archTokenListEl.appendChild(li);
  }
}

function applyStylePalette(palette) {
  activePalette = palette;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(palette.tokens)) {
    root.style.setProperty(k, v);
  }
  root.style.setProperty('--surface-stage', palette.stage);

  for (const btn of paletteBtnsEl.querySelectorAll('.seg-btn')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.paletteId === palette.id));
  }
  renderArchTokenLedger(palette);

  if (activeSnippetKey === 'css') {
    renderSnippet('css');
  }
}

function renderPaletteSwitcher() {
  paletteBtnsEl.replaceChildren();
  for (const pal of STYLE_PALETTES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.dataset.paletteId = pal.id;
    btn.setAttribute('aria-pressed', String(pal.id === activePalette.id));

    const dot = document.createElement('span');
    dot.className = 'swatch-dot';
    dot.style.background = pal.dot;

    const lbl = document.createElement('span');
    lbl.textContent = pal.name;

    btn.append(dot, lbl);
    btn.addEventListener('click', () => applyStylePalette(pal));
    paletteBtnsEl.appendChild(btn);
  }
}

async function fetchSvgSource(item) {
  if (svgCache.has(item.id)) return svgCache.get(item.id);
  const res = await fetch(`./${item.path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  svgCache.set(item.id, text);
  return text;
}

function parseSafeSvg(svgText) {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.tagName.toLowerCase() !== 'svg') return null;
  svg.setAttribute('aria-hidden', 'true');
  return document.importNode(svg, true);
}

function highlightStagePart(stageEl, partsEl, partId) {
  stageEl.classList.toggle('is-isolating', Boolean(partId));
  for (const g of stageEl.querySelectorAll('svg g[id]')) {
    if (partId && g.id === partId) {
      g.setAttribute('data-highlighted', 'true');
    } else {
      g.removeAttribute('data-highlighted');
    }
  }
  for (const btn of partsEl.querySelectorAll('.part-chip')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.partId === partId));
  }
}

function renderHeroTabs() {
  heroTabsEl.replaceChildren();
  for (const entry of HERO_FEATURED) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'seg-btn';
    btn.dataset.vectorId = entry.id;
    btn.setAttribute('aria-selected', String(entry.id === activeHeroId));
    btn.textContent = entry.label;
    btn.addEventListener('click', () => {
      activeHeroId = entry.id;
      renderHeroTabs();
      void renderHeroStage();
    });
    heroTabsEl.appendChild(btn);
  }
}

async function renderHeroStage() {
  const item = manifest?.vectors?.find((v) => v.id === activeHeroId) ?? manifest?.vectors?.[0];
  if (!item) return;

  heroFocusedPart = null;
  heroStageEl.classList.remove('is-isolating');

  const featured = HERO_FEATURED.find((entry) => entry.id === item.id);
  const heroParts = (featured?.parts ?? item.parts).filter((p) => item.parts.includes(p)).slice(0, 4);

  heroPartsEl.replaceChildren();
  for (const part of heroParts) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'part-chip';
    chip.dataset.partId = part;
    chip.setAttribute('aria-pressed', 'false');
    chip.textContent = `#${part}`;
    chip.addEventListener('click', () => {
      heroFocusedPart = heroFocusedPart === part ? null : part;
      highlightStagePart(heroStageEl, heroPartsEl, heroFocusedPart);
    });
    heroPartsEl.appendChild(chip);
  }

  try {
    const svgText = await fetchSvgSource(item);
    const node = parseSafeSvg(svgText);
    if (node) heroStageEl.replaceChildren(node);
  } catch {
    heroStageEl.textContent = 'Preview unavailable';
  }
}

function renderCategoryTabs() {
  const cats = ['all', ...(manifest?.categories ?? [])];
  categoryTabsEl.replaceChildren();
  for (const cat of cats) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'seg-btn';
    btn.setAttribute('aria-selected', String(cat === activeCategory));
    btn.textContent = cat === 'all' ? `All (${manifest?.count ?? 0})` : cat;
    btn.addEventListener('click', () => {
      activeCategory = cat;
      renderCategoryTabs();
      renderGrid();
    });
    categoryTabsEl.appendChild(btn);
  }
}

function renderSkeletonGrid() {
  gridEl.replaceChildren();
  gridEl.setAttribute('aria-busy', 'true');
  for (let i = 0; i < 6; i += 1) {
    const card = document.createElement('div');
    card.className = 'vector-card skeleton-card';
    card.setAttribute('aria-hidden', 'true');

    const stage = document.createElement('div');
    stage.className = 'stage-skeleton';
    const line1 = document.createElement('div');
    line1.className = 'skeleton-line';
    const line2 = document.createElement('div');
    line2.className = 'skeleton-line skeleton-line-short';

    card.append(stage, line1, line2);
    gridEl.appendChild(card);
  }
}

function getFilteredVectors() {
  const q = activeQuery.trim().toLowerCase().replace(/^#/, '');
  return (manifest?.vectors ?? []).filter((v) => {
    if (activeCategory !== 'all' && v.category !== activeCategory) return false;
    if (!q) return true;
    const haystack = [v.id, v.name, v.category, v.description, ...(v.tags ?? []), ...(v.parts ?? [])]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function setFocusedPart(partId) {
  focusedPart = partId;
  clearPartBtn.hidden = !partId;
  highlightStagePart(inspectorStageEl, inspectorPartsEl, partId);
}

async function openInspector(item) {
  activeVector = item;
  focusedPart = null;
  inspectorTitleEl.textContent = item.name;
  inspectorCatEl.textContent = item.category;
  inspectorDescEl.textContent = item.description;

  inspectorMetaEl.replaceChildren();
  for (const label of [item.viewBox, `${item.parts.length} layers`, `${(item.bytes / 1024).toFixed(1)} KB`]) {
    const span = document.createElement('span');
    span.textContent = label;
    inspectorMetaEl.appendChild(span);
  }

  inspectorStageEl.classList.remove('is-isolating', 'is-animating');
  toggleAnimBtn.setAttribute('aria-pressed', 'false');
  toggleAnimBtn.textContent = 'Animate parts';
  clearPartBtn.hidden = true;

  inspectorPartsEl.replaceChildren();
  for (const part of item.parts) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'part-chip';
    btn.dataset.partId = part;
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = `#${part}`;
    btn.addEventListener('click', () => {
      setFocusedPart(focusedPart === part ? null : part);
    });
    inspectorPartsEl.appendChild(btn);
  }

  inspectorTagsEl.replaceChildren();
  for (const tag of item.tags.slice(0, 12)) {
    const span = document.createElement('span');
    span.className = 'chip-mono';
    span.textContent = tag;
    inspectorTagsEl.appendChild(span);
  }

  downloadBtn.href = `./${item.path}`;
  downloadBtn.download = `${item.id}.svg`;

  inspectorStageEl.replaceChildren();
  try {
    const svgText = await fetchSvgSource(item);
    const svgNode = parseSafeSvg(svgText);
    if (svgNode) inspectorStageEl.appendChild(svgNode);
  } catch {
    inspectorStageEl.textContent = 'Preview unavailable';
  }

  dialogEl.showModal();
}

function renderGrid() {
  const items = getFilteredVectors();
  const total = manifest?.count ?? 0;
  statusEl.textContent = `${items.length} of ${total} rigged vectors`;
  emptyEl.hidden = items.length > 0;
  errorEl.hidden = true;
  gridEl.setAttribute('aria-busy', 'false');
  gridEl.replaceChildren();

  for (const item of items) {
    const card = document.createElement('article');
    card.className = 'vector-card';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'vector-stage-btn';
    previewBtn.setAttribute('aria-label', `Inspect ${item.name}`);
    previewBtn.addEventListener('click', () => void openInspector(item));

    const placeholder = document.createElement('div');
    placeholder.className = 'stage-skeleton';
    placeholder.setAttribute('aria-hidden', 'true');
    previewBtn.appendChild(placeholder);

    fetchSvgSource(item)
      .then((svgText) => {
        const node = parseSafeSvg(svgText);
        if (node) previewBtn.replaceChildren(node);
      })
      .catch(() => {
        previewBtn.textContent = 'Preview unavailable';
      });

    const head = document.createElement('div');
    head.className = 'card-head';
    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = item.name;
    const cat = document.createElement('span');
    cat.className = 'badge';
    cat.textContent = item.category;
    head.append(title, cat);

    const desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = item.description;

    const partsRow = document.createElement('div');
    partsRow.className = 'card-parts';
    const visibleParts = item.parts.slice(0, 2);
    for (const p of visibleParts) {
      const chip = document.createElement('span');
      chip.className = 'chip-mono';
      chip.textContent = `#${p}`;
      partsRow.appendChild(chip);
    }
    if (item.parts.length > visibleParts.length) {
      const more = document.createElement('span');
      more.className = 'chip-mono tabular-nums';
      more.textContent = `+${item.parts.length - visibleParts.length} layers`;
      partsRow.appendChild(more);
    }

    const footer = document.createElement('div');
    footer.className = 'card-footer';
    const idBadge = document.createElement('span');
    idBadge.className = 'card-id';
    idBadge.textContent = item.id;

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const inspectBtn = document.createElement('button');
    inspectBtn.type = 'button';
    inspectBtn.className = 'btn btn-quiet';
    inspectBtn.textContent = 'Inspect';
    inspectBtn.addEventListener('click', () => void openInspector(item));

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-secondary';
    copyBtn.textContent = 'Copy SVG';
    copyBtn.addEventListener('click', async () => {
      try {
        const svgText = await fetchSvgSource(item);
        await copyText(svgText, `${item.id}.svg`);
      } catch {
        showToast(`Could not load ${item.id}.svg`);
      }
    });

    actions.append(inspectBtn, copyBtn);
    footer.append(idBadge, actions);

    card.append(previewBtn, head, desc, partsRow, footer);
    gridEl.appendChild(card);
  }
}

function getSnippetText(key) {
  if (key === 'css') {
    const lines = Object.entries(activePalette.tokens).map(([k, v]) => `  ${k}: ${v};`);
    return `.vector-stage {\n${lines.join('\n')}\n}`;
  }
  return CODE_SNIPPETS[key] ?? CODE_SNIPPETS.fetch;
}

function renderSnippet(key) {
  activeSnippetKey = key;
  snippetCodeEl.textContent = getSnippetText(key);
  for (const btn of snippetTabsEl.querySelectorAll('[role="tab"]')) {
    btn.setAttribute('aria-selected', String(btn.dataset.snippet === key));
  }
}

async function loadManifest() {
  errorEl.hidden = true;
  emptyEl.hidden = true;
  statusEl.textContent = 'Loading rigged vectors...';
  renderSkeletonGrid();

  try {
    const res = await fetch('./index.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    manifest = await res.json();

    const totalLayers = (manifest.vectors ?? []).reduce((acc, v) => acc + (v.parts?.length ?? 0), 0);
    if (metricVectorsEl) metricVectorsEl.textContent = String(manifest.count ?? 0);
    if (metricLayersEl) metricLayersEl.textContent = String(totalLayers);
    if (metricCategoriesEl) metricCategoriesEl.textContent = String(manifest.categories?.length ?? 0);

    renderHeroTabs();
    void renderHeroStage();
    renderCategoryTabs();
    renderGrid();
  } catch (err) {
    gridEl.replaceChildren();
    gridEl.setAttribute('aria-busy', 'false');
    statusEl.textContent = 'Unable to load catalog';
    errorMsgEl.textContent = `Could not fetch index.json (${err instanceof Error ? err.message : 'network error'}).`;
    errorEl.hidden = false;
  }
}

function init() {
  setupThemeToggle();
  setupDialogControls();
  renderPaletteSwitcher();
  applyStylePalette(STYLE_PALETTES[0]);
  renderSnippet('fetch');

  wireTablistKeyboard(heroTabsEl);
  wireTablistKeyboard(categoryTabsEl);
  wireTablistKeyboard(snippetTabsEl);

  document.getElementById('copy-index-url')?.addEventListener('click', (ev) => {
    const val = ev.currentTarget?.dataset?.copy;
    if (val) void copyText(val, 'index.json URL');
  });

  heroAnimBtn?.addEventListener('click', () => {
    const on = heroStageEl.classList.toggle('is-animating');
    heroAnimBtn.setAttribute('aria-pressed', String(on));
    const labelSpan = heroAnimBtn.querySelector('span');
    if (labelSpan) labelSpan.textContent = on ? 'Pause' : 'Animate';
  });

  heroInspectBtn?.addEventListener('click', () => {
    const item = manifest?.vectors?.find((v) => v.id === activeHeroId) ?? manifest?.vectors?.[0];
    if (item) void openInspector(item);
  });

  searchInputEl.addEventListener('input', () => {
    activeQuery = searchInputEl.value;
    searchClearBtn.hidden = activeQuery.length === 0;
    renderGrid();
  });

  searchClearBtn.addEventListener('click', () => {
    activeQuery = '';
    searchInputEl.value = '';
    searchClearBtn.hidden = true;
    searchInputEl.focus();
    renderGrid();
  });

  document.getElementById('clear-filters')?.addEventListener('click', () => {
    activeCategory = 'all';
    activeQuery = '';
    searchInputEl.value = '';
    searchClearBtn.hidden = true;
    renderCategoryTabs();
    renderGrid();
  });

  retryBtn?.addEventListener('click', () => void loadManifest());

  snippetTabsEl?.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-snippet]');
    if (!btn) return;
    renderSnippet(btn.dataset.snippet);
  });

  copySnippetBtn?.addEventListener('click', () => {
    void copyText(getSnippetText(activeSnippetKey), 'code snippet');
  });

  clearPartBtn.addEventListener('click', () => setFocusedPart(null));

  toggleAnimBtn.addEventListener('click', () => {
    const on = inspectorStageEl.classList.toggle('is-animating');
    toggleAnimBtn.setAttribute('aria-pressed', String(on));
    toggleAnimBtn.textContent = on ? 'Stop animation' : 'Animate parts';
  });

  copySvgBtn.addEventListener('click', async () => {
    if (!activeVector) return;
    try {
      const svgText = await fetchSvgSource(activeVector);
      await copyText(svgText, `${activeVector.id}.svg`);
    } catch {
      showToast(`Could not load ${activeVector.id}.svg`);
    }
  });

  copyUrlBtn.addEventListener('click', () => {
    if (!activeVector) return;
    void copyText(activeVector.url, 'CDN URL');
  });

  copyImgBtn.addEventListener('click', () => {
    if (!activeVector) return;
    void copyText(
      `<img src="${activeVector.url}" alt="${activeVector.name}" width="512" height="512" />`,
      '<img> tag',
    );
  });

  void loadManifest();
}

init();
