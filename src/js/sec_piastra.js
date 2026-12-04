/* Dashboard: plate kinematics. A strip of plate in cylindrical bending seen
   from the side: how the normals to the mid-surface move in Kirchhoff (CLT),
   Mindlin (FSDT), thickness stretching (TE2), third order (TE3) and zig-zag models. */
'use strict';

(function (SC) {
  const h = SC.h;
  const TH = {
    clt: { t: 'Kirchhoff (CLT)', c: '#9db6ff', hyp: [1, 1, 1], f: 'u = u₀ − z w₀,ₓ    w = w₀' },
    fsdt: { t: 'Mindlin (FSDT)', c: '#f59e42', hyp: [1, 1, 0], f: 'u = u₀ + z φₓ    w = w₀' },
    te2: { t: 'TE2 (stretching)', c: '#facc15', hyp: [0, 1, 0], f: 'u = u₀ + z u₁ + z² u₂    w = w₀ + z w₁ + z² w₂' },
    te3: { t: 'TE3 (terzo ordine)', c: '#34d399', hyp: [1, 0, 0], f: 'u = u₀ + z u₁ + z² u₂ + z³ u₃    w = w₀' },
    zz: { t: 'Zig-zag (anteprima lez. 2)', c: '#f87171', hyp: [1, 0, 0], f: 'u = u₀ + z u₁ + (−1)ᵏ ζₖ u_Z    w = w₀' },
  };

  SC.sections.push({
    id: 'piastra', title: 'Cinematica della piastra', sub: 'Le normali al piano medio: rigide, ruotate, curve, a zig-zag',
    kicker: 'Modelli cinematici avanzati · plate',
    lead: 'Le teorie di piastra si distinguono per come trattano la normale al piano medio: Kirchhoff la vuole rigida, retta e perpendicolare; Mindlin la lascia ruotare; i modelli di ordine superiore la lasciano incurvare e allungare. Il prezzo delle ipotesi classiche si vede sulle deformazioni a taglio γxz.',
    mount(body) {
      const st = { th: 'fsdt', ha: 0.15, W: 0.08, g: 0.6, s: 0.5, cmp: new Set(['clt', 'fsdt', 'te3']) };
      const a = 1;
      // displacement of theory k at (x, z), h = plate thickness; returns [u, w]
      const field = (k, x, z) => {
        const hh = st.ha * a, W = st.W * a;
        const kx = Math.PI / a;
        const w = W * Math.sin(kx * x), wx = W * kx * Math.cos(kx * x);
        const gam = st.g * wx;                                   // shear angle, proportional to w,x
        const phi = -wx + gam;
        switch (k) {
          case 'clt': return [-z * wx, w];
          case 'fsdt': return [z * phi, w];
          case 'te2': return [z * phi, w + st.s * 2.2 * W * (z * z / (hh * hh) - 1 / 12) * Math.sin(kx * x)];
          case 'te3': return [z * (-wx) + 1.5 * gam * (z - 4 * z * z * z / (3 * hh * hh)), w];
          case 'zz': {
            const zk = [-hh / 2, -hh / 6, hh / 6, hh / 2];
            let lay = z < zk[1] ? 0 : z < zk[2] ? 1 : 2;
            const zc = (zk[lay] + zk[lay + 1]) / 2, t = zk[lay + 1] - zk[lay];
            const zeta = 2 * (z - zc) / t;
            const ZZ = (lay % 2 ? -1 : 1) * zeta;
            return [z * phi + st.s * 0.25 * hh * wx * ZZ * 3, w];
          }
          default: return [0, w];
        }
      };
      // transverse shear strain gamma_xz = du/dz + dw/dx (numerical)
      const gamma = (k, x, z) => {
        const d = 1e-5 * a;
        const du = (field(k, x, z + d)[0] - field(k, x, z - d)[0]) / (2 * d);
        const dw = (field(k, x + d, z)[1] - field(k, x - d, z)[1]) / (2 * d);
        return du + dw;
      };

      /* ---------------- side view */
      const side = SC.canvas2d('h360', (ctx, Wd, Hd) => {
        const hh = st.ha * a;
        const sx = (Wd - 90) / a, ox = 45, oy = Hd / 2 + 20;
        const T = (x, z) => [ox + sx * x, oy - sx * z];
        const k = st.th;
        const zs = [-hh / 2, -hh / 6, 0, hh / 6, hh / 2];
        // undeformed
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(139,156,192,0.5)'; ctx.lineWidth = 1;
        const p0 = T(0, hh / 2), p1 = T(a, -hh / 2);
        ctx.strokeRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
        ctx.setLineDash([]);
        // deformed body
        const nx = 60;
        const P = (x, z) => { const [u, w] = field(k, x, z); return T(x + u, z + w); };
        ctx.beginPath();
        for (let i = 0; i <= nx; i++) { const p = P(a * i / nx, hh / 2); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
        for (let i = nx; i >= 0; i--) { const p = P(a * i / nx, -hh / 2); ctx.lineTo(p[0], p[1]); }
        ctx.closePath(); ctx.fillStyle = 'rgba(99,140,255,0.16)'; ctx.fill();
        // layer lines
        zs.forEach((z, i) => {
          ctx.beginPath();
          for (let j = 0; j <= nx; j++) { const p = P(a * j / nx, z); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
          ctx.strokeStyle = i === 2 ? '#facc15' : (i === 0 || i === 4 ? '#9db6ff' : 'rgba(157,182,255,0.45)');
          ctx.lineWidth = i === 2 ? 1.6 : 1.2;
          if (i === 2) ctx.setLineDash([7, 5]);
          ctx.stroke(); ctx.setLineDash([]);
        });
        // normals
        const nn = 9;
        for (let i = 0; i <= nn; i++) {
          const x = a * i / nn;
          ctx.beginPath();
          for (let j = 0; j <= 24; j++) { const z = -hh / 2 + hh * j / 24; const p = P(x, z); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
          ctx.strokeStyle = TH[k].c; ctx.lineWidth = 2.2; ctx.stroke();
          // reference: the perpendicular to the deformed mid-surface
          const [u0, w0] = field(k, x, 0);
          const d = 1e-4;
          const wx = (field(k, x + d, 0)[1] - field(k, x - d, 0)[1]) / (2 * d);
          const n = [-wx, 1], L = Math.hypot(n[0], n[1]);
          const c = T(x + u0, w0);
          ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(c[0] - n[0] / L * sx * hh / 2, c[1] + n[1] / L * sx * hh / 2);
          ctx.lineTo(c[0] + n[0] / L * sx * hh / 2, c[1] - n[1] / L * sx * hh / 2);
          ctx.stroke(); ctx.setLineDash([]);
        }
        // supports
        ctx.fillStyle = '#8b9cc0';
        [0, a].forEach((x) => { const p = T(x, -hh / 2); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - 9, p[1] + 14); ctx.lineTo(p[0] + 9, p[1] + 14); ctx.closePath(); ctx.fill(); });
        ctx.font = '12px Inter'; ctx.fillStyle = '#8b9cc0';
        ctx.fillText('linea tratteggiata bianca: perpendicolare al piano medio deformato · colorata: normale secondo il modello', 12, 18);
        ctx.fillStyle = TH[k].c; ctx.font = '600 13px Inter';
        ctx.fillText(TH[k].t, 12, 38);
        ctx.font = '13px Cambria Math, Times New Roman, serif'; ctx.fillStyle = '#c9d4ee';
        ctx.fillText(TH[k].f, 12, Hd - 12);
      });

      /* ---------------- profiles at x = 0 (maximum rotation and shear) */
      const pu = new SC.Plot2D('h280'), pg = new SC.Plot2D('h280'), pw = new SC.Plot2D('h280');
      const profiles = () => {
        const hh = st.ha * a, n = 60, xs = 0.0;
        const keys = [...new Set([st.th, ...st.cmp])];
        const ser = (fn) => keys.map((k) => ({ name: TH[k].t, color: TH[k].c, lw: k === st.th ? 3 : 1.6, dash: k === st.th ? null : [6, 4],
          pts: Array.from({ length: n + 1 }, (_, i) => { const z = -hh / 2 + hh * i / n; return [fn(k, z), z / hh]; }) }));
        const bands = [{ y0: -0.5, y1: -1 / 6, color: 'rgba(99,140,255,0.10)' }, { y0: -1 / 6, y1: 1 / 6, color: 'rgba(52,211,153,0.07)' }, { y0: 1 / 6, y1: 0.5, color: 'rgba(99,140,255,0.10)' }];
        pu.set({ title: 'u(z) in x = 0', xlabel: 'u / (W)', ylabel: 'z / h', bands, ylim: [-0.5, 0.5], legend: false,
          series: ser((k, z) => field(k, xs, z)[0] / (st.W * a)) });
        const sh = ser((k, z) => gamma(k, xs, z) / (st.W * Math.PI));
        const ex = { name: 'esatto', color: '#ffffff', dash: [2, 3], lw: 1.4,
          pts: Array.from({ length: n + 1 }, (_, i) => { const zz = -0.5 + i / n; return [1.5 * st.g * (1 - 4 * zz * zz), zz]; }) };
        pg.set({ title: 'γxz(z) in x = 0', xlabel: 'γxz / (πW/a)', ylabel: 'z / h', bands, ylim: [-0.5, 0.5], legendPos: 'right', series: [...sh, ex] });
        pw.set({ title: 'w(z) in x = a/2 (stretching)', xlabel: 'w / W', ylabel: 'z / h', bands, ylim: [-0.5, 0.5], legend: false,
          series: ser((k, z) => field(k, a / 2, z)[1] / (st.W * a)) });
      };

      /* ---------------- hypotheses table */
      const hyp = h('table.t.hyp');
      const buildHyp = () => {
        hyp.innerHTML = '';
        hyp.appendChild(h('tr', h('th', 'Ipotesi sulla normale'), ...Object.keys(TH).map((k) => h('th', { style: { color: TH[k].c } }, TH[k].t.split(' ')[0]))));
        ['1. indeformabile (εzz = 0)', '2. resta retta', '3. resta perpendicolare al piano medio'].forEach((lab, i) => {
          hyp.appendChild(h('tr', h('td', lab), ...Object.keys(TH).map((k) => h('td.' + (TH[k].hyp[i] ? 'ok' : 'no'), TH[k].hyp[i] ? '✓' : '✗'))));
        });
      };

      const refresh = () => { side.redraw(); profiles(); };
      const ctrl = h('div.card',
        h('h3', 'Modello'),
        SC.control('Teoria visualizzata', SC.seg(Object.keys(TH).map((k) => ({ v: k, t: TH[k].t.split(' ')[0] })), st.th, (v) => { st.th = v; refresh(); })),
        SC.control('Confronta nei grafici', SC.multi(Object.keys(TH).map((k) => ({ v: k, t: TH[k].t.split(' ')[0], color: TH[k].c })), st.cmp, () => profiles())),
        h('h3', { style: { marginTop: '12px' } }, 'Parametri'),
        SC.sliderRow('Spessore h/a', 0.04, 0.3, 0.005, st.ha, (v) => { st.ha = v; refresh(); }),
        SC.sliderRow('Freccia W/a (visualizzazione)', 0, 0.15, 0.002, st.W, (v) => { st.W = v; refresh(); }),
        SC.sliderRow('Rotazione da taglio γ/w′', 0, 1, 0.01, st.g, (v) => { st.g = v; refresh(); }),
        SC.sliderRow('Termini superiori (stretching / zig-zag)', 0, 1, 0.01, st.s, (v) => { st.s = v; refresh(); }),
        h('div.note', { html: 'Con <b>h/a</b> piccolo il taglio conta poco e Kirchhoff basta. Piastre spesse, sandwich e laminati con G₁₃ basso hanno grandi scorrimenti: servono modelli di ordine superiore.' }));

      body.appendChild(h('div.grid.stage',
        h('div', h('div.card', h('h3', 'Striscia di piastra in flessione cilindrica (vista laterale)', h('span.slidetag', 'slide 7, 22-24')), side),
          h('div.plots.p3', { style: { marginTop: '12px' } }, pu.wrap, pg.wrap, pw.wrap)),
        ctrl));
      body.appendChild(h('div.grid.two', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'Le tre ipotesi dei modelli classici'), hyp,
          h('p.small.muted', 'Le ipotesi della slide «Elementi 2D classici»: ogni modello ne rilascia alcune. Il modello zig-zag (lezione 2) rilascia la continuità della derivata di u nello spessore, come richiesto dai laminati.')),
        h('div.card', h('h3', 'Cosa vedi'),
          h('ul.small',
            h('li', { html: 'In <b>Kirchhoff</b> la normale colorata coincide con la perpendicolare bianca: γxz = 0 ovunque.' }),
            h('li', { html: 'In <b>Mindlin</b> la normale resta retta ma ruota rispetto alla perpendicolare: γxz è costante nello spessore, quindi non nulla sulle facce libere (serve il fattore di taglio 5/6).' }),
            h('li', { html: 'Nel modello di <b>terzo ordine</b> la normale si incurva: γxz è parabolica e si annulla sulle facce, come nella soluzione esatta.' }),
            h('li', { html: '<b>TE2</b> introduce εzz ≠ 0 (la piastra cambia spessore): serve quando il carico trasversale schiaccia la piastra.' }),
            h('li', { html: 'Nella CUF tutti questi modelli sono u = Fτ(z) uτ(x, y) con Fτ = 1, z, z², …: cambiare teoria significa cambiare N.' })))));
      buildHyp(); refresh();
    },
  });
})(window.SC);
