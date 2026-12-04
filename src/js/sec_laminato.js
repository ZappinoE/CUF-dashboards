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
        splitBox.appendChild(SC.sliderRow('Interfaccia di taglio (lamine sotto il taglio)', 1, n - 1, 1, st.cut, (v) => { st.cut = v; buildSplit(); secv.redraw(); v3.request(); }, (v) => v + ' / ' + n));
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
      /* ---------------- cross-section y-z: Poisson contraction and bending of the section */
      const secv = SC.canvas2d('h300', (ctx, W, Hh) => {
        if (!R) return;
        const n = R.plies.length, mode = st.view, SCL = 0.1, b = 1.3;          // width in view units (0.13 m)
        const ex = R.e0[0] || 1e-30;
        let parts = null;
        const S = R.plies.map((p) => {
          if (mode === 'free') return { e: [ex, p.S[0][1] / p.S[0][0] * ex, 0], k: [0, 0, 0], zm: (p.z0 + p.z1) / 2 };
          return { e: R.e0, k: R.kap, zm: 0 };
        });
        if (mode === 'split' && n > 1) {
          parts = splitParts(R, cutOf(n));
          R.plies.forEach((p, i) => { const q = parts[i < parts[0].plies.length ? 0 : 1]; S[i] = { e: q.e0, k: q.kap, zm: q.zm }; });
        }
        // displacement of the section point (y, z) at x = 0: v along y, w along z [m]
        const dsp = (sx, y, z) => { const Y = y * SCL; return [(sx.e[1] + (z - sx.zm) * sx.k[1]) * Y, -0.5 * sx.k[1] * Y * Y]; };
        let um = 1e-30;
        R.plies.forEach((p, i) => [p.z0, p.z1].forEach((z) => [-b / 2, b / 2].forEach((y) => { um = Math.max(um, Math.hypot(...dsp(S[i], y, z))); })));
        const kf = 0.11 * b * st.amp / (um / SCL);
        const tdraw = Math.min(26, (Hh - 120) / n), gapP = mode === 'split' ? 34 : 0;
        const sy = (W - 150) / (b * 1.3), cx = W / 2 - 30;
        const totP = n * tdraw + gapP, top0 = Hh / 2 - totP / 2 + 8;
        const zPix = (i, f) => {                        // pixel z of ply i at fraction f (0 bottom, 1 top)
          const above = parts && i >= parts[0].plies.length ? 0 : gapP;
          return top0 + (n - 1 - i) * tdraw + (1 - f) * tdraw + above;
        };
        const T = (i, y, f) => {
          const p = R.plies[i], z = p.z0 + (p.z1 - p.z0) * f, d = dsp(S[i], y, z);
          return [cx + sy * (y + kf * d[0] / SCL), zPix(i, f) - sy * kf * d[1] / SCL];
        };
        // undeformed outline
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(200,210,235,0.45)'; ctx.lineWidth = 1;
        ctx.strokeRect(cx - sy * b / 2, top0, sy * b, totP); ctx.setLineDash([]);
        const m = 24;
        R.plies.forEach((p, i) => {
          ctx.beginPath();
          for (let j = 0; j <= m; j++) { const q = T(i, -b / 2 + b * j / m, 1); j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
          for (let j = m; j >= 0; j--) { const q = T(i, -b / 2 + b * j / m, 0); ctx.lineTo(q[0], q[1]); }
          ctx.closePath(); ctx.fillStyle = angColor(p.th); ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
          ctx.strokeStyle = 'rgba(10,15,30,0.7)'; ctx.lineWidth = 1; ctx.stroke();
          const r = T(i, b / 2, 0.5);
          ctx.fillStyle = angColor(p.th); ctx.font = '600 11px JetBrains Mono, monospace'; ctx.textAlign = 'left';
          ctx.fillText(p.th + '°', r[0] + 10, r[1] + 4);
          if (mode === 'free') { ctx.fillStyle = '#8b9cc0'; ctx.fillText('εy ' + SC.fmt(S[i].e[1] * 1e6, 0) + ' με', r[0] + 52, r[1] + 4); }
        });
        // free edges: where the plies are forced to the same contraction
        if (mode === 'bonded' && n > 1) {
          for (let i = 1; i < n; i++) [-b / 2, b / 2].forEach((y) => {
            const q = T(i, y, 0);
            ctx.fillStyle = 'rgba(248,113,113,0.9)'; ctx.beginPath(); ctx.arc(q[0], q[1], 4, 0, 2 * Math.PI); ctx.fill();
          });
          ctx.fillStyle = '#f87171'; ctx.font = '600 11px Inter'; ctx.textAlign = 'left';
          const q = T(n - 1, -b / 2, 1); ctx.fillText('● interfacce ai bordi liberi: τyz, σzz ≠ 0', Math.max(10, q[0]), q[1] - 12);
        }
        // mid-plane and its deformed shape
        if (mode !== 'free') {
          const groups = parts ? parts.map((q, j) => ({ i0: j ? parts[0].plies.length : 0, sx: S[j ? parts[0].plies.length : 0], zm: q.zm })) : [{ i0: 0, sx: S[0], zm: 0 }];
          groups.forEach((g) => {
            ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]); ctx.beginPath();
            for (let j = 0; j <= m; j++) {
              const y = -b / 2 + b * j / m, d = dsp(g.sx, y, g.zm);
              // pixel z of the mid-plane of the group
              const zs = parts ? (g.i0 ? zPix(n - 1, 1) + (zPix(parts[0].plies.length, 0) - zPix(n - 1, 1)) / 2 : zPix(parts[0].plies.length - 1, 1) + (zPix(0, 0) - zPix(parts[0].plies.length - 1, 1)) / 2) : top0 + totP / 2;
              const px = cx + sy * (y + kf * d[0] / SCL), pz = zs - sy * kf * d[1] / SCL;
              j ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz);
            }
            ctx.stroke(); ctx.setLineDash([]);
          });
        }
        // captions
        ctx.textAlign = 'left'; ctx.font = '12px Inter'; ctx.fillStyle = '#c9d4ee';
        ctx.fillText('Sezione trasversale x = cost. (piano y-z), vista nella direzione del carico · spessore non in scala', 10, 18);
        ctx.fillStyle = '#8b9cc0';
        let msg;
        if (mode === 'free') msg = 'Lamine libere: ogni lamina si restringe secondo il proprio Poisson → gradini ai bordi = mismatch';
        else if (mode === 'split') msg = parts ? `Parte inferiore κy = ${SC.fmt(parts[0].kap[1], 3)} 1/m · parte superiore κy = ${SC.fmt(parts[1].kap[1], 3)} 1/m` : '';
        else msg = Math.abs(R.kap[1]) > 1e-6 ? `La sezione si inflette: κy = ${SC.fmt(R.kap[1], 3)} 1/m (sezione al centro x = 0: la torsione κxy qui non si vede)` : 'La sezione si restringe ma resta rettilinea (κy = 0)';
        ctx.fillText(msg, 10, Hh - 12);
      });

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
        abd(); plots(); pmis.redraw(); buildSplit(); secNote(); secv.redraw(); v3.request();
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

      const viewSeg = SC.seg([{ v: 'free', t: 'Lamine libere' }, { v: 'bonded', t: 'Incollate (CLT)' }, { v: 'split', t: 'Laminato diviso' }], st.view, (v) => { st.view = v; viewNote(); buildSplit(); secNote(); secv.redraw(); v3.request(); });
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
        if (Math.abs(ky) > 1e-6) {
          cls = '.warn';
          html = `<b>La sezione si inflette</b>: κy = ${SC.fmt(ky, 3)} 1/m${Math.abs(kxy) > 1e-6 ? `, e il laminato si svergola (κxy = ${SC.fmt(kxy, 3)} 1/m)` : ''}. Il laminato è non simmetrico${unbal ? ' e <b>sbilanciato</b> (A₁₆ ≠ 0)' : ''}: le lamine si restringono in modo diverso sopra e sotto il piano medio (Poisson ed estensione-taglio) e questa differenza non si compensa più. Incollate, la contrazione diventa variabile nello spessore e la sezione trasversale si incurva.`;
        } else if (Bnz) {
          cls = '';
          html = '<b>Non simmetrico ma bilanciato</b> (es. cross-ply [0/90]): nella CLT le differenze di Poisson tra 0° e 90° si compensano (B₁₂ = 0, B₂₂ = −B₁₁). Il laminato si incurva solo in x, la sezione trasversale resta rettilinea (κy = 0). Il mismatch rimane come σy diverse da lamina a lamina e tensioni interlaminari ai bordi liberi. Prova [0/45] o [0/30]: con lo sbilanciamento la sezione si inflette.';
        } else {
          cls = '.ok';
          html = '<b>Simmetrico</b>: la sezione si restringe uniformemente e resta piana. Il mismatch di Poisson tra lamine adiacenti genera comunque le tensioni interlaminari ai bordi liberi (punti rossi in «Incollate»).';
        }
        secNoteBox.appendChild(h('div.note' + cls, { html }));
      };
      body.appendChild(h('div.grid.stage', h('div', card3d,
        h('div.card', { style: { marginTop: '12px' } }, h('h3', 'La sezione trasversale si deforma (piano y-z)'), secv, secNoteBox),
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
