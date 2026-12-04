/* CUF dashboards - navigation (one page at a time, #hash), as in the MUL2 showcase. */
'use strict';

(function (SC) {
  const h = SC.h;
  const ORDER = [
    ['Inizio', ['home']],
    ['Modulo 1 · Limiti dei modelli classici', ['lamina', 'laminato', 'sandwich']],
    ['Modulo 2 · Modelli cinematici avanzati', ['classici', 'trave', 'piastra', 'taylor']],
    ['Modulo 3 · Carrera Unified Formulation', ['nucleo', 'assemblaggio']],
    ['Applicazioni', ['box', 'navier']],
  ];
  SC.ORDER = ORDER;
  const list = document.getElementById('nav-list');
  const body = document.getElementById('sec-body');
  const sections = [];
  let unmount = null;
  let n = 0;
  ORDER.forEach(([group, ids], gi) => {
    list.appendChild(h('div.nav-group', group));
    ids.forEach((id) => {
      const s = SC.sections.find((q) => q.id === id);
      if (!s) return;
      s.num = gi === 0 ? '★' : String(++n);
      s.group = group;
      sections.push(s);
      const b = h('button.nav-item', { 'data-id': s.id },
        h('span.nav-ico', s.num), h('span.nav-txt', h('b', s.title), h('span', s.sub)));
      b.addEventListener('click', () => { location.hash = s.id; });
      list.appendChild(b);
    });
  });
  SC.allSections = sections;

  function show() {
    const id = location.hash.slice(1);
    const s = sections.find((q) => q.id === id) || sections[0];
    if (unmount) { try { unmount(); } catch (e) { /* ignore */ } }
    [...list.querySelectorAll('.nav-item')].forEach((b) => b.classList.toggle('active', b.dataset.id === s.id));
    document.getElementById('sec-kicker').textContent = (s.num === '★' ? 'Inizio' : 'Dashboard ' + s.num) + ' · ' + s.kicker;
    document.getElementById('sec-title').textContent = s.title;
    document.getElementById('sec-lead').textContent = s.lead;
    document.title = 'CUF · ' + s.title;
    body.innerHTML = '';
    unmount = s.mount(body) || null;
    const k = sections.indexOf(s);
    const prev = sections[k - 1], next = sections[k + 1];
    body.appendChild(h('div.pager',
      prev ? h('a.btn', { href: '#' + prev.id }, '← ' + prev.num + ' ' + prev.title) : h('span'),
      next ? h('a.btn.primary', { href: '#' + next.id }, next.num + ' ' + next.title + ' →') : h('span')));
    document.getElementById('nav').classList.remove('open');
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', show);
  document.getElementById('nav-toggle').addEventListener('click',
    () => document.getElementById('nav').classList.toggle('open'));
  SC.theme.label();
  show();
})(window.SC);
