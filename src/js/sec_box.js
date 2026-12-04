/* Dashboard: thin-walled box beam, the application of the lecture (static and
   free-vibration analysis). A real CUF 1D finite element solution: Taylor
   expansions of order N on the cross-section, B2/B3/B4 elements along the axis. */
'use strict';

(function (SC) {
  const h = SC.h, BEAM = SC.BEAM;

  SC.sections.push({
    id: 'box', title: 'Trave in parete sottile', sub: 'Solutore CUF 1D: analisi statica e modale',
    kicker: 'Applicazioni · analisi statica e dinamica',
    lead: 'La trave a cassone della lezione (L = 10 m, sezione 1 × 0.2 m, parete 3 mm, alluminio) caricata all’estremo libero. Il modello di Eulero-Bernoulli dà u_z = PL³/3EI = 0.0738 m; il modello CUF con espansione TE di ordine N vede anche torsione, distorsione della sezione e modi locali delle pareti.',
    mount(body) {
      const st = {
        mode: 'static', type: 'box', b: 1, hh: 0.2, t: 0.003, L: 10, F: 1000, pos: 'corner',
        N: 3, nn: 4, ne: 10, amp: 1, rigid: true, modeSel: 0, ysec: 1,
      };
      const mat = SC.MAT.lib.al;
      let R = null, busy = false, pending = null;
      const history = new Map();

      const sec = () => ({ type: st.type, b: st.b, h: st.hh, t: st.t });
      const loadPt = () => {
        const z = st.hh / 2;
        if (st.pos === 'corner') return { x: st.b / 2, z };
        if (st.pos === 'top') return { x: 0, z };
        return { x: 0, z: 0 };
      };
      // section outline: mid-line of the walls (box) or outer contour (solid)
      const outline = () => {
        const s = st.type === 'box' ? 0.5 * st.t : 0;
        const bx = st.b / 2 - s, hz = st.hh / 2 - s;
        const pts = [];
        const nb = 16, nh = Math.max(3, Math.round(16 * st.hh / st.b));
        const edge = (a, b, n) => { for (let i = 0; i < n; i++) pts.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
        edge([-bx, hz], [bx, hz], nb); edge([bx, hz], [bx, -hz], nh); edge([bx, -hz], [-bx, -hz], nb); edge([-bx, -hz], [-bx, hz], nh);
        return pts;
      };

      /* ---------------- solve */
      const status = h('span.pill', 'pronto');
      const run = () => {
        if (busy) { pending = true; return; }
        busy = true; status.textContent = 'calcolo…'; card3d.classList.add('busy');
        setTimeout(() => {
          try {
            const P = loadPt();
            const t0 = performance.now();
            R = BEAM.solve({ L: st.L, sec: sec(), mat, N: st.N, ne: st.ne, nn: st.nn, load: { F: st.F, x: P.x, z: P.z }, modes: st.mode === 'modal' ? 8 : 0 });
            R.time = performance.now() - t0;
            R.P = P;
            const tip = R.disp(R.u, P.x, st.L, P.z);
            const tipC = R.disp(R.u, 0, st.L, 0);
            const props = BEAM.props(sec());
            R.EB = st.F * st.L ** 3 / (3 * mat.E * props.Ix);
            R.tip = tip; R.tipC = tipC; R.props = props;
            const key = `${st.type}|${st.pos}|N${st.N}|B${st.nn}x${st.ne}|${st.b}|${st.hh}|${st.t}|${st.L}`;
            const prev = history.get(key) || {};
            history.set(key, Object.assign(prev, { N: st.N, el: `${st.ne} B${st.nn}`, ndof: R.ndof, uz: tip[2], uzc: tipC[2], eb: R.EB, freq: R.freq || prev.freq, pos: st.pos, type: st.type }));
            status.textContent = `${R.ndof} DOF · ${R.time.toFixed(0)} ms`;
          } catch (e) {
            status.textContent = 'errore: ' + e.message; R = null;
          }
          busy = false; card3d.classList.remove('busy');
          v3._fitted = null; refresh();
          if (pending) { pending = false; run(); }
        }, 20);
      };

      // vector shown: static displacement or the selected mode
      const shown = () => {
        if (!R) return null;
        if (st.mode === 'modal' && R.modes) return R.modes[Math.min(st.modeSel, R.modes.length - 1)];
        return R.u;
      };

      /* ---------------- 3D */
      const v3 = new SC.View3D('h460');
      v3.view(-0.55, 0.42);
      const legend = SC.legendRamp('|u|', '0', '', 'max', SC.jet);
      v3.wrap.appendChild(legend);
      v3.wrap.appendChild(h('div.overlay', h('span'), status));
      v3.build = (v) => {
        const q = shown();
        if (!q) return;
        const ol = outline(), ny = 28;
        const ys = Array.from({ length: ny + 1 }, (_, j) => st.L * j / ny);
        // displacement field on the grid
        const U = ys.map((y) => ol.map(([x, z]) => R.disp(q, x, y, z)));
        let umax = 1e-30;
        U.forEach((row) => row.forEach((u) => { umax = Math.max(umax, Math.hypot(u[0], u[1], u[2])); }));
        const osc = st.mode === 'modal' ? Math.sin(2 * Math.PI * 0.6 * v.time) : 1;
        const s = 0.08 * st.L * st.amp / umax * osc;
        const P = (j, k) => { const [x, z] = ol[k], u = U[j][k]; return [x + s * u[0], ys[j] + s * u[1], z + s * u[2]]; };
        const n = ol.length;
        for (let j = 0; j < ny; j++) for (let k = 0; k < n; k++) {
          const k2 = (k + 1) % n;
          const m = (Math.hypot(...U[j][k]) + Math.hypot(...U[j + 1][k]) + Math.hypot(...U[j][k2]) + Math.hypot(...U[j + 1][k2])) / (4 * umax);
          v.poly([P(j, k), P(j, k2), P(j + 1, k2), P(j + 1, k)], SC.jet(m), { stroke: 'rgba(10,15,30,0.35)', lw: 0.5 });
        }
        // end caps for the solid section
        if (st.type === 'rect') {
          [0, ny].forEach((j) => v.poly(ol.map((_, k) => P(j, k)), SC.jet(j ? 1 : 0), { alpha: 0.9 }));
        }
        // undeformed outline at the tip and at the root, axis
        [0, ny].forEach((j) => v.polyline([...ol, ol[0]].map(([x, z]) => [x, ys[j], z]), 'rgba(139,156,192,0.5)', { dash: [4, 4] }));
        v.line([0, -0.5, 0], [0, st.L * 1.04, 0], 'rgba(250,204,21,0.4)', { dash: [8, 5] });
        // load
        if (st.mode === 'static') {
          const p = R.P, top = [p.x, st.L, p.z];
          const u = R.disp(q, p.x, st.L, p.z);
          const a = [top[0] + s * u[0], top[1] + s * u[1], top[2] + s * u[2]];
          v.arrow([a[0], a[1], a[2] - 0.12 * st.L * 0.25 - 0.9], a, '#f59e42', { lw: 3, head: 0.25 });
          v.text([a[0], a[1], a[2] - 1.1], 'F = ' + st.F + ' N', '#f59e42', { font: '600 12px Inter' });
        }
        // clamp
        const cb = Math.max(st.b, st.hh) * 0.8;
        v.poly([[-cb, -0.02, -cb], [cb, -0.02, -cb], [cb, -0.02, cb], [-cb, -0.02, cb]], [80, 90, 120], { alpha: 0.35, shade: false });
        v.axes([-st.b / 2 - 0.6, -0.4, -st.hh / 2], 0.5);
        legend.set(st.mode === 'modal' ? '|u| modo ' + (st.modeSel + 1) + ' (normalizzato)' : '|u| [m]', '0', '', st.mode === 'modal' ? '1' : SC.fmtE(umax, 2));
        if (!v._fitted) v.fit([[-st.b / 2, 0, -st.hh / 2 - 1.2], [st.b / 2, st.L, st.hh / 2 + 0.3]], 0.78);
      };

      /* ---------------- plots */
      const pAx = new SC.Plot2D('h280');
      const secv = SC.canvas2d('h280', (ctx, W, H) => {
        const q = shown();
        if (!q) return;
        const y = st.L * st.ysec;
        const ol = outline();
        const U = ol.map(([x, z]) => R.disp(q, x, y, z));
        // rigid in-plane motion (translation + rotation about y) by least squares
        let tx = 0, tz = 0, rot = 0;
        if (st.rigid) {
          U.forEach((u) => { tx += u[0] / U.length; tz += u[2] / U.length; });
          let num = 0, den = 0;
          ol.forEach(([x, z], k) => { num += x * (U[k][2] - tz) - z * (U[k][0] - tx); den += x * x + z * z; });
          rot = num / den;
        }
        const D = ol.map(([x, z], k) => [U[k][0] - tx + rot * z, U[k][2] - tz - rot * x]);
        let dmax = 1e-30; D.forEach((d) => { dmax = Math.max(dmax, Math.hypot(d[0], d[1])); });
        const sc = Math.min((W - 60) / (st.b * 1.25), (H - 70) / (st.hh * 1.6 + 0.2 * st.b));
        const cx = W / 2, cy = H / 2 + 10;
        const amp = 0.12 * st.b / dmax * st.amp;
        const T = (x, z) => [cx + sc * x, cy - sc * z];
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(200,210,235,0.6)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); [...ol, ol[0]].forEach(([x, z], k) => { const p = T(x, z); k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = 3;
        for (let k = 0; k < ol.length; k++) {
          const k2 = (k + 1) % ol.length;
          const m = (Math.hypot(...D[k]) + Math.hypot(...D[k2])) / (2 * dmax);
          ctx.strokeStyle = SC.rgb(SC.jet(m));
          const a = T(ol[k][0] + amp * D[k][0], ol[k][1] + amp * D[k][1]), b = T(ol[k2][0] + amp * D[k2][0], ol[k2][1] + amp * D[k2][1]);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        }
        ctx.fillStyle = '#c9d4ee'; ctx.font = '12px Inter';
        ctx.fillText(`Sezione in y = ${SC.fmt(y, 2)} m · ${st.rigid ? 'moto rigido nel piano rimosso: resta la distorsione' : 'spostamento nel piano completo'}`, 10, 18);
        ctx.fillStyle = '#8b9cc0';
        ctx.fillText(`max distorsione = ${SC.fmtE(dmax, 2)} ${st.mode === 'modal' ? '(norm.)' : 'm'}`, 10, 36);
        const umax = Math.max(...U.map((u) => Math.hypot(u[0], u[1], u[2])), 1e-30);
        if (st.rigid && st.N <= 1) {
          ctx.fillStyle = '#facc15'; ctx.fillText('Con TE1 la sezione è (quasi) rigida nel proprio piano: nessuna distorsione.', 10, H - 12);
        } else if (st.rigid && dmax < 1e-3 * umax) {
          ctx.fillStyle = '#facc15'; ctx.fillText(`Distorsione trascurabile (${SC.fmtE(dmax / umax, 1)} dello spostamento): qui è solo amplificata.`, 10, H - 12);
        }
      });
      const plotAxis = () => {
        if (!R) return;
        if (st.mode !== 'static') {
          const q = shown(); if (!q) return;
          const n = 50, ux = [], uz = [], tw = [], hb = st.b / 2;
          for (let i = 0; i <= n; i++) {
            const y = st.L * i / n, c = R.disp(q, 0, y, 0), r = R.disp(q, hb, y, 0), l = R.disp(q, -hb, y, 0);
            ux.push([y, c[0]]); uz.push([y, c[2]]); tw.push([y, (r[2] - l[2]) / 2]);
          }
          const m = Math.max(1e-30, ...[...ux, ...uz, ...tw].map((p) => Math.abs(p[1])));
          const nrm = (a) => a.map(([y, v]) => [y, v / m]);
          pAx.set({ title: 'Forma modale lungo l’asse (normalizzata)', xlabel: 'y [m]', ylabel: 'ampiezza',
            series: [{ name: 'u_x asse', pts: nrm(ux), color: '#9db6ff', lw: 2 },
              { name: 'u_z asse', pts: nrm(uz), color: '#34d399', lw: 2 },
              { name: 'torsione θ·b/2', pts: nrm(tw), color: '#f59e42', lw: 2, dash: [6, 4] }],
            vlines: [{ x: st.L * st.ysec, color: 'rgba(250,204,21,0.6)' }] });
          return;
        }
        const n = 50, P = R.P, EI = mat.E * R.props.Ix;
        const eb = [], cuf = [], cufc = [];
        for (let i = 0; i <= n; i++) {
          const y = st.L * i / n;
          eb.push([y, st.F * y * y * (3 * st.L - y) / (6 * EI)]);
          cuf.push([y, R.disp(R.u, P.x, y, P.z)[2]]);
          cufc.push([y, R.disp(R.u, 0, y, 0)[2]]);
        }
        pAx.set({ title: 'Freccia u_z lungo l’asse [m]', xlabel: 'y [m]', ylabel: 'u_z [m]',
          series: [{ name: 'Eulero-Bernoulli', pts: eb, color: '#9db6ff', dash: [6, 4] },
            { name: `CUF TE${st.N} (punto di carico)`, pts: cuf, color: '#f59e42', lw: 2.6 },
            { name: `CUF TE${st.N} (asse)`, pts: cufc, color: '#34d399', lw: 1.8 }],
          vlines: [{ x: st.L * st.ysec, color: 'rgba(250,204,21,0.6)' }] });
      };

      /* ---------------- results */
      const stats = h('div.stats.s4'), table = h('div'), freqBox = h('div');
      const results = () => {
        stats.innerHTML = '';
        if (!R) return;
        const err = (R.tip[2] / R.EB - 1) * 100;
        stats.appendChild(SC.stat(SC.fmt(R.EB, 4), 'u_z EB = PL³/3EI [m]', '#9db6ff'));
        stats.appendChild(SC.stat(SC.fmt(R.tip[2], 4), `u_z CUF TE${st.N} [m]`, '#f59e42'));
        stats.appendChild(SC.stat((err >= 0 ? '+' : '') + err.toFixed(1) + ' %', 'differenza rispetto a EB'));
        stats.appendChild(SC.stat(R.ndof, 'DOF del modello'));
        // modes
        freqBox.innerHTML = '';
        if (R.freq) {
          const seg = SC.seg(R.freq.map((f, k) => ({ v: k, t: `${k + 1}: ${f.toFixed(2)} Hz` })), st.modeSel, (v) => { st.modeSel = v; refresh(); });
          freqBox.appendChild(SC.control('Modo visualizzato', seg));
        }
        // convergence table
        table.innerHTML = '';
        const rows = [...history.values()].filter((r) => r.type === st.type && r.pos === st.pos).sort((a, b) => a.ndof - b.ndof);
        const tb = h('table.t', h('tr', h('th', 'Modello'), h('th', 'Elementi'), h('th', 'DOF'), h('th', 'u_z carico [m]'), h('th', 'u_z asse [m]'), h('th', 'Δ vs EB'), h('th', 'f₁ [Hz]'), h('th', 'f₂'), h('th', 'f₃'), h('th', 'f₄')));
        rows.forEach((r) => {
          const cur = r.N === st.N && r.el === `${st.ne} B${st.nn}` && r.ndof === R.ndof;
          tb.appendChild(h('tr' + (cur ? '.hl' : ''), h('td', 'TE' + r.N), h('td', r.el), h('td.mono', String(r.ndof)), h('td.mono', r.uz.toFixed(5)), h('td.mono', r.uzc.toFixed(5)),
            h('td.mono', ((r.uz / r.eb - 1) * 100).toFixed(1) + '%'), ...[0, 1, 2, 3].map((k) => h('td.mono', r.freq ? r.freq[k].toFixed(2) : '–'))));
        });
        table.appendChild(tb);
        table.appendChild(h('p.small.muted', `EB: u_z = ${R.EB.toFixed(5)} m, I = ${SC.fmtE(R.props.Ix, 4)} m⁴. Le frequenze compaiono dopo un’analisi modale con lo stesso modello.`));
      };
      const refresh = () => {
        if (st.mode === 'modal') v3.startAnimation(); else v3.stopAnimation();
        v3.request(); secv.redraw(); plotAxis(); results();
      };

      /* ---------------- controls */
      const S = (lab, min, max, step, key, fmt) => SC.sliderRow(lab, min, max, step, st[key], (v) => { st[key] = v; schedule(); }, fmt);
      let to = null;
      const schedule = () => { clearTimeout(to); to = setTimeout(run, 180); };
      const ctrl = h('div.card',
        h('h3', 'Analisi'),
        SC.control('Tipo', SC.seg([{ v: 'static', t: 'Statica' }, { v: 'modal', t: 'Modale (vibrazioni libere)' }], st.mode, (v) => { st.mode = v; st.modeSel = 0; run(); })),
        freqBox,
        h('h3', { style: { marginTop: '12px' } }, 'Modello CUF'),
        SC.control('Espansione sulla sezione', SC.seg([1, 2, 3, 4, 5, 6].map((v) => ({ v, t: 'TE' + v })), st.N, (v) => { st.N = v; run(); })),
        SC.control('Elemento lungo l’asse', SC.seg([2, 3, 4].map((v) => ({ v, t: 'B' + v })), st.nn, (v) => { st.nn = v; run(); })),
        S('Numero di elementi', 1, 30, 1, 'ne'),
        h('h3', { style: { marginTop: '12px' } }, 'Geometria e carico'),
        SC.control('Sezione', SC.seg([{ v: 'box', t: 'Cassone sottile' }, { v: 'rect', t: 'Rettangolare piena' }], st.type, (v) => { st.type = v; run(); })),
        S('Lunghezza L [m]', 1, 20, 0.5, 'L'),
        S('Larghezza b [m]', 0.1, 2, 0.05, 'b'),
        S('Altezza h [m]', 0.05, 1, 0.01, 'hh'),
        SC.sliderRow('Spessore parete t [mm]', 1, 50, 0.5, st.t * 1000, (v) => { st.t = v / 1000; schedule(); }),
        SC.control('Punto di applicazione di F', SC.seg([{ v: 'corner', t: 'Spigolo' }, { v: 'top', t: 'Centro parete sup.' }, { v: 'center', t: 'Baricentro' }], st.pos, (v) => { st.pos = v; run(); })),
        h('h3', { style: { marginTop: '12px' } }, 'Visualizzazione'),
        SC.sliderRow('Amplificazione', 0.1, 3, 0.05, st.amp, (v) => { st.amp = v; v3.request(); secv.redraw(); }),
        SC.sliderRow('Posizione della sezione y/L', 0, 1, 0.01, st.ysec, (v) => { st.ysec = v; secv.redraw(); plotAxis(); }),
        SC.checkbox('Rimuovi il moto rigido della sezione', st.rigid, (v) => { st.rigid = v; secv.redraw(); }));
      const card3d = h('div.card', h('h3', 'Trave a mensola: deformata', h('span.slidetag', 'slide 46-47')), v3.wrap);
      body.appendChild(h('div.grid.stage',
        h('div', card3d,
          h('div.card', { style: { marginTop: '12px' } }, stats),
          h('div.plots.p2', { style: { marginTop: '12px' } }, pAx.wrap, secv)),
        ctrl));
      body.appendChild(h('div.card', { style: { marginTop: '16px' } }, h('h3', 'Tabella di convergenza (si riempie a ogni calcolo)'), table,
        h('div.row', { style: { marginTop: '8px' } }, h('button.btn', { onclick: () => { history.clear(); results(); } }, 'Svuota tabella'), h('span'))));
      body.appendChild(h('div.grid.two', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'Cosa osservare'),
          h('ul.small',
            h('li', { html: '<b>Carico al baricentro</b>: TE1 coincide con EB (0.0738 m). La flessione pura è descritta bene anche dalla teoria classica.' }),
            h('li', { html: '<b>Carico sullo spigolo</b>: nasce la torsione. TE1 la vede come rotazione rigida; da TE2/TE3 in su compaiono la distorsione della sezione e la deformazione locale delle pareti sottili, e lo spostamento del punto di carico cresce.' }),
            h('li', { html: 'Nell’<b>analisi modale</b> le prime frequenze flessionali sono quasi uguali per tutti i modelli; i modi torsionali e di distorsione delle pareti («modi a guscio») compaiono e si abbassano solo con N elevato.' }),
            h('li', { html: 'Non serve rifare la mesh: si cambia solo N. È il «raffinamento della teoria» invece che della mesh.' }))),
        h('div.card', h('h3', 'Il modello'),
          h('div.formula', { html: 'u(x,y,z) = F<sub>τ</sub>(x,z) N<sub>i</sub>(y) u<sub>τi</sub> &nbsp;&nbsp; F<sub>τ</sub> = x<sup>a</sup>z<sup>b</sup>, a+b ≤ N' }),
          h('div.formula', { html: 'statica: K q = f &nbsp;&nbsp; modale: (K − ω² M) q = 0' }),
          h('p.small.muted', 'Integrali di sezione esatti sui rettangoli (cassone = esterno − interno), quadratura di Gauss lungo l’asse, incastro in y = 0. Con TE1 si applica la correzione del Poisson locking (ν = 0 nei termini normali). Gli autovalori sono calcolati per iterazione di sottospazio.'))));
      run();
      return () => { v3.stopAnimation(); clearTimeout(to); };
    },
  });
})(window.SC);
