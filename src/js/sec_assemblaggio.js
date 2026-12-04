/* Dashboard: the CUF assembly. Four loops on i, j (shape functions) and tau, s
   (expansion functions) put the 3x3 nucleus in its place in the element matrix;
   the element matrices overlap at the shared nodes in the global matrix. */
'use strict';

(function (SC) {
  const h = SC.h, EXP = SC.EXP, FN = SC.FN, BEAM = SC.BEAM;
  const COMP = ['x', 'y', 'z'];
  const VO = ['xx', 'yy', 'zz', 'yz', 'xz', 'xy'];
  const Fd = ['', ',x', ',z'], Nd = ['', ',y'];
  // orthotropic material: C_pq exists for p, q normal components or p = q
  const cName = (p, q) => (p < 3 && q < 3 ? 'C' + SC.sub(String(Math.min(p, q) + 1) + String(Math.max(p, q) + 1)) : p === q ? 'C' + SC.sub(String(p + 1) + String(p + 1)) : null);
  /** derivative of the monomial x^a z^b: d = 0 (none), 1 (x), 2 (z) -> {c, a, b} or null */
  const dmono = ([a, b], d) => (d === 0 ? { c: 1, a, b } : d === 1 ? (a ? { c: a, a: a - 1, b } : null) : (b ? { c: b, a, b: b - 1 } : null));
  const monoTxt = (m) => { if (!m) return '0'; const t = SC.mono(m.a, m.b); return m.c === 1 ? t : (t === '1' ? String(m.c) : m.c + t); };

  SC.sections.push({
    id: 'assemblaggio', title: 'Assemblaggio a quattro cicli', sub: 'Dal nucleo 3×3 alla matrice globale',
    kicker: 'Carrera Unified Formulation · assembly',
    lead: 'La matrice di rigidezza si costruisce con quattro cicli annidati: sui nodi i, j dell’elemento e sulle funzioni τ, s dell’espansione. Ogni passo calcola un nucleo 3×3 e lo mette al suo posto; gli elementi si sovrappongono nei nodi in comune.',
    mount(body) {
      const st = { nn: 2, ne: 2, N: 1, k: 0, play: false, speed: 6, pick: null, comp: [0, 0] };
      let seq = [], timer = null, acc = 0, last = 0;
      const M = () => (st.N + 1) * (st.N + 2) / 2;
      const build = () => {
        seq = [];
        for (let e = 0; e < st.ne; e++)
          for (let i = 0; i < st.nn; i++) for (let j = 0; j < st.nn; j++)
            for (let t = 0; t < M(); t++) for (let s = 0; s < M(); s++) seq.push({ e, i, j, t, s });
        st.k = 0;
        st.pick = null;
      };
      const nodes = () => st.ne * (st.nn - 1) + 1;
      const ndof = () => nodes() * M() * 3;

      /* ---------------- global matrix */
      const mat = SC.canvas2d('h520', (ctx, W, H) => {
        const n = ndof(), m = M();
        const size = Math.min(W - 70, H - 50);
        const c = size / n, ox = 56, oy = 34;
        mat._geo = { c, ox, oy, n };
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
        // block picked by the user
        if (st.pick) {
          const { r, col } = st.pick;
          ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 3;
          ctx.strokeRect(ox + col * 3 * c - 2, oy + r * 3 * c - 2, 3 * c + 4, 3 * c + 4);
          ctx.fillStyle = 'rgba(34,211,238,0.35)'; ctx.fillRect(ox + col * 3 * c, oy + r * 3 * c, 3 * c, 3 * c);
        }
        ctx.textAlign = 'left'; ctx.fillStyle = '#8b9cc0';
        ctx.fillText(`K globale: ${n} × ${n} · clicca su un blocco 3×3 per vedere il suo nucleo`, ox, oy + n * c + 16);
      });

      /* ---------------- element and section */
      const elem = SC.canvas2d('h200', (ctx, W, H) => {
        const q = (st.pick && pickInfo().contrib[0]) || seq[Math.min(st.k, seq.length - 1)] || { e: 0, i: 0, j: 0, t: 0, s: 0 };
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

      /* ---------------- the nucleus of a picked block */
      const pickInfo = () => {
        const { r, col } = st.pick, m = M();
        const gj = Math.floor(r / m), s = r % m, gi = Math.floor(col / m), t = col % m;
        const contrib = [];
        for (let e = 0; e < st.ne; e++) {
          const i = gi - e * (st.nn - 1), j = gj - e * (st.nn - 1);
          if (i >= 0 && i < st.nn && j >= 0 && j < st.nn) contrib.push({ e, i, j, t, s });
        }
        return { gi, gj, s, t, contrib };
      };
      mat.canvas.style.cursor = 'pointer';
      mat.canvas.addEventListener('click', (ev) => {
        const g = mat._geo; if (!g) return;
        const R = mat.canvas.getBoundingClientRect(), x = ev.clientX - R.left, y = ev.clientY - R.top;
        const col = Math.floor((x - g.ox) / (3 * g.c)), r = Math.floor((y - g.oy) / (3 * g.c)), nb = g.n / 3;
        if (col < 0 || r < 0 || col >= nb || r >= nb || (st.pick && st.pick.r === r && st.pick.col === col)) st.pick = null;
        else st.pick = { r, col };
        if (st.play) { st.play = false; playBtn.textContent = '▶ Avvia'; }
        redraw();
      });
      const pickBox = h('div');
      const pickUI = () => {
        pickBox.innerHTML = '';
        if (!st.pick) {
          pickBox.appendChild(h('p.small.muted', 'Clicca su un blocco della matrice globale (o su un blocco vuoto) per vedere quale combinazione di indici lo genera e come si scrive il suo nucleo.'));
          return;
        }
        const P = pickInfo(), terms = EXP.taylor2(st.N), Ft = terms[P.t], Fs = terms[P.s];
        const m = M(), row0 = 3 * (P.gj * m + P.s) + 1, col0 = 3 * (P.gi * m + P.t) + 1;
        pickBox.appendChild(h('div.mtitle', { html: `Blocco righe ${row0}–${row0 + 2} · colonne ${col0}–${col0 + 2}` }));
        pickBox.appendChild(h('table.t',
          h('tr', h('th', ''), h('th', 'nodo globale'), h('th', 'funzione della sezione'), h('th', 'ruolo')),
          h('tr', h('td', h('b', 'righe')), h('td.mono', String(P.gj + 1)), h('td', { html: `s = ${P.s + 1}: F<sub>s</sub> = ${SC.mono(...Fs)}` }), h('td', 'spostamento virtuale δu')),
          h('tr', h('td', h('b', 'colonne')), h('td.mono', String(P.gi + 1)), h('td', { html: `τ = ${P.t + 1}: F<sub>τ</sub> = ${SC.mono(...Ft)}` }), h('td', 'spostamento reale u'))));
        if (!P.contrib.length) {
          pickBox.appendChild(h('div.note', { html: `<b>Blocco nullo</b>: i nodi ${P.gi + 1} e ${P.gj + 1} non appartengono allo stesso elemento, quindi nessun ciclo (i, j) li accoppia. È questo che rende la matrice a banda.` }));
          return;
        }
        // which loops produce it
        const lines = P.contrib.map((q) => `elemento ${q.e + 1}: &nbsp; i = ${q.i + 1}, j = ${q.j + 1}, τ = ${q.t + 1}, s = ${q.s + 1} &nbsp; → &nbsp; K<sup>(${q.e + 1})</sup><sub>τsij</sub>`);
        pickBox.appendChild(h('div.formula', { html: lines.join('<br>') + (P.contrib.length > 1
          ? `<br><b style="color:var(--warm)">Il nodo ${P.gi + 1} è in comune: K<sub>globale</sub> = ${P.contrib.map((q) => `K<sup>(${q.e + 1})</sup>`).join(' + ')}</b>` : '') }));
        // symbolic expression of the selected component, with the monomials substituted
        const [b, a] = st.comp;
        const compBox = h('div.nuc', { style: { margin: '6px 0 8px' } });
        for (let bb = 0; bb < 3; bb++) for (let aa = 0; aa < 3; aa++) {
          const btn = h('button' + (b === bb && a === aa ? '.on' : ''), { html: 'k<sub>' + COMP[bb] + COMP[aa] + '</sub>' });
          btn.addEventListener('click', () => { st.comp = [bb, aa]; pickUI(); });
          compBox.appendChild(btn);
        }
        const q0 = P.contrib[0];
        const T = [];
        FN.B1D[b].forEach(([p, gs, hj]) => FN.B1D[a].forEach(([qq, gt, hi]) => {
          const c = cName(p, qq);
          if (!c) return;
          const ds = dmono(Fs, gs), dt = dmono(Ft, gt);
          const prod = ds && dt ? { c: ds.c * dt.c, a: ds.a + dt.a, b: ds.b + dt.b } : null;
          T.push({ c, p, qq, gs, gt, hj, hi, prod });
        }));
        const expr = T.map((t, k) => {
          const gen = `<span class="c">${t.c}</span> ∫<sub>Ω</sub> <span class="f">F<sub>s${Fd[t.gs]}</sub> F<sub>τ${Fd[t.gt]}</sub></span> dΩ · ∫<sub>l</sub> <span class="n">N<sub>j${Nd[t.hj]}</sub> N<sub>i${Nd[t.hi]}</sub></span> dy`;
          const sub = t.prod ? `= <span class="c">${t.c}</span> ∫<sub>Ω</sub> <span class="f">${monoTxt(t.prod)}</span> dΩ · ∫<sub>l</sub> <span class="n">N<sub>${q0.j + 1}${Nd[t.hj]}</sub> N<sub>${q0.i + 1}${Nd[t.hi]}</sub></span> dy` : '= 0 (la derivata di F si annulla)';
          return `<span class="t" style="${t.prod ? '' : 'opacity:.45'}">${k ? '+ ' : ''}${gen} &nbsp; <span style="font-size:13px">${sub}</span></span>`;
        }).join('<br>');
        pickBox.appendChild(h('div.mtitle', { style: { marginTop: '10px' } }, 'Scegli una componente del nucleo 3×3'));
        pickBox.appendChild(compBox);
        pickBox.appendChild(h('div.expr', h('div.mtitle', { style: { textTransform: 'none', letterSpacing: '0', fontSize: '13px' }, html: `Componente k<sub>${COMP[b]}${COMP[a]}</sub> (riga δu<sub>${COMP[b]}</sub>, colonna u<sub>${COMP[a]}</sub>) con F<sub>τ</sub> = ${SC.mono(...Ft)}, F<sub>s</sub> = ${SC.mono(...Fs)}, N<sub>i</sub> = N<sub>${q0.i + 1}</sub>, N<sub>j</sub> = N<sub>${q0.j + 1}</sub>:` }), h('div', { html: expr })));
        // numeric value: unit square section, elements of unit length, E = 1, nu = 0.3
        const C = SC.MAT.C({ iso: true, E: 1, nu: 0.3 });
        const SI = BEAM.secInt(st.N, { type: 'rect', b: 1, h: 1 }), A = BEAM.axisInt(st.nn, 1);
        const K = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        P.contrib.forEach((q) => { const k = FN.nucleus1D(C, SI.S[q.s][q.t], A[q.j][q.i]); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) K[r][c] += k[r][c]; });
        pickBox.appendChild(h('div.mtitle', { style: { marginTop: '10px' } }, P.contrib.length > 1 ? 'Valore del blocco assemblato (somma dei due elementi)' : 'Valore del blocco'));
        pickBox.appendChild(SC.matrixView(K, { rowHead: ['δuₓ', 'δuᵧ', 'δu_z'], colHead: ['uₓ', 'uᵧ', 'u_z'], fmt: (v) => (Math.abs(v) < 1e-12 ? '0' : v.toFixed(4)), hl: (i, j) => i === b && j === a }));
        pickBox.appendChild(h('p.small.muted', `Sezione quadrata 1×1, elementi B${st.nn} di lunghezza 1, materiale isotropo E = 1, ν = 0.3 (C₁₁ = C₂₂ = C₃₃ = λ + 2G, C₁₂ = λ, C₄₄ = C₅₅ = C₆₆ = G). Gli stessi integrali del solutore delle dashboard 8 e 10.`));
      };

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
      const redraw = () => { mat.redraw(); elem.redraw(); ui(); pickUI(); };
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
        h('div', h('div.card', h('h3', 'Matrice di rigidezza globale', h('span.slidetag', 'slide 41, 44')), mat),
          h('div.card.sec-hl', { style: { marginTop: '12px' } }, h('h3', 'Il blocco selezionato: da quali indici nasce e il suo nucleo'), pickBox)),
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
