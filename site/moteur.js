// Moteur isométrique au pixel près. Chaque pixel garde sa profondeur : rien ne peut passer
// à travers un meuble, un mur ou un train, quel que soit l'ordre de dessin.
// Repère en mètres : x vers le bas à droite, y vers le bas à gauche, z vers le haut.
// force de tous les contours (pixels, bulles, crayon) : 1 plein, 0 aucun ; .35 choisi par Mathis
const CONTOUR = .35;
const R2 = Math.SQRT2, borne = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, k) => a + (b - a) * k, doux = x => { x = borne(x); return x * x * (3 - 2 * x); };
const alea = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const bruit2 = (a, b) => alea(Math.floor(a) * 57.31 + Math.floor(b) * 113.97 + 3.1);
const bruitDoux = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = doux(x - i), v = doux(y - j); return mix(mix(bruit2(i, j), bruit2(i + 1, j), u), mix(bruit2(i, j + 1), bruit2(i + 1, j + 1), u), v); };
const choix = (l, r) => l[Math.floor(r * l.length) % l.length];

// couleur : 0xRRGGBB ; ombre froide, lumière chaude
function ton(c, k) {
  let r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255;
  if (k <= 1) { const u = 1 - k; r *= k - u * .06; g *= k; b *= k + u * .16; }
  else { const u = k - 1; r += (255 - r) * u; g += (250 - g) * u * .95; b += (225 - b) * u * .75; }
  return borne(r | 0, 0, 255) << 16 | borne(g | 0, 0, 255) << 8 | borne(b | 0, 0, 255);
}
const melange = (a, b, k) => (mix(a >> 16 & 255, b >> 16 & 255, k) | 0) << 16 | (mix(a >> 8 & 255, b >> 8 & 255, k) | 0) << 8 | (mix(a & 255, b & 255, k) | 0);
const abgr = (c, a = 255) => ((a << 24) | ((c & 255) << 16) | (c & 0xff00) | (c >> 16 & 255)) >>> 0;

const SOLEIL = (() => { const v = [-.52, .62, .95], n = Math.hypot(...v); return v.map(x => x / n); })();
const SOLCAM = [(SOLEIL[0] - SOLEIL[1]) / R2, SOLEIL[2] * .866 - (SOLEIL[0] + SOLEIL[1]) / R2 * .5, (SOLEIL[0] + SOLEIL[1]) / R2 * .866 + SOLEIL[2] * .5];
const JOUR = { haut: 1, gauche: .9, droite: .69 };

class Vue {
  constructor(l, h, ox, oy, U) {
    Object.assign(this, { l, h, ox, oy, U, K: U * 1.25, R: U * R2 });
    this.col = new Int32Array(l * h).fill(-1); this.prof = new Float32Array(l * h).fill(-1e9); this.face = new Uint8Array(l * h);
    this.ombreurs = []; this.k = 1;
  }
  ecran(x, y, z = 0) { return [this.ox + (x - y) * this.U, this.oy + (x + y) * this.U / 2 - z * this.K]; }
  P(x, y, z = 0) { return .6124 * (x + y) + .5 * z; }
  // position dans le monde d'un pixel déjà dessiné
  monde(i) {
    const px = i % this.l + .5, py = (i / this.l | 0) + .5, a = (px - this.ox) / this.U, D = this.prof[i];
    const s = (py - this.oy + 2 * this.K * D) / (this.U / 2 + 1.2248 * this.K); return [(s + a) / 2, (s - a) / 2, (D - .6124 * s) * 2];
  }
  pt(px, py, D, c, f = 3) { if (px < 0 || py < 0 || px >= this.l || py >= this.h || c < 0) return; const i = py * this.l + px; if (D >= this.prof[i]) { this.prof[i] = D; this.col[i] = c; this.face[i] = f; } }
  zone(pts) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of pts) { const [x, y] = this.ecran(...p); a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [Math.max(0, Math.floor(a)), Math.max(0, Math.floor(b)), Math.min(this.l - 1, Math.ceil(c)), Math.min(this.h - 1, Math.ceil(d))]; }
  // trois orientations de face ; s est une couleur ou une fonction (u, v) -> couleur (-1 : trou)
  dessus(x, y, z, w, d, s, k = JOUR.haut) {
    const [a, b, c, e] = this.zone([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]]), f = typeof s === 'function', { U, K, ox, oy } = this;
    for (let py = b; py <= e; py++) for (let px = a; px <= c; px++) {
      const A = (px + .5 - ox) / U, B = (py + .5 - oy + z * K) / (U / 2), X = (A + B) / 2, Y = (B - A) / 2;
      if (X < x || Y < y || X >= x + w || Y >= y + d) continue;
      const q = f ? s(X, Y) : s; if (q >= 0) this.pt(px, py, this.P(X, Y, z), ton(q, k * this.k), 0);
    }
  }
  gauche(x, y, z, w, h, s, k = JOUR.gauche) { // face tournée vers +y (bas à gauche de l'écran)
    const [a, b, c, e] = this.zone([[x, y, z], [x + w, y, z], [x + w, y, z + h], [x, y, z + h]]), f = typeof s === 'function', { U, K, ox, oy } = this;
    for (let px = a; px <= c; px++) { const X = (px + .5 - ox) / U + y; if (X < x || X >= x + w) continue;
      for (let py = b; py <= e; py++) { const Z = ((X + y) * U / 2 - (py + .5 - oy)) / K; if (Z < z || Z >= z + h) continue;
        const q = f ? s(X, Z) : s; if (q >= 0) this.pt(px, py, this.P(X, y, Z), ton(q, k * this.k), 1); } }
  }
  droite(x, y, z, d, h, s, k = JOUR.droite) { // face tournée vers +x (bas à droite)
    const [a, b, c, e] = this.zone([[x, y, z], [x, y + d, z], [x, y + d, z + h], [x, y, z + h]]), f = typeof s === 'function', { U, K, ox, oy } = this;
    for (let px = a; px <= c; px++) { const Y = x - (px + .5 - ox) / U; if (Y < y || Y >= y + d) continue;
      for (let py = b; py <= e; py++) { const Z = ((x + Y) * U / 2 - (py + .5 - oy)) / K; if (Z < z || Z >= z + h) continue;
        const q = f ? s(Y, Z) : s; if (q >= 0) this.pt(px, py, this.P(x, Y, Z), ton(q, k * this.k), 2); } }
  }
  boite(x, y, z, w, d, h, c, o = {}) {
    const bord = 1.1 / this.U, t = o.haut ?? c;
    this.dessus(x, y, z + h, w, d, typeof t === 'function' || o.net ? t : (X, Y) => X > x + w - bord || Y > y + d - bord ? ton(t, 1.22) : t);
    this.gauche(x, y + d, z, w, h, o.gauche ?? c); this.droite(x + w, y, z, d, h, o.droite ?? c);
    if (o.ombre !== 0) this.ombreurs.push([x, y, z, x + w, y + d, z + h]);
  }
  cyl(cx, cy, z, r, h, c, o = {}) {
    const [X0, Y0] = this.ecran(cx, cy, z), { U, K, R } = this, rp = r * R, s0 = cx + cy;
    for (let px = Math.floor(X0 - rp); px <= X0 + rp; px++) for (let py = Math.floor(Y0 - h * K - rp); py <= Y0 + rp; py++) {
      const a = (px + .5 - X0) / R; if (Math.abs(a) > r) continue;
      const q = Math.sqrt(r * r - a * a), b = (py + .5 - Y0 + h * K) / (R / 2);
      if (Math.abs(b) <= q) { this.pt(px, py, this.P(cx, cy, z + h) + b * .866, ton(o.haut ?? c, this.k), 0); continue; }
      const s = s0 + q * R2, Z = ((s - s0) * U / 2 - (py + .5 - Y0)) / K; if (Z < 0 || Z > h) continue;
      const l = (a * SOLCAM[0] + q * .75) / r, kk = l > .75 ? 1.02 : l > .4 ? .88 : .68, f = o.cote ? o.cote(a / r, Z) : c;
      this.pt(px, py, .6124 * s + .5 * (z + Z), ton(f, kk * this.k), 3);
    }
    if (o.ombre !== 0) this.ombreurs.push([cx - r * .8, cy - r * .8, z, cx + r * .8, cy + r * .8, z + h]);
  }
  // boule ; paliers de lumière pour l'effet pixel, grain pour les feuillages
  boule(x, y, z, r, c, o = {}) {
    const [X0, Y0] = this.ecran(x, y, z), rp = Math.max(.75, r * this.R), ry = rp * (o.ecrase ?? 1), D = this.P(x, y, z), g = o.grain || 0;
    for (let py = Math.floor(Y0 - ry); py <= Y0 + ry; py++) for (let px = Math.floor(X0 - rp); px <= X0 + rp; px++) {
      const a = (px + .5 - X0) / rp, b = (py + .5 - Y0) / ry, q = 1 - a * a - b * b; if (q < 0) continue;
      const n = Math.sqrt(q); let l = a * SOLCAM[0] - b * SOLCAM[1] + n * SOLCAM[2];
      if (g) l += (bruit2(px / 2 + x * 9, py / 2 + y * 9) - .5) * g + (bruit2(px, py) - .5) * g * .5;
      const p = o.plat ? 1 : l > .86 ? 1.16 : l > .5 ? 1 : l > .12 ? .84 : .66;
      if (g && n < .35 && bruit2(px + 5, py + 7) < .38) continue;
      this.pt(px, py, D + n * r, ton(c, p * this.k), 3);
    }
    if (o.ombre) this.ombreurs.push([x, y, z, r]);
  }
  os(a, b, r, c, o) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / r * 1.6)); for (let i = 0; i <= n; i++) this.boule(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n), mix(a[2], b[2], i / n), r, c, o); }
  // texte sur une face inclinée : lettres droites, décalées d'une marche entière, donc lisibles
  texte(s, x, y, z, c, sens = 1) { // sens 1 : face gauche (descend), -1 : face droite (monte)
    const [X0, Y0] = this.ecran(x, y, z); [...s].forEach((l, n) => { const g = ABC[l]; if (!g) return; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (+g[j] >> (2 - i) & 1) {
      const px = Math.round(X0) + n * 4 + i, py = Math.round(Y0) + n * 2 * sens + j, a = (px + .5 - X0) / this.U, wx = sens > 0 ? x + a : x, wy = sens > 0 ? y : y - a, wz = ((wx + wy) * this.U / 2 - (py + .5 - this.oy)) / this.K;
      this.pt(px, py, this.P(wx, wy, wz) + .03, c); } }); }
  // passe finale du décor : ombres portées du soleil, coins assombris, contours
  finir({ soleil = true, coins = true } = {}) {
    const { l, h, col, prof, face } = this, N = l * h, src = col.slice(), S = SOLEIL, B = this.ombreurs.filter(b => b.length === 6), O = this.ombreurs.filter(b => b.length === 4);
    for (let i = 0; i < N; i++) {
      if (src[i] < 0) continue; let k = 1; const f = face[i], px = i % l, py = i / l | 0;
      if (soleil && f !== 2) {
        let [x, y, z] = this.monde(i); if (f === 0) z += .06; else if (f === 1) y += .06; else { x += S[0] * .3; y += S[1] * .3; z += S[2] * .3; }
        let cache = false;
        if (f !== 3) for (const b of B) {
          let t0 = .02, t1 = 40;
          for (let j = 0; j < 3; j++) { const p = j ? j === 1 ? y : z : x, u = (b[j] - p) / S[j], w = (b[j + 3] - p) / S[j]; if (u < w) { if (u > t0) t0 = u; if (w < t1) t1 = w; } else { if (w > t0) t0 = w; if (u < t1) t1 = u; } if (t0 >= t1) break; }
          if (t0 < t1) { cache = true; break; }
        }
        if (!cache && f !== 3) for (const o of O) { const dx = o[0] - x, dy = o[1] - y, dz = o[2] - z, m = dx * S[0] + dy * S[1] + dz * S[2]; if (m > 0 && dx * dx + dy * dy + dz * dz - m * m < o[3] * o[3] * .85) { cache = true; break; } }
        if (cache) k *= .74;
      }
      if (coins && f !== 3) { let n = 0; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -1], [3, 2], [-3, 2]]) { const X = px + a, Y = py + b; if (X < 0 || Y < 0 || X >= l || Y >= h) continue; const d = prof[Y * l + X] - prof[i]; if (d > .1 && d < .75) n++; } if (n > 1) k *= n > 3 ? .8 : .9; }
      // contour : pixel au bord d'un objet nettement devant ce qu'il y a derrière
      const haut = py ? prof[i - l] : -1e9, g = px ? prof[i - 1] : -1e9, d = px < l - 1 ? prof[i + 1] : -1e9;
      if (prof[i] - Math.min(haut, g, d) > .7 && f !== 0) k *= mix(1, .72, CONTOUR);
      if (k !== 1) col[i] = ton(src[i], k);
    }
  }
}

// alphabet 3 x 5 pour les écrans et les panneaux
const ABC = { A: '757550', B: '656560', C: '344430', D: '655560', E: '746470', F: '746440', G: '345530', H: '557550', I: '722270', J: '111250', K: '556550', L: '444470', M: '577550', N: '655550', O: '255520', P: '656440', Q: '255630', R: '656550', S: '342160', T: '722220', U: '555570', V: '555520', W: '557750', X: '552550', Y: '552220', Z: '712470', 0: '755570', 1: '262270', 2: '612470', 3: '612160', 4: '557110', 5: '746160', 6: '347570', 7: '712220', 8: '757570', 9: '757160', ':': '020200', '.': '000020', '!': '222020', '>': '421240', '-': '007000', ' ': '000000', '%': '512450', '+': '027200' };
