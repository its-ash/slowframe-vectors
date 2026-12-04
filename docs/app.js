const STYLE_PALETTES = [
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
    id: 'amber',
    name: 'Studio Noir',
    dot: '#f59e0b',
    stage: '#11131a',
    tokens: {
      '--sf-primary': '#151924',
      '--sf-surface': '#212736',
      '--sf-accent': '#f59e0b',
      '--sf-accent2': '#60a5fa',
      '--sf-ink': '#f8fafc',
    },
  },
  {
    id: 'chalk',
    name: 'Chalkboard',
    dot: '#fde68a',
    stage: '#1b2622',
    tokens: {
      '--sf-primary': '#21302a',
      '--sf-surface': '#2a3d35',
      '--sf-accent': '#fde68a',
      '--sf-accent2': '#a7f3d0',
      '--sf-ink': '#f7f5ee',
    },
  },
];

const svgCache = new Map();
let manifest = null;
let activeCategory = 'all';
let activeQuery = '';
let activePalette = STYLE_PALETTES[0];
let activeVector = null;
let focusedPart = null;
let toastTimer = null;

const gridEl = document.getElementById('vector-grid');
const statusEl = document.getElementById('catalog-status');
const emptyEl = document.getElementById('empty-state');
const countBadgeEl = document.getElementById('vector-count-badge');
const categoryTabsEl = document.getElementById('category-tabs');
const paletteBtnsEl = document.getElementById('palette-buttons');
const searchInputEl = document.getElementById('search-input');
const dialogEl = document.getElementById('inspector-dialog');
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
  }, 2000);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied ${label}`);
  } catch {
    showToast(`Could not copy ${label}`);
  }
}

function setupThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const btn = document.getElementById('theme-toggle');
  if (!meta || !btn) return;

  const getSystemScheme = () => (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const getCurrentRendered = () => {
    const stored = (() => {
      try {
        return localStorage.getItem('sfv-color-scheme');
      } catch {
        return null;
      }
    })();
    return stored === 'light' || stored === 'dark' ? stored : getSystemScheme();
  };

  btn.addEventListener('click', () => {
    const target = getCurrentRendered() === 'dark' ? 'light' : 'dark';
    const sys = getSystemScheme();
    if (target === sys) {
      try {
        localStorage.removeItem('sfv-color-scheme');
      } catch {}
      meta.content = 'light dark';
    } else {
      try {
        localStorage.setItem('sfv-color-scheme', target);
      } catch {}
      meta.content = target;
    }
  });

  window.addEventListener('storage', (ev) => {
    if (ev.key === 'sfv-color-scheme') {
      meta.content = ev.newValue === 'light' || ev.newValue === 'dark' ? ev.newValue : 'light dark';
    }
  });
}

function setupDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialogEl.addEventListener('pointerdown', (e) => {
    pressedOutside = outside(e, dialogEl);
  });
  dialogEl.addEventListener('pointerup', (e) => {
    if (pressedOutside && outside(e, dialogEl)) dialogEl.close();
  });
}

function applyStylePalette(palette) {
  activePalette = palette;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(palette.tokens)) {
    root.style.setProperty(k, v);
  }
  root.style.setProperty('--surface-stage', palette.stage);
  for (const btn of paletteBtnsEl.querySelectorAll('.palette-chip')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.paletteId === palette.id));
  }
}

async function fetchSvgSource(item) {
  if (svgCache.has(item.id)) return svgCache.get(item.id);
  const res = await fetch(`./${item.path}`);
  if (!res.ok) throw new Error(`Failed to fetch ${item.path}`);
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

function renderPaletteSwitcher() {
  paletteBtnsEl.replaceChildren();
  for (const pal of STYLE_PALETTES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'palette-chip';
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

function renderCategoryTabs() {
  const cats = ['all', ...(manifest?.categories ?? [])];
  categoryTabsEl.replaceChildren();
  for (const cat of cats) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'tab-pill';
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

function getFilteredVectors() {
  const q = activeQuery.trim().toLowerCase();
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
  inspectorStageEl.classList.toggle('is-isolating', Boolean(partId));
  for (const g of inspectorStageEl.querySelectorAll('svg g[id]')) {
    if (partId && g.id === partId) {
      g.setAttribute('data-highlighted', 'true');
    } else {
      g.removeAttribute('data-highlighted');
    }
  }
  for (const btn of inspectorPartsEl.querySelectorAll('.part-btn')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.partId === partId));
  }
}

async function openInspector(item) {
  activeVector = item;
  focusedPart = null;
  inspectorTitleEl.textContent = item.name;
  inspectorCatEl.textContent = item.category;
  inspectorDescEl.textContent = item.description;
  inspectorMetaEl.textContent = `${item.viewBox} · ${item.parts.length} layers · ${(item.bytes / 1024).toFixed(1)} KB`;
  inspectorStageEl.classList.remove('is-isolating', 'is-animating');
  toggleAnimBtn.textContent = 'Animate parts';
  clearPartBtn.hidden = true;

  inspectorPartsEl.replaceChildren();
  for (const part of item.parts) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'part-btn';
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
    span.className = 'mini-tag';
    span.textContent = tag;
    inspectorTagsEl.appendChild(span);
  }

  downloadBtn.href = `./${item.path}`;
  downloadBtn.download = `${item.id}.svg`;

  const svgText = await fetchSvgSource(item);
  const svgNode = parseSafeSvg(svgText);
  inspectorStageEl.replaceChildren();
  if (svgNode) inspectorStageEl.appendChild(svgNode);

  dialogEl.showModal();
}

function renderGrid() {
  const items = getFilteredVectors();
  statusEl.textContent = `Showing ${items.length} of ${manifest?.count ?? 0} rigged vectors`;
  emptyEl.hidden = items.length > 0;
  gridEl.replaceChildren();

  for (const item of items) {
    const card = document.createElement('article');
    card.className = 'vector-card';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'vector-preview-btn';
    previewBtn.setAttribute('aria-label', `Inspect ${item.name}`);
    previewBtn.addEventListener('click', () => void openInspector(item));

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
    const title = document.createElement('h2');
    title.className = 'card-title';
    title.textContent = item.name;
    const cat = document.createElement('span');
    cat.className = 'pill-badge';
    cat.textContent = item.category;
    head.append(title, cat);

    const desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = item.description;

    const partsRow = document.createElement('div');
    partsRow.className = 'card-parts';
    for (const p of item.parts.slice(0, 4)) {
      const chip = document.createElement('span');
      chip.className = 'mini-tag';
      chip.textContent = `#${p}`;
      partsRow.appendChild(chip);
    }
    if (item.parts.length > 4) {
      const more = document.createElement('span');
      more.className = 'mini-tag';
      more.textContent = `+${item.parts.length - 4}`;
      partsRow.appendChild(more);
    }

    const footer = document.createElement('div');
    footer.className = 'card-footer';
    const idBadge = document.createElement('span');
    idBadge.className = 'inspector-meta';
    idBadge.textContent = item.id;

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const inspectBtn = document.createElement('button');
    inspectBtn.type = 'button';
    inspectBtn.className = 'btn-secondary';
    inspectBtn.textContent = 'Inspect';
    inspectBtn.addEventListener('click', () => void openInspector(item));

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-primary';
    copyBtn.textContent = 'Copy SVG';
    copyBtn.addEventListener('click', async () => {
      const svgText = await fetchSvgSource(item);
      await copyText(svgText, `${item.id}.svg`);
    });

    actions.append(inspectBtn, copyBtn);
    footer.append(idBadge, actions);

    card.append(previewBtn, head, desc, partsRow, footer);
    gridEl.appendChild(card);
  }
}

async function init() {
  setupThemeToggle();
  setupDialogLightDismissFallback();
  renderPaletteSwitcher();
  applyStylePalette(STYLE_PALETTES[0]);

  document.getElementById('copy-index-url')?.addEventListener('click', (ev) => {
    const val = ev.currentTarget?.dataset?.copy;
    if (val) void copyText(val, 'index.json URL');
  });

  searchInputEl.addEventListener('input', () => {
    activeQuery = searchInputEl.value;
    renderGrid();
  });

  document.getElementById('clear-filters')?.addEventListener('click', () => {
    activeCategory = 'all';
    activeQuery = '';
    searchInputEl.value = '';
    renderCategoryTabs();
    renderGrid();
  });

  clearPartBtn.addEventListener('click', () => setFocusedPart(null));

  toggleAnimBtn.addEventListener('click', () => {
    const on = inspectorStageEl.classList.toggle('is-animating');
    toggleAnimBtn.textContent = on ? 'Stop demo' : 'Animate parts';
  });

  copySvgBtn.addEventListener('click', async () => {
    if (!activeVector) return;
    const svgText = await fetchSvgSource(activeVector);
    await copyText(svgText, `${activeVector.id}.svg`);
  });

  copyUrlBtn.addEventListener('click', () => {
    if (!activeVector) return;
    void copyText(activeVector.url, 'CDN URL');
  });

  copyImgBtn.addEventListener('click', () => {
    if (!activeVector) return;
    void copyText(`<img src="${activeVector.url}" alt="${activeVector.name}" width="512" height="512" />`, '<img> tag');
  });

  dialogEl.addEventListener('close', () => {
    dialogEl.returnValue = '';
    inspectorStageEl.classList.remove('is-animating', 'is-isolating');
  });

  try {
    const res = await fetch('./index.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    manifest = await res.json();
    countBadgeEl.textContent = `${manifest.count} vectors`;
    renderCategoryTabs();
    renderGrid();
  } catch (err) {
    statusEl.textContent = `Could not load index.json (${err instanceof Error ? err.message : 'network error'}).`;
  }
}

void init();
