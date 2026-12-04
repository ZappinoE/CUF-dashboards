/* Home: the map of the first block of lectures and of the dashboards. */
'use strict';

(function (SC) {
  const h = SC.h;
  const COLORS = ['#f59e42', '#34d399', '#638cff', '#a78bfa'];
  const MODS = [
    { k: 'Modulo 1', t: 'Limiti dei modelli FEM classici', d: 'Le teorie classiche (Eulero-Bernoulli, Timoshenko, Kirchhoff, Mindlin) impongono una cinematica: nei compositi l’ortotropia e il mismatch tra le lamine generano stati tensionali che quella cinematica non può descrivere; nei sandwich il core morbido si schiaccia sotto un carico localizzato. Raffinare la mesh non basta.' },
    { k: 'Modulo 2', t: 'Modelli cinematici avanzati', d: 'Si arricchisce il campo di spostamento sulla sezione (trave) o nello spessore (piastra) con espansioni di Taylor di ordine N: ogni termine aggiunge una deformazione della sezione.' },
    { k: 'Modulo 3', t: 'Carrera Unified Formulation', d: 'u = Fτ Nᵢ uτᵢ: la teoria strutturale (Fτ) e la discretizzazione FEM (Nᵢ) sono indipendenti. Un solo nucleo fondamentale 3×3 genera la matrice di rigidezza di qualsiasi modello.' },
    { k: 'Applicazioni', t: 'Risultati', d: 'Trave in parete sottile (analisi statica e dinamica) e piastra laminata: i modelli raffinati colgono quello che i classici perdono, con un costo controllato.' },
  ];

  SC.sections.push({
    id: 'home', title: 'Dashboard del corso', sub: 'Mappa del primo blocco',
    kicker: 'Carrera Unified Formulation · a short introduction',
    lead: 'Dashboard interattive di supporto alla lezione: dalle cinematiche classiche e dalle deformazioni dei materiali compositi fino al nucleo fondamentale della CUF e alle sue applicazioni. Tutti i calcoli sono eseguiti nel browser.',
    mount(body) {
      const hero = h('div.hero',
        h('div.card',
          h('div.kicker', 'L’idea in una riga'),
          h('h2', 'Una formula per tutte le teorie strutturali'),
          h('div.big', { html: 'u(x,y,z) = <span class="hl2">F<sub>τ</sub></span>(·) <span class="hl3">N<sub>i</sub></span>(·) <span class="hl">u<sub>τi</sub></span>' }),
          h('p.muted', { html: '<b style="color:var(--cyan)">F<sub>τ</sub></b>: funzioni della teoria strutturale (sulla sezione per la trave, nello spessore per la piastra) · <b style="color:var(--green)">N<sub>i</sub></b>: funzioni di forma FEM (lungo l’asse o sul piano medio) · <b style="color:var(--yellow)">u<sub>τi</sub></b>: incognite nodali.' }),
          h('p.muted.small', 'Riferimento: E. Carrera, M. Cinefra, M. Petrolo, E. Zappino, Finite Element Analysis of Structures through Unified Formulation, Wiley 2014.')),
        h('div.card',
          h('div.kicker', 'Come usarle'),
          h('ul', h('li', 'Il menu a sinistra segue i moduli della lezione: ogni dashboard è indipendente.'),
            h('li', 'Le viste 3D si ruotano trascinando, la rotella fa lo zoom, doppio clic riporta la vista iniziale.'),
            h('li', 'I tag arancioni indicano la slide della lezione a cui la dashboard si collega.'),
            h('li', 'Il pulsante ☀/☾ in alto a destra cambia tema (chiaro per il proiettore).'),
            h('li', 'Le dashboard 8 e 9 risolvono davvero il problema: elementi finiti CUF 1D e soluzione di Navier CUF per piastre.'))));
      body.appendChild(hero);
      const grid = h('div.modgrid');
      SC.ORDER.slice(1).forEach(([group, ids], gi) => {
        const m = MODS[gi];
        const card = h('div.card.mod', { style: { '--c': COLORS[gi] } },
          h('div.mk', m.k), h('h2', m.t), h('p.muted.small', m.d));
        ids.forEach((id) => {
          const s = SC.allSections.find((q) => q.id === id);
          if (!s) return;
          card.appendChild(h('a.dl', { href: '#' + s.id }, h('span.n', s.num), h('span', h('b', s.title), h('small', s.sub))));
        });
        grid.appendChild(card);
      });
      body.appendChild(grid);
    },
  });
})(window.SC);
