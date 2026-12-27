// Personnages modelés en volume puis rendus en pixels : la même personne reste cohérente
// dans toutes les directions, debout, en marche ou assise.
const PEAU = [0xF3C9A2, 0xE0A87A, 0xB97A50, 0x83543A, 0xF8DAC0, 0x6B4330], CHEV = [0x33261F, 0x6E452A, 0xCB9C4C, 0x231F20, 0xA04E2E, 0xB9B2AA, 0x4A3226];
const HAUT = [0xD9574A, 0x3E7CB1, 0x4E9A6A, 0xE5A63A, 0x8E6BB5, 0xD9809F, 0x4BA3A8, 0x74839A, 0xC46A3C, 0xEDE3CF, 0x37536E, 0xB23A48], BAS = [0x3C4A66, 0x5E4C3E, 0x34343C, 0x5F7390, 0x8A7358, 0x2F3E46];
const allure = i => { const r = k => alea(i * 13.7 + k); return { id: i, peau: choix(PEAU, r(1)), chev: choix(CHEV, r(2)), haut: choix(HAUT, r(3)), bas: choix(BAS, r(4)), coupe: Math.floor(r(5) * 5), sac: r(6) > .62 ? choix([0x6E5440, 0x2F4858, 0xB5483A, 0x4F7A5B], r(7)) : 0, manteau: r(8) > .55, valise: r(9) > .9 ? choix([0x9C4438, 0x3D6A8A, 0x55606E], r(10)) : 0, bonnet: r(11) > .86 ? choix(HAUT, r(12)) : 0, taille: .94 + r(13) * .1 }; };

const SPRITES = new Map();
// pose : debout | marche | assis | tel | assisTel | frappe | tasse
function sprite(a, U, cap, pose, im = 0) {
  const cle = `${a.id}|${U}|${cap}|${pose}|${im}`; if (SPRITES.has(cle)) return SPRITES.get(cle);
  const m = U / 8, L = 2 * Math.round(14 * m), H = Math.round(34 * m), v = new Vue(L, H, L / 2, H - Math.round(7 * m), U);
  const an = cap * Math.PI / 4, cf = Math.cos(an), sf = Math.sin(an), T = a.taille || 1, robot = a.robot;
  // f : devant, r : à droite du personnage, h : hauteur
  const p = (f, r, h) => [f * cf - r * sf, f * sf + r * cf, h * T];
  const bl = (f, r, h, ray, c, o) => v.boule(...p(f, r, h), ray, c, o), os = (A, B, ray, c, o) => v.os(p(...A), p(...B), ray, c, o);
  const assis = pose.startsWith('assis') || pose === 'frappe', b = assis ? -.33 : pose === 'marche' && im % 2 ? .035 : 0; // décalage du buste
  const semelle = 0x2B2624, S = robot ? 0x5E6E86 : a.bas;
  for (const c of [-1, 1]) {
    const r = c * .105; let g = 0;
    if (pose === 'marche') g = c * [1, .15, -1, -.15][im];
    if (assis) { os([0, r, .5], [.36, r, .5], .105, S); os([.36, r, .48], [.38, r, .12], .09, S); bl(.44, r, .07, .1, semelle, { ecrase: .7 }); }
    else { const leve = pose === 'marche' && g < 0 ? .07 : 0; os([0, r, .66], [g * .13, r, .38], .105, S); os([g * .13, r, .38], [g * .27, r, .12 + leve], .09, S); bl(g * .27 + .05, r, .06 + leve, .1, semelle, { ecrase: .75 }); }
  }
  const h = robot ? 0xC6D2DE : a.haut, large = robot ? .2 : .185;
  os([0, -.06, .78 + b], [0, -.06, 1.06 + b], large, h); os([0, .06, .78 + b], [0, .06, 1.06 + b], large, h);
  if (a.manteau && !assis) os([0, -.07, .6], [0, .07, .6], .2, ton(h, .93));
  if (a.sac) os([-.21, 0, .82 + b], [-.21, 0, 1.06 + b], .15, a.sac);
  for (const c of [-1, 1]) {
    const ep = [0, c * .27, 1.1 + b], main = robot ? 0x8FA3B8 : a.peau, man = ton(h, .9); let co = [-.02, c * .32, .86 + b], ma = [.03, c * .31, .66 + b];
    if (pose === 'marche') { const g = -c * [1, .15, -1, -.15][im]; co = [g * .1, c * .32, .87 + b]; ma = [g * .24 + .03, c * .3, .7 + b]; }
    if ((pose === 'tel' || pose === 'assisTel') && c === 1) { co = [.12, .3, .88 + b]; ma = [.32, .14, 1.02 + b]; }
    if (pose === 'tasse' && c === 1) { co = [.1, .3, .88 + b]; ma = [.27, .13, (im ? 1.2 : 1) + b]; }
    if (pose === 'frappe') { co = [.12, c * .3, .84 + b]; ma = [.42, c * .16, .9 + b + ((im + (c > 0)) % 2 ? .05 : 0)]; }
    if (pose === 'assis') { co = [.1, c * .3, .86 + b]; ma = [.28, c * .16, .88 + b]; }
    os(ep, co, .085, man); os(co, ma, .072, man); bl(...ma, .075, main);
    if (c === 1 && (pose === 'tel' || pose === 'assisTel')) { const [X, Y] = v.ecran(...p(.38, .12, 1.08 + b)), D = v.P(...p(.38, .12, 1.08 + b)) + .1; for (let i = 0; i < 2 * m; i++) for (let j = 0; j < 3 * m; j++) v.pt(Math.round(X) + i, Math.round(Y) - j, D, i < m && j > 0 && j < 3 * m - 1 ? 0xBFE6FF : 0x22262E); }
    if (c === 1 && pose === 'tasse') bl(.33, .1, (im ? 1.24 : 1.04) + b, .07, 0xF7F3EA);
  }
  // tête
  const Z = 1.46 + b, rt = .29, regard = pose === 'tel' || pose === 'assisTel' ? -.05 : 0;
  if (robot) {
    const [cx, cy] = p(0, 0, 0); v.k = 1; const w = .27; v.boite(cx - w, cy - w, Z - .24, w * 2, w * 2, .46, 0xC6D2DE, { ombre: 0 });
    v.os(p(0, 0, Z + .22), p(0, 0, Z + .38), .03, 0x5E6E86); bl(0, 0, Z + .42, .07, im % 2 ? 0x57E39A : 0x2FA36B, { plat: 1 });
    // visage-écran, sur les faces tournées vers nous
    const visage = (A, B) => { const u = Math.round(A * 16), z = Math.round(B * 20); return Math.abs(u) > 3 || z < -3 || z > 4 ? -1 : (Math.abs(u) === 2 && z >= 0 && z <= 1) || (Math.abs(u) < 2 && z === -2) ? 0x6BF0B0 : 0x1C2B38; };
    if (cf > .6 && sf < .6) v.droite(cx + w + .01, cy - w, Z - .24, w * 2, .46, (Y, zz) => visage(Y - cy, zz - Z), 1);
    if (sf > .6) v.gauche(cx - w, cy + w + .01, Z - .24, w * 2, .46, (X, zz) => visage(X - cx, zz - Z), 1);
  } else {
    bl(0, 0, Z, rt, a.peau); bl(.03, 0, Z - .1, rt * .82, a.peau);
    const C = a.bonnet || a.chev;
    bl(-.07, 0, Z + .075, rt * 1.02, C); if (a.coupe !== 1) bl(.03, .08, Z + .2, rt * .62, C);
    if (a.coupe === 0 || a.coupe === 3) { os([-.13, -.12, Z - .02], [-.15, -.12, Z - .34], .15, a.chev); os([-.13, .12, Z - .02], [-.15, .12, Z - .34], .15, a.chev); }
    if (a.coupe === 2 && !a.bonnet) bl(-.2, 0, Z + .27, .13, a.chev);
    if (a.coupe === 4) for (const [f, r, z] of [[-.1, .2, .1], [-.1, -.2, .1], [0, 0, .28], [-.22, 0, .05], [.05, .15, .24], [.05, -.15, .24]]) bl(f, r, Z + z, .15, a.chev);
    if (a.bonnet) bl(-.06, 0, Z + .38, .09, ton(a.bonnet, 1.2));
    if (a.casque) { os([-.02, -.3, Z], [-.02, -.3, Z + .02], .1, 0x2E3440); os([-.02, .3, Z], [-.02, .3, Z + .02], .1, 0x2E3440); for (let i = 0; i <= 8; i++) { const q = i / 8 * Math.PI; bl(-.03, Math.cos(q) * .33, Z + Math.sin(q) * .36, .045, 0x2E3440); } }
    // yeux
    for (const c of [-1, 1]) { const e = p(.265, c * .125, Z - .02 + regard); e[2] = (Z - .02 + regard) * T; const [X, Y] = v.ecran(...e), D = v.P(...e), dev = .6124 * (cf + sf) * R2 / 1.2; if ((cf + sf) < -.2) continue; const X0 = Math.round(X - .5), Y0 = Math.round(Y - .5); const oeil = (x, y, d, c) => { if (v.col[y * L + x] >= 0) v.pt(x, y, d, c); }; if (m <= 1) oeil(X0, Y0, D + .12, 0x2A2320); else for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) oeil(X0 + i, Y0 + j - 1, D + .06, i === 0 && j === 0 ? 0xFFFFFF : 0x2A2320); }
    if (m > 1 && cf + sf > -.2) { const e = p(.27, 0, 0), [X, Y] = v.ecran(e[0], e[1], (Z - .15) * T); for (let i = -1; i < 2; i++) if (v.col[Math.round(Y) * L + Math.round(X) + i] >= 0) v.pt(Math.round(X) + i, Math.round(Y), v.P(e[0], e[1], Z - .15) + .08, ton(a.peau, .68)); }
  }
  if (a.valise && !assis && pose !== 'frappe') { const [x, y] = p(-.12, -.52, 0); v.boite(x - .14, y - .14, .08, .28, .28, .5, a.valise, { ombre: 0 }); v.os([x, y, .58], [x, y, .85], .03, 0x3A3A40); }
  // contour coloré, un pixel, jamais noir pur
  const out = v.col.slice(), pr = v.prof.slice(), ref = v.P(0, 0, 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const i = y * L + x; if (v.col[i] >= 0) { pr[i] -= ref; continue; } let c = -1, d = 0; for (const [a2, b2] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a2, Y = y + b2; if (X < 0 || Y < 0 || X >= L || Y >= H) continue; const j = Y * L + X; if (v.col[j] >= 0) { c = v.col[j]; d = v.prof[j] - ref; } } if (c >= 0) { out[i] = ton(c, mix(.88, .4, CONTOUR)); pr[i] = d - .05; } }
  const s = { l: L, h: H, ox: v.ox, oy: v.oy, col: out, prof: pr }; SPRITES.set(cle, s); return s;
}
