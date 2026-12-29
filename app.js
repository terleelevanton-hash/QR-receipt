/* ============================================================
   QR-чек — превращаем мысль в кассовый чек с QR-кодом
   ============================================================ */

// UTF-8 поддержка для кириллицы в QR
qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const els = {
  store: $('store'), slogan: $('slogan'), cashier: $('cashier'),
  thought: $('thought'), theme: $('theme'), fontSize: $('fontSize'),
  rate: $('rate'), receipt: $('receipt'),
  printBtn: $('printBtn'), pngBtn: $('pngBtn'), copyBtn: $('copyBtn'),
  newBtn: $('newBtn'), randomBtn: $('randomBtn'), rerollBtn: $('rerollBtn'),
  toast: $('toast'),
};

// ---------- State ----------
const state = {
  rate: 1.5,
  number: randInt(100000, 999999),
  theme: 'white',
  fontSize: 13,
};

const THEMES = {
  white: { paper: '#fffdf7', ink: '#1a1a1a', muted: '#555555' },
  cream: { paper: '#f6ecd6', ink: '#2a2118', muted: '#6b5b3e' },
  pink:  { paper: '#ffeef4', ink: '#5a1f33', muted: '#a05f78' },
  mint:  { paper: '#e7f7ef', ink: '#16392c', muted: '#4d7a68' },
  dark:  { paper: '#15171c', ink: '#e9eef5', muted: '#8b93a3' },
};

const RANDOM_THOUGHTS = [
  'Идея: собрать все свои забытые хотелки в один список и вычеркнуть хотя бы три за неделю.',
  'А что если делать по 10 минут того, что страшно, каждое утро? Страх сточится, как камень о воду.',
  'Отпустить контроль — не значит сдаться. Это значит довериться процессу и посмотреть, что будет.',
  'Написать письмо себе через год. Напомнить, чего я хотел и кем мечтал стать.',
  'Маленькая радость сегодня: пройтись без телефона и просто послушать город.',
  'План: разбить огромную задачу на кусочки размером с конфету и съесть их по одному.',
  'Благодарность — это мускул. Качай его каждый вечер, перечисляя три хороших момента дня.',
  'Выучить что-то новое просто ради красоты процесса, а не ради результата или диплома.',
];

// ---------- Utils ----------
function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function money(n) { return n.toFixed(2).replace('.', ',') + ' ₽'; }
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function fmtDate(d) {
  const days = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ` +
         `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${days[d.getDay()]}`;
}

// ---------- Build receipt data ----------
function buildData() {
  const thought = els.thought.value.trim();
  const words = thought.length ? thought.split(/\s+/).filter(Boolean) : [];
  const rate = Math.max(0.1, parseFloat(els.rate.value) || 1.5);
  state.rate = rate;

  const items = words.map((w) => ({
    name: w,
    qty: 1,
    price: Math.max(0.5, w.length * rate),
  }));
  const subtotal = items.reduce((s, i) => s + i.price, 0);
  const tax = subtotal * 0.20;
  const total = subtotal + tax;

  // barcode pattern (stable per render)
  const bars = [];
  let bw = 0;
  let black = true;
  while (bw < 250) {
    const w = randInt(1, 4);
    bars.push({ w, black });
    bw += w;
    black = !black;
  }

  return {
    store: els.store.value.trim() || 'МАГАЗИН',
    slogan: els.slogan.value.trim(),
    cashier: els.cashier.value.trim(),
    thought,
    words, items, subtotal, tax, total,
    number: state.number,
    date: new Date(),
    bars,
  };
}

// ---------- Render HTML ----------
function makeQR(text, cellSize, margin) {
  const qr = qrcode(0, 'M');
  qr.addData(text.slice(0, 2000));
  qr.make();
  return { url: qr.createDataURL(cellSize, margin), qr };
}

function render() {
  const d = buildData();
  state.theme = els.theme.value;
  state.fontSize = parseInt(els.fontSize.value, 10);

  els.receipt.className = `receipt theme-${state.theme}`;
  els.receipt.dataset.font = state.fontSize;

  const thoughtLines = d.thought
    ? `<div class="r-thought">${escapeHtml(d.thought)}</div>`
    : `<div class="r-thought" style="opacity:.5">— пусто —</div>`;

  const itemsHtml = d.items.map((it) => `
    <div class="r-item">
      <span class="name" title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</span>
      <span class="price">${money(it.price)}</span>
    </div>`).join('');

  const qr = makeQR(d.thought || d.store, 4, 2);
  const qrImg = `<img src="${qr.url}" alt="QR с мыслью" />`;

  const barcodeHtml = d.bars.map((b) =>
    `<i style="width:${b.w}px;${b.black ? '' : 'background:transparent'}"></i>`).join('');

  els.receipt.innerHTML = `
    <div class="r-head">
      <div class="r-store">${escapeHtml(d.store)}</div>
      ${d.slogan ? `<div class="r-slogan">${escapeHtml(d.slogan)}</div>` : ''}
      <div class="r-meta">
        <span>ЧЕК №${d.number}</span>
        <span>${fmtDate(d.date)}</span>
      </div>
    </div>
    <hr class="r-rule double" />
    <div class="r-meta"><span>${escapeHtml(d.cashier)}</span><span>СМЕНА 1</span></div>
    <hr class="r-rule" />
    <div class="r-section-title">~ ВАША МЫСЛЬ ~</div>
    ${thoughtLines}
    <hr class="r-rule" />
    <div class="r-section-title">~ СМЕТА МЫСЛИ ~</div>
    ${itemsHtml || '<div class="r-sumline muted" style="justify-content:center">нет позиций</div>'}
    <hr class="r-rule" />
    <div class="r-sumline"><span>ПОЗИЦИЙ: ${d.items.length}</span><span>СИМВОЛОВ: ${d.thought.length}</span></div>
    <div class="r-sumline"><span>СУММА</span><span>${money(d.subtotal)}</span></div>
    <div class="r-sumline muted"><span>НДС 20%</span><span>${money(d.tax)}</span></div>
    <div class="r-total"><span>ИТОГО</span><span>${money(d.total)}</span></div>
    <hr class="r-rule double" />
    <div class="r-barcode">${barcodeHtml}</div>
    <div class="r-qr">
      ${qrImg}
      <div class="qr-cap">Отсканируйте, чтобы прочитать мысль целиком</div>
    </div>
    <div class="r-thanks">СПАСИБО ЗА ПОКУПКУ!</div>
    <div class="r-foot">${escapeHtml(d.store)} · свой чек на qr-receipt<br/>храните, перечитывайте, воплощайте</div>
  `;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// ---------- Toast ----------
let toastTimer;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 1800);
}

// ---------- Debounced render ----------
let renderTimer;
function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 120);
}

// ---------- PNG export (canvas) ----------
function exportPNG() {
  const d = buildData();
  const th = THEMES[state.theme];
  const fs = state.fontSize;
  const scale = 3;
  const W = 320, PADX = 18, PADT = 22, PADB = 26;

  const off = document.createElement('canvas');
  off.width = W * scale;
  off.height = 5000 * scale;
  const ctx = off.getContext('2d');
  ctx.scale(scale, scale);
  ctx.textBaseline = 'top';

  ctx.fillStyle = th.paper;
  ctx.fillRect(0, 0, W, 5000);

  let y = PADT;
  const cx = W / 2;

  function font(size, weight = 'normal') {
    ctx.font = `${weight} ${size}px "Courier New", Courier, monospace`;
  }
  function line(str, { x = PADX, align = 'left', color = th.ink, size = fs, weight = 'normal', gap = 1.35 } = {}) {
    font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
    y += size * gap;
  }
  function center(str, opts = {}) { line(str, { ...opts, x: cx, align: 'center' }); }
  function dashed(color = th.ink, opacity = 0.55) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(PADX, y + 4);
    ctx.lineTo(W - PADX, y + 4);
    ctx.stroke();
    ctx.restore();
    y += 10;
  }
  function doubleRule(color = th.ink, opacity = 0.7) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PADX, y + 3); ctx.lineTo(W - PADX, y + 3);
    ctx.moveTo(PADX, y + 6); ctx.lineTo(W - PADX, y + 6);
    ctx.stroke();
    ctx.restore();
    y += 11;
  }
  function wrap(str, maxW, size, weight = 'normal') {
    font(size, weight);
    const words = str.split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur); cur = w;
      } else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  // head
  center(d.store, { size: fs + 4, weight: 'bold' });
  if (d.slogan) { y += 2; center(d.slogan, { size: fs - 2, color: th.muted }); }
  y += 8;
  line(`ЧЕК №${d.number}`, { size: fs - 2, color: th.muted });
  line(fmtDate(d.date), { x: W - PADX, align: 'right', size: fs - 2, color: th.muted });
  y += 2;
  doubleRule();
  line(d.cashier, { size: fs - 2, color: th.muted });
  line('СМЕНА 1', { x: W - PADX, align: 'right', size: fs - 2, color: th.muted });
  y += 2;
  dashed();
  center('~ ВАША МЫСЛЬ ~', { weight: 'bold' });
  y += 2;
  // thought block
  font(fs - 0.5);
  const tl = wrap(d.thought || '— пусто —', W - 2 * PADX - 10, fs - 0.5);
  ctx.save();
  ctx.strokeStyle = th.ink; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(PADX, y); ctx.lineTo(PADX, y + tl.length * (fs - 0.5) * 1.45); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = th.ink;
  for (const l of tl) {
    ctx.textAlign = 'left';
    ctx.fillText(l, PADX + 8, y);
    y += (fs - 0.5) * 1.45;
  }
  y += 2;
  dashed();
  center('~ СМЕТА МЫСЛИ ~', { weight: 'bold' });
  y += 2;
  // items
  const priceW = 72;
  for (const it of d.items) {
    font(fs - 1);
    const maxName = W - 2 * PADX - priceW - 6;
    let nm = it.name;
    while (ctx.measureText(nm).width > maxName && nm.length > 1) nm = nm.slice(0, -1);
    if (nm !== it.name) nm = nm.slice(0, -1) + '…';
    ctx.textAlign = 'left'; ctx.fillStyle = th.ink;
    ctx.fillText(nm, PADX, y);
    ctx.textAlign = 'right';
    ctx.fillText(money(it.price), W - PADX, y);
    y += (fs - 1) * 1.3;
  }
  if (!d.items.length) center('нет позиций', { color: th.muted });
  y += 2;
  dashed();
  line(`ПОЗИЦИЙ: ${d.items.length}`, { size: fs - 1 });
  line(`СИМВОЛОВ: ${d.thought.length}`, { x: W - PADX, align: 'right', size: fs - 1 });
  y += 2;
  line('СУММА', { size: fs - 1 });
  line(money(d.subtotal), { x: W - PADX, align: 'right', size: fs - 1 });
  line('НДС 20%', { size: fs - 1, color: th.muted });
  line(money(d.tax), { x: W - PADX, align: 'right', size: fs - 1, color: th.muted });
  y += 2;
  line('ИТОГО', { size: fs + 2, weight: 'bold' });
  line(money(d.total), { x: W - PADX, align: 'right', size: fs + 2, weight: 'bold' });
  y += 2;
  doubleRule();

  // barcode
  const barH = 38, barTop = y + 4;
  let bx = PADX + (W - 2 * PADX - 250) / 2;
  let totalW = 0; d.bars.forEach(b => totalW += b.w);
  bx = PADX + Math.max(0, (W - 2 * PADX - totalW) / 2);
  ctx.fillStyle = th.ink;
  for (const b of d.bars) {
    if (b.black) ctx.fillRect(bx, barTop, b.w, barH);
    bx += b.w;
  }
  y = barTop + barH + 8;

  // QR
  const qr = qrcode(0, 'M');
  qr.addData((d.thought || d.store).slice(0, 2000));
  qr.make();
  const count = qr.getModuleCount();
  const qrSize = 132;
  const cell = qrSize / count;
  const qrX = (W - qrSize) / 2;
  const qrY = y;
  ctx.fillStyle = th.paper;
  ctx.fillRect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 8);
  ctx.fillStyle = th.ink;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) ctx.fillRect(qrX + c * cell, qrY + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  y = qrY + qrSize + 6;
  center('Отсканируйте, чтобы прочитать', { size: fs - 3, color: th.muted });
  center('мысль целиком', { size: fs - 3, color: th.muted });
  y += fs;
  center('СПАСИБО ЗА ПОКУПКУ!', { weight: 'bold' });
  y += fs * 1.2;
  center(`${d.store} · свой чек на qr-receipt`, { size: fs - 3, color: th.muted });
  center('храните, перечитывайте, воплощайте', { size: fs - 3, color: th.muted });

  const finalH = Math.ceil(y + PADB);
  const out = document.createElement('canvas');
  out.width = W * scale;
  out.height = finalH * scale;
  const octx = out.getContext('2d');
  octx.drawImage(off, 0, 0, W * scale, finalH * scale, 0, 0, W * scale, finalH * scale);

  out.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `чек-${d.number}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Чек сохранён как PNG');
  }, 'image/png');
}

// ---------- Actions ----------
function copyText() {
  const d = buildData();
  const lines = [];
  lines.push('        ' + d.store);
  if (d.slogan) lines.push('     ' + d.slogan);
  lines.push(`ЧЕК №${d.number}        ${fmtDate(d.date)}`);
  lines.push('------------------------------');
  lines.push(d.cashier + '   СМЕНА 1');
  lines.push('=== ВАША МЫСЛЬ ===');
  lines.push(d.thought);
  lines.push('=== СМЕТА МЫСЛИ ===');
  for (const it of d.items) lines.push(`${it.name}  ${money(it.price)}`);
  lines.push('------------------------------');
  lines.push(`ПОЗИЦИЙ: ${d.items.length}   СИМВОЛОВ: ${d.thought.length}`);
  lines.push(`СУММА            ${money(d.subtotal)}`);
  lines.push(`НДС 20%          ${money(d.tax)}`);
  lines.push(`ИТОГО            ${money(d.total)}`);
  lines.push('------------------------------');
  lines.push('СПАСИБО ЗА ПОКУПКУ!');
  lines.push('(мысль в QR-коде)');
  navigator.clipboard.writeText(lines.join('\n')).then(
    () => toast('Текст чека скопирован'),
    () => toast('Не удалось скопировать')
  );
}

// ---------- Events ----------
['store', 'slogan', 'cashier', 'thought', 'rate'].forEach((k) =>
  els[k].addEventListener('input', scheduleRender));
els.theme.addEventListener('change', render);
els.fontSize.addEventListener('change', render);

els.printBtn.addEventListener('click', () => window.print());
els.pngBtn.addEventListener('click', exportPNG);
els.copyBtn.addEventListener('click', copyText);
els.newBtn.addEventListener('click', () => {
  state.number = randInt(100000, 999999);
  render();
  toast('Новый номер чека');
});
els.rerollBtn.addEventListener('click', () => {
  els.rate.value = (Math.random() * 4 + 0.5).toFixed(1);
  scheduleRender();
  toast('Цены перемешаны');
});
els.randomBtn.addEventListener('click', () => {
  els.thought.value = RANDOM_THOUGHTS[randInt(0, RANDOM_THOUGHTS.length - 1)];
  state.number = randInt(100000, 999999);
  render();
  toast('Случайная мысль');
});

// ---------- Init ----------
render();
