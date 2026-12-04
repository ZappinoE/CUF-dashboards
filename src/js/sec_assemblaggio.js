/* Dashboard: the CUF assembly. Four loops on i, j (shape functions) and tau, s
   (expansion functions) put the 3x3 nucleus in its place in the element matrix;
   the element matrices overlap at the shared nodes in the global matrix. */
'use strict';

(function (SC) {
  const h = SC.h, EXP = SC.EXP;

  SC.sections.push({
    id: 'assemblaggio', title: 'Assemblaggio a quattro cicli', sub: 'Dal nucleo 3×3 alla matrice globale',
    kicker: 'Carrera Unified Formulation · assembly',
    lead: 'La matrice di rigidezza si costruisce con quattro cicli annidati: sui nodi i, j dell’elemento e sulle funzioni τ, s dell’espansione. Ogni passo calcola un nucleo 3×3 e lo mette al suo posto; gli elementi si sovrappongono nei nodi in comune.',
    mount(body) {
      const st = { nn: 2, ne: 2, N: 1, k: 0, play: false, speed: 6 };
      let seq = [], timer = null, acc = 0, last = 0;
      const M = () => (st.N + 1) * (st.N + 2) / 2;
      const build = () => {
        seq = [];
        for (let e = 0; e < st.ne; e++)
          for (let i = 0; i < st.nn; i++) for (let j = 0; j < st.nn; j++)
            for (let t = 0; t < M(); t++) for (let s = 0; s < M(); s++) seq.push({ e, i, j, t, s });
        st.k = 0;
      };
      const nodes = () => st.ne * (st.nn - 1) + 1;
      const ndof = () => nodes() * M() * 3;

      /* ---------------- global matrix */
      const mat = SC.canvas2d('h520', (ctx, W, H) => {
        const n = ndof(), m = M();
        const size = Math.min(W - 70, H - 50);
        const c = size / n, ox = 56, oy = 34;
        ctx.fillStyle = 'rgba(8,14,28,0.9)'; ctx.fillRect(ox, oy, c * n, c * n);
        // filled blocks
        const cnt = new Map();
        for (let k = 0; k < st.k; k++) {
          const q = seq[k];
          const gi = q.e * (st.nn - 1) + q.i, gj = q.e * (st.nn - 1) + q.j;
          const key = (gj * m + q.s) + ',' + (gi * m + q.t);
          cnt.set(key, (cnt.get(key) || 0) + 1);
        }
        cnt.forEach((v, key) => {
          const [r, col] = key.split(',').map(Number);
          ctx.fillStyle = v > 1 ? '#f59e42' : '#638cff';
          ctx.globalAlpha = v > 1 ? 0.95 : 0.75;
          ctx.fillRect(ox + col * 3 * c, oy + r * 3 * c, 3 * c - 0.5, 3 * c - 0.5);
        });
        ctx.globalAlpha = 1;
        // grid: thin per expansion function, thick per node
        for (let g = 0; g <= nodes() * m; g++) {
          const p = g * 3 * c;
          ctx.strokeStyle = g % m === 0 ? 'rgba(200,210,235,0.55)' : 'rgba(139,156,192,0.15)';
          ctx.lineWidth = g % m === 0 ? 1.2 : 0.6;
          ctx.beginPath(); ctx.moveTo(ox + p, oy); ctx.lineTo(ox + p, oy + n * c); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(ox, oy + p); ctx.lineTo(ox + n * c, oy + p); ctx.stroke();
        }
        // node labels
        ctx.font = '11px JetBrains Mono, monospace'; ctx.fillStyle = '#8b9cc0'; ctx.textAlign = 'center';
        for (let g = 0; g < nodes(); g++) {
          const p = (g + 0.5) * m * 3 * c;
          ctx.fillText('nodo ' + (g + 1), ox + p, oy - 8);
          ctx.save(); ctx.translate(ox - 10, oy + p); ctx.rotate(-Math.PI / 2); ctx.fillText('nodo ' + (g + 1), 0, 0); ctx.restore();
        }
        // current block
        if (st.k < seq.length) {
          const q = seq[st.k];
          const gi = q.e * (st.nn - 1) + q.i, gj = q.e * (st.nn - 1) + q.j;
          const r = gj * m + q.s, col = gi * m + q.t;
          ctx.fillStyle = 'rgba(250,204,21,0.10)';
          ctx.fillRect(ox, oy + r * 3 * c, n * c, 3 * c); ctx.fillRect(ox + col * 3 * c, oy, 3 * c, n * c);
          ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.5;
          ctx.strokeRect(ox + col * 3 * c - 1, oy + r * 3 * c - 1, 3 * c + 2, 3 * c + 2);
          // element extent
          const e0 = q.e * (st.nn - 1) * m * 3 * c, e1 = (q.e * (st.nn - 1) + st.nn) * m * 3 * c;
          ctx.strokeStyle = '#a78bfa'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5;
          ctx.strokeRect(ox + e0, oy + e0, e1 - e0, e1 - e0); ctx.setLineDash([]);
        }
        ctx.textAlign = 'left'; ctx.fillStyle = '#8b9cc0';
        ctx.fillText(`K globale: ${n} × ${n}`, ox, oy + n * c + 16);
      });

      /* ---------------- element and section */
      const elem = SC.canvas2d('h200', (ctx, W, H) => {
        const q = seq[Math.min(st.k, seq.length - 1)] || { e: 0, i: 0, j: 0, t: 0, s: 0 };
        const nN = nodes(), x0 = 30, x1 = W - 30, y = 52;
        ctx.strokeStyle = '#8b9cc0'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
        for (let e = 0; e < st.ne; e++) {
          const a = x0 + (x1 - x0) * e / st.ne, b = x0 + (x1 - x0) * (e + 1) / st.ne;
          if (e === q.e) { ctx.strokeStyle = '#a78bfa'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke(); }
          ctx.fillStyle = '#8b9cc0'; ctx.font = '11px Inter'; ctx.textAlign = 'center';
          ctx.fillText('elemento ' + (e + 1) + ' (B' + st.nn + ')', (a + b) / 2, y + 30);
        }
        for (let g = 0; g < nN; g++) {
          const x = x0 + (x1 - x0) * g / (nN - 1);
          const gi = q.e * (st.nn - 1) + q.i, gj = q.e * (st.nn - 1) + q.j;
          ctx.fillStyle = g === gi && g === gj ? '#facc15' : g === gi ? '#638cff' : g === gj ? '#f59e42' : '#c9d4ee';
          ctx.beginPath(); ctx.arc(x, y, g === gi || g === gj ? 8 : 5, 0, 2 * Math.PI); ctx.fill();
          ctx.fillStyle = '#c9d4ee'; ctx.font = '11px JetBrains Mono'; ctx.fillText(String(g + 1), x, y - 14);
        }
        // section terms
        const terms = EXP.taylor2(st.N);
        const bx = 30, by = 120;
        ctx.textAlign = 'left'; ctx.fillStyle = '#8b9cc0'; ctx.font = '12px Inter';
        ctx.fillText('Funzioni della sezione Fτ (TE' + st.N + '):', bx, by - 6);
        terms.forEach((m, k) => {
          const x = bx + k * 62, yy = by + 8;
          const on = k === q.t, on2 = k === q.s;
          ctx.fillStyle = on && on2 ? 'rgba(250,204,21,0.3)' : on ? 'rgba(34,211,238,0.3)' : on2 ? 'rgba(52,211,153,0.3)' : 'rgba(99,140,255,0.08)';
          ctx.fillRect(x, yy, 56, 30);
          ctx.strokeStyle = on ? '#22d3ee' : on2 ? '#34d399' : 'rgba(99,140,255,0.3)'; ctx.lineWidth = 1.5; ctx.strokeRect(x, yy, 56, 30);
          ctx.fillStyle = '#e8ecf4'; ctx.font = '15px Cambria Math, Times New Roman, serif'; ctx.textAlign = 'center';
          ctx.fillText(SC.mono(...m), x + 28, yy + 20);
        });
        ctx.textAlign = 'left'; ctx.font = '11.5px Inter';
        ctx.fillStyle = '#638cff'; ctx.fillText('● nodo i', W - 220, H - 12);
        ctx.fillStyle = '#f59e42'; ctx.fillText('● nodo j', W - 160, H - 12);
        ctx.fillStyle = '#22d3ee'; ctx.fillText('■ τ', W - 100, H - 12);
        ctx.fillStyle = '#34d399'; ctx.fillText('■ s', W - 60, H - 12);
      });

      /* ---------------- loop counters */
      const loops = h('div.loops'), info = h('div.formula'), stats = h('div.stats');
      const ui = () => {
        const q = seq[Math.min(st.k, seq.length - 1)];
        loops.innerHTML = '';
        const box = (cls, lab, v, n) => h('div.lp.' + cls, h('span', lab), h('b', v + '/' + n));
        loops.appendChild(box('e', 'elemento', q.e + 1, st.ne));
        loops.appendChild(box('i', 'i', q.i + 1, st.nn));
        loops.appendChild(box('j', 'j', q.j + 1, st.nn));
        loops.appendChild(box('t', 'τ', q.t + 1, M()));
        loops.appendChild(box('s', 's', q.s + 1, M()));
        const gi = q.e * (st.nn - 1) + q.i + 1, gj = q.e * (st.nn - 1) + q.j + 1;
        info.innerHTML = `K<sup>i=${q.i + 1} j=${q.j + 1} τ=${q.t + 1} s=${q.s + 1}</sup> (3×3) → righe: nodo ${gj}, funzione s = ${q.s + 1} · colonne: nodo ${gi}, funzione τ = ${q.t + 1}`;
        stats.innerHTML = '';
        stats.appendChild(SC.stat(Math.min(st.k, seq.length) + ' / ' + seq.length, 'nuclei calcolati'));
        stats.appendChild(SC.stat(ndof(), 'DOF totali'));
        stats.appendChild(SC.stat(3 * M(), 'DOF per nodo'));
      };
      const redraw = () => { mat.redraw(); elem.redraw(); ui(); };
      const loop = (t) => {
        if (!st.play || !mat.isConnected) { timer = null; return; }
        if (last) acc += (t - last) / 1000 * st.speed;
        last = t;
        while (acc >= 1) { acc -= 1; if (st.k < seq.length) st.k++; }
        if (st.k >= seq.length) { st.play = false; playBtn.textContent = '▶ Avvia'; }
        redraw();
        timer = requestAnimationFrame(loop);
      };
      const playBtn = h('button.btn.primary', { onclick: () => {
        st.play = !st.play; playBtn.textContent = st.play ? '❚❚ Pausa' : '▶ Avvia';
        if (st.play) { if (st.k >= seq.length) st.k = 0; last = 0; acc = 0; timer = requestAnimationFrame(loop); }
      } }, '▶ Avvia');
      const rebuild = () => { build(); redraw(); };
      const ctrl = h('div.card',
        h('h3', 'Modello'),
        SC.control('Elemento trave', SC.seg([2, 3, 4].map((v) => ({ v, t: 'B' + v })), st.nn, (v) => { st.nn = v; rebuild(); })),
        SC.control('Numero di elementi', SC.seg([1, 2, 3].map((v) => ({ v, t: String(v) })), st.ne, (v) => { st.ne = v; rebuild(); })),
        SC.control('Espansione sulla sezione', SC.seg([0, 1, 2].map((v) => ({ v, t: 'TE' + v })), st.N, (v) => { st.N = v; rebuild(); })),
        h('h3', { style: { marginTop: '12px' } }, 'Animazione'),
        h('div.row', { style: { marginBottom: '10px' } }, playBtn,
          h('button.btn', { onclick: () => { if (st.k < seq.length) st.k++; redraw(); } }, 'Passo +1'),
          h('button.btn', { onclick: () => { st.k = 0; redraw(); } }, 'Reset')),
        h('div.row', { style: { marginBottom: '10px' } },
          h('button.btn', { onclick: () => { const q = seq[st.k]; if (!q) return; while (st.k < seq.length && seq[st.k].e === q.e && seq[st.k].i === q.i && seq[st.k].j === q.j) st.k++; redraw(); } }, 'Fine (i, j)'),
          h('button.btn', { onclick: () => { const q = seq[st.k]; if (!q) return; while (st.k < seq.length && seq[st.k].e === q.e) st.k++; redraw(); } }, 'Fine elemento'),
          h('button.btn', { onclick: () => { st.k = seq.length; redraw(); } }, 'Tutto')),
        SC.sliderRow('Velocità [nuclei/s]', 1, 60, 1, st.speed, (v) => { st.speed = v; }),
        h('div.note', { html: 'Blu: posizioni con un contributo. <b style="color:var(--warm)">Arancione</b>: posizioni in cui si sommano i contributi di due elementi (il nodo in comune).' }));

      body.appendChild(h('div.grid.stage',
        h('div', h('div.card', h('h3', 'Matrice di rigidezza globale', h('span.slidetag', 'slide 41, 44')), mat)),
        h('div', ctrl,
          h('div.card', { style: { marginTop: '12px' } }, h('h3', 'Indici correnti'), loops, info, stats))));
      body.appendChild(h('div.card', { style: { marginTop: '16px' } }, h('h3', 'Elemento e funzioni della sezione'), elem,
        h('div.formula', { html: 'for i = 1…N<sub>n</sub> &nbsp; for j = 1…N<sub>n</sub> &nbsp; for τ = 1…M &nbsp; for s = 1…M: &nbsp; K<sub>(j,s),(i,τ)</sub> += K<sup>ijτs</sup>(F<sub>τ</sub>, F<sub>s</sub>, N<sub>i</sub>, N<sub>j</sub>)' }),
        h('p.small.muted', 'Lo stesso codice assembla qualsiasi modello: cambiare TE0 → TE2 o B2 → B4 cambia solo i limiti dei cicli. Con TE0 ogni nodo ha 3 DOF (modello di sola traslazione); con TE1 ne ha 9.')));
      build(); redraw();
      return () => { st.play = false; if (timer) cancelAnimationFrame(timer); };
    },
  });
})(window.SC);
