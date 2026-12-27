// La vue « ligne vivante » : les cinq RER à plat, le matin du 9 janvier 2026 (tempête Goretti).
// Se branche après scene.js : elle ajoute un second canvas et le glissement de l'une à l'autre.
// Réel : incidents, zones et heures (messages publiés, lus dans l'export de RATPstatus).
// Simulé : position des trains, voyageurs, messages. Tracé simplifié, dessiné par nous.
const M0 = 4 * 60 + 30, M1 = 12 * 60 + 45; // 4:30 à 12:45, à vitesse constante
const DUREE_L = 104, APPRIS_L = 61.5, DEBUT_L = 12; // sa propre boucle : une seule bulle à la fois, chacune le temps d'être lue
const aT = h => { const [a, b] = h.split(':'); return (a * 60 + +b - M0) / (M1 - M0) * DUREE_L; };
const heureL = t => { const m = Math.floor(M0 + t / DUREE_L * (M1 - M0) + .001); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const JAUNE_GENE = '#A86A08';

// ---------- le réseau (repère du texte : 1408 x 784) ----------
const TEINTE = { A: '#D8705C', B: '#4E8FC4', C: '#E3B324', D: '#4F9A6B', E: '#A678BE' };
// nom : [x, y, texte dx, dy, alignement, bonhomme dx, dy]
const HAUTN = [0, -78, 'center'], BASN = [0, 31, 'center'], DROITE = [20, 6, 'left'], GAUCHE = [-20, 6, 'right'];
const ARRETS = {
  'Cergy': [90, 221, ...BASN], 'Poissy': [90, 341, ...BASN], 'Nanterre': [330, 330, 0, 40, 'center'], 'La Défense': [440, 330, 0, 40, 'center'], 'Saint-Lazare': [560, 330, -4, 42, 'center'],
  'Châtelet': [700, 370, 24, -6, 'left'], 'Gare de Lyon': [800, 430, 22, 24, 'left'], 'Vincennes': [940, 419, -16, -12, 'right'], 'Val de Fontenay': [990, 380, 24, 5, 'left'], 'Boissy': [1130, 500, ...BASN], 'Marne-la-Vallée': [1290, 300, ...BASN],
  'Saint-Rémy': [190, 560, ...BASN], 'Gif': [330, 560, ...BASN], 'Massy': [470, 560, ...BASN], 'Saint-Michel': [650, 450, 22, 30, 'left'], 'Gare du Nord': [700, 260, 24, 26, 'left'], 'Aulnay': [880, 170, ...BASN], 'Aéroport CDG': [1080, 80, ...BASN], 'Mitry': [1080, 170, ...BASN],
  'Pontoise': [170, 95, ...BASN], 'Montigny': [310, 95, ...BASN], 'Versailles': [320, 450, ...BASN], 'Juvisy': [800, 600, -26, -2, 'right'], 'Brétigny': [690, 645, 0, 31, 'center'], 'Dourdan': [520, 645, -22, 6, 'right'], 'Étampes': [520, 718, -22, 6, 'right'],
  'Creil': [711, 40, 22, 4, 'left'], 'Orry': [711, 130, 22, 4, 'left'], 'Corbeil': [900, 680, 14, 30, 'left'], 'Malesherbes': [900, 752, 22, 6, 'left'], 'Melun': [1085, 625, 0, 31, 'center'],
  'Villiers': [1165, 410, ...BASN], 'Tournan': [1290, 410, ...BASN],
};
const PLUSIEURS = { 'Nanterre': 1, 'La Défense': 1, 'Saint-Lazare': 1, 'Châtelet': 2, 'Gare du Nord': 2, 'Gare de Lyon': 3 }; // 1 : pastille verticale, 2 : horizontale, 3 : en biais
// tronçons par ligne : [de, à, points] ; les noms absents d'ARRETS sont des bifurcations ou des limites d'incident, non affichées
const RESEAU = {
  A: [['Cergy', 'Maisons', [[90, 221], [210, 341]]], ['Poissy', 'Maisons', [[90, 341], [210, 341]]], ['Maisons', 'Nanterre', [[210, 341], [330, 341]]], ['Nanterre', 'La Défense', [[330, 341], [440, 341]]], ['La Défense', 'Saint-Lazare', [[440, 341], [560, 341]]], ['Saint-Lazare', 'Châtelet', [[560, 341], [589, 370], [700, 370]]], ['Châtelet', 'Gare de Lyon', [[700, 370], [751, 370], [800, 419]]], ['Gare de Lyon', 'Vincennes', [[800, 419], [940, 419]]],
    ['Vincennes', 'Val de Fontenay', [[940, 419], [951, 419], [990, 380]]], ['Val de Fontenay', 'Marne-la-Vallée', [[990, 380], [1070, 300], [1290, 300]]], ['Vincennes', 'F1', [[940, 419], [965, 444]]], ['F1', 'F2', [[965, 444], [1021, 500], [1070, 500]]], ['F2', 'Boissy', [[1070, 500], [1130, 500]]]],
  B: [['Saint-Rémy', 'Gif', [[190, 560], [330, 560]]], ['Gif', 'Massy', [[330, 560], [470, 560]]], ['Massy', 'Saint-Michel', [[470, 560], [570, 560], [650, 480], [650, 450]]], ['Saint-Michel', 'Châtelet', [[650, 450], [689, 411], [689, 370]]], ['Châtelet', 'Gare du Nord', [[689, 370], [689, 260]]], ['Gare du Nord', 'Aulnay', [[689, 260], [689, 235], [754, 170], [880, 170]]], ['Aulnay', 'BB', [[880, 170], [950, 170]]], ['BB', 'Mitry', [[950, 170], [1080, 170]]], ['BB', 'Aéroport CDG', [[950, 170], [1040, 80], [1080, 80]]]],
  C: [['Pontoise', 'Montigny', [[170, 95], [310, 95]]], ['Montigny', 'Ermont', [[310, 95], [380, 95]]], ['Ermont', 'BC', [[380, 95], [500, 215], [500, 400], [550, 450]]], ['Versailles', 'BC', [[320, 450], [550, 450]]], ['BC', 'Saint-Michel', [[550, 450], [650, 450]]], ['Saint-Michel', 'Choisy', [[650, 450], [720, 450], [789, 519], [789, 545]]], ['Choisy', 'Juvisy', [[789, 545], [789, 600]]], ['Juvisy', 'Brétigny', [[789, 600], [744, 645], [690, 645]]], ['Brétigny', 'Dourdan', [[690, 645], [520, 645]]], ['Brétigny', 'Étampes', [[690, 645], [617, 718], [520, 718]]]],
  D: [['Creil', 'Orry', [[711, 40], [711, 130]]], ['Orry', 'Gare du Nord', [[711, 130], [711, 260]]], ['Gare du Nord', 'Châtelet', [[711, 260], [711, 370]]], ['Châtelet', 'Gare de Lyon', [[711, 370], [782, 441], [800, 441]]], ['Gare de Lyon', 'BD', [[800, 441], [850, 491], [850, 510]]], ['BD', 'Juvisy', [[850, 510], [850, 561], [811, 600]]], ['BD', 'Melun', [[850, 510], [965, 625], [1085, 625]]], ['Juvisy', 'Corbeil', [[811, 600], [811, 605], [886, 680], [900, 680]]], ['Corbeil', 'Melun', [[900, 680], [1030, 680], [1085, 625]]], ['Corbeil', 'Malesherbes', [[900, 680], [900, 752]]]],
  E: [['Nanterre', 'La Défense', [[330, 319], [440, 319]]], ['La Défense', 'Saint-Lazare', [[440, 319], [560, 319]]], ['Saint-Lazare', 'Gare du Nord', [[560, 319], [620, 319], [679, 260], [700, 260]]], ['Gare du Nord', 'Val de Fontenay', [[700, 260], [870, 260], [990, 380]]], ['Val de Fontenay', 'Nogent', [[990, 380], [1020, 410], [1065, 410]]], ['Nogent', 'Villiers', [[1065, 410], [1165, 410]]], ['Villiers', 'Tournan', [[1165, 410], [1290, 410]]]],
};
const ecart = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function arrondi(P, r = 16) { const o = [P[0]]; for (let i = 1; i < P.length - 1; i++) { const a = P[i - 1], b = P[i], c = P[i + 1], u = Math.min(r, ecart(a, b) / 2), v = Math.min(r, ecart(b, c) / 2), p = [mix(b[0], a[0], u / ecart(a, b)), mix(b[1], a[1], u / ecart(a, b))], q = [mix(b[0], c[0], v / ecart(b, c)), mix(b[1], c[1], v / ecart(b, c))]; for (let k = 0; k <= 5; k++) { const w = k / 5; o.push([(1 - w) ** 2 * p[0] + 2 * w * (1 - w) * b[0] + w * w * q[0], (1 - w) ** 2 * p[1] + 2 * w * (1 - w) * b[1] + w * w * q[1]]); } } o.push(P.at(-1)); return o; }
const TRONCONS = []; for (const l in RESEAU) for (const [a, b, p] of RESEAU[l]) TRONCONS.push({ l, a, b, p: arrondi(p), id: `${l}:${a}>${b}` });
const troncon = (l, a, b) => TRONCONS.find(z => z.l === l && ((z.a === a && z.b === b) || (z.a === b && z.b === a)));
function suite(l, noms) { return noms.slice(1).map((n, i) => { const z = troncon(l, noms[i], n); if (!z) throw Error(`tronçon absent : ${l} ${noms[i]} ${n}`); return z; }); }

// ---------- les vrais incidents ----------
// heures de publication des messages, puis de leur remplacement ou de leur retrait
const INCIDENTS = [
  ['A', 'gene', '4:30', '5:35', [['Cergy', 'Maisons'], ['Poissy', 'Maisons']]], ['A', 'gene', '5:35', '12:36', 'tout'],
  ['A', 'coupe', '5:49', '6:25', [['Cergy', 'Maisons']], 'coupé vers Cergy'], ['A', 'coupe', '6:25', '8:57', [['Cergy', 'Maisons', 'Nanterre'], ['Poissy', 'Maisons']], 'coupé à l’ouest de Nanterre'], ['A', 'coupe', '6:06', '10:34', [['F1', 'F2']], 'coupé vers Boissy'],
  ['B', 'gene', '7:32', '9:02', [['Saint-Rémy', 'Gif']]], ['B', 'gene', '9:15', '9:30', [['Saint-Rémy', 'Gif', 'Massy', 'Saint-Michel', 'Châtelet', 'Gare du Nord']]], ['B', 'coupe', '10:29', '11:14', [['Saint-Rémy', 'Gif']], 'coupé vers Saint-Rémy'],
  ['C', 'gene', '4:30', '5:42', [['Dourdan', 'Brétigny']]], ['C', 'gene', '5:42', '7:06', [['Dourdan', 'Brétigny', 'Juvisy', 'Choisy', 'Saint-Michel', 'BC']]], ['C', 'coupe', '5:42', '6:51', [['Dourdan', 'Brétigny']], 'coupé vers Dourdan'],
  ['C', 'coupe', '5:33', '6:45', [['Pontoise', 'Montigny', 'Ermont']], 'coupé vers Pontoise'], ['C', 'coupe', '6:45', '7:42', [['Pontoise', 'Montigny']], 'coupé vers Pontoise'], ['C', 'gene', '6:45', '9:00', [['Pontoise', 'Montigny', 'Ermont', 'BC', 'Saint-Michel', 'Choisy']]],
  ['D', 'coupe', '4:30', '12:46', [['Corbeil', 'Melun']], 'coupé entre Corbeil et Melun'], ['D', 'coupe', '4:30', '11:34', [['Corbeil', 'Malesherbes']], 'coupé au sud de Corbeil'], ['D', 'gene', '11:34', '12:46', [['Juvisy', 'Corbeil', 'Malesherbes']]],
  ['D', 'gene', '6:25', '8:19', [['Orry', 'Gare du Nord', 'Châtelet', 'Gare de Lyon']]], ['D', 'coupe', '6:37', '6:49', [['Creil', 'Orry']], 'coupé vers Creil et Corbeil'], ['D', 'gene', '8:19', '11:26', [['Gare de Lyon', 'BD', 'Juvisy', 'Corbeil']]],
  ['E', 'gene', '5:12', '11:32', 'tout'], ['E', 'coupe', '5:44', '6:11', [['Nogent', 'Villiers', 'Tournan']], 'coupé vers Tournan'], ['E', 'coupe', '6:11', '8:13', [['Villiers', 'Tournan']], 'coupé vers Tournan'],
].map(([l, type, a, b, ou, dit]) => ({ l, type, a: aT(a), b: aT(b), dit, z: new Set((ou === 'tout' ? TRONCONS.filter(z => z.l === l) : ou.flatMap(n => suite(l, n))).map(z => z.id)) }));
const enCours = t => INCIDENTS.filter(i => t >= i.a && t < i.b);
const etatTroncon = (id, t) => { let e = ''; for (const i of INCIDENTS) if (t >= i.a && t < i.b && i.z.has(id)) { if (i.type === 'coupe') return 'coupe'; e = 'gene'; } return e; };
const etatPlan = t => { let c = ''; INCIDENTS.forEach((i, n) => { if (t >= i.a && t < i.b) c += n + ','; }); return c; };
const etatLigneL = (l, t) => { const L = enCours(t).filter(i => i.l === l), c = L.filter(i => i.type === 'coupe'); if (c.length) return [2, l === 'A' && c.length > 1 ? 'coupé à l’ouest et vers Boissy' : l === 'D' && c.length > 2 ? 'coupé vers Creil et au sud' : l === 'D' && c.length > 1 ? 'coupé au sud de Corbeil' : l === 'C' && c.length > 1 ? 'coupé vers Pontoise et Dourdan' : c[0].dit]; return L.length ? [1, 'perturbé'] : [0, 'aucune perturbation']; };
const etatGare = (n, t) => { let m = 0; for (const z of TRONCONS) if (z.a === n || z.b === n) { const e = etatTroncon(z.id, t); if (e === 'coupe') return 2; if (e) m = 1; } return m; };
// arbres tombés : seulement là où un message de la matinée en parle
const ARBRES = [{ x: 210, y: 341, a: aT('6:25'), b: aT('8:57') }, { x: 1006, y: 487, a: aT('6:06'), b: aT('10:34') }];

// ---------- trains : ils avancent d'une gare à l'autre, et font demi-tour devant une coupure ----------
const PARCOURS = [['A', 'Cergy', 'Maisons', 'Nanterre', 'La Défense', 'Saint-Lazare', 'Châtelet', 'Gare de Lyon', 'Vincennes', 'Val de Fontenay', 'Marne-la-Vallée'], ['A', 'Poissy', 'Maisons', 'Nanterre', 'La Défense', 'Saint-Lazare', 'Châtelet', 'Gare de Lyon', 'Vincennes', 'F1', 'F2', 'Boissy'],
  ['B', 'Saint-Rémy', 'Gif', 'Massy', 'Saint-Michel', 'Châtelet', 'Gare du Nord', 'Aulnay', 'BB', 'Aéroport CDG'], ['B', 'Massy', 'Saint-Michel', 'Châtelet', 'Gare du Nord', 'Aulnay', 'BB', 'Mitry'],
  ['C', 'Pontoise', 'Montigny', 'Ermont', 'BC', 'Saint-Michel', 'Choisy', 'Juvisy', 'Brétigny', 'Étampes'], ['C', 'Versailles', 'BC', 'Saint-Michel', 'Choisy', 'Juvisy', 'Brétigny', 'Dourdan'],
  ['D', 'Creil', 'Orry', 'Gare du Nord', 'Châtelet', 'Gare de Lyon', 'BD', 'Melun'], ['D', 'Orry', 'Gare du Nord', 'Châtelet', 'Gare de Lyon', 'BD', 'Juvisy', 'Corbeil'], ['D', 'Corbeil', 'Malesherbes'], ['D', 'Melun', 'Corbeil'],
  ['E', 'Nanterre', 'La Défense', 'Saint-Lazare', 'Gare du Nord', 'Val de Fontenay', 'Nogent', 'Villiers', 'Tournan']].map(([l, ...noms]) => {
    const P = [], bornes = [0], ids = []; let L = 0; suite(l, noms).forEach((z, i) => { const p = z.a === noms[i] ? z.p : z.p.slice().reverse(); p.forEach((q, j) => { if (!j && P.length) return; if (P.length) L += ecart(P.at(-1), q); P.push([...q, L]); }); bornes.push(L); ids.push(z.id); });
    return { l, noms, P, L, bornes, ids, gares: noms.map((n, i) => ARRETS[n] ? bornes[i] : -1).filter(s => s >= 0) }; });
function pointSur(R, s) { const P = R.P; let i = 0; const u = borne(s, 0, R.L); while (i < P.length - 2 && u > P[i + 1][2]) i++; const a = P[i], b = P[i + 1], n = (b[2] - a[2]) || 1, dx = (b[0] - a[0]) / n, dy = (b[1] - a[1]) / n; return [a[0] + dx * (s - a[2]), a[1] + dy * (s - a[2]), dx, dy]; }
const VOIE = 5, VOIT = 15, FLOTTE = [[0, .02, 1], [0, .36, 1], [0, .62, -1], [0, .97, -1], [1, .03, 1], [1, .5, 1], [1, .8, -1], [2, .02, 1], [2, .4, 1], [2, .72, -1], [3, .98, -1], [3, .25, 1], [4, .03, 1], [4, .5, 1], [4, .96, -1], [5, .02, 1], [5, .92, -1], [6, .03, 1], [6, .72, 1], [6, .97, -1], [7, .4, -1], [7, .75, 1], [8, 1, -1], [10, .02, 1], [10, .33, 1], [10, .62, -1], [10, .9, -1]];
const PAS = .1; let MOUV = null;
const voitures = (R, s, lat, n) => Array.from({ length: n }, (_, i) => { const u = s + (i - (n - 1) / 2) * VOIT, a = pointSur(R, u - 5), b = pointSur(R, u + 5), m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / m, dy = (b[1] - a[1]) / m; return [(a[0] + b[0]) / 2 - dy * lat, (a[1] + b[1]) / 2 + dx * lat, dx, dy]; });
function simuleTrains() {
  const T = FLOTTE.map(([r, k, d], i) => { const R = PARCOURS[r], s = R.gares.reduce((a, b) => Math.abs(b - k * R.L) < Math.abs(a - k * R.L) ? b : a); return { i, R, s, d, lat: d * VOIE, v: 0, arret: 1 + alea(i) * 2, pos: null, attend: -1, cede: 0 }; });
  const traces = T.map(() => []), caisses = o => o.pos ??= voitures(o.R, o.s, o.lat, 3);
  const libre = (o, s, d, lat, t) => { // rien devant sur ma voie, ni en travers à un croisement ?
    const pts = [18, 30, 42].map(e => { const p = pointSur(o.R, borne(s + d * e, 0, o.R.L)); return [p[0] - p[3] * lat, p[1] + p[2] * lat, p[2] * d, p[3] * d]; });
    for (const q of T) { if (q === o || (q.attend === o.i && o.i < q.i) || (q.R.l !== o.R.l && o.cede > 1.5)) continue; for (const c of caisses(q)) for (const p of pts) if (Math.abs(c[0] - p[0]) < 20 && Math.abs(c[1] - p[1]) < 20 && Math.hypot(c[0] - p[0], c[1] - p[1]) < (q.R.l === o.R.l ? 9 : 13)) { o.attend = q.i; if (q.R.l !== o.R.l) o.cede += PAS; return false; } } o.attend = -1; o.cede = o.cede > 1.5 ? o.cede - .03 : 0; return true; };
  // le prochain embranchement devant un train : [nom, distance, tronçon d'arrivée, tronçon de sortie]
  const jonction = o => { const R = o.R; let m = null; for (let i = 1; i < R.noms.length - 1; i++) { const e = (R.bornes[i] - o.s) * o.d; if (e > .01 && e < 70 && (!m || e < m[1])) m = [R.noms[i], e, R.ids[o.d > 0 ? i - 1 : i], R.ids[o.d > 0 ? i : i - 1]]; } return m; };
  // deux trains qui arrivent de branches différentes vers la même voie : le plus proche passe
  const priorite = o => { const a = jonction(o); return !a || !T.some(q => { if (q === o || q.R.l !== o.R.l) return false; const b = jonction(q); return b && b[0] === a[0] && b[2] !== a[2] && b[3] === a[3] && (b[1] < a[1] - .01 || (Math.abs(b[1] - a[1]) <= .01 && q.i < o.i)); }); };
  for (let n = -250; n < DUREE_L / PAS + 1; n++) { const t = n * PAS, T0 = Math.max(0, t);
    for (const o of T) { const R = o.R; let bouge = 0;
      if (Math.abs(o.lat - o.d * VOIE) > .01) { o.lat += Math.sign(o.d * VOIE - o.lat) * Math.min(.8, Math.abs(o.d * VOIE - o.lat)); }
      const g = R.gares.findIndex(s => Math.abs(s - o.s) < .01);
      const k = R.bornes.findIndex((b, i) => i < R.ids.length && (o.d > 0 ? o.s >= b - .01 && o.s < R.bornes[i + 1] - .01 : o.s > b + .01 && o.s <= R.bornes[i + 1] + .01)); // tronçon devant soi
      const ici = k < 0 ? '' : etatTroncon(R.ids[k], T0);
      if (g >= 0 && o.arret > 0) { o.arret -= PAS; }
      else if (g >= 0) { const suivante = R.gares[g + o.d]; let ferme = suivante === undefined; if (!ferme) for (let i = 0; i < R.ids.length; i++) { const a = Math.min(o.s, suivante), b = Math.max(o.s, suivante); if (R.bornes[i] >= a - .01 && R.bornes[i + 1] <= b + .01 && etatTroncon(R.ids[i], T0) === 'coupe') ferme = true; }
        if (ferme) { const autre = R.gares[g - o.d]; let aussi = autre === undefined; if (!aussi) for (let i = 0; i < R.ids.length; i++) { const a = Math.min(o.s, autre), b = Math.max(o.s, autre); if (R.bornes[i] >= a - .01 && R.bornes[i + 1] <= b + .01 && etatTroncon(R.ids[i], T0) === 'coupe') aussi = true; }
          if (!aussi) { const p = pointSur(R, o.s), y = [p[0] + p[3] * o.d * VOIE, p[1] - p[2] * o.d * VOIE]; if (!T.some(q => q !== o && caisses(q).some(c => ecart(c, y) < 36 && Math.abs((c[0] - y[0]) * p[3] - (c[1] - y[1]) * p[2]) < 7))) { o.d = -o.d; o.arret = 1.2; } } }
        else if (priorite(o) && libre(o, o.s, o.d, o.d * VOIE)) bouge = 1; }
      else if (ici !== 'coupe' && priorite(o) && libre(o, o.s, o.d, o.d * VOIE)) { bouge = 1; const lim = o.d > 0 ? R.bornes[k + 1] : R.bornes[k]; if (Math.abs(lim - o.s) < 34 && R.ids[k + o.d] && !R.gares.some(s => Math.abs(s - lim) < .01) && etatTroncon(R.ids[k + o.d], T0) === 'coupe') bouge = 0; }
      const max = ici === 'gene' ? 34 : 58; o.v = bouge ? Math.min(max, o.v + 9) : 0;
      if (o.v) { const but = R.gares.filter(s => (s - o.s) * o.d > .01).reduce((a, b) => Math.abs(b - o.s) < Math.abs(a - o.s) ? b : a, 1e9), reste = Math.abs(but - o.s), e = Math.min(o.v * PAS, reste, Math.max(.5, reste * .16)); o.s = reste - e < .02 ? but : o.s + o.d * e; if (o.s === but) { o.v = 0; o.arret = ici === 'gene' ? 1.5 : .9; } o.pos = null; }
      if (Math.abs(o.lat - o.d * VOIE) > .01) o.pos = null;
      if (n >= 0) traces[o.i].push([o.s, o.lat, o.d, ici === 'coupe' ? 1 : 0]); } }
  return traces;
}
const etatTrainR = (i, t) => { const l = MOUV[i], u = borne(t / PAS, 0, l.length - 1.001), n = Math.floor(u), a = l[n], b = l[n + 1]; return [mix(a[0], b[0], u - n), mix(a[1], b[1], u - n), a[2], a[3]]; };

// ---------- pixels ----------
const PLAT = { ecran: (x, y) => [x, y], P: (x, y) => y * 2 };
const carre = (x, y, w, h, c, D) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = Math.round(x) + i, Y = Math.round(y) + j; if (X >= 0 && Y >= 0 && X < AL && Y < AH) pose(Y * AL + X, D, c, 0); } };
const TEINTE_N = Object.fromEntries(Object.entries(TEINTE).map(([k, c]) => [k, parseInt(c.slice(1), 16)]));
function voitureP(x, y, dx, dy, c, avant, arriere, arretee, cli, k) { // une voiture vue de dessus, orientée
  x /= 2; y /= 2; const a = 3.6, b = 2.5; for (let py = Math.floor(y - 6); py <= y + 6; py++) for (let px = Math.floor(x - 6); px <= x + 6; px++) { const X = px + .5 - x, Y = py + .5 - y, u = X * dx + Y * dy, w = Math.abs(-X * dy + Y * dx), e = Math.abs(u); if (e > a + 1 || w > b + 1 || px < 0 || py < 0 || px >= AL || py >= AH) continue;
    const bord = e > a || w > b; if (bord && e > a && w > b - .2) continue; pose(py * AL + px, 300 + (bord ? 0 : 1), bord ? melange(0xC4C9CF, 0x343A44, CONTOUR) : avant && u > a - 1.5 ? 0x3A5468 : arriere && u < -a + 1 ? (arretee && cli ? 0xFF5B48 : 0xA83A30) : w < .9 ? c : 0xF7F7F4, k); }
}
function pastille(n, t) { const [x, y] = ARRETS[n], e = etatGare(n, t), m = PLUSIEURS[n] || 0, [ax, ay] = [[0, 0], [0, 5.5], [5.5, 0], [0, 5.5]][m], X = x / 2, Y = y / 2, r = 3.6; for (let py = Math.floor(Y - 13); py <= Y + 13; py++) for (let px = Math.floor(X - 13); px <= X + 13; px++) { const u = px + .5 - X, w = py + .5 - Y, d = Math.hypot(u - borne(u, -ax, ax), w - borne(w, -ay, ay)); if (d > r + 1.2 || px < 0 || py < 0 || px >= AL || py >= AH) continue; pose(py * AL + px, 200, d > r ? (e === 2 ? melange(0xE3A79E, 0xB93A2B, CONTOUR) : melange(0xBDBAB4, 0x2B2A28, CONTOUR)) : 0xFFFFFF, 0); } }
const GENS_L = {}; // un voyageur par message, créé avec la liste LM
// où se tient le bonhomme, par rapport au point de la gare (repère des pixels)
const PIED = { 'Châtelet': [0, -7], 'Gare du Nord': [-15, 4], 'Gare de Lyon': [9, -9], 'Creil': [-15, 27], 'Orry': [-12, 5], 'Juvisy': [16, 8], 'Saint-Michel': [-9, -6], 'Malesherbes': [-12, 3], 'Corbeil': [-10, -4], 'Nanterre': [0, -11], 'La Défense': [0, -11], 'Saint-Lazare': [0, -11], 'Val de Fontenay': [0, -8], 'Melun': [6, -5], 'Boissy': [-14, -4] };
const pied = n => { const [dx, dy] = PIED[n] || [0, -6]; return [ARRETS[n][0] / 2 + dx, ARRETS[n][1] / 2 + dy]; };
const VIENT = .7, PART = .8; // il se dessine avant de poser sa question, puis s'efface après avoir lu la réponse
function personneP(q, t) {
  const d = t - q.t + VIENT, f = VIENT + delai(q) + LIRE; if (d < 0 || d > f + PART) return;
  const [x, y] = pied(q.lieu), k = Math.max(1 - d / VIENT, (d - f) / PART, 0), saut = d < VIENT ? Math.round(Math.sin(borne(d / VIENT) * Math.PI) * 5) : 0;
  poserSprite(PLAT, sprite(GENS_L[q.lieu], 12, 1, d > f - .5 ? 'debout' : 'tel'), x, y - saut, 0, k);
}
function arbreTombe(x, y, k) { x /= 2; y /= 2; for (let i = -9; i <= 5; i++) carre(x + i, y - 1 + Math.round(i * .25), 1, 2, i % 3 ? 0x8A5F3C : 0x74492B, 520); for (const [a, b, r, c] of [[8, 1, 4.6, 0x4F8A4A], [12, 3, 4, 0x64A257], [10, -2, 3.4, 0x78B565], [13, 0, 2.6, 0x4F8A4A]]) for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (Math.hypot(i, j) < r && !(Math.hypot(i, j) > r - 1.3 && bruit2(i + a, j + b) > .6)) carre(x + a + i, y + b + j, 1, 1, bruit2(i * 1.3 + a, j + b * 3) > .72 ? ton(c, 1.18) : c, 521); }
const CADRE = [1172, 72, 1398, 236]; // autour des deux bureaux et de leurs étiquettes
const BUREAU = { ia: [618, 88], routine: [672, 88] };
function posteP(t) {
  const act = p => LM.some(q => q.par === p && t > q.t + 1.1 && t < q.t + delai(q) + .2), im = v => Math.floor(t * v) & 1, nee = t >= APPRIS_L;
  for (const [k, a] of [['ia', AGENT], ['routine', ROBOT]]) { const [x, y] = BUREAU[k], on = act(k); if (k === 'ia' || nee) poserSprite(PLAT, sprite(a, 16, 1, on || (k === 'ia' && t % 3 < 1.1) ? 'frappe' : 'debout', im(on ? 9 : 4)), x, y - 7, 0);
    const D = 900; carre(x - 23, y - 19, 46, 3, 0xC99A62, D); carre(x - 23, y - 16, 46, 16, 0xA97B4A, D); carre(x - 23, y - 16, 46, 1, 0x86603A, D); carre(x - 19, y - 13, 16, 7, 0x9A6E41, D); carre(x + 3, y - 13, 16, 7, 0x9A6E41, D); carre(x - 13, y - 10, 4, 1, 0xF2C230, D); carre(x + 9, y - 10, 4, 1, 0xF2C230, D);
    carre(x + 8, y - 30, 14, 9, 0x2B3138, D); carre(x + 9, y - 29, 12, 7, on ? (k === 'ia' ? 0x7CC0F2 : 0x6BF0B0) : 0x46566A, D); carre(x + 14, y - 21, 3, 2, 0x2B3138, D); if (k === 'ia') { carre(x - 20, y - 23, 4, 4, 0xD9574A, D); carre(x - 16, y - 22, 1, 2, 0xD9574A, D); } }
}
function preparer() { if (!MOUV) MOUV = simuleTrains(); }
function pixelsLigne(t) {
  preparer(); VC.fill(-1); VP.fill(-1e9); VA.fill(0); const cli = Math.floor(t * 2) % 2, nuit = Math.max(1 - t / .9, (t - DUREE_L + .9) / .9, 0);
  for (const n in ARRETS) pastille(n, t);
  FLOTTE.forEach((_, i) => { const [s, lat, d, arret] = etatTrainR(i, t), R = PARCOURS[FLOTTE[i][0]], V = voitures(R, s, lat, 3); V.forEach(([x, y, dx, dy], j) => voitureP(x, y, dx * d, dy * d, TEINTE_N[R.l], d > 0 ? j === 2 : j === 0, d > 0 ? j === 0 : j === 2, arret, cli, nuit)); });
  for (const q of LM) personneP(q, t);
  for (const a of ARBRES) if (t >= a.a && t < a.b) arbreTombe(a.x, a.y);
  posteP(t);
  for (let i = 0; i < N; i++) pix[i] = VC[i] < 0 ? 0 : abgr(VC[i], VA[i]); tg.putImageData(image, 0, 0);
}

// ---------- messages : la question, et une réponse écrite à partir du vrai message de l'opérateur ----------
const insec = s => s.replace(/ ([?!:;])/g, '\u00a0$1');
const LM = [
  { t: 15.3, lieu: 'Dourdan', c: 0xE2578F, nom: 'Léa', par: 'ia', q: 'Aucun train à Dourdan, c’est normal ?', r: 'Trafic interrompu entre Dourdan et Brétigny : obstacle sur la voie. Fin annoncée à 8h.', der: 'L’agent lit le message de l’opérateur : la zone, la cause et l’heure annoncée.' },
  { t: 24.6, lieu: 'Poissy', c: 0x2FA8C9, nom: 'Nadia', par: 'ia', q: 'Pourquoi plus rien à Poissy ??', r: 'Un arbre est tombé sur la voie à Maisons-Laffitte. Interrompu jusqu’à 9h, sans garantie.', der: 'La cause vient du message de l’opérateur, pas d’une supposition.' },
  { t: 34, lieu: 'Tournan', c: 0xF2B42E, nom: 'Marc', par: 'ia', q: 'Ça roule de Tournan à Paris ?', r: 'Non, c’est interrompu au départ de Tournan. Reprise annoncée à 10h, sans garantie.', der: 'L’agent compare le trajet demandé avec la partie coupée.' },
  { t: 43.4, lieu: 'Saint-Rémy', c: 0xA55BC9, nom: 'Zoé', par: 'ia', q: 'Ça roule de Saint-Rémy à Châtelet ?', r: 'Oui, mais c’est perturbé entre Saint-Rémy et Gif : obstacle sur la voie.', der: 'Perturbé n’est pas coupé : l’agent fait la différence.' },
  { t: 52.8, lieu: 'Boissy', c: 0x3E7CB1, nom: 'Hugo', par: 'ia', q: 'Ça reprend quand à Boissy ?', r: 'Reprise annoncée à 10h45, sans garantie. Un arbre bloque la voie vers Champigny.', der: 'La routine ne traite que les trajets : cette question reste à l’agent.' },
  { t: 62.2, lieu: 'Melun', c: 0xD9574A, nom: 'Awa', par: 'routine', q: 'Ça roule de Melun à Corbeil ?', r: 'Non, c’est interrompu sur ce trajet, à cause de la tempête.', der: 'La routine reconnaît la forme de la question : seul le trajet change.' },
  { t: 75, lieu: 'Gif', c: 0x4E9A6A, nom: 'Inès', par: 'routine', q: 'Ça roule de Gif à Saint-Rémy ?', r: 'Non, c’est interrompu sur ce trajet : équipes techniques à Courcelle.', der: 'La routine lit la même source que l’agent.' },
  { t: 86.5, lieu: 'Villiers', c: 0xE2578F, nom: 'Théo', par: 'routine', q: 'Ça roule de Villiers à Saint-Lazare ?', r: 'Oui, aucune perturbation annoncée sur ce trajet.', der: 'Le message de l’opérateur a été retiré à 11:32.' },
].map(m => ({ ...m, q: insec(m.q), r: insec(m.r), der: m.der }));
LM.forEach((m, i) => { GENS_L[m.lieu] = Object.assign(allure(3100 + i * 7), { haut: m.c, bonnet: 0, manteau: false, valise: 0 }); });

// ---------- crayon : refait seulement quand un incident change ----------
function crayon(P, c, l, a, s, j = 1.6) { ctx.strokeStyle = c; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = l; ctx.globalAlpha = a; ctx.beginPath(); P.forEach(([x, y], i) => { const X = x + (alea(s + i * 3) - .5) * j, Y = y + (alea(s + i * 3 + 1) - .5) * j; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); ctx.globalAlpha = 1; }
const fin = (P, pas) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const n = Math.max(1, Math.round(ecart(P[i], P[i + 1]) / pas)); for (let k = 0; k < n; k++) o.push([mix(P[i][0], P[i + 1][0], k / n), mix(P[i][1], P[i + 1][1], k / n)]); } o.push(P.at(-1)); return o; };
const courbe = P => { const o = []; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]; for (let k = 0; k < 8; k++) { const u = k / 8; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u ** 3))); } } o.push(P.at(-1)); return o; };
const SEINE = courbe([[1190, 700], [1130, 655], [1040, 655], [960, 590], [905, 545], [830, 470], [752, 412], [690, 412], [612, 408], [545, 470], [450, 485], [398, 420], [470, 290], [585, 185], [520, 165], [395, 250], [290, 285], [262, 395], [195, 405], [155, 300], [100, 285], [10, 300]]);
function croquisLigne(t) {
  // la Seine et Paris, à peine posés
  crayon(SEINE, '#A9D3E6', 15, .34, 1, 1); crayon(SEINE, '#7FB9D3', 1.3, .5, 60, 4);
  { const p = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283; p.push([692 + Math.cos(a) * 176, 358 + Math.sin(a) * 142]); } trait(p, .2, 1.2, 1700, 3); txt2('Paris', 612, 268); }
  // repères dessinés : tours, tour de fer, château, forêts, avion
  for (const [x, w, h] of [[394, 15, 34], [414, 20, 50], [462, 16, 42], [483, 13, 28]]) { trait([[x, 262], [x, 262 - h], [x + w, 262 - h], [x + w, 262]], .4, 1.2, 1710 + x, 2); for (let i = 6; i < h - 4; i += 8) trait([[x + 3, 262 - i], [x + w - 3, 262 - i]], .22, 1, 1730 + x + i, 1); }
  trait([[575, 402], [588, 366], [591, 344]], .45, 1.2, 1801, 1); trait([[608, 402], [595, 366], [591, 344]], .45, 1.2, 1802, 1); trait([[582, 385], [601, 385]], .4, 1.1, 1803, 1); trait([[587, 368], [596, 368]], .4, 1.1, 1804, 1); trait([[584, 402], [591, 393], [599, 402]], .35, 1.1, 1805, 1);
  trait([[196, 470], [196, 446], [206, 438], [216, 446], [232, 446], [232, 434], [246, 424], [260, 434], [260, 446], [276, 446], [286, 438], [296, 446], [296, 470], [196, 470]], .4, 1.2, 1810, 2); for (let i = 0; i < 8; i++) trait([[204 + i * 12, 454], [204 + i * 12, 462]], .3, 1, 1820 + i, 1);
  [[60, 640 - 90, 0], [120, 470, 14], [92, 486, 17], [148, 492, 13], [1010, 748, 15], [1046, 756, 18], [1080, 744, 14], [985, 762, 12], [820, 92, 14], [850, 84, 17], [880, 94, 13], [380, 690, 13], [350, 700, 16], [1262, 498, 17], [1292, 506, 13], [1322, 500, 0], [610, 108, 14], [582, 100, 17], [1230, 505, 14]].forEach(([x, y, r], i) => r && arbreCrayon(x, y, r, 1840 + i * 21, .28));
  { const x = 1000, y = 52; trait([[x - 26, y], [x + 16, y - 6], [x + 28, y - 3], [x + 16, y + 3], [x - 24, y + 5], [x - 34, y - 12], [x - 26, y]], .45, 1.2, 1900, 1.5); trait([[x, y], [x - 14, y + 16], [x - 6, y + 16], [x + 10, y]], .4, 1.2, 1905, 1.5); }
  // le cadre des deux bureaux : quatre traits repassés, qui dépassent un peu aux coins
  { const [x, y, X, Y] = CADRE, cotes = [[[x - 7, y + 1], [X + 5, y - 2]], [[X, y - 7], [X + 1, Y + 6]], [[X + 7, Y], [x - 5, Y + 2]], [[x, Y + 7], [x - 1, y - 6]]];
    cotes.forEach(([a, b], i) => { const m = [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]; crayon(courbe([a, ...m, b]), '#1E1C1A', 1.7, .85, 1950 + i * 60, .5); const e = i % 2 ? [3, 0] : [0, 3]; crayon(courbe([a, ...m, b].map(([u, v], k) => [u + e[0] * (k - .6), v + e[1] * (k - .6)])), '#1E1C1A', 1, .4, 2250 + i * 60, .7); }); }
  // les lignes, au crayon de couleur
  TRONCONS.forEach((z, i) => { const e = etatTroncon(z.id, t), P = fin(z.p, 14), s = 2000 + i * 97, c = TEINTE[z.l];
    if (e === 'coupe') { crayon(P, '#F3B7AC', 15, .55, s, 1.4); const Q = fin(z.p, 9); for (let k = 0; k < Q.length - 1; k++) { const [x, y] = Q[k]; crayon([[x - 5, y + 5], [x + 5, y - 5]], '#C8321F', 2.2, .9, s + k * 5, 2); } return; }
    if (e) { crayon(P, '#F6B24A', 19, .38, s + 7, 1.6); }
    crayon(P, c, 8.5, .82, s, 1.2); crayon(P, c, 5, .55, s + 31, 4); crayon(P, '#FFFFFF', 1, .5, s + 51, 5); });
}
function txt2(s, x, y) { ctx.font = `650 15px ${TITRE}`; ctx.fillStyle = 'rgba(70,64,56,.45)'; ctx.fillText(s, x, y); }
function pancarte(l, x, y, n = 20) { g.save(); g.translate(x, y); g.rotate((alea(l.charCodeAt(0)) - .5) * .09); g.beginPath(); g.moveTo(-n / 2, -n / 2 + 1); g.lineTo(n / 2 + 1, -n / 2 - 1); g.lineTo(n / 2, n / 2); g.lineTo(-n / 2 - 1, n / 2 + 1); g.closePath(); g.fillStyle = TEINTE[l]; g.fill(); g.strokeStyle = ENCRE; g.lineWidth = 1.3 * CONTOUR; g.stroke(); g.font = `850 ${n * .78}px ${TITRE}`; g.textAlign = 'center'; g.fillStyle = l === 'C' ? ENCRE : '#FFFFFF'; g.fillText(l, 0, n * .28); g.restore(); }
const BOUTS = [['A', 40, 221], ['A', 40, 341], ['A', 1340, 300], ['A', 1182, 500], ['B', 140, 560], ['B', 1130, 80], ['B', 1130, 170], ['C', 120, 95], ['C', 270, 450], ['C', 412, 692], ['D', 645, 32], ['D', 1025, 604], ['E', 1340, 410], ['E', 288, 306]];
// les noms de gares grossissent quand le dessin est petit
const TNOM = () => borne(12.5 / (cadrage(PLANS[1].cv).S / 2 / devicePixelRatio), 16, 18.5);
// ce qu'une bulle ne doit pas cacher : gares et noms, lettres des lignes, date et état des lignes, bureaux, compteurs
function interdits() {
  const n = TNOM(), Z = [[8, 588, 400, 190], [1120, 566, 270, 170], [1164, 64, 242, 180]]; g.save(); g.font = `750 ${n}px ${TITRE}`;
  for (const k in ARRETS) { const [x, y, dx, dy, al] = ARRETS[k], w = g.measureText(k).width, m = PLUSIEURS[k] ? 20 : 11; Z.push([x - m, y - m, 2 * m, 2 * m], [x + dx - (al === 'center' ? w / 2 : al === 'right' ? w : 0), y + dy - n * .8, w, n]); }
  g.restore(); for (const [, x, y] of BOUTS) Z.push([x - 12, y - 12, 24, 24]); return Z;
}
// la place la plus vide près du voyageur, calculée une fois par message
function placeBulle(q, tete) {
  const p = PLANS[1]; p.places ??= { Z: interdits(), V: TRONCONS.flatMap(z => fin(z.p, 12)) }; const deja = p.places[q.nom + q.lieu]; if (deja) return deja;
  const [px, py] = pied(q.lieu).map(v => v * 2), corps = [px - 24, py - 72, 48, 76], centre = [px, py - 40]; let m = 1e9, r, w, h;
  const viser = (x, y) => { const haut = py - 74; return y + h <= haut ? [px, haut] : y >= py ? [px, py + 4] : [x > px ? px + 24 : px - 24, py - 44]; };
  // la pointe non plus ne doit pas barrer un nom
  const barre = (x, y) => { const [vx, vy] = viser(x, y), a = borne(vx, x + 26, x + w - 26), b = borne(vy, y, y + h); let c = 0; for (const z of p.places.Z) for (let i = 0; i <= 12; i++) { const X = mix(a, vx, i / 12), Y = mix(b, vy, i / 12); if (X > z[0] - 10 && X < z[0] + z[2] + 10 && Y > z[1] - 3 && Y < z[1] + z[3] + 3) { c += 260; break; } } return c; };
  const aire = (x, y, [a, b, c, d]) => Math.max(0, Math.min(x + w + 8, a + c) - Math.max(x - 8, a)) * Math.max(0, Math.min(y + h + 8, b + d) - Math.max(y - 12, b));
  let W = 300; for (w of [250, 300, 390]) { h = Math.max(tailleBulle('Agent IA', q.r, w).h, tailleBulle('', q.q, w).h);
    for (let y = 16; y <= AH * 2 - h - 10; y += 8) for (let x = 14; x <= L - w - 16; x += 8) { const dist = Math.hypot(borne(centre[0], x, x + w) - centre[0], borne(centre[1], y, y + h) - centre[1]); if (dist > 330) continue;
      let c = dist * 3 + aire(x, y, corps) * 3; if (c > m) continue; for (const z of p.places.Z) { const a = aire(x, y, z); if (a) c += 700 + a * 2; } if (c > m) continue; for (const [a, b] of p.places.V) if (a > x && a < x + w && b > y && b < y + h) c += 8; if (c < m) c += barre(x, y); if (c < m) { m = c; r = [x, y]; W = w; } } }
  w = W; h = Math.max(tailleBulle('Agent IA', q.r, w).h, tailleBulle('', q.q, w).h);
  const [x, y] = r, vise = viser(x, y); return p.places[q.nom + q.lieu] = { coin: r, larg: w, vise, cache: p.places.Z.filter(z => aire(x, y, z) > 0).length };
}
function textesLigne(t) {
  for (const [l, x, y] of BOUTS) pancarte(l, x, y);
  dateVue('Vendredi 9 janvier 2026', 20, 621, 25); ecrit(heureL(t), 16, 664, 42); ecrit('tempête Goretti', 122, 662, 21);
  'ABCDE'.split('').forEach((l, i) => { const [e, s] = etatLigneL(l, t), y = 686 + i * 20.5; pancarte(l, 27, y - 5, 18); ecrit(s, 46, y + 1, 20, [VERT, JAUNE_GENE, ROUGE][e]); });
  const ia = [BUREAU.ia[0] * 2, 74], ro = [BUREAU.routine[0] * 2, 74]; ecrit('Agent IA', ia[0], 199, 22, BLEU, 'center'); ecrit('lit et répond', ia[0], 219, 16, ENCRE, 'center'); ecrit('Routine', ro[0], 199, 22, VERT, 'center'); ecrit(t >= APPRIS_L ? 'sans IA' : 'à venir', ro[0], 219, 16, ENCRE, 'center');
  const tete = n => { const [x, y] = pied(n); return [x * 2, y * 2 - 78]; };
  for (const [n, h] of [['Tournan', '5:44'], ['Dourdan', '5:42'], ['Nanterre', '6:25'], ['Saint-Rémy', '10:29']]) avion(ia, tete(n), (t - aT(h) + .2) / 1.8, ROUGE);
  for (const q of LM) { const d = t - q.t; if (d < 0 || d > 12) continue; const p = tete(q.lieu), dest = q.par === 'ia' ? ia : ro, c = q.par === 'ia' ? BLEU : VERT, D = delai(q), P = placeBulle(q, p);
    avion(p, dest, d / 1.3, '#' + q.c.toString(16).padStart(6, '0')); avion(dest, p, d - D + 1, c);
    if (d < D) bulle(...P.vise, '', q.q, ENCRE, doux(d / .3), q.nom, P.larg, P.coin); else if (d < D + LIRE) bulle(...P.vise, q.par === 'ia' ? 'Agent IA' : 'Routine', q.r, c, Math.min(doux((d - D) / .3), doux((D + LIRE - d) / .3)), q.nom, P.larg, P.coin); }
  // les noms par-dessus les pointes des bulles, pour rester lisibles
  for (const n in ARRETS) { const [x, y, dx, dy, al] = ARRETS[n], e = etatGare(n, t); txt(n, x + dx, y + dy, TNOM(), e === 2 ? ROUGE : ENCRE, al, 750); }
  const F = LM.filter(q => t >= q.t + delai(q)); compteurs([[LM.filter(q => t >= q.t).length, 'messages reçus', ENCRE], [F.filter(q => q.par === 'ia').length, 'réponses de l’agent IA', BLEU], [F.filter(q => q.par === 'routine').length, 'réponses sans IA', VERT]]);
}

// ---------- le glissement d'une vue à l'autre ----------
{
  const style = document.createElement('style'); style.textContent = `
.vues{position:relative}
.vues .piste{display:flex;align-items:flex-start;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}
.vues .piste::-webkit-scrollbar{display:none}
.vues .piste.tire{scroll-snap-type:none;cursor:grabbing;user-select:none}
.vues canvas{flex:0 0 100%;width:100%;scroll-snap-align:start;scroll-snap-stop:always}
.vues .rangee{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:0 20px;box-sizing:border-box;min-height:46px;max-width:1240px;margin:0 auto;padding:0 16px}
.vues .onglets{display:flex;gap:12px;white-space:nowrap}
.vues .astuce{font:600 15px/1.2 system-ui,Arial,sans-serif;color:#000}.vues .astuce b{display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;margin-right:7px;border:1.5px solid #000;border-radius:50%;background:#FFD93B;font:800 16px/1 system-ui,Arial,sans-serif}
.vues .reglages{display:flex;justify-content:flex-end;gap:18px;white-space:nowrap}
.vues .onglets button,.vues .fleche{font:800 18px/1 system-ui,Arial,sans-serif;letter-spacing:-.02em;min-height:44px;padding:0;background:none;border:0;color:#000;cursor:pointer;text-decoration:none}
.vues .onglets span{display:block;padding:7px 14px 8px;border-bottom:2px solid #9A938A;border-radius:3px 9px 40% 12px/10px 3px 5px 4px}
.vues .onglets [aria-current=true] span{background:#FFD93B;border-color:transparent;border-radius:3px 9px 4px 12px/10px 3px 13px 4px}
@media(max-width:900px){.vues .rangee{grid-template-columns:1fr;justify-items:center}.vues .astuce{display:none}}
.vues .fleche{position:absolute;top:50%;width:48px;min-height:56px;padding:0}.vues .fleche svg{width:26px;height:40px;display:block;margin:auto}
.vues .fleche[hidden]{display:none}
.vues button:hover{color:#24639B}.vues button:focus-visible,.vues .piste:focus-visible{outline:2px solid #24639B;outline-offset:-2px}`; document.head.append(style);
  const boite = document.createElement('div'), piste = document.createElement('div'), cv2 = document.createElement('canvas'); cv2.width = cv2.height = 1; cv2.style.height = '1px'; boite.className = 'vues'; piste.className = 'piste'; piste.tabIndex = 0; piste.setAttribute('role', 'group'); piste.setAttribute('aria-label', 'Deux vues : gare et salle, puis ligne vivante');
  cv2.setAttribute('role', 'img'); cv2.setAttribute('aria-label', 'Plan simplifié des cinq RER pendant la tempête du 9 janvier 2026 : les parties coupées passent en rouge, les trains s’y arrêtent, et des voyageurs simulés écrivent à l’agent depuis plusieurs gares');
  cv.replaceWith(boite); piste.append(cv, cv2); boite.append(piste);
  const p2 = { cv: cv2, g: cv2.getContext('2d'), croquis: croquisLigne, pixels: pixelsLigne, textes: textesLigne, messages: LM, etat: etatPlan, duree: DUREE_L, debut: DEBUT_L, t: calme ? 29 : DEBUT_L, note: 'Réponse écrite à la main, d’après le message publié ce jour-là. L’agent ne répond aujourd’hui que sur le RER B.', visible: false, vu: -1 }; PLANS.push(p2);
  const doux2 = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', va = i => { preparer(); piste.scrollTo({ left: i * piste.clientWidth, behavior: doux2 }); };
  const onglets = document.createElement('div'); onglets.className = 'onglets';
  const bt = ['Gare et salle', 'Ligne vivante'].map((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.append(el('span', '', n)); b.onclick = () => va(i); onglets.append(b); return b; });
  const fl = [['g', 'Vue précédente', 'M19 5 C13 14 9 18 6 20 C10 23 15 28 20 36'], ['d', 'Vue suivante', 'M7 5 C13 14 17 18 20 20 C16 23 11 28 6 36']].map(([c, n, d], i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fleche ' + c; b.setAttribute('aria-label', n); b.innerHTML = `<svg viewBox="0 0 26 40" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`; b.onclick = () => va(i); boite.append(b); return b; });
  // les onglets au-dessus du dessin, avec les réglages que la page a déjà
  const rangee = el('div', 'rangee'), astuce = el('div', 'astuce'), reglages = el('div', 'reglages'); astuce.append(el('b', '', '+'), 'Clique sur un message'); reglages.append(bp, document.getElementById('debut')); rangee.append(astuce, onglets, reglages); boite.prepend(rangee);
  const range = () => { RANGEE = rangee.offsetHeight; const { OX } = cadrage(cv), m = Math.max(2, OX / devicePixelRatio - 56) + 'px'; fl[0].style.left = fl[1].style.right = m; }; new ResizeObserver(range).observe(boite); range();
  const suit = () => { const u = piste.scrollLeft / (piste.clientWidth || 1); const n = u > .5 ? 1 : 0;
    PLANS.forEach((p, i) => { const v = i ? u > .005 : u < .995; if (v && !p.visible && !pause) p.t = p.debut; p.visible = v; }); // une vue qui revient à l'écran repart de son début
    if (n !== actif) ferme(); actif = n; bt.forEach((b, i) => b.setAttribute('aria-current', i === n)); fl[0].hidden = n === 0; fl[1].hidden = n === 1; };
  piste.addEventListener('scroll', suit, { passive: true }); addEventListener('resize', () => { piste.scrollLeft = actif * piste.clientWidth; suit(); }); suit();
  piste.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); va(e.key === 'ArrowRight' ? 1 : 0); } };
  // à la souris, on attrape la scène et on la tire ; un simple clic ouvre toujours un message
  let prise = null, tire = false; piste.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) { prise = [e.clientX, piste.scrollLeft]; tire = false; } });
  addEventListener('pointermove', e => { if (!prise) return; const d = e.clientX - prise[0]; if (!tire && Math.abs(d) > 6) { tire = true; piste.classList.add('tire'); } if (tire) piste.scrollLeft = prise[1] - d; });
  addEventListener('pointerup', e => { if (!prise) return; const d = e.clientX - prise[0], de = Math.round(prise[1] / piste.clientWidth); prise = null; if (tire) { va(borne(de + (Math.abs(d) > piste.clientWidth * .12 ? -Math.sign(d) : 0), 0, 1)); setTimeout(() => { piste.classList.remove('tire'); tire = false; }, doux2 === 'smooth' ? 450 : 0); } });
  survol(p2); const c1 = cv.onclick, c2 = clic(p2); cv.onclick = e => tire || c1(e); cv2.onclick = e => tire || c2(e);
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(preparer, { timeout: 4000 });
  window.montrer = i => { piste.scrollTo({ left: i * piste.clientWidth, behavior: 'instant' }); suit(); };
}
