// La gare inventée « Cité des Tilleuls » : deux quais en contrebas, un bâtiment à cheval sur les voies, un parc derrière.
// Inspirée d'une vraie gare de tranchée au bord d'un parc ; tout est redessiné.
const QZ = -3.2, VZ = -4.1, SOCLE = -5, LONG = 34; // niveaux du quai, des voies et du dessous
const ABRIS = [[13.4, 7.05], [19.4, 7.05], [27, 7.05]];
const SIEGES = []; // [x, y, cap, quai]
for (const x of [14.1, 14.75, 15.4, 20.1, 20.75, 21.4, 27.7, 28.35, 29]) SIEGES.push([x, 7.45, 2, 'A']);
for (const x of [14.4, 15.1, 15.8, 23.4, 24.1, 24.8]) SIEGES.push([x, 17.55, 6, 'F']);
for (const x of [18.9, 19.6]) SIEGES.push([x, 16.95, 2, 'F']);
const OBST = { A: [[10.5, 7, 11.1, 7.45], [10.5, 8.2, 11.1, 8.4], [10.5, 9.2, 11.1, 9.45], [13.7, 7, 15.8, 7.75], [19.7, 7, 21.8, 7.75], [27.3, 7, 29.4, 7.75], [17.8, 7, 19.4, 7.7], [23.6, 7, 24.3, 7.6], [31.8, 7, 33, 7.8]],
  F: [[10.5, 15.4, 11.1, 15.65], [10.5, 16.5, 11.1, 16.7], [10.5, 17.6, 11.1, 18.4], [14, 17.2, 16.2, 18.1], [23, 17.2, 25.2, 18.1], [18.5, 16.6, 20, 17.6], [20.9, 17.2, 21.7, 18], [27.6, 17.3, 29.4, 18.1], [31.4, 17.2, 32.4, 18.2], [12.3, 17.6, 12.8, 18.1], [26.3, 17.7, 26.7, 18.1]] };

const brique = (u, z, w, h) => { const j = Math.floor(z / h), i = Math.floor(u / w + (j & 1) * .5); return [i, j]; };
const pierre = (u, z) => { const [i, j] = brique(u, z, 1.1, .5), r = alea(i * 7 + j * 31), jo = z / .5 - j < .2 ? .92 : 1; return ton(r > .75 ? 0xE9DDC4 : r > .3 ? 0xE3D6BA : 0xDACCAE, jo); };
const ocre = (u, z) => { if (z < QZ + .35) return 0x6B5140; const [i, j] = brique(u, z, .38, .2); return choix([0xC98A4E, 0xB97842, 0xD69A5C, 0xA96A3C, 0xC07F49], alea(i * 3.3 + j * 17)); };
const herbe = (x, y) => { const n = bruitDoux(x * .7, y * .7) + (bruit2(x * 8, y * 8) - .5) * .34; if (bruit2(x * 5, y * 5 + 90) > .985) return choix([0xF7E27A, 0xF5F1E6, 0xE88FA6], bruit2(x * 5, y * 5)); return n > .66 ? 0x9CC873 : n > .36 ? 0x87B763 : 0x74A656; };
const chemin = (x, y) => bruit2(x * 8, y * 8) > .82 ? 0xD3BC90 : bruitDoux(x * 2, y * 2) > .55 ? 0xE8D6AE : 0xE0CCA2;
const dalles = (c1, c2, t) => (x, y) => { const u = x / t, v = y / t, i = Math.floor(u), j = Math.floor(v); if (u - i < .13 / t || v - j < .13 / t) return ton(c2, .93); const r = alea(i * 5.1 + j * 23.7); return r > .8 ? ton(c1, 1.1) : r > .25 ? c1 : c2; };
const quai = bord => (x, y) => { const e = bord > 0 ? y - bord : -bord - y; if (e < .2) return 0xF4EFE4; if (e < .52) return bruit2(x * 4, y * 8) > .5 ? 0xF0BE36 : 0xDDA52A; return dalles(0xC9C3B8, 0xBDB6AA, 1)(x, y); };
const allee = (x, y) => { // allée du parc, courbe, plus une branche vers le bâtiment
  const c = 4.3 + Math.sin(x * .32) * 1.1; if (Math.abs(y - c) < .62) return true; return Math.abs(x - 12.4 - Math.sin(y) * .3) < .5 && y < c; };
const bassin = (x, y) => ((x - 24.5) / 3.1) ** 2 + ((y - 1.75) / 1.15) ** 2;

function arbre(v, x, y, t, c, g = 0) {
  v.os([x, y, 0], [x + .05, y, 1.7 * t], .17 * t, 0x7A563C); v.ombreurs.push([x, y, 2.6 * t, 1.25 * t]);
  const f = (a, b, z, r, k = 1) => v.boule(x + a * t, y + b * t, z * t, r * t, ton(c, k), { grain: .75 });
  if (g) { for (let i = 0; i < 6; i++) f(0, 0, 1 + i * .62, 1.05 - i * .16, .9 + i * .04); return; }
  f(0, 0, 2.6, 1.1); f(-.7, .35, 2.2, .75, .95); f(.7, -.35, 2.3, .8, .92); f(.45, .55, 2.05, .7); f(-.35, -.45, 3.2, .75, 1.05); f(.15, .1, 3.5, .7, 1.1);
}
function buisson(v, x, y, r, c = 0x5E9A52, z = 0) { v.boule(x, y, z + r * .6, r, c, { grain: .7 }); v.boule(x + r * .8, y - r * .1, z + r * .5, r * .75, ton(c, .94), { grain: .7 }); }
function banc(v, x, y, w, z = 0) { v.boite(x, y, z + .36, w, .42, .09, 0xB57C48, { ombre: 0 }); v.boite(x, y - .04, z + .55, w, .06, .35, 0xA66F3E, { ombre: 0 }); for (const u of [.1, w - .18]) v.boite(x + u, y + .06, z, .08, .3, .36, 0x3E4A48, { ombre: 0 }); }
function panneau(v, x, y, z, texte, w) { v.gauche(x, y, z, w, .82, (X, Z) => { if (X - x < .13 || x + w - X < .13 || Z - z < .1 || z + .82 - Z < .1) return 0xF5F2EA; return 0x24498C; }, 1); v.texte(texte, x + .42, y + .01, z + .62, 0xFFFFFF); }
function affiche(v, x, y, z, w, h, n) { v.gauche(x, y, z, w, h, (X, Z) => { const u = (X - x) / w, q = (Z - z) / h; if (u < .09 || u > .91 || q < .07 || q > .93) return 0x4A4744;
  if (n === 0) return (u - .5) ** 2 + (q - .6) ** 2 < .05 ? 0xF9D65C : q < .35 ? 0x2F7F79 : 0xF08B5B; if (n === 1) return q > .6 ? 0xF4EBDD : u > .3 && u < .7 && q > .2 ? 0xD9574A : 0x7FB4D8;
  return Math.floor((u + q) * 5) % 2 ? 0x8E6BB5 : 0xF2C6D3; }, .95); }
function lampe(v, x, y, z, h) { v.os([x, y, z], [x, y, z + h], .05, 0x36453F); v.boite(x - .2, y - .2, z + h, .4, .4, .14, 0x36453F, { ombre: 0 }); v.boite(x - .14, y - .14, z + h - .2, .28, .28, .2, 0xFFE9A8, { ombre: 0, net: 1 }); }

function decorGare(v) {
  // --- socle, coupe de terrain ---
  const terre = (u, z) => (bruit2(u * 4, z * 5) > .82 ? 0x8E7458 : bruitDoux(u, z * 2) > .5 ? 0xB89C7C : 0xAB8F70), coupe = (u, z) => z > QZ - .35 ? 0xB9B2A6 : z > QZ - .6 ? 0x9F978A : terre(u, z);
  v.dessus(9, 10, VZ, LONG - 9, 5, (x, y) => { const r = bruit2(x * 8, y * 8); const t = Math.abs(y - 12.5) < .25 ? .9 : 1; return ton(r > .85 ? 0xB8ABA0 : r > .55 ? 0x9C8F85 : r > .25 ? 0x897C73 : 0x766A62, t); });
  for (let x = 9.1; x < LONG - .2; x += .62) for (const y of [10.45, 12.95]) v.boite(x, y, VZ, .26, 1.7, .08, 0x77604D, { ombre: 0 });
  for (const y of [10.72, 11.83, 13.22, 14.33]) { v.boite(9, y, VZ + .08, LONG - 9, .1, .13, 0x8F7B6D, { haut: 0xDADDE2, ombre: 0, net: 1 }); }
  // quais
  v.dessus(9, 7, QZ, LONG - 9, 3, quai(-10)); v.gauche(9, 10, VZ, LONG - 9, QZ - VZ, (x, z) => z > QZ - .18 ? 0xEDE7DA : 0x8D857A, .7);
  v.dessus(9, 15, QZ, LONG - 9, 3.5, quai(15)); v.gauche(9, 18.5, SOCLE, LONG - 9, QZ - SOCLE, coupe);
  v.droite(LONG, 7, SOCLE, 3, QZ - SOCLE, coupe); v.droite(LONG, 10, SOCLE, 5, VZ - SOCLE, coupe); v.droite(LONG, 15, SOCLE, 3.5, QZ - SOCLE, coupe);
  // mur du fond : carrelage ocre, corniche, auvent en béton
  v.gauche(9, 7, QZ, LONG - 9, -QZ, (x, z) => z > -.35 ? 0xDDD5C4 : ocre(x, z)); v.ombreurs.push([9, 0, -5, LONG, 7, 0]);
  v.dessus(9, 6.55, .02, LONG - 9, .45, 0xE9E2D3); 
  v.boite(12.4, 7, -.62, 20, 1.15, .22, 0xE4DDCE, { haut: (x, y) => bruitDoux(x * 1.5, y * 3) > .62 ? 0xD6CDBB : 0xE4DDCE, gauche: 0xF2ECDF });
  for (let x = 13; x < 32; x += 3.1) v.gauche(x, 8.16, -.62, .3, .22, 0xFFE9A8, 1.05);
  // --- parc ---
  v.dessus(0, 0, 0, LONG, 6.55, (x, y) => { const b = bassin(x, y); if (b < 1) return b > .82 ? 0x6FB3C6 : bruitDoux(x * 2 + y * 2, y * 5) > .64 ? 0xBFE5EA : 0x8CCBD8; if (b < 1.28) return bruit2(x * 3, y * 3) > .4 ? 0xD8CFBF : 0xC2B8A6; return allee(x, y) ? chemin(x, y) : herbe(x, y); });
  v.droite(LONG, 0, SOCLE, 7, -SOCLE, (y, z) => z > -.3 ? 0x7DAE5A : z > -.75 ? 0x8A6B4C : bruit2(y * 4, z * 5) > .82 ? 0x8E7458 : bruitDoux(y, z * 2) > .5 ? 0xB79A79 : 0xA98B6B, .8);
  // grille le long de la tranchée
  for (let x = 9.2; x < LONG; x += .5) v.boite(x, 6.72, 0, .07, .07, .85, 0x2F6B62, { ombre: 0 });
  v.boite(9, 6.72, .78, LONG - 9, .07, .07, 0x2F6B62, { ombre: 0 }); v.boite(9, 6.72, .22, LONG - 9, .07, .06, 0x2F6B62, { ombre: 0 });
  const A = [0x5E9A4E, 0x74AC55, 0x4C8A52, 0x8DB552, 0xC9A544];
  [[10.6, .9, 1.05, 0], [14.6, .8, 1.25, 1], [17.4, 1.5, 1.1, 0], [19.8, .6, 1.2, 2, 1], [20.7, 2.4, .85, 1], [28.8, .8, 1.25, 0], [30.6, 2.2, 1, 3], [15.7, 2.6, .8, 3], [11, 2.7, .85, 2], [22.6, 5.7, .75, 4], [27.7, 3.2, .75, 4], [16.7, 5.9, .7, 1]].forEach(([x, y, t, c, g]) => arbre(v, x, y, t, A[c], g));
  [[13, 6.1, .38], [18.7, 6.2, .42], [20, 6.25, .36], [25.6, 6.2, .42], [29.6, 6.2, .4], [30.6, 6.25, .34], [21.2, .8, .4], [27.4, .7, .36], [9.7, 5.9, .35]].forEach(([x, y, r]) => buisson(v, x, y, r));
  banc(v, 18.2, 2.75, 1.5); banc(v, 25.6, 3.35, 1.5); banc(v, 13, 2.3, 1.4);
  lampe(v, 14.3, 5.9, 0, 2.4); lampe(v, 23.6, 4.6, 0, 2.4); lampe(v, 31, 3.6, 0, 2.4);
  v.dessus(28.9, 4.95, .03, 1.5, 1.1, (x, y) => (Math.floor(x * 4) + Math.floor(y * 4)) % 2 ? 0xF3ECE0 : 0xD9574A); v.boite(29.1, 5.1, .04, .35, .25, .22, 0xB98449, { ombre: 0 });
  // --- dalle de la rue, portail des voies, bâtiment ---
  const dalleRue = (x, y) => y > 20.3 ? (y < 20.5 ? 0xD9D3C6 : (Math.abs(y - 21.3) < .08 && x % 1.6 < .9 ? 0xEFEAE0 : bruit2(x * 8, y * 8) > .8 ? 0x8F8C88 : 0x868380)) : dalles(0xCFC8BA, 0xC4BCAD, .8)(x, y);
  v.dessus(0, 6.55, 0, 9, 15.7, dalleRue); v.dessus(0, 6.55, 0.005, 9, .35, 0xDAD3C4); v.gauche(0, 22.25, SOCLE, 9, -SOCLE, (u, z) => z > -.3 ? 0xB3ADA2 : terre(u, z));
  for (let i = 0; i < 5; i++) v.dessus(6.2, 20.6 + i * .34, .01, 1.7, .19, 0xF4F0E6); // passage piéton
  const porteQuai = (y, z) => (y > 7.7 && y < 9.5) || (y > 15.7 && y < 17.5) ? z < -.95 : false;
  v.droite(9, 7, SOCLE, 15.25, -SOCLE, (y, z) => {
    if (porteQuai(y, z) && z > QZ) return -1;
    if (y > 10.05 && y < 14.95 && z > VZ && z < -.85) return -1;
    if (y > 18.5) return z > -.3 ? 0xB3ADA2 : terre(y, z);
    if (z < QZ && (y < 10 || y > 15)) return 0x8D857A; if (z > -.35) return 0xE9E2D3;
    return y > 9.85 && y < 15.15 ? 0xCFC5B2 : ocre(y, z);
  }, .8);
  v.ombreurs.push([0, 7, -.9, 9, 22, 0]);
  // tunnel et couloirs, visibles par les ouvertures
  v.droite(3.6, 10, VZ, 5, 3.4, 0x1D1B22, 1); v.gauche(3.6, 10.02, VZ, 5.4, 3.4, (x, z) => ton(z % .8 < .1 ? 0x4A4550 : 0x575160, borne((x - 3) / 7, .2, .9))); v.dessus(3.6, 10, VZ, 5.4, 5, (x, y) => ton(0x6B625E, borne((x - 3) / 7, .15, .85)));
  for (const y of [10.72, 11.83, 13.22, 14.33]) v.boite(3.6, y, VZ + .08, 5.4, .1, .13, 0x4E4A50, { haut: 0x8D8F98, ombre: 0, net: 1 });
  for (const y of [7.7, 15.7]) {
    for (let i = 0; i < 7; i++) v.boite(8.4 - i * .32, y, QZ, .32, 1.8, .16 * (i + 1), 0xD8CDB8, { ombre: 0, droite: 0xBBAF9B }); v.dessus(8.72, y, QZ, .3, 1.8, 0xC9C3B8);
    v.droite(6.4, y, QZ, 1.8, 2.6, 0xF4E3B8, 1); v.gauche(6.4, y, QZ, 2.6, 2.6, 0xE9D6AC, .95);
    v.droite(9.03, y - .1, -.95, 2, .62, 0x24498C, 1); v.texte('RUE', 9.04, y + 1.62, -.4, 0xFFFFFF, -1);
  }
  const bx = .9, by = 7.7, bw = 7.3, bd = 8.8, bh = 5.7;
  const fenetre = (u, z, a, b, c, d) => { if (u < a || u > b || z < c || z > d) return 0; const m = .13; if (u < a + m || u > b - m || z < c + .1 || z > d - .1) return 0xF6F0E2; return Math.abs(u - (a + b) / 2) < .07 ? 0xF6F0E2 : z > d - .5 ? 0x9CC7DA : (u + z) % 1.3 < .3 ? 0x86B4CB : 0x5E8CA8; };
  // façade d'entrée (rue)
  v.gauche(bx, by + bd, 0, bw, bh, (x, z) => { const u = x - bx;
    if (u > 2.6 && u < 4.7 && z < 2.15) return -1; if (u > 2.4 && u < 4.9 && z < 2.3) return 0x2F6B62;
    if (u > 1.9 && u < 5.4 && z > 2.75 && z < 4.15) { const a = (u - 1.9) % .7, q = (z - 2.75) % .7; return a < .13 || q < .1 ? 0x35505A : z > 3.6 ? 0xA9D3E2 : (u + z * .6) % 1.9 < .45 ? 0x8FBCD0 : 0x6797B0; }
    let f = 0; for (const a of [.5, 6]) f = f || fenetre(u, z, a, a + .85, 1, 2.1); for (const a of [.5, 1.9, 3.2, 4.5, 6]) f = f || fenetre(u, z, a, a + .8, 4.45, 5.2); if (f) return f;
    if (z < .4) return 0xBFB195; if (Math.abs(z - 4.28) < .08) return 0xC9BB9C; return pierre(u, z); });
  v.droite(bx + bw, by, 0, bd, bh, (y, z) => { const u = y - by; let f = 0; for (let i = 0; i < 5; i++) f = f || fenetre(u, z, .55 + i * 1.65, 1.6 + i * 1.65, .9, 2.5) || fenetre(u, z, .65 + i * 1.65, 1.5 + i * 1.65, 3.5, 4.8); if (f) return f; if (z < .4) return 0xBFB195; if (Math.abs(z - 3.05) < .1) return 0xC9BB9C; return pierre(u, z); }, .78);
  v.ombreurs.push([bx, by, 0, bx + bw, by + bd, bh]);
  // hall vu par l'entrée
  v.gauche(bx + 2.4, by + bd - 1.5, 0, 2.6, 2.2, (x, z) => z < .9 ? 0xC79A5E : 0xF6E2B2, 1); v.droite(bx + 2.6, by + bd - 1.5, 0, 1.5, 2.2, 0xEBD3A0, 1); v.dessus(bx + 2.6, by + bd - 1.5, .01, 2.1, 1.5, dalles(0xE7DCC6, 0xC9BCA3, .5));
  // corniche et toit
  v.boite(bx - .4, by - .4, bh, bw + .8, bd + .8, .28, 0xF1E8D6); v.boite(bx - .15, by - .15, bh + .28, bw + .3, bd + .3, .16, 0xD9CDB5);
  v.dessus(bx, by, bh + .46, bw, bd, (x, y) => { const j = Math.floor(y / .38), i = Math.floor(x / .5 + (j & 1) * .5); return y / .38 - j < .2 ? 0xA8604A : choix([0xC77A5C, 0xBE6F53, 0xD08867, 0xC4765A], alea(i * 3 + j * 11)); });
  v.boite(2, 9, bh + .4, .6, .9, 1, 0xB7694F); v.boite(6.2, 13.6, bh + .4, 1, .8, .55, 0xBFC6C8, { gauche: (x, z) => (z * 8 | 0) % 2 ? 0x8E999D : 0xBFC6C8 }); v.boite(4, 9.6, bh + .4, 1.6, 1.8, .3, 0x9CC7DA);
  // auvent d'entrée, enseigne, horloge
  v.boite(bx + 2, by + bd, 2.35, 3.3, .95, .16, 0x2F6B62, { gauche: 0x3F8478 }); 
  v.gauche(bx + 1.35, by + bd + .97, 2.52, 4.6, .72, 0x24498C, 1); v.texte('TILLEULS', bx + 1.72, by + bd + .98, 3.08, 0xFFFFFF);
  // rue : arbre dans sa grille, vélos, arrêt, totem, potelets, corbeille, boîte aux lettres, voiture garée
  arbre(v, 1.5, 19.2, .82, 0x74AC55); buisson(v, .7, 17.1, .34); buisson(v, 7.7, 16.9, .32);
  for (let x = .5; x < 9; x += .85) if (x < 6 || x > 8) v.boite(x, 20.1, 0, .1, .1, .55, 0x3D4A52, { ombre: 0 });
  for (const x of [6.2, 6.8, 7.4]) { v.boite(x, 18.3, 0, .05, .7, .5, 0x8D979C, { ombre: 0, gauche: -1 }); v.cyl(x + .15, 18.4, .1, .2, .3, 0x34383E, { ombre: 0 }); v.boite(x + .1, 18.3, .42, .07, .8, .08, choix([0xD9574A, 0x3E7CB1, 0xE5A63A], (x - 6) / 1.6), { ombre: 0 }); v.cyl(x + .15, 19.05, .1, .2, .3, 0x34383E, { ombre: 0 }); }
  v.boite(8.1, 19.2, 0, .55, .2, 2.3, 0x24498C, { gauche: (x, z) => z > 1.55 ? ((x - 8.37) ** 2 + (z - 1.9) ** 2 < .06 ? 0xFFFFFF : 0x24498C) : z > .5 && z < 1.4 && x > 8.2 && x < 8.55 ? 0xE9EEF2 : 0x24498C });
  v.boite(3, 19.4, 0, .4, .35, .85, 0xF0BE36); v.boite(.4, 20.75, .22, 2.5, 1.15, .42, 0xC8574B, { gauche: (x, z) => (x > .8 && x < 1.15) || (x > 2.1 && x < 2.45) ? (z < .42 ? 0x2B2A2C : 0xC8574B) : z > .5 ? 0xD56A5C : 0xC8574B }); v.boite(.9, 20.8, .64, 1.45, 1.05, .4, 0xC8574B, { gauche: (x, z) => x > 1.55 && x < 1.65 ? 0xC8574B : 0xA9D3E2, droite: 0x86B4CB, ombre: 0 }); v.boite(.7, 20.85, 0, .5, 1, .25, 0x2B2A2C, { ombre: 0 }); v.boite(2.05, 20.85, 0, .5, 1, .25, 0x2B2A2C, { ombre: 0 });
  // --- mobilier des quais ---
  const siege = (x, y, s) => { v.boite(x - .24, s > 0 ? y - .2 : y - .22, QZ + .38, .48, .42, .1, 0xF0BE36, { ombre: 0 }); v.boite(x - .24, s > 0 ? y - .3 : y + .22, QZ + .42, .48, .09, .5, 0xE3AC28, { ombre: 0 }); };
  for (const [x, y, c] of SIEGES) siege(x, y, c === 2 ? 1 : -1);
  for (const [x, y, w] of [[13.8, 7.3, 1.9], [19.8, 7.3, 1.9], [27.4, 7.3, 1.9], [14.1, 17.45, 2], [23.1, 17.45, 2], [18.6, 16.9, 1.3]]) { v.boite(x, y, QZ + .3, w, .1, .08, 0x55606A, { ombre: 0 }); v.boite(x + .15, y, QZ, .1, .1, .3, 0x55606A, { ombre: 0 }); v.boite(x + w - .25, y, QZ, .1, .1, .3, 0x55606A, { ombre: 0 }); }
  panneau(v, 12.9, 7.02, -2.35, 'TILLEULS', 4.1); panneau(v, 24.4, 7.02, -2.35, 'TILLEULS', 4.4);
  affiche(v, 11.3, 7.02, -2.6, 1.3, 1.5, 0); affiche(v, 22.1, 7.02, -2.6, 1.3, 1.5, 2); affiche(v, 30.2, 7.02, -2.6, 1.3, 1.5, 1);
  // distributeurs, plan, bornes, poubelles, plantes
  const distri = (x, y, c) => v.boite(x, y, QZ, .8, .6, 1.75, c, { gauche: (X, z) => { const u = X - x, q = z - QZ; if (u < .1 || u > .7 || q < .2 || q > 1.6) return c; if (q < .45) return 0x2B2A2C; return u > .52 ? 0xE9EEF2 : (q * 5 | 0) % 2 ? choix([0xF0BE36, 0x4E9A6A, 0xE8E4DA, 0xF08B5B], bruit2(X * 8, q * 5)) : 0x2A3640; } });
  distri(17.8, 7.05, 0xC8473B); distri(18.6, 7.05, 0x2D7A62); distri(20.9, 17.3, 0xC8473B);
  v.boite(23.6, 7.05, QZ, .6, .4, 1.3, 0x3E7CB1, { gauche: (x, z) => z > QZ + .75 && z < QZ + 1.15 && x > 23.7 && x < 24.1 ? 0xCFF0FF : 0x3E7CB1 });
  for (const [x, y] of [[12.5, 17.8], [26.5, 17.9]]) v.cyl(x, y, QZ, .2, .65, 0x4F8C6E, { haut: 0x2B3A34 });
  for (const [x, y] of [[32.4, 7.4], [31.9, 17.7]]) { v.boite(x - .4, y - .35, QZ, .8, .7, .45, 0xB9B2A6, { haut: 0x6B5140 }); buisson(v, x - .1, y, .42, 0x74AC55, QZ + .4); for (let i = 0; i < 5; i++) v.boule(x - .3 + i * .15, y - .1 + (i % 2) * .25, QZ + .85 + (i % 3) * .08, .07, i % 2 ? 0xE88FA6 : 0xF7E27A); }
  v.boite(27.6, 17.4, QZ, 1.8, .55, .06, 0x55606A, { ombre: 0 }); v.boite(27.7, 17.65, QZ, .08, .08, 1.9, 0x55606A, { ombre: 0 }); v.boite(29.2, 17.65, QZ, .08, .08, 1.9, 0x55606A, { ombre: 0 });
  v.boite(27.7, 17.65, QZ + .7, 1.58, .09, 1.2, 0xF3EEE3, { gauche: 0x55606A }); // dos du plan
  // portillons : verts quand on passe
  for (const [ys, q] of [[[7.2, 8.3, 9.3], 'A'], [[15.5, 16.6, 17.7], 'F']]) for (const y of ys) v.boite(10.5, y - .1, QZ, .6, .2, .8, 0xC3C9CC, { haut: 0xE6EAEB, droite: 0x3C8D66 });
  v.boite(10.5, 17.8, QZ, .1, .7, .9, 0x9FC3CF, { ombre: 0 });
  // lampadaires et caténaires légères
  for (const x of [13, 22, 30.6]) lampe(v, x, 18.2, QZ, 2.6);
}

// --- trains : dessinés une fois par état des portes, puis déplacés ---
const TR = { L: 21.6, voit: 7.2, y: { A: 10.35, F: 12.85 }, portes: [] };
for (let k = 0; k < 3; k++) for (const u of [1.7, 4.6]) TR.portes.push(k * TR.voit + u);
function trainVue(U, ouvert, alerte, sens) {
  const v = new Vue(340, 220, 40, 60, U), H0 = .1, Hh = 2.95; // repère local : z = 0 au rail
  for (let k = 0; k < 3; k++) { const x = k * TR.voit + .08, w = TR.voit - .16, der = k === 2;
    for (const b of [1, w - 1.8]) { v.boite(x + b, .3, -.1, 1, 1.6, .45, 0x33363F); }
    const vitre = (u, z) => { const q = Math.floor(u * 8); return z > 2.35 ? 0x39506A : alerte ? ((q + k * 7) % 11 < 3 && z < 2.05 ? 0x7A5B45 : 0xF6D68C) : (q + k * 7) % 13 < 3 && z < 2.05 ? 0x2A3A4E : (u + z) % 1.6 < .3 ? 0x8FB6CC : 0x4F7390; };
    const cote = (X, Z) => { const u = X - x, pa = TR.portes.filter(p => p > k * TR.voit && p < (k + 1) * TR.voit).map(p => p - k * TR.voit - .08);
      for (const p of pa) { const d = u - p; if (Math.abs(d) < .72 && Z > .85 && Z < 2.62) { if (Math.abs(d) < .62 * ouvert) return -1; const e = Math.abs(d) - .62 * ouvert; return Math.abs(d) < .07 ? 0x7E2F2B : Z > 1.5 && Z < 2.35 && e > .12 && e < .5 ? 0x39506A : 0xD2463C; } }
      if (Z > 1.45 && Z < 2.45 && u > .35 && u < w - .35 && !pa.some(p => Math.abs(u - p) < .95)) return (u * 8 | 0) % 11 === 0 ? 0xDCE1E6 : vitre(u, Z);
      if (Z < .42) return 0x3A3F4A; if (Z < .85) return 0x2C5A9A; if (Z < 1) return 0xF3F1EC; if (Z > 2.7) return 0xC4CAD1; return 0xEEF0F0; };
    v.gauche(x, 2.1, .2, w, Hh - .35, cote, .95);
    if (ouvert) { v.gauche(x + .1, .5, .9, w - .2, 1.7, (X, Z) => Z < 1.4 ? 0x3E7CB1 : Z > 2.3 ? 0xFFF6DC : 0xF3E3B4, 1); v.dessus(x + .1, .5, .9, w - .2, 1.55, 0xA9A59C); v.droite(x + .1, .5, .9, 1.55, 1.7, 0xE6D3A2, 1); }
    v.droite(x + w, .05, .2, 2.05, Hh - .35, der ? (y, z) => z < .85 ? (z > .5 && (y < .5 || y > 1.7) ? (sens > 0 ? 0xFFF3C4 : 0xE0483C) : 0x2C5A9A) : z > 1.35 && z < 2.4 && y > .25 && y < 1.9 ? (y + z) % 1.1 < .2 ? 0x5B7488 : 0x26323F : z > 2.42 && y > .5 && y < 1.6 ? (alerte ? 0xF0A23A : 0x8BE3A9) : 0xF6F4EF : 0x4A515C, der ? .92 : .7);
    v.dessus(x, .05, Hh - .15, w, 2.05, (X, Y) => Y < .25 || Y > 1.9 ? 0xAEB6BF : (X * 2 | 0) % 4 === 0 ? 0xC1C8CF : 0xD0D6DB); v.boite(x + 1.2, .55, Hh - .15, 1.7, 1, .16, 0xB3BBC3, { ombre: 0 }); v.boite(x + 4.2, .55, Hh - .15, 1.7, 1, .16, 0xB3BBC3, { ombre: 0 });
  }
  v.finir({ soleil: false });
  // abscisse de chaque pixel et traits forts, pour passer au crayon hors du décor
  const N = v.l * v.h, X = new Float32Array(N), trait = new Uint8Array(N), lum = c => c < 0 ? 400 : (c >> 16 & 255) * .3 + (c >> 8 & 255) * .6 + (c & 255) * .1;
  for (let i = 0; i < N; i++) if (v.col[i] >= 0) { X[i] = v.monde(i)[0]; const a = lum(v.col[i]); trait[i] = Math.abs(a - lum(v.col[i - 1] ?? -1)) > 42 || Math.abs(a - lum(v.col[i - v.l] ?? -1)) > 42 ? 1 : 0; }
  return { l: v.l, h: v.h, ox: v.ox, oy: v.oy, col: v.col, prof: v.prof, X, trait };
}
