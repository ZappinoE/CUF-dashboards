/* Dashboard: classical kinematic models (slides 5-8). The user drags the generalized
   displacements on a spider chart (or with sliders) and sees the beam / plate deform.
   Notation of the slides: beam axis x, u = u0 + phi_z y + phi_y z, v = v0, w = w0;
   plate u = u0 + phi_y z, v = v0 + phi_x z, w = w0. In Euler-Bernoulli / Kirchhoff the
   rotations are not free: they are tied to the derivatives of the transverse displacements. */
'use strict';

(function (SC) {
  const h = SC.h;
  const PI = Math.PI;

  /* ---- laws of the generalized variables over the axis (xi = x/len) or the plane (xi, eta) */
  const LAWS = {
    cost: { t: 'costante', f: '', s: () => 1 },
    x: { t: 'lineare in x', f: 'ξ', s: (a) => a },
    y: { t: 'lineare in y', f: 'η', s: (a, b) => b },
    cil: { t: 'quadratica in x', f: 'ξ²', s: (a) => a * a },
    bolla: { t: 'sin πξ · sin πη', f: 'sin πξ sin πη', s: (a, b) => Math.sin(PI * a) * Math.sin(PI * b) },
    cosx: { t: 'cos πξ · sin πη', f: 'cos πξ sin πη', s: (a, b) => Math.cos(PI * a) * Math.sin(PI * b) },
    cosy: { t: 'sin πξ · cos πη', f: 'sin πξ cos πη', s: (a, b) => Math.sin(PI * a) * Math.cos(PI * b) },
    cc: { t: 'cos πξ · cos πη', f: 'cos πξ cos πη', s: (a, b) => Math.cos(PI * a) * Math.cos(PI * b) },
  };
  // d(shape)/d(xi) = factor * shape(law2); same for eta
  const DX = { cost: ['cost', 0], x: ['cost', 1], y: ['cost', 0], cil: ['x', 2], bolla: ['cosx', PI], cosx: ['bolla', -PI], cosy: ['cc', PI], cc: ['cosy', -PI] };
  const DY = { cost: ['cost', 0], x: ['cost', 0], y: ['cost', 1], cil: ['cost', 0], bolla: ['cosy', PI], cosx: ['cc', PI], cosy: ['bolla', -PI], cc: ['cosx', -PI] };

  const COL = { u0: '#9db6ff', v0: '#34d399', w0: '#638cff', phix: '#f59e42', phiy: '#facc15', phiz: '#f472b6' };
  const RANGE = { d: 1.0, r: 0.8 };

  const STRUCT = {
    beam: {
      t: 'Trave (1D)', len: 4, B: 0.6, H: 0.8, slide: 'slide 5-6',
      vars: [
        { k: 'u0', t: 'u₀', kind: 'd', d: 'spostamento assiale' },
        { k: 'v0', t: 'v₀', kind: 'd', d: 'spostamento trasversale in y' },
        { k: 'w0', t: 'w₀', kind: 'd', d: 'spostamento trasversale in z' },
        { k: 'phiz', t: 'φ_z', kind: 'r', d: 'rotazione della sezione (piano x-y)' },
        { k: 'phiy', t: 'φ_y', kind: 'r', d: 'rotazione della sezione (piano x-z)' }],
      laws: ['cost', 'x', 'cil'],
      models: {
        eb: { t: 'Eulero-Bernoulli', dep: { phiy: ['w0', 'x', 'w₀,ₓ'], phiz: ['v0', 'x', 'v₀,ₓ'] } },
        tim: { t: 'Timoshenko', dep: {} } },
      model0: 'eb',
      formula: ['u = <b class="u0">u₀</b> + <b class="phiz">φ<sub>z</sub></b> y + <b class="phiy">φ<sub>y</sub></b> z', 'v = <b class="v0">v₀</b>', 'w = <b class="w0">w₀</b>'],
      presets: {
        fless: { t: 'Flessione nel piano x-z', m: 'eb', v: { w0: [0.6, 'cil'], phiy: [-0.3, 'x'] } },
        fless2: { t: 'Flessione deviata (x-z e x-y)', m: 'eb', v: { w0: [0.5, 'cil'], v0: [0.4, 'cil'], phiy: [-0.25, 'x'], phiz: [-0.2, 'x'] } },
        traz: { t: 'Trazione', m: 'eb', v: { u0: [0.5, 'x'] } },
        rigido: { t: 'Costanti: moto rigido', m: 'eb', v: { u0: [0.3, 'cost'], v0: [0.2, 'cost'], w0: [0.4, 'cost'] } },
        taglio: { t: 'Solo taglio (Timoshenko)', m: 'tim', v: { w0: [0.5, 'x'] } },
        tim: { t: 'Flessione + taglio (Timoshenko)', m: 'tim', v: { w0: [0.6, 'cil'], phiy: [-0.15, 'x'] } },
      },
    },
    plate: {
      t: 'Piastra (2D)', len: 4, H: 0.4, slide: 'slide 7-8',
      vars: [
        { k: 'u0', t: 'u₀', kind: 'd', d: 'spostamento nel piano (x)' },
        { k: 'v0', t: 'v₀', kind: 'd', d: 'spostamento nel piano (y)' },
        { k: 'w0', t: 'w₀', kind: 'd', d: 'spostamento trasversale' },
        { k: 'phix', t: 'φ_x', kind: 'r', d: 'rotazione della normale (piano y-z)' },
        { k: 'phiy', t: 'φ_y', kind: 'r', d: 'rotazione della normale (piano x-z)' }],
      laws: ['cost', 'x', 'y', 'cil', 'bolla', 'cosx', 'cosy', 'cc'],
      models: {
        kir: { t: 'Kirchhoff', dep: { phiy: ['w0', 'x', 'w₀,ₓ'], phix: ['w0', 'y', 'w₀,ᵧ'] } },
        min: { t: 'Mindlin', dep: {} } },
      model0: 'kir',
      formula: ['u = <b class="u0">u₀</b> + <b class="phiy">φ<sub>y</sub></b> z', 'v = <b class="v0">v₀</b> + <b class="phix">φ<sub>x</sub></b> z', 'w = <b class="w0">w₀</b>'],
      presets: {
        bolla: { t: 'Flessione a bolla (Navier)', m: 'kir', v: { w0: [0.6, 'bolla'] } },
        cil: { t: 'Flessione cilindrica', m: 'kir', v: { w0: [0.6, 'cil'] } },
        memb: { t: 'Stato membranale', m: 'kir', v: { u0: [0.4, 'x'], v0: [-0.2, 'y'] } },
        rigido: { t: 'Costanti: moto rigido', m: 'kir', v: { u0: [0.3, 'cost'], w0: [0.4, 'cost'] } },
        taglio: { t: 'Solo taglio (Mindlin)', m: 'min', v: { w0: [0.6, 'bolla'] } },
        min: { t: 'Flessione + taglio (Mindlin)', m: 'min', v: { w0: [0.6, 'bolla'], phiy: [-0.3, 'cosx'], phix: [-0.3, 'cosy'] } },
      },
    },
  };

  SC.sections.push({
    id: 'classici', title: 'Modelli classici', sub: 'EB, Timoshenko, Kirchhoff, Mindlin: trascina le costanti e guarda la deformata',
    kicker: 'Modelli cinematici avanzati · classical models',
    lead: 'Le teorie classiche descrivono lo spostamento di tutta la sezione (o della normale) con poche variabili generalizzate. Trascina i vertici dello spider o usa i cursori: la trave o la piastra si deforma, e il pannello delle ipotesi dice quali restano vere. In Eulero-Bernoulli e Kirchhoff le rotazioni non sono libere ma legate alle derivate di w₀ e v₀.',
    mount(body) {
      const st = { s: 'beam', model: { beam: 'eb', plate: 'kir' }, vals: {}, amp: 1, anim: false, plane: 0, color: 'mag', preset: { beam: 'fless', plate: 'bolla' } };
      const S = () => STRUCT[st.s];
      const zero = (s) => { const o = {}; STRUCT[s].vars.forEach((v) => { o[v.k] = { V: 0, law: v.kind === 'r' ? 'x' : (s === 'plate' && v.k === 'w0' ? 'bolla' : 'cil') }; }); return o; };
      const applyPreset = (s, key) => {
        const p = STRUCT[s].presets[key];
        st.vals[s] = zero(s);
        st.model[s] = p.m;
        Object.entries(p.v).forEach(([k, [V, law]]) => { st.vals[s][k] = { V, law }; });
        st.preset[s] = key;
      };
      applyPreset('beam', 'fless'); applyPreset('plate', 'bolla');

      /* ---- effective value of a variable: free, or tied to a derivative of w0 / v0 */
      const depOf = (k) => S().models[st.model[st.s]].dep[k];
      const eff = (k) => {
        const d = depOf(k);
        if (!d) return st.vals[st.s][k];
        const src = st.vals[st.s][d[0]];
        const [law2, f] = (d[1] === 'x' ? DX : DY)[src.law];
        return { V: f ? -src.V * f / S().len : 0, law: law2 };
      };
      const q = (k, x, y) => { const e = eff(k); return e.V * LAWS[e.law].s(x / S().len, y / S().len); };
      // displacement in the slide axes (x axial / in-plane, z thickness)
      const disp = (x, y, z) => {
        if (st.s === 'beam') return [q('u0', x, 0) + q('phiz', x, 0) * y + q('phiy', x, 0) * z, q('v0', x, 0), q('w0', x, 0)];
        return [q('u0', x, y) + q('phiy', x, y) * z, q('v0', x, y) + q('phix', x, y) * z, q('w0', x, y)];
      };
      // small-strain tensor by central differences
      const strain = (x, y, z) => {
        const d = 1e-4;
        const g = [0, 1, 2].map((j) => {
          const p = [x, y, z], m = [x, y, z]; p[j] += d; m[j] -= d;
          const a = disp(...p), b = disp(...m);
          return [0, 1, 2].map((i) => (a[i] - b[i]) / (2 * d));   // g[j][i] = du_i/dx_j
        });
        return { exx: g[0][0], eyy: g[1][1], ezz: g[2][2], gxy: g[1][0] + g[0][1], gxz: g[2][0] + g[0][2], gyz: g[2][1] + g[1][2] };
      };
      const samples = () => {
        const P = [], s = S(), n = 12;
        if (st.s === 'beam') {
          for (let i = 0; i <= 2 * n; i++) for (const y of [-s.B / 2, 0, s.B / 2]) for (const z of [-s.H / 2, 0, s.H / 2]) P.push([s.len * i / (2 * n), y, z]);
        } else {
          for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (const z of [-s.H / 2, 0, s.H / 2]) P.push([s.len * i / n, s.len * j / n, z]);
        }
        return P;
      };
      const strainMax = () => {
        const m = { exx: 0, eyy: 0, ezz: 0, gxy: 0, gxz: 0, gyz: 0 };
        samples().forEach((p) => { const e = strain(...p); for (const k in m) if (Math.abs(e[k]) > Math.abs(m[k])) m[k] = e[k]; });
        return m;
      };
      // value shown on the spider for a variable: the extreme of its field
      const refVal = (k) => {
        const e = eff(k);
        if (!e.V) return 0;
        let best = 0;
        const n = st.s === 'beam' ? 0 : 12;
        for (let i = 0; i <= 12; i++) for (let j = 0; j <= n; j++) {
          const v = e.V * LAWS[e.law].s(i / 12, n ? j / n : 0);
          if (Math.abs(v) > Math.abs(best) + 1e-12) best = v;
        }
        return best;
      };

      /* ---------------- spider chart */
      let drag = null;
      const spider = SC.canvas2d('h420', (ctx, W, H) => {
        const vars = S().vars, n = vars.length;
        const cx = W / 2, cy = H / 2 - 4, R = Math.min(W * 0.62, H - 120) / 2;
        spider._geo = { cx, cy, R };
        const dir = (i) => { const a = -PI / 2 + 2 * PI * i / n; return [Math.cos(a), Math.sin(a)]; };
        const rad = (t) => R * (0.5 + 0.5 * Math.max(-1, Math.min(1, t)));
        // rings
        [-1, -0.5, 0, 0.5, 1].forEach((t) => {
          ctx.beginPath();
          for (let i = 0; i <= n; i++) { const d = dir(i % n), r = rad(t); i ? ctx.lineTo(cx + r * d[0], cy + r * d[1]) : ctx.moveTo(cx + r * d[0], cy + r * d[1]); }
          ctx.strokeStyle = t === 0 ? 'rgba(250,204,21,0.55)' : 'rgba(139,156,192,0.22)';
          ctx.lineWidth = t === 0 ? 1.4 : 1; ctx.setLineDash(t === 0 ? [5, 4] : []); ctx.stroke(); ctx.setLineDash([]);
        });
        ctx.fillStyle = 'rgba(250,204,21,0.8)'; ctx.font = '10px Inter'; ctx.textAlign = 'left';
        ctx.fillText('0', cx + 4, cy - rad(0) + 12);
        // axes
        const pts = vars.map((v, i) => {
          const d = dir(i);
          ctx.strokeStyle = 'rgba(139,156,192,0.35)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * d[0], cy + R * d[1]); ctx.stroke();
          const val = refVal(v.k), t = val / RANGE[v.kind];
          return { v, d, x: cx + rad(t) * d[0], y: cy + rad(t) * d[1], val, out: Math.abs(t) > 1 };
        });
        // polygon
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
        ctx.fillStyle = 'rgba(99,140,255,0.18)'; ctx.fill(); ctx.strokeStyle = 'rgba(157,182,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
        // vertices and labels
        pts.forEach((p) => {
          const dep = depOf(p.v.k);
          ctx.beginPath(); ctx.arc(p.x, p.y, dep ? 6 : 8, 0, 2 * PI);
          if (dep) { ctx.fillStyle = '#0b1220'; ctx.fill(); ctx.strokeStyle = COL[p.v.k]; ctx.lineWidth = 2.2; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]); }
          else { ctx.fillStyle = COL[p.v.k]; ctx.fill(); ctx.strokeStyle = drag === p.v.k ? '#fff' : 'rgba(10,15,30,0.8)'; ctx.lineWidth = 2; ctx.stroke(); }
          if (p.out) { ctx.fillStyle = '#f87171'; ctx.font = '600 11px Inter'; ctx.textAlign = 'center'; ctx.fillText('⟶', p.x, p.y - 10); }
          const lx = cx + (R + 26) * p.d[0], ly = cy + (R + 22) * p.d[1];
          ctx.textAlign = Math.abs(p.d[0]) < 0.2 ? 'center' : p.d[0] > 0 ? 'left' : 'right';
          ctx.fillStyle = COL[p.v.k]; ctx.font = '600 14px Inter';
          ctx.fillText(p.v.t, lx, ly);
          ctx.fillStyle = dep ? '#f59e42' : '#c9d4ee'; ctx.font = '11px JetBrains Mono, Consolas, monospace';
          ctx.fillText((dep ? '= −' + dep[2] + ' ' : '') + SC.fmt(p.val, 3), lx, ly + 15);
        });
        ctx.textAlign = 'left'; ctx.fillStyle = '#8b9cc0'; ctx.font = '11px Inter';
        ctx.fillText('● libera (trascinabile)   ◌ vincolata dal modello', 10, H - 10);
        ctx.fillText('scala: ±' + RANGE.d + ' (spostamenti), ±' + RANGE.r + ' rad (rotazioni)', 10, H - 26);
      });
      const cv = spider.canvas;
      cv.style.cursor = 'pointer'; cv.style.touchAction = 'none';
      const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      const axisAt = (x, y) => {
        const { cx, cy, R } = spider._geo, n = S().vars.length;
        let best = null, bd = 1e9;
        S().vars.forEach((v, i) => {
          const a = -PI / 2 + 2 * PI * i / n, d = [Math.cos(a), Math.sin(a)];
          const px = x - cx, py = y - cy, along = px * d[0] + py * d[1], perp = Math.abs(-px * d[1] + py * d[0]);
          if (along > -10 && along < R + 20 && perp < bd) { bd = perp; best = { v, d }; }
        });
        return bd < 26 ? best : null;
      };
      const setFrom = (k, d, x, y) => {
        const { cx, cy, R } = spider._geo;
        const along = (x - cx) * d[0] + (y - cy) * d[1];
        const t = Math.max(-1, Math.min(1, 2 * along / R - 1));
        const v = S().vars.find((w) => w.k === k);
        st.vals[st.s][k].V = Math.round(t * RANGE[v.kind] * 100) / 100;
        st.preset[st.s] = null;
        refresh(true);
      };
      let dragD = null;
      cv.addEventListener('pointerdown', (e) => {
        const [x, y] = local(e), a = axisAt(x, y);
        if (!a) return;
        if (depOf(a.v.k)) { flash(a.v.k); return; }
        drag = a.v.k; dragD = a.d; cv.setPointerCapture(e.pointerId); setFrom(drag, dragD, x, y);
      });
      cv.addEventListener('pointermove', (e) => {
        const [x, y] = local(e);
        if (drag) { setFrom(drag, dragD, x, y); return; }
        const a = axisAt(x, y);
        cv.style.cursor = a ? (depOf(a.v.k) ? 'not-allowed' : 'grab') : 'default';
      });
      const end = () => { if (drag) { drag = null; spider.redraw(); } };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

      /* ---------------- 3D view */
      const v3 = new SC.View3D('h420');
      v3.view(-0.95, 0.4);
      const legend = SC.legendRamp('|u|', '0', '', 'max', SC.jet);
      v3.wrap.appendChild(legend);
      // slide axes -> view axes: beam axis x along the view y
      const toV = (p) => (st.s === 'beam' ? [-p[1], p[0], p[2]] : [p[0] - S().len / 2, p[1] - S().len / 2, p[2]]);
      v3.build = (v) => {
        const s = S(), amp = st.amp * (st.anim ? Math.sin(2.2 * v.time) : 1);
        const faces = [];
        const P = (x, y, z) => { const u = disp(x, y, z); return toV([x + amp * u[0], y + amp * u[1], z + amp * u[2]]); };
        if (st.s === 'beam') {
          const nx = 24, ny = 5, nz = 6, L = s.len, B = s.B, HH = s.H;
          const side = (fy, fz, m) => { for (let i = 0; i < m; i++) for (let j = 0; j < nx; j++) { const a = i / m, b = (i + 1) / m, x0 = L * j / nx, x1 = L * (j + 1) / nx; faces.push([[x0, fy(a), fz(a)], [x0, fy(b), fz(b)], [x1, fy(b), fz(b)], [x1, fy(a), fz(a)]]); } };
          side((t) => -B / 2 + B * t, () => HH / 2, ny);
          side((t) => B / 2 - B * t, () => -HH / 2, ny);
          side(() => B / 2, (t) => -HH / 2 + HH * t, nz);
          side(() => -B / 2, (t) => HH / 2 - HH * t, nz);
          for (const x of [0, L]) for (let i = 0; i < ny; i++) for (let j = 0; j < nz; j++) {
            const y0 = -B / 2 + B * i / ny, y1 = y0 + B / ny, z0 = -HH / 2 + HH * j / nz, z1 = z0 + HH / nz;
            faces.push([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]]);
          }
        } else {
          const n = 16, a = s.len, t = s.H;
          for (const z of [-t / 2, t / 2]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
            const x0 = a * i / n, x1 = a * (i + 1) / n, y0 = a * j / n, y1 = a * (j + 1) / n;
            faces.push([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);
          }
          for (let i = 0; i < n; i++) {
            const c0 = a * i / n, c1 = a * (i + 1) / n;
            faces.push([[c0, 0, -t / 2], [c1, 0, -t / 2], [c1, 0, t / 2], [c0, 0, t / 2]]);
            faces.push([[c0, a, -t / 2], [c1, a, -t / 2], [c1, a, t / 2], [c0, a, t / 2]]);
            faces.push([[0, c0, -t / 2], [0, c1, -t / 2], [0, c1, t / 2], [0, c0, t / 2]]);
            faces.push([[a, c0, -t / 2], [a, c1, -t / 2], [a, c1, t / 2], [a, c0, t / 2]]);
          }
        }
        const comp = { mag: -1, u: 0, v: 1, w: 2 }[st.color];
        const vals = faces.map((f) => {
          const c = f.reduce((acc, p) => [acc[0] + p[0] / 4, acc[1] + p[1] / 4, acc[2] + p[2] / 4], [0, 0, 0]);
          const u = disp(...c); return comp < 0 ? Math.hypot(...u) : u[comp];
        });
        const vmax = Math.max(1e-9, ...vals.map(Math.abs));
        faces.forEach((f, i) => {
          const col = comp < 0 ? SC.jet(vals[i] / vmax) : SC.diverging(vals[i] / vmax);
          v.poly(f.map((p) => P(...p)), col, { stroke: 'rgba(10,15,30,0.35)', lw: 0.6 });
        });
        // undeformed outline
        if (st.s === 'beam') {
          const L = s.len, B = s.B, HH = s.H, e = [[-B / 2, -HH / 2], [B / 2, -HH / 2], [B / 2, HH / 2], [-B / 2, HH / 2]];
          e.forEach((p, i) => {
            const r = e[(i + 1) % 4];
            v.line(toV([0, p[0], p[1]]), toV([L, p[0], p[1]]), 'rgba(139,156,192,0.45)', { dash: [4, 4] });
            v.line(toV([L, p[0], p[1]]), toV([L, r[0], r[1]]), 'rgba(139,156,192,0.45)', { dash: [4, 4] });
          });
          v.line(toV([-0.3, 0, 0]), toV([L + 0.5, 0, 0]), 'rgba(250,204,21,0.6)', { dash: [8, 5] });
          // deformed axis
          const ax = []; for (let i = 0; i <= 30; i++) ax.push(P(L * i / 30, 0, 0));
          v.polyline(ax, '#facc15', { lw: 2.2, bias: -0.05 });
        } else {
          const a = s.len, c = [[0, 0], [a, 0], [a, a], [0, a]];
          c.forEach((p, i) => { const r = c[(i + 1) % 4]; v.line(toV([p[0], p[1], 0]), toV([r[0], r[1], 0]), 'rgba(139,156,192,0.5)', { dash: [4, 4] }); });
        }
        // triad with the slide labels
        const o = st.s === 'beam' ? [-0.5, -0.6, -s.H / 2 - 0.1] : [-0.4, -0.4, -s.H / 2];
        const Lr = 0.5, cl = ['#f87171', '#34d399', '#638cff'];
        ['x', 'y', 'z'].forEach((lab, k) => {
          const e = [0, 0, 0]; e[k] = Lr; const q2 = [o[0] + e[0], o[1] + e[1], o[2] + e[2]], tq = [o[0] + 1.3 * e[0], o[1] + 1.3 * e[1], o[2] + 1.3 * e[2]];
          v.arrow(toV(o), toV(q2), cl[k], { lw: 2, head: 0.13 });
          v.text(toV(tq), lab, cl[k], { font: '600 12px Inter, sans-serif' });
        });
        const ttl = { mag: '|u|', u: 'u', v: 'v', w: 'w' }[st.color];
        legend.set(ttl, comp < 0 ? '0' : SC.fmt(-vmax, 2), comp < 0 ? '' : '0', SC.fmt(vmax, 2));
        legend.querySelector('.bar').style.background = `linear-gradient(90deg, ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => SC.rgb(comp < 0 ? SC.jet(i / 10) : SC.diverging(-1 + i / 5)) + ' ' + i * 10 + '%').join(',')})`;
        if (!v._fitted || v._fitted.s !== st.s) {
          if (st.s === 'beam') v.fit([toV([0, -0.8, -0.9]), toV([s.len, 0.8, 0.9])], 0.85);
          else v.fit([toV([0, 0, -0.6]), toV([s.len, s.len, 0.6])], 0.85);
          v._fitted.s = st.s;
        }
      };

      /* ---------------- side view: section lines vs normal to the deformed axis */
      const PLANES = {
        beam: [{ t: 'piano x-z', a: 0, tr: 2, th: 2, lab: ['x', 'z'], gam: 'γxz' }, { t: 'piano x-y (vista dall’alto)', a: 0, tr: 1, th: 1, lab: ['x', 'y'], gam: 'γxy' }],
        plate: [{ t: 'piano x-z in y = a/2', a: 0, tr: 2, th: 2, lab: ['x', 'z'], gam: 'γxz' }, { t: 'piano y-z in x = a/2', a: 1, tr: 2, th: 2, lab: ['y', 'z'], gam: 'γyz' }],
      };
      const side = SC.canvas2d('h320', (ctx, W, H) => {
        const s = S(), pl = PLANES[st.s][st.plane], amp = st.amp;
        const len = s.len, half = (st.s === 'beam' && pl.th === 1 ? s.B : s.H) / 2;
        // point in the 3D slide axes from (along, through) coordinates
        const pt = (sa, tz) => {
          const p = [0, 0, 0];
          if (st.s === 'beam') { p[0] = sa; p[pl.th] = tz; } else { p[pl.a] = sa; p[1 - pl.a] = len / 2; p[2] = tz; }
          return p;
        };
        const def = (sa, tz) => { const p = pt(sa, tz), u = disp(...p); return [sa + amp * u[pl.a], tz + amp * u[pl.tr]]; };
        const k = Math.min((W - 70) / (len * 1.25), (H - 80) / (2 * half + 2.2));
        const ox = 40 + 0.08 * len * k, oy = H / 2 + 8;
        const T = (a, b) => [ox + k * a, oy - k * b];
        // undeformed
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(200,210,235,0.45)'; ctx.lineWidth = 1;
        const r0 = T(0, half), r1 = T(len, -half); ctx.strokeRect(r0[0], r0[1], r1[0] - r0[0], r1[1] - r0[1]); ctx.setLineDash([]);
        // deformed outline
        const n = 40;
        ctx.beginPath();
        for (let i = 0; i <= n; i++) { const q2 = T(...def(len * i / n, half)); i ? ctx.lineTo(q2[0], q2[1]) : ctx.moveTo(q2[0], q2[1]); }
        for (let i = n; i >= 0; i--) { const q2 = T(...def(len * i / n, -half)); ctx.lineTo(q2[0], q2[1]); }
        ctx.closePath(); ctx.fillStyle = 'rgba(99,140,255,0.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(157,182,255,0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
        // deformed axis
        ctx.beginPath();
        for (let i = 0; i <= n; i++) { const q2 = T(...def(len * i / n, 0)); i ? ctx.lineTo(q2[0], q2[1]) : ctx.moveTo(q2[0], q2[1]); }
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.stroke();
        // sections and normals
        let gmax = 0;
        for (let i = 0; i <= 8; i++) {
          const sa = len * i / 8;
          const c = def(sa, 0), top = def(sa, half), bot = def(sa, -half);
          // tangent to the deformed axis
          const d = 1e-3 * len, a1 = def(Math.max(0, sa - d), 0), a2 = def(Math.min(len, sa + d), 0);
          const tx = a2[0] - a1[0], ty = a2[1] - a1[1], tl = Math.hypot(tx, ty), nx = -ty / tl, ny = tx / tl;
          const sx = top[0] - bot[0], sy = top[1] - bot[1], sl = Math.hypot(sx, sy);
          const gam = Math.asin(Math.max(-1, Math.min(1, (ny * sx - nx * sy) / sl)));
          gmax = Math.max(gmax, Math.abs(gam));
          const off = Math.abs(gam) > 1e-4;
          // perpendicular to the axis
          ctx.setLineDash([4, 3]); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
          const p1 = T(c[0] - nx * half * 1.15, c[1] - ny * half * 1.15), p2 = T(c[0] + nx * half * 1.15, c[1] + ny * half * 1.15);
          ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke(); ctx.setLineDash([]);
          // the section
          const b1 = T(...bot), b2 = T(...top);
          ctx.strokeStyle = off ? '#f59e42' : '#34d399'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(b2[0], b2[1]); ctx.stroke();
          if (off && (i === 4)) {
            ctx.fillStyle = '#f59e42'; ctx.font = '600 12px Inter'; ctx.textAlign = 'center';
            ctx.fillText(pl.gam + ' = ' + SC.fmt(gam / amp, 3), b2[0], b2[1] - 10); ctx.textAlign = 'left';
          }
        }
        if (st.s === 'beam') { ctx.fillStyle = '#8b9cc0'; const c0 = T(0, half + 0.15), c1 = T(0, -half - 0.15); ctx.fillRect(c0[0] - 8, c0[1], 6, c1[1] - c0[1]); }
        ctx.fillStyle = '#c9d4ee'; ctx.font = '12px Inter';
        ctx.fillText('Vista laterale · ' + pl.t + ' · verde: sezione ⟂ all’asse deformato, arancio: sezione ruotata (scorrimento)', 10, 18);
        ctx.fillStyle = '#8b9cc0'; ctx.fillText('tratteggio bianco: perpendicolare all’asse deformato · giallo: asse', 10, 36);
        ctx.fillStyle = '#f87171'; ctx.fillText(pl.lab[0] + ' →', W - 40, H - 12);
        ctx.fillStyle = '#638cff'; ctx.fillText(pl.lab[1] + ' ↑', 12, H - 12);
      });

      /* ---------------- formula, hypotheses, stats */
      const formula = h('div.formula.kin'), table = h('div'), hyp = h('div'), stats = h('div.stats.s4');
      const lawStr = (e) => (e.V === 0 ? '0' : SC.fmt(e.V, 3) + (LAWS[e.law].f ? ' · ' + LAWS[e.law].f : ''));
      const buildInfo = () => {
        const s = S();
        formula.innerHTML = s.formula.join('<br>');
        formula.querySelectorAll('b').forEach((b) => { b.style.color = COL[b.className]; });
        table.innerHTML = '';
        const t = h('table.t');
        t.appendChild(h('tr', h('th', 'Variabile'), h('th', 'Significato'), h('th', st.s === 'beam' ? 'Funzione di ξ = x/L' : 'Funzione di ξ = x/a, η = y/a')));
        s.vars.forEach((v) => {
          const d = depOf(v.k), e = eff(v.k);
          t.appendChild(h('tr', h('td', { style: { color: COL[v.k], fontWeight: 600 } }, v.t), h('td.small', v.d),
            h('td.mono', { style: { color: d ? 'var(--warm)' : null } }, (d ? '−' + d[2] + ' = ' : '') + lawStr(e))));
        });
        table.appendChild(t);
        // hypotheses
        const m = strainMax(), tol = 1e-7;
        const g1 = st.s === 'beam' ? m.gxz : m.gxz, g2 = st.s === 'beam' ? m.gxy : m.gyz;
        const perp = Math.abs(g1) < tol && Math.abs(g2) < tol;
        const rows = [
          ['1', st.s === 'beam' ? 'Sezione rigida nel proprio piano' : 'Normale indeformabile (ε_zz = 0)', true, st.s === 'beam' ? 'ε_yy = ε_zz = γ_yz = 0 sempre' : 'ε_zz = 0 sempre'],
          ['2', st.s === 'beam' ? 'La sezione ruota rigidamente (resta piana)' : 'La normale resta retta', true, 'u lineare in ' + (st.s === 'beam' ? 'y, z' : 'z')],
          ['3', st.s === 'beam' ? 'Sezione perpendicolare all’asse deformato' : 'Normale perpendicolare al piano medio deformato', perp,
            perp ? 'γ = 0 ovunque' : (st.s === 'beam' ? 'γxz max ' + SC.fmt(g1, 3) + ', γxy max ' + SC.fmt(g2, 3) : 'γxz max ' + SC.fmt(g1, 3) + ', γyz max ' + SC.fmt(g2, 3))],
        ];
        hyp.innerHTML = '';
        const ht = h('table.t.hyp');
        ht.appendChild(h('tr', h('th', '#'), h('th', 'Ipotesi'), h('th', ''), h('th', 'Verifica')));
        rows.forEach(([n, txt, ok, why]) => ht.appendChild(h('tr', h('td', n), h('td', txt),
          h('td', { style: { color: ok ? 'var(--green)' : 'var(--red)', fontWeight: 700, fontSize: '16px' } }, ok ? '✓' : '✗'), h('td.small.muted', why))));
        hyp.appendChild(ht);
        const mod = S().models[st.model[st.s]];
        const free = s.vars.filter((v) => !depOf(v.k)).length;
        const fe = (x) => (Math.abs(x) < tol ? '0' : SC.fmtE(x, 2));
        hyp.appendChild(h('div.note' + (perp ? '.ok' : '.warn'),
          perp ? `Con ${mod.t} la terza ipotesi è imposta: ${Object.keys(mod.dep).length ? 'le rotazioni seguono le derivate di ' + (st.s === 'beam' ? 'v₀ e w₀' : 'w₀') + ', quindi il taglio trasversale è nullo e la rigidezza a taglio non entra nel modello.' : 'qui le rotazioni coincidono per caso con le derivate, quindi lo scorrimento è nullo.'}`
            : `La sezione non è più perpendicolare all’asse: compare lo scorrimento trasversale γ, che nel modello ${mod.t} è costante nello spessore (servirebbe il fattore di taglio κ). Le variabili libere sono ${free}.`));
        stats.innerHTML = '';
        stats.appendChild(SC.stat(free, 'variabili indipendenti', '#9db6ff'));
        stats.appendChild(SC.stat(fe(m.exx), 'ε_xx max (fibre estreme)'));
        stats.appendChild(SC.stat(fe(g1), 'γ_xz max', Math.abs(g1) > tol ? '#f59e42' : '#34d399'));
        stats.appendChild(SC.stat(fe(g2), st.s === 'beam' ? 'γ_xy max' : 'γ_yz max', Math.abs(g2) > tol ? '#f59e42' : '#34d399'));
      };

      /* ---------------- controls */
      const varBox = h('div'), presetBox = h('div'), modelBox = h('div'), planeBox = h('div');
      const sliders = {};
      const flash = (k) => { const r = sliders[k]; if (!r) return; r.classList.remove('flash'); void r.offsetWidth; r.classList.add('flash'); };
      const buildVars = () => {
        varBox.innerHTML = '';
        const s = S();
        s.vars.forEach((v) => {
          const d = depOf(v.k), e = eff(v.k), val = st.vals[st.s][v.k];
          const lawOpts = (v.kind === 'd' && st.s === 'plate') ? ['cost', 'x', 'y', 'cil', 'bolla'] : s.laws;
          const row = SC.sliderRow(v.t + ' · ' + v.d, -RANGE[v.kind], RANGE[v.kind], 0.01, d ? e.V : val.V, (x) => { val.V = x; st.preset[st.s] = null; refresh(false); }, (x) => SC.fmt(x, 2) + (v.kind === 'r' ? ' rad' : ''));
          row.classList.add('varrow');
          row.querySelector('.lbl span').style.color = COL[v.k];
          const sel = SC.select(lawOpts.map((l) => ({ v: l, t: LAWS[l].t })), d ? e.law : val.law, (l) => { val.law = l; st.preset[st.s] = null; refresh(true); });
          sel.classList.add('lawsel');
          if (d) {
            row.input.disabled = true; sel.disabled = true;
            row.appendChild(h('div.small', { style: { color: 'var(--warm)' } }, `vincolata: ${v.t} = −${d[2]} (${s.models[st.model[st.s]].t})`));
          } else row.appendChild(sel);
          sliders[v.k] = row;
          varBox.appendChild(row);
        });
      };
      const syncSliders = () => {
        S().vars.forEach((v) => { const r = sliders[v.k]; if (r) r.set(depOf(v.k) ? eff(v.k).V : st.vals[st.s][v.k].V); });
      };
      const buildTop = () => {
        const s = S();
        modelBox.innerHTML = '';
        modelBox.appendChild(SC.control('Modello', SC.seg(Object.keys(s.models).map((k) => ({ v: k, t: s.models[k].t })), st.model[st.s], (m) => {
          // entering the shear-deformable model: start from the tied rotations
          const old = st.model[st.s];
          if (Object.keys(s.models[old].dep).length && !Object.keys(s.models[m].dep).length) {
            Object.keys(s.models[old].dep).forEach((k) => { const e = eff(k); st.vals[st.s][k] = { V: Math.round(e.V * 1000) / 1000, law: e.law }; });
          }
          st.model[st.s] = m; st.preset[st.s] = null; buildVars(); buildPresets(); refresh(true);
        })));
        planeBox.innerHTML = '';
        planeBox.appendChild(SC.seg(PLANES[st.s].map((p, i) => ({ v: i, t: p.t })), st.plane, (i) => { st.plane = i; side.redraw(); }));
      };
      const buildPresets = () => {
        presetBox.innerHTML = '';
        const s = S();
        const grid = h('div.presetgrid');
        Object.entries(s.presets).forEach(([k, p]) => {
          grid.appendChild(h('button.btn.sm' + (st.preset[st.s] === k ? '.on' : ''), { onclick: () => { applyPreset(st.s, k); buildTop(); buildVars(); buildPresets(); refresh(true); } }, p.t));
        });
        presetBox.appendChild(grid);
      };
      const refresh = (rebuild) => {
        if (rebuild) buildVars(); else syncSliders();
        v3.request(); spider.redraw(); side.redraw(); buildInfo();
        presetBox.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', Object.keys(S().presets)[i] === st.preset[st.s]));
      };
      const slideTag = h('span.slidetag', S().slide);
      const structSeg = SC.seg(Object.keys(STRUCT).map((k) => ({ v: k, t: STRUCT[k].t })), st.s, (s) => {
        st.s = s; st.plane = 0; slideTag.textContent = S().slide;
        buildTop(); buildPresets(); refresh(true);
      });

      const ctrl = h('div.card',
        h('h3', 'Struttura e modello'),
        SC.control('Struttura', structSeg), modelBox,
        h('h3', { style: { marginTop: '12px' } }, 'Casi notevoli'), presetBox,
        h('h3', { style: { marginTop: '12px' } }, 'Variabili generalizzate'),
        h('p.small.muted', 'Il cursore è il valore massimo della variabile; il menu ne sceglie l’andamento lungo l’asse (o sul piano). Con andamento costante la struttura si muove rigidamente.'),
        varBox,
        h('div.row', h('button.btn', { onclick: () => { st.vals[st.s] = zero(st.s); st.preset[st.s] = null; refresh(true); } }, 'Azzera')),
        h('h3', { style: { marginTop: '14px' } }, 'Visualizzazione'),
        SC.control('Colore', SC.seg([{ v: 'mag', t: '|u|' }, { v: 'u', t: 'u' }, { v: 'v', t: 'v' }, { v: 'w', t: 'w' }], st.color, (c) => { st.color = c; v3.request(); })),
        SC.sliderRow('Amplificazione', 0, 2, 0.02, st.amp, (x) => { st.amp = x; v3.request(); side.redraw(); }),
        SC.checkbox('Anima (oscillazione)', false, (on) => { st.anim = on; if (on) v3.startAnimation(); else v3.stopAnimation(); }));

      body.appendChild(h('div.grid.stage',
        h('div',
          h('div.grid.cl-top',
            h('div.card', h('h3', 'Spider delle variabili', slideTag), spider),
            h('div.card', h('h3', 'Deformata 3D'), v3.wrap)),
          h('div.card', { style: { marginTop: '12px' } }, h('h3', 'La sezione rispetto all’asse deformato'), planeBox, side)),
        ctrl));
      body.appendChild(h('div.grid.two', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'Modello cinematico'), formula, table, stats),
        h('div.card', h('h3', 'Le tre ipotesi dei modelli classici'), hyp,
          h('ul.small.muted', { style: { marginTop: '10px' } },
            h('li', { html: 'Prova <b>Costanti: moto rigido</b>: con variabili costanti nessuna deformazione, la struttura trasla soltanto.' }),
            h('li', { html: 'In <b>Eulero-Bernoulli / Kirchhoff</b> il vertice della rotazione è vuoto: non si può trascinare perché vale −w₀′. Passa a <b>Timoshenko / Mindlin</b> e spostalo: la sezione si stacca dalla perpendicolare.' }),
            h('li', { html: 'Nessuna combinazione delle costanti fa contrarre, distorcere o ingobbare la sezione: per questo servono i termini di ordine superiore della CUF (dashboard successive).' })))));

      buildTop(); buildPresets(); buildVars(); refresh(false);
      return () => v3.stopAnimation();
    },
  });
})(window.SC);
