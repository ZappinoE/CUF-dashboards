/* CUF dashboards - numerical engine.

   LA      dense / banded linear algebra and eigenvalues
   MAT     materials: 3D orthotropic stiffness, rotation, reduced (plane stress) coefficients
   EXP     expansions: Taylor (TE) monomials, Lagrange polynomials, Gauss points
   FN      the fundamental nucleus written once for any F_tau and N_i
   BEAM    a CUF 1D finite element solver (TE cross-section, B2/B3/B4 along the axis)
   NAVIER  closed-form CUF solution of simply supported cross-ply plates
           (ESL Taylor, layer-wise Lagrange, FSDT and CLT as particular cases)

   Notation of the book (Carrera, Cinefra, Petrolo, Zappino, Wiley 2014):
   beam axis y, cross-section x-z; plate mid-surface x-y, thickness z.
   Voigt order of strains and stresses: xx, yy, zz, yz, xz, xy. */
'use strict';

(function (SC) {
  /* ============================================================ LA */
  const LA = {};

  /** solve A x = b, A symmetric positive definite (array of rows), in place copy */
  LA.cholSolve = function (A, b) {
    const n = A.length;
    const L = A.map((r) => Float64Array.from(r));
    for (let j = 0; j < n; j++) {
      let d = L[j][j];
      for (let k = 0; k < j; k++) d -= L[j][k] * L[j][k];
      if (!(d > 0)) throw new Error('matrice non definita positiva');
      d = Math.sqrt(d); L[j][j] = d;
      for (let i = j + 1; i < n; i++) {
        let s = L[i][j];
        for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        L[i][j] = s / d;
      }
    }
    const y = Float64Array.from(b);
    for (let i = 0; i < n; i++) { let s = y[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * y[k]; y[i] = s / L[i][i]; }
    return y;
  };

  /** general solve with partial pivoting (small systems) */
  LA.solve = function (A, b) {
    const n = A.length;
    const M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      const d = M[c][c];
      if (Math.abs(d) < 1e-300) throw new Error('matrice singolare');
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / d;
        if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k]; x[i] = s / M[i][i]; }
    return x;
  };

  LA.inv = function (A) {
    const n = A.length;
    const out = A.map(() => new Array(n).fill(0));
    for (let c = 0; c < n; c++) {
      const e = new Array(n).fill(0); e[c] = 1;
      const x = LA.solve(A, e);
      for (let r = 0; r < n; r++) out[r][c] = x[r];
    }
    return out;
  };

  /** symmetric banded matrix: lower band stored row by row, half bandwidth bw */
  class Band {
    constructor(n, bw) { this.n = n; this.bw = bw; this.w = bw + 1; this.a = new Float64Array(n * (bw + 1)); }
    idx(i, j) { return i * this.w + (j - i + this.bw); }          // j <= i, i - j <= bw
    add(i, j, v) { if (j > i) { const t = i; i = j; j = t; } this.a[this.idx(i, j)] += v; }
    get(i, j) { if (j > i) { const t = i; i = j; j = t; } return i - j > this.bw ? 0 : this.a[this.idx(i, j)]; }
    /** clamp dof i: row and column zero, diagonal d */
    fix(i, d) {
      const n = this.n, bw = this.bw;
      for (let j = Math.max(0, i - bw); j <= i; j++) this.a[this.idx(i, j)] = 0;
      for (let k = i + 1; k <= Math.min(n - 1, i + bw); k++) this.a[this.idx(k, i)] = 0;
      this.a[this.idx(i, i)] = d;
    }
    mul(x) {
      const n = this.n, bw = this.bw, y = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const j0 = Math.max(0, i - bw);
        let s = 0;
        for (let j = j0; j <= i; j++) s += this.a[this.idx(i, j)] * x[j];
        y[i] += s;
        for (let j = j0; j < i; j++) y[j] += this.a[this.idx(i, j)] * x[i];
      }
      return y;
    }
    /** in-place Cholesky factorisation */
    factor() {
      const n = this.n, bw = this.bw, w = this.w, a = this.a;
      for (let i = 0; i < n; i++) {
        const j0 = Math.max(0, i - bw);
        for (let j = j0; j <= i; j++) {
          let s = a[i * w + (j - i + bw)];
          const k0 = Math.max(j0, j - bw);
          for (let k = k0; k < j; k++) s -= a[i * w + (k - i + bw)] * a[j * w + (k - j + bw)];
          if (j === i) {
            if (!(s > 0)) throw new Error('matrice di rigidezza non definita positiva (vincoli?)');
            a[i * w + bw] = Math.sqrt(s);
          } else a[i * w + (j - i + bw)] = s / a[j * w + bw];
        }
      }
      this.factored = true;
      return this;
    }
    solve(b) {
      const n = this.n, bw = this.bw, w = this.w, a = this.a;
      const y = Float64Array.from(b);
      for (let i = 0; i < n; i++) {
        let s = y[i];
        for (let k = Math.max(0, i - bw); k < i; k++) s -= a[i * w + (k - i + bw)] * y[k];
        y[i] = s / a[i * w + bw];
      }
      for (let i = n - 1; i >= 0; i--) {
        const yi = y[i] / a[i * w + bw];
        y[i] = yi;
        for (let k = Math.max(0, i - bw); k < i; k++) y[k] -= a[i * w + (k - i + bw)] * yi;
      }
      return y;
    }
  }
  LA.Band = Band;

  /** Jacobi eigenvalues of a symmetric matrix: {values, vectors (columns)} */
  LA.jacobi = function (S) {
    const n = S.length;
    const A = S.map((r) => r.slice());
    const V = A.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < 80; sweep++) {
      let off = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
      if (off < 1e-26) break;
      for (let p = 0; p < n; p++) {
        for (let q = p + 1; q < n; q++) {
          if (Math.abs(A[p][q]) < 1e-300) continue;
          const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
          const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
          const c = 1 / Math.sqrt(t * t + 1), s = t * c;
          for (let k = 0; k < n; k++) {
            const akp = A[k][p], akq = A[k][q];
            A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq;
          }
          for (let k = 0; k < n; k++) {
            const apk = A[p][k], aqk = A[q][k];
            A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk;
          }
          for (let k = 0; k < n; k++) {
            const vkp = V[k][p], vkq = V[k][q];
            V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq;
          }
        }
      }
    }
    return { values: A.map((r, i) => r[i]), vectors: V };
  };

  /** generalized symmetric eigenproblem K x = l M x (small, dense, M SPD) */
  LA.geig = function (K, M) {
    const n = K.length;
    // M = L L^T
    const L = M.map((r) => r.slice());
    for (let j = 0; j < n; j++) {
      let d = L[j][j];
      for (let k = 0; k < j; k++) d -= L[j][k] * L[j][k];
      d = Math.sqrt(Math.max(d, 1e-300)); L[j][j] = d;
      for (let i = j + 1; i < n; i++) {
        let s = L[i][j];
        for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        L[i][j] = s / d;
      }
      for (let i = 0; i < j; i++) L[i][j] = 0;
    }
    const Li = LA.inv(L);
    const T = Li.map((r) => K[0].map((_, j) => r.reduce((s, v, k) => s + v * K[k][j], 0)));
    const S = T.map((r) => Li.map((lr) => r.reduce((s, v, k) => s + v * lr[k], 0)));
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const m = 0.5 * (S[i][j] + S[j][i]); S[i][j] = S[j][i] = m; }
    const { values, vectors } = LA.jacobi(S);
    // x = L^-T y
    const X = [];
    for (let c = 0; c < n; c++) {
      const y = vectors.map((r) => r[c]);
      X.push(Li[0].map((_, i) => Li.reduce((s, row, k) => s + row[i] * y[k], 0)));
    }
    const order = values.map((v, i) => i).sort((a, b) => values[a] - values[b]);
    return { values: order.map((i) => values[i]), vectors: order.map((i) => X[i]) };
  };

  /** lowest nev modes of K x = l M x (K factored Band, M Band) by subspace iteration */
  LA.subspace = function (Kf, Mb, nev, iters = 40) {
    const n = Kf.n, p = Math.min(n, Math.max(2 * nev, nev + 8));
    let X = [];
    // starting vectors: diagonal of M plus pseudo-random fill
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
    for (let c = 0; c < p; c++) {
      const v = new Float64Array(n);
      for (let i = 0; i < n; i++) v[i] = (c === 0 ? 1 : rnd()) * (Mb.get(i, i) > 0 ? 1 : 0);
      X.push(v);
    }
    let lam = null, prev = null;
    for (let it = 0; it < iters; it++) {
      const Y = X.map((x) => Kf.solve(Mb.mul(x)));
      const KY = X.map((x) => Mb.mul(x));          // K Y = M X
      const MY = Y.map((y) => Mb.mul(y));
      const Kr = Y.map((yi) => KY.map((kj) => dot(yi, kj)));
      const Mr = Y.map((yi) => MY.map((mj) => dot(yi, mj)));
      for (let i = 0; i < p; i++) for (let j = 0; j < i; j++) {
        Kr[i][j] = Kr[j][i] = 0.5 * (Kr[i][j] + Kr[j][i]);
        Mr[i][j] = Mr[j][i] = 0.5 * (Mr[i][j] + Mr[j][i]);
      }
      const ev = LA.geig(Kr, Mr);
      X = ev.vectors.map((q) => {
        const v = new Float64Array(n);
        q.forEach((c, k) => { if (c) { const y = Y[k]; for (let i = 0; i < n; i++) v[i] += c * y[i]; } });
        return v;
      });
      lam = ev.values;
      if (prev) {
        let err = 0;
        for (let k = 0; k < nev; k++) err = Math.max(err, Math.abs(lam[k] - prev[k]) / Math.abs(lam[k]));
        if (err < 1e-9) break;
      }
      prev = lam.slice();
    }
    return { values: lam.slice(0, nev), vectors: X.slice(0, nev) };
  };
  function dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
  LA.dot = dot;
  SC.LA = LA;

  /* ============================================================ MAT */
  const MAT = {};
  /** library of materials (SI units, Pa, kg/m^3) */
  MAT.lib = {
    al: { name: 'Alluminio', iso: true, E: 73e9, nu: 0.3, rho: 2700 },
    steel: { name: 'Acciaio', iso: true, E: 206e9, nu: 0.3, rho: 7850 },
    cfrp: { name: 'Carbonio/epossidica (T300/5208)', E1: 181e9, E2: 10.3e9, E3: 10.3e9, G12: 7.17e9, G13: 7.17e9, G23: 3.433e9, nu12: 0.28, nu13: 0.28, nu23: 0.5, rho: 1600 },
    pagano: { name: 'Pagano (E1/E2 = 25)', E1: 25e9, E2: 1e9, E3: 1e9, G12: 0.5e9, G13: 0.5e9, G23: 0.2e9, nu12: 0.25, nu13: 0.25, nu23: 0.25, rho: 1600 },
    gfrp: { name: 'Vetro/epossidica (E-glass)', E1: 38.6e9, E2: 8.27e9, E3: 8.27e9, G12: 4.14e9, G13: 4.14e9, G23: 3.0e9, nu12: 0.26, nu13: 0.26, nu23: 0.38, rho: 1800 },
    kevlar: { name: 'Kevlar/epossidica', E1: 76e9, E2: 5.5e9, E3: 5.5e9, G12: 2.3e9, G13: 2.3e9, G23: 1.6e9, nu12: 0.34, nu13: 0.34, nu23: 0.45, rho: 1380 },
    core: { name: 'Core (nido d’ape, Pagano)', E1: 0.04e9, E2: 0.04e9, E3: 0.5e9, G12: 0.016e9, G13: 0.06e9, G23: 0.06e9, nu12: 0.25, nu13: 0.02, nu23: 0.02, rho: 80 },   // Pagano (1970) sandwich core, same scale as 'pagano' (E_T = 1)
  };
  /** engineering constants of a material (isotropic expanded) */
  MAT.eng = function (m) {
    if (m.iso) {
      const G = m.E / (2 * (1 + m.nu));
      return { E1: m.E, E2: m.E, E3: m.E, G12: G, G13: G, G23: G, nu12: m.nu, nu13: m.nu, nu23: m.nu, rho: m.rho };
    }
    return m;
  };
  /** 6x6 stiffness in material axes, Voigt xx,yy,zz,yz,xz,xy (1 = fibre) */
  MAT.C = function (m) {
    const e = MAT.eng(m);
    const S = Array.from({ length: 6 }, () => new Array(6).fill(0));
    S[0][0] = 1 / e.E1; S[1][1] = 1 / e.E2; S[2][2] = 1 / e.E3;
    S[0][1] = S[1][0] = -e.nu12 / e.E1;
    S[0][2] = S[2][0] = -e.nu13 / e.E1;
    S[1][2] = S[2][1] = -e.nu23 / e.E2;
    S[3][3] = 1 / e.G23; S[4][4] = 1 / e.G13; S[5][5] = 1 / e.G12;
    return LA.inv(S);
  };
  /** rotation of a 6x6 stiffness about z by theta (deg): fibre at theta from x */
  MAT.rotZ = function (C, thDeg) {
    const t = thDeg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    // strain transformation (engineering shear) from global to material: e_mat = T e_glob
    const T = [
      [c * c, s * s, 0, 0, 0, c * s],
      [s * s, c * c, 0, 0, 0, -c * s],
      [0, 0, 1, 0, 0, 0],
      [0, 0, 0, c, -s, 0],
      [0, 0, 0, s, c, 0],
      [-2 * c * s, 2 * c * s, 0, 0, 0, c * c - s * s],
    ];
    // C_glob = T^T C T
    const CT = C.map((r) => T[0].map((_, j) => r.reduce((a, v, k) => a + v * T[k][j], 0)));
    return T[0].map((_, i) => T[0].map((__, j) => T.reduce((a, row, k) => a + row[i] * CT[k][j], 0)));
  };
  /** 3D stiffness with sigma_zz = 0 condensed (plane stress, PL correction of the classical theories) */
  MAT.reduced = function (C) {
    const R = C.map((r) => r.slice());
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      if (i === 2 || j === 2) continue;
      R[i][j] = C[i][j] - C[i][2] * C[2][j] / C[2][2];
    }
    for (let k = 0; k < 6; k++) { if (k !== 2) { R[2][k] = 0; R[k][2] = 0; } }
    return R;
  };
  /** 2D lamina: Q (3x3, xx,yy,xy) and Qbar(theta) */
  MAT.Q = function (m) {
    const e = MAT.eng(m);
    const nu21 = e.nu12 * e.E2 / e.E1, d = 1 - e.nu12 * nu21;
    return [[e.E1 / d, e.nu12 * e.E2 / d, 0], [e.nu12 * e.E2 / d, e.E2 / d, 0], [0, 0, e.G12]];
  };
  MAT.Qbar = function (Q, thDeg) {
    const t = thDeg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    const [Q11, Q12, Q22, Q66] = [Q[0][0], Q[0][1], Q[1][1], Q[2][2]];
    const c2 = c * c, s2 = s * s, c4 = c2 * c2, s4 = s2 * s2, cs = c * s;
    const q11 = Q11 * c4 + 2 * (Q12 + 2 * Q66) * s2 * c2 + Q22 * s4;
    const q12 = (Q11 + Q22 - 4 * Q66) * s2 * c2 + Q12 * (s4 + c4);
    const q22 = Q11 * s4 + 2 * (Q12 + 2 * Q66) * s2 * c2 + Q22 * c4;
    const q16 = (Q11 - Q12 - 2 * Q66) * cs * c2 + (Q12 - Q22 + 2 * Q66) * cs * s2;
    const q26 = (Q11 - Q12 - 2 * Q66) * cs * s2 + (Q12 - Q22 + 2 * Q66) * cs * c2;
    const q66 = (Q11 + Q22 - 2 * Q12 - 2 * Q66) * s2 * c2 + Q66 * (s4 + c4);
    return [[q11, q12, q16], [q12, q22, q26], [q16, q26, q66]];
  };
  SC.MAT = MAT;

  /* ============================================================ EXP */
  const EXP = {};
  /** Taylor monomials of the cross-section up to order N: [a, b] for x^a z^b,
      ordered as in the book: 1 | x z | x2 xz z2 | x3 x2z xz2 z3 | ... */
  EXP.taylor2 = function (N) {
    const out = [];
    for (let n = 0; n <= N; n++) for (let b = 0; b <= n; b++) out.push([n - b, b]);
    return out;
  };
  /** Gauss-Legendre points on [-1, 1] */
  EXP.gauss = function (n) {
    const G = {
      1: [[0], [2]],
      2: [[-0.5773502691896257, 0.5773502691896257], [1, 1]],
      3: [[-0.7745966692414834, 0, 0.7745966692414834], [0.5555555555555556, 0.8888888888888888, 0.5555555555555556]],
      4: [[-0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526], [0.3478548451374538, 0.6521451548625461, 0.6521451548625461, 0.3478548451374538]],
      5: [[-0.906179845938664, -0.5384693101056831, 0, 0.5384693101056831, 0.906179845938664], [0.2369268850561891, 0.4786286704993665, 0.5688888888888889, 0.4786286704993665, 0.2369268850561891]],
      6: [[-0.932469514203152, -0.6612093864662645, -0.2386191860831969, 0.2386191860831969, 0.6612093864662645, 0.932469514203152], [0.1713244923791704, 0.3607615730481386, 0.467913934572691, 0.467913934572691, 0.3607615730481386, 0.1713244923791704]],
    };
    return G[Math.max(1, Math.min(6, n))];
  };
  /** 1D Lagrange polynomials with nodes on [-1, 1] equally spaced; returns {N, dN} at r */
  EXP.lagrange = function (nn, r) {
    const xs = Array.from({ length: nn }, (_, i) => -1 + 2 * i / (nn - 1));
    const N = new Array(nn), dN = new Array(nn);
    for (let i = 0; i < nn; i++) {
      let p = 1, d = 0;
      for (let j = 0; j < nn; j++) {
        if (j === i) continue;
        p *= (r - xs[j]) / (xs[i] - xs[j]);
      }
      for (let k = 0; k < nn; k++) {
        if (k === i) continue;
        let q = 1 / (xs[i] - xs[k]);
        for (let j = 0; j < nn; j++) { if (j === i || j === k) continue; q *= (r - xs[j]) / (xs[i] - xs[j]); }
        d += q;
      }
      N[i] = p; dN[i] = d;
    }
    return { N, dN, xs };
  };
  SC.EXP = EXP;

  /* ============================================================ FN */
  /* The 3D strain of u = F_tau N_i u_tau_i, column by column (displacement
     component a = x, y, z): entries are (Voigt row p, derivative of F, derivative of N).
     1D: F(x, z), N(y). F derivative 0 = F, 1 = F,x, 2 = F,z; N derivative 0 = N, 1 = N,y. */
  const FN = {};
  FN.B1D = [
    [[0, 1, 0], [4, 2, 0], [5, 0, 1]],      // u_x: xx = F,x N ; xz = F,z N ; xy = F N,y
    [[1, 0, 1], [3, 2, 0], [5, 1, 0]],      // u_y: yy = F N,y ; yz = F,z N ; xy = F,x N
    [[2, 2, 0], [3, 0, 1], [4, 1, 0]],      // u_z: zz = F,z N ; yz = F N,y ; xz = F,x N
  ];
  /** the nine terms of the nucleus K^{tau s i j}: for (row b, col a) a list of
      {C: [p, q], F: [ds, dt], N: [dj, di]}: sum of C_pq * int(F_s^ds F_tau^dt) * int(N_j^dj N_i^di) */
  FN.terms1D = function () {
    const T = [];
    for (let b = 0; b < 3; b++) {
      T.push([]);
      for (let a = 0; a < 3; a++) {
        const list = [];
        FN.B1D[b].forEach(([p, gs, hj]) => FN.B1D[a].forEach(([q, gt, hi]) => list.push({ C: [p, q], F: [gs, gt], N: [hj, hi] })));
        T[b].push(list);
      }
    }
    return T;
  };
  /** 3x3 nucleus from C (6x6), S[ds][dt] = int F_s^ds F_tau^dt, A[dj][di] = int N_j^dj N_i^di */
  FN.TERMS1D = FN.terms1D();
  FN.nucleus1D = function (C, S, A) {
    const K = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
      let s = 0;
      for (const t of FN.TERMS1D[b][a]) {
        const c = C[t.C[0]][t.C[1]];
        if (c) s += c * S[t.F[0]][t.F[1]] * A[t.N[0]][t.N[1]];
      }
      K[b][a] = s;
    }
    return K;
  };
  SC.FN = FN;

  /* ============================================================ BEAM */
  /* Cross-section integrals of monomials over unions of rectangles (exact).
     rects: [{x0, x1, z0, z1, sign}] (sign -1 removes the hole of a box). */
  function monoInt(rects, p, q) {
    let s = 0;
    for (const r of rects) {
      s += r.sign * (Math.pow(r.x1, p + 1) - Math.pow(r.x0, p + 1)) / (p + 1) * (Math.pow(r.z1, q + 1) - Math.pow(r.z0, q + 1)) / (q + 1);
    }
    return s;
  }
  const BEAM = {};
  /** section geometry: {type: 'box' | 'rect', b (width along x), h (height along z), t (wall)} */
  BEAM.rects = function (sec) {
    const R = [{ x0: -sec.b / 2, x1: sec.b / 2, z0: -sec.h / 2, z1: sec.h / 2, sign: 1 }];
    if (sec.type === 'box') R.push({ x0: -sec.b / 2 + sec.t, x1: sec.b / 2 - sec.t, z0: -sec.h / 2 + sec.t, z1: sec.h / 2 - sec.t, sign: -1 });
    return R;
  };
  BEAM.props = function (sec) {
    const R = BEAM.rects(sec);
    return { A: monoInt(R, 0, 0), Ix: monoInt(R, 0, 2), Iz: monoInt(R, 2, 0) };
  };

  /**
   * Static and free-vibration CUF analysis of a cantilever beam.
   * o = { L, sec, mat: {E, nu, rho}, N (Taylor order), ne (elements), nn (nodes per element 2-4),
   *       load: {F, x, z} at the free tip (force along z), modes: number of modes (0 = none) }
   */
  /** cross-section integrals of a TE model of order N:
      S[s][t][ds][dt] = int F_s^ds F_t^dt dOmega (ds, dt: 0 = F, 1 = F,x, 2 = F,z) */
  BEAM.secInt = function (N, sec) {
    const terms = EXP.taylor2(N), M = terms.length;
    const R = BEAM.rects(sec);
    const lr = 0.5 * Math.max(sec.b, sec.h);                // reference length: F = (x/lr)^a (z/lr)^b
    const Fd = terms.map(([a, b]) => [
      { c: 1, a, b },
      { c: a / lr, a: a - 1, b },
      { c: b / lr, a, b: b - 1 },
    ]);
    const I = (a, b) => (a < 0 || b < 0 ? 0 : monoInt(R, a, b) / Math.pow(lr, a + b));
    const S = [];
    for (let s = 0; s < M; s++) {
      S.push([]);
      for (let t = 0; t < M; t++) {
        const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        for (let ds = 0; ds < 3; ds++) for (let dt = 0; dt < 3; dt++) {
          const f = Fd[s][ds], g = Fd[t][dt];
          if (!f.c || !g.c) continue;
          m[ds][dt] = f.c * g.c * I(f.a + g.a, f.b + g.b);
        }
        S[s].push(m);
      }
    }
    return { terms, M, S, lr };
  };
  /** axis integrals of a Lagrange beam element with nn nodes and length le:
      A[j][i][dj][di] = int N_j^dj N_i^di dy (0 = N, 1 = N,y) */
  BEAM.axisInt = function (nn, le) {
    const [gp, gw] = EXP.gauss(nn);
    const A = [];
    for (let j = 0; j < nn; j++) { A.push([]); for (let i = 0; i < nn; i++) A[j].push([[0, 0], [0, 0]]); }
    gp.forEach((r, g) => {
      const { N, dN } = EXP.lagrange(nn, r);
      const J = le / 2, w = gw[g] * J;
      const Nd = [N, dN.map((v) => v / J)];
      for (let j = 0; j < nn; j++) for (let i = 0; i < nn; i++)
        for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) A[j][i][dj][di] += w * Nd[dj][j] * Nd[di][i];
    });
    return A;
  };

  BEAM.solve = function (o) {
    const { terms, M, S, lr } = BEAM.secInt(o.N, o.sec);
    // material: N = 1 uses the Poisson-locking correction (no in-plane Poisson coupling)
    const mat = o.mat;
    let C;
    if (o.N <= 1) {
      const E = mat.E, G = E / (2 * (1 + mat.nu));
      C = [[E, 0, 0, 0, 0, 0], [0, E, 0, 0, 0, 0], [0, 0, E, 0, 0, 0], [0, 0, 0, G, 0, 0], [0, 0, 0, 0, G, 0], [0, 0, 0, 0, 0, G]];
    } else C = MAT.C({ iso: true, E: mat.E, nu: mat.nu });
    const nn = o.nn, ne = o.ne, nnod = ne * (nn - 1) + 1;
    const ndof = nnod * M * 3;
    const bw = nn * M * 3 - 1;
    const K = new LA.Band(ndof, bw), Mm = new LA.Band(ndof, bw);
    const le = o.L / ne;
    const dof = (node, t, a) => (node * M + t) * 3 + a;
    const A = BEAM.axisInt(nn, le);                          // the same for every element
    for (let e = 0; e < ne; e++) {
      for (let j = 0; j < nn; j++) for (let i = 0; i < nn; i++) {
        const nj = e * (nn - 1) + j, ni = e * (nn - 1) + i;
        for (let s = 0; s < M; s++) for (let t = 0; t < M; t++) {
          const k = FN.nucleus1D(C, S[s][t], A[j][i]);
          const mass = mat.rho * S[s][t][0][0] * A[j][i][0][0];
          for (let b = 0; b < 3; b++) {
            const rI = dof(nj, s, b);
            for (let a = 0; a < 3; a++) {
              const cI = dof(ni, t, a);
              if (cI > rI) continue;                    // lower triangle only
              K.a[K.idx(rI, cI)] += k[b][a];
              if (a === b) Mm.a[Mm.idx(rI, cI)] += mass;
            }
          }
        }
      }
    }
    // clamped root: node 0
    for (let t = 0; t < M; t++) for (let a = 0; a < 3; a++) { K.fix(dof(0, t, a), 1); Mm.fix(dof(0, t, a), 0); }
    const out = { terms, M, nnod, ndof, lr, ne, nn, L: o.L };
    // static: tip force along z at (x, z): f = F_s(x, z) P
    if (o.load) {
      const f = new Float64Array(ndof);
      const xs = o.load.x / lr, zs = o.load.z / lr;
      terms.forEach(([a, b], s) => { f[dof(nnod - 1, s, 2)] += Math.pow(xs, a) * Math.pow(zs, b) * o.load.F; });
      for (let a = 0; a < 3; a++) f[dof(0, 0, a)] = 0;
      const Kf = new LA.Band(ndof, bw); Kf.a.set(K.a); Kf.factor();
      out.u = Kf.solve(f);
      out.Kf = Kf;
      if (o.modes) {
        const ev = LA.subspace(Kf, Mm, o.modes);
        out.freq = ev.values.map((l) => Math.sqrt(Math.max(l, 0)) / (2 * Math.PI));
        out.modes = ev.vectors;
      }
    }
    /** displacement [ux, uy, uz] at (x, y, z) for the dof vector q */
    out.disp = function (q, x, y, z) {
      const e = Math.min(ne - 1, Math.max(0, Math.floor(y / le)));
      const r = 2 * (y - e * le) / le - 1;
      const { N } = EXP.lagrange(nn, r);
      const xs = x / lr, zs = z / lr;
      const u = [0, 0, 0];
      for (let i = 0; i < nn; i++) {
        const node = e * (nn - 1) + i;
        terms.forEach(([a, b], t) => {
          const F = Math.pow(xs, a) * Math.pow(zs, b) * N[i];
          for (let k = 0; k < 3; k++) u[k] += F * q[dof(node, t, k)];
        });
      }
      return u;
    };
    return out;
  };
  SC.BEAM = BEAM;

  /* ============================================================ NAVIER */
  /* Simply supported plate a x b, cross-ply laminate, harmonic load
     p_z = p0 sin(alpha x) sin(beta y) on the top face, alpha = m pi / a, beta = n pi / b.
       u_x = F_tau(z) U_tau cos(alpha x) sin(beta y)
       u_y = F_tau(z) V_tau sin(alpha x) cos(beta y)
       u_z = F_tau(z) W_tau sin(alpha x) sin(beta y)
     The trigonometric functions factor out of the PVD and the nucleus becomes
     K^{tau s} = int_z B_s^T C B_tau dz with the amplitudes of the strains:
       xx = -alpha F U, yy = -beta F V, zz = F,z W,
       yz = F,z V + beta F W, xz = F,z U + alpha F W, xy = beta F U + alpha F V. */
  const NAVIER = {};
  /**
   * o = { a, b, layers: [{mat, t, th}] bottom to top, p0, m, n,
   *       theory: {kind: 'CLT' | 'FSDT' | 'TE' | 'LW', N, sub (LW sublayers)} }
   * returns profiles along z of the amplitudes of u and sigma
   */
  NAVIER.solve = function (o) {
    const al = o.m * Math.PI / o.a, be = o.n * Math.PI / o.b;
    const th = o.theory;
    // layers (LW may split every ply in sublayers)
    const plies = [];
    let ztot = 0; o.layers.forEach((L) => { ztot += L.t; });
    const h = ztot;
    let z0 = -h / 2;
    o.layers.forEach((L, k) => {
      let C = MAT.rotZ(MAT.C(L.mat), L.th);
      const nsub = th.kind === 'LW' ? (th.sub || 1) : 1;
      for (let s = 0; s < nsub; s++) {
        const t = L.t / nsub;
        plies.push({ z0: z0, z1: z0 + t, C, ply: k });
        z0 += t;
      }
    });
    // constitutive law of the theory
    const kappa = 5 / 6;
    plies.forEach((p) => {
      let C = p.C;
      if (th.kind === 'CLT' || th.kind === 'FSDT' || (th.kind === 'TE' && th.N <= 1)) C = MAT.reduced(C);
      if (th.kind === 'FSDT') { C = C.map((r) => r.slice()); C[3][3] *= kappa; C[4][4] *= kappa; }
      if (th.kind === 'CLT') { C = C.map((r) => r.slice()); C[3][3] *= 1e5; C[4][4] *= 1e5; }
      p.Cs = C;            // used for the stiffness
      p.Ch = (th.kind === 'TE' && th.N <= 1) || th.kind === 'CLT' || th.kind === 'FSDT' ? MAT.reduced(p.C) : p.C; // used for Hooke stresses
    });
    // thickness functions: evalF(z, plyIndex) -> {F: [], dF: []} for all tau
    let nF, evalF, mask;
    if (th.kind === 'LW') {
      const N = th.N, np = plies.length;
      nF = np * N + 1;
      evalF = (z, k) => {
        const p = plies[k], J = (p.z1 - p.z0) / 2;
        const r = (z - p.z0) / J - 1;
        const { N: L, dN } = EXP.lagrange(N + 1, r);
        const F = new Array(nF).fill(0), dF = new Array(nF).fill(0);
        for (let i = 0; i <= N; i++) { F[k * N + i] = L[i]; dF[k * N + i] = dN[i] / J; }
        return { F, dF };
      };
      mask = null;
    } else {
      const N = th.kind === 'TE' ? th.N : 1;
      nF = N + 1;
      evalF = (z) => {
        const zeta = 2 * z / h;
        const F = [], dF = [];
        for (let i = 0; i <= N; i++) { F.push(Math.pow(zeta, i)); dF.push(i ? i * Math.pow(zeta, i - 1) * 2 / h : 0); }
        return { F, dF };
      };
      // FSDT / CLT: u_z = W0 only
      mask = th.kind === 'TE' ? null : (t, a) => !(a === 2 && t > 0);
    }
    const nd = nF * 3;
    const K = Array.from({ length: nd }, () => new Float64Array(nd));
    const Bcol = (F, dF) => [            // 6 x 3 amplitude strain matrix for one tau
      [-al * F, 0, 0],
      [0, -be * F, 0],
      [0, 0, dF],
      [0, dF, be * F],
      [dF, 0, al * F],
      [be * F, al * F, 0],
    ];
    const ng = th.kind === 'LW' ? th.N + 2 : (th.kind === 'TE' ? th.N + 2 : 3);
    const [gp, gw] = EXP.gauss(Math.min(6, ng));
    plies.forEach((p, k) => {
      const J = (p.z1 - p.z0) / 2;
      gp.forEach((r, g) => {
        const z = p.z0 + (r + 1) * J, w = gw[g] * J;
        const { F, dF } = evalF(z, k);
        const Bs = F.map((f, t) => (f || dF[t] ? Bcol(f, dF[t]) : null));
        const C = p.Cs;
        for (let t = 0; t < nF; t++) {
          if (!Bs[t]) continue;
          // C B_t
          const CB = C.map((row) => [0, 1, 2].map((a) => row.reduce((acc, c, q) => acc + c * Bs[t][q][a], 0)));
          for (let s = 0; s < nF; s++) {
            if (!Bs[s]) continue;
            for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
              let v = 0;
              for (let q = 0; q < 6; q++) v += Bs[s][q][b] * CB[q][a];
              K[s * 3 + b][t * 3 + a] += w * v;
            }
          }
        }
      });
    });
    // load on the top face along z
    const f = new Float64Array(nd);
    const top = evalF(h / 2, plies.length - 1).F;
    top.forEach((v, s) => { f[s * 3 + 2] += v * o.p0; });
    // active dofs
    const act = [];
    for (let t = 0; t < nF; t++) for (let a = 0; a < 3; a++) if (!mask || mask(t, a)) act.push(t * 3 + a);
    const Kr = act.map((i) => act.map((j) => K[i][j]));
    const fr = act.map((i) => f[i]);
    const xr = LA.cholSolve(Kr, fr);
    const q = new Float64Array(nd);
    act.forEach((i, k) => { q[i] = xr[k]; });
    // profiles
    const prof = { z: [], ux: [], uy: [], uz: [], sxx: [], syy: [], szz: [], syz: [], sxz: [], sxy: [], exx: [] };
    plies.forEach((p, k) => {
      const np = 12;
      for (let i = 0; i <= np; i++) {
        const z = p.z0 + (p.z1 - p.z0) * i / np;
        const { F, dF } = evalF(z, k);
        let U = 0, V = 0, W = 0, Uz = 0, Vz = 0, Wz = 0;
        for (let t = 0; t < nF; t++) {
          U += F[t] * q[t * 3]; V += F[t] * q[t * 3 + 1]; W += F[t] * q[t * 3 + 2];
          Uz += dF[t] * q[t * 3]; Vz += dF[t] * q[t * 3 + 1]; Wz += dF[t] * q[t * 3 + 2];
        }
        const eps = [-al * U, -be * V, Wz, Vz + be * W, Uz + al * W, be * U + al * V];
        const C = p.Ch;
        const sig = C.map((row) => row.reduce((acc, c, j) => acc + c * eps[j], 0));
        prof.z.push(z); prof.ux.push(U); prof.uy.push(V); prof.uz.push(W);
        prof.exx.push(eps[0]);
        prof.sxx.push(sig[0]); prof.syy.push(sig[1]); prof.szz.push(sig[2]);
        prof.syz.push(sig[3]); prof.sxz.push(sig[4]); prof.sxy.push(sig[5]);
        prof.ply = prof.ply || []; prof.ply.push(p.ply);
      }
    });
    // transverse stresses from the 3D equilibrium integrated from the bottom face:
    //   sxz,z = -alpha sxx + beta sxy ; syz,z = alpha sxy - beta syy ; szz,z = alpha sxz + beta syz
    const nP = prof.z.length;
    const eq = { sxz: new Array(nP).fill(0), syz: new Array(nP).fill(0), szz: new Array(nP).fill(0) };
    for (let i = 1; i < nP; i++) {
      const dz = prof.z[i] - prof.z[i - 1];
      const gx = (j) => -al * prof.sxx[j] + be * prof.sxy[j];
      const gy = (j) => al * prof.sxy[j] - be * prof.syy[j];
      eq.sxz[i] = eq.sxz[i - 1] + 0.5 * dz * (gx(i) + gx(i - 1));
      eq.syz[i] = eq.syz[i - 1] + 0.5 * dz * (gy(i) + gy(i - 1));
      eq.szz[i] = eq.szz[i - 1] + 0.5 * dz * (al * (eq.sxz[i] + eq.sxz[i - 1]) + be * (eq.syz[i] + eq.syz[i - 1]));
    }
    prof.eq = eq;
    const wmax = prof.uz[Math.floor(nP / 2)];
    return { q, nF, ndof: act.length, prof, h, plies, wmid: wmax, wtop: prof.uz[nP - 1] };
  };
  SC.NAVIER = NAVIER;
})(window.SC);
