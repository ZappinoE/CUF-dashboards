/* CUF dashboards - shared helpers (DOM, controls, colours, 3D view, 2D plots).
   The DOM helpers, the colour maps and the 3D viewer come from the MUL2
   capability showcase (MUL2_NEW/INTERFACE/showcase), so the dashboards look
   and behave like the MUL2 interface. */
'use strict';
window.SC = window.SC || { sections: [] };

(function (SC) {
  /* ------------------------------------------------------------ DOM */
  /** h('div.card#id', {attr}, children...) -> element */
  SC.h = function (spec, attrs, ...kids) {
    const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(spec);
    const el = document.createElement((m && m[1]) || 'div');
    if (m && m[2]) {
      m[2].replace(/([.#])([\w-]+)/g, (_, t, v) => {
        if (t === '.') el.classList.add(v); else el.id = v;
      });
    }
    if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
      kids.unshift(attrs); attrs = null;
    }
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    }
    const add = (c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return el;
  };
  const h = SC.h;

  /** segmented control: options [{v, t, title, disabled}] */
  SC.seg = function (options, value, onChange) {
    const box = h('div.seg');
    const set = (v) => {
      [...box.children].forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    };
    options.forEach((o) => {
      const b = h('button', { 'data-v': String(o.v), title: o.title || null, disabled: !!o.disabled, html: o.html || null }, o.html ? null : o.t);
      b.addEventListener('click', () => { set(o.v); onChange(o.v); });
      box.appendChild(b);
    });
    set(value);
    box.setValue = set;
    return box;
  };

  /** multi-select segmented control: values = Set */
  SC.multi = function (options, values, onChange) {
    const box = h('div.seg.multi');
    const sync = () => [...box.children].forEach((b) => b.classList.toggle('on', values.has(b.dataset.v)));
    options.forEach((o) => {
      const b = h('button', { 'data-v': String(o.v), title: o.title || null, style: o.color ? { '--sw': o.color } : null }, o.t);
      b.addEventListener('click', () => {
        if (values.has(String(o.v))) values.delete(String(o.v)); else values.add(String(o.v));
        sync(); onChange(values);
      });
      box.appendChild(b);
    });
    sync();
    return box;
  };

  SC.control = function (label, el) {
    return h('div.ctl', h('div.lbl', label), el);
  };

  SC.checkbox = function (label, checked, onChange) {
    const inp = h('input', { type: 'checkbox' });
    inp.checked = !!checked;
    inp.addEventListener('change', () => onChange(inp.checked));
    return h('label.check', inp, label);
  };

  SC.slider = function (min, max, step, value, onInput) {
    const inp = h('input', { type: 'range', min, max, step, value });
    inp.addEventListener('input', () => onInput(parseFloat(inp.value)));
    return inp;
  };

  /** labelled slider with the current value on the right */
  SC.sliderRow = function (label, min, max, step, value, onInput, fmt) {
    const out = h('span.val');
    const f = fmt || ((v) => SC.fmt(v));
    out.textContent = f(value);
    const inp = SC.slider(min, max, step, value, (v) => { out.textContent = f(v); onInput(v); });
    const row = h('div.ctl', h('div.lbl.lblrow', h('span', label), out), inp);
    row.input = inp;
    row.set = (v) => { inp.value = v; out.textContent = f(v); };
    return row;
  };

  SC.select = function (options, value, onChange) {
    const s = h('select');
    options.forEach((o) => s.appendChild(h('option', { value: o.v }, o.t)));
    s.value = value;
    s.addEventListener('change', () => onChange(s.value));
    return s;
  };

  SC.num = function (value, onChange, o = {}) {
    const inp = h('input', { type: 'number', value, step: o.step || 'any', min: o.min, max: o.max });
    inp.addEventListener('change', () => { const v = parseFloat(inp.value); if (isFinite(v)) onChange(v); });
    return inp;
  };

  SC.stat = (value, label, color) => h('div.stat', color ? { style: { borderTopColor: color } } : null,
    h('b', String(value)), h('span', label));

  /** light / dark theme: html[data-theme="light"], remembered in localStorage */
  SC.theme = {
    get: () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'),
    set(t) {
      if (t === 'light') document.documentElement.dataset.theme = 'light';
      else delete document.documentElement.dataset.theme;
      try { localStorage.setItem('mul2.theme', t); } catch (e) { /* no storage */ }
      SC.theme.label();
      window.dispatchEvent(new Event('resize'));
    },
    label() {
      document.querySelectorAll('.theme-btn').forEach((b) => {
        b.textContent = SC.theme.get() === 'light' ? '☾' : '☀';
        b.title = SC.theme.get() === 'light' ? 'Tema scuro' : 'Tema chiaro';
      });
    },
  };
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.theme-btn')) SC.theme.set(SC.theme.get() === 'light' ? 'dark' : 'light');
  });

  /* ------------------------------------------------------------ colours */
  const DIV = [[-1, [40, 76, 190]], [-0.5, [102, 150, 240]], [0, [236, 238, 244]],
    [0.5, [245, 140, 100]], [1, [190, 30, 45]]];
  const SEQ = [[0, [68, 1, 84]], [0.25, [59, 82, 139]], [0.5, [33, 145, 140]],
    [0.75, [94, 201, 98]], [1, [253, 231, 37]]];
  // the classic FE "rainbow" of the MUL2 result pictures (blue -> red)
  const JET = [[0, [30, 40, 200]], [0.2, [20, 130, 245]], [0.4, [40, 210, 200]],
    [0.6, [150, 230, 60]], [0.8, [250, 190, 30]], [1, [225, 35, 30]]];
  function ramp(stops, t) {
    if (t <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const a = stops[i - 1], b = stops[i];
        const u = (t - a[0]) / (b[0] - a[0]);
        return [0, 1, 2].map((k) => a[1][k] + u * (b[1][k] - a[1][k]));
      }
    }
    return stops[stops.length - 1][1];
  }
  SC.diverging = (t) => ramp(DIV, Math.max(-1, Math.min(1, t)));
  SC.sequential = (t) => ramp(SEQ, Math.max(0, Math.min(1, t)));
  SC.jet = (t) => ramp(JET, Math.max(0, Math.min(1, t)));
  SC.rgb = (c, a) => (a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
    : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);
  SC.hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

  SC.legendRamp = function (title, lo, mid, hi, fn) {
    const bar = h('div.bar');
    const stops = [];
    for (let i = 0; i <= 10; i++) stops.push(SC.rgb(fn(i / 10)) + ` ${i * 10}%`);
    bar.style.background = `linear-gradient(90deg, ${stops.join(',')})`;
    const box = h('div.legend', h('div.lt', title), bar, h('div.ends', h('span.lo', lo), h('span.mid', mid), h('span.hi', hi)));
    box.set = (t, a, m, b) => {
      box.querySelector('.lt').textContent = t;
      box.querySelector('.lo').textContent = a; box.querySelector('.mid').textContent = m; box.querySelector('.hi').textContent = b;
    };
    return box;
  };
  SC.legendSwatches = function (items) {
    return h('div.legend', items.map((it) => h('div.lrow',
      h('span.sw', { style: { background: it.color, borderRadius: it.round ? '50%' : '3px' } }), it.text)));
  };

  // the series colours of the theory comparisons (MUL2 web solver: CLPT navy, FSDT orange, CUF teal)
  SC.THEORY_COLORS = {
    CLT: '#9db6ff', FSDT: '#f59e42', TE1: '#f87171', TE2: '#facc15', TE3: '#34d399', TE4: '#22d3ee',
    TE5: '#60a5fa', TE6: '#c084fc', LW1: '#fb7185', LW2: '#fbbf24', LW3: '#a3e635', LW4: '#2dd4bf', REF: '#ffffff',
  };

  /* ------------------------------------------------------------ numbers */
  SC.fmt = function (v, d = 3) {
    if (v == null || !isFinite(v)) return '-';
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-3 || a >= 1e5)) return v.toExponential(2);
    return (+v.toFixed(d)).toString();
  };
  SC.fmtE = (v, d = 3) => (v == null || !isFinite(v) ? '-' : v.toExponential(d));
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '-': '⁻' };
  SC.sup = (n) => String(n).split('').map((c) => SUP[c] || c).join('');
  const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
  SC.sub = (n) => String(n).split('').map((c) => SUB[c] || c).join('');
  /** monomial label x^a z^b ('1' when a = b = 0) */
  SC.mono = function (a, b, v1 = 'x', v2 = 'z') {
    if (!a && !b) return '1';
    let s = '';
    if (a) s += v1 + (a > 1 ? SC.sup(a) : '');
    if (b) s += v2 + (b > 1 ? SC.sup(b) : '');
    return s;
  };

  /* ------------------------------------------------------------ 3D view */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]) || 1;

  /* A small 3D viewer on a 2D canvas (painter's algorithm, no WebGL, works
     from file://). World axes: X right, Y along the beam, Z up. A scene is
     a list of polygons, lines, points and labels rebuilt by a callback. */
  class View3D {
    constructor(wrapClass) {
      this.canvas = h('canvas');
      this.wrap = h('div.canvas-wrap' + (wrapClass ? '.' + wrapClass : ''), this.canvas);
      this.ctx = this.canvas.getContext('2d');
      this.yaw = -0.62; this.pitch = 0.42;
      this.zoom = 60; this.pan = [0, 0];
      this.target = [0, 0, 0]; this.radius = 5;
      this.items = [];
      this.build = null;
      this.onPick = null;
      this.animating = false;
      this.time = 0;
      this._dirty = false;
      this._bind();
      new ResizeObserver(() => this.request()).observe(this.wrap);
    }
    poly(pts, color, o = {}) {
      this.items.push({ k: 'p', pts, color, alpha: o.alpha == null ? 1 : o.alpha,
        stroke: o.stroke || null, lw: o.lw || 1, shade: o.shade !== false, bias: o.bias || 0 });
    }
    line(a, b, color, o = {}) {
      this.items.push({ k: 'l', pts: [a, b], color, lw: o.lw || 1.2, dash: o.dash || null,
        alpha: o.alpha == null ? 1 : o.alpha, bias: o.bias == null ? -0.002 : o.bias });
    }
    polyline(pts, color, o = {}) {
      for (let i = 0; i + 1 < pts.length; i++) this.line(pts[i], pts[i + 1], color, o);
    }
    point(p, r, color, o = {}) {
      this.items.push({ k: 'o', pts: [p], r, color, id: o.id == null ? null : o.id,
        stroke: o.stroke || null, ring: o.ring || null, label: o.label || null,
        labelColor: o.labelColor || '#e8ecf4', alpha: o.alpha == null ? 1 : o.alpha,
        bias: o.bias == null ? -0.01 : o.bias, square: !!o.square, cross: !!o.cross });
    }
    text(p, txt, color, o = {}) {
      this.items.push({ k: 't', pts: [p], txt, color: color || '#8b9cc0',
        font: o.font || '12px Inter, Segoe UI, sans-serif', bias: o.bias == null ? -0.02 : o.bias,
        align: o.align || 'center', dx: o.dx || 0, dy: o.dy || 0 });
    }
    arrow(a, b, color, o = {}) {
      this.line(a, b, color, o);
      const d = sub(b, a), L = norm(d);
      const head = o.head || Math.min(0.25 * L, 0.3);
      const u = [d[0] / L, d[1] / L, d[2] / L];
      let p = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      p = cross(u, p); const pl = norm(p); p = [p[0] / pl, p[1] / pl, p[2] / pl];
      const base = [b[0] - u[0] * head, b[1] - u[1] * head, b[2] - u[2] * head];
      const w = head * 0.45;
      this.poly([b, [base[0] + p[0] * w, base[1] + p[1] * w, base[2] + p[2] * w],
        [base[0] - p[0] * w, base[1] - p[1] * w, base[2] - p[2] * w]], color, { shade: false, bias: o.bias == null ? -0.002 : o.bias });
    }
    /** x (red), y (green), z (blue) triad at p with length L */
    axes(p, L, labels = ['x', 'y', 'z']) {
      const c = ['#f87171', '#34d399', '#638cff'];
      for (let k = 0; k < 3; k++) {
        const q = p.slice(); q[k] += L;
        this.arrow(p, q, c[k], { lw: 2, head: L * 0.25 });
        const t = p.slice(); t[k] += L * 1.25;
        this.text(t, labels[k], c[k], { font: '600 12px Inter, sans-serif' });
      }
    }
    fit(points, margin = 1.15) {
      if (!points.length) return;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      points.forEach((p) => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } });
      this.target = [0, 1, 2].map((k) => 0.5 * (lo[k] + hi[k]));
      this.radius = 0.5 * Math.max(1e-6, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
      const r = this.canvas.getBoundingClientRect();
      const s = Math.min(r.width || 600, r.height || 400);
      this.zoom = 0.5 * s / (this.radius * margin);
      this.pan = [0, 0];
      this._fitted = { points, margin };
      this.request();
    }
    view(yaw, pitch) { this.yaw = yaw; this.pitch = pitch; this.request(); }
    project(p) {
      const x = p[0] - this.target[0], y = p[1] - this.target[1], z = p[2] - this.target[2];
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      const x1 = cy * x - sy * y, y1 = sy * x + cy * y;
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const depth = cp * y1 - sp * z, z2 = sp * y1 + cp * z;
      const D = 6 * this.radius;
      const k = this.zoom * D / (D + depth);
      return [this._cx + this.pan[0] + k * x1, this._cy + this.pan[1] - k * z2, depth];
    }
    viewDir() {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      return [-sy * cp, -cy * cp, sp];
    }
    request() {
      if (this._dirty) return;
      this._dirty = true;
      requestAnimationFrame((t) => this._frame(t));
    }
    startAnimation() {
      if (this.animating) return;
      this.animating = true; this._t0 = null; this.request();
    }
    stopAnimation() { this.animating = false; this.time = 0; this.request(); }
    _frame(t) {
      this._dirty = false;
      if (!this.wrap.isConnected) { this.animating = false; return; }
      if (this.animating) {
        if (this._t0 == null) this._t0 = t - this.time * 1000;
        this.time = (t - this._t0) / 1000;
      }
      this.render();
      if (this.animating) this.request();
    }
    render() {
      const cv = this.canvas, r = cv.getBoundingClientRect();
      if (r.width < 2) return;
      const dpr = window.devicePixelRatio || 1;
      if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) {
        cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
        if (this._fitted && !this._userMoved) this.fit(this._fitted.points, this._fitted.margin);
      }
      this._cx = r.width / 2; this._cy = r.height / 2;
      const ctx = this.ctx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, r.width, r.height);
      this.items = [];
      if (this.build) this.build(this);
      const vd = this.viewDir();
      const list = this.items;
      for (const it of list) {
        it.sp = it.pts.map((p) => this.project(p));
        let d = 0; for (const q of it.sp) d += q[2];
        it.depth = d / it.sp.length + it.bias * this.radius;
      }
      list.sort((a, b) => b.depth - a.depth);
      this._screenPoints = [];
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const it of list) {
        if (it.k === 'p') this._drawPoly(ctx, it, vd);
        else if (it.k === 'l') {
          ctx.globalAlpha = it.alpha;
          ctx.strokeStyle = it.color; ctx.lineWidth = it.lw;
          ctx.setLineDash(it.dash || []);
          ctx.beginPath(); ctx.moveTo(it.sp[0][0], it.sp[0][1]); ctx.lineTo(it.sp[1][0], it.sp[1][1]); ctx.stroke();
          ctx.setLineDash([]); ctx.globalAlpha = 1;
        } else if (it.k === 'o') this._drawPoint(ctx, it);
        else if (it.k === 't') {
          ctx.font = it.font; ctx.fillStyle = it.color; ctx.textAlign = it.align; ctx.textBaseline = 'middle';
          ctx.fillText(it.txt, it.sp[0][0] + it.dx, it.sp[0][1] + it.dy);
        }
      }
    }
    _drawPoly(ctx, it, vd) {
      let col = it.color;
      if (it.shade && it.pts.length >= 3) {
        const n = cross(sub(it.pts[1], it.pts[0]), sub(it.pts[2], it.pts[0]));
        const c = Math.abs(n[0] * vd[0] + n[1] * vd[1] + n[2] * vd[2]) / norm(n);
        const f = 0.58 + 0.42 * c;
        const rgb = Array.isArray(col) ? col : SC.hex(col);
        col = SC.rgb([rgb[0] * f, rgb[1] * f, rgb[2] * f]);
      } else if (Array.isArray(col)) col = SC.rgb(col);
      ctx.globalAlpha = it.alpha;
      ctx.beginPath();
      it.sp.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
      if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.lw; ctx.stroke(); }
      else if (it.alpha >= 0.99) { ctx.strokeStyle = col; ctx.lineWidth = 0.6; ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    _drawPoint(ctx, it) {
      const [x, y] = it.sp[0];
      ctx.globalAlpha = it.alpha;
      if (it.ring) {
        ctx.strokeStyle = it.ring; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(x, y, it.r + 4, 0, 2 * Math.PI); ctx.stroke();
      }
      ctx.fillStyle = it.color;
      ctx.beginPath();
      if (it.cross) {
        ctx.strokeStyle = it.color; ctx.lineWidth = 2;
        ctx.moveTo(x - it.r, y - it.r); ctx.lineTo(x + it.r, y + it.r);
        ctx.moveTo(x + it.r, y - it.r); ctx.lineTo(x - it.r, y + it.r); ctx.stroke();
      } else {
        if (it.square) ctx.rect(x - it.r, y - it.r, 2 * it.r, 2 * it.r);
        else ctx.arc(x, y, it.r, 0, 2 * Math.PI);
        ctx.fill();
        if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
      }
      if (it.label != null) {
        ctx.font = '600 11px Inter, Segoe UI, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = 'rgba(6,10,20,0.75)';
        const w = ctx.measureText(it.label).width;
        ctx.fillRect(x + it.r + 1, y - it.r - 14, w + 6, 14);
        ctx.fillStyle = it.labelColor; ctx.fillText(it.label, x + it.r + 4, y - it.r);
      }
      ctx.globalAlpha = 1;
      if (it.id != null) this._screenPoints.push({ x, y, r: it.r, id: it.id, depth: it.depth });
    }
    pick(mx, my) {
      let best = null;
      for (const p of this._screenPoints || []) {
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d <= p.r + 5 && (!best || d < best.d)) best = { ...p, d };
      }
      return best;
    }
    _bind() {
      const cv = this.canvas;
      let drag = null;
      cv.addEventListener('pointerdown', (e) => {
        cv.setPointerCapture(e.pointerId);
        drag = { x: e.clientX, y: e.clientY, moved: false, pan: e.shiftKey || e.button === 1 || e.button === 2 };
      });
      cv.addEventListener('pointermove', (e) => {
        const r = cv.getBoundingClientRect();
        if (!drag) {
          const hit = this.pick(e.clientX - r.left, e.clientY - r.top);
          cv.style.cursor = hit ? 'pointer' : 'grab';
          return;
        }
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
        drag.x = e.clientX; drag.y = e.clientY;
        if (drag.pan) { this.pan[0] += dx; this.pan[1] += dy; } else {
          this.yaw -= dx * 0.008;
          this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch + dy * 0.008));
        }
        this._userMoved = true;
        this.request();
      });
      cv.addEventListener('pointerup', (e) => {
        if (drag && !drag.moved && this.onPick) {
          const r = cv.getBoundingClientRect();
          const hit = this.pick(e.clientX - r.left, e.clientY - r.top);
          this.onPick(hit ? hit.id : null);
        }
        drag = null;
      });
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
      cv.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.zoom *= Math.exp(-e.deltaY * 0.0012);
        this._userMoved = true;
        this.request();
      }, { passive: false });
      cv.addEventListener('dblclick', () => {
        if (this._fitted) { this._userMoved = false; this.fit(this._fitted.points, this._fitted.margin); }
      });
    }
  }
  SC.View3D = View3D;

  /* ------------------------------------------------------------ 2D plots */
  /* Line plots on a canvas, in the style of the MUL2 web solver: a dark
     viewport, dashed grid, one curve per theory and, for through-the-thickness
     profiles, the plies drawn as horizontal bands behind the curves.
     spec = { title, xlabel, ylabel, series: [{name, pts:[[x,y]], color, dash, lw, marker}],
              bands: [{y0, y1, color, label}], xlim, ylim, legend, hlines, vlines, equal } */
  class Plot2D {
    constructor(cls) {
      this.canvas = h('canvas');
      this.wrap = h('div.plot-wrap' + (cls ? '.' + cls : ''), this.canvas);
      this.spec = null;
      new ResizeObserver(() => this.draw()).observe(this.wrap);
    }
    set(spec) { this.spec = spec; this.draw(); }
    draw() {
      const s = this.spec, cv = this.canvas, r = cv.getBoundingClientRect();
      if (!s || r.width < 4) return;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = r.width, H = r.height;
      ctx.clearRect(0, 0, W, H);
      const padL = s.padL || 56, padR = 12, padT = s.title ? 26 : 12, padB = s.xlabel ? 40 : 26;
      // ranges
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      (s.series || []).forEach((se) => se.pts.forEach((p) => {
        if (!p || !isFinite(p[0]) || !isFinite(p[1])) return;
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
      }));
      (s.bands || []).forEach((b) => { y0 = Math.min(y0, b.y0, b.y1); y1 = Math.max(y1, b.y0, b.y1); });
      if (s.xlim) { x0 = s.xlim[0]; x1 = s.xlim[1]; }
      if (s.ylim) { y0 = s.ylim[0]; y1 = s.ylim[1]; }
      if (!isFinite(x0)) { x0 = 0; x1 = 1; }
      if (!isFinite(y0)) { y0 = 0; y1 = 1; }
      if (x1 - x0 < 1e-30) { const d = Math.abs(x0) * 0.1 || 1; x0 -= d; x1 += d; }
      if (y1 - y0 < 1e-30) { const d = Math.abs(y0) * 0.1 || 1; y0 -= d; y1 += d; }
      if (!s.xlim && s.xzero !== false) { if (x0 > 0 && x0 < 0.35 * x1) x0 = 0; if (x1 < 0 && x1 > 0.35 * x0) x1 = 0; }
      if (!s.xlim) { const m = 0.06 * (x1 - x0); x0 -= m; x1 += m; }
      if (!s.ylim && !s.bands) { const m = 0.06 * (y1 - y0); y0 -= m; y1 += m; }
      const X = (v) => padL + (v - x0) / (x1 - x0) * (W - padL - padR);
      const Y = (v) => H - padB - (v - y0) / (y1 - y0) * (H - padT - padB);
      this._map = { X, Y, x0, x1, y0, y1, padL, padR, padT, padB, W, H };
      // background
      ctx.fillStyle = s.bg || 'rgba(8,14,28,0.9)';
      ctx.fillRect(padL, padT, W - padL - padR, H - padT - padB);
      (s.bands || []).forEach((b) => {
        ctx.fillStyle = b.color;
        const ya = Y(b.y1), yb = Y(b.y0);
        ctx.fillRect(padL, ya, W - padL - padR, yb - ya);
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(padL, yb); ctx.lineTo(W - padR, yb); ctx.stroke();
        if (b.label) {
          ctx.font = '600 10.5px Inter, sans-serif';
          const tw = ctx.measureText(b.label).width;
          ctx.fillStyle = 'rgba(6,10,20,0.6)';
          ctx.fillRect(W - padR - tw - 10, (ya + yb) / 2 - 8, tw + 8, 16);
          ctx.fillStyle = '#c9d4ee'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
          ctx.fillText(b.label, W - padR - 6, (ya + yb) / 2);
        }
      });
      // grid and ticks
      ctx.font = '10.5px JetBrains Mono, Consolas, monospace';
      ctx.fillStyle = '#8b9cc0'; ctx.strokeStyle = 'rgba(139,156,192,0.16)'; ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      const xt = niceTicks(x0, x1, Math.max(3, Math.floor((W - padL) / 90)));
      const yt = niceTicks(y0, y1, Math.max(3, Math.floor((H - padB) / 42)));
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const xtl = s.xticks ? s.xticks.filter((q) => q.v >= x0 && q.v <= x1) : xt.map((v) => ({ v, t: tick(v) }));
      xtl.forEach((q) => { const x = X(q.v); ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke(); ctx.fillText(q.t, x, H - padB + 5); });
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      const ytl = s.yticks ? s.yticks.filter((q) => q.v >= y0 && q.v <= y1) : yt.map((v) => ({ v, t: tick(v) }));
      ytl.forEach((q) => { const y = Y(q.v); ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke(); ctx.fillText(q.t, padL - 6, y); });
      ctx.setLineDash([]);
      // zero lines
      ctx.strokeStyle = 'rgba(200,210,235,0.35)';
      if (x0 < 0 && x1 > 0) { ctx.beginPath(); ctx.moveTo(X(0), padT); ctx.lineTo(X(0), H - padB); ctx.stroke(); }
      if (y0 < 0 && y1 > 0 && !s.bands) { ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(W - padR, Y(0)); ctx.stroke(); }
      (s.vlines || []).forEach((v) => { ctx.strokeStyle = v.color || '#facc15'; ctx.setLineDash(v.dash || [5, 4]); ctx.beginPath(); ctx.moveTo(X(v.x), padT); ctx.lineTo(X(v.x), H - padB); ctx.stroke(); ctx.setLineDash([]); });
      (s.hlines || []).forEach((v) => { ctx.strokeStyle = v.color || '#facc15'; ctx.setLineDash(v.dash || [5, 4]); ctx.beginPath(); ctx.moveTo(padL, Y(v.y)); ctx.lineTo(W - padR, Y(v.y)); ctx.stroke(); ctx.setLineDash([]); });
      ctx.strokeStyle = 'rgba(139,156,192,0.5)';
      ctx.strokeRect(padL, padT, W - padL - padR, H - padT - padB);
      // series
      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, W - padL - padR, H - padT - padB); ctx.clip();
      (s.series || []).forEach((se) => {
        ctx.strokeStyle = se.color; ctx.lineWidth = se.lw || 2; ctx.setLineDash(se.dash || []);
        if (se.line !== false) {
          ctx.beginPath();
          let pen = false;
          se.pts.forEach((p) => {
            if (p == null || !isFinite(p[0]) || !isFinite(p[1])) { pen = false; return; }
            if (pen) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1]));
            pen = true;
          });
          ctx.stroke();
        }
        ctx.setLineDash([]);
        if (se.marker) {
          ctx.fillStyle = se.color;
          const step = se.markEvery || 1;
          se.pts.forEach((p, i) => {
            if (i % step || p == null) return;
            ctx.beginPath();
            if (se.marker === 's') ctx.rect(X(p[0]) - 3, Y(p[1]) - 3, 6, 6); else ctx.arc(X(p[0]), Y(p[1]), se.msize || 3, 0, 2 * Math.PI);
            if (se.hollow) { ctx.lineWidth = 1.4; ctx.stroke(); } else ctx.fill();
          });
        }
      });
      ctx.restore();
      // labels
      ctx.fillStyle = '#c9d4ee'; ctx.font = '600 12px Inter, sans-serif';
      if (s.title) { ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(s.title, padL, 6); }
      ctx.font = '11.5px Inter, sans-serif'; ctx.fillStyle = '#8b9cc0';
      if (s.xlabel) { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(s.xlabel, padL + (W - padL - padR) / 2, H - 4); }
      if (s.ylabel) {
        ctx.save(); ctx.translate(12, padT + (H - padT - padB) / 2); ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.ylabel, 0, 0); ctx.restore();
      }
      if (s.legend !== false && (s.series || []).some((se) => se.name)) {
        ctx.font = '11px Inter, sans-serif';
        const items = s.series.filter((se) => se.name);
        let lx = padL + 8, ly = padT + 8;
        const lw = Math.max(...items.map((se) => ctx.measureText(se.name).width)) + 34;
        if (s.legendPos === 'right') lx = W - padR - lw - 8 - (s.bands && W - padL - padR > lw + 140 ? 90 : 0);
        lx = Math.max(padL + 6, lx);
        ctx.fillStyle = 'rgba(6,10,20,0.72)';
        ctx.fillRect(lx - 4, ly - 4, lw + 8, items.length * 16 + 6);
        items.forEach((se, i) => {
          const yy = ly + i * 16 + 6;
          ctx.strokeStyle = se.color; ctx.lineWidth = se.lw || 2; ctx.setLineDash(se.dash || []);
          ctx.beginPath(); ctx.moveTo(lx, yy); ctx.lineTo(lx + 22, yy); ctx.stroke(); ctx.setLineDash([]);
          if (se.marker) { ctx.fillStyle = se.color; ctx.beginPath(); ctx.arc(lx + 11, yy, 3, 0, 2 * Math.PI); ctx.fill(); }
          ctx.fillStyle = '#e8ecf4'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(se.name, lx + 28, yy);
        });
      }
      if (s.after) s.after(ctx, this._map);
    }
  }
  function niceTicks(a, b, n) {
    const span = b - a; if (!(span > 0)) return [a];
    const step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const f = step0 / mag;
    const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
    const out = [];
    for (let v = Math.ceil(a / step) * step; v <= b + 1e-9 * step; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return out;
  }
  function tick(v) {
    const a = Math.abs(v);
    if (a === 0) return '0';
    if (a < 1e-3 || a >= 1e5) return v.toExponential(1);
    return (+v.toPrecision(4)).toString();
  }
  SC.Plot2D = Plot2D;

  /* ------------------------------------------------------------ a plain 2D canvas */
  /** canvas that redraws itself with draw(ctx, W, H) on resize */
  SC.canvas2d = function (cls, draw) {
    const cv = h('canvas');
    const wrap = h('div.plot-wrap' + (cls ? '.' + cls : ''), cv);
    const redraw = () => {
      const r = cv.getBoundingClientRect();
      if (r.width < 4) return;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, r.width, r.height);
      wrap.draw(ctx, r.width, r.height);
    };
    wrap.draw = draw;
    wrap.redraw = redraw;
    wrap.canvas = cv;
    new ResizeObserver(redraw).observe(wrap);
    return wrap;
  };

  /** HTML matrix with a heat-map background: rows of numbers */
  SC.matrixView = function (M, o = {}) {
    const max = o.max || Math.max(1e-30, ...M.flat().map(Math.abs));
    const t = h('table.mat');
    if (o.colHead) t.appendChild(h('tr', h('th'), o.colHead.map((c) => h('th', c))));
    M.forEach((row, i) => t.appendChild(h('tr', o.rowHead ? h('th', o.rowHead[i]) : null, row.map((v, j) => {
      const u = v / max;
      const c = SC.diverging(u);
      const td = h('td', o.fmt ? o.fmt(v) : SC.fmt(v, 2));
      td.style.background = Math.abs(u) < 1e-9 ? 'transparent' : SC.rgb(c, 0.18 + 0.55 * Math.min(1, Math.abs(u)));
      if (o.hl && o.hl(i, j, v)) td.classList.add('hlc');
      return td;
    }))));
    return t;
  };
})(window.SC);
