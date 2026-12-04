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
    '[0₂/90₂] non simm.': [0, 0, 90, 90],
    '[0/45/90] non simm.': [0, 45, 90],
    '[0/45] non simm., sbilanciato': [0, 45],
    '[0/30] non simm., sbilanciato': [0, 30],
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
      const st = { mat: 'cfrp', t: 0.125, stack: PRESETS['[0/±45/90]s'].map((th) => ({ th })), load: [100, 0, 0, 0, 0, 0], view: 'free', amp: 1, cut: null };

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
      /* Cut the laminate at an interface and load every part by itself: it carries the in-plane
         force it had in the bonded laminate, applied on its own mid-plane (no moment). An
         unsymmetric part (B != 0) then bends and twists; bonded, the parts must share one
         curvature, and the moments that prevent the bending pass through the interface. */
      const splitParts = (R, cut) => {
        const parts = [R.plies.slice(0, cut), R.plies.slice(cut)];
        return parts.map((pl) => {
          const zb = pl[0].z0, zt = pl[pl.length - 1].z1, zm = (zb + zt) / 2;
          const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], D = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          const N = [0, 0, 0], M = [0, 0, 0];
          pl.forEach((p) => {
            const a0 = p.z0 - zm, a1 = p.z1 - zm, z0 = p.z0, z1 = p.z1;
            const I0 = z1 - z0, I1 = (z1 * z1 - z0 * z0) / 2, I2 = (z1 ** 3 - z0 ** 3) / 3;
            const e = R.e0, k = R.kap;
            for (let i = 0; i < 3; i++) {
              for (let j = 0; j < 3; j++) {
                A[i][j] += p.Qb[i][j] * (a1 - a0);
                B[i][j] += p.Qb[i][j] * (a1 * a1 - a0 * a0) / 2;
                D[i][j] += p.Qb[i][j] * (a1 ** 3 - a0 ** 3) / 3;
                N[i] += p.Qb[i][j] * (e[j] * I0 + k[j] * I1);
                M[i] += p.Qb[i][j] * (e[j] * (I1 - zm * I0) + k[j] * (I2 - zm * I1));
              }
            }
          });
          const ABD = [0, 1, 2].map((i) => [...A[i], ...B[i]]).concat([0, 1, 2].map((i) => [...B[i], ...D[i]]));
          const sol = LA.solve(ABD, [...N, 0, 0, 0]);
          const Bz = B.flat().every((v) => Math.abs(v) < 1e-6 * Math.abs(A[0][0]) * (zt - zb));
          return { plies: pl, zb, zt, zm, N, M, e0: sol.slice(0, 3), kap: sol.slice(3), sym: Bz };
        });
      };

      /* ---------------- 3D: plies free or bonded */
      const v3 = new SC.View3D('h420');
      v3.view(-0.75, 0.5);
      let R = null;
      v3.build = (v) => {
        if (!R) return;
        const n = R.plies.length, Lx = 2, Wy = 1.3, tv = Math.min(0.12, 0.6 / n), SCL = 0.1;   // 1 view unit = 0.1 m
        const mode = st.view;
        const gap = mode === 'free' ? tv * 0.9 : 0, cutGap = mode === 'split' ? 0.45 : 0;
        const ex = R.e0[0] || 1e-30;
        // deformation state {e, k} of every ply
        let parts = null;
        const state = R.plies.map((p, i) => {
          if (mode === 'free') return { e: [ex, p.S[0][1] / p.S[0][0] * ex, p.S[0][2] / p.S[0][0] * ex], k: [0, 0, 0] };
          if (mode === 'bonded') return { e: R.e0, k: R.kap };
          return null;
        });
        if (mode === 'split') {
          parts = splitParts(R, cutOf(n));
          R.plies.forEach((p, i) => { const q = parts[i < parts[0].plies.length ? 0 : 1]; state[i] = { e: q.e0, k: q.kap, part: q }; });
        }
        const dispAt = (sx, x, y) => {      // physical displacement [m] of the reference surface
          const X = x * SCL, Y = y * SCL, e = sx.e, k = sx.k;
          return [e[0] * X + 0.5 * e[2] * Y, 0.5 * e[2] * X + e[1] * Y, -0.5 * (k[0] * X * X + k[1] * Y * Y + k[2] * X * Y)];
        };
        let umax = 1e-30;
        state.forEach((sx) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [1, 0], [0, 1]].forEach(([a, b]) => { umax = Math.max(umax, Math.hypot(...dispAt(sx, a * Lx / 2, b * Wy / 2))); }));
        const kf = 0.28 * st.amp / (umax / SCL);
        const tot = n * tv + (n - 1) * gap + cutGap;
        const nx = mode === 'free' ? 1 : 10, ny = mode === 'free' ? 1 : 7;
        R.plies.forEach((p, i) => {
          const sx = state[i];
          const above = mode === 'split' && i >= parts[0].plies.length ? cutGap : 0;
          const z0 = -tot / 2 + i * (tv + gap) + above, z1 = z0 + tv;
          const P = (x, y, z) => { const u = dispAt(sx, x, y); return [x + kf * u[0] / SCL, y + kf * u[1] / SCL, z + kf * u[2] / SCL]; };
          const col = SC.hex(angColor(p.th));
          const gx = (a) => -Lx / 2 + Lx * a / nx, gy = (b) => -Wy / 2 + Wy * b / ny;
          for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
            const c = [[gx(a), gy(b)], [gx(a + 1), gy(b)], [gx(a + 1), gy(b + 1)], [gx(a), gy(b + 1)]];
            v.poly(c.map(([x, y]) => P(x, y, z1)), col, { stroke: nx > 1 ? 'rgba(10,15,30,0.25)' : 'rgba(10,15,30,0.6)', lw: 0.6 });
            v.poly(c.map(([x, y]) => P(x, y, z0)).reverse(), col, { stroke: 'rgba(10,15,30,0.25)', lw: 0.6 });
          }
          // side walls
          const edges = [[(t) => [gx(t), -Wy / 2], nx, true], [(t) => [Lx / 2, gy(t)], ny, false], [(t) => [gx(nx - t), Wy / 2], nx, true], [(t) => [-Lx / 2, gy(ny - t)], ny, false]];
          edges.forEach(([f, m, isFree]) => {
            for (let t = 0; t < m; t++) {
              const [xa, ya] = f(t), [xb, yb] = f(t + 1);
              const fe = mode === 'bonded' && isFree;
              v.poly([P(xa, ya, z0), P(xb, yb, z0), P(xb, yb, z1), P(xa, ya, z1)], fe ? [col[0] * 0.8 + 50, col[1] * 0.7, col[2] * 0.7] : col, { stroke: 'rgba(10,15,30,0.5)', lw: 0.6 });
            }
          });
          // fibre direction on the top face
          const t = p.th * Math.PI / 180, d = [Math.cos(t), Math.sin(t)];
          for (let j = -4; j <= 4; j++) {
            const o = [-d[1] * j * 0.13, d[0] * j * 0.13];
            const pts = [];
            for (let m = 0; m <= 6; m++) { const r = -0.45 + 0.9 * m / 6; pts.push(P(o[0] + d[0] * r, o[1] + d[1] * r, z1)); }
            v.polyline(pts, 'rgba(250,250,255,0.55)', { lw: 1, bias: -0.01 });
          }
          v.text(P(Lx / 2 + 0.25, Wy / 2, (z0 + z1) / 2), p.th + '°', angColor(p.th), { font: '600 12px JetBrains Mono, monospace' });
        });
        // undeformed outline of the stack
        const c = [[-Lx / 2, -Wy / 2], [Lx / 2, -Wy / 2], [Lx / 2, Wy / 2], [-Lx / 2, Wy / 2]];
        c.forEach((q, i) => { const r = c[(i + 1) % 4]; v.line([q[0], q[1], -tot / 2 - 0.05], [r[0], r[1], -tot / 2 - 0.05], 'rgba(139,156,192,0.6)', { dash: [4, 4] }); });
        if (mode === 'bonded') {
          v.text([0, -Wy / 2 - 0.25, tot / 2 + 0.15], 'bordo libero y = −b/2: τyz, σzz ≠ 0', '#f87171', { font: '600 12px Inter' });
          v.text([0, Wy / 2 + 0.25, tot / 2 + 0.15], 'bordo libero y = +b/2', '#f87171', { font: '600 12px Inter' });
          const kk = Math.hypot(...R.kap);
          if (kk > 1e-9) v.text([0, 0, tot / 2 + 0.55], 'B ≠ 0: il laminato si incurva anche sotto solo Nx', '#facc15', { font: '600 12px Inter' });
        }
        if (mode === 'split') {
          parts.forEach((q, j) => {
            const z = j ? tot / 2 + 0.2 : -tot / 2 - 0.25;
            v.text([-Lx / 2 - 0.15, -Wy / 2 - 0.2, z], (j ? 'parte superiore' : 'parte inferiore') + ' · κx = ' + SC.fmt(q.kap[0], 3) + ' 1/m', j ? '#facc15' : '#34d399', { font: '600 12px Inter', align: 'left' });
          });
        }
        v.axes([-Lx / 2 - 0.35, -Wy / 2 - 0.35, -tot / 2], 0.35);
        if (!v._fitted) v.fit([[-1.15, -0.75, -0.45], [1.15, 0.75, 0.45]], 0.82);
      };

      /* ---------------- split panel */
      const splitBox = h('div');
      const cutOf = (n) => Math.max(1, Math.min(n - 1, st.cut == null ? Math.floor(n / 2) : st.cut));
      const buildSplit = () => {
        splitBox.innerHTML = '';
        if (!R || st.view !== 'split') return;
        const n = R.plies.length;
        if (n < 2) { splitBox.appendChild(h('p.small.muted', 'Servono almeno due lamine per dividere il laminato.')); return; }
        st.cut = cutOf(n);
        const parts = splitParts(R, st.cut);
        const lab = (pl) => '[' + pl.map((p) => p.th).reverse().join('/') + ']';
        splitBox.appendChild(SC.sliderRow('Interfaccia di taglio (lamine sotto il taglio)', 1, n - 1, 1, st.cut, (v) => { st.cut = v; buildSplit(); secUpdate(); v3.request(); }, (v) => v + ' / ' + n));
        const tbl = h('table.t',
          h('tr', h('th', ''), h('th', 'Sequenza'), h('th', 'B'), h('th', 'κx [1/m]'), h('th', 'κy [1/m]'), h('th', 'κxy [1/m]')),
          ...parts.slice().reverse().map((q, j) => h('tr',
            h('td', { style: { color: j ? '#34d399' : '#facc15', fontWeight: 600 } }, j ? 'inferiore' : 'superiore'),
            h('td.mono', lab(q.plies)),
            h('td', h('span.tag.' + (q.sym ? 'g' : 'r'), q.sym ? '= 0' : '≠ 0')),
            h('td.mono', SC.fmt(q.kap[0], 3)), h('td.mono', SC.fmt(q.kap[1], 3)), h('td.mono', SC.fmt(q.kap[2], 3)))),
          h('tr.hl', h('td', 'incollato'), h('td.mono', lab(R.plies)), h('td', ''), h('td.mono', SC.fmt(R.kap[0], 3)), h('td.mono', SC.fmt(R.kap[1], 3)), h('td.mono', SC.fmt(R.kap[2], 3))));
        splitBox.appendChild(tbl);
        splitBox.appendChild(h('p.small.muted', 'Ogni parte è caricata da sola con la forza nel piano che portava nel laminato incollato, applicata sul proprio piano medio.'));
        const dk = Math.hypot(parts[0].kap[0] - parts[1].kap[0], parts[0].kap[1] - parts[1].kap[1], parts[0].kap[2] - parts[1].kap[2]);
        splitBox.appendChild(h('div.note' + (dk > 1e-6 ? '.warn' : '.ok'), dk > 1e-6
          ? 'Separate, le due parti si incurvano in modo diverso perché sono laminati non simmetrici (B ≠ 0): l’accoppiamento membrana-flessione trasforma la trazione in curvatura. Incollate devono avere la stessa curvatura: i momenti che lo impediscono passano attraverso l’interfaccia come tensioni interlaminari (τxz, σzz), concentrate vicino ai bordi e alle zone di introduzione del carico.'
          : 'Le due parti hanno la stessa curvatura anche separate (sono simmetriche o il taglio non crea accoppiamento): l’interfaccia non deve trasmettere momenti.'));
      };

      /* ---------------- plots */
      const pe = new SC.Plot2D('h280'), ps1 = new SC.Plot2D('h280'), ps2 = new SC.Plot2D('h280'), ps3 = new SC.Plot2D('h280');
      const pmis = SC.canvas2d('h240', (ctx, W, Hh) => drawMismatch(ctx, W, Hh));
      /* ---------------- cross-section y-z: finite elements of the free-edge problem */
      const FIELDS = { szz: { t: 'σzz', k: 2 }, tyz: { t: 'τyz', k: 3 }, txz: { t: 'τxz', k: 4 }, syy: { t: 'σyy', k: 1 }, sxx: { t: 'σxx', k: 0 } };
      let SEC = null, secTimer = null;
      const secGroups = (n) => {
        const all = Array.from({ length: n }, (_, i) => i);
        if (st.view === 'free') return all.map((i) => [i]);
        if (st.view === 'split' && n > 1) { const c = cutOf(n); return [all.slice(0, c), all.slice(c)]; }
        return [all];
      };
      const secCompute = () => {
        if (!R) return;
        const m = MAT.lib[st.mat], n = R.plies.length;
        const ex = Math.abs(R.e0[0]) > 1e-12 ? R.e0[0] : 1e-3;
        const plies = R.plies.map((p) => ({ z0: p.z0, z1: p.z1, C: MAT.rotZ(MAT.C(m), p.th), th: p.th }));
        const groups = secGroups(n);
        SEC = { ex, b: 8 * R.H, plies, ...SC.SECTION.solve({ plies, groups, b: 8 * R.H, ex, ny: 20, nz: n <= 4 ? 2 : 1 }) };
      };
      const secUpdate = () => {
        clearTimeout(secTimer);
        secTimer = setTimeout(() => { try { secCompute(); } catch (e) { SEC = null; } secv.redraw(); ifacePlot(); secNote(); }, 60);
      };
      const secv = SC.canvas2d('h360', (ctx, W, Hh) => {
        if (!SEC || !R) return;
        const F = FIELDS[st.secField], b = SEC.b, G = SEC.groups, gapP = G.length > 2 ? 7 : 22;
        // scale: true aspect ratio (b = 8 h)
        const sc = (W - 90) / b;
        // thickness exaggerated (at most x3) so that the deformation in z can be seen
        const scz = Math.min(3 * sc, (Hh - 190 - gapP * (G.length - 1)) / R.H), zx = scz / sc;
        const cx = W / 2 - 20;
        // field range over all elements
        let smax = 1e-30;
        G.forEach((g) => {
          g.els.forEach((el) => [[-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5]].forEach(([r, s2]) => { smax = Math.max(smax, Math.abs(g.stress(el, r, s2)[F.k])); }));
        });
        // fixed scales (independent of the mode, so that divided and bonded can be compared):
        // V ~ nu ex b and W ~ kappa b^2 ~ ex h give drawn sizes that do not depend on h or b
        const kdy = 0.6 * st.amp / Math.abs(SEC.ex), kdz = 0.09 * st.amp / Math.abs(SEC.ex);
        // vertical position: groups stacked bottom to top with a gap
        const totP = R.H * scz + gapP * (G.length - 1), zb = (Hh + 40) / 2 + totP / 2;
        const gz = (gi, z) => zb - (z + R.H / 2) * scz - gi * gapP;
        G.forEach((g, gi) => {
          const P = (iy, iz) => { const d = g.disp(iy, iz); return [cx + sc * (g.yN[iy] + kdy * d[1]), gz(gi, g.zN[iz]) - scz * kdz * d[2]]; };
          g.els.forEach((el) => {
            const iy0 = 2 * el.ky, iz0 = 2 * el.kz;
            // 2 x 2 sub-cells per element
            for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) {
              const v = g.stress(el, -0.5 + a, -0.5 + c)[F.k];
              const q = [P(iy0 + a, iz0 + c), P(iy0 + a + 1, iz0 + c), P(iy0 + a + 1, iz0 + c + 1), P(iy0 + a, iz0 + c + 1)];
              ctx.fillStyle = SC.rgb(SC.diverging(smax < 1e-3 * Math.abs(SEC.ex) * 1e9 ? 0 : v / smax));
              ctx.beginPath(); q.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
            }
          });
          // ply boundaries
          const izs = [0]; g.zel.forEach((e, k) => { if (k === g.zel.length - 1 || g.zel[k + 1].ply !== e.ply) izs.push(2 * (k + 1)); });
          izs.forEach((iz) => {
            ctx.strokeStyle = 'rgba(232,236,244,0.85)'; ctx.lineWidth = 1; ctx.beginPath();
            for (let iy = 0; iy < g.NY; iy++) { const p = P(iy, iz); iy ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
            ctx.stroke();
          });
          [0, g.NY - 1].forEach((iy) => { ctx.beginPath(); for (let iz = 0; iz < g.NZ; iz++) { const p = P(iy, iz); iz ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke(); });
          // ply labels
          g.ids.forEach((pi) => {
            const p = R.plies[pi], y = gz(gi, (p.z0 + p.z1) / 2);
            ctx.fillStyle = angColor(p.th); ctx.font = '600 11px JetBrains Mono, monospace'; ctx.textAlign = 'left';
            if (scz * (p.z1 - p.z0) > 9) ctx.fillText(p.th + '°', cx + sc * b / 2 + 14, y + 4);
          });
        });
        // undeformed outline
        ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(200,210,235,0.4)';
        G.forEach((g, gi) => { const z0 = R.plies[g.ids[0]].z0, z1 = R.plies[g.ids[g.ids.length - 1]].z1; ctx.strokeRect(cx - sc * b / 2, gz(gi, z1), sc * b, scz * (z1 - z0)); });
        ctx.setLineDash([]);
        // legend
        const lx = 12, ly = Hh - 26, lw = 160;
        for (let i = 0; i <= 40; i++) { ctx.fillStyle = SC.rgb(SC.diverging(-1 + i / 20)); ctx.fillRect(lx + lw * i / 41, ly, lw / 41 + 1, 8); }
        ctx.fillStyle = '#8b9cc0'; ctx.font = '10.5px JetBrains Mono, monospace'; ctx.textAlign = 'left';
        const zero = smax < 1e-3 * Math.abs(SEC.ex) * 1e9;   // below 1e-3 of a typical stress level: nothing to show
        ctx.fillText(zero ? '0' : SC.fmt(-smax / 1e6, 3), lx, ly - 3); ctx.textAlign = 'right'; ctx.fillText((zero ? '0' : SC.fmt(smax / 1e6, 3)) + ' MPa', lx + lw, ly - 3);
        ctx.textAlign = 'left'; ctx.fillStyle = '#c9d4ee'; ctx.font = '12px Inter, system-ui, sans-serif';
        ctx.fillText(`Sezione y-z a elementi finiti (Q9, deformazione piana generalizzata) · εx imposta = ${SC.fmt(SEC.ex * 1e6, 1)} με · colore: ${F.t}`, 10, 18);
        ctx.fillStyle = '#8b9cc0';
        ctx.fillText(`larghezza b = 8 h · spessore ingrandito ×${SC.fmt(zx, 2)} · spostamenti V, W amplificati`, 10, 35);
        ctx.fillText(st.view === 'bonded' ? 'unito: la congruenza all’interfaccia limita la flessione e concentra σzz, τyz, τxz ai bordi' : st.view === 'split' ? 'diviso: ogni parte si deforma liberamente nel piano y-z' : 'lamine libere: nessun vincolo tra le lamine', 10, 52);
      });
      const fieldSeg = SC.seg(Object.keys(FIELDS).map((k) => ({ v: k, t: FIELDS[k].t })), st.secField || 'szz', (v) => { st.secField = v; secv.redraw(); });
      st.secField = st.secField || 'szz';
      // interlaminar stresses along y at an interface of a bonded group
      const pIf = new SC.Plot2D('h260');
      const ifBox = h('div');
      const ifacePlot = () => {
        ifBox.innerHTML = '';
        if (!SEC) return;
        const list = [];
        SEC.groups.forEach((g, gi) => g.ids.slice(0, -1).forEach((pi, k) => list.push({ gi, pi, label: `${R.plies[pi].th}°/${R.plies[pi + 1].th}° (${pi + 1}|${pi + 2})` })));
        if (!list.length) { pIf.set({ title: 'Nessuna interfaccia incollata: le tensioni interlaminari sono nulle', series: [] }); return; }
        if (st.iface == null || st.iface >= list.length) {
          // default: the interface with the largest peel stress at the edge
          let best = 0, bv = -1;
          list.forEach((L, i) => { const g = SEC.groups[L.gi], el = g.els.find((e) => e.ky === 0 && e.ply === L.pi && e.z1 === R.plies[L.pi].z1); const v = Math.abs(g.stress(el, -1, 1)[2]) + Math.abs(g.stress(el, -1, 1)[4]); if (v > bv) { bv = v; best = i; } });
          st.iface = best;
        }
        ifBox.appendChild(SC.control('Interfaccia', SC.seg(list.map((L, i) => ({ v: i, t: L.label })), st.iface, (v) => { st.iface = v; ifacePlot(); })));
        const L = list[st.iface], g = SEC.groups[L.gi], zI = R.plies[L.pi].z1;
        const ser = { szz: [], tyz: [], txz: [] };
        for (let ky = 0; ky < g.ny; ky++) {
          const lo = g.els.find((e) => e.ky === ky && e.ply === L.pi && Math.abs(e.z1 - zI) < 1e-12);
          const up = g.els.find((e) => e.ky === ky && e.ply === L.pi + 1 && Math.abs(e.z0 - zI) < 1e-12);
          for (let i = 0; i <= 4; i++) {
            const r = -1 + i / 2;
            const a = g.stress(lo, r, 1), c = g.stress(up, r, -1);
            const y = (lo.y0 + (lo.y1 - lo.y0) * (r + 1) / 2) / SEC.b;
            ser.szz.push([y, (a[2] + c[2]) / 2e6]); ser.tyz.push([y, (a[3] + c[3]) / 2e6]); ser.txz.push([y, (a[4] + c[4]) / 2e6]);
          }
        }
        pIf.set({ title: `Tensioni interlaminari all’interfaccia ${L.label} [MPa]`, xlabel: 'y / b (bordi liberi a ±0.5)', ylabel: 'MPa', legendPos: 'right', xzero: false,
          series: [{ name: 'σzz (peeling)', pts: ser.szz, color: '#f87171', lw: 2.4 }, { name: 'τyz', pts: ser.tyz, color: '#34d399', lw: 2, dash: [6, 4] }, { name: 'τxz', pts: ser.txz, color: '#facc15', lw: 2, dash: [2, 3] }] });
      };
      function drawMismatch(ctx, W, Hh) {
        if (!R) return;
        const n = R.plies.length, ex = R.e0[0];
        const free = R.plies.map((p) => p.S[0][1] / p.S[0][0] * ex);
        const freeG = R.plies.map((p) => p.S[0][2] / p.S[0][0] * ex);
        const vals = [...free, ...freeG, R.e0[1], R.e0[2]].map(Math.abs);
        const vmax = Math.max(...vals, 1e-30);
        const pad = 46, bw = (W - pad - 20) / n, mid = Hh / 2;
        ctx.font = '11px Inter, system-ui, sans-serif'; ctx.fillStyle = '#8b9cc0';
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
          SC.stat(SC.fmt(R.e0[0] * 1e6, 1), 'εx⁰ [με]'), SC.stat(SC.fmt(R.e0[1] * 1e6, 1), 'εy⁰ [με]'),
          SC.stat(SC.fmt(R.kap[0], 3), 'κx [1/m]'), SC.stat(SC.fmt(R.kap[1], 3), 'κy [1/m]'), SC.stat(SC.fmt(R.kap[2], 3), 'κxy [1/m]')));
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
        abd(); plots(); pmis.redraw(); buildSplit(); secUpdate(); v3.request();
      };
      const loadRow = (k, lab) => SC.control(lab, SC.num(st.load[k], (v) => { st.load[k] = v; update(); }));
      const ctrl = h('div.card',
        h('h3', 'Laminato'),
        SC.control('Materiale', SC.select(['cfrp', 'gfrp', 'kevlar', 'pagano'].map((k) => ({ v: k, t: MAT.lib[k].name })), st.mat, (v) => { st.mat = v; update(); })),
        SC.control('Sequenza tipica', SC.select(Object.keys(PRESETS).map((k) => ({ v: k, t: k })), '[0/±45/90]s', (v) => { st.stack = PRESETS[v].map((th) => ({ th })); st.cut = null; buildStack(); update(); })),
        SC.sliderRow('Spessore lamina [mm]', 0.05, 1, 0.005, st.t, (v) => { st.t = v; update(); }),
        stackBox,
        h('h3', { style: { marginTop: '14px' } }, 'Carichi per unità di larghezza'),
        h('div.row', loadRow(0, 'Nx [N/mm]'), loadRow(1, 'Ny [N/mm]'), loadRow(2, 'Nxy [N/mm]')),
        h('div.row', loadRow(3, 'Mx [N]'), loadRow(4, 'My [N]'), loadRow(5, 'Mxy [N]')));

      const viewSeg = SC.seg([{ v: 'free', t: 'Lamine libere' }, { v: 'bonded', t: 'Incollate (CLT)' }, { v: 'split', t: 'Laminato diviso' }], st.view, (v) => { st.view = v; viewNote(); buildSplit(); secUpdate(); v3.request(); });
      const noteBox = h('p.small.muted');
      const viewNote = () => {
        noteBox.innerHTML = {
          free: 'Lamine libere: ognuna, allungata della stessa εx, si contrae (εy) e scorre (γxy) a modo suo.',
          bonded: 'Lamine incollate (CLT): tutte hanno ε(z) = ε⁰ + z κ. Se il laminato non è simmetrico (B ≠ 0) un carico nel piano lo fa anche <b>incurvare</b> e svergolare. La differenza rispetto alle lamine libere è trasmessa da tensioni interlaminari concentrate ai bordi liberi.',
          split: '<b>Laminato diviso</b>: tagliando il laminato a un’interfaccia, ogni parte mantiene le forze che portava ma perde le tensioni interlaminari. Ogni metà di un laminato simmetrico è non simmetrica e si incurva in verso opposto all’altra: l’incollaggio lo impedisce.',
        }[st.view];
      };
      viewNote();
      const card3d = h('div.card',
        h('div.row', { style: { marginBottom: '8px' } }, h('h3', { style: { margin: 0 } }, 'Perché nasce il free-edge', h('span.slidetag', 'slide 10-11')), viewSeg),
        v3.wrap,
        SC.sliderRow('Amplificazione', 0.2, 2.5, 0.05, st.amp, (v) => { st.amp = v; v3.request(); secv.redraw(); }),
        noteBox, splitBox);

      const secNoteBox = h('div');
      const secNote = () => {
        secNoteBox.innerHTML = '';
        if (!R) return;
        const big = (M, ref) => M.some((v) => Math.abs(v) > 1e-6 * ref);
        const Bnz = big(R.B.flat(), Math.abs(R.A[0][0]) * R.H);
        const unbal = big([R.A[0][2], R.A[1][2]], Math.abs(R.A[0][0]));
        const ky = R.kap[1], kxy = R.kap[2];
        let cls, html;
        // bending of the section from the FE solution: W at the edges minus W at the centre (mid-depth of each group)
        let wb = '';
        if (SEC) {
          const vals = SEC.groups.map((g) => { const iz = (g.NZ - 1) / 2 | 0, c = g.disp(g.ny, iz)[2], e = g.disp(0, iz)[2]; const r = e - c; return Math.abs(r) < 1e-6 * Math.abs(SEC.ex) * R.H ? 0 : r; });
          wb = 'Δw bordo − centro = ' + vals.map((v) => SC.fmt(v * 1e6, 3)).join(' · ') + ' μm';
        }
        const z0 = (v) => (Math.abs(v) < 1e-9 ? 0 : v);
        const clt = `CLT: κy = ${SC.fmt(z0(ky), 3)} 1/m${Math.abs(kxy) > 1e-6 ? `, κxy = ${SC.fmt(kxy, 3)} 1/m` : ''}.`;
        if (st.view === 'split') {
          cls = '.warn';
          const bent = /[1-9]/.test(wb.replace(/μm|Δw bordo − centro = /g, ''));
          html = `<b>Laminato diviso</b>: ${bent ? `ogni parte si contrae per Poisson in modo diverso sopra e sotto il proprio piano medio: è un bimetallo di Poisson e la sezione si <b>inflette in z</b> (${wb})` : `le parti sono simmetriche rispetto al proprio piano medio e la loro sezione resta piana (${wb}). Sposta il taglio o scegli un laminato diverso per vedere l’inflessione`}. Nessuna tensione interlaminare tra le due parti: sono libere di scorrere e staccarsi.`;
        } else if (st.view === 'bonded') {
          cls = Bnz ? '' : '.ok';
          html = `<b>Laminato unito</b>: all’interfaccia le due parti devono avere gli stessi spostamenti (congruenza). La contrazione diversa delle lamine viene impedita e la flessione della sezione si riduce molto (${wb}; confronta con «Laminato diviso»). Il prezzo sono le <b>tensioni interlaminari</b>: σzz (peeling) e τyz nascono vicino ai bordi liberi, in uno strato largo circa uno spessore, e si annullano all’interno, dove vale la CLT. ${Bnz ? 'Il laminato è non simmetrico: una parte della flessione resta. ' : ''}${unbal ? 'Sbilanciato (A₁₆ ≠ 0): compare anche τxz al bordo. ' : ''}<span class="dim">${clt}</span>`;
        } else {
          cls = '';
          html = `<b>Lamine libere</b>: ogni lamina si restringe per conto suo (ν diversi a 0°, 90°, ±θ) e scorre rispetto alle altre. È la deformazione che la congruenza, una volta incollate, deve correggere. <span class="dim">${clt}</span>`;
        }
        secNoteBox.appendChild(h('div.note' + cls, { html }));
      };
      body.appendChild(h('div.grid.stage', h('div', card3d,
        h('div.card', { style: { marginTop: '12px' } }, h('h3', 'La sezione trasversale si deforma (piano y-z)', h('span.slidetag', 'Pipes-Pagano')), fieldSeg, secv, secNoteBox, ifBox, pIf.wrap),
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
