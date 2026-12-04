/* Dashboard: sandwich plate under a localized load. Benchmark of Meyer-Piening (J. Sandwich
   Structures and Materials 6, 2004): simply supported plate 100 x 200 mm, faces of 0.5 mm
   (bottom) and 0.1 mm (top), soft foam core of 11.4 mm, 1 MPa on 5 x 20 mm at the centre
   of the top face. The load is a double Fourier series and every harmonic is a CUF Navier
   solution (SC.NAVIER.patch). The layer-wise LE4 model reproduces the elasticity solution
   and is the "real" behaviour; ESL TE4, FSDT and CLT are compared with it. */
'use strict';

(function (SC) {
  const h = SC.h, NAV = SC.NAVIER;
  const a = 0.1, b = 0.2;
  const HF0 = 0.5e-3, HC = 11.4e-3, HF1 = 0.1e-3, H = HF0 + HC + HF1;
  const LOAD = { p0: 1e6, x0: a / 2, y0: b / 2, c: 0.005, d: 0.02 };
  // material data of the MUL2 example 17 (units SI)
  const FACE = { E1: 71e9, E2: 70e9, E3: 69e9, nu12: 0.3, nu13: 0.3, nu23: 0.3, G12: 26e9, G13: 26e9, G23: 26e9 };
  const CORE = { E1: 3e6, E2: 3e6, E3: 2.8e6, nu12: 0.25, nu13: 0.25, nu23: 0.25, G12: 1e6, G13: 1e6, G23: 1e6 };
  // elasticity solution of Meyer-Piening at the centre: w [mm], sigma_xx [MPa]
  const REF = { wUp: -3.78, wLo: -2.14, sUpT: -624, sUpB: 580, sLoT: -138, sLoB: 146 };
  const MODELS = [
    { k: 'LW', t: 'LW LE4', d: 'layer-wise: ogni strato ha la sua espansione di Lagrange del 4° ordine', th: { kind: 'LW', N: 4 }, col: '#facc15' },
    { k: 'TE4', t: 'ESL TE4', d: 'strato equivalente, Taylor del 4° ordine in z', th: { kind: 'TE', N: 4 }, col: '#34d399', dash: [8, 4] },
    { k: 'FSDT', t: 'FSDT', d: 'Mindlin: normale rigida, w costante nello spessore', th: { kind: 'FSDT' }, col: '#638cff', dash: [4, 3] },
    { k: 'CLT', t: 'CLT', d: 'Kirchhoff: normale rigida e perpendicolare', th: { kind: 'CLT' }, col: '#f87171', dash: [2, 3] },
  ];
  const MK = Object.fromEntries(MODELS.map((m) => [m.k, m]));
  const HARM = 101;                                 // odd harmonics up to m, n = 101
  const ES = 3000e6, RHOS = 1200;                   // solid polymer of the foam (Gibson-Ashby estimate)
  const coreAt = (k) => ({ ...CORE, E1: CORE.E1 * k, E2: CORE.E2 * k, E3: CORE.E3 * k, G12: CORE.G12 * k, G13: CORE.G13 * k, G23: CORE.G23 * k });
  const FIELDS = { w: { t: 'w', u: 'mm' }, sxx: { t: 'σxx', u: 'MPa' }, syy: { t: 'σyy', u: 'MPa' }, szz: { t: 'σzz', u: 'MPa' }, sxz: { t: 'τxz', u: 'MPa' }, syz: { t: 'τyz', u: 'MPa' } };
  const fieldScale = (f) => (f === 'w' ? 1e3 : 1e-6);

  // thickness axis of the profiles: the faces are drawn enlarged (visual heights 1 : 3 : 1)
  const LZ = [[-H / 2, -H / 2 + HF0], [-H / 2 + HF0, H / 2 - HF1], [H / 2 - HF1, H / 2]];
  const VB = [0, 1, 4], VH = [1, 3, 1];
  const zmap = (z, ply) => VB[ply] + (z - LZ[ply][0]) / (LZ[ply][1] - LZ[ply][0]) * VH[ply];
  const YT = [{ v: 0, t: '−6.0' }, { v: 1, t: '−5.5' }, { v: zmap(0, 1), t: '0' }, { v: 4, t: '5.9' }, { v: 5, t: '6.0' }];
  const BANDS = [
    { y0: 0, y1: 1, color: 'rgba(99,140,255,0.14)', label: 'faccia inf. 0.5' },
    { y0: 1, y1: 4, color: 'rgba(250,204,21,0.05)', label: 'core 11.4' },
    { y0: 4, y1: 5, color: 'rgba(99,140,255,0.14)', label: 'faccia sup. 0.1' },
  ];

  SC.sections.push({
    id: 'sandwich', title: 'Piastre sandwich', sub: 'Carico localizzato su core morbido: il benchmark di Meyer-Piening',
    kicker: 'Limiti dei modelli classici · sandwich · Meyer-Piening (2004)',
    lead: 'Piastra sandwich appoggiata 100 × 200 mm, facce di alluminio di 0.5 mm (sotto) e 0.1 mm (sopra), core in schiuma di 11.4 mm con E = 3 MPa. Una pressione di 1 MPa su 5 × 20 mm al centro. La soluzione layer-wise LE4 coincide con quella elastica esatta: è ciò che deve succedere. Confrontala con i modelli classici e con l’ESL di ordine elevato.',
    mount(body) {
      const st = { model: 'LW', field: 'w', amp: 1, kc: 1, cut: true };
      const RES = {};
      let job = 0;

      /* ---------------- computation (all models; the LW one costs about 0.3 s) */
      const status = h('p.small.muted');
      const keyVals = (R) => {
        const Z = R.Z, n = R.nz, w = R.profile('w', a / 2, b / 2), s = R.profile('sxx', a / 2, b / 2);
        const iUb = Z.findIndex((q) => q.ply === 2), iLt = Z.map((q) => q.ply).lastIndexOf(0);
        return { wUp: w[n - 1] * 1e3, wLo: w[0] * 1e3, sUpT: s[n - 1] / 1e6, sUpB: s[iUb] / 1e6, sLoT: s[iLt] / 1e6, sLoB: s[0] / 1e6 };
      };
      const compute = () => {
        const my = ++job;
        status.textContent = 'calcolo in corso…';
        const layers = [{ mat: FACE, t: HF0 }, { mat: coreAt(st.kc), t: HC, sub: 2 }, { mat: FACE, t: HF1 }];
        let i = 0;
        const step = () => {
          if (my !== job) return;
          const M = MODELS[i], t0 = performance.now();
          const R = NAV.patch({ a, b, layers, theory: M.th, load: LOAD, M: HARM, N: HARM });
          R.ms = performance.now() - t0;
          R.key = keyVals(R);
          RES[M.k] = R;
          i++;
          if (i < MODELS.length) setTimeout(step, 0);
          else {
            status.textContent = `${RES.LW.harm.length} armoniche (m, n dispari ≤ ${HARM}) · LW: ${RES.LW.ndof} incognite per armonica, ${Math.round(RES.LW.ms)} ms`;
            refreshAll();
          }
        };
        setTimeout(step, 0);
      };

      /* ---------------- 3D: half plate y <= b/2, cut through the load */
      const NX = 40, NY = 22;
      const XS = Array.from({ length: NX + 1 }, (_, i) => { const t = -1 + 2 * i / NX; return a / 2 + a / 2 * Math.sign(t) * Math.pow(Math.abs(t), 1.7); });
      const YS = Array.from({ length: NY + 1 }, (_, j) => b / 2 + b / 2 * Math.pow(j / NY, 1.6));
      let G3 = null;
      const DIV = (t) => SC.diverging(2 * t - 1);
      const legF = SC.legendRamp('w [mm]', '', '0', '', DIV), legC = SC.legendRamp('', '', '0', '', DIV);
      const prep3d = () => {
        const R = RES[st.model];
        if (!R) { G3 = null; return; }
        const n = R.nz, all = Array.from({ length: n }, (_, i) => i);
        const gw = R.grid('w', [0, n - 1], XS, YS), cw = R.grid('w', all, XS, [b / 2]);
        const gf = st.field === 'w' ? gw : R.grid(st.field, [0, n - 1], XS, YS);
        const cf = st.field === 'w' ? cw : R.grid(st.field, all, XS, [b / 2]);
        const sc = fieldScale(st.field);
        // colour scales: one for w, faces and core apart for the stresses
        let mF = 1e-30, mC = 1e-30;
        gf.forEach((L) => L.forEach((r) => r.forEach((v) => { mF = Math.max(mF, Math.abs(v)); })));
        cf.forEach((L, iz) => L.forEach((r) => { const v = Math.abs(r[0]); if (R.Z[iz].ply === 1) mC = Math.max(mC, v); else mF = Math.max(mF, v); }));
        if (st.field === 'w') { mF = mC = Math.max(mF, mC); }
        G3 = { R, gw, cw, gf, cf, mF, mC };
        const u = FIELDS[st.field].u;
        if (st.field === 'w') legF.set('|w| [mm]', '0', '', SC.fmt(mF * sc, 3));
        else legF.set(`${FIELDS[st.field].t} facce [${u}]`, SC.fmt(-mF * sc, 3), '0', SC.fmt(mF * sc, 3));
        legF.querySelector('.bar').style.background = `linear-gradient(90deg, ${Array.from({ length: 11 }, (_, i) => SC.rgb(st.field === 'w' ? SC.jet(i / 10) : SC.diverging(-1 + i / 5)) + ' ' + i * 10 + '%').join(',')})`;
        legC.style.display = st.field === 'w' ? 'none' : '';
        legC.set(`${FIELDS[st.field].t} core [${u}]`, SC.fmt(-mC * sc, 3), '0', SC.fmt(mC * sc, 3));
      };
      const v3 = new SC.View3D('h520');
      v3.view(-0.5, 0.45);
      v3.wrap.appendChild(h('div.sw-legs', legF, legC));
      v3.build = (v) => {
        if (!G3) return;
        const { R, gw, cw, gf, cf, mF, mC } = G3, n = R.nz, A = st.amp;
        const P = (x, y, z, w) => [x * 1e3, y * 1e3, (z + A * w) * 1e3];
        const col = st.field === 'w' ? (val, m) => SC.jet(Math.abs(val) / m) : (val, m) => SC.diverging(val / m);
        const surf = (k, z) => {
          for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
            const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
            const val = c.reduce((s, [p, q]) => s + gf[k][p][q] / 4, 0);
            v.poly(c.map(([p, q]) => P(XS[p], YS[q], z, gw[k][p][q])), col(val, mF), { stroke: 'rgba(10,15,30,0.25)', lw: 0.5 });
          }
        };
        surf(1, H / 2);
        surf(0, -H / 2);
        // side faces on the supports (w = 0 there)
        const side = [60, 72, 100], zt = H / 2 * 1e3, zb = -H / 2 * 1e3;
        [0, a].forEach((x) => v.poly([[x * 1e3, b / 2 * 1e3, zb], [x * 1e3, b * 1e3, zb], [x * 1e3, b * 1e3, zt], [x * 1e3, b / 2 * 1e3, zt]], side, { alpha: 0.9 }));
        v.poly([[0, b * 1e3, zb], [a * 1e3, b * 1e3, zb], [a * 1e3, b * 1e3, zt], [0, b * 1e3, zt]], side, { alpha: 0.9 });
        // cut face y = b/2
        if (st.cut) {
          for (let iz = 0; iz + 1 < n; iz++) {
            if (R.Z[iz + 1].z - R.Z[iz].z < 1e-12) continue;
            const m = R.Z[iz].ply === 1 && R.Z[iz + 1].ply === 1 ? mC : mF;
            for (let i = 0; i < NX; i++) {
              const val = (cf[iz][i][0] + cf[iz][i + 1][0] + cf[iz + 1][i][0] + cf[iz + 1][i + 1][0]) / 4;
              v.poly([P(XS[i], b / 2, R.Z[iz].z, cw[iz][i][0]), P(XS[i + 1], b / 2, R.Z[iz].z, cw[iz][i + 1][0]),
                P(XS[i + 1], b / 2, R.Z[iz + 1].z, cw[iz + 1][i + 1][0]), P(XS[i], b / 2, R.Z[iz + 1].z, cw[iz + 1][i][0])], col(val, m), { shade: false });
            }
          }
          // face/core interfaces on the cut
          [R.Z.findIndex((q) => q.ply === 1), R.Z.findIndex((q) => q.ply === 2)].forEach((iz) => {
            v.polyline(XS.map((x, i) => P(x, b / 2, R.Z[iz].z, cw[iz][i][0])), 'rgba(232,236,244,0.8)', { lw: 1 });
          });
        }
        // undeformed box
        const E = [[0, b / 2], [a, b / 2], [a, b], [0, b]];
        E.forEach((p, k) => {
          const q = E[(k + 1) % 4];
          [-H / 2, H / 2].forEach((z) => v.line([p[0] * 1e3, p[1] * 1e3, z * 1e3], [q[0] * 1e3, q[1] * 1e3, z * 1e3], 'rgba(139,156,192,0.45)', { dash: [4, 4] }));
        });
        // load: pressure arrows on the patch
        for (const x of [LOAD.x0 - LOAD.c / 2, LOAD.x0, LOAD.x0 + LOAD.c / 2]) for (const y of [b / 2, b / 2 + LOAD.d / 4, b / 2 + LOAD.d / 2]) {
          const w = R.profile('w', x, y)[n - 1];
          const tip = P(x, y, H / 2, w);
          v.arrow([tip[0], tip[1], tip[2] + 14], tip, '#f87171', { lw: 1.6, head: 3 });
        }
        v.text([LOAD.x0 * 1e3, b / 2 * 1e3, H / 2 * 1e3 + 18], 'p = 1 MPa', '#f87171', { font: '600 12px Inter, system-ui, sans-serif' });
        v.axes([-12, b / 2 * 1e3 - 8, -H / 2 * 1e3], 10);
        if (!v._fitted) v.fit([[0, b / 2 * 1e3, -10], [a * 1e3, b * 1e3, 16]], 0.62);
      };

      /* ---------------- plots */
      const pW = new SC.Plot2D('h300'), pWz = new SC.Plot2D('h300'), pSx = new SC.Plot2D('h300');
      const pSz = new SC.Plot2D('h300'), pTxz = new SC.Plot2D('h300'), pLoc = new SC.Plot2D('h300');
      const ser = (M, pts, o = {}) => ({ name: o.name === undefined ? M.t : o.name, pts, color: M.col, lw: M.k === 'LW' ? 2.6 : 1.8, dash: o.dash || M.dash, ...o.extra });
      const prof = (R, f, x, y) => { const p = R.profile(f, x, y), sc = fieldScale(f); return Array.from(p, (v, i) => [v * sc, zmap(R.Z[i].z, R.Z[i].ply)]); };
      const refOn = () => Math.abs(st.kc - 1) < 1e-9;
      const refPts = (pts) => (refOn() ? [{ name: 'Meyer-Piening', pts, color: '#e8ecf4', line: false, marker: 'o', msize: 4.5, hollow: true }] : []);
      const plots = () => {
        if (!RES.LW) return;
        const XL = Array.from({ length: 241 }, (_, i) => a * i / 240);
        // deflection along x, upper and lower face
        const sW = [];
        MODELS.forEach((M) => {
          const R = RES[M.k], g = R.grid('w', [0, R.nz - 1], XL, [b / 2]);
          sW.push(ser(M, XL.map((x, i) => [x * 1e3, g[1][i][0] * 1e3]), { name: M.t + (M.k === 'LW' || M.k === 'TE4' ? ' · sup.' : '') }));
          if (M.k === 'LW' || M.k === 'TE4') sW.push(ser(M, XL.map((x, i) => [x * 1e3, g[0][i][0] * 1e3]), { name: M.t + ' · inf.', dash: [2, 2], extra: { lw: M.k === 'LW' ? 2 : 1.5 } }));
        });
        pW.set({ title: 'Freccia w lungo x (y = b/2) [mm]', xlabel: 'x [mm]', ylabel: 'w [mm]', series: sW.concat(refPts([[50, REF.wUp], [50, REF.wLo]])), legendPos: 'right',
          vlines: [{ x: 47.5, color: 'rgba(248,113,113,0.5)' }, { x: 52.5, color: 'rgba(248,113,113,0.5)' }] });
        const zspec = (title, xlabel) => ({ title, xlabel, ylabel: 'z [mm] (facce ingrandite)', yticks: YT, bands: BANDS, xzero: false, legendPos: 'right', padL: 62 });
        // through-thickness profiles at the centre
        pWz.set({ ...zspec('w(z) al centro: il core si schiaccia', 'w [mm]'),
          series: MODELS.map((M) => ser(M, prof(RES[M.k], 'w', a / 2, b / 2))).concat(refPts([[REF.wLo, 0], [REF.wLo, 1], [REF.wUp, 4], [REF.wUp, 5]])) });
        pSx.set({ ...zspec('σxx(z) al centro [MPa]', 'σxx [MPa]'),
          series: MODELS.map((M) => ser(M, prof(RES[M.k], 'sxx', a / 2, b / 2))).concat(refPts([[REF.sLoB, 0], [REF.sLoT, 1], [REF.sUpB, 4], [REF.sUpT, 5]])) });
        pSz.set({ ...zspec('σzz(z) al centro (equilibrio 3D) [MPa]', 'σzz [MPa]'), series: MODELS.map((M) => ser(M, prof(RES[M.k], 'szz', a / 2, b / 2))) });
        pTxz.set({ ...zspec('τxz(z) al bordo del carico, x = 47.5 mm [MPa]', 'τxz [MPa]'), series: MODELS.map((M) => ser(M, prof(RES[M.k], 'sxz', LOAD.x0 - LOAD.c / 2, b / 2))) });
        // local bending of the upper face: sigma_xx on its two surfaces along x
        const XLn = XL.filter((x) => x >= 0.025 - 1e-9 && x <= 0.075 + 1e-9);
        const sL = [];
        ['LW', 'TE4', 'CLT'].forEach((k) => {
          const M = MK[k], R = RES[k], iUb = R.Z.findIndex((q) => q.ply === 2);
          const g = R.grid('sxx', [iUb, R.nz - 1], XLn, [b / 2]);
          sL.push(ser(M, XLn.map((x, i) => [x * 1e3, g[1][i][0] / 1e6]), { name: M.t + ' · sopra' }));
          sL.push(ser(M, XLn.map((x, i) => [x * 1e3, g[0][i][0] / 1e6]), { name: M.t + ' · sotto', dash: [2, 2] }));
        });
        pLoc.set({ title: 'σxx nella faccia superiore, sopra e sotto [MPa]', xlabel: 'x [mm]', ylabel: 'MPa', series: sL, legendPos: 'right', xzero: false,
          vlines: [{ x: 47.5, color: 'rgba(248,113,113,0.5)' }, { x: 52.5, color: 'rgba(248,113,113,0.5)' }] });
      };

      /* ---------------- comparison table and summary cards */
      const tabBox = h('div'), cards = h('div.sumcards');
      const P4 = (v) => String(+v.toPrecision(4));
      const table = () => {
        if (!RES.LW) return;
        const cols = [['wUp', 'w faccia sup.', 'mm'], ['wLo', 'w faccia inf.', 'mm'], ['sUpT', 'σxx sup. sopra', 'MPa'], ['sUpB', 'σxx sup. sotto', 'MPa'], ['sLoT', 'σxx inf. sopra', 'MPa'], ['sLoB', 'σxx inf. sotto', 'MPa']];
        const ref = refOn() ? REF : RES.LW.key, refName = refOn() ? 'Meyer-Piening (elasticità)' : 'LW LE4 (riferimento)';
        const tb = h('table.t');
        tb.appendChild(h('tr', h('th', 'Modello'), ...cols.map((c) => h('th', c[1] + ' [' + c[2] + ']'))));
        tb.appendChild(h('tr', h('td', h('b', refName)), ...cols.map((c) => h('td.mono', P4(ref[c[0]])))));
        MODELS.forEach((M) => {
          if (!refOn() && M.k === 'LW') return;
          const K = RES[M.k].key;
          tb.appendChild(h('tr', h('td', h('span.sw', { style: { background: M.col } }), ' ' + M.t),
            ...cols.map((c) => {
              const e = (K[c[0]] / ref[c[0]] - 1) * 100;
              const cl = Math.abs(e) < 2 ? '#34d399' : Math.abs(e) < 15 ? '#facc15' : '#f87171';
              return h('td.mono', P4(K[c[0]]), h('span', { style: { color: cl, marginLeft: '6px', fontSize: '11px' } }, (e >= 0 ? '+' : '') + (Math.abs(e) < 1000 ? e.toFixed(1) : e.toExponential(1)) + '%'));
            })));
        });
        tabBox.innerHTML = ''; tabBox.appendChild(tb);
        const K = RES.LW.key, Kc = RES.FSDT.key;
        cards.innerHTML = '';
        const card = (k, v, sub, c) => h('div.sumcard', { style: { borderTopColor: c } }, h('div.t', h('i', { style: { background: c } }), k), h('b', v), h('span.e', sub));
        cards.appendChild(card('Schiacciamento del core', SC.fmt(K.wLo - K.wUp, 3) + ' mm', `w inf. − w sup. (LW): ${SC.fmt((K.wUp - K.wLo) / K.wUp * 100, 3)}% della freccia`, '#facc15'));
        cards.appendChild(card('Flessione locale', SC.fmt(K.sUpT, 3) + ' / ' + SC.fmt(K.sUpB, 3), 'σxx sopra / sotto la faccia sup. [MPa]', '#f87171'));
        cards.appendChild(card('Freccia FSDT / LW', SC.fmt(Kc.wUp / K.wUp, 3), `FSDT ${SC.fmt(Kc.wUp, 3)} mm, LW ${SC.fmt(K.wUp, 3)} mm`, '#638cff'));
        cards.appendChild(card('E faccia / E core', String(Math.round(FACE.E1 / (CORE.E1 * st.kc))), `core: E = ${SC.fmt(CORE.E1 * st.kc / 1e6, 3)} MPa`, '#34d399'));
      };

      /* ---------------- explanation */
      const noteBox = h('div');
      const notes = () => {
        noteBox.innerHTML = '';
        if (!RES.LW) return;
        const K = RES.LW.key, soft = Math.abs(K.wUp - K.wLo) / Math.abs(K.wUp) > 0.25;
        noteBox.appendChild(h('div.note' + (soft ? '.warn' : '.ok'), { html: soft
          ? '<b>Core morbido</b>: la faccia superiore, sottile, si appoggia sul core come una piastra su un letto di molle. Il carico la <b>flette localmente</b> (σxx sopra e sotto di segno opposto) e il core si <b>schiaccia</b>: la faccia inferiore si abbassa molto meno di quella superiore. Un modello con w costante nello spessore (CLT, FSDT) non può vederlo; anche l’ESL TE4, con un solo polinomio per tutto lo spessore, non segue il salto di rigidezza tra faccia e core.'
          : `<b>Core più rigido</b>: lo schiacciamento scende al ${SC.fmt(Math.abs(K.wUp - K.wLo) / Math.abs(K.wUp) * 100, 3)}% della freccia e le due facce lavorano sempre più a membrana, come le ali di una trave (σxx di segno opposto nelle due facce). L’ESL TE4 torna vicino alla soluzione LW; CLT e FSDT restano lontani perché il carico è concentrato e la faccia superiore, sottilissima, flette ancora localmente.` }));
      };

      const refreshAll = () => { prep3d(); v3.request(); plots(); table(); notes(); };

      /* ---------------- controls */
      const modelNote = h('p.small.muted', MK.LW.d);
      const rhoOf = (k) => RHOS * Math.sqrt(CORE.E1 * k / ES);
      let tK = null;
      const kSlider = SC.sliderRow('Rigidezza del core', -1, 3, 0.05, 0, (v) => { st.kc = Math.pow(10, v); clearTimeout(tK); tK = setTimeout(compute, 180); },
        (v) => `E = ${SC.fmt(3 * Math.pow(10, v), 3)} MPa · ρ ≈ ${Math.round(rhoOf(Math.pow(10, v)))} kg/m³`);
      const ctrl = h('div.card',
        h('h3', 'Modello nella vista 3D'),
        SC.seg(MODELS.map((M) => ({ v: M.k, t: M.t })), st.model, (v) => { st.model = v; modelNote.textContent = MK[v].d; prep3d(); v3.request(); }),
        modelNote,
        h('h3', { style: { marginTop: '12px' } }, 'Grandezza'),
        SC.seg(Object.keys(FIELDS).map((k) => ({ v: k, t: FIELDS[k].t })), st.field, (v) => { st.field = v; prep3d(); v3.request(); }),
        SC.sliderRow('Amplificazione degli spostamenti', 0, 4, 0.05, st.amp, (v) => { st.amp = v; v3.request(); }, (v) => (v === 1 ? '1 (scala reale)' : '× ' + SC.fmt(v, 3))),
        SC.checkbox('Taglio a y = b/2, sotto il carico', true, (on) => { st.cut = on; v3.request(); }),
        h('h3', { style: { marginTop: '14px' } }, 'Core'),
        kSlider,
        h('p.small.muted', 'Tutti i moduli del core sono scalati insieme. La densità è una stima per una schiuma polimerica (Gibson-Ashby, E ∝ ρ²). Il riferimento di Meyer-Piening vale per E = 3 MPa.'),
        h('div.row', h('button.btn.sm', { onclick: () => { st.kc = 1; kSlider.set(0); compute(); } }, 'Torna al benchmark')),
        h('h3', { style: { marginTop: '14px' } }, 'Dati del benchmark'),
        h('table.t',
          h('tr', h('td', 'Piastra'), h('td.mono', '100 × 200 mm, appoggiata')),
          h('tr', h('td', 'Facce'), h('td.mono', '0.5 / 0.1 mm, E = 70 GPa')),
          h('tr', h('td', 'Core'), h('td.mono', '11.4 mm, E = 3 MPa')),
          h('tr', h('td', 'Carico'), h('td.mono', '1 MPa su 5 × 20 mm'))),
        status);

      body.appendChild(h('div.grid.stage',
        h('div',
          h('div.card', h('h3', 'Metà piastra tagliata sotto il carico', h('span.slidetag', 'Navier · serie doppia di Fourier')), v3.wrap),
          h('div.card', { style: { marginTop: '12px' } }, h('h3', 'Cosa deve succedere'), cards, noteBox)),
        ctrl));
      body.appendChild(h('div.card', { style: { marginTop: '16px' } }, h('h3', 'Confronto al centro della piastra'), tabBox,
        h('p.small.muted', 'Le tensioni trasversali dei grafici (σzz, τxz) sono ricostruite integrando le equazioni di equilibrio 3D nello spessore, a partire dalla faccia inferiore scarica.')));
      body.appendChild(h('div.plots', { style: { marginTop: '12px', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))' } }, pW.wrap, pLoc.wrap, pWz.wrap, pSx.wrap, pSz.wrap, pTxz.wrap));
      body.appendChild(h('div.card', { style: { marginTop: '16px' } }, h('h3', 'Perché i modelli classici sbagliano'),
        h('div.note', { html: '<b>CLT e FSDT</b> danno a tutto lo spessore la stessa freccia: il core non può schiacciarsi. In più la rigidezza a taglio di un ESL è la somma ∫G dz, dominata dalle facce di alluminio, mentre nel sandwich il taglio passa quasi tutto nel core morbido: la piastra risulta decine di volte troppo rigida.' }),
        h('div.note', { html: '<b>ESL TE4</b> lascia variare w nello spessore e coglie una parte dello schiacciamento, ma un solo polinomio non può cambiare pendenza di colpo all’interfaccia faccia-core (zig-zag) né descrivere la flessione locale della faccia sottile.' }),
        h('div.note.ok', { html: '<b>Layer-Wise</b>: ogni strato ha i suoi termini Fτ(z), con continuità degli spostamenti alle interfacce. Con LE4 la soluzione coincide con quella elastica di Meyer-Piening e con il risultato di MUL2 (esempio 17).' })));

      compute();
      return () => { job++; };
    },
  });
})(window.SC);
