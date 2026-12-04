/* Dashboard: the orthotropic lamina. Off-axis stiffness, engineering constants
   versus the fibre angle and the shear-extension coupling of a lamina element. */
'use strict';

(function (SC) {
  const h = SC.h, MAT = SC.MAT, LA = SC.LA;

  SC.sections.push({
    id: 'lamina', title: 'Lamina ortotropa', sub: 'Rigidezza fuori asse e accoppiamento taglio-estensione',
    kicker: 'Limiti FEM classico · materiali compositi',
    lead: 'Una lamina unidirezionale è molto rigida lungo le fibre e cedevole in direzione trasversale. Ruotando le fibre di θ la lamina, tirata lungo x, si allunga, si contrae e si distorce a taglio: è l’ortotropia che rende difficile l’analisi dei compositi.',
    mount(body) {
      const st = { mat: 'cfrp', E1: 181, E2: 10.3, G12: 7.17, nu12: 0.28, th: 30, load: 'x', amp: 1 };
      const setMat = (k) => {
        const m = MAT.eng(MAT.lib[k]);
        st.mat = k; st.E1 = m.E1 / 1e9; st.E2 = m.E2 / 1e9; st.G12 = m.G12 / 1e9; st.nu12 = m.nu12;
      };
      const material = () => ({ E1: st.E1 * 1e9, E2: st.E2 * 1e9, E3: st.E2 * 1e9, G12: st.G12 * 1e9, G13: st.G12 * 1e9, G23: st.G12 * 1e9, nu12: st.nu12, nu13: st.nu12, nu23: 0.3 });
      const props = (th) => {
        const Qb = MAT.Qbar(MAT.Q(material()), th);
        const S = LA.inv(Qb);
        return { Qb, S, Ex: 1 / S[0][0], Ey: 1 / S[1][1], Gxy: 1 / S[2][2], nuxy: -S[0][1] / S[0][0], eta: S[0][2] / S[0][0] };
      };

      /* ---------------- lamina element */
      const elem = SC.canvas2d('h420', (ctx, W, H) => {
        const p = props(st.th);
        const sig = st.load === 'x' ? [1, 0, 0] : st.load === 'y' ? [0, 1, 0] : [0, 0, 1];
        const eps = p.S.map((r) => r[0] * sig[0] + r[1] * sig[1] + r[2] * sig[2]);
        const emax = Math.max(Math.abs(eps[0]), Math.abs(eps[1]), Math.abs(eps[2]) / 2, 1e-30);
        const L = 0.3 * Math.min(W, H), cx = W / 2, cy = H / 2 + 6;
        const k = 0.22 * st.amp / emax;                       // strain amplification
        const map = (x, y) => [x + k * (eps[0] * x + 0.5 * eps[2] * y), y + k * (0.5 * eps[2] * x + eps[1] * y)];
        const scr = (q) => [cx + q[0], cy - q[1]];
        const sq = [[-L, -L], [L, -L], [L, L], [-L, L]];
        // undeformed
        ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(139,156,192,0.6)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); sq.forEach((q, i) => { const s = scr(q); i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]); }); ctx.closePath(); ctx.stroke();
        ctx.setLineDash([]);
        // deformed
        const dq = sq.map((q) => scr(map(q[0], q[1])));
        ctx.beginPath(); dq.forEach((s, i) => (i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]))); ctx.closePath();
        ctx.fillStyle = 'rgba(99,140,255,0.16)'; ctx.fill();
        ctx.save(); ctx.clip();
        // fibres at theta
        const t = st.th * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
        ctx.strokeStyle = 'rgba(250,204,21,0.75)'; ctx.lineWidth = 1.3;
        for (let d = -2 * L; d <= 2 * L; d += L / 7) {
          const a = map(-3 * L * c - d * s, -3 * L * s + d * c), b = map(3 * L * c - d * s, 3 * L * s + d * c);
          const A = scr(a), B = scr(b);
          ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = '#9db6ff'; ctx.lineWidth = 2;
        ctx.beginPath(); dq.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke();
        // load arrows
        ctx.strokeStyle = ctx.fillStyle = '#f59e42'; ctx.lineWidth = 2;
        const arrow = (x0, y0, x1, y1) => {
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          const a = Math.atan2(y1 - y0, x1 - x0);
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - 9 * Math.cos(a - 0.4), y1 - 9 * Math.sin(a - 0.4));
          ctx.lineTo(x1 - 9 * Math.cos(a + 0.4), y1 - 9 * Math.sin(a + 0.4)); ctx.closePath(); ctx.fill();
        };
        const off = 0.32 * L;
        for (let i = -2; i <= 2; i++) {
          const v = i * L / 2.6;
          if (st.load === 'x') { arrow(cx + L + 14, cy - v, cx + L + 14 + off, cy - v); arrow(cx - L - 14, cy - v, cx - L - 14 - off, cy - v); }
          if (st.load === 'y') { arrow(cx + v, cy - L - 14, cx + v, cy - L - 14 - off); arrow(cx + v, cy + L + 14, cx + v, cy + L + 14 + off); }
          if (st.load === 's' && Math.abs(i) < 2) {
            arrow(cx + L + 12, cy + off / 2 - v * 0.6 + 10, cx + L + 12, cy - off / 2 - v * 0.6 - 10);
            arrow(cx - L - 12, cy - off / 2 - v * 0.6 - 10, cx - L - 12, cy + off / 2 - v * 0.6 + 10);
            arrow(cx - off / 2 + v * 0.6 - 10, cy - L - 12, cx + off / 2 + v * 0.6 + 10, cy - L - 12);
            arrow(cx + off / 2 + v * 0.6 + 10, cy + L + 12, cx - off / 2 + v * 0.6 - 10, cy + L + 12);
          }
        }
        // axes x, y and material 1, 2
        const ax = 34, ox = 26, oy = H - 24;
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = ctx.fillStyle = '#f87171'; arrow(ox, oy, ox + ax, oy); ctx.font = '600 12px Inter'; ctx.fillText('x', ox + ax + 6, oy + 4);
        ctx.strokeStyle = ctx.fillStyle = '#34d399'; arrow(ox, oy, ox, oy - ax); ctx.fillText('y', ox - 3, oy - ax - 8);
        ctx.strokeStyle = ctx.fillStyle = '#facc15';
        arrow(ox + 90, oy - 10, ox + 90 + ax * c, oy - 10 - ax * s); ctx.fillText('1', ox + 96 + ax * c, oy - 12 - ax * s);
        arrow(ox + 90, oy - 10, ox + 90 - ax * s, oy - 10 - ax * c); ctx.fillText('2', ox + 84 - ax * s, oy - 16 - ax * c);
        ctx.fillStyle = '#8b9cc0'; ctx.font = '12px Inter';
        ctx.fillText('fibre (1) a θ = ' + st.th + '°', ox + 130, oy);
        ctx.textAlign = 'right';
        ctx.fillText('deformazione amplificata · tratteggio: indeformato', W - 12, 18);
        ctx.textAlign = 'left';
      });

      /* ---------------- curves versus theta */
      const pE = new SC.Plot2D('h240'), pN = new SC.Plot2D('h240');
      const curves = () => {
        const E = [], Ey = [], G = [], nu = [], eta = [];
        for (let a = -90; a <= 90; a += 1) {
          const p = props(a);
          E.push([a, p.Ex / 1e9]); Ey.push([a, p.Ey / 1e9]); G.push([a, p.Gxy / 1e9]); nu.push([a, p.nuxy]); eta.push([a, p.eta]);
        }
        const vl = [{ x: st.th, color: '#facc15' }];
        pE.set({ title: 'Moduli apparenti [GPa]', xlabel: 'θ [°]', xlim: [-90, 90], vlines: vl, legendPos: 'right',
          series: [{ name: 'Eₓ', pts: E, color: '#638cff' }, { name: 'Eᵧ', pts: Ey, color: '#34d399', dash: [6, 4] }, { name: 'Gₓᵧ', pts: G, color: '#f59e42', dash: [2, 3] }] });
        pN.set({ title: 'Poisson e accoppiamento', xlabel: 'θ [°]', xlim: [-90, 90], vlines: vl, legendPos: 'right',
          series: [{ name: 'νₓᵧ', pts: nu, color: '#a78bfa' }, { name: 'ηₓᵧ,ₓ = S̄₁₆/S̄₁₁', pts: eta, color: '#f87171' }] });
      };

      /* ---------------- matrices and numbers */
      const matBox = h('div.mats'), numBox = h('div');
      const info = () => {
        const p = props(st.th);
        const Q = MAT.Q(material());
        const g = (M) => M.map((r) => r.map((v) => v / 1e9));
        matBox.innerHTML = '';
        matBox.appendChild(h('div', h('div.mtitle', 'Q (assi materiale) [GPa]'), SC.matrixView(g(Q), { rowHead: ['1', '2', '6'], colHead: ['1', '2', '6'] })));
        matBox.appendChild(h('div', h('div.mtitle', 'Q̄(θ) (assi x, y) [GPa]'), SC.matrixView(g(p.Qb), {
          rowHead: ['x', 'y', 'xy'], colHead: ['x', 'y', 'xy'], hl: (i, j) => (i === 2 || j === 2) && i !== j && st.th % 90 !== 0 })));
        const nu21 = st.nu12 * st.E2 / st.E1;
        numBox.innerHTML = '';
        numBox.appendChild(h('div.stats',
          SC.stat(SC.fmt(st.E1 / st.E2, 1), 'E₁ / E₂'),
          SC.stat(SC.fmt(st.nu12, 3), 'ν₁₂'),
          SC.stat(SC.fmt(nu21, 4), 'ν₂₁ = ν₁₂ E₂/E₁')));
        numBox.appendChild(h('div.stats',
          SC.stat(SC.fmt(p.Ex / 1e9, 1), 'Eₓ(θ) [GPa]'),
          SC.stat(SC.fmt(p.nuxy, 3), 'νₓᵧ(θ)'),
          SC.stat(SC.fmt(p.eta, 3), 'ηₓᵧ,ₓ(θ)', Math.abs(p.eta) > 1e-6 ? '#f87171' : null)));
        numBox.appendChild(h('div.formula', { html: 'Reciprocità: <span class="hl">ν₁₂ / E₁ = ν₂₁ / E₂</span> → tirando lungo le fibre la lamina si contrae molto; tirando trasversalmente quasi nulla.' }));
      };

      /* ---------------- controls */
      const sl = {};
      const redraw = () => { elem.redraw(); curves(); info(); };
      const syncSliders = () => { sl.E1.set(st.E1); sl.E2.set(st.E2); sl.G12.set(st.G12); sl.nu12.set(st.nu12); };
      const matSel = SC.select(['cfrp', 'gfrp', 'kevlar', 'pagano', 'al'].map((k) => ({ v: k, t: MAT.lib[k].name })), st.mat, (v) => { setMat(v); syncSliders(); redraw(); });
      sl.E1 = SC.sliderRow('E₁ [GPa]', 5, 250, 0.1, st.E1, (v) => { st.E1 = v; redraw(); });
      sl.E2 = SC.sliderRow('E₂ [GPa]', 1, 80, 0.1, st.E2, (v) => { st.E2 = v; redraw(); });
      sl.G12 = SC.sliderRow('G₁₂ [GPa]', 0.5, 40, 0.05, st.G12, (v) => { st.G12 = v; redraw(); });
      sl.nu12 = SC.sliderRow('ν₁₂', 0.05, 0.45, 0.01, st.nu12, (v) => { st.nu12 = v; redraw(); });
      const thRow = SC.sliderRow('Angolo delle fibre θ', -90, 90, 1, st.th, (v) => { st.th = v; redraw(); }, (v) => v + '°');
      const presets = SC.seg([0, 15, 30, 45, 60, 90].map((v) => ({ v, t: v + '°' })), st.th, (v) => { st.th = v; thRow.set(v); redraw(); });
      const ctrl = h('div.card',
        h('h3', 'Lamina'),
        SC.control('Materiale', matSel), sl.E1, sl.E2, sl.G12, sl.nu12,
        h('h3', { style: { marginTop: '14px' } }, 'Orientazione e carico'),
        thRow, SC.control('Angoli tipici', presets),
        SC.control('Tensione applicata', SC.seg([{ v: 'x', t: 'σₓ' }, { v: 'y', t: 'σᵧ' }, { v: 's', t: 'τₓᵧ' }], st.load, (v) => { st.load = v; redraw(); })),
        SC.sliderRow('Amplificazione', 0.2, 2, 0.05, st.amp, (v) => { st.amp = v; elem.redraw(); }),
        h('div.note', { html: 'Prova θ = 0° e 90°: nessuna distorsione. A θ ≈ 15–30° una trazione σₓ produce anche uno scorrimento γₓᵧ: è l’<b>accoppiamento taglio-estensione</b> (termini Q̄₁₆, Q̄₂₆).' }));

      body.appendChild(h('div.grid.stage',
        h('div', h('div.card', h('h3', 'Elemento di lamina sotto tensione', h('span.slidetag', 'slide 11')), elem),
          h('div.plots.p2', { style: { marginTop: '12px' } }, pE.wrap, pN.wrap)),
        ctrl));
      body.appendChild(h('div.grid.two', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'Matrici di rigidezza ridotta'), matBox,
          h('p.small.muted', 'Le celle evidenziate sono i termini di accoppiamento Q̄₁₆, Q̄₂₆: nulli solo per θ = 0° o 90°.')),
        h('div.card', h('h3', 'Cosa vedi'), numBox,
          h('ul.small',
            h('li', 'E₁/E₂ ≈ 10–20 per i compositi in carbonio: la risposta dipende fortemente dalla direzione.'),
            h('li', 'Il modulo apparente Eₓ crolla già a pochi gradi dalle fibre: la rigidezza è governata da G₁₂ e E₂.'),
            h('li', 'Lamine con proprietà diverse, incollate in un laminato, vorrebbero deformarsi in modo diverso: nasce il problema del laminato (dashboard successiva).')))));
      redraw();
    },
  });
})(window.SC);
