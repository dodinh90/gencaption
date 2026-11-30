const W = 1080;
const H = 1920;
const STORAGE_URL = 'gencaption_api_url';
const STORAGE_TEMPLATE_ID = 'gencaption_template_id';

const GOOGLE_FONTS = [
  'Roboto',
  'Be Vietnam Pro',
  'Montserrat',
  'Lexend',
  'Bangers',
  'Pacifico',
  'Playfair Display',
  'Oswald',
  'Nunito',
  'Baloo 2',
];

const state = {
  apiUrl: localStorage.getItem(STORAGE_URL) || '',
  demoMode: false,
  templates: [],
  dataColumns: [],
  dataRows: [],
  currentTemplate: defaultTemplate(),
  selectedLayerId: null,
};

function defaultTemplate() {
  return {
    id: '',
    name: 'Mẫu mới',
    layers: [defaultLayer('{{tieu_de}}', { isFirst: true })],
  };
}

function defaultLayer(text = '{{tieu_de}}', opts = {}) {
  const isFirst = opts.isFirst === true;
  return {
    id: crypto.randomUUID(),
    text,
    x: (W - 920) / 2,
    marginTop: isFirst ? 200 : 32,
    width: 920,
    fontFamily: 'Be Vietnam Pro',
    fontSize: 56,
    color: '#ffffff',
    align: 'center',
    lineHeight: 1.25,
    stroke: { w: 3, color: '#000000' },
    shadow: { x: 0, y: 4, blur: 12, color: '#000000' },
    bg: { color: '', padding: 16, radius: 12 },
  };
}

function $(id) {
  return document.getElementById(id);
}

function setStatus(el, text, kind) {
  el.textContent = text;
  el.className = 'status' + (kind ? ` ${kind}` : '');
}

function resolvePlaceholders(text, row) {
  if (!text) return '';
  return text.replace(/\{\{\s*([\w]+)\s*\}\}/g, (_, key) => {
    if (row && key in row) return String(row[key] ?? '');
    return `{{${key}}}`;
  });
}

function parseColor(input, fallback = 'transparent') {
  if (!input || !String(input).trim()) return fallback;
  const s = String(input).trim();
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = s;
  return ctx.fillStyle === '#000000' && s.toLowerCase() !== '#000000' && !s.startsWith('rgb')
    ? fallback
    : s;
}

function slugify(str) {
  return (
    String(str || 'item')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40) || 'item'
  );
}

function wrapLines(ctx, text, maxWidth) {
  const paragraphs = String(text).split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${line} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) line = test;
      else {
        lines.push(line);
        line = words[i];
      }
    }
    lines.push(line);
  }
  return lines;
}

function measureBlock(ctx, lines, fontSize, lineHeight) {
  const lh = fontSize * lineHeight;
  return { height: lines.length * lh, lineStep: lh };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function ensureFonts(template) {
  const families = new Set(GOOGLE_FONTS);
  for (const layer of template.layers) {
    if (layer.fontFamily) families.add(layer.fontFamily);
  }
  const loads = [...families].map((f) =>
    document.fonts.load(`16px "${f}"`).catch(() => null)
  );
  await Promise.all(loads);
}

function drawLayer(ctx, layer, row, y) {
  const text = resolvePlaceholders(layer.text, row);
  const fontSize = layer.fontSize || 32;
  const lineHeight = layer.lineHeight || 1.2;
  const width = layer.width || 920;
  const fontFamily = layer.fontFamily || 'Be Vietnam Pro';
  const align = layer.align || 'left';

  ctx.font = `${fontSize}px "${fontFamily}", sans-serif`;
  ctx.textBaseline = 'top';

  const lines = wrapLines(ctx, text, width);
  const { height: blockH, lineStep } = measureBlock(ctx, lines, fontSize, lineHeight);
  const pad = layer.bg?.padding ?? 0;
  const bgColor = parseColor(layer.bg?.color, 'transparent');
  const radius = layer.bg?.radius ?? 0;
  const hasBg = bgColor !== 'transparent' && pad >= 0;

  const boxX = Number(layer.x) || 0;

  if (hasBg) {
    const bx = boxX - pad;
    const by = y - pad;
    const bw = width + pad * 2;
    const bh = blockH + pad * 2;
    ctx.save();
    ctx.fillStyle = bgColor;
    roundRectPath(ctx, bx, by, bw, bh, radius);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  const shadow = layer.shadow || {};
  if (shadow.blur || shadow.x || shadow.y) {
    ctx.shadowOffsetX = shadow.x || 0;
    ctx.shadowOffsetY = shadow.y || 0;
    ctx.shadowBlur = shadow.blur || 0;
    ctx.shadowColor = shadow.color || 'rgba(0,0,0,0.5)';
  }

  const strokeW = layer.stroke?.w || 0;
  const strokeColor = layer.stroke?.color || '#000';

  lines.forEach((line, i) => {
    const ly = y + i * lineStep;
    let lx = boxX;
    const tw = ctx.measureText(line).width;
    if (align === 'center') lx = boxX + (width - tw) / 2;
    if (align === 'right') lx = boxX + width - tw;

    ctx.fillStyle = layer.color || '#fff';

    if (strokeW > 0) {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = strokeColor;
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeText(line, lx, ly);
      ctx.shadowOffsetX = shadow.x || 0;
      ctx.shadowOffsetY = shadow.y || 0;
      ctx.shadowBlur = shadow.blur || 0;
      ctx.shadowColor = shadow.color || 'rgba(0,0,0,0.5)';
    }
    ctx.fillText(line, lx, ly);
  });

  ctx.restore();

  const topPad = hasBg ? pad : 0;
  const bottomPad = hasBg ? pad : 0;

  return {
    boxX: hasBg ? boxX - pad : boxX,
    boxY: y - topPad,
    width: hasBg ? width + pad * 2 : width,
    height: blockH + topPad + bottomPad,
    contentHeight: blockH + bottomPad,
  };
}

async function renderToCanvas(canvas, template, row) {
  await ensureFonts(template);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const bounds = [];
  let layoutY = 0;
  for (const layer of template.layers) {
    layoutY += Math.max(0, Number(layer.marginTop) || 0);
    const drawn = drawLayer(ctx, layer, row, layoutY);
    bounds.push({ layer, ...drawn });
    layoutY += drawn.contentHeight;
  }
  return bounds;
}

function getSampleRow() {
  const row = {};
  for (const col of state.dataColumns) {
    if (col === '_row') continue;
    row[col] = `[${col}]`;
  }
  if (!state.dataRows.length) {
    row.tieu_de = 'Tiêu đề mẫu tiếng Việt';
    row.noi_dung = 'Nội dung demo cho xem trước mẫu thiết kế.';
  } else {
    Object.assign(row, state.dataRows[0]);
  }
  return row;
}

/** X luôn là mé trái khung; mẫu cũ có thể lưu X là điểm neo theo căn lề. */
function normalizeLayerX_(layer) {
  const width = Number(layer.width) || 920;
  const x = Number(layer.x) || 0;
  const align = layer.align || 'left';
  const maxLeft = Math.max(0, W - width);
  if (align === 'center' && x > maxLeft) return Math.round(x - width / 2);
  if (align === 'right' && x > maxLeft) return Math.round(x - width);
  return x;
}

function normalizeTemplateFromJson(obj) {
  const t = defaultTemplate();
  if (!obj || typeof obj !== 'object') return t;
  t.id = obj.id || '';
  t.name = obj.name || 'Mẫu';
  if (Array.isArray(obj.layers) && obj.layers.length) {
    t.layers = obj.layers.map((l, i) => {
      const base = defaultLayer('{{tieu_de}}', { isFirst: i === 0 });
      const merged = {
        ...base,
        ...l,
        id: l.id || crypto.randomUUID(),
        stroke: { ...base.stroke, ...(l.stroke || {}) },
        shadow: { ...base.shadow, ...(l.shadow || {}) },
        bg: { ...base.bg, ...(l.bg || {}) },
      };
      if (merged.marginTop === undefined || merged.marginTop === null || merged.marginTop === '') {
        merged.marginTop = i === 0 ? Number(l.y ?? base.marginTop) : 32;
      } else {
        merged.marginTop = Number(merged.marginTop);
      }
      merged.x = normalizeLayerX_(merged);
      delete merged.y;
      return merged;
    });
  }
  return t;
}

async function apiGet(action) {
  const base = state.apiUrl.replace(/\/$/, '');
  if (!base) throw new Error('Chưa nhập URL Web App');
  const url = `${base}?action=${encodeURIComponent(action)}&t=${Date.now()}`;
  const res = await fetch(url);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Lỗi API');
  return data;
}

async function apiPost(body) {
  const base = state.apiUrl.replace(/\/$/, '');
  if (!base) throw new Error('Chưa nhập URL Web App');
  const res = await fetch(base, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Lỗi API');
  return data;
}

function loadDemoData() {
  state.demoMode = true;
  state.dataColumns = ['tieu_de', 'noi_dung'];
  state.dataRows = [
    { _row: 2, tieu_de: 'Bí quyết viral TikTok', noi_dung: 'Làm video ngắn chỉ trong 5 phút mỗi ngày.' },
    { _row: 3, tieu_de: 'Ảnh chữ trong suốt', noi_dung: 'Xuất hàng loạt PNG 1080×1920 cho Reels.' },
    { _row: 4, tieu_de: 'GenCaption + Sheets', noi_dung: 'Đồng bộ mẫu và dữ liệu qua Apps Script.' },
  ];
  state.templates = [
    {
      id: 'demo-1',
      name: 'Demo – Tiêu đề giữa',
      json: JSON.stringify(state.currentTemplate),
      updatedAt: '',
    },
  ];
}

async function refreshAllFromApi() {
  const [tRes, dRes] = await Promise.all([apiGet('templates'), apiGet('data')]);
  state.demoMode = false;
  state.templates = tRes.templates || [];
  state.dataColumns = dRes.columns || [];
  state.dataRows = dRes.rows || [];
}

function selectedLayer() {
  return state.currentTemplate.layers.find((l) => l.id === state.selectedLayerId);
}

function syncTemplateFromForm() {
  const layer = selectedLayer();
  if (!layer) return;

  layer.text = $('layer-text').value;
  layer.x = Number($('layer-x').value) || 0;
  layer.marginTop = Math.max(0, Number($('layer-margin-top').value) || 0);
  layer.width = Number($('layer-width').value) || 400;
  layer.fontFamily = $('layer-font').value;
  layer.fontSize = Number($('layer-fontsize').value) || 32;
  layer.color = $('layer-color').value;
  layer.align = $('layer-align').value;
  layer.lineHeight = Number($('layer-lineheight').value) || 1.2;
  layer.stroke.w = Number($('layer-stroke-w').value) || 0;
  layer.stroke.color = $('layer-stroke-color').value;
  layer.shadow.x = Number($('layer-shadow-x').value) || 0;
  layer.shadow.y = Number($('layer-shadow-y').value) || 0;
  layer.shadow.blur = Number($('layer-shadow-blur').value) || 0;
  layer.shadow.color = $('layer-shadow-color').value;
  layer.bg.color = $('layer-bg-color').value;
  layer.bg.padding = Number($('layer-bg-padding').value) || 0;
  layer.bg.radius = Number($('layer-bg-radius').value) || 0;

  state.currentTemplate.name = $('template-name').value || 'Mẫu mới';
}

function fillLayerForm(layer) {
  $('layer-form').hidden = !layer;
  $('no-layer-hint').hidden = !!layer;
  if (!layer) return;

  $('layer-text').value = layer.text;
  $('layer-x').value = layer.x;
  $('layer-margin-top').value = layer.marginTop ?? 0;
  $('layer-width').value = layer.width;
  $('layer-font').value = layer.fontFamily;
  $('layer-fontsize').value = layer.fontSize;
  $('layer-color').value = layer.color;
  $('layer-align').value = layer.align;
  $('layer-lineheight').value = layer.lineHeight;
  $('layer-stroke-w').value = layer.stroke.w;
  $('layer-stroke-color').value = layer.stroke.color;
  $('layer-shadow-x').value = layer.shadow.x;
  $('layer-shadow-y').value = layer.shadow.y;
  $('layer-shadow-blur').value = layer.shadow.blur;
  $('layer-shadow-color').value = layer.shadow.color;
  $('layer-bg-color').value = layer.bg.color;
  $('layer-bg-padding').value = layer.bg.padding;
  $('layer-bg-radius').value = layer.bg.radius;
}

function deleteLayerById(id) {
  if (!id) return;
  const layers = state.currentTemplate.layers;
  if (layers.length <= 1) {
    if (!confirm('Xóa lớp cuối cùng trong mẫu?')) return;
  } else if (!confirm('Xóa lớp này?')) {
    return;
  }
  state.currentTemplate.layers = layers.filter((l) => l.id !== id);
  if (state.selectedLayerId === id) {
    state.selectedLayerId = state.currentTemplate.layers[0]?.id || null;
    fillLayerForm(selectedLayer());
  }
  renderLayerList();
  redrawEditor();
}

function suggestCloneName(name) {
  const base = String(name || 'Mẫu')
    .trim()
    .replace(/\s*\(bản sao(?:\s*\d+)?\)\s*$/iu, '');
  return `${base} (bản sao)`;
}

function cloneCurrentTemplate() {
  syncTemplateFromForm();
  const src = state.currentTemplate;
  const layers = JSON.parse(JSON.stringify(src.layers)).map((l) => ({
    ...l,
    id: crypto.randomUUID(),
    stroke: { ...defaultLayer().stroke, ...(l.stroke || {}) },
    shadow: { ...defaultLayer().shadow, ...(l.shadow || {}) },
    bg: { ...defaultLayer().bg, ...(l.bg || {}) },
  }));
  if (!layers.length) {
    layers.push(defaultLayer('{{tieu_de}}', { isFirst: true }));
  }
  state.currentTemplate = {
    id: '',
    name: suggestCloneName(src.name),
    layers,
  };
  localStorage.removeItem(STORAGE_TEMPLATE_ID);
  $('template-select').value = '';
  $('template-name').value = state.currentTemplate.name;
  state.selectedLayerId = layers[0]?.id || null;
  fillLayerForm(selectedLayer());
  renderTemplateSelect();
  renderLayerList();
  redrawEditor();
}

function setSaveTemplateLoading(loading) {
  const btn = $('btn-save-template');
  const spinner = $('save-template-spinner');
  const label = $('save-template-label');
  btn.disabled = loading;
  btn.classList.toggle('is-loading', loading);
  spinner.hidden = !loading;
  label.textContent = loading ? 'Đang lưu…' : 'Lưu mẫu lên Sheets';
  $('btn-clone-template').disabled = loading;
  $('btn-delete-template').disabled = loading;
}

function loadTemplateIntoEditor(id) {
  if (!id) {
    state.currentTemplate = defaultTemplate();
    state.selectedLayerId = state.currentTemplate.layers[0]?.id || null;
    localStorage.removeItem(STORAGE_TEMPLATE_ID);
  } else {
    const t = state.templates.find((x) => x.id === id);
    if (!t) return false;
    let parsed;
    try {
      parsed = JSON.parse(t.json);
    } catch {
      parsed = {};
    }
    state.currentTemplate = normalizeTemplateFromJson({ ...parsed, id: t.id, name: t.name });
    state.selectedLayerId = state.currentTemplate.layers[0]?.id || null;
    localStorage.setItem(STORAGE_TEMPLATE_ID, id);
  }
  $('template-name').value = state.currentTemplate.name;
  fillLayerForm(selectedLayer());
  renderLayerList();
  redrawEditor();
  return true;
}

function buildLayersFromDataColumns() {
  const cols = state.dataColumns.filter((c) => c !== '_row');
  if (!cols.length) return false;
  state.currentTemplate.id = '';
  if (!state.currentTemplate.name || state.currentTemplate.name === 'Mẫu mới') {
    state.currentTemplate.name = 'Mẫu từ cột Data';
  }
  state.currentTemplate.layers = cols.map((col, i) => defaultLayer(`{{${col}}}`, { isFirst: i === 0 }));
  state.selectedLayerId = state.currentTemplate.layers[0]?.id || null;
  $('template-name').value = state.currentTemplate.name;
  fillLayerForm(selectedLayer());
  renderLayerList();
  redrawEditor();
  return true;
}

function pickDefaultTemplateRecord() {
  if (!state.templates.length) return null;
  const savedId = localStorage.getItem(STORAGE_TEMPLATE_ID);
  if (savedId) {
    const saved = state.templates.find((t) => t.id === savedId);
    if (saved) return saved;
  }
  return [...state.templates].sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  )[0];
}

async function syncFromGoogleSheets(statusEl) {
  if (!state.apiUrl) throw new Error('Chưa nhập URL Web App');
  state.apiUrl = $('api-url').value.trim();
  localStorage.setItem(STORAGE_URL, state.apiUrl);
  await refreshAllFromApi();
  state.demoMode = false;
  renderTemplateSelect();
  renderVarChips();
  const picked = pickDefaultTemplateRecord();
  if (picked) {
    $('template-select').value = picked.id;
    loadTemplateIntoEditor(picked.id);
  } else if (!buildLayersFromDataColumns()) {
    loadTemplateIntoEditor('');
    $('template-select').value = '';
  }
  const layerCount = state.currentTemplate.layers.length;
  if (statusEl) {
    setStatus(
      statusEl,
      `Đã tải ${state.templates.length} mẫu (${layerCount} lớp), ${state.dataRows.length} dòng Data.`,
      'ok'
    );
  }
  buildPreviewGrid();
}

function reorderLayersById(dragId, targetId) {
  if (!dragId || !targetId || dragId === targetId) return;
  const layers = state.currentTemplate.layers;
  const fromIdx = layers.findIndex((l) => l.id === dragId);
  const toIdx = layers.findIndex((l) => l.id === targetId);
  if (fromIdx < 0 || toIdx < 0) return;
  const [item] = layers.splice(fromIdx, 1);
  layers.splice(toIdx, 0, item);
  renderLayerList();
  redrawEditor();
}

function clearLayerDragOver() {
  $('layer-list').querySelectorAll('.layer-drag-over').forEach((el) => {
    el.classList.remove('layer-drag-over');
  });
}

function clearLayerDragUi() {
  clearLayerDragOver();
  $('layer-list').querySelectorAll('.layer-dragging').forEach((el) => {
    el.classList.remove('layer-dragging');
  });
}

function renderLayerList() {
  const ul = $('layer-list');
  ul.innerHTML = '';
  state.currentTemplate.layers.forEach((layer, idx) => {
    const li = document.createElement('li');
    li.className = 'layer-list-item';
    li.dataset.layerId = layer.id;

    const handle = document.createElement('span');
    handle.className = 'layer-drag-handle';
    handle.title = 'Kéo để đổi thứ tự';
    handle.setAttribute('role', 'button');
    handle.setAttribute('aria-label', `Kéo sắp xếp lớp ${idx + 1}`);
    handle.textContent = '⋮⋮';
    handle.draggable = true;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'layer-row-btn' + (layer.id === state.selectedLayerId ? ' active' : '');
    btn.innerHTML = `Lớp ${idx + 1}<span>${escapeHtml(layer.text)}</span>`;
    btn.addEventListener('click', () => {
      state.selectedLayerId = layer.id;
      fillLayerForm(layer);
      renderLayerList();
      redrawEditor();
    });

    handle.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', layer.id);
      e.dataTransfer.effectAllowed = 'move';
      li.classList.add('layer-dragging');
    });

    handle.addEventListener('dragend', () => {
      clearLayerDragUi();
    });

    li.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      clearLayerDragOver();
      li.classList.add('layer-drag-over');
    });

    li.addEventListener('dragleave', (e) => {
      if (!li.contains(e.relatedTarget)) li.classList.remove('layer-drag-over');
    });

    li.addEventListener('drop', (e) => {
      e.preventDefault();
      const dragId = e.dataTransfer.getData('text/plain');
      reorderLayersById(dragId, layer.id);
      clearLayerDragUi();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'layer-delete-btn';
    delBtn.title = 'Xóa lớp';
    delBtn.setAttribute('aria-label', `Xóa lớp ${idx + 1}`);
    delBtn.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteLayerById(layer.id);
    });

    li.appendChild(handle);
    li.appendChild(btn);
    li.appendChild(delBtn);
    ul.appendChild(li);
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderVarChips() {
  const wrap = $('var-chips');
  wrap.innerHTML = '';
  const cols = state.dataColumns.filter((c) => c !== '_row');
  if (!cols.length) {
    const p = document.createElement('span');
    p.className = 'hint';
    p.textContent = 'Tải sheet Data để chèn biến {{cột}}.';
    wrap.appendChild(p);
    return;
  }
  cols.forEach((col) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `{{${col}}}`;
    b.addEventListener('click', () => {
      const input = $('layer-text');
      input.value = (input.value + `{{${col}}}`).trim();
      syncTemplateFromForm();
      redrawEditor();
    });
    wrap.appendChild(b);
  });
}

function renderTemplateSelect() {
  const sel = $('template-select');
  const cur = state.currentTemplate.id;
  sel.innerHTML = '<option value="">— Mẫu mới —</option>';
  state.templates.forEach((t) => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.name;
    if (t.id === cur) opt.selected = true;
    sel.appendChild(opt);
  });
}

function populateFontSelect() {
  const sel = $('layer-font');
  sel.innerHTML = '';
  GOOGLE_FONTS.forEach((f) => {
    const opt = document.createElement('option');
    opt.value = f;
    opt.textContent = f;
    sel.appendChild(opt);
  });
}

let editorBounds = [];

async function redrawEditor() {
  const canvas = $('editor-canvas');
  editorBounds = await renderToCanvas(canvas, state.currentTemplate, getSampleRow());
}

function hitTestLayer(px, py) {
  const canvas = $('editor-canvas');
  const rect = canvas.getBoundingClientRect();
  const x = (px / rect.width) * W;
  const y = (py / rect.height) * H;
  for (let i = editorBounds.length - 1; i >= 0; i--) {
    const b = editorBounds[i];
    if (x >= b.boxX && x <= b.boxX + b.width && y >= b.boxY && y <= b.boxY + b.height) {
      return b.layer;
    }
  }
  return null;
}

async function buildPreviewGrid() {
  const grid = $('preview-grid');
  grid.innerHTML = '';
  const template = state.currentTemplate;
  const rows = state.dataRows;
  const showSafe = $('preview-safe-zone').checked;

  $('preview-summary').textContent =
    rows.length > 0
      ? `${rows.length} dòng dữ liệu · mẫu "${template.name}"`
      : 'Chưa có dữ liệu trong sheet Data (hoặc bấm Dùng dữ liệu demo).';

  if (!rows.length) return;

  await ensureFonts(template);

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    await renderToCanvas(c, template, row);
    const url = c.toDataURL('image/png');

    const fig = document.createElement('figure');
    fig.className = 'preview-item';
    const thumb = document.createElement('div');
    thumb.className = 'thumb-wrap';
    const img = document.createElement('img');
    img.src = url;
    img.alt = `Xem trước ${i + 1}`;
    thumb.appendChild(img);
    if (showSafe) {
      const sz = document.createElement('div');
      sz.className = 'safe-zone-overlay';
      thumb.appendChild(sz);
    }
    const cap = document.createElement('figcaption');
    const label =
      row.tieu_de ||
      row[state.dataColumns.find((c) => c !== '_row')] ||
      `Dòng ${row._row || i + 1}`;
    cap.textContent = `#${String(i + 1).padStart(3, '0')} · ${label}`;
    fig.appendChild(thumb);
    fig.appendChild(cap);
    grid.appendChild(fig);
  }
}

async function exportZip() {
  if (!state.dataRows.length) {
    alert('Không có dữ liệu để xuất. Tải sheet Data hoặc dùng demo.');
    return;
  }
  if (typeof JSZip === 'undefined') {
    alert('JSZip chưa tải. Kiểm tra kết nối mạng.');
    return;
  }

  const btn = $('btn-export-zip');
  btn.disabled = true;
  const prog = $('export-progress');
  const fill = $('export-progress-fill');
  const ptext = $('export-progress-text');
  prog.hidden = false;

  const zip = new JSZip();
  const template = state.currentTemplate;
  await ensureFonts(template);

  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;

  const total = state.dataRows.length;
  for (let i = 0; i < total; i++) {
    const row = state.dataRows[i];
    await renderToCanvas(off, template, row);
    const blob = await new Promise((resolve) => off.toBlob(resolve, 'image/png'));
    const label = row.tieu_de || row[state.dataColumns[0]] || `row_${i + 1}`;
    const name = `${String(i + 1).padStart(3, '0')}_${slugify(label)}.png`;
    zip.file(name, blob);
    const pct = Math.round(((i + 1) / total) * 100);
    fill.style.width = `${pct}%`;
    ptext.textContent = `Đang xuất ${i + 1} / ${total}…`;
    await new Promise((r) => setTimeout(r, 0));
  }

  ptext.textContent = 'Đang nén ZIP…';
  const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    fill.style.width = `${Math.round(meta.percent)}%`;
  });

  const a = document.createElement('a');
  a.href = URL.createObjectURL(zipBlob);
  a.download = 'gencaption.zip';
  a.click();
  URL.revokeObjectURL(a.href);

  ptext.textContent = 'Hoàn tất!';
  btn.disabled = false;
  setTimeout(() => {
    prog.hidden = true;
    fill.style.width = '0%';
  }, 2000);
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.tab === name);
  });
  document.querySelectorAll('.panel').forEach((p) => {
    const active = p.id === `panel-${name}`;
    p.classList.toggle('active', active);
    p.hidden = !active;
  });
  if (name === 'editor') redrawEditor();
  if (name === 'preview') buildPreviewGrid();
}

async function loadScriptSource() {
  const pre = $('script-source');
  try {
    const res = await fetch('./apps-script/Code.gs');
    if (res.ok) {
      pre.textContent = await res.text();
      return;
    }
  } catch {
    /* file:// hoặc chưa chạy qua HTTP server */
  }
  pre.textContent =
    '(Chạy app qua HTTP server để tự động tải mã — ví dụ: npx serve .)\n\n' +
    'Hoặc mở thủ công file apps-script/Code.gs trong thư mục dự án.';
}

function bindUi() {
  $('api-url').value = state.apiUrl;

  $('api-url').addEventListener('change', () => {
    state.apiUrl = $('api-url').value.trim();
    localStorage.setItem(STORAGE_URL, state.apiUrl);
  });

  $('btn-ping').addEventListener('click', async () => {
    state.apiUrl = $('api-url').value.trim();
    localStorage.setItem(STORAGE_URL, state.apiUrl);
    const st = $('connect-status');
    try {
      const data = await apiGet('ping');
      setStatus(st, data.message || 'Kết nối thành công. Đang tải dữ liệu…', 'ok');
      await syncFromGoogleSheets(st);
    } catch (e) {
      setStatus(st, e.message, 'err');
    }
  });

  $('btn-reload').addEventListener('click', async () => {
    const st = $('connect-status');
    try {
      if (!state.apiUrl && !state.demoMode) throw new Error('Nhập URL hoặc dùng demo.');
      if (state.apiUrl) await syncFromGoogleSheets(st);
      else {
        renderTemplateSelect();
        renderVarChips();
        buildPreviewGrid();
        setStatus(st, 'Đang dùng dữ liệu demo.', 'ok');
      }
    } catch (e) {
      setStatus(st, e.message, 'err');
    }
  });

  $('btn-demo').addEventListener('click', () => {
    loadDemoData();
    renderTemplateSelect();
    renderVarChips();
    setStatus($('connect-status'), 'Đang dùng dữ liệu demo (không ghi Sheets).', 'ok');
    buildPreviewGrid();
  });

  $('btn-copy-script').addEventListener('click', async () => {
    const text = $('script-source').textContent;
    try {
      await navigator.clipboard.writeText(text);
      $('btn-copy-script').textContent = 'Đã sao chép!';
      setTimeout(() => {
        $('btn-copy-script').textContent = 'Sao chép mã';
      }, 2000);
    } catch {
      alert('Không sao chép được — chọn và Ctrl+C trong hộp mã.');
    }
  });

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  $('template-name').addEventListener('input', () => {
    state.currentTemplate.name = $('template-name').value;
  });

  $('template-select').addEventListener('change', () => {
    loadTemplateIntoEditor($('template-select').value || '');
  });

  $('btn-clone-template').addEventListener('click', () => {
    cloneCurrentTemplate();
  });

  $('btn-save-template').addEventListener('click', async () => {
    syncTemplateFromForm();
    if (state.demoMode || !state.apiUrl) {
      alert('Cần URL Web App thật để lưu lên Google Sheets (không ở chế độ demo).');
      return;
    }
    setSaveTemplateLoading(true);
    try {
      const payload = {
        action: 'saveTemplate',
        id: state.currentTemplate.id || '',
        name: state.currentTemplate.name,
        json: JSON.stringify({
          layers: state.currentTemplate.layers,
        }),
      };
      const res = await apiPost(payload);
      state.currentTemplate.id = res.id;
      await refreshAllFromApi();
      renderTemplateSelect();
      $('template-select').value = res.id;
      loadTemplateIntoEditor(res.id);
      const ts = $('template-save-status');
      ts.textContent = 'Đã lưu mẫu lên Google Sheets.';
      ts.classList.add('ok');
      setTimeout(() => {
        ts.textContent = '';
        ts.classList.remove('ok');
      }, 3000);
    } catch (e) {
      alert(e.message);
    } finally {
      setSaveTemplateLoading(false);
    }
  });

  $('btn-delete-template').addEventListener('click', async () => {
    const id = state.currentTemplate.id;
    if (!id) return;
    if (!confirm('Xóa mẫu này khỏi Google Sheets?')) return;
    if (state.demoMode) {
      state.templates = state.templates.filter((t) => t.id !== id);
      state.currentTemplate = defaultTemplate();
      renderTemplateSelect();
      renderLayerList();
      redrawEditor();
      return;
    }
    try {
      await apiPost({ action: 'deleteTemplate', id });
      await refreshAllFromApi();
      state.currentTemplate = defaultTemplate();
      $('template-name').value = state.currentTemplate.name;
      renderTemplateSelect();
      renderLayerList();
      redrawEditor();
    } catch (e) {
      alert(e.message);
    }
  });

  $('btn-add-layer').addEventListener('click', () => {
    const col = state.dataColumns.find((c) => c !== '_row') || 'tieu_de';
    const layer = defaultLayer(`{{${col}}}`, {
      isFirst: state.currentTemplate.layers.length === 0,
    });
    state.currentTemplate.layers.push(layer);
    state.selectedLayerId = layer.id;
    fillLayerForm(layer);
    renderLayerList();
    redrawEditor();
  });

  function moveLayer(delta) {
    const id = state.selectedLayerId;
    if (!id) return;
    const layers = state.currentTemplate.layers;
    const idx = layers.findIndex((l) => l.id === id);
    const next = idx + delta;
    if (idx < 0 || next < 0 || next >= layers.length) return;
    const tmp = layers[idx];
    layers[idx] = layers[next];
    layers[next] = tmp;
    renderLayerList();
    redrawEditor();
  }

  $('btn-layer-up').addEventListener('click', () => moveLayer(-1));
  $('btn-layer-down').addEventListener('click', () => moveLayer(1));

  $('btn-dup-layer').addEventListener('click', () => {
    const layer = selectedLayer();
    if (!layer) return;
    const copy = JSON.parse(JSON.stringify(layer));
    copy.id = crypto.randomUUID();
    copy.marginTop = 32;
    state.currentTemplate.layers.push(copy);
    state.selectedLayerId = copy.id;
    fillLayerForm(copy);
    renderLayerList();
    redrawEditor();
  });

  $('btn-del-layer').addEventListener('click', () => {
    if (state.selectedLayerId) deleteLayerById(state.selectedLayerId);
  });

  const formIds = [
    'layer-text',
    'layer-x',
    'layer-margin-top',
    'layer-width',
    'layer-font',
    'layer-fontsize',
    'layer-color',
    'layer-align',
    'layer-lineheight',
    'layer-stroke-w',
    'layer-stroke-color',
    'layer-shadow-x',
    'layer-shadow-y',
    'layer-shadow-blur',
    'layer-shadow-color',
    'layer-bg-color',
    'layer-bg-padding',
    'layer-bg-radius',
  ];
  formIds.forEach((fid) => {
    $(fid).addEventListener('input', () => {
      syncTemplateFromForm();
      redrawEditor();
    });
    $(fid).addEventListener('change', () => {
      syncTemplateFromForm();
      redrawEditor();
    });
  });

  const canvas = $('editor-canvas');
  canvas.addEventListener('mousedown', (e) => {
    const layer = hitTestLayer(e.offsetX, e.offsetY);
    if (layer) {
      state.selectedLayerId = layer.id;
      fillLayerForm(layer);
      renderLayerList();
    }
  });

  $('editor-safe-zone').addEventListener('change', () => {
    $('editor-safe').hidden = !$('editor-safe-zone').checked;
  });

  $('preview-safe-zone').addEventListener('change', buildPreviewGrid);
  $('btn-export-zip').addEventListener('click', exportZip);
}

async function init() {
  populateFontSelect();
  state.selectedLayerId = state.currentTemplate.layers[0].id;
  $('template-name').value = state.currentTemplate.name;
  fillLayerForm(selectedLayer());
  renderLayerList();
  renderVarChips();
  await loadScriptSource();
  bindUi();
  await redrawEditor();

  if (!state.apiUrl) {
    loadDemoData();
    renderTemplateSelect();
    renderVarChips();
    setStatus(
      $('connect-status'),
      'Chưa có URL — đang dùng dữ liệu demo. Nhập URL Apps Script để kết nối Sheets.',
      ''
    );
  } else {
    try {
      await syncFromGoogleSheets($('connect-status'));
    } catch (e) {
      setStatus($('connect-status'), e.message, 'err');
    }
  }
}

init();