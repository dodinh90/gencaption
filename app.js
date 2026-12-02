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
  excludedExportKeys: new Set(),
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
    bg: { color: '', padding: 16, radius: 12, border: { w: 0, color: '#ffffff' } },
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

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((x) => {
        const h = Math.max(0, Math.min(255, x)).toString(16);
        return h.length === 1 ? `0${h}` : h;
      })
      .join('')
  );
}

function parseBgColor(input) {
  const s = String(input || '').trim();
  if (!s) return { hex: '#000000', alpha: 0 };
  const rgba = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgba) {
    const r = Number(rgba[1]);
    const g = Number(rgba[2]);
    const b = Number(rgba[3]);
    const a = rgba[4] !== undefined ? Number(rgba[4]) : 1;
    return { hex: rgbToHex(r, g, b), alpha: Math.min(1, Math.max(0, a)) };
  }
  if (/^#[0-9a-f]{8}$/i.test(s)) {
    const a = parseInt(s.slice(7, 9), 16) / 255;
    return { hex: s.slice(0, 7).toLowerCase(), alpha: a };
  }
  if (/^#[0-9a-f]{6}$/i.test(s)) {
    return { hex: s.toLowerCase(), alpha: 1 };
  }
  const ctx = document.createElement('canvas').getContext('2d');
  try {
    ctx.fillStyle = s;
    if (ctx.fillStyle.startsWith('#')) {
      return { hex: ctx.fillStyle, alpha: 1 };
    }
  } catch {
    /* bỏ qua */
  }
  return { hex: '#000000', alpha: 0.5 };
}

function composeBgColor(hex, alphaPercent) {
  const a = Number(alphaPercent) / 100;
  if (!Number.isFinite(a) || a <= 0) return '';
  const hex6 = String(hex || '#000000').slice(0, 7);
  if (a >= 0.999) return hex6;
  const m = hex6.match(/^#([0-9a-f]{6})$/i);
  if (!m) return '';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${Math.round(a * 100) / 100})`;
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

function hasRichMarkup(text) {
  return /\[#([0-9a-fA-F]{3,8})\]/.test(String(text ?? ''));
}

function normalizeHexColor(raw) {
  const h = String(raw || '').replace(/^#/, '').toLowerCase();
  if (h.length === 3) return `#${h
    .split('')
    .map((c) => c + c)
    .join('')}`;
  if (h.length === 6 || h.length === 8) return `#${h}`;
  return `#${h.slice(0, 6)}`;
}

function parseRichSegments(input, defaultColor) {
  const s = String(input ?? '');
  const segments = [];
  let pos = 0;
  let color = defaultColor;

  while (pos < s.length) {
  const rest = s.slice(pos);
    const open = rest.match(/^\[#([0-9a-fA-F]{3,8})\]/);
    if (open) {
      color = normalizeHexColor(open[1]);
      pos += open[0].length;
      continue;
    }
    const close = rest.match(/^\[\/#?\]/);
    if (close) {
      color = defaultColor;
      pos += close[0].length;
      continue;
    }
    let nextSpecial = s.length;
    const bracket = s.indexOf('[', pos);
    if (bracket >= pos) nextSpecial = bracket;
    const chunk = s.slice(pos, nextSpecial);
    if (chunk) segments.push({ text: chunk, color });
    pos = nextSpecial === s.length ? s.length : bracket;
  }

  return mergeAdjacentRichSegments(segments);
}

function mergeAdjacentRichSegments(segments) {
  const out = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const last = out[out.length - 1];
    if (last && last.color === seg.color) last.text += seg.text;
    else out.push({ text: seg.text, color: seg.color });
  }
  return out;
}

function richTokensFromSegments(segments) {
  const tokens = [];
  for (const seg of segments) {
    const parts = seg.text.split(/(\s+)/);
    for (const p of parts) {
      if (!p) continue;
      tokens.push({
        text: p,
        color: seg.color,
        isSpace: /^\s+$/.test(p),
      });
    }
  }
  return tokens;
}

function measureRichRuns(ctx, runs) {
  return runs.reduce((w, r) => w + ctx.measureText(r.text).width, 0);
}

function mergeTokenRuns(tokens) {
  const out = [];
  for (const t of tokens) {
    if (!t.text) continue;
    const last = out[out.length - 1];
    if (last && last.color === t.color) last.text += t.text;
    else out.push({ text: t.text, color: t.color });
  }
  return out;
}

function breakOversizedToken(ctx, token, maxWidth) {
  const lines = [];
  let chunk = '';
  for (const ch of token.text) {
    const trial = chunk + ch;
    if (ctx.measureText(trial).width <= maxWidth || chunk === '') chunk = trial;
    else {
      lines.push(mergeTokenRuns([{ text: chunk, color: token.color }]));
      chunk = ch;
    }
  }
  return { lines, remainder: chunk ? mergeTokenRuns([{ text: chunk, color: token.color }]) : null };
}

function wrapRichTokens(ctx, tokens, maxWidth) {
  const lines = [];
  let current = [];

  const pushLine = () => {
    if (!current.length) return;
    while (current[0]?.isSpace) current.shift();
    if (current.length) lines.push(mergeTokenRuns(current));
    current = [];
  };

  for (const token of tokens) {
    if (token.isSpace && current.length === 0) continue;

    const trial = [...current, token];
    const w = measureRichRuns(ctx, mergeTokenRuns(trial));

    if (w <= maxWidth) {
      current = trial;
      continue;
    }

    if (current.length) {
      pushLine();
    }

    if (!token.isSpace && ctx.measureText(token.text).width > maxWidth) {
      const { lines: broken, remainder } = breakOversizedToken(ctx, token, maxWidth);
      lines.push(...broken);
      if (remainder) current = remainder.map((r) => ({ ...r, isSpace: false }));
    } else {
      current = [token];
    }
  }
  pushLine();
  return lines;
}

function buildRichLines(ctx, text, maxWidth, defaultColor) {
  const paragraphs = String(text).split('\n');
  const allLines = [];

  for (const para of paragraphs) {
    if (para === '') {
      allLines.push([]);
      continue;
    }
    const segments = parseRichSegments(para, defaultColor);
    const tokens = richTokensFromSegments(segments);
    allLines.push(...wrapRichTokens(ctx, tokens, maxWidth));
  }

  return allLines;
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

function drawPlainLine(ctx, line, lx, ly, fillColor, strokeW, strokeColor, shadow) {
  ctx.fillStyle = fillColor;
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
}

function drawRichRunsLine(ctx, runs, lx, ly, strokeW, strokeColor, shadow) {
  let x = lx;
  for (const run of runs) {
    if (!run.text) continue;
    ctx.fillStyle = run.color;
    if (strokeW > 0) {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = strokeColor;
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeText(run.text, x, ly);
      ctx.shadowOffsetX = shadow.x || 0;
      ctx.shadowOffsetY = shadow.y || 0;
      ctx.shadowBlur = shadow.blur || 0;
      ctx.shadowColor = shadow.color || 'rgba(0,0,0,0.5)';
    }
    ctx.fillText(run.text, x, ly);
    x += ctx.measureText(run.text).width;
  }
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

  const defaultColor = layer.color || '#ffffff';
  const useRich = hasRichMarkup(text);
  const richLines = useRich ? buildRichLines(ctx, text, width, defaultColor) : null;
  const plainLines = useRich ? null : wrapLines(ctx, text, width);
  const lineCount = useRich ? richLines.length : plainLines.length;
  const lineStep = fontSize * lineHeight;
  const blockH = lineCount * lineStep;
  const pad = Math.max(0, layer.bg?.padding ?? 0);
  const bgColor = parseColor(layer.bg?.color, 'transparent');
  const hasFill = Boolean(String(layer.bg?.color || '').trim()) && bgColor !== 'transparent';
  const radius = layer.bg?.radius ?? 0;
  const borderW = Math.max(0, Number(layer.bg?.border?.w) || 0);
  const borderColor = parseColor(layer.bg?.border?.color, '#ffffff');
  const showFrame = hasFill || borderW > 0;

  const boxX = Number(layer.x) || 0;

  if (showFrame) {
    const bx = boxX - pad;
    const by = y - pad;
    const bw = width + pad * 2;
    const bh = blockH + pad * 2;
    ctx.save();
    roundRectPath(ctx, bx, by, bw, bh, radius);
    if (hasFill) {
      ctx.fillStyle = bgColor;
      ctx.fill();
    }
    if (borderW > 0) {
      ctx.lineWidth = borderW;
      ctx.strokeStyle = borderColor;
      ctx.stroke();
    }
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

  if (useRich) {
    richLines.forEach((runs, i) => {
      const ly = y + i * lineStep;
      const tw = measureRichRuns(ctx, runs);
      let lx = boxX;
      if (align === 'center') lx = boxX + (width - tw) / 2;
      if (align === 'right') lx = boxX + width - tw;
      if (runs.length) drawRichRunsLine(ctx, runs, lx, ly, strokeW, strokeColor, shadow);
    });
  } else {
    plainLines.forEach((line, i) => {
      const ly = y + i * lineStep;
      let lx = boxX;
      const tw = ctx.measureText(line).width;
      if (align === 'center') lx = boxX + (width - tw) / 2;
      if (align === 'right') lx = boxX + width - tw;
      drawPlainLine(ctx, line, lx, ly, defaultColor, strokeW, strokeColor, shadow);
    });
  }

  ctx.restore();

  const topPad = showFrame ? pad : 0;
  const bottomPad = showFrame ? pad : 0;

  return {
    boxX: showFrame ? boxX - pad : boxX,
    boxY: y - topPad,
    width: showFrame ? width + pad * 2 : width,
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
    row.noi_dung =
      '[#E53935]Ví dụ rich text:[/] phần sau dùng màu chữ mặc định của lớp.';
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
        bg: {
        ...base.bg,
        ...(l.bg || {}),
        border: { ...base.bg.border, ...(l.bg && l.bg.border ? l.bg.border : {}) },
      },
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

function rowExportKey(row, index) {
  const r = row._row;
  if (r !== undefined && r !== null && String(r).trim() !== '') return `r${r}`;
  return `i${index}`;
}

function clearExportExclusions() {
  state.excludedExportKeys = new Set();
}

function getRowsForExport() {
  return state.dataRows
    .map((row, index) => ({ row, index, key: rowExportKey(row, index) }))
    .filter((item) => !state.excludedExportKeys.has(item.key));
}

function excludeExportRow(key) {
  state.excludedExportKeys.add(key);
  buildPreviewGrid();
}

const PREVIEW_DELETE_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';

function loadDemoData() {
  clearExportExclusions();
  state.demoMode = true;
  state.dataColumns = ['tieu_de', 'noi_dung'];
  state.dataRows = [
    {
      _row: 2,
      tieu_de: 'Bí quyết viral TikTok',
      noi_dung:
        '[#E53935]MÙNG 1 THÁNG CHẠP:[/] Làm video ngắn chỉ trong 5 phút mỗi ngày.',
    },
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
  clearExportExclusions();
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
  if (!layer.bg.border) layer.bg.border = { w: 0, color: '#ffffff' };
  layer.bg.color = composeBgColor($('layer-bg-color-picker').value, $('layer-bg-opacity').value);
  layer.bg.padding = Number($('layer-bg-padding').value) || 0;
  layer.bg.radius = Number($('layer-bg-radius').value) || 0;
  layer.bg.border.w = Number($('layer-bg-border-w').value) || 0;
  layer.bg.border.color = $('layer-bg-border-color').value;
  $('layer-bg-opacity-val').textContent = `${$('layer-bg-opacity').value}%`;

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
  const bgUi = parseBgColor(layer.bg.color);
  $('layer-bg-color-picker').value = bgUi.hex;
  $('layer-bg-opacity').value = Math.round(bgUi.alpha * 100);
  $('layer-bg-opacity-val').textContent = `${Math.round(bgUi.alpha * 100)}%`;
  $('layer-bg-padding').value = layer.bg.padding;
  $('layer-bg-radius').value = layer.bg.radius;
  if (!layer.bg.border) layer.bg.border = { w: 0, color: '#ffffff' };
  $('layer-bg-border-w').value = layer.bg.border.w ?? 0;
  $('layer-bg-border-color').value = layer.bg.border.color || '#ffffff';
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
    bg: {
      ...defaultLayer().bg,
      ...(l.bg || {}),
      border: { ...defaultLayer().bg.border, ...(l.bg && l.bg.border ? l.bg.border : {}) },
    },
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

function setGlobalLoading(loading, message = 'Đang tải…') {
  const el = $('global-loading');
  const text = $('global-loading-text');
  if (!el) return;
  text.textContent = message;
  el.hidden = !loading;
  document.body.classList.toggle('global-loading-open', loading);
  const ping = $('btn-ping');
  const reload = $('btn-reload');
  if (ping) ping.disabled = loading;
  if (reload) reload.disabled = loading;
}

function setSaveTemplateLoading(loading) {
  const btn = $('btn-save-template');
  const label = $('save-template-label');
  btn.disabled = loading;
  btn.classList.toggle('is-loading', loading);
  btn.setAttribute('aria-busy', loading ? 'true' : 'false');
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
  const toExport = getRowsForExport();
  const excluded = state.excludedExportKeys.size;

  if (!rows.length) {
    $('preview-summary').textContent =
      'Chưa có dữ liệu trong sheet Data (hoặc bấm Dùng dữ liệu demo).';
    $('btn-export-zip').disabled = true;
    return;
  }

  let summary = `${toExport.length} / ${rows.length} ảnh sẽ xuất · mẫu "${template.name}"`;
  if (excluded > 0) summary += ` · đã loại ${excluded}`;
  $('preview-summary').textContent = summary;
  $('btn-export-zip').disabled = toExport.length === 0;

  if (!toExport.length) {
    const p = document.createElement('p');
    p.className = 'hint preview-empty';
    p.textContent = 'Tất cả ảnh đã bị loại. Tải lại dữ liệu để khôi phục danh sách.';
    grid.appendChild(p);
    return;
  }

  await ensureFonts(template);

  for (let n = 0; n < toExport.length; n++) {
    const { row, index, key } = toExport[n];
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
    img.alt = `Xem trước ${n + 1}`;
    thumb.appendChild(img);
    if (showSafe) {
      const sz = document.createElement('div');
      sz.className = 'safe-zone-overlay';
      thumb.appendChild(sz);
    }
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'preview-delete-btn';
    delBtn.title = 'Loại khỏi danh sách xuất';
    delBtn.setAttribute('aria-label', `Loại ảnh ${n + 1} khỏi xuất`);
    delBtn.innerHTML = PREVIEW_DELETE_ICON;
    delBtn.addEventListener('click', () => excludeExportRow(key));
    thumb.appendChild(delBtn);
    const cap = document.createElement('figcaption');
    const label =
      row.tieu_de ||
      row[state.dataColumns.find((c) => c !== '_row')] ||
      `Dòng ${row._row ?? index + 1}`;
    cap.textContent = `#${String(n + 1).padStart(3, '0')} · ${label}`;
    fig.appendChild(thumb);
    fig.appendChild(cap);
    grid.appendChild(fig);
  }
}

async function exportZip() {
  const items = getRowsForExport();
  if (!state.dataRows.length) {
    alert('Không có dữ liệu để xuất. Tải sheet Data hoặc dùng demo.');
    return;
  }
  if (!items.length) {
    alert('Không còn ảnh nào để xuất. Tải lại dữ liệu hoặc bỏ loại trừ.');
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

  const total = items.length;
  for (let i = 0; i < total; i++) {
    const row = items[i].row;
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
  const embedded = typeof window.APPS_SCRIPT_SOURCE === 'string' ? window.APPS_SCRIPT_SOURCE : '';

  if (location.protocol === 'http:' || location.protocol === 'https:') {
    try {
      const res = await fetch('./apps-script/Code.gs');
      if (res.ok) {
        pre.textContent = await res.text();
        return;
      }
    } catch {
      /* bỏ qua, dùng bản nhúng */
    }
  }

  if (embedded) {
    pre.textContent = embedded;
    return;
  }

  pre.textContent =
    'Không tải được mã Apps Script. Thêm file apps-script-source.js cạnh app.js (hoặc mở qua GitHub Pages / HTTP server).';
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
    setGlobalLoading(true, 'Đang kiểm tra kết nối…');
    try {
      const data = await apiGet('ping');
      setStatus(st, data.message || 'Kết nối thành công. Đang tải dữ liệu…', 'ok');
      setGlobalLoading(true, 'Đang tải dữ liệu từ Google Sheets…');
      await syncFromGoogleSheets(st);
    } catch (e) {
      setStatus(st, e.message, 'err');
    } finally {
      setGlobalLoading(false);
    }
  });

  $('btn-reload').addEventListener('click', async () => {
    const st = $('connect-status');
    setGlobalLoading(true, 'Đang tải lại dữ liệu…');
    try {
      state.apiUrl = $('api-url').value.trim();
      localStorage.setItem(STORAGE_URL, state.apiUrl);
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
    } finally {
      setGlobalLoading(false);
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
    'layer-bg-color-picker',
    'layer-bg-opacity',
    'layer-bg-padding',
    'layer-bg-radius',
    'layer-bg-border-w',
    'layer-bg-border-color',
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