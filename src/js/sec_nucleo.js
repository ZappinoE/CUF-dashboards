/* Dashboard: the fundamental nucleus. From the PVD to the 3x3 nucleus
   K^{ij tau s}; every term is generated from the strain operator, so the
   expressions shown are exactly the ones the solver of dashboard 8 uses. */
'use strict';

(function (SC) {
  const h = SC.h, FN = SC.FN, BEAM = SC.BEAM;
  const VO = ['xx', 'yy', 'zz', 'yz', 'xz', 'xy'];
  const COMP = ['x', 'y', 'z'];
  /* strain operator per displacement column: [Voigt row, F derivative, N derivative]
     1D: F(x, z) derivatives 0 F, 1 F,x, 2 F,z ; N(y): 0 N, 1 N,y
     2D: F(z): 0 F, 1 F,z ; N(x, y): 0 N, 1 N,x, 2 N,y */
  const B2D = [
    [[0, 0, 1], [4, 1, 0], [5, 0, 2]],
    [[1, 0, 2], [3, 1, 0], [5, 0, 1]],
    [[2, 1, 0], [3, 0, 2], [4, 0, 1]],
  ];
  const MODELS = {
    '1d': { B: FN.B1D, Fd: ['', ',x', ',z'], Nd: ['', ',y'], dF: [null, 'x', 'z'], dN: [null, 'y'], Fdom: 'Ω', Ndom: 'l', Fvar: '(x,z)', Nvar: '(y)' },
    '2d': { B: B2D, Fd: ['', ',z'], Nd: ['', ',x', ',y'], dF: [null, 'z'], dN: [null, 'x', 'y'], Fdom: 'h', Ndom: 'Ω', Fvar: '(z)', Nvar: '(x,y)' },
  };
  const isoC = (p, q) => {
    if (p < 3 && q < 3) return p === q ? '(λ+2G)' : 'λ';
    if (p === q) return 'G';
    return null;
  };
  const orthoC = (p, q) => {
    if (p < 3 && q < 3) return 'C' + SC.sub(String(Math.min(p, q) + 1) + String(Math.max(p, q) + 1));
    if (p === q) return 'C' + SC.sub(String(p + 1) + String(p + 1));
    return null;
  };

  /** the terms of k_ba: list of {c, fs, ft, nj, ni, dv: [virtual derivative], dr: [real derivative]} */
  function terms(model, b, a, mat) {
    const M = MODELS[model], out = [];
    M.B[b].forEach(([p, gs, hj]) => M.B[a].forEach(([q, gt, hi]) => {
      const c = (mat === 'iso' ? isoC : orthoC)(p, q);
      if (!c) return;
      out.push({ c, p, q, fs: gs, ft: gt, nj: hj, ni: hi,
        dv: model === '1d' ? (gs ? M.dF[gs] : M.dN[hj]) : (gs ? M.dF[gs] : M.dN[hj]),
        dr: model === '1d' ? (gt ? M.dF[gt] : M.dN[hi]) : (gt ? M.dF[gt] : M.dN[hi]) });
    }));
    return out;
  }

  SC.sections.push({
    id: 'nucleo', title: 'Il nucleo fondamentale', sub: 'Dal PVD alla matrice 3×3 invariante Kⁱʲᵗˢ',
    kicker: 'Carrera Unified Formulation · fundamental nucleus',
    lead: 'Sostituendo u = Fτ Nᵢ uτᵢ nel principio dei lavori virtuali, la matrice di rigidezza si scrive con un solo blocco 3×3, il nucleo fondamentale. La sua forma non dipende dalla teoria (Fτ) né dall’elemento (Nᵢ): cambiano solo gli integrali. Clicca un termine del nucleo.',
    mount(body) {
      const st = { step: 5, model: '1d', mat: 'iso', b: 0, a: 0, N: 1, nn: 2, s: 0, t: 0, j: 0, i: 0 };

      /* ---------------- the derivation in steps */
      const STEPS = [
        { t: 'PVD', f: 'δL<sub>int</sub> = ∫<sub>V</sub> δε<sup>T</sup> σ dV', d: 'Principio dei lavori virtuali: il lavoro virtuale interno è uguale a quello dei carichi esterni (e delle forze d’inerzia nel caso dinamico).' },
        { t: 'Geometria', f: 'ε = D u', d: 'Le equazioni geometriche legano le 6 deformazioni alle 3 componenti di spostamento. D è un operatore differenziale 6×3 (slide «Equazioni geometriche»).' },
        { t: 'Legame', f: 'σ = C ε', d: 'La legge di Hooke 3D completa: C è 6×6, con le costanti E, ν, G del materiale (anche ortotropo, ruotato).' },
        { t: 'CUF + FEM', f: 'u = F<sub>τ</sub> N<sub>i</sub> u<sub>τi</sub> &nbsp; δu = F<sub>s</sub> N<sub>j</sub> δu<sub>sj</sub>', d: 'Lo spostamento è il prodotto delle funzioni della teoria strutturale Fτ e delle funzioni di forma Nᵢ. Lo stesso per lo spostamento virtuale, con indici s e j.' },
        { t: 'Sostituzione', f: 'δL<sub>int</sub> = δu<sub>sj</sub><sup>T</sup> ∫<sub>V</sub> N<sub>j</sub> F<sub>s</sub> D<sup>T</sup> C D F<sub>τ</sub> N<sub>i</sub> dV u<sub>τi</sub>', d: 'ε = D(Fτ Nᵢ) uτᵢ e δεᵀ = δuₛⱼᵀ (D Fₛ Nⱼ)ᵀ: le dimensioni sono 3×6 · 6×6 · 6×3 = 3×3.' },
        { t: 'Nucleo', f: 'K<sup>ijτs</sup> = ∫<sub>V</sub> N<sub>j</sub> F<sub>s</sub> D<sup>T</sup> C D F<sub>τ</sub> N<sub>i</sub> dV &nbsp; (3×3)', d: 'Il nucleo fondamentale: 9 termini scritti una volta per tutte. Con quattro cicli su τ, s, i, j si costruisce la matrice di qualsiasi modello 1D, 2D o 3D.' },
      ];
      const flow = h('div.flow'), stepNote = h('div.note');
      const buildFlow = () => {
        flow.innerHTML = '';
        STEPS.forEach((s, k) => {
          const b = h('div.fbox' + (k === st.step ? '.on' : ''), h('b', (k + 1) + '. ' + s.t), h('div.formula', { html: s.f }));
          b.addEventListener('click', () => { st.step = k; buildFlow(); });
          flow.appendChild(b);
        });
        stepNote.textContent = STEPS[st.step].d;
      };

      /* ---------------- the 3x3 nucleus and its terms */
      const nucBox = h('div.nuc'), exprBox = h('div.expr'), strongBox = h('div.expr');
      const buildNuc = () => {
        nucBox.innerHTML = '';
        for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
          const btn = h('button' + (st.b === b && st.a === a ? '.on' : ''), { html: 'k<sub>' + COMP[b] + COMP[a] + '</sub>' });
          btn.addEventListener('click', () => { st.b = b; st.a = a; buildNuc(); numeric(); });
          nucBox.appendChild(btn);
        }
        const M = MODELS[st.model];
        const T = terms(st.model, st.b, st.a, st.mat);
        exprBox.innerHTML = `<div class="mtitle">Forma debole: k<sub>${COMP[st.b]}${COMP[st.a]}</sub><sup>ijτs</sup> =</div>` + T.map((t, k) => {
          const F = `∫<sub>${M.Fdom}</sub> <span class="f">F<sub>s${M.Fd[t.fs]}</sub> F<sub>τ${M.Fd[t.ft]}</sub></span> d${M.Fdom}`;
          const N = `∫<sub>${M.Ndom}</sub> <span class="n">N<sub>j${M.Nd[t.nj]}</sub> N<sub>i${M.Nd[t.ni]}</sub></span> d${M.Ndom}`;
          return `<span class="t">${k ? '+ ' : ''}<span class="c">${t.c}</span> ${st.model === '1d' ? F + ' · ' + N : N + ' · ' + F}</span>`;
        }).join('<br>');
        strongBox.innerHTML = `<div class="mtitle">Forma forte (equilibrio 3D): k<sub>${COMP[st.b]}${COMP[st.a]}</sub> =</div>` +
          T.map((t, k) => `<span class="t">− <span class="c">${t.c}</span> ∂<sub>${t.dv}</sub>∂<sub>${t.dr}</sub></span>`).join(' ') +
          '<p class="small muted" style="margin-top:8px;font-family:Inter,sans-serif">Ogni derivata ∂ₐ∂_b dell’operatore di equilibrio diventa, nella forma debole, un prodotto di derivate: quelle rispetto alle coordinate della ' +
          (st.model === '1d' ? 'sezione (x, z) cadono su F, quella rispetto all’asse (y) cade su N.' : 'spessore (z) cadono su F, quelle nel piano (x, y) cadono su N.') + '</p>';
      };

      /* ---------------- numeric block for a beam */
      const numBox = h('div'), numCtl = h('div');
      const numeric = () => {
        if (st.model !== '1d') { numBox.innerHTML = ''; numBox.appendChild(h('p.small.muted', 'Il calcolo numerico del blocco è disponibile per il modello 1D (trave).')); return; }
        const sec = { type: 'rect', b: 1, h: 1 };
        const E = 1, nu = 0.3;
        const C = st.mat === 'iso' ? SC.MAT.C({ iso: true, E, nu }) : SC.MAT.C(SC.MAT.lib.cfrp).map((r) => r.map((v) => v / 181e9));
        const SI = BEAM.secInt(st.N, sec), A = BEAM.axisInt(st.nn, 1);
        const s = Math.min(st.s, SI.M - 1), t = Math.min(st.t, SI.M - 1);
        const K = FN.nucleus1D(C, SI.S[s][t], A[Math.min(st.j, st.nn - 1)][Math.min(st.i, st.nn - 1)]);
        numBox.innerHTML = '';
        numBox.appendChild(h('div.mtitle', { html: `K<sup>i=${st.i + 1} j=${st.j + 1} τ=${t + 1} s=${s + 1}</sup> · F<sub>τ</sub> = ${SC.mono(...SI.terms[t])}, F<sub>s</sub> = ${SC.mono(...SI.terms[s])}` }));
        numBox.appendChild(SC.matrixView(K, { rowHead: ['x', 'y', 'z'], colHead: ['x', 'y', 'z'], fmt: (v) => (Math.abs(v) < 1e-12 ? '0' : v.toFixed(4)), hl: (i, j) => i === st.b && j === st.a }));
        numBox.appendChild(h('p.small.muted', `Sezione quadrata 1×1, elemento B${st.nn} di lunghezza 1, ${st.mat === 'iso' ? 'E = 1, ν = 0.3' : 'carbonio/epossidica (C/E₁)'}. Il blocco è calcolato con gli stessi integrali del solutore della dashboard 8.`));
      };
      const buildNumCtl = () => {
        numCtl.innerHTML = '';
        const M = (st.N + 1) * (st.N + 2) / 2;
        const terms2 = SC.EXP.taylor2(st.N);
        const chips = (val, set) => SC.seg(terms2.map((m, k) => ({ v: k, t: SC.mono(...m) })), Math.min(val, M - 1), (v) => { set(v); numeric(); });
        numCtl.appendChild(h('div.row',
          SC.control('Ordine TE', SC.seg([1, 2, 3].map((v) => ({ v, t: 'TE' + v })), st.N, (v) => { st.N = v; buildNumCtl(); numeric(); })),
          SC.control('Elemento', SC.seg([2, 3, 4].map((v) => ({ v, t: 'B' + v })), st.nn, (v) => { st.nn = v; st.i = Math.min(st.i, v - 1); st.j = Math.min(st.j, v - 1); buildNumCtl(); numeric(); }))));
        numCtl.appendChild(SC.control('τ (funzione F dello spostamento reale)', chips(st.t, (v) => { st.t = v; })));
        numCtl.appendChild(SC.control('s (funzione F dello spostamento virtuale)', chips(st.s, (v) => { st.s = v; })));
        const nodes = Array.from({ length: st.nn }, (_, k) => ({ v: k, t: String(k + 1) }));
        numCtl.appendChild(h('div.row',
          SC.control('Nodo i', SC.seg(nodes, st.i, (v) => { st.i = v; numeric(); })),
          SC.control('Nodo j', SC.seg(nodes, st.j, (v) => { st.j = v; numeric(); }))));
      };

      const ctrl = h('div.card',
        h('h3', 'Modello e materiale'),
        SC.control('Modello', SC.seg([{ v: '1d', t: 'Trave 1D' }, { v: '2d', t: 'Piastra 2D' }], st.model, (v) => { st.model = v; buildNuc(); numeric(); })),
        SC.control('Materiale', SC.seg([{ v: 'iso', t: 'Isotropo (λ, G)' }, { v: 'orto', t: 'Ortotropo (Cᵢⱼ)' }], st.mat, (v) => { st.mat = v; buildNuc(); numeric(); })),
        h('div.formula', { html: 'λ = Eν / ((1+ν)(1−2ν)) &nbsp; G = E / (2(1+ν))' }),
        h('p.small.muted', 'Ordine di Voigt: 1 = xx, 2 = yy, 3 = zz, 4 = yz, 5 = xz, 6 = xy.'));

      buildFlow();
      body.appendChild(h('div.card', h('h3', 'La derivazione in sei passi', h('span.slidetag', 'slide 29-35')), flow, stepNote));
      body.appendChild(h('div.grid.stage', { style: { marginTop: '16px' } },
        h('div',
          h('div.card', h('h3', 'Il nucleo fondamentale', h('span.slidetag', 'slide 36-38')),
            h('div', { style: { display: 'flex', gap: '22px', flexWrap: 'wrap', alignItems: 'flex-start' } },
              h('div', nucBox, h('p.small.muted', { style: { maxWidth: '240px' } }, 'Riga: componente dello spostamento virtuale (s, j). Colonna: dello spostamento reale (τ, i).')),
              h('div', { style: { flex: '1 1 380px', minWidth: 0 } }, exprBox))),
          h('div.card', { style: { marginTop: '12px' } }, h('h3', 'Forma forte e forma debole'), strongBox)),
        ctrl));
      body.appendChild(h('div.grid.two', { style: { marginTop: '16px' } },
        h('div.card', h('h3', 'Il nucleo in numeri'), numCtl),
        h('div.card', h('h3', 'Blocco 3×3 calcolato'), numBox,
          h('div.note', { html: 'Il blocco non cambia dimensione con la teoria: TE1, TE3 o Lagrange producono sempre blocchi 3×3. Aumentare N aumenta solo il numero di coppie (τ, s), cioè il numero di blocchi da assemblare.' }))));
      buildNuc(); buildNumCtl(); numeric();
    },
  });
})(window.SC);
