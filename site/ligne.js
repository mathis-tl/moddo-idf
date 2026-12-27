// La vue « ligne vivante » : le RER B rejoué, le mercredi 18 novembre 2026.
// Se branche après scene.js : elle ajoute un second canvas et le glissement de l'une à l'autre.
// Réel : incidents et heures (messages publiés), horaires prévus des trains ce jour-là (Île-de-France Mobilités,
//   GTFS théorique, Licence Mobilités), réponses de l'agent et de la routine (site/reponses-ligne.json).
// Simulé : voyageurs et questions ; trains arrêtés pendant la coupure (leurs vraies positions et leurs retards ne sont
//   pas connus). Tracé simplifié, dessiné par nous.
const JAUNE_GENE = '#A86A08', insec = s => s.replace(/ ([?!:;])/g, '\u00a0$1');
const deH = h => { const [a, b] = h.split(':'); return a * 60 + +b; };

// ---------- messages : questions inventées, vraies réponses rejouées à l'heure dite ----------
const LM = [
  { h: '07:46', lieu: 'Denfert', c: 0xE2578F, nom: 'Léa', par: 'ia', outil: 'etat_trafic', q: "Pourquoi ça roule au ralenti à Port-Royal ?", r: "Bonjour Léa, le trafic est perturbé sur toute la ligne depuis 07:18 à cause d'une intervention technique à Port-Royal, fin affichée par l'opérateur à 10:30.", der: 'L’agent lit l’état du trafic : la cause, l’heure de début et la fin affichée.' },
  { h: '08:50', lieu: 'Drancy', c: 0x2FA8C9, nom: 'Nadia', par: 'routine', outil: 'etat_trafic', q: "Ça circule de Drancy à Châtelet ?", r: "Bonjour, de Drancy à Châtelet-les Halles, le trafic est perturbé depuis 08:17 (malaise voyageur au Bourget). L'opérateur affiche une fin d'incident à 10:30, sans garantie.", der: 'La routine reconnaît « de X à Y », vérifie le trajet et remplit une phrase écrite d’avance.' },
  { h: '12:30', lieu: 'Massy', c: 0xF2B42E, nom: 'Marc', par: 'routine', outil: 'etat_trafic', q: "Ça roule de Massy à Gare du Nord ?", r: "Bonjour, de Massy-Palaiseau à Gare du Nord, je n'ai aucun incident signalé à 12:30.", der: 'Même routine. Elle dit « aucun incident signalé », elle ne promet pas que tout roule.' },
  { h: '16:44', lieu: 'Châtelet', c: 0xA55BC9, nom: 'Zoé', par: 'ia', outil: 'etat_trafic', q: "Il y a un train de Châtelet à l’aéroport ?", r: "Le trafic est interrompu entre Aulnay-sous-Bois et Paris Gare du Nord dans les 2 sens jusqu'à 17h15, perturbé sur le reste de la ligne.", der: 'La question ne donne pas deux gares claires : la routine laisse la main à l’agent.' },
  { h: '16:56', lieu: 'Aulnay', c: 0x3E7CB1, nom: 'Hugo', par: 'ia', outil: 'etat_trafic, puis duree_habituelle', q: "Bloqué à Aulnay, ça reprend quand ?", r: "Bonjour Hugo, l'interruption Aulnay ↔ Paris Nord est annoncée jusqu'à 17h15, fin d'incident affichée à 23h00, sans garantie de reprise.", der: 'L’agent lit la fin affichée, puis cherche la durée habituelle. Elle est trop incertaine : il ne la donne pas.' },
  { h: '17:32', lieu: 'La Courneuve', c: 0xD9574A, nom: 'Awa', par: 'ia', outil: 'etat_trafic', q: "C’est réparé à La Courneuve ?", r: "Non, pas encore : la panne de signalisation à La Courneuve Aubervilliers perturbe encore toute la ligne, fin affichée par l'opérateur à 23:00.", der: 'La coupure est finie, pas la panne : l’agent fait la différence.' },
  { h: '21:30', lieu: 'Antony', c: 0x4E9A6A, nom: 'Inès', par: 'ia', outil: 'etat_trafic', q: "Tout est rentré dans l’ordre ?", r: "Oui, rien de signalé en ce moment. La panne de signalisation à La Courneuve Aubervilliers est terminée depuis 21:06.", der: 'L’incident a été retiré à 21:06 : l’agent en parle au passé.' },
  { h: '23:20', lieu: 'Bourg-la-Reine', c: 0xE8A33C, nom: 'Théo', par: 'routine', outil: 'etat_trafic', q: "Ça circule de Bourg-la-Reine à Robinson ?", r: "Bonjour, de Bourg-la-Reine à Robinson, le trafic est perturbé depuis 22:56 (panne d'un train à Bourg-la-Reine). L'opérateur affiche une fin d'incident à 00:00, sans garantie.", der: 'La routine lit la même source que l’agent.' },
].map(m => ({ ...m, h: deH(m.h), q: insec(m.q), r: insec(m.r), lit: Math.max(6, m.r.length / 20) }));

// ---------- l'horloge : elle ralentit autour de chaque message et saute les heures calmes ----------
const HL = [[0, deH('7:33')]], SAUTS = [], CADENCE = 1.6, AVANT = { Zoé: [8, 17], Théo: [6.5, 17] }; // avant un message : [secondes, minutes]
LM.forEach((m, i) => { const [ta, ha] = HL.at(-1), fini = () => m.t + delai(m) + m.lit;
  if (!i) m.t = 7; else if (m.nom === 'Hugo') m.t = ta + .8; else { const [s, mi] = AVANT[m.nom] || [1.8, 3]; SAUTS.push([ta, ta + 2]); HL.push([ta + 2, m.h - mi]); m.t = ta + 2 + s; }
  HL.push([m.t, m.h]);
  if (m.nom === 'Zoé') HL.push([fini(), deH('16:55')]); else if (m.nom === 'Hugo') HL.push([fini() - .6, deH('17:05')], [fini() + 2.4, deH('17:10')]); else HL.push([fini() + .6, m.h + (fini() - m.t) * CADENCE]); });
const DUREE_L = HL.at(-1)[0] + 1.5, DEBUT_L = .9; HL.push([DUREE_L, HL.at(-1)[1] + 2]);
const suivant = (v, k) => { let i = 0; while (i < HL.length - 2 && v >= HL[i + 1][k]) i++; return i; };
const minute = t => { const i = suivant(t, 0), [a, x] = HL[i], [b, y] = HL[i + 1]; return mix(x, y, borne((t - a) / (b - a))); };
const tA = h => { const v = deH(h), i = suivant(v, 1), [a, x] = HL[i], [b, y] = HL[i + 1]; return mix(a, b, (v - x) / (y - x)); };
const heureL = t => { const m = Math.floor(minute(t) + .001); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const saut = t => SAUTS.find(([a, b]) => t > a && t < b);
// pendant un saut, les trains ne filent pas : ils s'effacent, puis ceux de l'heure suivante apparaissent
function minuteTrains(t) { const s = saut(t); if (!s) return [minute(t), Math.max(1 - t / .8, (t - DUREE_L + .8) / .8, 0)]; const [a, b] = s, c = (a + b) / 2; return t < c ? [minute(a) + (t - a) * CADENCE, borne((t - a) / .7)] : [minute(b) - (b - t) * CADENCE, borne((b - t) / .7)]; }

// ---------- le réseau (repère du texte : 1408 x 784) ----------
const TEINTE = { A: '#D8705C', B: '#4E8FC4' };
// nom : [x, y, texte dx, dy, alignement]
const HAUTN = [0, -19, 'center'], BASN = [0, 31, 'center'];
const ARRETS = {
  'Saint-Rémy': [76, 560, ...BASN], 'Gif': [180, 560, ...BASN], 'Orsay': [270, 560, ...BASN], 'Massy': [385, 560, ...BASN], 'Antony': [482, 560, ...BASN], 'Bourg-la-Reine': [595, 560, 10, 31, 'center'], 'Robinson': [476, 640, ...BASN],
  'Cité Universitaire': [706, 505, 20, 14, 'left'], 'Denfert': [760, 440, 22, 6, 'left'], 'Saint-Michel': [760, 380, 22, 6, 'left'], 'Châtelet': [760, 316, 24, -10, 'left'], 'Gare du Nord': [760, 226, 22, 8, 'left'],
  'La Plaine': [846, 160, ...HAUTN], 'La Courneuve': [912, 160, ...BASN], 'Le Bourget': [976, 160, ...HAUTN], 'Drancy': [1036, 160, ...BASN], 'Aulnay': [1118, 160, ...BASN], 'Aéroport CDG': [1322, 92, ...BASN], 'Mitry': [1322, 228, ...BASN],
};
const PLUSIEURS = { 'Châtelet': 2 }; // 2 : pastille horizontale
// tronçons : [de, à, points] ; BB est la bifurcation d'Aulnay, non affichée
const RESEAU = { B: [['Saint-Rémy', 'Gif', [[76, 560], [180, 560]]], ['Gif', 'Orsay', [[180, 560], [270, 560]]], ['Orsay', 'Massy', [[270, 560], [385, 560]]], ['Massy', 'Antony', [[385, 560], [482, 560]]], ['Antony', 'Bourg-la-Reine', [[482, 560], [595, 560]]],
  ['Robinson', 'Bourg-la-Reine', [[476, 640], [500, 640], [580, 560], [595, 560]]], ['Bourg-la-Reine', 'Cité Universitaire', [[595, 560], [651, 560], [706, 505]]], ['Cité Universitaire', 'Denfert', [[706, 505], [760, 451], [760, 440]]], ['Denfert', 'Saint-Michel', [[760, 440], [760, 380]]], ['Saint-Michel', 'Châtelet', [[760, 380], [760, 316]]], ['Châtelet', 'Gare du Nord', [[760, 316], [760, 226]]],
  ['Gare du Nord', 'La Plaine', [[760, 226], [760, 213], [813, 160], [846, 160]]], ['La Plaine', 'La Courneuve', [[846, 160], [912, 160]]], ['La Courneuve', 'Le Bourget', [[912, 160], [976, 160]]], ['Le Bourget', 'Drancy', [[976, 160], [1036, 160]]], ['Drancy', 'Aulnay', [[1036, 160], [1118, 160]]],
  ['Aulnay', 'BB', [[1118, 160], [1146, 160]]], ['BB', 'Aéroport CDG', [[1146, 160], [1214, 92], [1322, 92]]], ['BB', 'Mitry', [[1146, 160], [1214, 228], [1322, 228]]]] };
// le RER A, pas encore branché : un tracé au crayon, sans trains
const CHANTIER = [[[120, 200], [236, 316]], [[120, 316], [760, 316], [800, 316], [862, 378], [960, 378]], [[960, 378], [1038, 300], [1322, 300]], [[960, 378], [1020, 438], [1100, 438]]];
const ecart = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function arrondi(P, r = 16) { const o = [P[0]]; for (let i = 1; i < P.length - 1; i++) { const a = P[i - 1], b = P[i], c = P[i + 1], u = Math.min(r, ecart(a, b) / 2), v = Math.min(r, ecart(b, c) / 2), p = [mix(b[0], a[0], u / ecart(a, b)), mix(b[1], a[1], u / ecart(a, b))], q = [mix(b[0], c[0], v / ecart(b, c)), mix(b[1], c[1], v / ecart(b, c))]; for (let k = 0; k <= 5; k++) { const w = k / 5; o.push([(1 - w) ** 2 * p[0] + 2 * w * (1 - w) * b[0] + w * w * q[0], (1 - w) ** 2 * p[1] + 2 * w * (1 - w) * b[1] + w * w * q[1]]); } } o.push(P.at(-1)); return o; }
const TRONCONS = []; for (const l in RESEAU) for (const [a, b, p] of RESEAU[l]) TRONCONS.push({ l, a, b, p: arrondi(p), id: `${l}:${a}>${b}` });
const troncon = (l, a, b) => TRONCONS.find(z => z.l === l && ((z.a === a && z.b === b) || (z.a === b && z.b === a)));
function suite(l, noms) { return noms.slice(1).map((n, i) => { const z = troncon(l, noms[i], n); if (!z) throw Error(`tronçon absent : ${l} ${noms[i]} ${n}`); return z; }); }

// ---------- les vrais incidents : heures de publication des messages, puis de leur remplacement ou de leur retrait ----------
const CENTRE_B = ['Bourg-la-Reine', 'Cité Universitaire', 'Denfert', 'Saint-Michel', 'Châtelet', 'Gare du Nord', 'La Plaine', 'La Courneuve', 'Le Bourget', 'Drancy', 'Aulnay'];
const INCIDENTS = [
  ['gene', '7:36', '8:22', 'tout', 'trafic perturbé', 'équipes techniques à Port-Royal'],
  ['gene', '8:22', '10:08', 'tout', 'trafic perturbé', 'malaise voyageur au Bourget'],
  ['coupe', '16:30', '16:38', [CENTRE_B.slice(6)], 'trafic interrompu', 'signalisation à La Courneuve'],
  ['coupe', '16:38', '17:06', [CENTRE_B.slice(5)], 'trafic interrompu', 'signalisation à La Courneuve'],
  ['gene', '16:30', '17:06', 'tout', '', ''],
  ['gene', '17:06', '17:20', 'tout', 'trafic perturbé', 'signalisation à La Courneuve'],
  ['gene', '17:20', '19:32', 'tout', 'trafic très perturbé', 'signalisation à La Courneuve'],
  ['gene', '19:32', '21:06', 'tout', 'trafic perturbé', 'signalisation à La Courneuve'],
  ['gene', '23:06', '23:58', [['Robinson', 'Bourg-la-Reine']], 'perturbé vers Robinson', 'train en panne à Bourg-la-Reine'],
].map(([type, a, b, ou, dit, cause]) => ({ type, a: deH(a), b: deH(b), dit, cause, z: new Set((ou === 'tout' ? TRONCONS : ou.flatMap(n => suite('B', n))).map(z => z.id)) }));
const enCours = t => { const m = minute(t); return INCIDENTS.filter(i => m >= i.a && m < i.b); };
const etatTroncon = (id, t) => { let e = ''; for (const i of enCours(t)) if (i.z.has(id)) { if (i.type === 'coupe') return 'coupe'; e = 'gene'; } return e; };
const etatPlan = t => enCours(t).map(i => INCIDENTS.indexOf(i)).join();
const etatLigneL = t => { const i = enCours(t)[0]; return i ? [i.type === 'coupe' ? ROUGE : JAUNE_GENE, i.dit, i.cause] : [VERT, 'aucun incident signalé', '']; };
const etatGare = (n, t) => { let m = 0; for (const z of TRONCONS) if (z.a === n || z.b === n) { const e = etatTroncon(z.id, t); if (e === 'coupe') return 2; if (e) m = 1; } return m; };

// ---------- trains : les 542 trajets prévus ce jour-là, retrouvés de départ en départ ----------
// un trajet : itinéraire, première gare, sens, minute de départ, puis minutes de gare en gare (seulement ceux des moments montrés)
const PARCOURS = [['Saint-Rémy', 'Gif', 'Orsay', 'Massy', 'Antony'], ['Robinson']].flatMap(d => ['Aéroport CDG', 'Mitry'].map(f => [...d, ...CENTRE_B, 'BB', f])).map(noms => {
  const P = [], bornes = [0]; let L = 0; suite('B', noms).forEach((z, i) => { const p = z.a === noms[i] ? z.p : z.p.slice().reverse(); p.forEach((q, j) => { if (!j && P.length) return; if (P.length) L += ecart(P.at(-1), q); P.push([...q, L]); }); bornes.push(L); });
  return { l: 'B', noms, P, L, gares: noms.map((n, i) => bornes[i]).filter((_, i) => noms[i] !== 'BB') }; });
function pointSur(R, s) { const P = R.P; let i = 0; const u = borne(s, 0, R.L); while (i < P.length - 2 && u > P[i + 1][2]) i++; const a = P[i], b = P[i + 1], n = (b[2] - a[2]) || 1, dx = (b[0] - a[0]) / n, dy = (b[1] - a[1]) / n; return [a[0] + dx * (s - a[2]), a[1] + dy * (s - a[2]), dx, dy]; }
const VOIE = -5, /* le RER roule à gauche */ VOIT = 15;
const voitures = (R, s, lat, n) => Array.from({ length: n }, (_, i) => { const u = s + (i - (n - 1) / 2) * VOIT, a = pointSur(R, u - 5), b = pointSur(R, u + 5), m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / m, dy = (b[1] - a[1]) / m; return [(a[0] + b[0]) / 2 - dy * lat, (a[1] + b[1]) / 2 + dx * lat, dx, dy]; });
const TRAJETS_B = '1 0 1 365 7 6 11 5 4 10 3 6 2 4 5 2 3 3 5 12/0 0 1 377 7 6 11 5 4 10 3 6 2 4 5 2 3 3 5/1 0 1 383 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 395 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 407 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 419 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 431 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 443 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 455 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 467 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 479 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 491 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 503 7 6 10 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 518 7 6 12 8 6 10 3 5 3 4 5 2 3 3 5 12/0 0 1 531 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 546 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 666 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 681 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 696 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 711 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 726 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 741 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 756 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 771 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 891 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 19/0 0 1 906 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 17/0 0 1 921 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 20/0 0 1 936 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 17/1 0 1 949 7 6 12 5 7 10 3 5 3 4 5 2 3 3 5 12/0 0 1 966 7 6 11 5 6 10 3 5 3 4 5 2 3 3 5 17/1 0 1 979 7 6 12 5 7 10 3 5 3 4 5 2 3 3 5 12/1 0 1 991 7 6 12 5 7 10 3 5 3 4 5 2 3 3 5 12/1 0 1 1001 7 6 12 8 6 10 3 5 3 4 5 2 3 3 5 12/1 0 1 1015 7 6 8 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 1027 7 6 8 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 1039 7 6 8 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 1051 7 6 8 5 5 10 3 5 3 4 5 2 3 3 5 12/1 0 1 1063 7 6 8 5 5 10 3 5 3 4 5 2 3 3 5 12/0 0 1 1203 7 6 11 7 5 6 3 6 2 4 5 2 3 3 5 16/0 0 1 1221 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 1236 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 1251 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 1266 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 1281 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 1296 7 6 11 5 4 6 3 6 2 4 5 2 3 3 5 16/0 0 1 1353 6 7 11 7 5 6 3 6 2/0 0 1 1383 6 7 11 7 5 6 3 6 2/0 0 1 1420 6 6 11 8 5 6 2 6 2/0 2 1 402 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 414 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 426 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 438 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 450 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 462 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 474 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 486 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 498 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 510 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 522 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 1020 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 1032 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 1044 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 1056 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 2 1 1068 11 7 5 10 3 5 3 4 5 2 3 3 5 17/0 3 1 381 8 6 10 3 6 2 4 5 2 3 3 5 17/0 3 1 393 8 6 10 3 6 2 4 5 2 3 3 5 17/0 3 1 408 8 6 10 3 6 2 4 5 2 3 3 5/0 3 1 421 7 6 10 3 5 3 4 5 2 3 3 5/0 3 1 433 7 6 10 3 5 3 4 5 2 3 3 5/0 3 1 445 7 6 10 3 5 3 4 5 2 3 3 5/0 3 1 457 7 6 10 3 5 3 4 5 2 3 3 5/0 3 1 469 7 6 10 3 5 3 4 5 2 3 3 5/0 3 1 481 7 6 10 3 5 3 4 5 2 3 3 5/0 3 1 493 7 6 10 3 5 3 4 5 2 3 3 5/0 3 1 505 7 6 10 3 5 3 4 5 2 3 3 5/0 3 1 517 7 6 10 3 5 3 4 5 2 3 3 5/1 3 1 529 7 6 10 3 5 3 4 5 2 3 3 5 12/0 3 1 559 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 679 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 694 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 709 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 724 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 739 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 754 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 769 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 919 8 5 10 3 6 2 4 4 2 2 3 4 17/0 3 1 934 8 5 10 3 6 2 4 4 2 2 3 4 14/0 3 1 949 8 5 10 3 6 2 4 4 2 2 3 4 17/0 3 1 963 8 6 10 3 5 3 4 5 2 3 3 5 17/1 3 1 978 8 6 10 3 5 3 4 5 2 3 3 5 12/0 3 1 993 8 6 10 3 5 3 4 5 2 3 3 5 17/0 3 1 1005 8 6 10 3 5 3 4 5 2 3 3 5 17/0 3 1 1017 8 6 10 3 5 3 4 5 2 3 3 5 17/1 3 1 1039 7 6 10 3 5 3 4 5 2 3 3 5 12/1 3 1 1051 7 6 10 3 5 3 4 5 2 3 3 5 12/1 3 1 1063 7 6 10 3 5 3 4 5 2 3 3 5 12/0 3 1 1234 8 5 10 3 6 2 4 4 2 2 3 4/0 3 1 1249 8 5 10 3 6 2 4 4 2 2 3 4/0 3 1 1264 8 5 10 3 6 2 4 4 2 2 3 4/0 3 1 1279 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 1294 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 1309 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 1324 8 5 10 3 6 2 4 4 2 2 3 4 15/0 3 1 1331 8 5 6 3 6 2 4 5 2 3 3 5 16/0 3 1 1361 8 5 6 3 6 2/0 3 1 1391 8 5 6 3 6 2/0 3 1 1421 8 7 10 3 6 2/2 0 1 383 6 10 3 6 2 4 5 2 3 3 5 17/2 0 1 412 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 424 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 436 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 448 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 460 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 472 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 484 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 496 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 508 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 520 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 532 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 544 7 10 3 5 3 4 5 2 3 3 5 17/3 0 1 680 6 10 3 6 2 4 5 2 3 3 5 13/3 0 1 695 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 710 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 725 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 740 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 755 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 770 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 920 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 935 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 950 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 965 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 979 5 6 3 5 3 4 5 2 3 3 5 12/2 0 1 994 5 6 3 6 2 4 5 2 3 3 5 17/3 0 1 1009 5 6 3 5 3 4 5 2 3 3 5 12/3 0 1 1021 5 6 3 5 3 4 5 2 3 3 5 12/2 0 1 1030 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 1042 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 1054 7 10 3 5 3 4 5 2 3 3 5 17/2 0 1 1066 7 10 3 5 3 4 5 2 3 3 5 17/3 0 1 1235 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 1250 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 1265 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 1280 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 1295 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 1310 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 1325 6 10 3 6 2 4 5 2 3 3 5 12/3 0 1 1340 6 10 3 6 2 4 5 2 3 3 5 12/2 0 1 1355 6 10 3 6 2/2 0 1 1370 6 10 3 6 2/2 0 1 1385 6 10 3 6 2/2 0 1 1400 6 10 3 6 2/2 0 1 1415 6 10 3 6 2/0 6 1 993 3 5 3 4 5 2 3 3 5 17/0 6 1 999 3 5 3 4 5 2 3 3 5 17/1 6 1 1008 3 5 3 4 5 2 3 3 5 12/1 6 1 1014 3 5 3 4 5 2 3 3 5 12/0 6 1 1023 3 5 3 4 5 2 3 3 5 17/0 6 1 1035 3 5 3 4 5 2 3 3 5 17/1 6 1 1044 3 5 3 4 5 2 3 3 5 12/0 7 1 426 5 3 4 5 2 3 3 5 17/0 7 1 986 6 3 4 5 2 2 3 5 15/0 16 -1 375 21 5 3 3 3 6 3 3 6 2 10 6 8 13 5 7/0 16 -1 384 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 390 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 396 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 402 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 408 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 414 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 420 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 426 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 432 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 438 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 444 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 450 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 456 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 462 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 468 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 474 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 480 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 486 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 492 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 498 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 510 15 5 3 3 3 6 3 3 5 3/0 16 -1 516 15 5 3 3 3 6 3 3 5 3/0 16 -1 522 21 5 3 3 3 6 3 3 5 3 10 5 8/0 16 -1 528 18 5 3 3 3 6 3 3 5 3/0 16 -1 534 21 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 540 19 5 3 2 3 6 3 3 5 3 9 6 8/0 16 -1 546 24 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 558 18 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 659 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 674 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 681 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 689 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 696 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 704 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 710 14 5 3 2 3 6 3 3 5 3 9 6 8/0 16 -1 719 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 726 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 734 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 741 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 749 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 756 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 764 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 771 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 899 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 914 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 921 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 929 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 936 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 944 16 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/0 16 -1 951 15 4 3 2 3 5 3 3 5 3 9 6 7 13 5 8/0 16 -1 959 16 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 965 16 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 971 16 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 977 16 5 3 3 3 6 3 3 5 3 10 6/2 12 -1 984 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 990 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 996 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 1002 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 1008 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 1014 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 1020 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 1026 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 1032 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 1038 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 1044 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 1050 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 1056 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 1062 21 5 3 3 3 6 3 3 5 3 10 5 8 13/2 12 -1 1068 21 5 3 3 3 6 3 3 5 3 10 6/0 16 -1 1074 21 5 3 3 3 6 3 3 5 3 10 5 8 13/0 16 -1 1194 21 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1206 24 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1218 18 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 1224 21 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1230 21 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 1236 24 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1248 18 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 1254 21 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1266 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 1274 16 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1281 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 1289 16 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1296 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 1304 16 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1311 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 1319 16 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 16 -1 1326 15 4 3 2 3 5 3 3 5 3 9 6 8/0 16 -1 1334 16 5 3 3 3 6 3 3 5 3 6 5 8 10 6 7/0 16 -1 1341 15 4 3 2 3 5 3 3 5/0 16 -1 1349 16 5 3 3 3 6 3 3 5 3 6 5 8 10 6 7/0 16 -1 1369 17 4 3 4 2 6/0 15 -1 537 5 3 3 3 6 3 3 5 3/0 15 -1 999 5 3 3 3 6 3 3 5 3 10 5 8 13/1 16 -1 380 13 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/3 12 -1 389 13 5 3 3 3 6 3 3 5 3 9 6/1 16 -1 395 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 401 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 407 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 413 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 419 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 425 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 431 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 437 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 443 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 449 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 455 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 461 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 467 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 473 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 479 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 485 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 491 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 497 13 5 3 3 3 6 3 3 5 3 10 5 7 8 6 7/1 16 -1 503 13 5 3 3 3 6 3 3 5 3 10 6 8/1 16 -1 509 13 5 3 3 3 6 3 3 5 3 10 5 6 12 5 8/1 16 -1 515 13 5 3 3 3 6 3 3 5 3 10 5 8/3 12 -1 521 13 5 3 3 3 6 3 3 5 3 10 6/1 16 -1 527 13 5 3 3 3 6 3 3 5 3 6 4 6 12 5 8/3 12 -1 536 14 4 3 3 3 6 3 3 5 3 10 6/3 12 -1 551 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 686 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 701 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 714 15 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 731 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 746 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 761 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 926 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 941 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 956 13 5 3 3 3 6 3 3 5 3 9 6/1 16 -1 971 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/1 16 -1 983 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/1 16 -1 995 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/1 16 -1 1007 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/1 16 -1 1019 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/1 16 -1 1031 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/1 16 -1 1043 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/1 16 -1 1055 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/1 16 -1 1067 13 5 3 3 3 6 3 3 5 3 10 5 5 10 5 8/3 12 -1 1226 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 1241 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 1256 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 1271 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 1286 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 1301 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 1316 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 1331 13 5 3 3 3 6 3 3 5 3 9 6/3 12 -1 1346 13 5 3 3 3 6 3 3 5 3 9 6/1 16 -1 1361 13 5 3 3 3 6/0 15 -1 378 5 3 3 3 6 3 2 6 3 5 4 5 11 5 8/0 11 -1 992 6 3 3 5 3 10 6 8/0 11 -1 1004 6 3 3 5 3 10 6 8/0 11 -1 1016 6 3 3 5 3 10 6 8/0 11 -1 1028 6 3 3 5 3 10 6 8/0 11 -1 1040 6 3 3 5 3 10 6 8/0 11 -1 1052 6 3 3 5 3 10 6 8/0 11 -1 1064 6 3 3 5 3 10 6 8/2 5 -1 1397 3 5 3 9 6/0 9 -1 1403 3 5 3 6 5 8 10 6 7/2 5 -1 1412 3 5 3 9 6/0 9 -1 1418 3 5 3 6 5 8 10 6 7';
const COUPURE = [deH('16:30'), deH('17:06')];
// aucun train n'entre dans la partie coupée : il finit avant, un autre repart après ; ceux qui y étaient attendent la reprise
function lisTrains() {
  const o = [], [C0, C1] = COUPURE;
  for (const l of TRAJETS_B.split('/')) { const [r, g, d, t0, ...dt] = l.split(' ').map(Number), R = PARCOURS[r]; let h = t0, k = g; const A = [[k, h]]; for (const e of dt) A.push([k += d, h += e]);
    const n = R.gares.length, gdn = n - 7, aul = n - 2, dedans = A.filter(([k]) => k >= gdn && k <= aul), pose = (Z, x = {}) => { if (Z.length > 1) o.push({ R, d, A: Z.map(([k, h]) => [R.gares[k], h]), ...x }); };
    if (dedans.length < 2 || dedans[0][1] >= C1 || dedans.at(-1)[1] <= C0) { pose(A); continue; }
    const i = A.indexOf(dedans[0]), j = A.indexOf(dedans.at(-1));
    if (dedans[0][1] >= C0) { pose(A.slice(0, i + 1)); pose(A.slice(j)); }
    else pose(A.slice(0, j + 1), { tenu: C1 - C0 }); }
  return o;
}
const TB = lisTrains(), POSE = .45; // minutes d'arrêt en gare
// place d'un train à la minute m : [abscisse, effacement, arrêté], ou rien s'il ne roule pas
function placeTrain(T, m) {
  let arrete = false; if (T.tenu && m > COUPURE[0]) { arrete = m < COUPURE[1]; m = Math.max(COUPURE[0], m - T.tenu); }
  const A = T.A, a = A[0][1], b = A.at(-1)[1]; if (m < a - 1 || m > b + 1) return null; let i = 0; while (i < A.length - 2 && m >= A[i + 1][1]) i++;
  const [s, x] = A[i], [u, y] = A[i + 1], k = borne((m - x) / (y - x - POSE)); return [mix(s, u, k * .8 + doux(k) * .2), borne(Math.max(a - m, m - b)), arrete];
}

// ---------- pixels ----------
const PLAT = { ecran: (x, y) => [x, y], P: (x, y) => y * 2 };
const DEVANT = { ...PLAT, P: (x, y) => 400 + y }; // les voyageurs passent devant les trains, jamais dessous
const carre = (x, y, w, h, c, D) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = Math.round(x) + i, Y = Math.round(y) + j; if (X >= 0 && Y >= 0 && X < AL && Y < AH) pose(Y * AL + X, D, c, 0); } };
const TEINTE_N = Object.fromEntries(Object.entries(TEINTE).map(([k, c]) => [k, parseInt(c.slice(1), 16)]));
function voitureP(x, y, dx, dy, c, avant, arriere, arretee, cli, k) { // une voiture vue de dessus, orientée
  x /= 2; y /= 2; const a = 3.6, b = 2.5; for (let py = Math.floor(y - 6); py <= y + 6; py++) for (let px = Math.floor(x - 6); px <= x + 6; px++) { const X = px + .5 - x, Y = py + .5 - y, u = X * dx + Y * dy, w = Math.abs(-X * dy + Y * dx), e = Math.abs(u); if (e > a + 1 || w > b + 1 || px < 0 || py < 0 || px >= AL || py >= AH) continue;
    const bord = e > a || w > b; if (bord && e > a && w > b - .2) continue; pose(py * AL + px, 300 + (bord ? 0 : 1), bord ? melange(0xC4C9CF, 0x343A44, CONTOUR) : avant && u > a - 1.5 ? 0x3A5468 : arriere && u < -a + 1 ? (arretee && cli ? 0xFF5B48 : 0xA83A30) : w < .9 ? c : 0xF7F7F4, k); }
}
function pastille(n, t) { const [x, y] = ARRETS[n], e = etatGare(n, t), m = PLUSIEURS[n] || 0, [ax, ay] = [[0, 0], [0, 5.5], [5.5, 0], [0, 5.5]][m], X = x / 2, Y = y / 2, r = 3.6; for (let py = Math.floor(Y - 13); py <= Y + 13; py++) for (let px = Math.floor(X - 13); px <= X + 13; px++) { const u = px + .5 - X, w = py + .5 - Y, d = Math.hypot(u - borne(u, -ax, ax), w - borne(w, -ay, ay)); if (d > r + 1.2 || px < 0 || py < 0 || px >= AL || py >= AH) continue; pose(py * AL + px, 200, d > r ? (e === 2 ? melange(0xE3A79E, 0xB93A2B, CONTOUR) : melange(0xBDBAB4, 0x2B2A28, CONTOUR)) : 0xFFFFFF, 0); } }
const GENS_L = {}; // un voyageur par message, créé avec la liste LM
// où se tient le bonhomme, par rapport au point de la gare (repère des pixels)
const PIED = { 'Denfert': [-13, 3], 'Châtelet': [-3, -8], 'Aulnay': [0, -7], 'Drancy': [0, -7], 'La Courneuve': [0, -7] };
const pied = n => { const [dx, dy] = PIED[n] || [0, -6]; return [ARRETS[n][0] / 2 + dx, ARRETS[n][1] / 2 + dy]; };
const VIENT = .7, PART = .8; // il se dessine avant de poser sa question, puis s'efface après avoir lu la réponse
function personneP(q, t) {
  const d = t - q.t + VIENT, f = VIENT + delai(q) + lire(q); if (d < 0 || d > f + PART) return;
  const [x, y] = pied(q.lieu), k = Math.max(1 - d / VIENT, (d - f) / PART, 0), saut = d < VIENT ? Math.round(Math.sin(borne(d / VIENT) * Math.PI) * 5) : 0;
  poserSprite(DEVANT, sprite(GENS_L[q.lieu], 12, 1, d > f - .5 ? 'debout' : 'tel'), x, y - saut, 0, k);
}
const CADRE = [1150, 392, 1376, 556]; // autour des deux bureaux et de leurs étiquettes
const BUREAU = { ia: [607, 248], routine: [661, 248] };
function posteP(t) {
  const annonce = ['7:36', '16:30', '17:06'].some(h => t > tA(h) - 1.2 && t < tA(h) + .6), act = p => p === 'ia' && annonce || LM.some(q => q.par === p && t > q.t + 1.1 && t < q.t + delai(q) + .2), im = v => Math.floor(t * v) & 1;
  for (const [k, a] of [['ia', AGENT], ['routine', ROBOT]]) { const [x, y] = BUREAU[k], on = act(k); poserSprite(PLAT, sprite(a, 16, 1, on || (k === 'ia' && t % 3 < 1.1) ? 'frappe' : 'debout', im(on ? 9 : 4)), x, y - 7, 0);
    const D = 900; carre(x - 23, y - 19, 46, 3, 0xC99A62, D); carre(x - 23, y - 16, 46, 16, 0xA97B4A, D); carre(x - 23, y - 16, 46, 1, 0x86603A, D); carre(x - 19, y - 13, 16, 7, 0x9A6E41, D); carre(x + 3, y - 13, 16, 7, 0x9A6E41, D); carre(x - 13, y - 10, 4, 1, 0xF2C230, D); carre(x + 9, y - 10, 4, 1, 0xF2C230, D);
    carre(x + 8, y - 30, 14, 9, 0x2B3138, D); carre(x + 9, y - 29, 12, 7, on ? (k === 'ia' ? 0x7CC0F2 : 0x6BF0B0) : 0x46566A, D); carre(x + 14, y - 21, 3, 2, 0x2B3138, D); if (k === 'ia') { carre(x - 20, y - 23, 4, 4, 0xD9574A, D); carre(x - 16, y - 22, 1, 2, 0xD9574A, D); } }
}
// le chantier du RER A : une barrière, un ouvrier casqué, des plots
const OUVRIER = Object.assign(allure(3301), { haut: 0xF08A24, bas: 0x2F3B52, bonnet: 0, manteau: false, valise: 0, sac: 0 }), POSTE_A = [196, 172];
function plot(x, y) { carre(x - 3, y - 1, 7, 2, 0x3A3A3A, 800); carre(x - 2, y - 4, 5, 3, 0xF08A24, 800); carre(x - 1, y - 7, 3, 3, 0xFFFFFF, 800); carre(x, y - 10, 1, 3, 0xF08A24, 800); }
function chantierP(t) {
  const [x, y] = POSTE_A; poserSprite(PLAT, sprite(OUVRIER, 12, t % 7 < 5 ? 1 : 2, t % 7 < 5 ? 'frappe' : 'debout', Math.floor(t * 5) & 1), x + 34, y, 0);
  const D = 900; carre(x - 21, y - 13, 2, 16, 0x5B5B5B, D); carre(x + 19, y - 13, 2, 16, 0x5B5B5B, D); for (const h of [-13, -5]) for (let i = -23; i <= 23; i++) for (let j = 0; j < 5; j++) carre(x + i, y + h + j, 1, 1, ((i + j + 60) % 10) < 5 ? 0xF2C230 : 0x2B2A28, D + 1);
  plot(x - 34, y + 3); plot(480, 192); plot(519, 153);
}
function pixelsLigne(t) {
  VC.fill(-1); VP.fill(-1e9); VA.fill(0); const cli = Math.floor(t * 2) % 2, [mi, nuit] = minuteTrains(t);
  for (const n in ARRETS) pastille(n, t);
  for (const T of TB) { const e = placeTrain(T, mi); if (!e) continue; const k = Math.max(e[1], nuit); if (k >= 1) continue;
    voitures(T.R, e[0], T.d * VOIE, 2).forEach(([x, y, dx, dy], j) => voitureP(x, y, dx * T.d, dy * T.d, TEINTE_N.B, (j === 1) === (T.d > 0), (j === 0) === (T.d > 0), e[2], cli, k)); }
  for (const q of LM) personneP(q, t);
  chantierP(t);
  posteP(t);
  for (let i = 0; i < N; i++) pix[i] = VC[i] < 0 ? 0 : abgr(VC[i], VA[i]); tg.putImageData(image, 0, 0);
}

LM.forEach((m, i) => { GENS_L[m.lieu] = Object.assign(allure(3100 + i * 7), { haut: m.c, bonnet: 0, manteau: false, valise: 0 }); });

// ---------- crayon : refait seulement quand un incident change ----------
function crayon(P, c, l, a, s, j = 1.6) { ctx.strokeStyle = c; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = l; ctx.globalAlpha = a; ctx.beginPath(); P.forEach(([x, y], i) => { const X = x + (alea(s + i * 3) - .5) * j, Y = y + (alea(s + i * 3 + 1) - .5) * j; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); ctx.globalAlpha = 1; }
const fin = (P, pas) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const n = Math.max(1, Math.round(ecart(P[i], P[i + 1]) / pas)); for (let k = 0; k < n; k++) o.push([mix(P[i][0], P[i + 1][0], k / n), mix(P[i][1], P[i + 1][1], k / n)]); } o.push(P.at(-1)); return o; };
const courbe = P => { const o = []; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]; for (let k = 0; k < 8; k++) { const u = k / 8; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u ** 3))); } } o.push(P.at(-1)); return o; };
const SEINE = courbe([[1030, 650], [960, 590], [905, 545], [830, 470], [752, 412], [690, 412], [612, 408], [545, 470], [450, 485], [398, 420], [470, 290], [585, 185], [520, 165], [395, 250], [290, 285], [262, 395], [195, 405], [155, 300], [100, 285], [10, 300]]);
function croquisLigne(t) {
  // la Seine et Paris, à peine posés ; le décor est décalé pour rester centré sur Châtelet
  ctx.save(); ctx.translate(66, -40);
  crayon(SEINE, '#A9D3E6', 15, .34, 1, 1); crayon(SEINE, '#7FB9D3', 1.3, .5, 60, 4);
  { const p = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283; p.push([692 + Math.cos(a) * 176, 358 + Math.sin(a) * 142]); } trait(p, .2, 1.2, 1700, 3); txt2('Paris', 612, 268); }
  // repères dessinés : tours, tour de fer, château, forêts, avion
  for (const [x, w, h] of [[394, 15, 34], [414, 20, 50], [462, 16, 42], [483, 13, 28]]) { trait([[x, 262], [x, 262 - h], [x + w, 262 - h], [x + w, 262]], .4, 1.2, 1710 + x, 2); for (let i = 6; i < h - 4; i += 8) trait([[x + 3, 262 - i], [x + w - 3, 262 - i]], .22, 1, 1730 + x + i, 1); }
  trait([[575, 402], [588, 366], [591, 344]], .45, 1.2, 1801, 1); trait([[608, 402], [595, 366], [591, 344]], .45, 1.2, 1802, 1); trait([[582, 385], [601, 385]], .4, 1.1, 1803, 1); trait([[587, 368], [596, 368]], .4, 1.1, 1804, 1); trait([[584, 402], [591, 393], [599, 402]], .35, 1.1, 1805, 1);
  trait([[196, 470], [196, 446], [206, 438], [216, 446], [232, 446], [232, 434], [246, 424], [260, 434], [260, 446], [276, 446], [286, 438], [296, 446], [296, 470], [196, 470]], .4, 1.2, 1810, 2); for (let i = 0; i < 8; i++) trait([[204 + i * 12, 454], [204 + i * 12, 462]], .3, 1, 1820 + i, 1);
  ctx.restore();
  [[186, 452, 15], [222, 462, 18], [392, 450, 13], [60, 470, 14], [96, 480, 17], [900, 640, 15], [940, 650, 18], [976, 638, 14], [640, 690, 13], [672, 700, 16], [560, 90, 14], [592, 82, 17], [624, 94, 13], [980, 480, 14], [1240, 160, 13]].forEach(([x, y, r], i) => arbreCrayon(x, y, r, 1840 + i * 21, .28));
  { const x = 1130, y = 58; trait([[x - 26, y], [x + 16, y - 6], [x + 28, y - 3], [x + 16, y + 3], [x - 24, y + 5], [x - 34, y - 12], [x - 26, y]], .45, 1.2, 1900, 1.5); trait([[x, y], [x - 14, y + 16], [x - 6, y + 16], [x + 10, y]], .4, 1.2, 1905, 1.5); }
  // le cadre des deux bureaux : quatre traits repassés, qui dépassent un peu aux coins
  { const [x, y, X, Y] = CADRE, cotes = [[[x - 7, y + 1], [X + 5, y - 2]], [[X, y - 7], [X + 1, Y + 6]], [[X + 7, Y], [x - 5, Y + 2]], [[x, Y + 7], [x - 1, y - 6]]];
    cotes.forEach(([a, b], i) => { const m = [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]; crayon(courbe([a, ...m, b]), '#1E1C1A', 1.7, .85, 1950 + i * 60, .5); const e = i % 2 ? [3, 0] : [0, 3]; crayon(courbe([a, ...m, b].map(([u, v], k) => [u + e[0] * (k - .6), v + e[1] * (k - .6)])), '#1E1C1A', 1, .4, 2250 + i * 60, .7); }); }
  // le RER A en projet : deux traits de crayon et des traverses, là où la ligne viendra
  CHANTIER.forEach((p, n) => { const Q = fin(arrondi(p), 11); for (let k = 0; k < Q.length - 1; k++) { const [x, y] = Q[k], [u, v] = Q[k + 1], m = ecart(Q[k], Q[k + 1]) || 1, dx = (u - x) / m, dy = (v - y) / m; for (const e of [-4.5, 4.5]) if (k % 4 !== 3) crayon([[x - dy * e, y + dx * e], [u - dy * e, v + dx * e]], TEINTE.A, 1.6, .75, 3000 + n * 300 + k * 7 + e, 1.2); if (k % 2) crayon([[x - dy * 6, y + dx * 6], [x + dy * 6, y - dx * 6]], '#8C867E', 1.2, .5, 3900 + n * 300 + k, 1.2); } });
  // la ligne, au crayon de couleur
  TRONCONS.forEach((z, i) => { const e = etatTroncon(z.id, t), P = fin(z.p, 14), s = 2000 + i * 97, c = TEINTE[z.l];
    if (e === 'coupe') { crayon(P, '#F3B7AC', 15, .55, s, 1.4); const Q = fin(z.p, 9); for (let k = 0; k < Q.length - 1; k++) { const [x, y] = Q[k], [u, v] = Q[k + 1], m = 7 / (ecart(Q[k], Q[k + 1]) || 1), a = (u - x + v - y) * m * .7, b = (v - y - u + x) * m * .7; crayon([[x - a, y - b], [x + a, y + b]], '#C8321F', 2.2, .9, s + k * 5, 2); } return; }
    if (e) { crayon(P, '#F6B24A', 19, .38, s + 7, 1.6); }
    crayon(P, c, 8.5, .82, s, 1.2); crayon(P, c, 5, .55, s + 31, 4); crayon(P, '#FFFFFF', 1, .5, s + 51, 5); });
}
function txt2(s, x, y) { ctx.font = `650 15px ${TITRE}`; ctx.fillStyle = 'rgba(70,64,56,.45)'; ctx.fillText(s, x, y); }
function pancarte(l, x, y, n = 20) { g.save(); g.translate(x, y); g.rotate((alea(l.charCodeAt(0)) - .5) * .09); g.beginPath(); g.moveTo(-n / 2, -n / 2 + 1); g.lineTo(n / 2 + 1, -n / 2 - 1); g.lineTo(n / 2, n / 2); g.lineTo(-n / 2 - 1, n / 2 + 1); g.closePath(); g.fillStyle = TEINTE[l]; g.fill(); g.strokeStyle = ENCRE; g.lineWidth = 1.3 * CONTOUR; g.stroke(); g.font = `850 ${n * .78}px ${TITRE}`; g.textAlign = 'center'; g.fillStyle = l === 'C' ? ENCRE : '#FFFFFF'; g.fillText(l, 0, n * .28); g.restore(); }
const BOUTS = [['B', 34, 560], ['B', 430, 640], ['B', 1366, 92], ['B', 1366, 228]];
// les noms de gares grossissent quand le dessin est petit
const TNOM = () => borne(12.5 / (cadrage(PLANS[1].cv).S / 2 / devicePixelRatio), 16, 18.5);
// ce qu'une bulle ne doit pas cacher : gares et noms, lettres des lignes, date et état des lignes, bureaux, compteurs
function interdits() {
  const n = TNOM(), Z = [[-340, 600, 740, 190], [1120, 566, 270, 170], [1142, 384, 242, 180], [316, 240, 190, 116]]; g.save(); g.font = `750 ${n}px ${TITRE}`;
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
  const aire = (x, y, [a, b, c, d]) => Math.max(0, Math.min(x + w + 8, a + c) - Math.max(x - 8, a)) * Math.max(0, Math.min(y + h + 6, b + d) - Math.max(y - 12, b));
  let W = 300; for (w of [250, 300, 390]) { h = Math.max(tailleBulle('Agent IA', q.r, w).h, tailleBulle('', q.q, w).h);
    for (let y = 4; y <= AH * 2 - h - 10; y += 8) for (let x = 14; x <= L - w - 16; x += 8) { const dist = Math.hypot(borne(centre[0], x, x + w) - centre[0], borne(centre[1], y, y + h) - centre[1]); if (dist > 330) continue;
      let c = dist * 3 + aire(x, y, corps) * 3; if (c > m) continue; for (const z of p.places.Z) { const a = aire(x, y, z); if (a) c += 700 + a * 2; } if (c > m) continue; for (const [a, b] of p.places.V) if (a > x && a < x + w && b > y && b < y + h) c += 8; if (c < m) c += barre(x, y); if (c < m) { m = c; r = [x, y]; W = w; } } }
  w = W; h = Math.max(tailleBulle('Agent IA', q.r, w).h, tailleBulle('', q.q, w).h);
  const [x, y] = r, vise = viser(x, y); return p.places[q.nom + q.lieu] = { coin: r, larg: w, vise, cache: p.places.Z.filter(z => aire(x, y, z) > 0).length };
}
function textesLigne(t) {
  for (const [l, x, y] of BOUTS) pancarte(l, x, y);
  // la légende se range dans la marge de gauche quand l'écran en a une
  const { S, OX } = cadrage(PLANS[1].cv), gx = Math.max(-330, 18 - OX / S * 2), [c, dit, cause] = etatLigneL(t);
  dateVue('Mercredi 18 novembre 2026', gx + 4, 640); ecrit(heureL(t), gx, 700, 54); if (saut(t)) ecrit('avance rapide »', gx + 134, 698, 21);
  ecrit('RER B : ' + dit, gx, 735, 26, c); if (cause) ecrit(cause, gx, 762, 20);
  pancarte('A', 346, 258, 22); ecrit('en construction', 364, 266, 25);
  const ia = [BUREAU.ia[0] * 2, 394], ro = [BUREAU.routine[0] * 2, 394]; ecrit('Agent IA', ia[0], 519, 22, BLEU, 'center'); ecrit('écrit la réponse', ia[0], 539, 16, ENCRE, 'center'); ecrit('Routine', ro[0], 519, 22, VERT, 'center'); ecrit('sans IA', ro[0], 539, 16, ENCRE, 'center');
  const tete = n => { const [x, y] = pied(n); return [x * 2, y * 2 - 78]; };
  for (const [n, h, c] of [['Gare du Nord', '16:30', ROUGE], ['Aulnay', '16:30', ROUGE], ['Gare du Nord', '17:06', VERT], ['Aulnay', '17:06', VERT]]) avion(ia, tete(n), (t - tA(h) + .2) / 1.8, c);
  for (const q of LM) { const d = t - q.t; if (d < 0 || d > delai(q) + lire(q)) continue; const p = tete(q.lieu), dest = q.par === 'ia' ? ia : ro, c = q.par === 'ia' ? BLEU : VERT, D = delai(q), P = placeBulle(q, p);
    avion(p, dest, d / 1.3, '#' + q.c.toString(16).padStart(6, '0')); avion(dest, p, d - D + 1, c);
    if (d < D) bulle(...P.vise, '', q.q, ENCRE, doux(d / .3), q.nom, P.larg, P.coin); else bulle(...P.vise, q.par === 'ia' ? 'Agent IA' : 'Routine', q.r, c, Math.min(doux((d - D) / .3), doux((D + lire(q) - d) / .3)), q.nom, P.larg, P.coin); }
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
  cv2.setAttribute('role', 'img'); cv2.setAttribute('aria-label', 'Plan simplifié du RER B rejouant le mercredi 18 novembre 2026 : la partie coupée passe en rouge, les trains s’y arrêtent, et des voyageurs simulés écrivent à l’agent depuis plusieurs gares. Le RER A est en construction');
  cv.replaceWith(boite); piste.append(cv, cv2); boite.append(piste);
  const p2 = { cv: cv2, g: cv2.getContext('2d'), croquis: croquisLigne, pixels: pixelsLigne, textes: textesLigne, messages: LM, etat: etatPlan, duree: DUREE_L, debut: DEBUT_L, t: calme ? LM[3].t + 5 : DEBUT_L, note: 'Vraie réponse, rejouée sur la journée du 18 novembre 2026. Le voyageur et sa question sont inventés.', visible: false, vu: -1 }; PLANS.push(p2);
  const doux2 = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', va = i => { piste.scrollTo({ left: i * piste.clientWidth, behavior: doux2 }); };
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
  // pavé tactile et molette horizontale : un geste, une vue. L'axe se décide sur le début du geste, pour que
  // le tremblement vertical ne fasse pas partir la page, et l'élan qui suit est avalé
  let geste = null, fin = 0; piste.addEventListener('wheel', e => {
    if (e.ctrlKey) return;
    const u = e.deltaMode === 1 ? 40 : 1, dy = e.deltaY * u, dx = e.deltaX * u, a = Math.abs(dx), now = performance.now();
    clearTimeout(fin); fin = setTimeout(() => geste = null, 180);
    if (geste && (geste.axe === 'y' ? a > 20 && a > 3 * Math.abs(dy) : geste.sens && (dx * geste.sens < 0 && a > 8 || now - geste.depuis > 500 && a > 20 && a > geste.dernier * 1.6))) geste = null; // un nouveau geste pendant l'élan
    geste ||= { x: 0, y: 0, axe: '', sens: 0, depuis: now, dernier: 0 };
    if (!geste.axe) { geste.x += dx; geste.y += dy; if (Math.abs(geste.x) + Math.abs(geste.y) >= 24) geste.axe = Math.abs(geste.x) >= Math.abs(geste.y) * .8 ? 'x' : 'y'; }
    if (geste.axe === 'y') return; // la page s'en charge
    e.preventDefault(); e.stopPropagation(); geste.dernier = a;
    if (geste.axe === 'x' && !geste.sens) { geste.sens = Math.sign(geste.x); geste.depuis = now; va(geste.sens > 0 ? 1 : 0); }
  }, { passive: false });
  piste.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); va(e.key === 'ArrowRight' ? 1 : 0); } };
  // à la souris, on attrape la scène et on la tire ; un simple clic ouvre toujours un message
  let prise = null, tire = false; piste.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) { prise = [e.clientX, piste.scrollLeft]; tire = false; } });
  addEventListener('pointermove', e => { if (!prise) return; const d = e.clientX - prise[0]; if (!tire && Math.abs(d) > 6) { tire = true; piste.classList.add('tire'); } if (tire) piste.scrollLeft = prise[1] - d; });
  addEventListener('pointerup', e => { if (!prise) return; const d = e.clientX - prise[0], de = Math.round(prise[1] / piste.clientWidth); prise = null; if (tire) { va(borne(de + (Math.abs(d) > piste.clientWidth * .12 ? -Math.sign(d) : 0), 0, 1)); setTimeout(() => { piste.classList.remove('tire'); tire = false; }, doux2 === 'smooth' ? 450 : 0); } });
  survol(p2); const c1 = cv.onclick, c2 = clic(p2); cv.onclick = e => tire || c1(e); cv2.onclick = e => tire || c2(e);
  window.montrer = i => { piste.scrollTo({ left: i * piste.clientWidth, behavior: 'instant' }); suit(); };
}
