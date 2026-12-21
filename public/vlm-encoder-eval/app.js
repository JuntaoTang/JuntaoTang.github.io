'use strict';
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const DATA = window.VLM_RESULTS;
const encoders = Object.entries(DATA.encoders).map(([id, encoder]) => ({ id, ...encoder }));
const labels = { qwen25: 'Qwen2.5-1.5B', qwen3: 'Qwen3-1.7B', smollm2: 'SmolLM2-1.7B' };
const shortLabels = { qwen25: 'Qwen2.5', qwen3: 'Qwen3', smollm2: 'SmolLM2' };
const llms = ['qwen25', 'qwen3', 'smollm2'];
const benchmarkLabels = {
  MMMU_TEST: 'MMMU',
  MMBench_TEST_EN_V11: 'MMBench',
  VQAv2_VAL: 'VQAv2',
  ScienceQA_VAL: 'ScienceQA',
  ChartQA_TEST: 'ChartQA',
  DocVQA_VAL: 'DocVQA',
  TextVQA_VAL: 'TextVQA',
  POPE: 'POPE',
  GQA_TestDev_Balanced: 'GQA',
  MSCOCO_KARPATHY_TEST: 'MSCOCO',
  FLICKR30K_KARPATHY_TEST: 'Flickr30K',
};
const typeLabel = (e) =>
  e.type === 'Lang.' ? 'Language-supervised' : e.type === 'SSL' ? 'Self-supervised' : 'Discrete';

const escapeHtml = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const scoreOf = (e, llm, metric = 'average') =>
  metric === 'average' ? e.llms[llm].average : e.llms[llm].scores[metric];

// Keep every experiment addressable, with independent controls for playback and the target LLM.
const families = [
  ['SigLIP2', /^siglip2/],
  ['MetaCLIP 2', /^mc2/],
  ['MetaCLIP', /^mc1/],
  ['CLIP + PE', /^(clip|pe_)/],
  ['DINO 1–3', /^dino/],
  ['Web-SSL', /^webssl/],
  ['EUPE', /^eupe/],
  ['Other SSL', /^(pixio|ijepa|raev2)/],
  ['Discrete', /^(toklip|uniar|unitok|vilau)/],
];
const colors = { 'Lang.': '#477bbd', SSL: '#208675', Discrete: '#d18430' };
const cssType = (e) => ({ 'Lang.': 'lang', SSL: 'ssl', Discrete: 'disc' })[e.type];
const pool = [];
for (const [name, pattern] of families) {
  const group = encoders.filter((e) => pattern.test(e.id));
  const row = document.createElement('div');
  row.className = 'family ' + cssType(group[0]);
  row.innerHTML = '<span>' + name + '</span><small>' + group.length + '</small>';
  for (const e of group) {
    const button = document.createElement('button');
    button.className = 'node';
    button.setAttribute('aria-label', e.display_name);
    button.dataset.encoder = e.id;
    row.append(button);
    pool.push({ ...e, button });
  }
  $('#families').append(row);
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let llm = 'qwen25',
  active = pool.findIndex((e) => e.id === 'mc2_g14_378'),
  hover = null;
let paused = reduced.matches,
  cycle = true,
  reading = false,
  visible = false,
  elapsed = 0,
  time = 0,
  last = 0,
  frame = 0;
const playOrder = pool.map((_, i) => (active + 31 * i) % pool.length);
const current = () => hover ?? active;
const modelButtons = $('#models');
modelButtons.innerHTML = llms
  .map(
    (l) =>
      '<button data-model="' + l + '" title="' + DATA.llm_labels[l] + '">' + shortLabels[l] + '</button>',
  )
  .join('');
const chip = $('#silicon');
chip.innerHTML = `<g stroke="#386296" stroke-width="1.8" stroke-linejoin="round">
${[54, 36, 18, 0].map((y) => '<g transform="translate(0 ' + y + ')"><path fill="#d2e1f4" d="M12 54v10l88 45 88-45V54"/><path fill="#ebf2fd" d="M12 54 100 10 188 54 100 99Z"/><path d="M100 99v10"/></g>').join('')}</g>`;
const mini = DATA.benchmarks.map((key) => {
  const bar = document.createElement('button');
  bar.innerHTML = '<i></i>';
  const show = () =>
    ($('#mini-label').textContent =
      benchmarkLabels[key] + ' · ' + scoreOf(pool[current()], llm, key).toFixed(2));
  const hide = () => ($('#mini-label').textContent = '11 downstream benchmarks');
  bar.onpointerenter = bar.onfocus = show;
  bar.onpointerleave = bar.onblur = hide;
  bar.onclick = () => openDetail(pool[current()].id, llm);
  $('#scores-mini').append(bar);
  return bar;
});
function paintSelection() {
  const e = pool[current()],
    value = scoreOf(e, llm);
  const rank = 1 + pool.filter((other) => scoreOf(other, llm) > value).length;
  pool.forEach(({ button }, i) => {
    button.classList.toggle('lit', current() === i);
    button.setAttribute('aria-pressed', i === active);
  });
  $$('[data-model]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.model === llm));
  $('#core-name').textContent = shortLabels[llm];
  $('#model-size').textContent = DATA.llm_labels[llm];
  $('#selected-name').textContent = e.display_name;
  $('#score').textContent = value.toFixed(2);
  $('#rank').innerHTML = rank + '<small> / 70</small>';
  $('#mini-label').textContent = '11 downstream benchmarks';
  mini.forEach((bar, i) => {
    const key = DATA.benchmarks[i],
      score = scoreOf(e, llm, key);
    bar.firstChild.style.height = score + '%';
    bar.setAttribute('aria-label', benchmarkLabels[key] + ' ' + score.toFixed(2));
  });
  $('#pause-motion').innerHTML = paused
    ? '<svg><path d="M6 4v16l13-8Z"/></svg>'
    : '<svg><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
  $('#pause-motion svg').setAttribute('viewBox', '0 0 24 24');
  $('#pause-motion').setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
  $('#auto').setAttribute('aria-pressed', cycle);
  $('#best').innerHTML = rank === 1 ? 'View top scores <span>↗</span>' : 'Show top encoder <span>→</span>';
  draw();
}
function pin(i) {
  active = i;
  hover = null;
  cycle = false;
  elapsed = 0;
  paintSelection();
}
$('#auto').onclick = () => {
  cycle = !cycle;
  if (cycle) paused = false;
  elapsed = 0;
  paintSelection();
};
$('.output').onpointerenter = () => {
  reading = true;
};
$('.output').onpointerleave = () => {
  reading = false;
};
pool.forEach(({ button }, i) => {
  button.onpointerenter = (ev) => {
    if (ev.pointerType === 'mouse') {
      hover = i;
      paintSelection();
    }
  };
  button.onpointerleave = () => {
    if (hover !== null) {
      hover = null;
      paintSelection();
    }
  };
  button.onfocus = () => {
    hover = i;
    paintSelection();
  };
  button.onblur = button.onpointerleave;
  button.onclick = () => pin(i);
});
$$('[data-model]').forEach(
  (button) =>
    (button.onclick = () => {
      llm = button.dataset.model;
      elapsed = 0;
      paintSelection();
    }),
);
$('#best').onclick = () => {
  const top = pool.reduce((a, b) => (scoreOf(a, llm) >= scoreOf(b, llm) ? a : b));
  if (top === pool[current()]) openDetail(top.id, llm);
  else pin(pool.indexOf(top));
};
$('#selected-name').onclick = () => openDetail(pool[current()].id, llm);
$('#prev').onclick = () => pin((active + pool.length - 1) % pool.length);
$('#next').onclick = () => pin((active + 1) % pool.length);
$('#pause-motion').onclick = () => {
  paused = !paused;
  elapsed = 0;
  paintSelection();
};

// Each curve starts at a real HTML button. Cache the static traces, and animate packets only while visible.
const canvas = $('#flow'),
  pen = canvas.getContext('2d'),
  back = document.createElement('canvas'),
  ink = back.getContext('2d');
let wires = [],
  width = 0,
  height = 0,
  targetX,
  targetY,
  ratio;
function trace(ctx, w) {
  ctx.beginPath();
  ctx.moveTo(w.x, w.y);
  ctx.bezierCurveTo(w.a, w.y, w.b, w.end, w.to, w.end);
  ctx.stroke();
}
function layout() {
  const box = canvas.getBoundingClientRect(),
    core = chip.getBoundingClientRect();
  if (box.width < 1 || box.height < 1) return;
  width = box.width;
  height = box.height;
  ratio = Math.min(2, devicePixelRatio);
  targetX = core.left + core.width / 2 - box.left;
  targetY = core.top + core.height / 2 - box.top;
  for (const c of [canvas, back]) {
    c.width = width * ratio;
    c.height = height * ratio;
    c.getContext('2d').scale(ratio, ratio);
  }
  wires = pool.map(({ button, type }, i) => {
    const r = button.getBoundingClientRect(),
      x = r.right - box.left,
      y = r.top + r.height / 2 - box.top;
    const right = button.parentElement.lastElementChild.getBoundingClientRect().right - box.left;
    const span = targetX - right;
    const w = {
      x,
      y,
      a: right + span * (0.46 + (i % 8) * 0.045),
      b: targetX - span * (0.38 + (i % 5) * 0.055),
      to: targetX,
      end: targetY + (i - 35) * 0.64,
      color: colors[type],
    };
    ink.strokeStyle = w.color;
    ink.globalAlpha = 0.29;
    ink.lineWidth = 0.85;
    trace(ink, w);
    return w;
  });
  draw();
}
function packet(w, t, highlight) {
  const s = 1 - t,
    x = s * s * s * w.x + 3 * s * s * t * w.a + 3 * s * t * t * w.b + t * t * t * w.to,
    y = w.y + (w.end - w.y) * t * t * (3 - 2 * t);
  const dx = 3 * (s * s * (w.a - w.x) + 2 * s * t * (w.b - w.a) + t * t * (w.to - w.b)),
    dy = 6 * t * s * (w.end - w.y);
  const k = (highlight ? 35 : 11) / (Math.hypot(dx, dy) || 1),
    x0 = x - dx * k,
    y0 = y - dy * k;
  const fade = pen.createLinearGradient(x0, y0, x, y);
  fade.addColorStop(0, w.color + '00');
  fade.addColorStop(0.8, w.color);
  fade.addColorStop(1, '#152d51');
  pen.strokeStyle = fade;
  pen.lineWidth = highlight ? 3 : 1.45;
  pen.beginPath();
  pen.moveTo(x0, y0);
  pen.lineTo(x, y);
  pen.stroke();
}
function draw() {
  if (!wires.length || !back.width || !back.height) return;
  pen.clearRect(0, 0, width, height);
  pen.drawImage(back, 0, 0, width, height);
  const w = wires[current()];
  pen.save();

  wires.forEach((line, i) => packet(line, (time / (2300 + 137 * (i % 11)) + i * 0.618) % 1, false));
  pen.shadowColor = w.color;
  pen.shadowBlur = 0;
  pen.strokeStyle = '#133973';
  pen.lineWidth = 2;
  trace(pen, w);
  for (let j = 0; j < 3; j++) packet(w, (time / 1600 + j / 3) % 1, true);
  pen.restore();
}
function loop(now) {
  frame = 0;
  if (!visible || document.hidden || paused) return;
  const dt = Math.min(now - last, 65);
  last = now;
  time += dt;
  if (cycle && hover === null && !reading && !$('#detail-dialog').open) elapsed += dt;
  if (elapsed > 3100) {
    elapsed = 0;
    active = playOrder[(playOrder.indexOf(active) + 1) % pool.length];
    paintSelection();
  } else draw();
  frame = requestAnimationFrame(loop);
}
function resume() {
  if (!frame && visible && !document.hidden && !paused) frame = requestAnimationFrame(loop);
  $('.lab').classList.toggle('paused', paused || !visible);
}
$('.lab').addEventListener('click', resume);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  resume();
}).observe($('.stage'));
document.addEventListener('visibilitychange', resume);
new ResizeObserver(layout).observe($('.wiring'));
document.fonts.ready.then(layout);
paintSelection();
layout();
// Table 1, paired Spearman / Pearson values per backbone.
const methods = [
  ['Linear probing', 0.484, 0.49, 0.568, 0.51, 0.593, 0.597],
  ['KNN', 0.551, 0.513, 0.534, 0.598, 0.603, 0.567],
  ['Mid-training loss', 0.342, 0.349, 0.434, 0.403, 0.272, 0.3],
  ['AC Policy', 0.506, 0.445, 0.573, 0.391, 0.632, 0.603],
  ['Alignment probing', 0.569, 0.618, 0.634, 0.64, 0.67, 0.711],
  ['RSA', 0.125, 0.206, 0.015, 0.068, -0.07, 0.06],
  ['CCA', 0.163, 0.251, 0.275, 0.338, 0.213, 0.341],
  ['MutualNN', 0.439, 0.543, 0.468, 0.57, 0.361, 0.541],
  ['GW', 0.226, 0.236, 0.515, 0.312, 0.577, 0.472],
  ['RAVEL (ours)', 0.82, 0.816, 0.897, 0.896, 0.833, 0.845],
];
$('#correlation-bars').innerHTML = `<table><thead><tr><th rowspan="2">Evaluation metric</th>
${['Qwen3-1.7B', 'Qwen2.5-1.5B', 'SmolLM2-1.7B'].map((l) => '<th colspan="2">' + l + '</th>').join('')}</tr>
<tr>${'<th>Spearman ρ</th><th>Pearson r</th>'.repeat(3)}</tr></thead>
<tbody>${methods.map(([name, ...values]) => '<tr><th>' + name + '</th>' + values.map((v) => '<td style="--pct:' + Math.max(0, v * 100) + '%">' + v.toFixed(3) + '</td>').join('') + '</tr>').join('')}</tbody></table>`;
DATA.benchmarks.forEach((key) => {
  const option = document.createElement('option');
  option.value = key;
  option.textContent = benchmarkLabels[key] || key;
  $('#results-metric').append(option);
});

let family = 'all',
  view = 'table',
  sort = 'average',
  descending = true;
const backbone = $('#results-llm'),
  metricSelect = $('#results-metric');
const metrics = ['average', ...DATA.benchmarks];
const metricName = (k) => (k === 'average' ? 'Avg.' : benchmarkLabels[k]);
function filteredEncoders() {
  const query = $('#search').value.trim().toLowerCase();
  return encoders.filter(
    (e) =>
      (!query || `${e.display_name} ${e.id}`.toLowerCase().includes(query)) &&
      (family === 'all' || e.type === family),
  );
}
function getRows() {
  const models = backbone.value === 'all' || view === 'matrix' ? llms : [backbone.value];
  return filteredEncoders()
    .flatMap((encoder) => models.map((llm) => ({ encoder, llm })))
    .sort(
      (a, b) =>
        (sort === 'name'
          ? a.encoder.display_name.localeCompare(b.encoder.display_name)
          : scoreOf(a.encoder, a.llm, sort) - scoreOf(b.encoder, b.llm, sort)) * (descending ? -1 : 1),
    );
}
function openDetail(id, llm) {
  const encoder = DATA.encoders[id],
    result = encoder.llms[llm];
  $('#detail-title').textContent = encoder.display_name;
  $('#detail-subtitle').textContent =
    `${labels[llm]} · ${typeLabel(encoder)} · Average ${result.average.toFixed(2)}`;
  $('#detail-scores').innerHTML = DATA.benchmarks
    .map((key) => {
      const value = result.scores[key];
      return `<div class="detail-row"><span>${key.replaceAll('_', ' ')}</span><div class="table-bar"><i style="width:${Math.min(value, 100)}%"></i></div><strong>${value.toFixed(2)}</strong></div>`;
    })
    .join('');
  $('#detail-dialog').showModal();
}

function renderResults() {
  const rows = getRows(),
    table = view === 'table',
    metric = metricSelect.value;
  metricSelect.querySelector('[value="name"]').hidden = !table;
  $('#result-count').textContent = `${filteredEncoders().length} encoders · ${rows.length} VLMs`;
  $('#result-table').hidden = !table;
  $('#result-matrix').hidden = table;
  $('#table-view').setAttribute('aria-pressed', table);
  $('#matrix-view').setAttribute('aria-pressed', !table);
  backbone.hidden = !table;
  $('.metric span').textContent = table ? 'Sort by' : 'Metric';
  const empty = '<p class="empty">No matching encoders. Try a different name or family.</p>';
  if (table) {
    const header = (key, name) =>
      `<th scope="col" aria-sort="${key === sort ? (descending ? 'descending' : 'ascending') : 'none'}"><button data-sort="${key}" title="${key === 'name' ? name : key === 'average' ? 'Average score' : key}">${name}${key === sort ? (descending ? ' ↓' : ' ↑') : ''}</button></th>`;
    $('#columns').innerHTML =
      '<th>#</th>' +
      header('name', 'Vision encoder') +
      '<th>LLM</th>' +
      metrics.map((key) => header(key, metricName(key))).join('');
    const best = metrics.map((key) => Math.max(...rows.map((r) => scoreOf(r.encoder, r.llm, key))));
    $('#result-body').innerHTML = rows.length
      ? rows
          .map(
            ({ encoder: e, llm }, i) =>
              `<tr data-id="${e.id}" data-llm="${llm}"><td>${i + 1}</td><td><button class="${cssType(e)}" aria-label="View ${escapeHtml(e.display_name)}, ${labels[llm]} scores">${escapeHtml(e.display_name)}</button></td><td title="${DATA.llm_labels[llm]}">${shortLabels[llm]}</td>` +
              metrics
                .map((key, j) => {
                  const v = scoreOf(e, llm, key);
                  return `<td class="${key === sort ? 'sorted ' : ''}${v === best[j] ? 'high' : ''}">${v.toFixed(2)}</td>`;
                })
                .join('') +
              '</tr>',
          )
          .join('')
      : '<tr><td colspan="15">' + empty + '</td></tr>';
  } else {
    const unique = filteredEncoders().sort((a, b) =>
      llms.reduce((s, l) => s + scoreOf(b, l, metric) - scoreOf(a, l, metric), 0),
    );
    const values = rows.map((r) => scoreOf(r.encoder, r.llm, metric)),
      min = Math.min(...values),
      max = Math.max(...values);
    $('#result-matrix').innerHTML = unique.length
      ? `<table><thead><tr><th>Vision encoder</th>${llms.map((l) => '<th>' + labels[l] + '</th>').join('')}</tr></thead><tbody>` +
        unique
          .map(
            (e) =>
              `<tr><td class="${cssType(e)}">${escapeHtml(e.display_name)}</td>` +
              llms
                .map((l) => {
                  const value = scoreOf(e, l, metric),
                    alpha = 0.04 + (0.38 * (value - min)) / (max - min || 1);
                  return `<td><button data-id="${e.id}" data-llm="${l}" style="background:rgba(48,111,245,${alpha})" aria-label="${escapeHtml(e.display_name)}, ${labels[l]}, ${metricName(metric)} ${value.toFixed(2)}">${value.toFixed(2)}</button></td>`;
                })
                .join('') +
              '</tr>',
          )
          .join('') +
        '</tbody></table>'
      : empty;
  }
  $('.scroll:not([hidden])').scrollTop = 0;
  $('#export-csv').disabled = !rows.length;
}
$('#search').oninput = backbone.onchange = renderResults;
metricSelect.onchange = () => {
  sort = metricSelect.value;
  descending = sort !== 'name';
  renderResults();
};
$('.explorer').onclick = (ev) => {
  const target = ev.target.closest('[data-id],[data-sort],[data-family],#table-view,#matrix-view');
  if (!target) return;
  const d = target.dataset;
  if (d.id) return openDetail(d.id, d.llm);
  if (d.family) {
    family = d.family;
    $$('[data-family]').forEach((b) => b.setAttribute('aria-pressed', b === target));
  } else if (d.sort) {
    descending = sort === d.sort ? !descending : d.sort !== 'name';
    sort = d.sort;
    metricSelect.value = sort;
  } else {
    view = target.id === 'table-view' ? 'table' : 'matrix';
    if (view === 'matrix' && sort === 'name') {
      metricSelect.value = sort = 'average';
      descending = true;
    }
  }
  renderResults();
  if (d.sort) $('#columns [data-sort="' + sort + '"]').focus({ preventScroll: true });
};
$('#close-detail').addEventListener('click', () => $('#detail-dialog').close());
$('#detail-done').addEventListener('click', () => $('#detail-dialog').close());
$('#detail-dialog').addEventListener('click', (event) => {
  if (event.target === $('#detail-dialog')) {
    const rect = event.target.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      event.target.close();
  }
});

$('#export-csv').onclick = () => {
  const csvCell = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const text = [
    ['encoder_id', 'encoder', 'llm', ...metrics],
    ...getRows().map(({ encoder: e, llm }) => [
      e.id,
      e.display_name,
      DATA.llm_labels[llm],
      ...metrics.map((key) => scoreOf(e, llm, key)),
    ]),
  ]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'vlm-encoder-eval-results.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#copy-citation').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#bibtex').textContent);
    $('#copy-citation').textContent = 'Copied ✓';
    setTimeout(() => ($('#copy-citation').textContent = 'Copy BibTeX'), 2000);
  } catch {
    const selection = window.getSelection(),
      range = document.createRange();
    range.selectNodeContents($('#bibtex'));
    selection.removeAllRanges();
    selection.addRange(range);
    $('#copy-citation').textContent = 'Selected · press Ctrl/Cmd+C';
  }
});
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        $$('.nav-links a').forEach((a) =>
          a.classList.toggle('active', a.getAttribute('href') === `#${entry.target.id}`),
        );
      }
    });
  },
  { rootMargin: '-15% 0px -55% 0px' },
);
$$('main section[id]').forEach((section) => observer.observe(section));
window.addEventListener(
  'scroll',
  () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    $('#scroll-progress').style.width = `${max > 0 ? (scrollY / max) * 100 : 0}%`;
  },
  { passive: true },
);
renderResults();
