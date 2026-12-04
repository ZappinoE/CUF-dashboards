/* Dashboard: sandwich plates. Pagano (1970) benchmark of the book (section 15.4.2):
   simply supported square sandwich plate, bisinusoidal pressure on the top face,
   faces hf = 0.1 h, honeycomb core. The core density is the parameter: with the
   Gibson-Ashby scaling of a honeycomb the out-of-plane moduli grow like rho and the
   in-plane ones like rho^3. A dense core makes the two faces work as the flanges of one
   section (membrane stresses); a light core lets every face bend on its own. */
'use strict';

(function (SC) {
  const h = SC.h, MAT = SC.MAT, NAV = SC.NAVIER;
  const RHO0 = 80;                               // density of the benchmark core [kg/m^3]
  const RHO_MIN = 8, RHO_MAX = 320;
  const BOOK = { 2: 21.3, 4: 7.5, 10: 2.2, 20: 1.2, 50: 0.93 };   // 3D, Table 15.1
  const BOOK_LM4 = { 2: 22.103, 4: 7.5947, 10: 2.2001, 20: 1.2260, 50: 0.93433 };
  const THEORIES = [
    { k: 'CLT', t: 'CLT', th: { kind: 'CLT' } },
    { k: 'FSDT', t: 'FSDT', th: { kind: 'FSDT' } },
    { k: 'TE2', t: 'ESL TE2', th: { kind: 'TE', N: 2 } },
    { k: 'TE3', t: 'ESL TE3', th: { kind: 'TE', N: 3 } },
    { k: 'TE4', t: 'ESL TE4', th: { kind: 'TE', N: 4 } },
    { k: 'LW1', t: 'LW LE1', th: { kind: 'LW', N: 1 } },
    { k: 'LW2', t: 'LW LE2', th: { kind: 'LW', N: 2 } },
  ];
  const REF = { k: 'REF', t: 'Riferimento LW LE4', th: { kind: 'LW', N: 4, sub: 1 } };
  const DASH = { CLT: [8, 4], FSDT: [6, 4], TE2: [4, 3], TE3: null, TE4: null, LW1: [6, 3], LW2: [3, 3] };

  /** honeycomb core at density rho (Gibson-Ashby): out-of-plane ~ rho, in-plane ~ rho^3 */
  const coreAt = (rho) => {
    const r = rho / RHO0, c = MAT.lib.core;
    const E1 = c.E1 * r ** 3;
    return { name: 'core', E1, E2: E1, E3: c.E3 * r, G12: c.G12 * r ** 3, G13: c.G13 * r, G23: c.G23 * r,
      nu12: c.nu12, nu13: 0.25 * E1 / (c.E3 * r), nu23: 0.25 * E1 / (c.E3 * r) };
  };
  const logTicks = () => [5, 10, 20, 50, 100, 200, 500].map((v) => ({ v: Math.log10(v), t: String(v) }));

  SC.sections.push({
    id: 'sandwich', title: 'Piastre sandwich', sub: 'Densità del core e funzionamento delle facce: dal sandwich a due piastre indipendenti',
    kicker: 'Applicazioni · sandwich · benchmark di Pagano',
    lead: 'Benchmark del libro (§15.4.2, Pagano 1970): piastra quadrata appoggiata, pressione bisinusoidale sulla faccia superiore, facce hf = 0.1 h e core a nido d’ape. Cambia la densità del core: con un core denso le facce lavorano a membrana come le ali di una trave, con un core leggero ogni faccia flette per conto suo e i modelli ESL non bastano più.',
    mount(body) {
      const st = { rho: RHO0, ah: 4, hf: 0.1, sel: new Set(['CLT', 'FSDT', 'TE3', 'LW1']), amp: 1 };
      const face = MAT.lib.pagano, ET = face.E2;

      const layers = (rho, ah, hf) => {
        const hh = 1;
        return { hh, a: ah * hh, lay: [{ mat: face, t: hf * hh, th: 0 }, { mat: coreAt(rho), t: (1 - 2 * hf) * hh, th: 0, core: true }, { mat: face, t: hf * hh, th: 0 }] };
      };
      const run = (T, rho, ah, hf) => {
        const { hh, a, lay } = layers(rho, ah, hf);
        const r = NAV.solve({ a, b: a, layers: lay, p0: 1, m: 1, n: 1, theory: T.th });
        r.wbar = r.wmid * 100 * ET * hh ** 3 / a ** 4;
        r.a = a; r.hh = hh;
        return r;
      };
      /* local bending of a face from sigma_xx on its outer and inner surfaces. In an ideal
         sandwich the section stays plane: sigma_in / sigma_out = (h/2 - hf) / (h/2) = b0
         (0 % local bending). Two faces bending on their own: sigma_in = -sigma_out (100 %). */
      const faceWork = (r, ply) => {
        const idx = r.prof.ply.map((p, i) => (p === ply ? i : -1)).filter((i) => i >= 0);
        const s0 = r.prof.sxx[idx[0]], s1 = r.prof.sxx[idx[idx.length - 1]];
        const out = ply === 0 ? s0 : s1, inn = ply === 0 ? s1 : s0;
        const hh = r.h, hf = r.plies[ply].z1 - r.plies[ply].z0, b0 = (hh / 2 - hf) / (hh / 2);
        const beta = Math.max(0, Math.min(1, (b0 - inn / out) / (b0 + 1)));
        return { beta, out, inn };
      };

      /* ---------------- results at the current density */
      let res = null;
      const solveNow = () => {
        const ref = run(REF, st.rho, st.ah, st.hf);
        const clt = run(THEORIES[0], st.rho, st.ah, st.hf);
        res = { ref, clt, list: THEORIES.filter((T) => st.sel.has(T.k)).map((T) => ({ T, r: T.k === 'CLT' ? clt : run(T, st.rho, st.ah, st.hf) })),
          top: faceWork(ref, 2), bot: faceWork(ref, 0) };
      };

      /* ---------------- sweep over the density */
      let sweep = null;
      const sweepNow = () => {
        const n = 26, rows = [];
        for (let i = 0; i <= n; i++) {
          const rho = RHO_MIN * Math.pow(RHO_MAX / RHO_MIN, i / n);
          const ref = run(REF, rho, st.ah, st.hf);
          const row = { rho, x: Math.log10(rho), w: ref.wbar, top: faceWork(ref, 2).beta, bot: faceWork(ref, 0).beta, err: {} };
          const clt = run(THEORIES[0], rho, st.ah, st.hf);
          row.shear = 1 - clt.wbar / ref.wbar;
          THEORIES.forEach((T) => { if (st.sel.has(T.k)) row.err[T.k] = 100 * ((T.k === 'CLT' ? clt.wbar : run(T, rho, st.ah, st.hf).wbar) / ref.wbar - 1); });
          rows.push(row);
        }
        sweep = rows;
      };

      /* ---------------- side view of the deformed plate (section y = b/2) */
      const side = SC.canvas2d('h320', (ctx, W, H) => {
        if (!res) return;
        const r = res.ref, P = r.prof, a = r.a, hh = r.hh;
        const pad = 46, Lw = W - 2 * pad, Hd = Math.min(0.34 * Lw, H - 160);
        const sx = Lw / a, sz = Hd / hh;
        const ox = pad, oy = H / 2 + 18;
        const umax = Math.max(1e-30, ...P.ux.map(Math.abs)), wmax = Math.max(1e-30, ...P.uz.map(Math.abs));
        const ku = 0.05 * a * st.amp / umax, kw = 0.16 * hh * 1.6 * st.amp / wmax;
        const smax = Math.max(1e-30, ...P.sxx.map(Math.abs));
        const nx = 32;
        const pt = (x, i) => {
          const c = Math.cos(Math.PI * x / a), s = Math.sin(Math.PI * x / a);
          return [ox + sx * (x + ku * P.ux[i] * c), oy - sz * (P.z[i] - kw * P.uz[i] * s)];
        };
        // undeformed
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(200,210,235,0.4)'; ctx.lineWidth = 1;
        ctx.strokeRect(ox, oy - sz * hh / 2, sx * a, sz * hh); ctx.setLineDash([]);
        // cells coloured by sigma_xx
        for (let i = 0; i + 1 < P.z.length; i++) {
          if (P.ply[i] !== P.ply[i + 1]) continue;
          const core = P.ply[i] === 1;
          for (let j = 0; j < nx; j++) {
            const x0 = a * j / nx, x1 = a * (j + 1) / nx, xm = (x0 + x1) / 2;
            const sv = 0.5 * (P.sxx[i] + P.sxx[i + 1]) * Math.sin(Math.PI * xm / a);
            const q = [pt(x0, i), pt(x1, i), pt(x1, i + 1), pt(x0, i + 1)];
            ctx.fillStyle = core ? SC.rgb([52, 211, 153], 0.16 + 0.5 * Math.abs(sv) / smax) : SC.rgb(SC.diverging(sv / smax), 0.95);
            ctx.beginPath(); q.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
          }
        }
        // interfaces and outer faces
        const zs = [];
        P.z.forEach((z, i) => { if (i === 0 || i === P.z.length - 1 || P.ply[i] !== P.ply[i - 1]) zs.push(i); });
        zs.forEach((i) => {
          ctx.strokeStyle = 'rgba(232,236,244,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath();
          for (let j = 0; j <= nx; j++) { const p = pt(a * j / nx, i); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
          ctx.stroke();
        });
        // material lines (initially vertical): the zig-zag of the sandwich
        [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].forEach((f) => {
          ctx.strokeStyle = f === 0 || f === 1 ? '#facc15' : 'rgba(250,204,21,0.55)'; ctx.lineWidth = f === 0 || f === 1 ? 2.2 : 1.2;
          ctx.beginPath(); P.z.forEach((z, i) => { const p = pt(a * f, i); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.stroke();
        });
        // supports
        ctx.fillStyle = '#8b9cc0';
        [0, a].forEach((x) => { const p = [ox + sx * x, oy + sz * hh / 2]; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - 9, p[1] + 14); ctx.lineTo(p[0] + 9, p[1] + 14); ctx.closePath(); ctx.fill(); });
        // pressure
        ctx.strokeStyle = '#f87171'; ctx.fillStyle = '#f87171'; ctx.lineWidth = 1.4;
        for (let j = 1; j < 12; j++) {
          const x = a * j / 12, L = 26 * Math.sin(Math.PI * x / a), p = [ox + sx * x, oy - sz * hh / 2 - 6];
          ctx.beginPath(); ctx.moveTo(p[0], p[1] - L); ctx.lineTo(p[0], p[1]); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - 3.5, p[1] - 7); ctx.lineTo(p[0] + 3.5, p[1] - 7); ctx.fill();
        }
        ctx.fillStyle = '#c9d4ee'; ctx.font = '12px Inter';
        ctx.fillText('Sezione y = b/2 (spessore non in scala) · facce colorate con σxx: rosso trazione, blu compressione', 10, 18);
        ctx.fillStyle = '#8b9cc0';
        ctx.fillText('linee gialle: segmenti inizialmente verticali (zig-zag agli appoggi) · u e w amplificati separatamente', 10, H - 10);
        // face behaviour labels
        const lab = (fw, y, name) => {
          const kind = fw.beta < 0.25 ? 'membrana' : fw.beta < 0.6 ? 'membrana + flessione' : 'flessione locale';
          ctx.fillStyle = fw.beta < 0.25 ? '#34d399' : fw.beta < 0.6 ? '#facc15' : '#f87171';
          ctx.font = '600 12px Inter'; ctx.textAlign = 'right';
          ctx.fillText(`${name}: ${kind} (${Math.round(100 * fw.beta)} % flessione locale)`, W - 12, y);
          ctx.textAlign = 'left';
        };
        lab(res.top, 38, 'faccia superiore');
        lab(res.bot, H - 30, 'faccia inferiore');
      });

      /* ---------------- plots */
      const pu = new SC.Plot2D('h300'), ps = new SC.Plot2D('h300'), pt = new SC.Plot2D('h300'), pw = new SC.Plot2D('h300');
      const pBeta = new SC.Plot2D('h300'), pErr = new SC.Plot2D('h300'), pSh = new SC.Plot2D('h300');
      const bandsOf = (r) => {
        const hf = st.hf;
        return [{ y0: -0.5, y1: -0.5 + hf, color: 'rgba(99,140,255,0.16)', label: 'faccia' }, { y0: -0.5 + hf, y1: 0.5 - hf, color: 'rgba(52,211,153,0.08)', label: 'core' }, { y0: 0.5 - hf, y1: 0.5, color: 'rgba(99,140,255,0.16)', label: 'faccia' }];
      };
      const profPlots = () => {
        const ref = res.ref, ah = st.ah, hh = ref.hh;
        const nU = (u) => u * ET / (hh * ah ** 3), nS = (s) => s / ah ** 2, nT = (s) => s / ah, nW = (w) => w * 100 * ET * hh ** 3 / ref.a ** 4;
        const ser = (r, f, key, name, color, dash, lw, breaks) => {
          const pts = [];
          r.prof.z.forEach((z, i) => {
            if (breaks && i && r.prof.ply[i] !== r.prof.ply[i - 1]) pts.push(null);
            pts.push([f(key(r, i)), z / hh]);
          });
          return { name, pts, color, dash, lw };
        };
        const all = (f, key, breaks, keyEsl) => [
          ...res.list.map(({ T, r }) => ser(r, f, T.th.kind === 'LW' ? key : (keyEsl || key), T.t, SC.THEORY_COLORS[T.k], DASH[T.k], 1.8, breaks)),
          ser(ref, f, key, REF.t, '#ffffff', null, 2.6, breaks)];
        const bands = bandsOf();
        pu.set({ title: 'ū = uₓ E_T / (p h (a/h)³) in x = 0', xlabel: 'ū', ylabel: 'z / h', bands, ylim: [-0.5, 0.5], legendPos: 'right',
          series: all(nU, (r, i) => r.prof.ux[i]) });
        ps.set({ title: 'σ̄xx = σxx / (p (a/h)²) al centro', xlabel: 'σ̄xx', ylabel: 'z / h', bands, ylim: [-0.5, 0.5], legend: false,
          series: all(nS, (r, i) => r.prof.sxx[i], true) });
        pt.set({ title: 'σ̄xz = σxz / (p a/h) (ESL: da equilibrio)', xlabel: 'σ̄xz', ylabel: 'z / h', bands, ylim: [-0.5, 0.5], legend: false,
          series: all(nT, (r, i) => r.prof.sxz[i], true, (r, i) => r.prof.eq.sxz[i]) });
        pw.set({ title: 'w̄(z): schiacciamento del core', xlabel: 'w̄', ylabel: 'z / h', bands, ylim: [-0.5, 0.5], legend: false,
          series: all(nW, (r, i) => r.prof.uz[i]) });
      };
      const sweepPlots = () => {
        if (!sweep) return;
        const xv = Math.log10(st.rho), x0 = Math.log10(RHO_MIN), x1 = Math.log10(RHO_MAX);
        const vl = [{ x: xv, color: 'rgba(250,204,21,0.8)' }, { x: Math.log10(RHO0), color: 'rgba(255,255,255,0.35)', dash: [2, 4] }];
        pBeta.set({ title: 'Flessione locale delle facce (0 % = sandwich ideale)', xlabel: 'densità del core ρ [kg/m³] (scala log)', ylabel: '% flessione',
          xlim: [x0, x1], ylim: [0, 100], xticks: logTicks(), vlines: vl, legendPos: 'right',
          series: [{ name: 'faccia superiore', pts: sweep.map((r) => [r.x, 100 * r.top]), color: '#f87171', lw: 2.4 },
            { name: 'faccia inferiore', pts: sweep.map((r) => [r.x, 100 * r.bot]), color: '#638cff', lw: 2.4, dash: [6, 4] }],
          bands: [{ y0: 0, y1: 25, color: 'rgba(52,211,153,0.08)', label: 'membrana' }, { y0: 60, y1: 100, color: 'rgba(248,113,113,0.08)', label: 'flessione' }] });
        const ks = THEORIES.filter((T) => st.sel.has(T.k));
        pErr.set({ title: 'Errore su w̄ rispetto al riferimento LW', xlabel: 'densità del core ρ [kg/m³] (scala log)', ylabel: 'errore %',
          xlim: [x0, x1], xticks: logTicks(), vlines: vl, legendPos: 'right',
          series: ks.map((T) => ({ name: T.t, pts: sweep.map((r) => [r.x, r.err[T.k]]), color: SC.THEORY_COLORS[T.k], dash: DASH[T.k], lw: 2 })) });
        pSh.set({ title: 'Quota di w dovuta al taglio del core', xlabel: 'densità del core ρ [kg/m³] (scala log)', ylabel: '% di w',
          xlim: [x0, x1], ylim: [0, 100], xticks: logTicks(), vlines: vl, legend: false,
          series: [{ pts: sweep.map((r) => [r.x, 100 * r.shear]), color: '#34d399', lw: 2.4 }] });
      };

      /* ---------------- stats and benchmark */
      const cards = h('div.sumcards'), bench = h('div'), coreBox = h('div');
      const statsNow = () => {
        const ref = res.ref;
        cards.innerHTML = '';
        const card = (k, v, sub, col) => h('div.sumcard', { style: { borderTopColor: col } }, h('div.t', h('i', { style: { background: col } }), k), h('b', v), h('span.e', sub));
        cards.appendChild(card('w̄ riferimento', SC.fmt(ref.wbar, 4), 'LW LE4 · a/h = ' + st.ah, '#ffffff'));
        res.list.forEach(({ T, r }) => {
          const e = 100 * (r.wbar / ref.wbar - 1);
          cards.appendChild(card(T.t, SC.fmt(r.wbar, 4), (e >= 0 ? '+' : '') + e.toFixed(1) + ' %', SC.THEORY_COLORS[T.k]));
        });
        const c = coreAt(st.rho);
        coreBox.innerHTML = '';
        coreBox.appendChild(h('table.t',
          h('tr', h('th', 'Core'), h('th', 'valore'), h('th', 'rapporto faccia/core')),
          h('tr', h('td', 'G_xz = G_yz'), h('td.mono', SC.fmt(c.G13 / 1e9, 4)), h('td.mono', SC.fmt(face.G12 / c.G13, 3))),
          h('tr', h('td', 'E_z'), h('td.mono', SC.fmt(c.E3 / 1e9, 4)), h('td.mono', SC.fmt(face.E2 / c.E3, 3))),
          h('tr', h('td', 'E_x = E_y'), h('td.mono', SC.fmtE(c.E1 / 1e9, 2)), h('td.mono', SC.fmtE(face.E1 / c.E1, 2)))),
          h('p.small.muted', 'Moduli nella scala del benchmark (E_T faccia = 1). Gibson-Ashby per il nido d’ape: E_z, G_xz ∝ ρ; E_x, G_xy ∝ ρ³.'));
        bench.innerHTML = '';
        const isB = Math.abs(st.rho - RHO0) < 0.5 && Math.abs(st.hf - 0.1) < 1e-9;
        if (isB) {
          bench.appendChild(h('div.note.ok', { html: `<b>Benchmark del libro</b> (Tab. 15.1, a/h = ${st.ah}): 3D Pagano w̄ = ${BOOK[st.ah]}, LM4 del libro ${BOOK_LM4[st.ah]}, questa pagina ${SC.fmt(ref.wbar, 5)}.` }));
        } else {
          bench.appendChild(h('div.note', { html: 'Fuori dal benchmark: riporta la densità a 80 kg/m³ e hf = 0.1 h per confrontarti con la Tabella 15.1 del libro.' }));
        }
      };

      /* ---------------- update with debounce */
      let timer = null;
      const update = (withSweep) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          solveNow();
          if (withSweep || !sweep) sweepNow();
          profPlots(); sweepPlots(); side.redraw(); statsNow();
        }, 40);
      };

      /* ---------------- controls */
      const rhoRow = SC.sliderRow('Densità del core ρ [kg/m³]', Math.log10(RHO_MIN), Math.log10(RHO_MAX), 0.005, Math.log10(st.rho), (v) => { st.rho = Math.pow(10, v); update(false); }, (v) => SC.fmt(Math.pow(10, v), 3));
      const ctrl = h('div.card',
        h('h3', 'Sandwich'),
        rhoRow,
        h('div.row', { style: { gap: '6px', flexWrap: 'wrap' } },
          ...[[16, 'leggero'], [80, 'benchmark'], [320, 'denso']].map(([r, t]) => h('button.btn.sm', { onclick: () => { st.rho = r; rhoRow.set(Math.log10(r)); update(false); } }, `${t} (${r})`))),
        SC.control('Snellezza a/h', SC.seg([2, 4, 10, 20, 50].map((v) => ({ v, t: String(v) })), st.ah, (v) => { st.ah = v; update(true); })),
        SC.sliderRow('Spessore delle facce hf/h', 0.04, 0.25, 0.01, st.hf, (v) => { st.hf = v; update(true); }, (v) => SC.fmt(v, 2)),
        coreBox,
        h('h3', { style: { marginTop: '12px' } }, 'Teorie a confronto'),
        SC.multi(THEORIES.map((T) => ({ v: T.k, t: T.t, color: SC.THEORY_COLORS[T.k] })), st.sel, () => update(true)),
        h('p.small.muted', 'Riferimento: layer-wise LE4 in ogni strato, che riproduce la soluzione 3D (Tab. 15.1: LM4).'),
        h('h3', { style: { marginTop: '12px' } }, 'Visualizzazione'),
        SC.sliderRow('Amplificazione', 0.2, 2, 0.05, st.amp, (v) => { st.amp = v; side.redraw(); }),
        bench);

      body.appendChild(h('div.grid.stage',
        h('div',
          h('div.card', h('h3', 'La piastra sandwich deformata', h('span.slidetag', 'slide 12 · libro §15.4.2')), side),
          h('div.card', { style: { marginTop: '12px' } }, h('h3', 'Risultati alla densità scelta'), cards)),
        ctrl));
      body.appendChild(h('div.card', { style: { marginTop: '16px' } }, h('h3', 'Al variare della densità del core'),
        h('div.plots.p3', pBeta.wrap, pErr.wrap, pSh.wrap)));
      body.appendChild(h('div.card', { style: { marginTop: '16px' } }, h('h3', 'Profili nello spessore'),
        h('div.plots', { style: { gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' } }, pu.wrap, ps.wrap, pt.wrap, pw.wrap)));
      body.appendChild(h('div.grid.two', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'Come lavorano le facce'),
          h('ul.small',
            h('li', { html: '<b>Core denso</b>: il core trasmette il taglio senza deformarsi; le facce sono le «ali» di un’unica sezione e lavorano a <b>membrana</b> (una in compressione, l’altra in trazione, σxx quasi costante nello spessore della faccia).' }),
            h('li', { html: '<b>Core leggero</b>: il core si deforma a taglio e le sezioni non restano piane: lo spostamento nel piano diventa uno <b>zig-zag</b>. Ogni faccia aggiunge una propria <b>flessione locale</b> (σxx cambia segno dentro la faccia) e al limite le due facce lavorano come due piastre indipendenti.' }),
            h('li', { html: 'La quota di flessione delle facce e quella di w dovuta al taglio del core crescono insieme: è il passaggio da «sandwich» a «due piastre collegate da un materasso».' }))),
        h('div.card', h('h3', 'Cosa vuol dire per i modelli'),
          h('ul.small',
            h('li', { html: '<b>CLT</b> ignora il taglio: con un core leggero sottostima w di un ordine di grandezza.' }),
            h('li', { html: '<b>FSDT e ESL TE</b>: un solo campo per tutto lo spessore non può avere la cuspide dello zig-zag all’interfaccia faccia-core; aumentare N aiuta poco quando il contrasto di rigidezza è forte.' }),
            h('li', { html: 'I modelli <b>layer-wise</b> della CUF (lezione 2) danno a ogni strato la propria espansione: anche LE1 cattura lo zig-zag. Con a/h grande tutte le teorie convergono (Tab. 15.1: «merge in the thin-sandwich response»).' })))));
      update(true);
    },
  });
})(window.SC);
