# CUF Dashboards · Blocco 1

Dashboard interattive di supporto al corso sulla **Carrera Unified Formulation (CUF)**, blocco 1
(cinematiche avanzate, materiali compositi, nucleo fondamentale). Interfaccia nello stile della GUI MUL2.

Tutto è in un unico file **`index.html`**, autonomo e senza dipendenze esterne: si apre con un doppio clic
nel browser, anche offline, o si proietta in aula.

## Le dashboard

| # | Dashboard | Cosa mostra |
|---|-----------|-------------|
| 1 | Lamina ortotropa | Rigidezze fuori asse Q̄(θ), moduli ingegneristici, accoppiamento taglio-estensione |
| 2 | Laminato e free-edge | Matrici ABD, tensioni nello spessore, mismatch di Poisson tra le lamine; laminato diviso e curvatura dei laminati non simmetrici |
| 3 | Modelli classici | EB, Timoshenko, Kirchhoff, Mindlin: spider trascinabile delle variabili generalizzate, deformata 3D e verifica delle tre ipotesi |
| 4 | Cinematica della trave | Termini dell'espansione di Taylor F(x,z) attivabili uno a uno: ogni termine è un modo di deformarsi |
| 5 | Cinematica della piastra | Kirchhoff, Mindlin, ordine superiore e zig-zag a confronto; ipotesi sulla normale |
| 6 | Espansioni di Taylor e DOF | Triangolo dei monomi, costo computazionale 1D vs 2D vs 3D |
| 7 | Il nucleo fondamentale | Derivazione in sei passi del nucleo 3×3 e suo calcolo numerico |
| 8 | Assemblaggio a quattro cicli | Riempimento animato della matrice globale (cicli e, i, j, τ, s) |
| 9 | Trave in parete sottile | Solutore CUF reale (TE1–TE6): statica e modale, distorsione della sezione |
| 10 | Piastra laminata | Soluzione di Navier (Pagano): CLT, FSDT, ESL TE, Layer-Wise a confronto |
| 11 | Piastre sandwich | Benchmark di Pagano del libro (§15.4.2): densità del core, flessione locale delle facce, zig-zag, errore dei modelli ESL |

Le dashboard 9, 10 e 11 eseguono un vero solutore agli elementi finiti/Navier in JavaScript, verificato
rispetto a Eulero-Bernoulli, alla soluzione 3D di Pagano e alla Tabella 15.1 del libro (sandwich).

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
