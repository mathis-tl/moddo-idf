// La salle de contrôle, vue de plus près (échelle double de la gare).
const SX = 8.8, SY = 7.2, SH = 2.9;
const POSTES = { ia: { x: 1.75, chaise: [3, 2.95] }, routine: { x: 5, chaise: [6.15, 2.95] } };
const OBS_SALLE = [[0, 0, 1, .95], [0, 1.05, .75, 3.3], [1.6, 1.4, 4.4, 2.5], [2.55, 2.5, 3.45, 3.45], [4.85, 1.4, 7.4, 2.5], [5.7, 2.5, 6.6, 3.45], [0, 3.75, 1.05, 6.1], [1.6, 4.3, 2.4, 5.45], [5.1, 4.7, 6.7, 6.2], [0, 6.3, .8, 7.2], [7.9, 6.3, 8.8, 7.2], [1.6, 0, 6.9, .45], [8.3, 3.4, 8.8, 4.8]];
const bois = (c, l = .3, L = 1.7) => (x, y) => { const j = Math.floor(y / l), u = x / L + alea(j) * 3, i = Math.floor(u); if (y / l - j < .17 || u - i < .05) return ton(c, .84); const r = alea(i * 9.1 + j * 4.7), g = bruit2(x * 3 + j * 7, y * 22); return ton(c, (r > .7 ? 1.07 : r > .3 ? 1 : .94) * (g > .86 ? .93 : 1)); };

function ecranBureau(v, x, y, z, w, h) { // pied, cadre fin, dalle allumée à part
  v.boite(x + w / 2 - .16, y - .05, z, .32, .22, .03, 0x3A414C, { ombre: 0 }); v.boite(x + w / 2 - .04, y - .02, z, .08, .06, .2, 0x3A414C, { ombre: 0 });
  v.boite(x, y - .03, z + .14, w, .07, h, 0x262B34, { haut: 0x4A5260 });
}
function plante(v, x, y, t, c = 0x4F9152, pot = 0xCF7B52) { v.cyl(x, y, 0, .2 * t, .38 * t, pot, { haut: 0x5A4030 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = (.12 + (i % 3) * .11) * t, h = (.75 + (i % 4) * .2) * t; v.os([x, y, .36 * t], [x + Math.cos(a) * r, y + Math.sin(a) * r, h], .025, 0x4B7C46); v.boule(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3, h, .15 * t, i % 3 ? c : ton(c, 1.18), { ecrase: .75 }); } }
function chaise(v, x, y, c) { for (let i = 0; i < 5; i++) { const a = i * 1.257 + .3; v.os([x, y, .1], [x + Math.cos(a) * .3, y + Math.sin(a) * .3, .06], .035, 0x33363F); } v.os([x, y, .08], [x, y, .4], .04, 0x5C6470); v.cyl(x, y, .38, .29, .09, c); }

function decorSalle(v) {
  // sol, socle
  v.dessus(0, 0, 0, SX, SY, bois(0xD2A06A)); v.gauche(0, SY, -.55, SX, .55, (x, z) => z > -.12 ? 0xE9DEC9 : bruitDoux(x * 2, z * 6) > .5 ? 0xB99C7C : 0xAE9172); v.droite(SX, 0, -.55, SY, .55, (y, z) => z > -.12 ? 0xE9DEC9 : bruitDoux(y * 2, z * 6) > .5 ? 0xB99C7C : 0xAE9172);
  // murs : papier peint fin en haut, lambris en bas
  const mur = (u, z, c) => z < .16 ? 0xF4EDDF : z < .95 ? (z > .87 ? 0xF4EDDF : (u % .55) < .07 ? 0xD9D3C2 : 0xE7E1D1) : z > SH - .14 ? 0xF4EDDF : (Math.floor(u / .22) % 2 ? c : ton(c, 1.07));
  const porte = [7.35, 8.35];
  v.gauche(0, 0, 0, SX, SH, (x, z) => x > porte[0] && x < porte[1] && z < 2.15 ? -1 : x > porte[0] - .1 && x < porte[1] + .1 && z < 2.25 ? 0xF4EDDF : mur(x, z, 0x8EBBB3), .98);
  v.droite(0, 0, 0, SY, SH, (y, z) => mur(y, z, 0x8EBBB3), .84);
  v.dessus(-.16, -.16, SH, SX + .16, .16, 0x5E857F); v.dessus(-.16, -.16, SH, .16, SY + .16, 0x5E857F); v.gauche(-.16, SY, 0, .16, SH, 0x6E9790); v.droite(SX, -.16, 0, .16, SH, 0x4E736D, 1);
  // couloir derrière la porte
  v.gauche(porte[0], -.4, 0, 1.02, 2.2, 0xEFD9A8, .9); v.dessus(porte[0], -.4, 0, 1, .4, 0xB98E60); v.droite(porte[0], -.4, 0, .4, 2.15, 0xD9BE8A, .9);
  v.boite(7.6, .02, 2.36, .5, .06, .2, 0x3BA06A, { gauche: (x, z) => z > 2.41 && z < 2.5 && x > 7.68 && x < 8.02 ? 0xF3FFF6 : 0x3BA06A, ombre: 0 });
  // fenêtres sur le parc
  for (const y0 of [1.35, 4.2]) { v.droite(.02, y0, 1.15, 1.5, 1.35, (y, z) => { const u = y - y0, q = z - 1.15; if (u < .09 || u > 1.41 || q < .09 || q > 1.26 || Math.abs(u - .75) < .045 || Math.abs(q - .85) < .035) return 0xFBF7EC; const c = .35 + bruitDoux(y * 2.3, 4) * .35; if (q < c) return bruit2(y * 10, z * 10) > .5 ? 0x7FB35F : 0x6CA152; return (u - q * .4 + 1) % .8 < .12 ? 0xE6F6FB : q > .95 ? 0x9BD2EA : 0xB9E2F0; }, 1); v.boite(0, y0 - .08, 1.05, .16, 1.66, .08, 0xFBF7EC);
    for (const s of [y0 - .28, y0 + 1.46]) v.droite(.1, s, .95, .34, 1.7, (y, z) => (Math.floor((y - s) * 12) % 2) ? 0xDD7B62 : 0xE88F75, .98); v.boite(.04, y0 - .34, 2.65, .1, 2.2, .06, 0x8A5E3C, { ombre: 0 }); }
  // cadres et tableau de liège
  const cadre = (y, z, w, h, f) => v.droite(.03, y, z, w, h, (Y, Z) => { const u = (Y - y) / w, q = (Z - z) / h; return u < .1 || u > .9 || q < .08 || q > .92 ? 0x7A563C : f(u, q); }, .98);
  cadre(3.35, 1.3, .55, .75, (u, q) => q < .4 ? 0x3E7CB1 : (u - .5) ** 2 + (q - .62) ** 2 < .035 ? 0xF7D25C : 0xF4B58B);
  cadre(6.25, 1.25, .75, 1, (u, q) => bruit2(u * 5, q * 5) > .45 && (u * 5 % 1) > .2 && (q * 5 % 1) > .2 ? choix([0xFFF3B0, 0xF7B7C2, 0xBFE3F2, 0xFFFFFF], bruit2(u * 5, q * 5 + 7)) : 0xC99A63);
  // grand mur d'écrans et console basse
  v.boite(1.55, 0, 1.05, 5.4, .09, 1.6, 0x2A2F39, { haut: 0x4A5260 });
  v.boite(1.7, 0, 0, 5.1, .42, .62, 0xB9824F, { gauche: (x, z) => (x - 1.7) % 1.02 < .05 || z < .08 || z > .55 ? 0x9C6B3E : Math.abs((x - 1.7) % 1.02 - .85) < .05 && z > .25 && z < .4 ? 0xF0D9A8 : 0xC48E59 });
  for (let i = 0; i < 9; i++) v.boite(1.9 + i * .11, .1, .62, .09, .24, .22 + alea(i) * .12, choix(HAUT, alea(i + 4)), { ombre: 0 });
  v.boule(3.6, .22, .74, .13, 0x5EA0C4); v.cyl(4.6, .22, .62, .09, .2, 0xF4EDDF, { ombre: 0 }); v.boule(4.6, .22, .95, .16, 0x63A65A); v.boite(5.5, .1, .62, .7, .25, .16, 0x3A414C, { ombre: 0 });
  // baie serveur
  v.boite(.08, .08, 0, .85, .8, 2.15, 0x333A46, { haut: 0x4A5260, gauche: (x, z) => x < .15 || x > .86 || z < .1 || z > 2.05 ? 0x333A46 : (z % .19) < .045 ? 0x1F242C : 0x454D5B, droite: (y, z) => (z * 5 | 0) % 2 && y > .2 && y < .75 ? 0x2B313B : 0x3B4350 });
  // coin café
  v.boite(.02, 1.1, 0, .66, 2.15, .86, 0xE9DFCB, { haut: 0xB9824F, droite: (y, z) => z < .1 ? 0x8C8375 : (y - 1.1) % .72 < .05 ? 0xC9BEA8 : Math.abs((y - 1.1) % .72 - .6) < .05 && z > .45 && z < .65 ? 0x8A5E3C : 0xF1E8D6 });
  v.boite(.12, 1.25, .86, .42, .5, .52, 0xC9473C, { droite: (y, z) => z > 1.22 ? (y > 1.4 && y < 1.6 ? 0xFFE9A8 : 0xC9473C) : y > 1.33 && y < 1.67 ? 0x2B2A2C : 0xC9473C }); v.cyl(.5, 1.5, .87, .06, .1, 0xFFFFFF, { ombre: 0 });
  for (let i = 0; i < 4; i++) v.cyl(.25 + (i % 2) * .2, 2 + i * .16, .86, .06, .11, choix([0x3E7CB1, 0xF0BE36, 0xD9574A, 0xF7F3EA], i / 4), { ombre: 0 }); v.boite(.1, 2.75, .86, .42, .34, .26, 0xC3C9CC, { ombre: 0 }); v.cyl(.34, 2.92, 1.12, .12, .14, 0xE5A63A, { ombre: 0 });
  // tapis
  const tapis = (x, y) => { const a = Math.min(x - 1.4, 7.7 - x), b = Math.min(y - 2.2, 4 - y), m = Math.min(a, b); return m < .09 ? 0xF1E3C8 : m < .2 ? 0xB8503F : m < .28 ? 0xF1E3C8 : ((x * 2.2 + 50) % 1 > .5) === ((y * 2.2) % 1 > .5) ? 0xC9604E : 0xD06A57; };
  v.dessus(1.4, 2.2, .012, 6.3, 1.8, tapis); { const r = 1.45; v.dessus(.6, 3.7, .012, 3, 2.5, (x, y) => { const d = Math.hypot((x - 1.95) / 1.2, y - 4.9); return d > 1.2 ? -1 : d > 1.1 ? 0xF1E3C8 : (d * 5 | 0) % 2 ? 0x6E9AA8 : 0x83AFBB; }); }
  // bureaux et écrans (les dalles sont peintes à chaque image)
  for (const [cle, w] of [['ia', 2.6], ['routine', 2.35]]) { const X = POSTES[cle].x;
    for (const u of [.02, w - .1]) v.boite(X + u, 1.5, 0, .08, .9, .7, 0x6B4A32); v.boite(X, 1.45, .7, w, 1, .07, 0xC48E59, { haut: bois(0xD09A62, .5, 3) }); v.boite(X + w - .62, 1.6, .1, .5, .75, .58, 0xEDE5D4, { gauche: (x, z) => z % .2 < .035 ? 0xC9BEA8 : 0xEDE5D4 });
    v.boite(X + w / 2 - .32, 2.02, .77, .64, .22, .03, 0xE9EEF2, { ombre: 0, haut: (x, y) => (x * 16 | 0) % 2 && (y * 16 | 0) % 2 ? 0xB9C2CB : 0xE9EEF2 }); v.boite(X + w / 2 + .42, 2.08, .77, .1, .14, .04, 0x3A414C, { ombre: 0 }); }
  for (const [x, w, h] of ECRANS.map(e => [e.x, e.w, e.h])) ecranBureau(v, x, 1.62, .77, w, h);
  v.cyl(2, 2.15, .77, .06, .12, 0xF0BE36, { ombre: 0 }); v.boite(3.95, 2, .77, .28, .34, .03, 0xFFFDF5, { ombre: 0 }); v.boite(4, 2.04, .8, .24, .3, .015, 0xBFE3F2, { ombre: 0 }); v.cyl(7.05, 2.15, .77, .08, .1, 0xCF7B52, { ombre: 0 }); v.boule(7.05, 2.15, .95, .1, 0x63A65A);
  v.os([1.95, 1.6, .78], [1.9, 1.6, 1.15], .025, 0x3A414C); v.os([1.9, 1.6, 1.15], [2, 1.85, 1.3], .025, 0x3A414C); v.boule(2.02, 1.9, 1.26, .09, 0xF0BE36);
  chaise(v, ...POSTES.ia.chaise, 0x3E5F86); chaise(v, ...POSTES.routine.chaise, 0x3C8D66);
  // salon : canapé, coussins, plaid, lampe, table basse
  v.boite(.05, 3.85, .08, .95, 2.15, .34, 0x4F74A3); v.boite(.05, 3.85, .42, .28, 2.15, .48, 0x5C82B3); for (const y of [3.85, 5.76]) v.boite(.05, y, .42, .95, .24, .22, 0x5C82B3);
  for (const y of [4.11, 4.94]) v.boite(.33, y, .42, .64, .8, .1, 0x6A91C2, { ombre: 0 }); v.boite(.34, 4.14, .5, .16, .42, .38, 0xF0BE36, { ombre: 0 }); v.boite(.34, 5.3, .5, .16, .4, .36, 0xDD7B62, { ombre: 0 });
  v.dessus(1.02, 5.25, .43, .01, .4, 0xF1E3C8); v.droite(1.01, 5.2, .14, .45, .3, (y, z) => (z * 16 | 0) % 2 ? 0xF1E3C8 : 0xC9604E);
  v.cyl(.35, 6.45, 0, .17, .05, 0x3A414C); v.os([.35, 6.45, 0], [.35, 6.45, 1.5], .03, 0x3A414C); v.cyl(.35, 6.45, 1.4, .24, .34, 0xFBE3A6, { haut: 0xFFF6D6 });
  v.boite(1.65, 4.4, .3, .7, 1, .07, 0xB9824F); for (const [x, y] of [[1.7, 4.45], [2.22, 4.45], [1.7, 5.27], [2.22, 5.27]]) v.boite(x, y, 0, .07, .07, .3, 0x6B4A32); v.boite(1.8, 4.55, .37, .3, .24, .04, 0xD9574A, { ombre: 0 }); v.boite(1.83, 4.56, .41, .28, .22, .03, 0xF4EDDF, { ombre: 0 }); v.cyl(2, 5.1, .37, .07, .11, 0xF7F3EA, { ombre: 0 });
  // table ronde de réunion
  v.cyl(5.9, 5.45, 0, .32, .05, 0x3A414C); v.cyl(5.9, 5.45, .05, .06, .62, 0x5C6470); v.cyl(5.9, 5.45, .68, .68, .07, 0xD9A56E); v.boite(5.6, 5.3, .75, .42, .3, .025, 0xC3C9CC, { ombre: 0 }); v.gauche(5.6, 5.3, .77, .42, .28, (x, z) => x < 5.63 || x > 5.99 || z < .8 || z > 1.02 ? 0x8D979C : 0x9FD6EE, 1); v.boite(6.15, 5.5, .75, .24, .3, .012, 0xFFFDF5, { ombre: 0 }); v.cyl(5.95, 5.85, .75, .055, .1, 0xD9574A, { ombre: 0 });
  for (const [x, y] of [[5.9, 6.35], [6.8, 5.3]]) { v.cyl(x, y, 0, .18, .04, 0x3A414C); v.cyl(x, y, .04, .04, .4, 0x5C6470); v.cyl(x, y, .42, .25, .08, 0xF0BE36); }
  // plantes, fontaine, corbeille, cartons
  plante(v, 8.3, 6.7, 1.25); plante(v, .45, 6.9, .75, 0x63A65A, 0x5E8CA8); plante(v, 8.45, .4, .85, 0x63A65A, 0xF4EDDF);
  v.boite(8.35, 3.5, 0, .4, .5, .95, 0xEDF1F2, { gauche: (x, z) => z > .5 && z < .8 ? 0xB9C2CB : 0xEDF1F2 }); v.cyl(8.55, 3.75, .95, .19, .45, 0x9FD6EE);
  v.cyl(4.68, 1.95, 0, .15, .36, 0x55606E, { haut: 0xF4EDDF }); v.boite(8.3, 4.15, 0, .45, .55, .4, 0xC99A63, { haut: (x, y) => Math.abs(y - 4.42) < .05 ? 0xE6CFA0 : 0xC99A63 });
}
const ECRANS = [{ p: 'ia', x: 1.95, w: .82, h: .5, n: 'fil' }, { p: 'ia', x: 2.8, w: .98, h: .58, n: 'rep' }, { p: 'ia', x: 3.81, w: .5, h: .5, n: 'courbe' }, { p: 'routine', x: 5.2, w: .95, h: .58, n: 'code' }, { p: 'routine', x: 6.2, w: .82, h: .5, n: 'tests' }];

// contenu vivant des écrans ; e = { t, panne, ia, routine, nee, recu, faitIA, faitR }
function ecransVivants(v, e) {
  const { t } = e, cli = Math.floor(t * 2) % 2;
  for (const s of ECRANS) { const W = Math.round((s.w - .08) * 16), H = Math.round((s.h - .08) * 20), actif = s.p === 'ia' ? e.ia : e.routine;
    v.gauche(s.x + .04, 1.672, .95, s.w - .08, s.h - .08, (x, z) => { const i = Math.floor((x - s.x - .04) * 16), j = H - 1 - Math.floor((z - .95) * 20);
      if (s.p === 'routine' && !e.nee) return j === H - 2 && i > 1 && i < 4 && cli ? 0x7F93A8 : 0x1B2430;
      if (s.n === 'fil') { if (j < 2) return 0x3E7CB1; const l = Math.floor((j - 2 + (actif ? Math.floor(t * 5) : 0)) / 3), k = (j - 2 + (actif ? Math.floor(t * 5) : 0)) % 3, g = l % 2; if (k === 2) return 0xEAF3FA; return g ? (i > 3 && i < W - 1 ? 0x7FB4DE : 0xEAF3FA) : i > 0 && i < 4 + bruit2(l, 1) * 6 ? 0xBAC6D0 : 0xEAF3FA; }
      if (s.n === 'rep') { if (j < 2) return i > W - 4 ? 0xE0695A : 0x25476B; if (!actif) return j === 4 && i > 1 && i < 4 && cli ? 0x7FB4DE : (j % 2 === 0 && j > 3 && i > 1 && i < 3 + bruit2(j, 8) * 9) ? 0x36587A : 0x17273A; const n = Math.floor((t * 26) % 60), l = (j - 3) >> 1; return j > 2 && j % 2 && i > 1 && i < W - 2 - (l % 3) * 2 && l * 11 + i < n ? 0xBFE3FF : 0x1D3550; }
      if (s.n === 'courbe') { const h = 3 + Math.sin((i + t * 3) * .9) * 1.6 + (e.panne ? 2 : 0); return H - j < h + 1 ? (e.panne ? 0xE88B4A : 0x57B98A) : j % 3 === 0 ? 0x24384A : 0x172735; }
      if (s.n === 'code') { const l = j + (actif ? Math.floor(t * 9) : 0), d = [1, 3, 5, 3][l % 4], f = d + 2 + bruit2(l, 3) * 8; return j % 2 === 0 && i >= d && i < f ? [0x7BE0A6, 0xF3D27A, 0x8CC8F5][l % 3] : 0x12291F; }
      const l = Math.floor(j / 2); return j % 2 === 0 ? 0x17352A : i === 1 ? 0x57E39A : i > 2 && i < 5 + bruit2(l, 6) * 6 ? 0xA7D9BF : 0x17352A;
    }, 1); }
  // mur d'écrans : plan de ligne, trains, messages
  const n = 5, X0 = 1.68, L = 82, H = 27, seg = [30, 47];
  v.gauche(X0, .095, 1.17, L / 16, H / 20, (x, z) => { const i = Math.floor((x - X0) * 16), j = H - 1 - Math.floor((z - 1.17) * 20);
    if (i === 55) return 0x2A2F39; // jointure entre deux dalles
    if (i < 55) {
      if (j < 7) { return 0x1B3A5C; }
      const g = i > 5 && i < 50, arr = (i - 6) % 8, y = 13;
      if (g && arr < 3 && Math.abs(j - y) < 2) return e.panne && i > seg[0] && i < seg[1] ? 0xFFD0C6 : arr === 1 && j === y ? 0x1B3A5C : 0xFFFFFF;
      for (let q = 0; q < 3; q++) { const p = e.panne ? [12, 25, 48][q] : 6 + (e.t * 4 + q * 15) % 44; if (Math.abs(i - p) < 2.5 && j > y + 2 && j < y + 6) return 0xF9D65C; }
      if (g && Math.abs(j - y) < 1) return e.panne && i > seg[0] && i < seg[1] ? (cli ? 0xFF6B57 : 0x8E3A34) : 0x6AA9E0;
      if (j > 21 && j < 25 && i > 3 && i < 50) return i < 3 + 47 * ((t % 8) / 8) ? 0x3C6B95 : 0x1A2F45; return (i + j) % 8 === 0 ? 0x1A2F45 : 0x14263A;
    }
    const u = i - 57; if (j < 7) { return 0x1B3A5C; }
    const l = Math.floor((j - 8) / 4), k = (j - 8) % 4; if (j < 8 || k > 1 || l > 4) return 0x14263A; if (l < e.recu) { const f = l < e.faitIA + e.faitR; return u < 3 ? (f ? 0x6FE0A2 : cli ? 0xF9D65C : 0x8A7A3A) : u < 8 + bruit2(l, 2) * 14 ? 0x9DB7CE : 0x14263A; } return u < 3 ? 0x24384A : u < 18 ? 0x1A2F45 : 0x14263A;
  }, 1);
  const T = (s, i, c) => v.texte(s, X0 + i / 16, .1, 1.17 + H / 20 - .06, c); T('RER B', 3, 0xFFFFFF); T(e.panne ? 'STOP' : 'OK', 30, e.panne ? (cli ? 0xFF9A88 : 0xE0604F) : 0x6FE0A2); T('MSG', 58, 0xFFFFFF); T(String(e.recu), 74, 0xF9D65C);
  // voyants de la baie, vapeur du café
  for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) { const on = bruit2(i * 3 + k, Math.floor(t * (3 + k)) + i) > .4, [X, Y] = v.ecran(.24 + k * .12, .885, .22 + i * .2); if (on) v.pt(Math.round(X), Math.round(Y), v.P(.24 + k * .12, .9, .3 + i * .2) + .2, k === 2 && e.panne ? 0xFFB04A : 0x6FE0A2); }
  for (let i = 0; i < 4; i++) { const u = (t * .45 + i / 4) % 1, [X, Y] = v.ecran(.5 + Math.sin(u * 7 + i) * .05, 1.5, 1.05 + u * .55); if (u < .85) v.pt(Math.round(X), Math.round(Y), 40, u > .5 ? 0xCFDCD8 : 0xFFFFFF); }
}
function chat(v, t) { const r = Math.sin(t * 1.6) * .012, O = 0xE08A3C, y = 4.72; v.boule(.62, y, .62 + r, .17, O, { ecrase: .72 }); v.boule(.66, y + .16, .6 + r, .15, O, { ecrase: .72 }); v.boule(.74, y - .15, .64, .115, O); for (const d of [-.06, .06]) v.boule(.74 + d, y - .15 - d * .3, .77, .035, 0xC4702A);
  for (let i = 0; i < 6; i++) v.boule(.8 + i * .03, y + .28 - i * .06, .56 + (i > 3 ? Math.max(0, Math.sin(t * .9)) * .06 : 0), .045, i > 3 ? 0xF7E3C8 : O); }
