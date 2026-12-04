# CUF Dashboards · Blocco 1

Dashboard interattive di supporto al corso sulla **Carrera Unified Formulation (CUF)**, blocco 1
(cinematiche avanzate, materiali compositi, nucleo fondamentale). Interfaccia nello stile della GUI MUL2.

Tutto è in un unico file **`index.html`**, autonomo e senza dipendenze esterne: si apre con un doppio clic
nel browser, anche offline, o si proietta in aula.

**Online:** https://zappinoe.github.io/CUF-dashboards/

## Le dashboard

| # | Dashboard | Cosa mostra |
|---|-----------|-------------|
| 1 | Lamina ortotropa | Rigidezze fuori asse Q̄(θ), moduli ingegneristici, accoppiamento taglio-estensione |
| 2 | Laminato e free-edge | Matrici ABD, tensioni nello spessore, mismatch di Poisson; laminato diviso; sezione y-z a elementi finiti (Pipes-Pagano) con flessione della sezione e tensioni interlaminari ai bordi liberi |
| 3 | Piastre sandwich | Benchmark di Meyer-Piening: carico localizzato su core morbido, soluzione layer-wise LE4 ("reale") contro ESL TE4, FSDT e CLT; vista 3D con tensioni, schiacciamento del core, flessione locale della faccia |
| 4 | Modelli classici | EB, Timoshenko, Kirchhoff, Mindlin: spider trascinabile delle variabili generalizzate, deformata 3D e verifica delle tre ipotesi |
| 5 | Cinematica della trave | Termini dell'espansione di Taylor F(x,z) attivabili uno a uno, con la sezione deformata accanto alla vista 3D |
| 6 | Cinematica della piastra | Kirchhoff, Mindlin, ordine superiore e zig-zag a confronto; ipotesi sulla normale |
| 7 | Espansioni di Taylor e DOF | Triangolo dei monomi, costo computazionale 1D vs 2D vs 3D |
| 8 | Il nucleo fondamentale | Derivazione in sei passi del nucleo 3×3 e suo calcolo numerico |
| 9 | Assemblaggio a quattro cicli | Riempimento animato della matrice globale (cicli e, i, j, τ, s) |
| 10 | Trave in parete sottile | Solutore CUF reale (TE1–TE6): statica e modale, distorsione della sezione |
| 11 | Piastra laminata | Soluzione di Navier (Pagano): CLT, FSDT, ESL TE, Layer-Wise a confronto |

Le dashboard 2, 3, 10 e 11 eseguono un vero solutore agli elementi finiti/Navier in JavaScript, verificato
rispetto a Eulero-Bernoulli, alla soluzione 3D di Pagano e a quella elastica di Meyer-Piening per il sandwich
(LW LE4: w = −3.78 / −2.14 mm, σxx = −628 / 584 MPa nella faccia superiore).

## Struttura

```
index.html        file finale, generato (da pubblicare)
build.py          concatena CSS, JS e loghi in index.html
src/template.html scheletro della pagina
src/base.css      stile di base (GUI MUL2)
src/app.css       stili specifici delle dashboard
src/js/core.js    componenti UI, grafici 2D, viewer 3D
src/js/cuf.js     motore numerico (materiali, espansioni, nucleo, trave CUF, Navier)
src/js/sec_*.js   una dashboard per file
src/js/main.js    navigazione
```

## Modificare e ricostruire

```
python build.py
```

genera di nuovo `index.html` a partire da `src/`.

---
MUL2 Lab · Politecnico di Torino
