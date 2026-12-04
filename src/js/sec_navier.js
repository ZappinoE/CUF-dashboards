/* Dashboard: simply supported laminated plate, closed-form (Navier) CUF solution.
   CLT and FSDT as particular cases, ESL Taylor models TE1-TE4, layer-wise
   Lagrange models LW1-LW4 and a refined LW reference (LE4 with 4 sublayers per
   ply, which reproduces Pagano's 3D elasticity solution). The page layout follows
   the MUL2 web solver: summary cards, through-the-thickness plots with the plies. */
'use strict';

(function (SC) {
  const h = SC.h, MAT = SC.MAT, NAV = SC.NAVIER;
  const THEORIES = [
    { k: 'CLT', t: 'CLT', th: { kind: 'CLT' } },
    { k: 'FSDT', t: 'FSDT', th: { kind: 'FSDT' } },
    { k: 'TE1', t: 'ESL TE1', th: { kind: 'TE', N: 1 } },
    { k: 'TE2', t: 'ESL TE2', th: { kind: 'TE', N: 2 } },
    { k: 'TE3', t: 'ESL TE3', th: { kind: 'TE', N: 3 } },
    { k: 'TE4', t: 'ESL TE4', th: { kind: 'TE', N: 4 } },
    { k: 'LW1', t: 'LW LE1', th: { kind: 'LW', N: 1 } },
    { k: 'LW2', t: 'LW LE2', th: { kind: 'LW', N: 2 } },
    { k: 'LW4', t: 'LW LE4', th: { kind: 'LW', N: 4 } },
  ];
  const REF = { k: 'REF', t: 'Riferimento 3D (LW LE4 × 4)', th: { kind: 'LW', N: 4, sub: 4 } };
  const LAMS = {
    p3: { t: 'Pagano [0/90/0]', plies: [[0, 1], [90, 1], [0, 1]] },
    p2: { t: '[0/90] antisimmetrico', plies: [[0, 1], [90, 1]] },
    p4: { t: '[0/90/90/0]', plies: [[0, 1], [90, 1], [90, 1], [0, 1]] },
    sw: { t: 'Sandwich [0/core/0]', plies: [[0, 0.1], ['core', 0.8], [0, 0.1]] },
    iso: { t: 'Monostrato [0]', plies: [[0, 1]] },
  };
  const DASH = { CLT: [8, 4], FSDT: [6, 4], TE1: [2, 3], TE2: [4, 3], TE3: null, TE4: null, LW1: [6, 3], LW2: [3, 3], LW4: null, REF: [1, 4] };

  SC.sections.push({
    id: 'navier', title: 'Piastra laminata', sub: 'Soluzione di Navier CUF: CLT, FSDT, ESL TE, layer-wise',
    kicker: 'Applicazioni · materiali compositi · verso la lezione 2',
    lead: 'Piastra appoggiata in laminato cross-ply con carico bisinusoidale: il problema di Pagano. Lo stesso nucleo fondamentale genera CLT, FSDT, i modelli ESL di Taylor e i modelli layer-wise; la soluzione esatta in forma chiusa permette di confrontarli senza errore di mesh.',
    mount(body) {
      const st = { lam: 'p3', mat: 'pagano', ah: 4, m: 1, n: 1, shear: 'hooke', sel: new Set(['CLT', 'FSDT', 'TE3', 'LW2']) };
      let res = null;

      const layers = (hh) => {
        const L = LAMS[st.lam];
        const tot = L.plies.reduce((s, p) => s + p[1], 0);
        return L.plies.map(([th, f]) => (th === 'core'
          ? { mat: MAT.lib.core, t: hh * f / tot, th: 0, core: true }
          : { mat: MAT.lib[st.mat], t: hh * f / tot, th }));
      };
      const compute = () => {
        const a = 1, hh = a / st.ah;
        const lay = layers(hh);
        const ET = MAT.eng(MAT.lib[st.mat]).E2;
        const p0 = 1;
        const one = (T) => {
          const t0 = performance.now();
          const r = NAV.solve({ a, b: a, layers: lay, p0, m: st.m, n: st.n, theory: T.th });
          r.time = performance.now() - t0;
          const P = r.prof, nP = P.z.length;
          const sxz = st.shear === 'hooke' && T.k !== 'CLT' ? P.sxz : P.eq.sxz;
          const szz = st.shear === 'hooke' && T.k !== 'CLT' ? P.szz : P.eq.szz;
          r.w = 100 * ET * hh ** 3 * r.wmid / (p0 * a ** 4);
          r.sxxTop = P.sxx[nP - 1] / (p0 * st.ah ** 2);
          r.sxzMax = Math.max(...sxz.map(Math.abs)) / (p0 * st.ah);
          r.sxzMid = sxz[Math.floor(nP / 2)] / (p0 * st.ah);
          r.sxz = sxz; r.szz = szz;
          return r;
        };
        res = { ref: one(REF), list: THEORIES.filter((T) => st.sel.has(T.k)).map((T) => ({ T, r: one(T) })), hh, lay };
      };

      /* ---------------- plots */
      const pU = new SC.Plot2D('h320'), pW = new SC.Plot2D('h320'), pS = new SC.Plot2D('h320'), pT = new SC.Plot2D('h320'), pZ = new SC.Plot2D('h320');
      const plots = () => {
        const hh = res.hh;
        let z0 = -0.5;
        const bands = res.lay.map((L) => {
          const b = { y0: z0, y1: z0 + L.t / hh, color: L.core ? 'rgba(52,211,153,0.10)' : (L.th === 0 ? 'rgba(99,140,255,0.16)' : 'rgba(245,158,66,0.14)'), label: L.core ? 'core' : L.th + '°' };
          z0 += L.t / hh; return b;
        });
        const ser = (fn) => [...res.list.map(({ T, r }) => ({ name: T.t, color: SC.THEORY_COLORS[T.k], dash: DASH[T.k], lw: 2, pts: r.prof.z.map((z, i) => [fn(r, i), z / hh]) })),
          { name: 'Rif. 3D', color: '#ffffff', lw: 1.2, marker: 'o', line: false, markEvery: 3, msize: 2.4, pts: res.ref.prof.z.map((z, i) => [fn(res.ref, i), z / hh]) }];
        const base = { ylabel: 'z / h', bands, ylim: [-0.5, 0.5] };
        const ET = MAT.eng(MAT.lib[st.mat]).E2;
        const wn = 100 * ET * hh ** 3, sn = st.ah ** 2, tn = st.ah;
        pU.set({ ...base, title: 'ūₓ = uₓ · 100Eₜ h²/(p a³)', xlabel: 'ūₓ', legend: false, series: ser((r, i) => r.prof.ux[i] * wn / hh) });
        pW.set({ ...base, title: 'w̄ = 100 Eₜ h³ w/(p a⁴)', xlabel: 'w̄', legend: false, series: ser((r, i) => r.prof.uz[i] * wn) });
        pS.set({ ...base, title: 'σ̄ₓₓ = σₓₓ/(p (a/h)²)', xlabel: 'σ̄ₓₓ', legend: false, series: ser((r, i) => r.prof.sxx[i] / sn) });
        pT.set({ ...base, title: 'τ̄ₓz = σₓz/(p a/h)' + (st.shear === 'hooke' ? ' · da Hooke' : ' · da equilibrio'), xlabel: 'τ̄ₓz', legendPos: 'right', series: ser((r, i) => r.sxz[i] / tn) });
        pZ.set({ ...base, title: 'σ̄zz = σzz / p' + (st.shear === 'hooke' ? ' · da Hooke' : ' · da equilibrio'), xlabel: 'σ̄zz', legend: false, series: ser((r, i) => r.szz[i]) });
      };

      /* ---------------- summary cards and table */
      const cards = h('div.sumcards'), table = h('div');
      const summary = () => {
        cards.innerHTML = '';
        const all = [...res.list, { T: REF, r: res.ref }];
        all.forEach(({ T, r }) => {
          const e = (r.w / res.ref.w - 1) * 100;
          cards.appendChild(h('div.sumcard', { style: { borderTopColor: SC.THEORY_COLORS[T.k] } },
            h('div.t', h('i', { style: { background: SC.THEORY_COLORS[T.k] } }), T.k === 'REF' ? 'RIF. 3D w̄' : T.t + ' w̄'),
            h('b', r.w.toFixed(4)), h('span.e', T.k === 'REF' ? `${r.ndof} DOF` : `${e >= 0 ? '+' : ''}${e.toFixed(1)} % · ${r.ndof} DOF`)));
        });
        table.innerHTML = '';
        const tb = h('table.t', h('tr', h('th', 'Modello'), h('th', 'DOF (per armonica)'), h('th', 'w̄'), h('th', 'errore w̄'), h('th', 'σ̄ₓₓ top'), h('th', 'errore'), h('th', 'max |τ̄ₓz|'), h('th', 'errore')));
        all.forEach(({ T, r }) => {
          const er = (v, ref) => (T.k === 'REF' ? '–' : ((v / ref - 1) * 100).toFixed(1) + ' %');
          tb.appendChild(h('tr' + (T.k === 'REF' ? '.hl' : ''), h('td', h('span', { style: { color: SC.THEORY_COLORS[T.k], fontWeight: 600 } }, T.t)), h('td.mono', String(r.ndof)),
            h('td.mono', r.w.toFixed(4)), h('td.mono', er(r.w, res.ref.w)), h('td.mono', r.sxxTop.toFixed(4)), h('td.mono', er(r.sxxTop, res.ref.sxxTop)),
            h('td.mono', r.sxzMax.toFixed(4)), h('td.mono', er(r.sxzMax, res.ref.sxzMax))));
        });
        table.appendChild(tb);
      };

      /* ---------------- 3D preview */
      const v3 = new SC.View3D('h280');
      v3.view(-0.7, 0.55);
      v3.build = (v) => {
        if (!res) return;
        const a = 1, n = 14;
        const tv = 0.12;                                     // displayed thickness (exaggerated)
        const W = 0.12;
        const w = (x, y) => W * Math.sin(st.m * Math.PI * x) * Math.sin(st.n * Math.PI * y);
        // top surface coloured by w
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const p = [[i / n, j / n], [(i + 1) / n, j / n], [(i + 1) / n, (j + 1) / n], [i / n, (j + 1) / n]];
          const c = Math.abs(w((i + 0.5) / n, (j + 0.5) / n)) / W;
          v.poly(p.map(([x, y]) => [x - 0.5, y - 0.5, tv / 2 - w(x, y)]), SC.jet(c), { stroke: 'rgba(10,15,30,0.3)', lw: 0.5 });
        }
        // laminate edges on the two visible sides
        let z = -tv / 2;
        res.lay.forEach((L) => {
          const t = tv * L.t / res.hh;
          const col = L.core ? [52, 211, 153] : L.th === 0 ? [99, 140, 255] : [245, 158, 66];
          for (let i = 0; i < n; i++) {
            const x0 = i / n, x1 = (i + 1) / n;
            v.poly([[x0 - 0.5, -0.5, z - w(x0, 0)], [x1 - 0.5, -0.5, z - w(x1, 0)], [x1 - 0.5, -0.5, z + t - w(x1, 0)], [x0 - 0.5, -0.5, z + t - w(x0, 0)]], col, { alpha: 0.9 });
            v.poly([[0.5, x0 - 0.5, z - w(1, x0)], [0.5, x1 - 0.5, z - w(1, x1)], [0.5, x1 - 0.5, z + t - w(1, x1)], [0.5, x0 - 0.5, z + t - w(1, x0)]], col, { alpha: 0.9 });
          }
          z += t;
        });
        v.text([0, -0.62, -0.15], 'a', '#8b9cc0'); v.text([0.62, 0, -0.15], 'b = a', '#8b9cc0');
        v.text([-0.5, -0.5, 0.35], `a/h = ${st.ah}`, '#facc15', { font: '600 12px Inter' });
        if (!v._fitted) v.fit([[-0.6, -0.6, -0.2], [0.6, 0.6, 0.2]], 0.85);
      };

      const update = () => { compute(); plots(); summary(); v3.request(); };
      const ctrl = h('div.card',
        h('h3', 'Laminato'),
        SC.control('Sequenza', SC.select(Object.keys(LAMS).map((k) => ({ v: k, t: LAMS[k].t })), st.lam, (v) => { st.lam = v; update(); })),
        SC.control('Materiale delle lamine', SC.select(['pagano', 'cfrp', 'gfrp'].map((k) => ({ v: k, t: MAT.lib[k].name })), st.mat, (v) => { st.mat = v; update(); })),
        SC.control('Snellezza a/h', SC.seg([2, 4, 5, 10, 20, 50, 100].map((v) => ({ v, t: String(v) })), st.ah, (v) => { st.ah = v; update(); })),
        SC.control('Semi-onde m, n del carico', SC.seg([[1, 1], [1, 2], [2, 2], [3, 3]].map((q) => ({ v: q.join(','), t: q.join(',') })), '1,1', (v) => { [st.m, st.n] = v.split(',').map(Number); update(); })),
        h('h3', { style: { marginTop: '12px' } }, 'Teorie a confronto'),
        SC.multi(THEORIES.map((T) => ({ v: T.k, t: T.t, color: SC.THEORY_COLORS[T.k] })), st.sel, () => update()),
        h('p.small.muted', 'Il riferimento 3D (punti bianchi) è sempre visibile.'),
        SC.control('Tensioni trasversali', SC.seg([{ v: 'hooke', t: 'Da legge di Hooke' }, { v: 'eq', t: 'Da equilibrio 3D' }], st.shear, (v) => { st.shear = v; update(); })),
        h('div.note', { html: 'Con <b>a/h = 100</b> tutte le teorie coincidono con CLT. Scendendo a <b>a/h = 4</b> CLT sottostima la freccia di circa l201980 %, gli ESL migliorano ma restano lontani; solo i modelli <b>layer-wise</b> colgono lo zig-zag di uₓ e la continuità di τₓz.' }));

      body.appendChild(cards);
      body.appendChild(h('div.grid.stage',
        h('div',
          h('div.plots', { style: { gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' } }, pW.wrap, pU.wrap, pS.wrap, pT.wrap, pZ.wrap,
            h('div.card', { style: { padding: '8px' } }, h('h3', { style: { margin: '2px 6px 6px' } }, 'Geometria e deformata'), v3.wrap))),
        ctrl));
      body.appendChild(h('div.card', { style: { marginTop: '16px' } }, h('h3', 'Confronto quantitativo (valori massimi, punti di Pagano)'), table,
        h('p.small.muted', 'w e σₓₓ al centro della piastra, τₓz al bordo (x = 0, y = b/2). Eₜ = E₂ della lamina. Riferimento: modello layer-wise LE4 con 4 sotto-strati per lamina, che riproduce la soluzione 3D di Pagano (es. [0/90/0], a/h = 4: w̄ = 2.006).')));
      body.appendChild(h('div.grid.two', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'Lo stesso nucleo, teorie diverse'),
          h('table.t',
            h('tr', h('th', 'Modello'), h('th', 'Fτ(z)'), h('th', 'Note')),
            h('tr', h('td', 'CLT'), h('td', '1, z (u_z: 1)'), h('td', 'taglio trasversale penalizzato → Kirchhoff')),
            h('tr', h('td', 'FSDT'), h('td', '1, z (u_z: 1)'), h('td', 'fattore di taglio 5/6, σzz = 0')),
            h('tr', h('td', 'ESL TE N'), h('td', '1, z, z², …, zᴺ'), h('td', 'un’espansione per tutto il laminato')),
            h('tr', h('td', 'LW LE N'), h('td', 'Lagrange in ogni lamina'), h('td', 'continuità di u alle interfacce, DOF ∝ numero di lamine'))),
          h('p.small.muted', 'Con N = 1 si usa la legge di Hooke ridotta (σzz = 0) per evitare il Poisson locking (cap. 10 del libro).')),
        h('div.card', h('h3', 'Cosa osservare'),
          h('ul.small',
            h('li', { html: '<b>uₓ(z)</b>: lineare per CLT/FSDT, curva per ESL, a zig-zag per LW e riferimento: le lamine a 90° sono molto più cedevoli a taglio.' }),
            h('li', { html: '<b>τₓz da Hooke</b>: discontinua tra le lamine e non nulla sulle facce per gli ESL; passando a <b>da equilibrio</b> anche gli ESL danno profili accettabili.' }),
            h('li', { html: '<b>Sandwich</b>: con un core morbido l’errore dei modelli ESL resta grande anche ad alti ordini: serve una descrizione layer-wise (lezione 2).' })))));
      update();
      return () => v3.stopAnimation();
    },
  });
})(window.SC);
