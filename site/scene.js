// Le déroulé : une boucle de 105 s qui se referme sans coupure, et tout ce qui bouge.
const cv = document.getElementById('c'); let g = cv.getContext('2d');
const AL = 704, AH = 392, DUREE = 105, PANNE = 14, CONNUE = 17.8, APPRIS = 30.4, RETOUR = 91, PERTURBE = 84, L = AL * 2;
const DEBUT = 15; // la première lecture commence juste après la panne ; la boucle, elle, fait le tour complet
const LIRE = 6, lire = q => q.lit || LIRE; // secondes pendant lesquelles une réponse reste affichée ; les longues restent plus longtemps
const ENCRE = '#000000', BLEU = '#24639B', VERT = '#1F7A4C', ROUGE = '#B93A2B', CRAYON = 'rgba(70,64,56,', PAPIER = 0xFFFFFF;
const enPanne = t => t >= PANNE && t < RETOUR;

// ---------- décor, calculé une fois ----------
const GARE = new Vue(AL, AH, 182, 92, 8), SALLE = new Vue(AL, AH, 559, 102, 16);
decorGare(GARE); GARE.finir(); decorSalle(SALLE); SALLE.finir({ soleil: false });
const N = AL * AH, FC = new Int32Array(N), FP = new Float32Array(N), FA = new Uint8Array(N);
{ // les bords du décor se défont en croquis
  for (let i = 0; i < N; i++) {
    const v = GARE.col[i] >= 0 ? GARE : SALLE.col[i] >= 0 ? SALLE : null; if (!v) { FC[i] = -1; FP[i] = -1e9; continue; }
    const [x, y, z] = v.monde(i), px = i % AL, py = i / AL | 0; let k;
    if (v === GARE) k = Math.max((x - 31.4) / 2.7, y > 18.4 && x > 9.05 ? (-3.75 - z) / 1.25 : 0, y > 18.6 ? (-.7 - z) / 3.6 : 0, x > LONG - .1 ? (-.6 - z) / 3.4 : 0, y > 16.8 || x < .3 ? (1.1 - x) / 1.3 : 0);
    else k = (-.14 - z) / .42;
    k = borne(k); // hachures franches qui s'espacent, sans dégradé flou
    const h = ((px + py * 2) % 7) / 7 * .8 + bruit2(px / 3, py / 2) * .2;
    if (k > 0 && h < k * 1.04) { FC[i] = -1; FP[i] = -1e9; continue; }
    FC[i] = melange(v.col[i], 0x9A9287, borne(k * 1.1) * .6); FA[i] = 255; FP[i] = v.prof[i];
  }
}
const VC = new Int32Array(N), VP = new Float32Array(N), VA = new Uint8Array(N);
for (const v of [GARE, SALLE]) { v.col = VC; v.prof = VP; }
const tampon = document.createElement('canvas'); tampon.width = AL; tampon.height = AH; const tg = tampon.getContext('2d'), image = tg.createImageData(AL, AH), pix = new Uint32Array(image.data.buffer);

// pose un pixel, éventuellement passé au crayon (k de 0 : couleur, à 1 : effacé)
function pose(i, D, c, k, trait) {
  if (D < VP[i]) return; if (k <= 0) { VC[i] = c; VP[i] = D; VA[i] = 255; return; }
  const cr = borne(k * 2.4), q = trait ? melange(c, 0x57514A, cr) : melange(c, PAPIER, cr), a = trait ? borne(1.6 - k * 1.6) : borne(1 - k * 1.25) * (1 - cr * .35);
  if (a < .03) return; const f = VA[i] / 255; VC[i] = VC[i] < 0 || f < .02 ? q : melange(VC[i], q, a); VA[i] = 255 * Math.max(f, a); VP[i] = D;
}
function poserSprite(v, s, x, y, z, k = 0) {
  const [X, Y] = v.ecran(x, y, z), ox = Math.round(X) - s.ox, oy = Math.round(Y) - s.oy, D = v.P(x, y, z);
  for (let j = 0; j < s.h; j++) { const py = oy + j; if (py < 0 || py >= AH) continue; for (let i = 0; i < s.l; i++) { const c = s.col[j * s.l + i], px = ox + i; if (c < 0 || px < 0 || px >= AL) continue; const q = j * s.l + i, tr = s.col[q - 1] === -1 || s.col[q + 1] === -1 || s.col[q - s.l] === -1 || s.col[q + s.l] === -1; pose(py * AL + px, D + s.prof[q], c, k, tr); } }
}
function ombre(v, x, y, z, r) {
  const [X, Y] = v.ecran(x + r * .25, y - r * .15, z), rx = r * v.R, D = v.P(x, y, z);
  for (let py = Math.floor(Y - rx / 2); py <= Y + rx / 2; py++) for (let px = Math.floor(X - rx); px <= X + rx; px++) { const a = (px + .5 - X) / rx, b = (py + .5 - Y) / (rx / 2); if (a * a + b * b > 1 || px < 0 || py < 0 || px >= AL || py >= AH) continue; const i = py * AL + px; if (VC[i] >= 0 && Math.abs(VP[i] - D) < r * 1.4) VC[i] = ton(VC[i], .76); }
}

// ---------- trains ----------
const ARRET = 10.75, VENUE = 3.6, TRAINS = [
  { q: 'F', arr: 1.6, ferme: 9.4, dep: 10.2 }, { q: 'F', arr: 17.2, ferme: RETOUR + 5.2, dep: RETOUR + 6 },
  { q: 'A', arr: 14.4, ferme: RETOUR + 5, dep: RETOUR + 5.7 }, { q: 'A', arr: DUREE - 4.4, ferme: DUREE + 2.6, dep: DUREE + 3.4 }];
const imagesTrain = {};
const imageTrain = (o, al, s) => imagesTrain[`${o}${al}${s}`] ??= trainVue(8, o / 3, al, s);
for (const a of [0, 1]) { for (const o of [0, 1, 2, 3]) imageTrain(o, a, 1); imageTrain(0, a, -1); }
function etatTrain(T, t) {
  const s = T.q === 'F' ? 1 : -1; for (const d of [0, DUREE]) { const u = t + d; if (u < T.arr || u > T.dep + VENUE + .6) continue;
    const a = borne((u - T.arr) / VENUE), b = borne((u - T.dep) / (VENUE + .6)), x = ARRET - s * 46 * (1 - a) ** 2 + s * 46 * b * b, ou = borne(Math.min((u - T.arr - VENUE - .3) / .7, (T.ferme + .6 - u) / .6));
    return { x: Math.round(x * 4) / 4, o: Math.round(ou * 3), s }; } return null;
}
function dessineTrain(T, t) {
  // on voit le flanc côté quai du train de devant ; celui du fond ouvre de l'autre côté, vers son quai
  const e = etatTrain(T, t); if (!e) return; const s = imageTrain(T.q === 'F' ? e.o : 0, enPanne(t) ? 1 : 0, e.s), y = TR.y[T.q], [X, Y] = GARE.ecran(e.x, y, VZ + .1), ox = Math.round(X) - s.ox, oy = Math.round(Y) - s.oy, D = GARE.P(e.x, y, VZ + .1);
  for (let j = 0; j < s.h; j++) { const py = oy + j; if (py < 0 || py >= AH) continue; for (let i = 0; i < s.l; i++) { const q = j * s.l + i, c = s.col[q], px = ox + i; if (c < 0 || px < 0 || px >= AL) continue; const xm = s.X[q] + e.x; if (xm < 4) continue;
    pose(py * AL + px, D + s.prof[q], xm < 9 ? ton(c, mix(.3, .75, (xm - 4) / 5)) : c, (xm - 32.6) / 12, s.trait[q]); } }
}

// ---------- chemins : grille praticable et contournement des obstacles ----------
function grille(x0, y0, x1, y1, pas, obst, marge) {
  const nx = Math.round((x1 - x0) / pas), ny = Math.round((y1 - y0) / pas), libre = new Uint8Array(nx * ny).fill(1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) * pas, y = y0 + (j + .5) * pas; for (const o of obst) if (x > o[0] - marge && x < o[2] + marge && y > o[1] - marge && y < o[3] + marge) { libre[j * nx + i] = 0; break; } }
  const cel = (x, y) => [borne(Math.floor((x - x0) / pas), 0, nx - 1), borne(Math.floor((y - y0) / pas), 0, ny - 1)], ok = (x, y) => { const [i, j] = cel(x, y); return !!libre[j * nx + i]; };
  const vue = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / pas * 3); for (let i = 1; i < n; i++) if (!ok(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n))) return false; return true; };
  const pres = p => { if (ok(...p)) return p; let m = 1e9, r = p; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (libre[j * nx + i]) { const q = [x0 + (i + .5) * pas, y0 + (j + .5) * pas], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < m) { m = d; r = q; } } return r; };
  return { ok, chemin(a, b) {
    const A = pres(a), B = pres(b), [ai, aj] = cel(...A), [bi, bj] = cel(...B), but = bj * nx + bi, dep = aj * nx + ai, cout = new Float32Array(nx * ny).fill(1e9), d = new Int32Array(nx * ny).fill(-1), ouv = [dep]; cout[dep] = 0;
    const est = n => Math.hypot(n % nx - bi, (n / nx | 0) - bj);
    while (ouv.length) { let m = 0; for (let i = 1; i < ouv.length; i++) if (cout[ouv[i]] + est(ouv[i]) < cout[ouv[m]] + est(ouv[m])) m = i; const n = ouv.splice(m, 1)[0]; if (n === but) break; const i = n % nx, j = n / nx | 0;
      for (const [u, w] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const I = i + u, J = j + w; if (I < 0 || J < 0 || I >= nx || J >= ny || !libre[J * nx + I] || (u && w && (!libre[j * nx + I] || !libre[J * nx + i]))) continue; const k = J * nx + I, c = cout[n] + Math.hypot(u, w); if (c < cout[k]) { if (cout[k] > 1e8) ouv.push(k); cout[k] = c; d[k] = n; } } }
    let pts = [B]; for (let n = but; n !== dep && d[n] >= 0; n = d[n]) pts.unshift([x0 + (d[n] % nx + .5) * pas, y0 + ((d[n] / nx | 0) + .5) * pas]); pts[0] = A;
    const r = [a]; if (A !== a) r.push(A); let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !vue(pts[i], pts[j])) j--; r.push(pts[j]); i = j; } if (B !== b) r.push(b); return r; } };
}
const GRI = { A: grille(9.25, 7.05, 33, 9.75, .2, OBST.A, .2), F: grille(9.25, 15.3, 33, 18.35, .2, OBST.F, .2) }, GRS = grille(0, 0, SX, SY, .2, OBS_SALLE, .16);

// ---------- voyageurs : une suite d'étapes [t, x, y, lieu, pose, cap] ----------
const PORTE = { A: [8.9, 8.8], F: [8.9, 16.2] }, FOND = { A: [6.9, 8.8], F: [6.9, 16.2] }, ENTREE = [4.55, 16.7], VIT = 2.3;
class Trajet {
  constructor(a, t, v = VIT) { this.a = a; this.p = []; this.t = t; this.v = v; }
  la(x, y, lieu, pose = 'debout', cap = 2) { this.p.push([this.t, x, y, lieu, pose, cap]); return this; }
  vers(pts, lieu) { for (const [x, y] of pts) { const d = this.p.at(-1); this.t += Math.hypot(x - d[1], y - d[2]) / this.v; this.p.push([this.t, x, y, lieu, 'debout', 2]); } return this; }
  reste(t, pose, cap) { const d = this.p.at(-1); d[4] = pose; d[5] = cap; if (t > this.t) { this.t = t; this.p.push([t, d[1], d[2], d[3], pose, cap]); } return this; }
  saut(dt) { this.t += dt; return this; } // passage hors de vue, à l'intérieur du bâtiment
}
function situation(T, t) {
  for (const d of [0, DUREE, -DUREE]) { const u = t + d, p = T.p; if (u < p[0][0] || u > p.at(-1)[0]) continue; let i = 0; while (i < p.length - 2 && u >= p[i + 1][0]) i++;
    const a = p[i], b = p[i + 1]; if (a[3] !== b[3]) return null; const k = borne((u - a[0]) / ((b[0] - a[0]) || 1)), dx = b[1] - a[1], dy = b[2] - a[2], n = Math.hypot(dx, dy);
    if (n < .02) return { x: a[1], y: a[2], lieu: a[3], pose: a[4], cap: a[5], im: 0 };
    return { x: a[1] + dx * k, y: a[2] + dy * k, lieu: a[3], pose: 'marche', cap: Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8 & 7, im: Math.floor(u * T.v * 2.1 + T.a.id) & 3 }; }
  return null;
}
// places : assises ou debout, jamais deux personnes au même endroit
const PLACES = { A: [], F: [] };
for (const [x, y, c, q] of SIEGES) PLACES[q].push({ x, y, cap: c, assis: 1, pris: [] });
for (let x = 12; x < 32.2; x += .95) { for (const [q, ys] of [['A', [8.05, 8.9]], ['F', [15.85, 16.65]]]) ys.forEach((y, j) => { const X = x + alea(x * 3 + y) * .5 + j * .4, Y = y + alea(x + y * 7) * .35; if (GRI[q].ok(X, Y)) PLACES[q].push({ x: X, y: Y, cap: 0, assis: 0, pris: [] }); }); }
function place(q, t0, t1, r, veutAssis) { const L = PLACES[q].filter(p => (veutAssis === undefined || !!p.assis === veutAssis) && p.pris.every(([a, b]) => [0, DUREE, -DUREE].every(d => t1 + d < a || t0 + d > b))); if (!L.length) return veutAssis === undefined ? null : place(q, t0, t1, r); const p = L[Math.floor(r * L.length)]; p.pris.push([t0, t1]); return p; }
const TRAJETS = []; let ident = 0;
const nouveau = (t, a) => { const T = new Trajet(a || allure(++ident + 40), t, VIT * (.88 + alea(ident * 5) * .3)); TRAJETS.push(T); return T; };
const rue = i => 17.55 + alea(i * 3) * 1.1;
function entre(T, q) { const y = rue(ident); T.la(-4.5, y, 'rue').vers([[3.9 + alea(ident) * .8, y], [ENTREE[0] + alea(ident + 2) * .6 - .3, 16.6]], 'rue').vers([[ENTREE[0] - .1, 15.7], [2.8, 15.5]], 'rue').saut(1.2).la(...FOND[q], q).vers([PORTE[q]], q); }
function sort(T, q) { const d = T.p.at(-1); T.vers(GRI[q].chemin([d[1], d[2]], [9.35, PORTE[q][1]]).slice(1), q).vers([PORTE[q], FOND[q]], q).saut(1.2); const y = rue(ident + 7); T.la(2.8, 15.5, 'rue').vers([[ENTREE[0] - .1, 15.7], [ENTREE[0] - .2, 16.7], [3.4, y], [-4.5, y]], 'rue'); }
function va(T, q, b) { const d = T.p.at(-1); T.vers(GRI[q].chemin([d[1], d[2]], b).slice(1), q); }
const porteProche = x => TR.portes.map(p => p + ARRET).reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a);
function monte(T, q, t) { const d = T.p.at(-1), X = porteProche(d[1]) + (alea(ident * 9) - .5) * .5; if (T.t < t) T.reste(t, d[4], d[5]); va(T, q, [X, q === 'F' ? 15.45 : 9.6]); T.vers([[X, q === 'F' ? 14.1 : 11], [X + 1.15, q === 'F' ? 13.7 : 11]], q); }
function descend(q, t, i) { const T = nouveau(t), X = TR.portes[i % 6] + ARRET + (alea(ident) - .5) * .4; T.la(X + 1.15, q === 'F' ? 13.7 : 11, q).vers([[X, q === 'F' ? 14.1 : 11], [X, q === 'F' ? 15.5 : 9.55]], q); return T; }
const attitude = (i, p, q) => p.assis ? (alea(i * 7) > .5 ? 'assisTel' : 'assis') : alea(i * 11) > .52 ? 'tel' : 'debout';
const capAttente = (i, p, q) => p.assis ? p.cap : q === 'A' ? choix([2, 2, 1, 3, 0, 4], alea(i * 17)) : choix([6, 7, 5, 0, 4, 2, 1], alea(i * 17));
// l'attente est vivante : on change de posture et on tourne la tête de temps en temps
function attend(T, p, q, fin) { let i = ident * 31; while (T.t < fin - .1) { const f = Math.min(fin, T.t + 3 + alea(++i) * 5), ps = attitude(i, p, q), c = p.assis ? p.cap : capAttente(i, p, q); T.reste(f, ps, c); if (T.t < fin - .1) T.la(p.x, p.y, q, ps, c); } }
// qui arriverait trop tard pour son train n’entre pas : personne ne marche sur les voies
function voyageur(t, q, depart) { const T = nouveau(t); entre(T, q); const p = place(q, T.t, depart + 1, alea(ident * 23), alea(ident * 29) > .62 || undefined); if (!p) { TRAJETS.pop(); return; } va(T, q, [p.x, p.y]); if (T.t > depart + .4) { TRAJETS.pop(); p.pris.pop(); return; } attend(T, p, q, depart + alea(ident) * 1.3); monte(T, q, T.t); }

// vraies réponses de l'agent et de la routine, sur la journée du 18/11/2026 (site/reponses-scene-v3.json) ; h : l'heure de la question
const Q = [
  { t: 19.5, h: 993, nom: 'Théo', q0: 'A', x: 25.4, y: 8.1, par: 'ia', outil: 'etat_trafic', q: "Ça roule d’Aulnay à Gare du Nord ?", r: "Non, le trafic est interrompu entre Aulnay-sous-Bois et La Plaine Stade de France dans les deux sens, jusqu'à 17h15, fin d'incident annoncée à 23h00, sans garantie.", der: 'L’agent lit l’état du trafic, y trouve la zone coupée, puis rédige. Cette forme de question revient souvent.' },
  { t: 31.8, h: 1000, nom: 'Hugo', q0: 'F', x: 21.9, y: 16.1, par: 'routine', outil: 'etat_trafic', q: "Ça circule de Gare du Nord à Aulnay ?", r: "Bonjour, de Gare du Nord à Aulnay-sous-Bois, le trafic est interrompu en partie depuis 16:16 (panne de signalisation). Interruption annoncée jusqu'à 17:15, fin d'incident à 23:00, sans garantie.", der: 'La routine reconnaît la question, vérifie le trajet et remplit une phrase écrite d’avance.' },
  { t: 45.3, h: 1006, nom: 'Karim', q0: 'F', x: 13.3, y: 16, par: 'ia', outil: 'etat_trafic', q: "Pourquoi le train reste à quai à Aulnay ??", r: "Bonjour, le trafic est interrompu entre Aulnay-sous-Bois et Paris Gare du Nord dans les deux sens, pour une panne de signalisation. Interruption annoncée jusqu'à 17h15, fin d'incident à 23h00, sans garantie.", der: 'L’agent lit l’état du trafic : la cause et la zone coupée, qui s’est étendue jusqu’à Gare du Nord. Puis il rédige.' },
  { t: 59.9, h: 1012, nom: 'Awa', q0: 'A', x: 16.6, y: 8.2, par: 'ia', outil: 'etat_trafic, puis duree_habituelle', q: "Ça revient à la normale quand ?", r: "Bonjour, l'interruption est annoncée jusqu'à 17h15 et la fin de l'incident à 23h00, sans garantie. Je n'ai pas de durée fiable à donner.", der: 'L’agent lit la fin affichée, puis cherche la durée habituelle de ce type de panne. Elle est trop incertaine : il le dit, au lieu d’inventer.' },
  { t: 70.9, h: 1018, nom: 'Inès', q0: 'F', x: 26.7, y: 16.3, par: 'routine', outil: 'etat_trafic', q: "Ça circule de Drancy à Gare du Nord ?", r: "Bonjour, de Drancy à Gare du Nord, le trafic est interrompu en partie depuis 16:16 (panne de signalisation). Interruption annoncée jusqu'à 17:15, fin d'incident à 23:00, sans garantie.", der: 'La même routine sert encore, avec un autre trajet.' },
];
for (const q of Q) q.lit = Math.max(LIRE, q.r.length / 20);
const delai = q => q.par === 'ia' ? 3 : 2.6;
Q.forEach((q, i) => { // ceux qui écrivent : arrivés par l'entrée, tournés vers nous, et ils restent jusqu'à la reprise
  for (const p of PLACES[q.q0]) if (Math.hypot(p.x - q.x, p.y - q.y) < .75) p.pris.push([-DUREE, 2 * DUREE]);
  const essai = new Trajet({ id: 0 }, 0); entre(essai, q.q0); va(essai, q.q0, [q.x, q.y]);
  const T = nouveau(q.t - essai.t - 1.4, Object.assign(allure(700 + i), { haut: [0xF2B42E, 0xA55BC9, 0x2FA8C9, 0xE2578F, 0x7DB83A][i], valise: 0, bonnet: 0 })); T.v = VIT; entre(T, q.q0); va(T, q.q0, [q.x, q.y]); T.reste(q.t - .4, 'debout', 2); T.la(q.x, q.y, q.q0); T.reste(q.t + delai(q) + lire(q), 'tel', q.q0 === 'A' ? 1 : 1); T.la(q.x, q.y, q.q0); T.reste(RETOUR + 1 + i * .4, 'debout', i % 2 ? 2 : 0); monte(T, q.q0, T.t); q.T = T; });
// avant la panne : ceux qui prennent les deux premiers trains
for (let i = 0; i < 9; i++) voyageur(-13 + i * 1.05, 'F', 6); for (let i = 0; i < 7; i++) voyageur(-17 + i * 1.1, 'A', -.6);
for (let i = 0; i < 6; i++) sort(descend('F', 5.9 + i * .35, i * 5), 'F'); for (let i = 0; i < 5; i++) sort(descend('A', DUREE + i * .4, i * 5), 'A');
// pendant : le quai se remplit, certains renoncent
for (let i = 0; i < 30; i++) voyageur(7 + i * 1.12, i % 2 ? 'F' : 'A', RETOUR + .6 + alea(i) * .8);
for (let i = 0; i < 8; i++) { const q = i % 2 ? 'F' : 'A', T = descend(q, (q === 'F' ? 21.7 : 19) + i * .4, i * 5 + 1), fin = i < 5 ? 29 + i * 6 : RETOUR + 1, p = place(q, T.t, fin + 1, alea(i + 60)); if (!p) continue; va(T, q, [p.x, p.y]); attend(T, p, q, fin); if (i < 5) sort(T, q); else monte(T, q, T.t); }

// parc : promeneurs sur l'allée, gens assis
const cote = x => 4.3 + Math.sin(x * .32) * 1.1, PARC = [];
[[0, 36, 1, 1.25, 0], [21, 36, -1, 1.1, 1], [40, 36, 1, 1.4, 0], [9, 15, 1, 2.9, 2], [48, 36, -1, 1.2, 0]].forEach(([t0, , s, vit, genre], i) => { const T = new Trajet(Object.assign(allure(820 + i), genre === 2 ? { sac: 0, manteau: false, valise: 0 } : { valise: 0 }), t0, vit); const xs = []; for (let x = -1.5; x <= 36; x += 1.5) xs.push(x); if (s < 0) xs.reverse(); T.la(xs[0], cote(xs[0]) + s * .25, 'parc').vers(xs.slice(1).map(x => [x, cote(x) + s * .25]), 'parc'); T.chien = genre === 1; PARC.push(T); });
const POSES_PARC = [[allure(901), 18.65, 3, 2, 'assis'], [allure(905), 19.25, 3, 2, 'assisTel'], [allure(911), 26.2, 3.6, 2, 'assisTel'], [Object.assign(allure(907), { valise: 0 }), 21.7, 3.4, 7, 'debout'], [Object.assign(allure(915), { valise: 0, sac: 0, taille: .72 }), 22.2, 3, 0, 'debout']];

// équipe de la salle
const AGENT = Object.assign(allure(5), { id: 'agent', peau: PEAU[1], chev: CHEV[0], haut: 0x3E7CB1, bas: 0x34343C, coupe: 1, sac: 0, manteau: false, valise: 0, bonnet: 0, casque: 1 }), ROBOT = { id: 'robot', robot: 1, taille: 1 };
const COLL1 = Object.assign(allure(12), { id: 'c1', haut: 0xE8A33C, chev: CHEV[4], coupe: 2, sac: 0, valise: 0, bonnet: 0, manteau: false }), COLL2 = Object.assign(allure(31), { id: 'c2', haut: 0x8E6BB5, chev: CHEV[3], peau: PEAU[2], coupe: 0, sac: 0, valise: 0, bonnet: 0, manteau: false });
const RONDE = new Trajet(COLL1, PANNE + .8, 1.5);
{ const T = RONDE, va = b => { const d = T.p.at(-1); T.vers(GRS.chemin([d[1], d[2]], b).slice(1), 's'); }, pause = (d, p, c) => { T.reste(T.t + d, p, c); const e = T.p.at(-1); T.la(e[1], e[2], 's'); };
  T.la(6.9, -.22, 's').vers([[7.85, -.22], [7.85, .75]], 's'); va([4.65, 3.3]); pause(3.5, 'debout', 5); va([1.15, 1.75]); pause(3, 'debout', 4); pause(2, 'tasse', 1); va([4.3, 4.35]); pause(5, 'tasse', 6); va([1.35, 3.6]); pause(2.5, 'debout', 3); va([7.5, 3]); pause(3, 'tel', 3); va([7.85, .75]); T.vers([[7.85, -.22], [6.9, -.22]], 's'); }

// ---------- une image ----------
const HAUTEUR = e => e.lieu === 'rue' || e.lieu === 'parc' ? 0 : QZ + (e.x < 8.72 ? borne((8.72 - e.x) * .5, 0, 1.12) : 0);
function dessinePerso(a, e, k = 0) { const z = HAUTEUR(e); if (k < .25) ombre(GARE, e.x, e.y, z, .32); poserSprite(GARE, sprite(a, 8, e.cap, e.pose, e.im), e.x, e.y, z, k); }
const actifs = (t, par) => Q.some(q => q.par === par && t > q.t + 1.1 && t < q.t + delai(q) + .2);
function etatSalle(t) { const f = Q.filter(q => t >= q.t + delai(q)); return { t, panne: enPanne(t), ia: actifs(t, 'ia') || (t > CONNUE - 1.4 && t < CONNUE + 1) || (t > RETOUR && t < RETOUR + 2), routine: actifs(t, 'routine'), nee: t >= APPRIS, recu: Q.filter(q => t >= q.t + 1.1).length, faitIA: f.filter(q => q.par === 'ia').length, faitR: f.filter(q => q.par === 'routine').length }; }
function pixels(t) {
  VC.set(FC); VP.set(FP); VA.set(FA);
  for (const T of TRAINS) dessineTrain(T, t);
  for (const T of TRAJETS) { const e = situation(T, t); if (!e) continue; dessinePerso(T.a, e, e.lieu === 'rue' ? (.6 - e.x) / 4 : 0); }
  for (const T of PARC) { const e = situation(T, t); if (!e) continue; const k = Math.max((e.x - 31.8) / 3.4, (1 - e.x) / 2.4); dessinePerso(T.a, e, k);
    if (T.chien && k < .5) { const s = Math.cos(e.cap * Math.PI / 4) > 0 ? 1 : -1, x = e.x + s * .85, y = e.y + .3, p = Math.sin(t * 11) * .07, C = 0xB5793F; ombre(GARE, x, y, 0, .3); for (const u of [-.2, .2]) for (const w of [-.08, .08]) GARE.os([x + u, y + w, .25], [x + u + p * (u * w > 0 ? 1 : -1), y + w, .05], .05, 0x8A5A2E); GARE.os([x - .2, y, .34], [x + .2, y, .36], .13, C); GARE.boule(x + s * .34, y, .52, .13, C); GARE.boule(x + s * .46, y, .47, .06, 0x5B3A20); GARE.boule(x - s * .34, y, .48 + p * .5, .05, C); } }
  for (const [a, x, y, c, p] of POSES_PARC) dessinePerso(a, { x, y, lieu: 'parc', cap: (c + (p === 'debout' && Math.floor(t / 5) % 3 === 1 ? 1 : 0)) & 7, pose: p, im: 0 });
  // canards du bassin, feuilles qui tombent
  for (let i = 0; i < 3; i++) { const a = t * .12 * (i % 2 ? 1 : -1) + i * 2.1, x = 24.5 + Math.cos(a) * 1.7, y = 1.75 + Math.sin(a) * .55; GARE.boule(x, y, .08, .13, i ? 0xF7F3EA : 0x8A6B4C); GARE.boule(x - Math.sin(a) * .16 * (i % 2 ? 1 : -1), y + .05, .24, .08, i ? 0xF7F3EA : 0x3E7A52); }
  for (let i = 0; i < 9; i++) { const u = (t * .14 + alea(i)) % 1, x = [22.6, 27.7, 16.7, 15.7][i % 4] + (alea(i + 5) - .5) * 1.6 + Math.sin(u * 9 + i) * .25 + u * .8, y = [5.7, 3.2, 5.9, 2.6][i % 4] + (alea(i + 8) - .5) * 1.2; const [X, Y] = GARE.ecran(x, y, 2.2 * (1 - u)); GARE.pt(Math.round(X), Math.round(Y), GARE.P(x, y, 2.2 * (1 - u)) + .5, i % 2 ? 0xE0B04A : 0xC9863C); }
  // salle
  const e = etatSalle(t); ecransVivants(SALLE, e); chat(SALLE, t);
  const im = v => Math.floor(t * v) & 1, qui = (a, x, y, c, p, i = 0) => { ombre(SALLE, x, y, 0, .33); poserSprite(SALLE, sprite(a, 16, c, p, i), x, y, 0); };
  const c = (t % 11) - 7.5, tourne = !e.ia && c > 0 && !actifs(t + 1, 'ia'), capA = tourne ? (c < .25 || c > 3.2 ? 7 : c < .5 || c > 2.95 ? 0 : 1) : 6;
  qui(AGENT, ...POSTES.ia.chaise, capA, e.ia || (!tourne && t % 3 < 1.1) ? 'frappe' : 'assis', im(e.ia ? 9 : 5));
  if (e.nee) qui(ROBOT, ...POSTES.routine.chaise, e.routine || t > APPRIS + 2.6 && (t % 9 < 6) ? 6 : 2, e.routine ? 'frappe' : 'assis', im(e.routine ? 10 : 1.5));
  qui(COLL2, 5.9, 6.35, 6, t % 8 < 5 ? 'frappe' : 'assis', im(6));
  const r = situation(RONDE, t); if (r) qui(COLL1, r.x, r.y, r.cap, r.pose, r.pose === 'tasse' ? im(.9) : r.im);
  for (let i = 0; i < N; i++) pix[i] = VC[i] < 0 ? 0 : abgr(VC[i], VA[i]); tg.putImageData(image, 0, 0);
}

// ---------- crayon ----------
let ctx = g;
function trait(pts, a = .45, l = 1.3, graine = 1, j0 = 4) {
  for (let n = 0; n < 2; n++) { ctx.beginPath(); ctx.strokeStyle = CRAYON + (n ? a * .55 : a) * CONTOUR + ')'; ctx.lineWidth = l;
    for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], j = k => (alea(graine * 17 + i * 7 + n * 3 + k) - .5) * j0; ctx.moveTo(x0 + j(1), y0 + j(2)); ctx.quadraticCurveTo((x0 + x1) / 2 + j(3), (y0 + y1) / 2 + j(4), x1 + j(5), y1 + j(6)); } ctx.stroke(); }
}
const E2 = (v, x, y, z = 0) => v.ecran(x, y, z).map(n => n * 2), Gp = (x, y, z) => E2(GARE, x, y, z), Sp = (x, y, z) => E2(SALLE, x, y, z);
// une ligne qui s'efface vers son bout
function fuite(a, b, op, l, s) { const n = 7; for (let i = 0; i < n; i++) trait([[mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)], [mix(a[0], b[0], (i + 1.15) / n), mix(a[1], b[1], (i + 1.15) / n)]], op * (1 - i / n), l, s + i, 2.6); }
function arbreCrayon(x, y, r, s, op = .36) { const pts = []; for (let i = 0; i <= 13; i++) { const a = i / 13 * 6.283, k = r * (1 + (alea(s + i % 13) - .5) * .34); pts.push([x + Math.cos(a) * k, y - r * 1.75 + Math.sin(a) * k]); } trait(pts, op, 1.2, s, 3); trait([[x - 3, y], [x - 2, y - r * .85]], op, 1.3, s + 1, 2); trait([[x + 3, y], [x + 2, y - r * .8]], op, 1.3, s + 2, 2); for (let i = 0; i < 5; i++) trait([[x + r * (.1 + i * .13), y - r * 1.2 + i * 2], [x + r * (.35 + i * .1), y - r * 1.65 + i * 3]], op * .6, 1, s + 5 + i, 2); }
function maison(x, y, w, d, h, s, op) { // immeuble dessiné dans la même perspective que la gare
  const A = Gp(x, y + d, 0), B = Gp(x + w, y + d, 0), C = Gp(x + w, y, 0), z = p => [p[0], p[1] - h * 20];
  // fond blanc : le quadrillage passe derrière l'immeuble, pas à travers
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); [A, z(A), Gp(x + .5, y + d - .5, h + 1.3), Gp(x + .5, y + .5, h + 1.3), Gp(x + w - .5, y + .5, h + 1.3), z(C), C, B].forEach(p => ctx.lineTo(...p)); ctx.fill();
  trait([A, B, C], op, 1.2, s + 2, 2);
  trait([A, z(A), z(B), B], op, 1.2, s, 3); trait([z(B), z(C), C], op, 1.2, s + 1, 3); 
  // toit mansardé, cheminées, corniche, porte
  const m = (u, w2) => Gp(x + u, y + w2, h + 1.3); trait([z(A), m(.5, d - .5), m(w - .5, d - .5), z(B)], op, 1.1, s + 4, 2.5); trait([m(w - .5, d - .5), m(w - .5, .5), z(C)], op, 1.1, s + 5, 2.5); trait([m(.5, d - .5), m(.5, .5), m(w - .5, .5)], op * .7, 1, s + 6, 2.5);
  for (const u of [.9, w - 1.5]) { const q = (a, b, c) => Gp(x + a, y + b, h + 1.3 + c); trait([q(u, 1.6, 0), q(u, 1.6, 1), q(u + .7, 1.6, 1), q(u + .7, 1.6, 0)], op * .9, 1, s + 7 + u, 2); trait([q(u + .7, 1.6, 1), q(u + .7, 1, 1), q(u, 1, 1), q(u, 1.6, 1)], op * .7, 1, s + 8 + u, 2); }
  trait([Gp(x, y + d, h - .35), Gp(x + w, y + d, h - .35), Gp(x + w, y, h - .35)], op * .7, 1, s + 9, 2.4); for (let i = 0; i < 9; i++) { const q = i / 9 * d; trait([Gp(x + w, y + q, h - .4), Gp(x + w, y + q + .5, h - 1.1)], op * .4, 1, s + 90 + i, 2); }
  for (let j = 0; j < Math.floor(h / 1.9); j++) { for (let u = .8; u < w - .8; u += 1.7) { const Z = j * 1.9 + .8; trait([Gp(x + u, y + d, Z), Gp(x + u, y + d, Z + 1), Gp(x + u + .75, y + d, Z + 1), Gp(x + u + .75, y + d, Z), Gp(x + u, y + d, Z)], op * .65, 1, s + 20 + j * 9 + u * 3, 1.6); } for (let u = .8; u < d - .8; u += 1.7) { const Z = j * 1.9 + .8; trait([Gp(x + w, y + u, Z), Gp(x + w, y + u, Z + 1), Gp(x + w, y + u + .75, Z + 1), Gp(x + w, y + u + .75, Z), Gp(x + w, y + u, Z)], op * .5, 1, s + 60 + j * 9 + u * 3, 1.6); } }
}
function hachures(a, b, n, s, op = .2, l = 15) { for (let i = 0; i < n; i++) { const k = (i + alea(s + i)) / n, x = mix(a[0], b[0], k), y = mix(a[1], b[1], k) + alea(s + i + 50) * 7, r = l * (.6 + alea(s + i + 90) * .8); trait([[x, y], [x - r, y + r * .8]], op, 1, s + i * 3, 2); } }
// le quadrillage de la scène : le sol vu sous le même angle que la gare, une case tous les PAS mètres
const PAS = 4;
function quadrillage() {
  const cv = ctx.canvas, t = ctx.getTransform(), px = devicePixelRatio / t.a; let graine = 11;
  const j = a => { graine = (graine * 9301 + 49297) % 233280; return (graine / 233280 - .5) * a * px; };
  const g0 = -t.e / t.a, d0 = (cv.width - t.e) / t.a, bas = cv.height / t.d;
  ctx.beginPath();
  const ligne = (a, b) => { const n = 120;
    for (let i = 0; i < n; i++) {
      const p = [mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)], q = [mix(a[0], b[0], (i + 1.04) / n), mix(a[1], b[1], (i + 1.04) / n)];
      if (Math.max(p[0], q[0]) < g0 || Math.min(p[0], q[0]) > d0 || Math.max(p[1], q[1]) < 0 || Math.min(p[1], q[1]) > bas) continue;
      ctx.moveTo(p[0] + j(1.6), p[1] + j(1.6)); ctx.quadraticCurveTo((p[0] + q[0]) / 2 + j(2.2), (p[1] + q[1]) / 2 + j(2.2), q[0] + j(1.6), q[1] + j(1.6));
    } };
  for (let k = -200; k <= 200; k += PAS) { ligne(Gp(k, -220, 0), Gp(k, 220, 0)); ligne(Gp(-220, k, 0), Gp(220, k, 0)); }
  ctx.strokeStyle = CRAYON + '.2)'; ctx.lineWidth = 1.1 * px; ctx.lineCap = 'round'; ctx.stroke();
  // fondu aux bords du dessin, pour que la scène se pose sur le blanc de la page
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-in';
  for (const [x, y, arrets] of [[0, cv.height, [[0, 0], [.35, 1], [.86, 1], [1, 0]]], [cv.width, 0, [[0, 0], [.08, 1], [.92, 1], [1, 0]]]]) {
    const f = ctx.createLinearGradient(0, 0, x, y); arrets.forEach(([o, a]) => f.addColorStop(o, `rgba(0,0,0,${a})`)); ctx.fillStyle = f; ctx.fillRect(0, 0, cv.width, cv.height);
  }
  ctx.restore();
}
function croquis() {
  quadrillage();
  // la ville à gauche, derrière la gare
  // chaque immeuble occupe une case du quadrillage, ou deux : positions et côtés multiples de 4 ; du fond vers l'avant
  [[-16, 8, 4, 4, 5.2, .4], [0, -16, 4, 4, 3.2, .3], [-12, 0, 4, 4, 4.4, .42], [8, -16, 4, 4, 3.6, .32], [-4, -4, 4, 4, 3.6, .36],
    [-12, 16, 4, 4, 2.8, .34], [0, -8, 4, 4, 2.4, .3], [28, -32, 4, 4, 3.6, .3], [32, -28, 4, 4, 2.4, .26], [8, 28, 4, 4, 2.4, .3]]
    .sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(([x, y, w, d, h, op], i) => maison(x, y, w, d, h, 401 + i * 30, op));
  // les voies, les quais et le mur filent vers la droite
  for (const y of [10.72, 11.83, 13.22, 14.33]) fuite(Gp(32.5, y, VZ + .2), Gp(48, y, VZ + .2), .5, 1.3, y * 31);
  for (let x = 33.2; x < 46; x += 1.1) for (const y of [10.45, 12.95]) trait([Gp(x, y, VZ), Gp(x, y + 1.7, VZ)], .34 * (1 - (x - 33) / 14), 1.2, x * 13 + y, 2.4);
  for (const [y, z] of [[7, QZ], [10, QZ], [15, QZ], [18.5, QZ], [7, 0]]) fuite(Gp(32.5, y, z), Gp(41 + (y % 3), y, z), .42, 1.3, y * 19 + z);
  for (let x = 33; x < 40; x += 1.2) trait([Gp(x, 6.8, 0), Gp(x, 6.8, .85)], .32 * (1 - (x - 33) / 8), 1.1, x * 7, 1.6); fuite(Gp(32.8, 6.8, .85), Gp(40, 6.8, .85), .36, 1.2, 77);
  for (const s of [-1, 1]) fuite(Gp(33, cote(33) + s * .6), Gp(38, cote(35) + s * .6), .32, 1.2, 90 + s);
  [[36.2, 1.6, 26], [35, -.6, 21], [38.4, 4, 22], [30, -1.6, 22], [25.5, -1.4, 18], [20.6, -1.9, 23], [14.8, -1.8, 20], [9.6, -1.7, 24]].forEach(([x, y, r], i) => arbreCrayon(...Gp(x, y), r, 300 + i * 23, i < 3 ? .32 : .26));
  // la rue file vers la gauche
  for (const y of [17, 20.3, 20.5, 22.25]) fuite(Gp(.8, y), Gp(-5.5, y), .42, 1.2, y * 11); 
  // dessous : hachures du socle
  hachures(Gp(.2, 22.25, -2.2), Gp(9, 22.25, -3.2), 26, 700, .24, 16); hachures(Gp(9, 22.25, -3.2), Gp(9, 18.6, -4.4), 9, 730, .22, 14); hachures(Gp(9.2, 18.5, -4.7), Gp(33, 18.5, -4.7), 52, 760, .22, 15); hachures(Gp(34, 18, -3.6), Gp(34, 8, -3.6), 14, 830, .16, 14); hachures(Gp(34, 6.8, -1.6), Gp(34, .2, -1.6), 16, 850, .2, 18);
  // la salle : murs prolongés, sol qui continue
  const S = SH; fuite(Sp(-.16, -.16, S), Sp(-.16, -.16, S + .9), .4, 1.2, 601); fuite(Sp(-.16, SY, S), Sp(-.16, SY + 1.3, S), .4, 1.2, 611); fuite(Sp(SX, -.16, S), Sp(SX + 1, -.16, S), .4, 1.2, 621); fuite(Sp(-.1, SY, 0), Sp(-.1, SY + 1.2, 0), .4, 1.2, 631); fuite(Sp(SX, 0, 0), Sp(SX + 1, 0, 0), .36, 1.2, 641); fuite(Sp(SX, SY, 0), Sp(SX + 1, SY, 0), .4, 1.2, 651); fuite(Sp(SX, SY, 0), Sp(SX, SY + 1, 0), .4, 1.2, 661);
  hachures(Sp(.1, SY, -.45), Sp(SX, SY, -.45), 34, 900, .24, 14); hachures(Sp(SX, SY, -.45), Sp(SX, .3, -.45), 26, 950, .2, 14);
}

// ---------- texte et bulles ----------
// MAIN : les messages ; TITRE : tout le reste, comme le titre du site
const MAIN = "'Patrick Hand','Comic Sans MS',cursive", TITRE = 'system-ui,Arial,sans-serif';
function txt(s, x, y, n, c = ENCRE, al = 'left', gras = 850) { g.font = `${gras} ${n}px ${TITRE}`; g.letterSpacing = n * -.025 + 'px'; g.textAlign = al; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.88)'; g.lineWidth = 5; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); g.letterSpacing = '0px'; }
const TBULLE = () => borne(13.5 / (cadrage(PLANS[actif].cv).S / 2 / devicePixelRatio), 21, 25); // l'écriture des bulles grossit quand le dessin est petit
function lignes(s, max, n) { g.font = `${n}px ${MAIN}`; const o = ['']; for (const m of s.split(' ')) { const e = (o.at(-1) + ' ' + m).trim(); if (g.measureText(e).width > max && o.at(-1)) o.push(m); else o[o.length - 1] = e; } return o; }
let zones = [];
const tailleBulle = (titre, corps, larg) => { const n = TBULLE(), Ls = lignes(corps, larg - 36, n), pas = n * 1.15; return { Ls, n, pas, h: 20 + Ls.length * pas + (titre ? 22 : 0) }; };
// coin : place imposée [x, y] ; sinon la bulle se met au-dessus du point visé. La pointe part du bord le plus proche.
function bulle(cx, cy, titre, corps, encre, k, nom, larg = 330, coin = null) {
  if (k <= 0) return; const { Ls, n, pas, h } = tailleBulle(titre, corps, larg), x = coin ? coin[0] : Math.max(14, Math.min(L - larg - 14, cx - larg / 2)), y = coin ? coin[1] : Math.max(14, cy - h - 24); zones.push({ x, y, w: larg, h, nom });
  g.save(); g.globalAlpha = k; const px = borne(cx, x + 26, x + larg - 26), py = borne(cy, y + 20, y + h - 20), cote = cy > y + h || cy < y ? 0 : 1, bx = cote ? (cx < x ? x + 3 : x + larg - 3) : px, by = cote ? py : cy < y ? y + 3 : y + h - 3;
  const corpsB = new Path2D(); corpsB.moveTo(x + 14, y + 2); corpsB.quadraticCurveTo(x + larg / 2, y - 5, x + larg - 12, y + 3); corpsB.quadraticCurveTo(x + larg + 7, y + h / 2, x + larg - 10, y + h - 2); corpsB.quadraticCurveTo(x + larg / 4, y + h + 4, x + 12, y + h - 3); corpsB.quadraticCurveTo(x - 7, y + h / 2, x + 14, y + 2); corpsB.closePath();
  const pointe = new Path2D(), dist = Math.hypot(cx - bx, cy - by) || 1, m = Math.min(1, 60 / dist), tx = bx + (cx - bx) * m, ty = by + (cy - by) * m, e = 10; pointe.moveTo(bx - (cote ? 0 : e), by - (cote ? e : 0)); pointe.lineTo(tx, ty); pointe.lineTo(bx + (cote ? 0 : e), by + (cote ? e : 0));
  if (m < 1) { g.setLineDash([3, 7]); g.beginPath(); g.moveTo(tx, ty); g.lineTo(cx, cy); g.strokeStyle = encre; g.lineWidth = 1.8; g.stroke(); g.setLineDash([]); }
  g.fillStyle = '#FFFDF8'; g.strokeStyle = encre; g.lineWidth = mix(.5, 1.8, CONTOUR); g.lineJoin = 'round'; g.fill(corpsB); g.stroke(corpsB); g.fill(pointe); g.stroke(pointe);
  g.textAlign = 'left'; if (titre) { g.font = `20px ${MAIN}`; g.fillStyle = g.strokeStyle = encre; g.lineWidth = .7; g.fillText(titre, x + 18, y + 26); g.strokeText(titre, x + 18, y + 26); } g.font = `${n}px ${MAIN}`; g.fillStyle = ENCRE; Ls.forEach((l, i) => g.fillText(l, x + 18, y + (titre ? 29 : 7) + n + i * pas));
  // le petit plus : il y a quelque chose à ouvrir
  g.beginPath(); g.arc(x + larg - 6, y + 4, 11, 0, 7); g.fillStyle = '#FFD93B'; g.fill(); g.strokeStyle = ENCRE; g.lineWidth = mix(.5, 1.6, CONTOUR); g.stroke(); g.beginPath(); g.moveTo(x + larg - 11, y + 4); g.lineTo(x + larg - 1, y + 4); g.moveTo(x + larg - 6, y - 1); g.lineTo(x + larg - 6, y + 9); g.lineWidth = 2.2; g.stroke(); g.restore();
}
function avion(a, b, k, c) { if (k <= 0 || k >= 1) return; const pos = u => [mix(a[0], b[0], u), mix(a[1], b[1], u) - Math.sin(u * Math.PI) * 120];
  g.setLineDash([5, 7]); g.beginPath(); for (let i = 0; i <= 20; i++) { const u = doux(k) * i / 20; i ? g.lineTo(...pos(u)) : g.moveTo(...pos(u)); } g.strokeStyle = CRAYON + '.45)'; g.lineWidth = 1.4; g.stroke(); g.setLineDash([]);
  const [x, y] = pos(doux(k)), [x2, y2] = pos(Math.min(1, doux(k) + .02)); g.save(); g.translate(x, y); g.rotate(Math.atan2(y2 - y, x2 - x)); g.beginPath(); g.moveTo(17, 0); g.lineTo(-13, -11); g.lineTo(-5, 0); g.lineTo(-13, 11); g.closePath(); g.fillStyle = '#FFFDF8'; g.fill(); g.strokeStyle = c; g.lineWidth = 2; g.stroke(); g.restore(); }
// heure rejouée : la panne réelle du 18/11/2026 commence à 16:16, n'est annoncée qu'à 16:30 et finit à 21:06 ; chaque question tombe à son heure
const HEURES = [[0, 965], [PANNE, 976], [CONNUE, 990], ...Q.map(q => [q.t, q.h]), [PERTURBE, 1026], [RETOUR, 1266], [DUREE, 1280]];
const heure = t => { let i = 0; while (i < HEURES.length - 2 && t > HEURES[i + 1][0]) i++; const [a, x] = HEURES[i], [b, y] = HEURES[i + 1], m = Math.floor(mix(x, y, (t - a) / (b - a)) + .001); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

// la date, surlignée : la même sur les deux vues
// la légende (date, heure, état du trafic) est à la main, comme les messages
function ecrit(s, x, y, n, c = ENCRE, al = 'left') { n = Math.max(n, 12 / (cadrage(PLANS[actif].cv).S / 2 / devicePixelRatio)); g.font = `${n}px ${MAIN}`; g.textAlign = al; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.88)'; g.lineWidth = 5; g.strokeText(s, x, y); g.lineWidth = n / 40; g.strokeStyle = g.fillStyle = c; g.fillText(s, x, y); g.strokeText(s, x, y); }
function dateVue(s, x, y, n = 28) { g.font = `${n}px ${MAIN}`; g.textAlign = 'left'; const l = g.measureText(s).width; g.beginPath(); g.moveTo(x - 7, y - n * .82); g.lineTo(x + l + 8, y - n * .9); g.lineTo(x + l + 5, y + n * .3); g.lineTo(x - 5, y + n * .36); g.closePath(); g.fillStyle = '#FFD93B'; g.fill(); g.fillStyle = g.strokeStyle = ENCRE; g.lineWidth = n / 40; g.fillText(s, x, y); g.strokeText(s, x, y); }

// ---------- composition ----------
// la scène remplit la place qui reste à l'écran ; échelle entière quand elle y perd peu, pour rester nette
// la page donne dans window.ENTETE_PAGE la hauteur qu'elle garde pour elle ; RANGEE : les onglets, posés par ligne.js
const ENTETE = 130; let RANGEE = 0;
function cadrage(c = cv) { const d = devicePixelRatio, W = Math.round(c.clientWidth * d), brut = Math.min(W / AL, Math.max(innerHeight - (window.ENTETE_PAGE || ENTETE) - RANGEE, 340) * d / AH), ent = Math.floor(brut), net = ent >= 1 && ent / brut > .93, S = net ? ent : brut; return { W, S, net, OX: Math.max(0, Math.floor((W - AL * S) / 2)), HH: Math.round(AH * S) }; }
// une vue = un canvas, un décor au crayon, des pixels, des textes, ses messages ; ligne.js en ajoute une seconde
const PLANS = [{ cv, g, croquis, pixels, textes, messages: Q, duree: DUREE, debut: DEBUT, t: DEBUT, visible: true }]; let actif = 0;
function dessine(t, p = PLANS[0]) {
  const { W, S, net, OX, HH } = cadrage(p.cv), c = p.cv; g = p.g;
  if (c.width !== W || c.height !== HH) { c.width = W; c.height = HH; c.style.height = HH / devicePixelRatio + 'px'; }
  const cle = [W, HH, S, p.etat ? p.etat(t) : ''].join(';'); if (cle !== p.cle) { p.cle = cle; const f = p.fond = document.createElement('canvas'); f.width = W; f.height = HH; ctx = f.getContext('2d'); ctx.setTransform(S / 2, 0, 0, S / 2, OX, 0); p.croquis(t); }
  ctx = g; p.pixels(t); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, HH); g.drawImage(p.fond, 0, 0);
  if (net) { g.imageSmoothingEnabled = false; g.drawImage(tampon, OX, 0, AL * S, HH); }
  else { const n = Math.ceil(S); if (!dessine.g || dessine.g.width !== AL * n) { dessine.g = document.createElement('canvas'); dessine.g.width = AL * n; dessine.g.height = AH * n; } const q = dessine.g.getContext('2d'); q.imageSmoothingEnabled = false; q.clearRect(0, 0, AL * n, AH * n); q.drawImage(tampon, 0, 0, AL * n, AH * n); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(dessine.g, OX, 0, AL * S, HH); }
  g.setTransform(S / 2, 0, 0, S / 2, OX, 0); zones = []; p.textes(t); p.zones = zones;
}
function compteurs(L) { const x = L.some(([n]) => n > 9) ? 1190 : 1168; L.forEach(([n, l, c], i) => { const y = 612 + i * 56; ecrit(String(n), 1132, y, 42, c); ecrit(n < 2 ? l.replace('messages reçus', 'message reçu').replace('réponses', 'réponse') : l, x - 6, y - 3, 20.5); trait([[1126, y + 10], [1340, y + 8]], .4, 1.2, 40 + i, 3); }); }
function textes(t) {
  // repères, dans les vides de la composition
  dateVue('Mercredi 18 novembre 2026', 20, 652); ecrit(heure(t), 16, 716, 58);
  ecrit(enPanne(t) ? t < PERTURBE + .1 ? 'RER B : trafic interrompu' : 'RER B : trafic très perturbé' : t >= RETOUR ? 'RER B : trafic rétabli' : 'RER B : aucun incident signalé', 16, 752, 27, enPanne(t) ? ROUGE : VERT);
  ecrit('Salle de contrôle', 880, 58, 30); trait([[878, 66], [1062, 64]], .5, 1.4, 9);
  const etiq = (x, y, z, nom, sous, c, dx, dy) => { const [a, b] = Sp(x, y, z); trait([[a, b], [dx, dy + 11]], .5, 1.3, x * 11, 2); ecrit(sous, dx, dy + 2, 17, ENCRE, 'center'); ecrit(nom, dx, dy - 20, 25, c, 'center'); };
  etiq(3, 2.95, 1.55, 'Agent IA', 'écrit la réponse', BLEU, 1190, 48); etiq(6.15, 2.95, 1.75, 'Routine', t >= APPRIS ? 'sans IA' : 'pas encore créée', VERT, 1328, 118);
  const agent = Sp(3.3, 1.7, 1.4), rout = Sp(5.7, 1.7, 1.4), annonce = Gp(20, 8, -1); avion(agent, annonce, (t - CONNUE) / 1.8, ROUGE); avion(agent, annonce, (t - RETOUR - .4) / 1.8, VERT);
  for (const q of Q) { const d = t - q.t; if (d < 0 || d > delai(q) + lire(q)) continue; const tel = Gp(q.x, q.y, QZ + 1.9), dest = q.par === 'ia' ? agent : rout, c = q.par === 'ia' ? BLEU : VERT, D = delai(q);
    avion(tel, dest, d / 1.3, '#' + q.T.a.haut.toString(16).padStart(6, '0')); avion(dest, tel, d - D + 1, c);
    if (d < D) bulle(tel[0], tel[1], '', q.q, ENCRE, doux(d / .3), q.nom, 300); else bulle(tel[0], tel[1], q.par === 'ia' ? 'Agent IA' : 'Routine', q.r, c, Math.min(doux((d - D) / .3), doux((D + lire(q) - d) / .3)), q.nom, 440); }
  if (t > APPRIS - 1.5 && t < APPRIS + 6) { g.save(); g.globalAlpha = Math.min(doux((t - APPRIS + 1.5) / .4), doux((APPRIS + 6 - t) / .4)); // sous la salle, pour ne rien cacher
    ecrit('« Ça roule de X à Y ? », au fil des jours :', 985, 512, 20, VERT, 'center'); ecrit('repérée après 3 réponses semblables,', 985, 536, 20, VERT, 'center'); ecrit('activée après 5 justes d’affilée.', 985, 560, 20, VERT, 'center'); g.restore(); }
  const e = etatSalle(t); compteurs([[Q.filter(q => t >= q.t).length, 'messages reçus', ENCRE], [e.faitIA, 'réponses de l’agent IA', BLEU], [e.faitR, 'réponses sans IA', VERT]]);
}

// ---------- page ----------
const fil = document.getElementById('fil'); let montres = '';
function liste() { const p = PLANS[actif], M = p.messages.filter(q => p.t >= q.t + delai(q)), cle = actif + ':' + M.length; if (cle === montres || (montres[0] === cle[0] && fil.querySelector('[open]'))) return; montres = cle; fil.textContent = ''; // un message ouvert n'est jamais refermé sous les yeux du lecteur
  if (!M.length) { const e = document.createElement('p'); e.textContent = 'Aucun message traité pour l’instant.'; fil.append(e); }
  M.forEach(q => { const d = document.createElement('details'), s = document.createElement('summary'), a = document.createElement('p'), b = document.createElement('p'); s.textContent = `${q.nom}${q.lieu ? ', ' + q.lieu : ''} : ${q.q}  ·  ${q.par === 'ia' ? 'agent IA' : 'routine, sans IA'}`; a.textContent = 'Réponse : ' + q.r; b.textContent = 'Derrière : ' + q.der; d.append(s, a, b); fil.append(d); }); }
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches; let pause = calme, avant = performance.now(), aLEcran = true; if (pause) PLANS[0].t = 38;
const bp = document.getElementById('pause'), maj = () => bp.textContent = pause ? 'Lire' : 'Pause';

// les coulisses d'un message : un petit panneau à côté de sa bulle ; la scène attend, puis repart à la fermeture
const el = (n, c, s) => { const e = document.createElement(n); if (c) e.className = c; if (s) e.textContent = s; return e; };
{ const st = el('style'); st.textContent = `
.coulisses{position:absolute;z-index:3;box-sizing:border-box;width:320px;max-width:calc(100% - 16px);padding:14px 18px 16px;background:#fff;border:1.8px solid #000;border-radius:14px 5px 16px 6px/6px 15px 5px 13px;color:#000;font:15px/1.45 system-ui,Arial,sans-serif;overflow:auto;overscroll-behavior:contain}
.coulisses p{margin:8px 0 0;color:#000}.coulisses .qui{margin:0 36px 0 0;font-weight:800}.coulisses .sorte{display:inline-block;padding:1px 9px;font-weight:800;background:#FFD93B;border-radius:3px 8px 4px 9px}
.coulisses code{font:600 14px ui-monospace,Menlo,Consolas,monospace}.coulisses .note{font-size:13px;color:#66615A}
.coulisses .fermer{position:absolute;top:2px;right:2px;width:44px;min-height:44px;padding:0;background:none;border:0;font:700 22px/1 system-ui,Arial,sans-serif;color:#000;text-decoration:none;cursor:pointer}
.coulisses .fermer:focus-visible{outline:2px solid #24639B;outline-offset:-4px}`; document.head.append(st); }
let coulisse = null, reprend = false;
function ferme(relance = true) { if (!coulisse) return; coulisse.remove(); coulisse = null; if (relance && reprend) { pause = false; maj(); } }
function ouvre(p, q, z) {
  const deja = !!coulisse; if (!deja) reprend = !pause; ferme(false); pause = true; maj(); const ia = q.par === 'ia', n = coulisse = el('div', 'coulisses'); n.setAttribute('role', 'dialog'); n.setAttribute('aria-label', 'Les coulisses du message de ' + q.nom);
  const x = el('button', 'fermer', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Fermer'); x.onclick = () => ferme();
  const s = el('p'); s.append(el('span', 'sorte', ia ? 'Avec IA' : 'Sans IA'), ia ? ' L’agent IA répond.' : ' La routine répond seule.'); const o = el('p'); if (q.outil) o.append(q.outil.includes(',') ? 'Outils : ' : 'Outil : ', el('code', '', q.outil)); else o.textContent = 'Outil : aucun, c’est une animation.';
  n.append(x, el('p', 'qui', `${q.nom}${q.lieu ? ', ' + q.lieu : ''} : ${q.q}`), s, o, el('p', '', q.der), el('p', 'note', p.note)); const hote = p.cv.closest('.vues') || p.cv.parentElement; hote.append(n);
  // à droite de la bulle, sinon à gauche, sinon au bord ; toujours entier dans la scène
  const { S, OX } = cadrage(p.cv), k = S / 2 / devicePixelRatio, H = hote.getBoundingClientRect(), C = p.cv.getBoundingClientRect(), X = v => C.left - H.left + OX / devicePixelRatio + v * k, haut = C.top - H.top, w = n.offsetWidth; n.style.maxHeight = C.height - 12 + 'px';
  const d = X(z.x + z.w) + 16, ga = X(z.x) - 16 - w; n.style.left = (d + w < H.width - 6 ? d : ga > 6 ? ga : Math.max(8, H.width - w - 8)) + 'px'; n.style.top = haut + borne(z.y * k, 6, Math.max(6, C.height - n.offsetHeight - 6)) + 'px'; x.focus({ preventScroll: true });
}
addEventListener('keydown', e => { if (e.key === 'Escape') ferme(); });
PLANS[0].note = 'Scène scénarisée : l’agent n’est pas branché en direct.';
const bulleSous = (p, e) => { const { S, OX } = cadrage(p.cv), r = p.cv.getBoundingClientRect(), x = ((e.clientX - r.left) * devicePixelRatio - OX) / S * 2, y = (e.clientY - r.top) * devicePixelRatio / S * 2; return (p.zones || []).find(z => z.nom && x >= z.x - 6 && x <= z.x + z.w + 8 && y >= z.y - 10 && y <= z.y + z.h + 4); };
const clic = p => e => { const z = bulleSous(p, e); if (z) ouvre(p, p.messages.find(q => q.nom === z.nom), z); else ferme(); };
const survol = p => { p.cv.style.cursor = 'default'; p.cv.addEventListener('pointermove', e => { p.cv.style.cursor = bulleSous(p, e) ? 'pointer' : 'default'; }); };
cv.onclick = clic(PLANS[0]); survol(PLANS[0]);
bp.onclick = () => { const etait = pause; ferme(false); pause = !etait; maj(); }; document.getElementById('debut').onclick = () => { ferme(false); PLANS[actif].t = PLANS[actif].debut; pause = false; maj(); };
// chaque vue a son horloge ; seule celle qu'on regarde avance, et rien ne tourne quand la scène est hors de l'écran
if ('IntersectionObserver' in window) new IntersectionObserver(l => { aLEcran = l.at(-1).intersectionRatio > .12; }, { threshold: [0, .12, .3] }).observe(cv.parentElement);
let taille = '';
function boucle(now) { requestAnimationFrame(boucle); const dt = Math.max(0, Math.min(.1, (now - avant) / 1000)); avant = now; if (!aLEcran || glissades.has(document.documentElement)) return; /* la scène attend pendant que la page glisse */ const A = PLANS[actif]; if (!pause) A.t = (A.t + dt) % A.duree;
  const T = [cv.clientWidth, innerHeight, devicePixelRatio, window.ENTETE_PAGE, RANGEE].join(); if (T !== taille) { taille = T; PLANS.forEach(p => { p.vu = -1; p.places = null; }); ferme(); }
  PLANS.forEach(p => { if (p.visible && p.vu !== p.t) { p.vu = p.t; dessine(p.t, p); } }); liste(); }
maj(); requestAnimationFrame(boucle); document.fonts?.ready.then(() => PLANS.forEach(p => { p.vu = -1; p.places = null; }));
window.voir = x => { pause = true; PLANS.forEach(p => p.t = x); maj(); };
