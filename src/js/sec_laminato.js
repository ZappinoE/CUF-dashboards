/* Dashboard: the laminate. Stack editor, ABD matrices of the classical
   lamination theory, through-the-thickness strains and stresses, and the
   Poisson / shear mismatch between the plies that causes the free-edge effect. */
'use strict';

(function (SC) {
  const h = SC.h, MAT = SC.MAT, LA = SC.LA;
  const angColor = (th) => {
    const a = ((th % 180) + 180) % 180;
    if (a === 0) return '#638cff';
    if (a === 90) return '#f59e42';
    if (a < 90) return SC.rgb(SC.jet(0.45 + 0.3 * a / 90));
    return SC.rgb(SC.jet(0.25 - 0.2 * (a - 90) / 90 + 0.05));
  };
  const PRESETS = {
    '[0/90]s': [0, 90, 90, 0],
    '[90/0]s': [90, 0, 0, 90],
    '[0/90] antisimm.': [0, 90],
    '[±45]s': [45, -45, -45, 45],
    '[0/±45/90]s': [0, 45, -45, 90, 90, -45, 45, 0],
    '[30/-30]': [30, -30],
    '[15/-15]s': [15, -15, -15, 15],
  };

  SC.sections.push({
    id: 'laminato', title: 'Laminato e free-edge', sub: 'Matrici ABD, tensioni nello spessore, mismatch tra le lamine',
    kicker: 'Limiti FEM classico · materiali compositi · free-edge',
    lead: 'Le lamine incollate sono costrette a deformarsi insieme: le deformazioni nel piano sono continue nello spessore, le tensioni no. Ai bordi liberi le lamine vorrebbero contrarsi in modo diverso e nascono tensioni interlaminari (σzz, τxz, τyz) che la cinematica classica non può descrivere.',
    mount(body) {
      const st = { mat: 'cfrp', t: 0.125, stack: PRESETS['[0/±45/90]s'].map((th) => ({ th })), load: [100, 0, 0, 0, 0, 0], view: 'free', amp: 1 };

      const compute = () => {
        const m = MAT.lib[st.mat];
        const Q = MAT.Q(m);
        const n = st.stack.length, t = st.t * 1e-3, H = n * t;
        const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], D = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        const plies = st.stack.map((p, k) => {
          const z0 = -H / 2 + k * t, z1 = z0 + t;
          const Qb = MAT.Qbar(Q, p.th);
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
            A[i][j] += Qb[i][j] * (z1 - z0);
            B[i][j] += Qb[i][j] * (z1 * z1 - z0 * z0) / 2;
            D[i][j] += Qb[i][j] * (z1 ** 3 - z0 ** 3) / 3;
          }
          return { z0, z1, th: p.th, Qb, S: LA.inv(Qb) };
        });
        const ABD = [0, 1, 2].map((i) => [...A[i], ...B[i]]).concat([0, 1, 2].map((i) => [...B[i], ...D[i]]));
        const NM = [st.load[0] * 1e3, st.load[1] * 1e3, st.load[2] * 1e3, st.load[3], st.load[4], st.load[5]];
        const sol = LA.solve(ABD, NM);
        const e0 = [sol[0], sol[1], sol[2]], kap = [sol[3], sol[4], sol[5]];
        return { A, B, D, plies, H, e0, kap };
      };

      /* ---------------- 3D: plies free or bonded */
      const v3 = new SC.View3D('h420');
      v3.view(-0.75, 0.5);
      let R = null;
      v3.build = (v) => {
        if (!R) return;
        const n = R.plies.length, Lx = 2, Wy = 1.3, tv = Math.min(0.12, 0.6 / n);
        const gap = st.view === 'free' ? tv * 0.9 : 0;
        const ex = R.e0[0] || 1e-30;
        // strains of every ply: imposed the laminate e_x, free in e_y and gamma (sigma_y = tau_xy = 0)
        const strains = R.plies.map((p) => {
          if (st.view === 'free') return [ex, p.S[0][1] / p.S[0][0] * ex, p.S[0][2] / p.S[0][0] * ex];
          return R.e0;
        });
        const emax = Math.max(...strains.flat().map(Math.abs), 1e-30);
        const k = 0.18 * st.amp / emax;
        const tot = n * tv + (n - 1) * gap;
        R.plies.forEach((p, i) => {
          const e = strains[i];
          const z0 = -tot / 2 + i * (tv + gap), z1 = z0 + tv;
          const P = (x, y, z) => [x + k * (e[0] * x + 0.5 * e[2] * y), y + k * (0.5 * e[2] * x + e[1] * y), z];
          const col = SC.hex(angColor(p.th));
          const c = [[-Lx / 2, -Wy / 2], [Lx / 2, -Wy / 2], [Lx / 2, Wy / 2], [-Lx / 2, Wy / 2]];
          const top = c.map(([x, y]) => P(x, y, z1)), bot = c.map(([x, y]) => P(x, y, z0));
          v.poly(top, col, { stroke: 'rgba(10,15,30,0.6)' });
          v.poly(bot.slice().reverse(), col, { stroke: 'rgba(10,15,30,0.6)' });
          for (let s = 0; s < 4; s++) {
            const q = (s + 1) % 4;
            const freeEdge = st.view === 'bonded' && (s === 0 || s === 2);
            v.poly([bot[s], bot[q], top[q], top[s]], freeEdge ? [col[0] * 0.8 + 50, col[1] * 0.7, col[2] * 0.7] : col, { stroke: 'rgba(10,15,30,0.6)' });
          }
          // fibre direction on the top face
          const t = p.th * Math.PI / 180;
          const d = [Math.cos(t), Math.sin(t)];
          for (let j = -4; j <= 4; j++) {
            const o = [-d[1] * j * 0.13, d[0] * j * 0.13];
            const a = [o[0] - d[0] * 0.5, o[1] - d[1] * 0.5], b = [o[0] + d[0] * 0.5, o[1] + d[1] * 0.5];
            v.line(P(a[0] * 0.9, a[1] * 0.9, z1), P(b[0] * 0.9, b[1] * 0.9, z1), 'rgba(250,250,255,0.55)', { lw: 1, bias: -0.01 });
          }
          v.text(P(Lx / 2 + 0.25, Wy / 2, (z0 + z1) / 2), p.th + '°', angColor(p.th), { font: '600 12px JetBrains Mono, monospace' });
        });
        // undeformed outline of the stack
        const c = [[-Lx / 2, -Wy / 2], [Lx / 2, -Wy / 2], [Lx / 2, Wy / 2], [-Lx / 2, Wy / 2]];
        c.forEach((q, i) => { const r = c[(i + 1) % 4]; v.line([q[0], q[1], -tot / 2 - 0.05], [r[0], r[1], -tot / 2 - 0.05], 'rgba(139,156,192,0.6)', { dash: [4, 4] }); });
        if (st.view === 'bonded') {
          v.text([0, -Wy / 2 - 0.25, tot / 2 + 0.15], 'bordo libero y = −b/2: τyz, σzz ≠ 0', '#f87171', { font: '600 12px Inter' });
          v.text([0, Wy / 2 + 0.25, tot / 2 + 0.15], 'bordo libero y = +b/2', '#f87171', { font: '600 12px Inter' });
        }
        v.axes([-Lx / 2 - 0.35, -Wy / 2 - 0.35, -tot / 2], 0.35);
        if (!v._fitted) v.fit([[-1.15, -0.75, -0.35], [1.15, 0.75, 0.35]], 0.82);
      };

      /* ---------------- plots */
      const pe = new SC.Plot2D('h280'), ps1 = new SC.Plot2D('h280'), ps2 = new SC.Plot2D('h280'), ps3 = new SC.Plot2D('h280');
      const pmis = SC.canvas2d('h240', (ctx, W, Hh) => drawMismatch(ctx, W, Hh));
      function drawMismatch(ctx, W, Hh) {
        if (!R) return;
        const n = R.plies.length, ex = R.e0[0];
        const free = R.plies.map((p) => p.S[0][1] / p.S[0][0] * ex);
        const freeG = R.plies.map((p) => p.S[0][2] / p.S[0][0] * ex);
        const vals = [...free, ...freeG, R.e0[1], R.e0[2]].map(Math.abs);
        const vmax = Math.max(...vals, 1e-30);
        const pad = 46, bw = (W - pad - 20) / n, mid = Hh / 2;
        ctx.font = '11px Inter'; ctx.fillStyle = '#8b9cc0';
        ctx.fillText('εy libera di ogni lamina (barre) vs εy del laminato (linea gialla) · γxy libera (rombi rossi)', 10, 14);
        ctx.strokeStyle = 'rgba(139,156,192,0.5)'; ctx.beginPath(); ctx.moveTo(pad, mid); ctx.lineTo(W - 10, mid); ctx.stroke();
        const Y = (v) => mid - v / vmax * (Hh / 2 - 30);
        R.plies.forEach((p, i) => {
          const x = pad + i * bw + bw * 0.18, w = bw * 0.64;
          ctx.fillStyle = angColor(p.th);
          const y = Y(free[i]);
          ctx.fillRect(x, Math.min(y, mid), w, Math.abs(y - mid));
          ctx.fillStyle = '#f87171';
          const yg = Y(freeG[i]);
          ctx.beginPath(); ctx.moveTo(x + w / 2, yg - 5); ctx.lineTo(x + w / 2 + 5, yg); ctx.lineTo(x + w / 2, yg + 5); ctx.lineTo(x + w / 2 - 5, yg); ctx.fill();
          ctx.fillStyle = '#c9d4ee'; ctx.textAlign = 'center';
          ctx.fillText(p.th + '°', x + w / 2, Hh - 6);
        });
        ctx.textAlign = 'left';
        ctx.strokeStyle = '#facc15'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(pad, Y(R.e0[1])); ctx.lineTo(W - 10, Y(R.e0[1])); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#8b9cc0'; ctx.textAlign = 'right';
        ctx.fillText(SC.fmtE(vmax, 1), pad - 4, Y(vmax) + 4); ctx.fillText('0', pad - 4, mid + 4); ctx.fillText(SC.fmtE(-vmax, 1), pad - 4, Y(-vmax) + 4);
        ctx.textAlign = 'left';
      }
      const plots = () => {
        const bands = R.plies.map((p) => ({ y0: p.z0 * 1e3, y1: p.z1 * 1e3, color: SC.rgb(SC.hex(angColor(p.th)), 0.16), label: p.th + '°' }));
        const E = [[], [], []], S = [[], [], []];
        R.plies.forEach((p) => {
          for (let i = 0; i <= 8; i++) {
            const z = p.z0 + (p.z1 - p.z0) * i / 8;
            const e = [0, 1, 2].map((k) => R.e0[k] + z * R.kap[k]);
            const s = p.Qb.map((r) => r[0] * e[0] + r[1] * e[1] + r[2] * e[2]);
            for (let k = 0; k < 3; k++) { E[k].push([e[k] * 1e6, z * 1e3]); S[k].push([s[k] / 1e6, z * 1e3]); }
          }
          for (let k = 0; k < 3; k++) { E[k].push(null); S[k].push(null); }
        });
        // keep strains continuous for the plot (drop the null breaks)
        const cont = (a) => a.filter((p) => p);
        pe.set({ title: 'Deformazioni [με]', xlabel: 'ε × 10⁶', ylabel: 'z [mm]', bands, legendPos: 'right',
          series: [{ name: 'εx', pts: cont(E[0]), color: '#638cff' }, { name: 'εy', pts: cont(E[1]), color: '#34d399', dash: [6, 4] }, { name: 'γxy', pts: cont(E[2]), color: '#f87171', dash: [2, 3] }] });
        ps1.set({ title: 'σx [MPa]', xlabel: 'σx', ylabel: 'z [mm]', bands, series: [{ pts: S[0], color: '#638cff', lw: 2.4 }] });
        ps2.set({ title: 'σy [MPa]', xlabel: 'σy', ylabel: 'z [mm]', bands, series: [{ pts: S[1], color: '#34d399', lw: 2.4 }] });
        ps3.set({ title: 'τxy [MPa]', xlabel: 'τxy', ylabel: 'z [mm]', bands, series: [{ pts: S[2], color: '#f87171', lw: 2.4 }] });
      };

      /* ---------------- ABD */
      const abdBox = h('div.mats'), flags = h('div');
      const abd = () => {
        abdBox.innerHTML = '';
        const sc = (M, f) => M.map((r) => r.map((v) => v * f));
        const hd = ['x', 'y', 'xy'];
        const isZ = (M) => M.flat().every((v) => Math.abs(v) < 1e-9 * Math.max(1, ...R.A.flat().map(Math.abs)) * R.H);
        abdBox.appendChild(h('div', h('div.mtitle', 'A [kN/mm]'), SC.matrixView(sc(R.A, 1e-6), { rowHead: hd, colHead: hd, hl: (i, j, v) => (i === 2) !== (j === 2) && Math.abs(v) > 1e-6 })));
        const Bz = R.B.flat().every((v) => Math.abs(v) < 1e-6 * Math.abs(R.A[0][0]) * R.H);
        abdBox.appendChild(h('div', h('div.mtitle', 'B [kN]'), SC.matrixView(sc(R.B, 1e-3), { rowHead: hd, colHead: hd, max: Bz ? 1 : null, hl: (i, j, v) => !Bz && Math.abs(v) > 1e-6 })));
        abdBox.appendChild(h('div', h('div.mtitle', 'D [N·m]'), SC.matrixView(R.D, { rowHead: hd, colHead: hd, hl: (i, j, v) => (i === 2) !== (j === 2) && Math.abs(v) > 1e-9 })));
        const a16 = Math.abs(R.A[0][2]) + Math.abs(R.A[1][2]) > 1e-6 * R.A[0][0];
        const d16 = Math.abs(R.D[0][2]) + Math.abs(R.D[1][2]) > 1e-6 * R.D[0][0];
        flags.innerHTML = '';
        flags.appendChild(h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', margin: '8px 0' } },
          h('span.tag.' + (Bz ? 'g' : 'r'), Bz ? 'B = 0: laminato simmetrico' : 'B ≠ 0: accoppiamento membrana-flessione'),
          h('span.tag.' + (a16 ? 'r' : 'g'), a16 ? 'A₁₆ ≠ 0: estensione-taglio' : 'A₁₆ = A₂₆ = 0: bilanciato'),
          h('span.tag.' + (d16 ? 'j' : 'g'), d16 ? 'D₁₆ ≠ 0: flessione-torsione' : 'D₁₆ = D₂₆ = 0')));
        flags.appendChild(h('div.stats',
          SC.stat(SC.fmt(R.e0[0] * 1e6, 1), 'εx⁰ [με]'), SC.stat(SC.fmt(R.e0[1] * 1e6, 1), 'εy⁰ [με]'), SC.stat(SC.fmt(R.kap[0], 3), 'κx [1/m]')));
      };

      /* ---------------- stack editor */
      const stackBox = h('div');
      const buildStack = () => {
        stackBox.innerHTML = '';
        const tb = h('table.stack', h('tr', h('th', '#'), h('th', ''), h('th', 'θ [°]'), h('th', '')));
        st.stack.slice().reverse().forEach((p, rk) => {
          const k = st.stack.length - 1 - rk;
          const inp = SC.num(p.th, (v) => { p.th = v; update(); buildStack(); }, { step: 5, min: -90, max: 90 });
          const del = h('button.btn.x', { title: 'Rimuovi lamina', onclick: () => { if (st.stack.length > 1) { st.stack.splice(k, 1); update(); buildStack(); } } }, '×');
          tb.appendChild(h('tr', h('td.mono', String(k + 1)), h('td', h('span.sw', { style: { background: angColor(p.th) } })), h('td', inp), h('td', del)));
        });
        stackBox.appendChild(tb);
        stackBox.appendChild(h('div.row', { style: { marginTop: '6px' } },
          h('button.btn', { onclick: () => { st.stack.push({ th: 0 }); update(); buildStack(); } }, '+ lamina in alto'),
          h('span.small.muted', { style: { flex: '0 0 auto' } }, 'dall’alto (top) al basso')));
      };

      const update = () => {
        R = compute();
        abd(); plots(); pmis.redraw(); v3.request();
      };
      const loadRow = (k, lab) => SC.control(lab, SC.num(st.load[k], (v) => { st.load[k] = v; update(); }));
      const ctrl = h('div.card',
        h('h3', 'Laminato'),
        SC.control('Materiale', SC.select(['cfrp', 'gfrp', 'kevlar', 'pagano'].map((k) => ({ v: k, t: MAT.lib[k].name })), st.mat, (v) => { st.mat = v; update(); })),
        SC.control('Sequenza tipica', SC.select(Object.keys(PRESETS).map((k) => ({ v: k, t: k })), '[0/±45/90]s', (v) => { st.stack = PRESETS[v].map((th) => ({ th })); buildStack(); update(); })),
        SC.sliderRow('Spessore lamina [mm]', 0.05, 1, 0.005, st.t, (v) => { st.t = v; update(); }),
        stackBox,
        h('h3', { style: { marginTop: '14px' } }, 'Carichi per unità di larghezza'),
        h('div.row', loadRow(0, 'Nx [N/mm]'), loadRow(1, 'Ny [N/mm]'), loadRow(2, 'Nxy [N/mm]')),
        h('div.row', loadRow(3, 'Mx [N]'), loadRow(4, 'My [N]'), loadRow(5, 'Mxy [N]')));

      const viewSeg = SC.seg([{ v: 'free', t: 'Lamine libere' }, { v: 'bonded', t: 'Lamine incollate' }], st.view, (v) => { st.view = v; v3.request(); });
      const card3d = h('div.card',
        h('div.row', { style: { marginBottom: '8px' } }, h('h3', { style: { margin: 0 } }, 'Perché nasce il free-edge', h('span.slidetag', 'slide 10-11')), viewSeg),
        v3.wrap,
        SC.sliderRow('Amplificazione', 0.2, 2.5, 0.05, st.amp, (v) => { st.amp = v; v3.request(); }),
        h('p.small.muted', 'Lamine libere: ognuna, allungata della stessa εx, si contrae (εy) e scorre (γxy) a modo suo. Lamine incollate: tutte devono avere la stessa deformazione del laminato; la differenza è trasmessa da tensioni interlaminari concentrate vicino ai bordi liberi.'));

      body.appendChild(h('div.grid.stage', h('div', card3d,
        h('div.card', { style: { marginTop: '12px' } }, h('h3', 'Mismatch di Poisson e di taglio tra le lamine'), pmis)), ctrl));
      body.appendChild(h('div.card', { style: { marginTop: '16px' } }, h('h3', 'Teoria classica della laminazione (CLT)'),
        h('div.formula', { html: '{N; M} = [A B; B D] {ε⁰; κ} &nbsp;&nbsp; ε(z) = ε⁰ + z κ &nbsp;&nbsp; σₖ(z) = Q̄ₖ ε(z)' }),
        abdBox, flags));
      body.appendChild(h('div.plots', { style: { marginTop: '12px', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' } }, pe.wrap, ps1.wrap, ps2.wrap, ps3.wrap));
      body.appendChild(h('div.note.warn', { html: 'Le deformazioni nel piano sono <b>continue</b> nello spessore (cinematica di Kirchhoff), le tensioni sono <b>discontinue</b> tra le lamine. L’equilibrio richiede invece che τxz, τyz e σzz siano continue alle interfacce (Interlaminar Continuity): un modello ESL classico non può garantirlo. È il punto di partenza dei modelli raffinati e layer-wise della CUF.' }));
      buildStack();
      update();
      return () => v3.stopAnimation();
    },
  });
})(window.SC);
