/* Dashboard: Taylor expansions and computational cost. The Pascal triangle of
   the monomials, the number of unknowns of a TE model and the comparison of the
   degrees of freedom of 1D, 2D and 3D models of the same structure. */
'use strict';

(function (SC) {
  const h = SC.h;
  const M1 = (N) => (N + 1) * (N + 2) / 2;

  SC.sections.push({
    id: 'taylor', title: 'Espansioni di Taylor e DOF', sub: 'Il triangolo dei monomi e il costo di 1D, 2D, 3D',
    kicker: 'Modelli cinematici avanzati · TE e costo computazionale',
    lead: 'L’ordine N dell’espansione è un parametro del modello, come la mesh. Per la trave si usano tutti i monomi xᵃzᵇ con a + b ≤ N (triangolo di Pascal), per la piastra le potenze zⁿ. Quanto costa raffinare la teoria rispetto a passare a un modello 2D o 3D?',
    mount(body) {
      const st = { N: 2, dim: '1d', L: 10, b: 1, hh: 0.2, ne: 10, AR: 10, nt: 4 };

      /* ---------------- Pascal triangle */
      const tri = h('div.pascal');
      const NMAX = 7;
      const buildTri = () => {
        tri.innerHTML = '';
        let idx = 0;
        for (let n = 0; n <= NMAX; n++) {
          const row = h('div.prow', h('span.ord', 'N = ' + n));
          for (let b = 0; b <= n; b++) {
            const a = n - b;
            idx++;
            const in1 = n <= st.N;
            const on = in1 && (st.dim === '1d' || a === 0);
            const lab = st.dim === '1d' ? SC.mono(a, b) : SC.mono(a, b);
            row.appendChild(h('span.pt' + (on ? '.on' : '') + (st.dim === '2d' && a > 0 ? '.off2' : ''), lab, h('span.k', st.dim === '1d' ? 'F' + SC.sub(idx) : (a === 0 ? 'F' + SC.sub(n + 1) : ''))));
          }
          const cnt = st.dim === '1d' ? M1(n) : n + 1;
          row.appendChild(h('span.cnt', n <= st.N ? `M = ${cnt}, ${3 * cnt} DOF/nodo` : ''));
          tri.appendChild(row);
        }
      };

      /* ---------------- cost */
      const stats = h('div.stats.s4');
      const plot = new SC.Plot2D('h360');
      const dof = () => {
        const nodes1 = 3 * st.ne + 1;
        const one = (N) => nodes1 * 3 * M1(N);
        // 2D: Q9 elements, 4 across the width, square in plan
        const nb = 4, e2 = st.b / nb, nL2 = Math.ceil(st.L / e2);
        const nodes2 = (2 * nb + 1) * (2 * nL2 + 1);
        const two = (N) => nodes2 * 3 * (N + 1);
        // 3D: linear hexahedra, nt through the height, aspect ratio <= AR
        const e = st.hh / st.nt;
        const nx = Math.max(st.nt, Math.ceil(st.b / (st.AR * e))), ny = Math.ceil(st.L / (st.AR * e));
        const three = 3 * (nx + 1) * (ny + 1) * (st.nt + 1);
        return { one, two, three, nodes1, nodes2, nx, ny };
      };
      const update = () => {
        buildTri();
        const D = dof();
        const Ns = [0, 1, 2, 3, 4, 5, 6, 7, 8];
        plot.set({ title: 'Gradi di libertà (scala logaritmica)', xlabel: 'ordine di espansione N', ylabel: 'log₁₀ DOF', xlim: [0, 8], xzero: false, legendPos: 'right',
          series: [
            { name: `1D TE N (${st.ne} el. B4)`, pts: Ns.map((N) => [N, Math.log10(D.one(N))]), color: '#638cff', marker: 'o', lw: 2.4 },
            { name: '2D TE N (Q9)', pts: Ns.map((N) => [N, Math.log10(D.two(N))]), color: '#34d399', marker: 's', dash: [6, 4] },
            { name: `3D brick (AR ≤ ${st.AR})`, pts: [[0, Math.log10(D.three)], [8, Math.log10(D.three)]], color: '#f87171', dash: [3, 3], lw: 2 },
          ],
          vlines: [{ x: st.N, color: '#facc15' }] });
        stats.innerHTML = '';
        stats.appendChild(SC.stat(st.dim === '1d' ? M1(st.N) : st.N + 1, 'termini Fτ'));
        stats.appendChild(SC.stat(D.one(st.N).toLocaleString('it-IT'), 'DOF trave TE' + st.N, '#638cff'));
        stats.appendChild(SC.stat(D.two(st.N).toLocaleString('it-IT'), 'DOF piastra TE' + st.N, '#34d399'));
        stats.appendChild(SC.stat(D.three.toLocaleString('it-IT'), 'DOF solido 3D', '#f87171'));
        meshTxt.textContent = `3D: ${D.nx} × ${D.ny} × ${st.nt} brick (lato in altezza ${SC.fmt(st.hh / st.nt * 1000, 1)} mm, AR ≤ ${st.AR}); 2D: ${D.nodes2} nodi Q9; 1D: ${D.nodes1} nodi lungo l’asse.`;
      };
      const meshTxt = h('p.small.muted');

      const ctrl = h('div.card',
        h('h3', 'Espansione'),
        SC.control('Modello', SC.seg([{ v: '1d', t: 'Trave: F(x, z)' }, { v: '2d', t: 'Piastra: F(z)' }], st.dim, (v) => { st.dim = v; update(); })),
        SC.sliderRow('Ordine N', 0, 7, 1, st.N, (v) => { st.N = v; update(); }, (v) => 'TE' + v),
        h('h3', { style: { marginTop: '12px' } }, 'Struttura (sezione rettangolare piena)'),
        SC.sliderRow('Lunghezza L [m]', 1, 20, 0.5, st.L, (v) => { st.L = v; update(); }),
        SC.sliderRow('Larghezza b [m]', 0.1, 2, 0.05, st.b, (v) => { st.b = v; update(); }),
        SC.sliderRow('Altezza h [m]', 0.02, 1, 0.01, st.hh, (v) => { st.hh = v; update(); }),
        SC.sliderRow('Elementi B4 lungo l’asse', 1, 40, 1, st.ne, (v) => { st.ne = v; update(); }),
        SC.sliderRow('Elementi 3D nello spessore', 1, 10, 1, st.nt, (v) => { st.nt = v; update(); }),
        SC.sliderRow('Rapporto d’aspetto massimo 3D', 1, 20, 1, st.AR, (v) => { st.AR = v; update(); }));

      body.appendChild(h('div.grid.stage',
        h('div',
          h('div.card', h('h3', 'Triangolo dei monomi', h('span.slidetag', 'slide 21')), tri,
            h('div.formula', { html: 'Trave: u = F<sub>τ</sub>(x, z) u<sub>τ</sub>(y), &nbsp; M = (N+1)(N+2)/2 &nbsp;&nbsp;&nbsp; Piastra: u = F<sub>τ</sub>(z) u<sub>τ</sub>(x, y), &nbsp; M = N + 1' })),
          h('div.card', { style: { marginTop: '12px' } }, h('h3', '1D vs 2D vs 3D', h('span.slidetag', 'slide 14-15')), stats, plot.wrap, meshTxt)),
        ctrl));
      body.appendChild(h('div.note', { html: 'Nel 3D il rapporto d’aspetto (≤ 10 secondo le best practice) obbliga a elementi piccoli in tutte le direzioni quando una dimensione è sottile: i DOF esplodono. Il modello 1D raffinato aumenta i DOF solo dove serve, nella sezione, e resta ordini di grandezza più leggero.' }));
      update();
    },
  });
})(window.SC);
