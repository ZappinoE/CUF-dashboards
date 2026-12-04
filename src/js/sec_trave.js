/* Dashboard: beam kinematics. The displacement field of a 1D model is a sum of
   Taylor terms on the cross-section, u = F_tau(x, z) u_tau(y); every term is a
   deformation mode of the section. The user switches terms on and sees the beam. */
'use strict';

(function (SC) {
  const h = SC.h, EXP = SC.EXP;
  const COMP = ['x', 'y', 'z'];
  const L = 4, B = 0.8, HH = 1.0, REF = 0.5;     // length (y), width (x), height (z), reference length of F

  // presets: [component, [a, b] monomial, c0, c1, c2] with u_tau(y) = c0 + c1 eta + c2 eta^2, eta = y / L
  const PRESETS = {
    eb: { t: 'Flessione Eulero-Bernoulli', d: 'u_z = w(y), u_y = −z w′: la sezione resta piana, rigida e perpendicolare all’asse deformato.', N: 1,
      terms: [[2, [0, 0], 0, 0, 0.5], [1, [0, 1], 0, -0.125, 0]] },
    tbt: { t: 'Timoshenko', d: 'Come EB ma la rotazione φₓ è indipendente: la sezione resta piana ma non più perpendicolare (scorrimento γ costante).', N: 1,
      terms: [[2, [0, 0], 0, 0, 0.5], [1, [0, 1], 0.16, -0.125, 0]] },
    tors: { t: 'Torsione rigida', d: 'u_x = −θ(y) z, u_z = θ(y) x: la sezione ruota rigidamente nel proprio piano (già nel modello TE1).', N: 1,
      terms: [[0, [0, 1], 0, -0.3, 0], [2, [1, 0], 0, 0.3, 0]] },
    warp: { t: 'Torsione con ingobbamento', d: 'Al termine rigido si aggiunge u_y ∝ xz (TE2): la sezione rettangolare in torsione non resta piana.', N: 2,
      terms: [[0, [0, 1], 0, -0.3, 0], [2, [1, 0], 0, 0.3, 0], [1, [1, 1], 0.18, 0, 0]] },
    pois: { t: 'Effetto Poisson', d: 'Allungamento assiale con contrazione della sezione (u_x ∝ x, u_z ∝ z): impossibile con sezione rigida, possibile con TE1 completo (esagerato).', N: 1,
      terms: [[1, [0, 0], 0, 0.6, 0], [0, [1, 0], -0.1, 0, 0], [2, [0, 1], -0.1, 0, 0]] },
    dist: { t: 'Distorsione nel piano (TE2)', d: 'I termini quadratici di u_x, u_z deformano la sezione nel proprio piano: indispensabili per le sezioni in parete sottile.', N: 2,
      terms: [[2, [2, 0], 0, 0.3, 0], [0, [1, 1], 0, -0.15, 0]] },
    shear: { t: 'Ingobbamento da taglio (TE3)', d: 'u_y ∝ z − z³: la sezione si incurva a S, le γ_yz sono paraboliche e nulle sulle facce libere (esagerato).', N: 3,
      terms: [[2, [0, 0], 0, 0.5, 0], [1, [0, 1], 0.15, 0, 0], [1, [0, 3], -0.15, 0, 0]] },
  };

  SC.sections.push({
    id: 'trave', title: 'Cinematica della trave', sub: 'Espansioni di Taylor sulla sezione: ogni termine è un modo di deformarsi',
    kicker: 'Modelli cinematici avanzati · beam',
    lead: 'Nel modello 1D lo spostamento è u(x,y,z) = Fτ(x,z) uτ(y). Le teorie classiche scelgono pochi termini e li legano tra loro; aggiungendo termini di Taylor la sezione può contrarsi, distorcersi e ingobbarsi. Accendi i termini e guarda la trave.',
    mount(body) {
      const st = { N: 1, coef: null, sel: { a: 2, k: 0 }, color: 'mag', anim: false, preset: 'eb', amp: 1, ys: 1 };
      const reset = (N) => {
        const M = EXP.taylor2(4).length;
        st.coef = [0, 1, 2].map(() => Array.from({ length: M }, () => [0, 0, 0]));
        if (N) st.N = N;
      };
      const monos = EXP.taylor2(4);
      const idx = (ab) => monos.findIndex((m) => m[0] === ab[0] && m[1] === ab[1]);
      const applyPreset = (k) => {
        const p = PRESETS[k];
        reset(p.N);
        p.terms.forEach(([c, ab, c0, c1, c2]) => { st.coef[c][idx(ab)] = [c0, c1, c2]; });
        st.preset = k;
        const first = p.terms[p.terms.length - 1];
        st.sel = { a: first[0], k: idx(first[1]) };
      };
      applyPreset('eb');

      // displacement at a point (x, y, z)
      const disp = (x, y, z, s) => {
        const eta = y / L, xs = x / REF, zs = z / REF;
        const u = [0, 0, 0];
        const M = (st.N + 1) * (st.N + 2) / 2;
        for (let k = 0; k < M; k++) {
          const [a, b] = monos[k];
          const F = Math.pow(xs, a) * Math.pow(zs, b);
          for (let c = 0; c < 3; c++) {
            const q = st.coef[c][k];
            if (q[0] || q[1] || q[2]) u[c] += F * (q[0] + q[1] * eta + q[2] * eta * eta);
          }
        }
        return [u[0] * s, u[1] * s, u[2] * s];
      };

      /* ---------------- 3D */
      const v3 = new SC.View3D('h460');
      v3.view(-0.95, 0.38);
      const legend = SC.legendRamp('|u|', '0', '', 'max', SC.jet);
      v3.wrap.appendChild(legend);
      v3.build = (v) => {
        const s = st.amp * (st.anim ? Math.sin(2.2 * v.time) : 1);
        const ny = 22, nx = 6, nz = 8;
        const P = (x, y, z) => { const u = disp(x, y, z, s); return [x + u[0], y + u[1], z + u[2]]; };
        const val = (x, y, z) => {
          const u = disp(x, y, z, 1);
          return st.color === 'mag' ? Math.hypot(u[0], u[1], u[2]) : u[{ ux: 0, uy: 1, uz: 2 }[st.color]];
        };
        // collect faces: (x(s,t), z(s,t)) on the perimeter + caps
        const faces = [];
        const side = (fx, fz, n) => {
          for (let i = 0; i < n; i++) for (let j = 0; j < ny; j++) {
            const s0 = i / n, s1 = (i + 1) / n, y0 = L * j / ny, y1 = L * (j + 1) / ny;
            faces.push([[fx(s0), y0, fz(s0)], [fx(s1), y0, fz(s1)], [fx(s1), y1, fz(s1)], [fx(s0), y1, fz(s0)]]);
          }
        };
        side((t) => -B / 2 + B * t, () => HH / 2, nx);
        side((t) => B / 2 - B * t, () => -HH / 2, nx);
        side(() => B / 2, (t) => HH / 2 - HH * t, nz);
        side(() => -B / 2, (t) => -HH / 2 + HH * t, nz);
        for (const y of [0, L]) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const x0 = -B / 2 + B * i / nx, x1 = x0 + B / nx, z0 = -HH / 2 + HH * j / nz, z1 = z0 + HH / nz;
          faces.push([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);
        }
        const vals = faces.map((f) => { const c = f.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]); return val(c[0], c[1], c[2]); });
        let vmax = Math.max(...vals.map(Math.abs), 1e-12);
        const signed = st.color !== 'mag';
        faces.forEach((f, i) => {
          const t = vals[i] / vmax;
          const col = signed ? SC.diverging(t) : SC.jet(t);
          v.poly(f.map((p) => P(p[0], p[1], p[2])), col, { stroke: 'rgba(10,15,30,0.35)', lw: 0.6 });
        });
        // undeformed edges
        const e = [[-B / 2, -HH / 2], [B / 2, -HH / 2], [B / 2, HH / 2], [-B / 2, HH / 2]];
        e.forEach((p, i) => {
          const q = e[(i + 1) % 4];
          v.line([p[0], 0, p[1]], [p[0], L, p[1]], 'rgba(139,156,192,0.45)', { dash: [4, 4] });
          v.line([p[0], L, p[1]], [q[0], L, q[1]], 'rgba(139,156,192,0.45)', { dash: [4, 4] });
        });
        v.line([0, -0.3, 0], [0, L + 0.6, 0], 'rgba(250,204,21,0.6)', { dash: [8, 5] });
        // the section shown on the right, highlighted on the beam
        const yc = st.ys * L, ns = 10, ring = [];
        for (let i = 0; i < ns; i++) ring.push([-B / 2 + B * i / ns, -HH / 2]);
        for (let i = 0; i < ns; i++) ring.push([B / 2, -HH / 2 + HH * i / ns]);
        for (let i = 0; i < ns; i++) ring.push([B / 2 - B * i / ns, HH / 2]);
        for (let i = 0; i < ns; i++) ring.push([-B / 2, HH / 2 - HH * i / ns]);
        const rp = ring.map(([x, z]) => P(x, yc, z));
        v.poly(rp, [250, 204, 21], { alpha: st.ys < 0.999 ? 0.28 : 0.12, shade: false });
        rp.forEach((p, i) => v.line(p, rp[(i + 1) % rp.length], '#facc15', { lw: 2.6 }));
        v.text(P(B / 2 + 0.12, yc, HH / 2 + 0.12), 'sezione y = ' + SC.fmt(yc / L, 2) + ' L', '#facc15', { font: '600 12px Inter, system-ui, sans-serif' });
        v.axes([-B / 2 - 0.5, -0.6, -HH / 2], 0.45);
        // clamp hatch
        v.poly([[-B, -0.02, -HH], [B, -0.02, -HH], [B, -0.02, HH], [-B, -0.02, HH]], [70, 80, 110], { alpha: 0.35, shade: false });
        legend.set(st.color === 'mag' ? '|u|' : 'u' + st.color.slice(1), signed ? SC.fmt(-vmax * st.amp, 2) : '0', signed ? '0' : '', SC.fmt(vmax * st.amp, 2));
        legend.querySelector('.bar').style.background = signed
          ? `linear-gradient(90deg, ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => SC.rgb(SC.diverging(-1 + i / 5)) + ' ' + i * 10 + '%').join(',')})`
          : `linear-gradient(90deg, ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => SC.rgb(SC.jet(i / 10)) + ' ' + i * 10 + '%').join(',')})`;
        if (!v._fitted) v.fit([[-B, 0, -HH], [B, L, HH]], 0.9);
      };

      /* ---------------- the cross-section, next to the 3D view */
      const secv = SC.canvas2d('h460', (ctx, W, H) => {
        const s = st.amp, yc = st.ys * L;
        const k = 0.58 * Math.min(W, H - 70) / Math.max(B, HH);
        const cx = W / 2, cy = (H + 40) / 2;
        const T = (x, z) => [cx + k * x, cy - k * z];
        const n = 16;
        // in-plane displacements (u_x, u_z) deform the section, colour = warping u_y
        // the rigid translation of the centroid is removed: only the change of shape and the rotation remain
        const u0 = disp(0, yc, 0, 1);
        let wm = 1e-12, um = 1e-12;
        const g = [];
        for (let i = 0; i <= n; i++) { g.push([]); for (let j = 0; j <= n; j++) { const x = -B / 2 + B * i / n, z = -HH / 2 + HH * j / n; const v = disp(x, yc, z, 1), u = [v[0] - u0[0], v[1] - u0[1], v[2] - u0[2]]; g[i].push([x, z, u]); wm = Math.max(wm, Math.abs(u[1])); um = Math.max(um, Math.hypot(u[0], u[2])); } }
        const D = (q) => T(q[0] + s * q[2][0], q[1] + s * q[2][2]);
        // undeformed section and axes
        ctx.strokeStyle = 'rgba(139,156,192,0.25)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx - k * 0.9, cy); ctx.lineTo(cx + k * 0.9, cy); ctx.moveTo(cx, cy + k * 0.75); ctx.lineTo(cx, cy - k * 0.75); ctx.stroke();
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const c = [g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]];
          const w = c.reduce((a, q) => a + q[2][1] / 4, 0);
          ctx.fillStyle = SC.rgb(SC.diverging(wm > 1e-9 ? w / wm : 0), 0.92);
          ctx.beginPath();
          c.forEach((q, m) => { const p = D(q); m ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
          ctx.closePath(); ctx.fill();
        }
        // deformed grid lines (every 4 cells)
        ctx.strokeStyle = 'rgba(10,15,30,0.45)'; ctx.lineWidth = 0.8;
        for (let i = 0; i <= n; i += 4) { ctx.beginPath(); for (let j = 0; j <= n; j++) { const p = D(g[i][j]); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke(); }
        for (let j = 0; j <= n; j += 4) { ctx.beginPath(); for (let i = 0; i <= n; i++) { const p = D(g[i][j]); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke(); }
        // deformed contour, thick
        const ring = [];
        for (let i = 0; i <= n; i++) ring.push(g[i][0]);
        for (let j = 1; j <= n; j++) ring.push(g[n][j]);
        for (let i = n - 1; i >= 0; i--) ring.push(g[i][n]);
        for (let j = n - 1; j > 0; j--) ring.push(g[0][j]);
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3; ctx.beginPath();
        ring.forEach((q, m) => { const p = D(q); m ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.stroke();
        // undeformed contour
        ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(220,228,245,0.85)'; ctx.lineWidth = 1.4;
        const a = T(-B / 2, HH / 2), b = T(B / 2, -HH / 2);
        ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
        ctx.setLineDash([]);
        // in-plane displacement arrows on a coarse grid
        if (um * s > 1e-6) {
          ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
          for (let i = 0; i <= n; i += 4) for (let j = 0; j <= n; j += 4) {
            const q = g[i][j], p0 = T(q[0], q[1]), p1 = D(q);
            const L2 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
            if (L2 < 4) continue;
            ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
            const an = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
            ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p1[0] - 7 * Math.cos(an - 0.4), p1[1] - 7 * Math.sin(an - 0.4)); ctx.lineTo(p1[0] - 7 * Math.cos(an + 0.4), p1[1] - 7 * Math.sin(an + 0.4)); ctx.closePath(); ctx.fill();
          }
        }
        ctx.font = '600 13px Inter, system-ui, sans-serif'; ctx.fillStyle = '#facc15'; ctx.textAlign = 'left';
        ctx.fillText('Sezione a y = ' + SC.fmt(st.ys, 2) + ' L', 12, 20);
        ctx.font = '12px Inter, system-ui, sans-serif'; ctx.fillStyle = '#8b9cc0';
        ctx.fillText('forma nel piano x-z (uₓ, u_z) · colore = uᵧ fuori piano', 12, 38);
        ctx.fillText('traslazione del baricentro sottratta: ' + (Math.hypot(u0[0], u0[2]) * s > 1e-4 ? `(uₓ, u_z) = (${SC.fmt(u0[0] * s, 2)}, ${SC.fmt(u0[2] * s, 2)})` : 'nulla'), 12, 54);
        ctx.fillStyle = '#f87171'; ctx.fillText('x →', W - 40, H - 12);
        ctx.fillStyle = '#638cff'; ctx.fillText('z ↑', 14, H - 12);
        ctx.fillStyle = '#c9d4ee'; ctx.textAlign = 'right';
        ctx.fillText('max |uᵧ| = ' + (wm < 1e-9 ? '0' : SC.fmt(wm * s, 3)) + '   max |u nel piano| = ' + (um < 1e-9 ? '0' : SC.fmt(um * s, 3)), W - 10, H - 30);
        ctx.textAlign = 'left';
        // warping legend
        const lx = W - 130, ly = 64;
        for (let i = 0; i <= 30; i++) { ctx.fillStyle = SC.rgb(SC.diverging(-1 + i / 15)); ctx.fillRect(lx + 110 * i / 31, ly, 110 / 31 + 1, 7); }
        ctx.fillStyle = '#8b9cc0'; ctx.font = '10.5px JetBrains Mono, monospace'; ctx.fillText('−uᵧ', lx, ly - 4); ctx.textAlign = 'right'; ctx.fillText('+uᵧ', lx + 110, ly - 4); ctx.textAlign = 'left';
      });

      /* ---------------- term chips */
      const chipsBox = h('div'), editBox = h('div'), formula = h('div.formula'), stats = h('div.stats');
      const buildChips = () => {
        const M = (st.N + 1) * (st.N + 2) / 2;
        chipsBox.innerHTML = '';
        const grid = h('div.chipgrid', { style: { gridTemplateColumns: `28px repeat(${M}, minmax(0, 1fr))` } });
        grid.appendChild(h('span'));
        for (let k = 0; k < M; k++) grid.appendChild(h('span.ch', 'F' + SC.sub(k + 1)));
        for (let c = 0; c < 3; c++) {
          grid.appendChild(h('span.rh', { html: 'u<sub>' + COMP[c] + '</sub>' }));
          for (let k = 0; k < M; k++) {
            const q = st.coef[c][k];
            const on = !!(q[0] || q[1] || q[2]);
            const sel = st.sel.a === c && st.sel.k === k;
            const b = h('button.chip' + (on ? '.act.on' : '') + (sel ? '.sel' : ''), { title: 'u_' + COMP[c] + ' · ' + SC.mono(...monos[k]) }, SC.mono(...monos[k]));
            b.addEventListener('click', () => { st.sel = { a: c, k }; buildChips(); buildEdit(); });
            grid.appendChild(b);
          }
        }
        chipsBox.appendChild(grid);
        // formula with the active terms
        const parts = [0, 1, 2].map((c) => {
          const t = [];
          for (let k = 0; k < M; k++) {
            const q = st.coef[c][k], on = q[0] || q[1] || q[2];
            const m = SC.mono(...monos[k]);
            const s = (m === '1' ? '' : m + ' ') + `u<sub>${COMP[c]}${k + 1}</sub>`;
            t.push(on ? `<span class="hl">${s}</span>` : `<span style="opacity:.35">${s}</span>`);
          }
          return `u<sub>${COMP[c]}</sub> = ` + t.join(' + ');
        });
        formula.innerHTML = parts.join('<br>');
        let act = 0; for (let c = 0; c < 3; c++) for (let k = 0; k < M; k++) { const q = st.coef[c][k]; if (q[0] || q[1] || q[2]) act++; }
        stats.innerHTML = '';
        stats.appendChild(SC.stat(M, 'termini Fτ (TE' + st.N + ')'));
        stats.appendChild(SC.stat(3 * M, 'incognite per sezione'));
        stats.appendChild(SC.stat(act, 'termini accesi'));
      };
      const buildEdit = () => {
        editBox.innerHTML = '';
        const { a, k } = st.sel;
        const q = st.coef[a][k];
        editBox.appendChild(h('div.mtitle', 'Termine selezionato: u' + COMP[a] + ' · ' + SC.mono(...monos[k]) + '  (F' + SC.sub(k + 1) + ')'));
        editBox.appendChild(h('p.small.muted', 'Ampiezza generalizzata lungo l’asse: u(η) = c₀ + c₁ η + c₂ η², con η = y/L'));
        ['c₀ (costante)', 'c₁ (lineare)', 'c₂ (quadratico)'].forEach((lab, m) => {
          editBox.appendChild(SC.sliderRow(lab, -0.6, 0.6, 0.005, q[m], (v) => { q[m] = v; st.preset = null; buildChips(); refresh(); }));
        });
      };
      const refresh = () => { v3.request(); secv.redraw(); };

      const presetSel = SC.select([{ v: '', t: '— scegli un caso —' }].concat(Object.keys(PRESETS).map((k) => ({ v: k, t: PRESETS[k].t }))), 'eb', (v) => {
        if (!v) return; applyPreset(v); nSeg.setValue(st.N); presetNote.textContent = PRESETS[v].d; buildChips(); buildEdit(); refresh();
      });
      const presetNote = h('div.note', PRESETS.eb.d);
      const nSeg = SC.seg([1, 2, 3, 4].map((v) => ({ v, t: 'TE' + v })), st.N, (v) => {
        st.N = v;
        const M = (v + 1) * (v + 2) / 2;
        for (let c = 0; c < 3; c++) for (let k = M; k < monos.length; k++) st.coef[c][k] = [0, 0, 0];
        if (st.sel.k >= M) st.sel = { a: 2, k: 0 };
        buildChips(); buildEdit(); refresh();
      });
      const ctrl = h('div.card',
        h('h3', 'Casi notevoli'), SC.control('Caso', presetSel), presetNote,
        h('h3', { style: { marginTop: '12px' } }, 'Espansione'),
        SC.control('Ordine di Taylor N', nSeg),
        editBox,
        h('div.row', h('button.btn', { onclick: () => { reset(); st.preset = null; buildChips(); buildEdit(); refresh(); } }, 'Azzera tutti i termini')),
        h('h3', { style: { marginTop: '14px' } }, 'Visualizzazione'),
        SC.control('Colore', SC.seg([{ v: 'mag', t: '|u|' }, { v: 'ux', t: 'uₓ' }, { v: 'uy', t: 'uᵧ' }, { v: 'uz', t: 'u_z' }], st.color, (v) => { st.color = v; refresh(); })),
        SC.sliderRow('Amplificazione', 0, 2, 0.02, st.amp, (v) => { st.amp = v; refresh(); }),
        SC.sliderRow('Posizione della sezione y/L', 0, 1, 0.01, st.ys, (v) => { st.ys = v; refresh(); }),
        SC.checkbox('Anima (oscillazione)', false, (on) => { st.anim = on; if (on) v3.startAnimation(); else v3.stopAnimation(); }));

      body.appendChild(h('div.grid.tr-top',
        h('div.card', h('h3', 'Trave a mensola: campo di spostamento', h('span.slidetag', 'slide 18-21')), v3.wrap),
        h('div.card.sec-hl', h('h3', 'La sezione deformata', h('span.slidetag', 'Fτ(x, z)')), secv)));
      body.appendChild(h('div.grid.stage', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'Termini dell’espansione Fτ(x, z) — clicca per modificarne l’ampiezza'), chipsBox, formula, stats),
        ctrl));
      body.appendChild(h('div', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'I modelli classici come casi particolari di TE1'),
          h('table.t',
            h('tr', h('th', 'Modello'), h('th', 'Campo di spostamento'), h('th', 'Incognite')),
            h('tr', h('td', 'Eulero-Bernoulli'), h('td', { html: 'u<sub>x</sub>=u<sub>x1</sub>, u<sub>z</sub>=u<sub>z1</sub>, u<sub>y</sub>=u<sub>y1</sub> − x u<sub>x1,y</sub> − z u<sub>z1,y</sub>' }), h('td', '3 (+ torsione)')),
            h('tr', h('td', 'Timoshenko'), h('td', { html: 'u<sub>y</sub>=u<sub>y1</sub> + x φ<sub>z</sub> + z φ<sub>x</sub> (rotazioni indipendenti)' }), h('td', '5')),
            h('tr', h('td', 'TE1 (N = 1)'), h('td', { html: 'u = u<sub>1</sub> + x u<sub>2</sub> + z u<sub>3</sub> per u<sub>x</sub>, u<sub>y</sub>, u<sub>z</sub>' }), h('td', '9')),
            h('tr', h('td', 'TE2 (N = 2)'), h('td', { html: '+ x², xz, z²: distorsione e ingobbamento' }), h('td', '18')),
            h('tr', h('td', 'TE N'), h('td', 'tutti i monomi xᵃzᵇ con a + b ≤ N'), h('td', '3(N+1)(N+2)/2'))),
          h('p.small.muted', 'Nella CUF la scelta del modello si riduce alla scelta di N: lo stesso codice genera EB (con penalità), Timoshenko, TE1, TE2, …'))));
      buildChips(); buildEdit(); refresh();
      return () => v3.stopAnimation();
    },
  });
})(window.SC);
