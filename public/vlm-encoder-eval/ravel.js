// Illustrative geometry and features, separate from benchmark results.
(() => {
  const el = (id) => document.getElementById('rv-' + id);
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
  function unit(v) {
    const n = Math.hypot(...v);
    return v.map((x) => x / n);
  }
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  // Build a 2D cloud with known covariance, so each PCA stage is reproducible.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clouds = [
    { angle: 0.48, lambda: [0.0036, 0.000025], offset: [0.023, -0.012], n: 75 },
    { angle: -0.75, lambda: [0.0025, 0.000064], offset: [-0.022, 0.017], n: 45 },
  ];
  const plots = [];
  clouds.forEach(({ angle, lambda, offset, n }, row) => {
    // Spread points on a disk, then center and orthogonalize the axes.
    const samples = Array.from({ length: n }, (_, i) => {
      const r = Math.sqrt((i + 0.5) / n);
      const theta = i * Math.PI * (3 - Math.sqrt(5)) + row;
      return [r * Math.cos(theta), r * Math.sin(theta)];
    });
    const mu = [0, 1].map((d) => mean(samples.map((v) => v[d])));
    samples.forEach((v) => {
      v[0] -= mu[0];
      v[1] -= mu[1];
    });
    const slope = mean(samples.map(([x, y]) => x * y)) / mean(samples.map(([x]) => x * x));
    samples.forEach((v) => {
      v[1] -= slope * v[0];
    });
    const factors = lambda.map((e, i) => Math.sqrt(e / mean(samples.map((s) => s[i] ** 2))));
    const centered = samples.map(([x, y]) => [x * factors[0], y * factors[1]]);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const raw = centered.map(([x, y]) => [c * x - s * y + offset[0], s * x + c * y + offset[1]]);
    const project = ([x, y]) => [
      (x - offset[0]) * c + (y - offset[1]) * s,
      (y - offset[1]) * c - (x - offset[0]) * s,
    ];
    const layer = el(row ? 'text-cloud' : 'patch-cloud');
    layer.innerHTML = repeat(
      4,
      (j) => `<svg viewBox="-90 -54 180 108" aria-hidden="true">
 <path d="M-81 0H81M0-49V49" stroke="#d4dce6"/>
 ${j === 3 ? '<circle r="40" class="unit-circle"/>' : ''}
 ${repeat(raw.length, () => '<circle class="pc-point" r="2.6"/>')}</svg>`,
    );
    plots.push((stage, eps) => {
      const positions = raw.map((v) => {
        const rotated = project(v);
        const white = rotated.map((x, i) => x / Math.sqrt(lambda[i] + eps));
        return [v, rotated, white, unit(white)];
      });
      [...layer.children].forEach((svg, j) => {
        const index = Math.min(j, stage),
          scale = [395, 395, 22, 40][index];
        svg.querySelectorAll('.pc-point').forEach((point, i) => {
          const [x, y] = positions[i][index];
          point.style.transform = 'translate(' + x * scale + 'px,' + -y * scale + 'px)';
        });
      });
    });
  });
  let eps = 0.0001,
    sequence = [];
  function pcaStage(stage) {
    plots.forEach((plot) => plot(stage, eps));
    el('pca').dataset.stage = stage;
  }
  function replay() {
    sequence.forEach(clearTimeout);
    if (reduced.matches) {
      pcaStage(3);
      return;
    }
    pcaStage(0);
    sequence = [1, 2, 3].map((stage) => setTimeout(() => pcaStage(stage), stage * 880));
  }
  el('replay').onclick = replay;
  [...el('eps').children].forEach(
    (b, i) =>
      (b.onclick = () => {
        eps = i ? 0.0001 : 0;
        [...el('eps').children].forEach((btn, j) => btn.setAttribute('aria-pressed', j === i));
        sequence.forEach(clearTimeout);
        pcaStage(3);
        el('gain').textContent = (1 / Math.sqrt(0.000025 + eps)).toFixed(1) + '×';
      }),
  );
  pcaStage(3);
  const observePca = new IntersectionObserver(
    ([entry], observer) => {
      if (entry.intersectionRatio >= 0.45) {
        replay();
        observer.disconnect();
      }
    },
    { threshold: 0.45 },
  );
  observePca.observe(el('pca'));

  // Eq. 6 with simple pixel features for illustration. The square-root
  // histograms have unit norm, hence their dot product is a cosine.
  const fmt = (x) => x.toFixed(3);
  const { cols, rows, bins, histograms } = window.patchExample;
  const count = rows * cols;
  const features = histograms.map((photo) =>
    photo.map((hist) => {
      const total = Object.values(hist).reduce((a, b) => a + b, 0);
      return Array.from({ length: bins ** 3 }, (_, i) => Math.sqrt((hist[i] || 0) / total));
    }),
  );
  const cosineGrid = features[0].map((a) =>
    features[1].map((b) => a.reduce((sum, x, j) => sum + x * b[j], 0)),
  );
  const matches = [cosineGrid, cosineGrid[0].map((_, j) => cosineGrid.map((r) => r[j]))].map((matrix) =>
    matrix.map((values) => {
      const max = Math.max(...values);
      return { values, max, index: values.indexOf(max) };
    }),
  );
  const averages = matches.map((list) => mean(list.map((m) => m.max)));
  el('total').textContent = fmt(mean(averages));
  el('equation').textContent = '(' + averages.map(fmt).join(' + ') + ') / 2';
  const photos = [el('a'), el('b')],
    shortcuts = [...el('presets').children];
  const examples = [52, 18, 53, 20, 37];
  const tour = [...examples.map((i) => [0, i]), [1, 56], [1, 43], [1, 16]];
  const pair = document.querySelector('.patch-pair');
  const patchName = (s, n) => (s ? 'B' : 'A') + (n + 1);
  let side = 0,
    chosen = examples[0],
    playing = !reduced.matches,
    visible = false,
    heat = false,
    timer,
    step = 0;
  function selectPatch(s, i) {
    side = s;
    chosen = i;
    playing = false;
    cycle();
    paint();
  }
  photos.forEach((photo, s) => {
    const button = el(s ? 'ba' : 'ab');
    photo.innerHTML = repeat(
      count,
      (i) =>
        '<button tabindex="' +
        (i === 0 ? 0 : -1) +
        '" aria-label="Select patch ' +
        patchName(s, i) +
        '"></button>',
    );
    button.querySelector('i').innerHTML = matches[s]
      .map(({ max }) => '<u style="--level:' + max + '"></u>')
      .join('');
    button.querySelector('strong').textContent = fmt(averages[s]);
    button.onclick = () => selectPatch(s, s ? 56 : 52);
    [...photo.children].forEach((patch, i) => {
      patch.onclick = () => selectPatch(s, i);
      patch.onkeydown = (e) => {
        const n = { ArrowUp: i - cols, ArrowDown: i + cols, ArrowLeft: i - 1, ArrowRight: i + 1 }[e.key];
        if (n === undefined) return;
        e.preventDefault();
        if (n >= 0 && n < count) {
          selectPatch(s, n);
          photo.children[n].focus({ preventScroll: true });
        }
      };
    });
  });
  shortcuts.forEach((b, i) => (b.onclick = () => selectPatch(0, examples[i])));
  function paint() {
    const dst = 1 - side,
      match = matches[side][chosen],
      indexes = side ? [match.index, chosen] : [chosen, match.index];
    photos.forEach((photo, s) => {
      const n = indexes[s],
        from = side === s,
        letter = s ? 'b' : 'a';
      [...photo.children].forEach((b, i) => {
        b.className = i === n ? (from ? 'query-cell' : 'best-cell') : '';
        b.tabIndex = i === n ? 0 : -1;
        b.setAttribute('aria-pressed', from && i === n);
        b.style.backgroundColor = heat && !from ? 'rgba(6,17,36,' + 0.83 * (1 - match.values[i]) + ')' : '';
        b.title = patchName(s, i) + (from ? '' : ' · cosine ' + fmt(match.values[i]));
      });
      const avg = el(s ? 'ba' : 'ab');
      avg.setAttribute('aria-pressed', from);
      [...avg.querySelectorAll('u')].forEach((bar, i) => bar.classList.toggle('selected', from && i === n));
      el('crop-' + letter).style.backgroundPosition =
        ((s * cols + (n % cols)) / (2 * cols - 1)) * 100 +
        '% ' +
        (Math.floor(n / cols) / (rows - 1)) * 100 +
        '%';
      el('label-' + letter).textContent = (from ? 'Selected patch ' : 'Best match ') + patchName(s, n);
    });
    shortcuts.forEach((b, j) => b.setAttribute('aria-pressed', side === 0 && chosen === examples[j]));
    const pos = (s, n) => [568 * s + 36 * ((n % cols) + 0.5), 36 * (Math.floor(n / cols) + 0.5)];
    const [x, y] = pos(side, chosen),
      [u, v] = pos(dst, match.index),
      mid = (y + v) / 2,
      sign = side ? -1 : 1;
    const d = `M${x + 18 * sign} ${y} C${(x + 500) / 2} ${y} ${500 - sign * 55} ${mid} 500 ${mid} S${(u + 500) / 2} ${v} ${u - 18 * sign} ${v}`;
    pair.querySelectorAll('path').forEach((p) => p.setAttribute('d', d));
    el('cos').style.top = (mid / 288) * 100 + '%';
    el('cos').textContent = fmt(match.max);
    el('arrow').textContent = side ? '←' : '→';
    el('max').textContent = 'cos = ' + fmt(match.max);
  }
  function cycle() {
    clearInterval(timer);
    el('play').textContent = playing ? 'Ⅱ  Pause' : '▷  Play';
    pair.classList.toggle('stopped', !playing || !visible);
    if (!playing || document.hidden || !visible) return;
    timer = setInterval(() => {
      if (pair.contains(document.activeElement)) return;
      step = (step + 1) % tour.length;
      [side, chosen] = tour[step];
      paint();
    }, 2700);
  }
  el('play').onclick = () => {
    playing = !playing;
    cycle();
  };
  el('map').onclick = () => {
    heat = !heat;
    el('map').setAttribute('aria-pressed', heat);
    el('map').textContent = heat ? 'Hide similarity map' : 'Show similarity map';
    paint();
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    cycle();
  }).observe(pair);
  document.addEventListener('visibilitychange', cycle);
  paint();
  cycle();
  // The diagram uses Euclidean distance in 2D as a visual proxy for
  // ordering by similarity. The overlap and all-query averages are exact.
  const layouts = [
    [
      [199, 121],
      [150, 88],
      [250, 102],
      [203, 182],
      [302, 149],
      [334, 59],
      [40, 198],
      [354, 126],
      [113, 52],
      [292, 212],
      [46, 74],
      [112, 185],
      [356, 198],
      [278, 30],
      [186, 27],
      [292, 86],
    ],
    [
      [199, 121],
      [156, 79],
      [304, 172],
      [85, 127],
      [273, 43],
      [243, 147],
      [340, 90],
      [49, 60],
      [173, 209],
      [357, 218],
      [158, 154],
      [103, 206],
      [70, 185],
      [196, 28],
      [353, 35],
      [109, 34],
    ],
    [
      [199, 121],
      [247, 156],
      [212, 65],
      [321, 95],
      [143, 147],
      [125, 52],
      [354, 202],
      [52, 135],
      [283, 32],
      [126, 218],
      [345, 44],
      [294, 196],
      [41, 211],
      [63, 32],
      [209, 215],
      [94, 110],
    ],
  ];
  const ids = layouts[0].map((_, i) => i);
  const letter = (i) => String.fromCharCode(65 + i);
  const distances = layouts.map((points) =>
    points.map(([x, y]) => points.map(([a, b]) => Math.hypot(x - a, y - b))),
  );
  let enc = 0,
    k = 3,
    query = 0;
  function nearest(s, i) {
    const d = distances[s][i],
      sorted = ids.filter((j) => j !== i).sort((a, b) => d[a] - d[b] || a - b);
    return { set: sorted.slice(0, k), radius: (d[sorted[k - 1]] + d[sorted[k]]) / 2 };
  }
  function overlap(i) {
    const left = nearest(enc, i),
      right = nearest(2, i);
    return { left, right, shared: left.set.filter((j) => right.set.includes(j)) };
  }
  const panels = [el('images'), el('texts')];
  panels.forEach((svg, s) => {
    svg.innerHTML =
      '<circle class="vicinity"/><g class="edges">' +
      repeat(4, () => '<line/>') +
      '</g>' +
      ids
        .map(
          (i) =>
            `<g class="sample" role="button" tabindex="0" aria-label="Query ${letter(i)} in ${s ? 'text' : 'image'} space"><circle r="13"/><text y="0.5">${letter(i)}</text></g>`,
        )
        .join('');
    svg.querySelectorAll('.sample').forEach((point, i) => {
      point.onclick = () => {
        query = i;
        draw();
      };
      point.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          point.onclick();
        }
      };
    });
  });
  function draw() {
    const { left, right, shared } = overlap(query);
    panels.forEach((svg, s) => {
      const coords = layouts[s ? 2 : enc],
        [x, y] = coords[query],
        { set, radius } = s ? right : left;
      const disk = svg.querySelector('.vicinity');
      disk.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      disk.setAttribute('r', radius);
      svg.querySelectorAll('line').forEach((edge, i) => {
        const j = set[i];
        edge.style.opacity = j == null ? '0' : '1';
        if (j == null) return;
        const [a, b] = coords[j];
        edge.setAttribute('x1', x);
        edge.setAttribute('y1', y);
        edge.setAttribute('x2', a);
        edge.setAttribute('y2', b);
        edge.classList.toggle('common', shared.includes(j));
      });
      svg.querySelectorAll('.sample').forEach((point, i) => {
        const [a, b] = coords[i];
        point.style.transform = 'translate(' + a + 'px,' + b + 'px)';
        point.setAttribute('aria-pressed', i === query);
        point.setAttribute(
          'class',
          'sample ' + (i === query ? 'focus' : shared.includes(i) ? 'common' : set.includes(i) ? 'near' : ''),
        );
      });
      el(s ? 'txtids' : 'visids').innerHTML = set
        .map((i) => '<strong class="' + (shared.includes(i) ? 'common' : '') + '">' + letter(i) + '</strong>')
        .join(' ');
    });
    el('intersect').textContent = 'Shared neighbors of ' + letter(query);
    el('common').textContent = shared.length
      ? shared
          .sort((a, b) => a - b)
          .map(letter)
          .join(', ')
      : 'None';
    el('fraction').textContent = shared.length + ' / ' + k + ' = ' + fmt(shared.length / k);
    const total = ids.reduce((sum, i) => sum + overlap(i).shared.length, 0);
    el('mean').textContent = 'RAVEL = ' + fmt(total / (ids.length * k));
    [...el('enc').children].forEach((b, i) => b.setAttribute('aria-pressed', enc === i));
    [...el('k').children].forEach((b, i) => b.setAttribute('aria-pressed', k === i + 1));
  }
  [...el('enc').children].forEach(
    (b, i) =>
      (b.onclick = () => {
        enc = i;
        draw();
      }),
  );
  [...el('k').children].forEach(
    (b, i) =>
      (b.onclick = () => {
        k = i + 1;
        draw();
      }),
  );
  draw();
})();
