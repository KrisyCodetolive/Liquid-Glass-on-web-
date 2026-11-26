/* Applications : données partagées entre l'écran d'accueil (lock.html) et le tableau de bord (dashboard.html).
 * Stockées dans localStorage ; l'application courante vient de l'adresse (dashboard.html?app=<id>) ou, à défaut, de la dernière ouverte.
 * Données de démonstration : à remplacer par l'API (même structure).
 */
(() => {
  'use strict';
  const KEY = 'lg-apps', CUR = 'lg-app';

  const DEFAULT = [{
    id: 'cine2babi', name: 'Ciné2Babi', tx: 0, xof: 0, pending: 10, code: 'GP-7K42-QX9M', last4: '4248',
    transactions: [
      { id: 'STUDY-625c1874eb2e', d: '18/11 · 08:45', amt: 1000, st: 'En attente' },
      { id: 'STUDY-487868661f4a', d: '18/11 · 03:18', amt: 1000, st: 'En attente' },
      { id: 'STUDY-1ac76a1c8a03', d: '18/11 · 02:57', amt: 1000, st: 'En attente' },
    ],
  }];

  const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'app';

  function load() {
    let a = null;
    try { a = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    return Array.isArray(a) && a.length ? a : JSON.parse(JSON.stringify(DEFAULT));
  }
  function save(apps) { try { localStorage.setItem(KEY, JSON.stringify(apps)); } catch (_) {} }

  function add(name) {
    const apps = load(), base = slug(name);
    let id = base, n = 1;
    while (apps.some(a => a.id === id)) id = `${base}-${++n}`;
    const rnd = k => Array.from({ length: k }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    const app = { id, name, tx: 0, xof: 0, pending: 0, code: `GP-${rnd(4)}-${rnd(4)}`, last4: String(1000 + Math.floor(Math.random() * 9000)), transactions: [] };
    apps.push(app); save(apps);
    return app;
  }
  const get = id => load().find(a => a.id === id);
  function current() {
    let id = new URLSearchParams(location.search).get('app');
    if (!id) { try { id = localStorage.getItem(CUR); } catch (_) {} }
    return get(id) || load()[0];
  }
  function setCurrent(id) { try { localStorage.setItem(CUR, id); } catch (_) {} }

  window.LGApps = { load, add, get, current, setCurrent };
})();
