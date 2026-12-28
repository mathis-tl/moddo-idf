// La salle de la page de questions : elle montre l'agent et la routine au travail sur la question posée.
// Se charge après moteur.js, persos.js et salle.js, dont elle reprend le décor sans le modifier.
//
//   const salle = SalleDirect(element);
//   salle.question(texte);      à l'envoi de la question
//   salle.etape(etape);         facultatif, à chaque étape envoyée par le service
//   salle.reponse(corps, pli);  le JSON de /api/question, avec ou sans « etapes ». pli, facultatif : { vers, arrivee } ;
//                               le message publié vole jusqu'à l'élément « vers », puis arrivee() est appelée.
//   salle.erreur(message);      429, 503, coupure
//
// Une étape : { genre: 'llm_debut' | 'llm' | 'routine' | 'outil', nom, arguments, resultat, par, modele, tokens, ms, servie }.
// La salle ne montre que ce qu'elle sait : sans étapes, l'agent « travaille » sans qu'on lui prête de consultations.
// L'agent et les objets utiles sont détourés, comme dans un jeu : blanc au repos, jaune quand ils travaillent vraiment.
// Le survol (ou un appui, ou la tabulation) donne leurs infos. Un clic sur l'ordinateur de l'agent ouvre le détail.
(() => {
'use strict';
const AL = 368, AH = 232, OX0 = 172, OY0 = 76, U = 16, VITESSE = 3.4;
const ENCRE = '#000000', BLEU = '#24639B', VERT = '#1F7A4C', ROUGE = '#B93A2B', JAUNE = '#FCD946', CRAYON = 'rgba(70,64,56,';
const POLICE = 'system-ui,"Helvetica Neue",Arial,sans-serif'; // celle de la page d'accueil
// numéros des objets détourés
const AGENT_ = 1, ROUTINE_ = 2, MUR_ = 3, MODELE_ = 4, ARCHIVES_ = 5, PRIM_ = 6, PC_ = 7;
const ARCHIVES = [7.95, 1.6, 8.65, 3.1];

// ---------- décor, calculé une fois pour toutes les salles ----------
let fond = null;
function decor() {
  if (fond) return fond;
  const v = new Vue(AL, AH, OX0, OY0, U);
  decorSalle(v);
  // le meuble d'archives, propre à cette page
  const [x0, y0, x1, y1] = ARCHIVES;
  v.boite(x0, y0, 0, x1 - x0, y1 - y0, 1.05, 0x8A9BA8, { haut: 0xB7C4CC, gauche: (x, z) => z % .35 < .05 ? 0x66757F : 0x8A9BA8, droite: (y, z) => z % .35 < .05 || (y - y0) % .75 < .05 ? 0x56646E : Math.abs((y - y0) % .75 - .4) < .12 && Math.abs(z % .35 - .22) < .05 ? 0xEDE5D4 : 0x74848F });
  antenne(v);
  v.boite(x0 + .12, y0 + .15, 1.05, .45, .35, .22, 0xC99A63); v.boite(x0 + .14, y0 + .75, 1.05, .4, .5, .06, 0xFFFDF5, { ombre: 0 });
  v.finir({ soleil: false });
  const N = AL * AH, col = new Int32Array(N).fill(-1), prof = new Float32Array(N).fill(-1e9), a = new Uint8Array(N);
  for (let i = 0; i < N; i++) {          // le bas du décor se défait en hachures, comme sur le site
    if (v.col[i] < 0) continue;
    const z = v.monde(i)[2], px = i % AL, py = i / AL | 0, k = borne((-.14 - z) / .42);
    if (k > 0 && ((px + py * 2) % 7) / 7 * .8 + bruit2(px / 3, py / 2) * .2 < k * 1.04) continue;
    col[i] = melange(v.col[i], 0x9A9287, borne(k * 1.1) * .6); prof[i] = v.prof[i]; a[i] = 255;
  }
  return fond = { v, col, prof, a, masques: masques() };
}

function antenne(v) { // sur le mur d'écrans : d'où arrivent les données
  v.os([6.75, .12, 2.62], [6.75, .12, 2.98], .035, 0x5C6470); v.boule(6.75, .14, 3.08, .2, 0xE9EEF2, { ecrase: .85 }); v.boule(6.79, .22, 3.08, .07, 0xD9574A, { plat: 1 });
}
// la forme de chaque objet fixe, dessinée seule : ses pixels encore visibles sur l'image reçoivent son contour
function masques() {
  const seul = dessin => { const m = new Vue(AL, AH, OX0, OY0, U); dessin(m); return m; };
  const ecrans = (m, p) => { for (const e of ECRANS) if (e.p === p) m.boite(e.x, 1.59, .91, e.w, .09, e.h, 0); };
  return [
    [MUR_, seul(m => m.boite(1.55, 0, 1.05, 5.4, .17, 1.6, 0))],
    [MODELE_, seul(m => m.boite(.08, .08, 0, .85, .8, 2.15, 0))],
    [ARCHIVES_, seul(m => m.boite(ARCHIVES[0], ARCHIVES[1], 0, ARCHIVES[2] - ARCHIVES[0], ARCHIVES[3] - ARCHIVES[1], 1.05, 0))],
    [PRIM_, seul(antenne)],
    [PC_, seul(m => ecrans(m, 'ia'))],
    [ROUTINE_, seul(m => ecrans(m, 'routine'))],
  ];
}

// ---------- chemins autour des meubles ----------
function grille(obst, pas = .2, marge = .14) {
  const nx = Math.round(SX / pas), ny = Math.round(SY / pas), libre = new Uint8Array(nx * ny).fill(1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + .5) * pas, y = (j + .5) * pas; if (obst.some(o => x > o[0] - marge && x < o[2] + marge && y > o[1] - marge && y < o[3] + marge)) libre[j * nx + i] = 0; }
  const cel = p => [borne(Math.floor(p[0] / pas), 0, nx - 1), borne(Math.floor(p[1] / pas), 0, ny - 1)], ok = p => { const [i, j] = cel(p); return !!libre[j * nx + i]; };
  const voit = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / pas * 3); for (let i = 1; i < n; i++) if (!ok([mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)])) return false; return true; };
  const pres = p => { if (ok(p)) return p; let m = 1e9, r = p; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (libre[j * nx + i]) { const q = [(i + .5) * pas, (j + .5) * pas], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < m) { m = d; r = q; } } return r; };
  return (a, b) => {
    const A = pres(a), B = pres(b), [ai, aj] = cel(A), [bi, bj] = cel(B), dep = aj * nx + ai, but = bj * nx + bi;
    const cout = new Float32Array(nx * ny).fill(1e9), d = new Int32Array(nx * ny).fill(-1), ouv = [dep], est = n => Math.hypot(n % nx - bi, (n / nx | 0) - bj); cout[dep] = 0;
    while (ouv.length) {
      let m = 0; for (let i = 1; i < ouv.length; i++) if (cout[ouv[i]] + est(ouv[i]) < cout[ouv[m]] + est(ouv[m])) m = i;
      const n = ouv.splice(m, 1)[0]; if (n === but) break; const i = n % nx, j = n / nx | 0;
      for (const [u, w] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const I = i + u, J = j + w; if (I < 0 || J < 0 || I >= nx || J >= ny || !libre[J * nx + I] || (u && w && (!libre[j * nx + I] || !libre[J * nx + i]))) continue; const k = J * nx + I, c = cout[n] + Math.hypot(u, w); if (c < cout[k]) { if (cout[k] > 1e8) ouv.push(k); cout[k] = c; d[k] = n; } }
    }
    let pts = [B]; for (let n = but; n !== dep && d[n] >= 0; n = d[n]) pts.unshift([(d[n] % nx + .5) * pas, (d[n] / nx | 0) * pas + pas / 2]); pts[0] = A;
    const r = [a]; if (A !== a) r.push(A); for (let i = 0; i < pts.length - 1;) { let j = pts.length - 1; while (j > i + 1 && !voit(pts[i], pts[j])) j--; r.push(pts[j]); i = j; } if (B !== b) r.push(b); return r;
  };
}
const longueur = p => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
function surChemin(p, d) { // position et cap après d mètres
  for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], n = Math.hypot(dx, dy); if (d <= n || i === p.length - 1) { const k = n ? borne(d / n) : 1; return { x: p[i - 1][0] + dx * k, y: p[i - 1][1] + dy * k, cap: Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8 & 7 }; } d -= n; }
  return { x: p[0][0], y: p[0][1], cap: 2 };
}

// ---------- ce que disent les consultations ----------
// gares repères, du nord au sud, pour placer un tronçon sur le plan du mur
const GARES = [['aeroport', 0], ['mitry', 0], ['aulnay', 1], ['la plaine', 2], ['gare du nord', 3], ['chatelet', 4], ['denfert', 5], ['cite universitaire', 6], ['arcueil', 6], ['bourg-la-reine', 7], ['robinson', 7], ['croix de berny', 8], ['antony', 8], ['massy', 9], ['palaiseau', 9], ['guichet', 10], ['orsay', 10], ['saint-remy', 11]];
const sansAccent = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const rang = nom => { const n = sansAccent(nom).toLowerCase(), g = GARES.find(([k]) => n.includes(k)); return g ? g[1] : null; };
const pourEcran = (s, max = 20) => [...sansAccent(s).toUpperCase()].filter(c => ABC[c]).join('').slice(0, max);
// le service coupe les longs résultats : d'un JSON tronqué, on relit les champs entiers qui restent
const champs = (s, re) => [...s.matchAll(re)].map(m => m.slice(1).map(x => { try { return JSON.parse(`"${x}"`); } catch { return x; } }));
const CH = '"((?:[^"\\\\]|\\\\.)*)"';
function objet(r) {
  if (typeof r !== 'string') return r || {};
  try { const o = JSON.parse(r); return o && typeof o === 'object' ? o : { texte: o }; } catch { /* tronqué */ }
  const o = { tronque: true };
  const titres = champs(r, new RegExp(`"titre": ?${CH}(?:, ?"message": ?"((?:[^"\\\\]|\\\\.)*))?`, 'g'));
  if (r.includes('"incidents_en_cours"')) o.incidents_en_cours = titres.map(([titre, message]) => ({ titre, message }));
  if (r.includes('"passages"')) {
    const gare = champs(r, new RegExp(`"gare": ?${CH}`, 'g'))[0]?.[0];
    o.gare = gare; o.passages = { '': champs(r, new RegExp(`"heure": ?${CH}, ?"vers": ?${CH}(, ?"retarde": ?true)?`, 'g')).map(([heure, vers, tard]) => ({ heure, vers, retarde: !!tard })) };
  }
  return o;
}
function lireTrafic(e) {
  const r = objet(e.resultat), L = r.incidents_en_cours || r.incidents || [];
  return { incidents: L.map(i => {
    const titre = String(i.titre || ''), tout = `${titre} ${i.message || ''}`, bouts = titre.replace(/^.*?:\s*/, '').split('<>');
    const de = bouts[0]?.replace(/^\s*\S*(ruption|turbation)\S*\s+/i, '').trim(), a = bouts[1]?.trim();
    return { titre, coupe: /interrompu|interruption/i.test(tout), de, a, i: de ? rang(de) : null, j: a ? rang(a) : null };
  }), su: r.incidents_en_cours !== undefined || r.incidents !== undefined };
}
function lireDeparts(e) {
  const r = objet(e.resultat), P = r.passages || {};
  return { gare: r.gare || e.arguments?.gare || '', coupes: r.sens_interrompus || [], trains: Object.values(P).flat().sort((a, b) => a.heure < b.heure ? -1 : 1) };
}

// ---------- le terminal ----------
const STYLE = `
.sd-pli{position:absolute;left:0;top:0;z-index:30;pointer-events:none;width:42px;height:33px}
.sd{position:relative;width:100%;max-width:1100px;margin:0 auto}
.sd canvas{display:block;width:100%;aspect-ratio:${AL}/${AH}}
.sd-ouvrir{position:absolute;transform:translate(-50%,-100%);white-space:nowrap;min-height:34px;padding:5px 12px;font:13px/1.2 ${POLICE};color:#000;background:#fff;border:1.4px solid #000;border-radius:14px 9px 15px 10px/10px 15px 9px 14px;text-decoration:none;cursor:pointer}
.sd-ouvrir:hover,.sd-ouvrir:focus-visible{background:${JAUNE}}
.sd-objet{position:absolute;width:30px;height:30px;transform:translate(-50%,-50%);opacity:0;pointer-events:none;border:0;padding:0;background:none}
.sd-bulle{position:absolute;z-index:2;box-sizing:border-box;width:max-content;max-width:min(270px,90%);padding:9px 12px;background:#fff;color:#000;border:2px solid #000;border-radius:6px;box-shadow:3px 3px 0 rgba(0,0,0,.18);font:12.5px/1.55 ${POLICE};pointer-events:none}
.sd-bulle b{display:block;font-size:14px}.sd-bulle i{display:block;margin-top:4px;font-style:normal;font-weight:700}
.sd-bulle[hidden]{display:none}
.sd-term{position:absolute;inset:4% 7%;z-index:3;display:flex;flex-direction:column;box-sizing:border-box;background:#031006;border:10px solid #23282b;border-radius:22px;box-shadow:0 0 0 2px #000,inset 0 0 60px rgba(0,0,0,.9);color:#5dff8a;font:14px/1.55 ui-monospace,'Courier New',Menlo,Consolas,monospace;text-shadow:0 0 6px rgba(93,255,138,.65);overflow:hidden}
.sd-term::after{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 1px,transparent 1px 3px),radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.45))}
.sd-barre{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:2px 4px 2px 14px;border-bottom:1px dashed #2d7a45}
.sd-barre button{min-width:44px;min-height:40px;background:none;border:0;color:#5dff8a;font:700 18px ui-monospace,monospace;cursor:pointer;text-decoration:none}
.sd-barre button:focus-visible{outline:1px solid #5dff8a;outline-offset:-4px}
.sd-lignes{flex:1;overflow:auto;overscroll-behavior:contain;padding:8px 14px 12px;white-space:pre-wrap;overflow-wrap:anywhere}
.sd-lignes div{padding-left:9ch;text-indent:-9ch}
.sd-lignes .sd-q{color:#eaffee;margin-top:8px}.sd-lignes .sd-err{color:#ffb347}.sd-lignes .sd-sous{color:#37c463}
.sd-curseur{display:inline-block;width:.65em;height:1.1em;vertical-align:-.2em;background:#5dff8a;animation:sd-cli 1s steps(1) infinite}
@keyframes sd-cli{50%{opacity:0}}
@media(max-width:700px){.sd-term{position:fixed;inset:3% 3%;border-width:6px;font-size:12.5px}.sd-ouvrir{position:static;transform:none;display:block;margin:6px auto 0;font-size:13px}}
@media(prefers-reduced-motion:reduce){.sd-curseur{animation:none}}`;
const duree = ms => ms == null ? '' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const jetons = t => typeof t === 'object' && t ? t.total_tokens : t;
const court = (x, n = 260) => { const s = typeof x === 'string' ? x : JSON.stringify(x) ?? ''; return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const args = a => Object.entries(a || {}).map(([k, v]) => `${k}=${court(v, 60)}`).join(', ');
function lignesDe(e) { // [classe, texte]
  if (e.genre === 'routine') return [['', e.servie ? `ROUTINE  fiche trouvée${e.reconnue_par ? ' (' + e.reconnue_par + ')' : ''} : réponse sans IA` : `ROUTINE  ne répond pas${e.refus ? ' : ' + e.refus : ''}, l'agent IA prend la suite`]];
  if (e.genre === 'llm_debut') return [['sd-sous', 'IA       appel envoyé, en attente…']];
  if (e.genre === 'llm') return [['', `IA       ${e.modele || 'modèle'} a répondu${e.ms != null ? ' en ' + duree(e.ms) : ''}${jetons(e.tokens) ? ' · ' + jetons(e.tokens) + ' jetons' : ''}`]];
  if (e.genre !== 'outil' || e.nom === 'publier') return [];
  const L = [['', `OUTIL    ${e.nom}(${args(e.arguments)})${e.par === 'preparation' ? '  [préparé par le code]' : e.par === 'routine' ? '  [routine]' : ''}`]], r = objet(e.resultat);
  if (r.erreur) L.push(['sd-err', `         ↳ ${r.erreur}`]);
  else if (e.nom === 'etat_trafic' && lireTrafic(e).su) { const T = lireTrafic(e).incidents; L.push(['sd-sous', `         ↳ ${T.length ? (r.tronque ? 'au moins ' : '') + T.length + ' incident(s) en cours' : 'aucun incident en cours'}`]); for (const i of T) L.push(['sd-sous', `           ${i.titre}`]); }
  else if (e.nom === 'prochains_passages' && r.passages) { const D = lireDeparts(e); L.push(['sd-sous', `         ↳ ${D.trains.length ? D.trains.map(t => `${t.heure} ${t.vers}${t.retarde ? ' (retardé)' : ''}`).join(' · ') : 'aucun train annoncé'}`]); if (D.coupes.length) L.push(['sd-err', `           sens interrompu : ${D.coupes.join(', ')}`]); }
  else L.push(['sd-sous', `         ↳ ${court(e.resultat)}`]);
  return L;
}

// ---------- une salle ----------
window.SalleDirect = function (hote) {
  if (!document.getElementById('sd-style')) { const s = document.createElement('style'); s.id = 'sd-style'; s.textContent = STYLE; document.head.append(s); }
  const el = (n, c, s) => { const e = document.createElement(n); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
  const racine = el('div', 'sd'), cv = el('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'La salle de contrôle : un agent IA et une routine travaillent sur la question posée');
  const ouvrir = el('button', 'sd-ouvrir', 'ouvrir l’écran de l’agent'); ouvrir.type = 'button'; ouvrir.setAttribute('aria-haspopup', 'dialog');
  racine.append(cv, ouvrir); hote.append(racine);
  const F = decor(), v = Object.create(F.v), N = AL * AH;
  v.col = new Int32Array(N); v.prof = new Float32Array(N); const VA = new Uint8Array(N), qui_ = new Uint8Array(N), actifs = new Set();
  const tampon = el('canvas'); tampon.width = AL; tampon.height = AH; const tg = tampon.getContext('2d'), image = tg.createImageData(AL, AH), pix = new Uint32Array(image.data.buffer);
  const g = cv.getContext('2d'), chemin = grille([...OBS_SALLE, ARCHIVES]);
  const A = (x, y, z = 0) => v.ecran(x, y, z).map(n => n * 2); // coordonnées du dessin au trait : deux par pixel
  ouvrir.style.left = '80%'; ouvrir.style.top = '95%';

  const AGENT = Object.assign(allure(5), { id: 'sd-agent', peau: PEAU[1], chev: CHEV[0], haut: 0x3E7CB1, bas: 0x34343C, coupe: 1, sac: 0, manteau: false, valise: 0, bonnet: 0, casque: 1 });
  const ROBOT = { id: 'sd-robot', robot: 1, taille: 1 };
  const COLL1 = Object.assign(allure(12), { id: 'sd-c1', haut: 0xE8A33C, chev: CHEV[4], coupe: 2, sac: 0, valise: 0, bonnet: 0, manteau: false });
  const COLL2 = Object.assign(allure(31), { id: 'sd-c2', haut: 0x8E6BB5, chev: CHEV[3], peau: PEAU[2], coupe: 0, sac: 0, valise: 0, bonnet: 0, manteau: false });
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // la ronde du collègue
  const RONDE = [];
  { let p = [4.65, 3.6]; for (const [x, y, d, pose, cap] of [[1.15, 1.9, 3, 'debout', 4], [1.15, 1.9, 2.5, 'tasse', 1], [4.4, 4.5, 5, 'tasse', 6], [7.4, 4.9, 3, 'tel', 3], [4.65, 3.6, 4, 'debout', 5]]) { const c = chemin(p, [x, y]); RONDE.push({ c, l: longueur(c), marche: longueur(c) / 1.5, d, pose, cap }); p = [x, y]; } }
  const TOUR = RONDE.reduce((s, r) => s + r.marche + r.d, 0);
  function ronde(t) { let u = t % TOUR; for (const r of RONDE) { if (u < r.marche) return { ...surChemin(r.c, u * 1.5), pose: 'marche', im: Math.floor(u * 3.2) & 3 }; u -= r.marche; if (u < r.d) { const f = r.c.at(-1); return { x: f[0], y: f[1], cap: r.cap, pose: r.pose, im: Math.floor(t * .9) & 1 }; } u -= r.d; } }

  // le message publié sort de la salle et va se poser dans la bulle de la page
  const DUREE_VOL = 1100;
  let envoi = null; // la réponse qui attend son message
  function livre() { if (!envoi) return; const e = envoi; envoi = null; clearTimeout(e.secours); e.pli?.remove(); e.arrivee?.(); }
  function envole(qui) {
    const e = envoi; if (!e || e.pli) return;
    const r = cv.getBoundingClientRect(), b = e.vers.getBoundingClientRect(), k = r.width / (AL * 2), [x, y] = A(...(qui === 'robot' ? [5.7, 2, 1.2] : [3.1, 2, 1.2]));
    if (calme || !r.width || !cv.animate) return livre();
    const de = [r.left + scrollX + x * k, r.top + scrollY + y * k], a = [b.left + scrollX + b.width / 2, b.top + scrollY + b.height / 2];
    const p = e.pli = el('div', 'sd-pli'); p.setAttribute('aria-hidden', 'true');
    p.innerHTML = '<svg viewBox="-16 -14 36 28" width="42" height="33"><path d="M17 0L-13-11-5 0-13 11Z" fill="#FFFDF8" stroke="' + VERT + '" stroke-width="2" stroke-linejoin="round"/></svg>';
    document.body.append(p);
    const point = u => [mix(de[0], a[0], u), mix(de[1], a[1], u) - Math.sin(u * Math.PI) * 60];
    const images = []; for (let i = 0; i <= 24; i++) { const u = doux(i / 24), [px, py] = point(u), [qx, qy] = point(Math.min(1, u + .02)), [ox, oy] = point(Math.max(0, u - .02)); images.push({ transform: `translate(${px - 21}px,${py - 16}px) rotate(${Math.atan2(qy - oy, qx - ox)}rad) scale(${i > 20 ? 1 - (i - 20) * .15 : 1})` }); }
    p.animate(images, { duration: DUREE_VOL, fill: 'forwards' }).onfinish = () => { if (envoi === e) livre(); };
  }

  // ---------- la file des actions ----------
  const PLACES = { bureau: { p: POSTES.ia.chaise, cap: 6 }, plan: { p: [2.7, .95], cap: 6 }, tableau: { p: [4.35, .95], cap: 6 }, archives: { p: [7.55, 2.35], cap: 0 } };
  let t = 0, file = [], act = null, pos = POSTES.ia.chaise, vues = 0, attente = null, depuis = null, fige = null, modele = null;
  let mur = { sorte: 'veille' }, journal = [];
  const note = (texte, c = ENCRE) => { journal.push({ texte, c }); if (journal.length > 5) journal.shift(); };
  const ajoute = a => { if (file.length > 8) file.shift(); file.push(a); };
  function suivante() {
    const a = file.shift(); if (!a) return;
    const ou = PLACES[a.lieu || 'bureau'], route = ou.p === pos ? [pos, pos] : chemin(pos, ou.p);
    act = { ...a, ou, route, marche: calme ? 0 : longueur(route) / VITESSE, t0: t, fait: false }; pos = ou.p;
  }
  const arrive = () => act && t - act.t0 >= act.marche;
  const age = () => act ? t - act.t0 - act.marche : 0;
  function avance() {
    if (!act) return suivante();
    if (!arrive()) return;
    if (!act.fait) { act.fait = true; act.debut?.(); }
    // une action tenue (l'attente) ne cède que si la suite est connue
    if (act.tenue ? file.length && age() > .8 : age() >= act.d) { act.fin?.(); act = null; suivante(); }
  }

  const A_ = {
    recevoir: () => ({ sorte: 'recevoir', d: 1.1, qui: 'robot', mot: 'une question arrive' }),
    fiches: tenue => ({ sorte: 'fiches', d: 1.3, tenue, qui: 'robot', mot: 'cherche une fiche' }),
    travaille: () => ({ sorte: 'penser', d: 1, tenue: true, qui: 'agent', mot: 'travaille sur la question' }),
    penser: tenue => ({ sorte: 'penser', ia: true, d: 1.2, tenue, qui: 'agent', mot: tenue ? 'réfléchit avec l’IA' : 'rédige avec l’IA' }),
  };
  function depuisEtape(e) {
    if (e.genre === 'llm_debut') { if (act?.sorte === 'penser' && act.tenue && !file.length) return; return ajoute(A_.penser(true)); }
    if (e.genre === 'llm') { if (e.modele) modele = e.modele; if (!vues) ajoute(A_.penser(false)); if (file.length) file.at(-1).ms = e.ms; else if (act?.sorte === 'penser') act.ms = e.ms; return note(`IA : ${duree(e.ms) || 'réponse'}`, BLEU); }
    if (e.genre === 'routine') {
      if (act?.sorte === 'fiches') act.tenue = false; else { if (act?.sorte === 'penser') act.tenue = false; ajoute(A_.fiches(false)); }
      return ajoute({ sorte: e.servie ? 'trouvee' : 'passe', d: 1.1, qui: 'robot', mot: e.servie ? 'fiche trouvée !' : 'pas de fiche : à l’IA', debut: () => note(e.servie ? 'routine : fiche trouvée' : 'routine : passe la main', VERT) });
    }
    if (e.genre !== 'outil' || e.nom === 'publier') return;
    const routine = e.par === 'routine', code = e.par === 'preparation';
    const a = { sorte: 'outil', d: 2.3, qui: routine ? 'robot' : 'agent', prim: false };
    if (e.nom === 'etat_trafic') Object.assign(a, { lieu: 'plan', prim: true, mot: 'vérifie le trafic', debut: () => { mur = { sorte: 'trafic', t, ...lireTrafic(e) }; note('trafic consulté', ROUGE); } });
    else if (e.nom === 'prochains_passages') Object.assign(a, { lieu: 'tableau', prim: true, mot: 'relève les prochains trains', debut: () => { mur = { sorte: 'departs', t, ...lireDeparts(e) }; note('prochains trains relevés', ROUGE); } });
    else if (e.nom === 'duree_habituelle') Object.assign(a, { lieu: 'archives', mot: 'fouille les archives', debut: () => note('pannes passées comparées', ENCRE) });
    else Object.assign(a, { lieu: 'bureau', mot: e.nom, debut: () => note(String(e.nom), ENCRE) });
    if (routine) delete a.lieu;
    if (code) a.mot = `${a.mot} (préparé par le code)`;
    if (act?.tenue) act.tenue = false;
    ajoute(a);
  }

  // ---------- terminal ----------
  const lignes = []; let terminal = null, zone = null;
  const heure = () => new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris' });
  function ligne(c, texte) { lignes.push([c, texte]); if (lignes.length > 300) lignes.shift(); if (zone) { ecrire(c, texte); zone.scrollTop = zone.scrollHeight; } }
  function ecrire(c, texte) { zone.insertBefore(el('div', c, texte), zone.lastElementChild); }
  function ouvre() {
    if (terminal) return;
    terminal = el('div', 'sd-term'); terminal.setAttribute('role', 'dialog'); terminal.setAttribute('aria-label', 'Le détail de ce que fait l’agent');
    const barre = el('div', 'sd-barre'), x = el('button', null, '[x]'); x.type = 'button'; x.setAttribute('aria-label', 'Fermer'); x.onclick = () => ferme(); barre.append(el('span', null, 'POSTE DE L’AGENT — MODDO'), x);
    zone = el('div', 'sd-lignes'); zone.setAttribute('aria-live', 'polite'); const fin = el('div'); fin.append('> ', el('span', 'sd-curseur')); zone.append(fin);
    if (!lignes.length) ecrire('sd-sous', 'En attente d’une question.'); for (const [c, s] of lignes) ecrire(c, s);
    terminal.append(barre, zone); racine.append(terminal); zone.scrollTop = zone.scrollHeight; x.focus({ preventScroll: true });
  }
  function ferme(reprend = true) { if (!terminal) return; terminal.remove(); terminal = zone = null; if (reprend) ouvrir.focus({ preventScroll: true }); }
  // un clic hors de l'écran vert le ferme ; dans la salle, ce clic ne déclenche rien d'autre
  let avaler = false;
  const dehors = e => { avaler = false; if (!terminal || terminal.contains(e.target)) return; avaler = racine.contains(e.target); ferme(false); };
  const sansSuite = e => { if (avaler) { e.stopPropagation(); e.preventDefault(); avaler = false; } };
  document.addEventListener('pointerdown', dehors, true); document.addEventListener('click', sansSuite, true);
  ouvrir.onclick = ouvre;

  // ---------- les infos au survol ----------
  const bulle = el('div', 'sd-bulle'); bulle.id = 'sd-bulle-' + Math.random().toString(36).slice(2, 7); bulle.setAttribute('role', 'tooltip'); bulle.hidden = true; racine.append(bulle);
  let vise = 0, ancre = null;
  const faitQuoi = n => actifs.has(n) && act ? act.mot : '';
  function infos(n) { // [titre, ce que c'est, ce qui se passe]
    const wall = mur.sorte === 'departs' ? `Affiché : prochains trains à ${mur.gare}` : mur.sorte === 'trafic' && mur.su ? `Affiché : ${mur.incidents.length ? mur.incidents[0].titre.replace(/^.*?:\s*/, '').replace('<>', '–') : 'aucun incident en cours'}` : '';
    return {
      [AGENT_]: ['Agent IA', 'Écrit la réponse quand la routine ne sait pas.', faitQuoi(AGENT_) ? `En ce moment : ${faitQuoi(AGENT_)}` : 'Au repos'],
      [ROUTINE_]: ['Routine', 'Répond sans IA aux questions courantes, avec une réponse écrite.', faitQuoi(ROUTINE_) ? `En ce moment : ${faitQuoi(ROUTINE_)}` : 'Au repos'],
      [MUR_]: ['Écrans de la ligne', 'Le trafic et les prochains trains du RER B.', wall],
      [MODELE_]: ['Modèle d’IA', 'Il tourne à distance ; l’agent lui envoie la question.', modele || (actifs.has(MODELE_) ? 'Appel en cours' : '')],
      [ARCHIVES_]: ['Archives', 'Les pannes passées, pour estimer une durée.', actifs.has(ARCHIVES_) ? 'Consultation en cours' : ''],
      [PRIM_]: ['Données PRIM', 'Trafic et horaires d’Île-de-France Mobilités.', actifs.has(PRIM_) ? 'Réception en cours' : ''],
    }[n];
  }
  function montre(n, x, y) { // x, y : dans la salle, en pixels d'écran
    vise = n; ancre = [x, y]; const i = infos(n); if (!i) { bulle.hidden = true; return; }
    const cle = i.join('|'); if (bulle.dataset.cle !== cle) { bulle.dataset.cle = cle; bulle.textContent = ''; bulle.append(el('b', null, i[0]), i[1]); if (i[2]) bulle.append(el('i', null, i[2])); }
    bulle.hidden = false; const l = racine.clientWidth, w = bulle.offsetWidth, h = bulle.offsetHeight;
    bulle.style.left = borne(x + 16 + w < l ? x + 16 : x - 16 - w, 0, Math.max(0, l - w)) + 'px'; bulle.style.top = (y - h - 12 > 0 ? y - h - 12 : y + 18) + 'px';
  }
  const cache = () => { vise = 0; ancre = null; bulle.hidden = true; };
  function sous(e) { // l'objet sous le pointeur, avec quelques pixels de marge
    const r = cv.getBoundingClientRect(), px = Math.floor((e.clientX - r.left) / r.width * AL), py = Math.floor((e.clientY - r.top) / r.height * AH);
    for (let d = 0; d <= 3; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { const x = px + i, y = py + j; if (x >= 0 && y >= 0 && x < AL && y < AH && qui_[y * AL + x]) return [qui_[y * AL + x], e.clientX - r.left, e.clientY - r.top]; }
    return [0];
  }
  cv.addEventListener('pointermove', e => { const [n, x, y] = sous(e); cv.style.cursor = n ? 'pointer' : 'default'; vise = n; if (n && n !== PC_) montre(n, x, y); else bulle.hidden = true; });
  cv.addEventListener('pointerleave', cache);
  cv.addEventListener('click', e => { const [n, x, y] = sous(e); if (n === PC_) { cache(); ouvre(); } else if (n) montre(n, x, y); else cache(); });
  // au clavier : un bouton invisible par objet, qui ouvre la même fiche
  for (const [n, p] of [[AGENT_, [3, 2.95, 1.2]], [ROUTINE_, [6.15, 2.95, 1.2]], [MUR_, [4.2, .1, 2]], [MODELE_, [.5, .5, 1.6]], [ARCHIVES_, [8.3, 2.35, .7]], [PRIM_, [6.75, .14, 3.08]]]) {
    const b = el('button', 'sd-objet'), [x, y] = A(...p); b.type = 'button'; b.setAttribute('aria-label', infos(n)[0]); b.setAttribute('aria-describedby', bulle.id); b.style.left = x / (AL * 2) * 100 + '%'; b.style.top = y / (AH * 2) * 100 + '%';
    b.onfocus = () => montre(n, b.offsetLeft, b.offsetTop); b.onblur = cache; racine.append(b);
  }
  const touches = e => { if (e.key === 'Escape') { ferme(); cache(); } }; addEventListener('keydown', touches);

  // ---------- les pixels ----------
  function poser(s, x, y, objet = 0) {
    const [X, Y] = v.ecran(x, y, 0), ox = Math.round(X) - s.ox, oy = Math.round(Y) - s.oy, D = v.P(x, y, 0);
    for (let j = 0; j < s.h; j++) { const py = oy + j; if (py < 0 || py >= AH) continue; for (let i = 0; i < s.l; i++) { const c = s.col[j * s.l + i], px = ox + i; if (c < 0 || px < 0 || px >= AL) continue; const k = py * AL + px, d = D + s.prof[j * s.l + i]; if (d < v.prof[k]) continue; v.col[k] = c; v.prof[k] = d; VA[k] = 255; qui_[k] = objet; } }
  }
  function ombre(x, y, r) {
    const [X, Y] = v.ecran(x + r * .25, y - r * .15, 0), rx = r * v.R, D = v.P(x, y, 0);
    for (let py = Math.floor(Y - rx / 2); py <= Y + rx / 2; py++) for (let px = Math.floor(X - rx); px <= X + rx; px++) { const a = (px + .5 - X) / rx, b = (py + .5 - Y) / (rx / 2); if (a * a + b * b > 1 || px < 0 || py < 0 || px >= AL || py >= AH) continue; const i = py * AL + px; if (v.col[i] >= 0 && Math.abs(v.prof[i] - D) < r * 1.4) v.col[i] = ton(v.col[i], .76); }
  }
  const qui = (a, x, y, cap, pose, im = 0, objet = 0) => { ombre(x, y, .33); poser(sprite(a, U, cap, pose, im), x, y, objet); };

  // le mur d'écrans, repeint selon la dernière consultation
  const X0 = 1.68, LM = 82, HM = 27, Z0 = 1.17;
  function murEcrans() {
    const cli = Math.floor(t * 2.5) % 2, m = mur, k = borne((t - (m.t || 0)) / 1.2);
    const px = r => 5 + r * 6.6, coupes = m.sorte === 'trafic' ? m.incidents : [];
    v.gauche(X0, .17, Z0, LM / 16, HM / 20, (x, z) => {
      const i = Math.floor((x - X0) * 16), j = HM - 1 - Math.floor((z - Z0) * 20);
      if (j < 7) return m.sorte === 'trafic' && coupes.length ? 0x5C2326 : 0x1B3A5C;
      if (m.sorte === 'departs') return j === 13 || j === 20 ? 0x2B2B1E : 0x14140F;
      if (j >= 9 && j <= 13 && i >= 5 && i <= 78) {
        if ((i - 5) % 6.6 < 1.6 && j > 9 && j < 13) return 0xFFFFFF;
        if (j === 11) {
          if (m.sorte === 'trafic') {
            const c = coupes.find(c => c.i != null && c.j != null && i >= px(Math.min(c.i, c.j)) && i <= px(Math.max(c.i, c.j)));
            if (c) return cli ? (c.coupe ? 0xFF6B57 : 0xFFC24A) : (c.coupe ? 0x8E3A34 : 0x8A6A2A);
            if (i > 5 + 73 * k) return 0x3A4C63;
            return coupes.length ? 0xD9B25A : m.su ? 0x6FE0A2 : 0x6AA9E0;
          }
          return Math.abs(i - (5 + (t * 14) % 74)) < 4 ? 0xCFE8FF : 0x4F86B8;
        }
      }
      return (i + j) % 8 === 0 ? 0x1A2F45 : 0x14263A;
    }, 1);
    const T = (s, i, j, c) => v.texte(s, X0 + i / 16, .173, Z0 + HM / 20 - (j + .5) / 20, c);
    if (m.sorte === 'departs') {
      T(pourEcran(m.gare, 19), 3, 0, 0xFFFFFF);
      const L = m.trains.slice(0, 3).map(x => [pourEcran(`${x.heure} ${x.vers}`, 19), x.retarde ? 0xFFB04A : 0xF9D65C]);
      for (const s of m.coupes) if (L.length < 3) L.push([pourEcran(`${s} : INTERROMPU`, 19), 0xFF8A78]);
      L.forEach(([s, c], n) => { if (t - m.t > n * .35) T(s, 3, 7 + n * 7, c); });
    } else if (m.sorte === 'trafic') {
      const c = coupes[0];
      T(!m.su ? 'RER B' : c ? (c.coupe ? 'INTERRUPTION' : 'PERTURBATION') : 'RER B : OK', 3, 0, c ? (cli ? 0xFF9A88 : 0xE0604F) : 0x6FE0A2);
      if (c && c.de && k >= 1) { T(pourEcran(c.de), 3, 15, 0xFFFFFF); if (c.a) T(pourEcran('> ' + c.a), 11, 21, 0xFFFFFF); }
    } else T('RER B', 3, 0, 0xFFFFFF);
  }

  function pixels() {
    v.col.set(F.col); v.prof.set(F.prof); VA.set(F.a); qui_.fill(0);
    const ici = arrive() ? act : null, pense = ici?.sorte === 'penser', robotActif = !!ici && ici.qui === 'robot';
    ecransVivants(v, { t, panne: false, ia: pense || ici?.sorte === 'publier', routine: robotActif, nee: true, recu: 0, faitIA: 0, faitR: 0 });
    murEcrans(); chat(v, t);
    const im = n => Math.floor(t * n) & 1;
    // l'agent : en route, à un poste, ou à son bureau
    if (act && !arrive()) { const p = surChemin(act.route, (t - act.t0) * VITESSE); qui(AGENT, p.x, p.y, p.cap, 'marche', Math.floor(t * 7) & 3, AGENT_); }
    else {
      const ou = act?.ou || PLACES.bureau, bureau = ou === PLACES.bureau;
      const pose = bureau ? (pense || ici?.sorte === 'publier' ? 'frappe' : 'assis') : ici?.lieu === 'archives' ? 'frappe' : 'debout';
      qui(AGENT, ...ou.p, ou.cap, pose === 'frappe' && !bureau ? 'tel' : pose, bureau ? im(pense ? 9 : 3) : 0, AGENT_);
    }
    const fiches = robotActif && (ici.sorte === 'fiches' || ici.sorte === 'outil' || ici.sorte === 'publier');
    qui(ROBOT, ...POSTES.routine.chaise, robotActif ? (ici.sorte === 'passe' ? 4 : 6) : 2, fiches ? 'frappe' : 'assis', im(robotActif ? 10 : 1.5), ROUTINE_);
    qui(COLL2, 5.9, 6.35, 6, t % 8 < 5 ? 'frappe' : 'assis', im(6));
    const r = ronde(t); qui(COLL1, r.x, r.y, r.cap, r.pose, r.im);
    // les fiches de la routine, feuilletées
    if (ici?.sorte === 'fiches') for (let i = 0; i < 4; i++) { const u = (t * 2.4 + i / 4) % 1; v.boite(5.25 + u * .5, 2.05, .8 + Math.sin(u * Math.PI) * .55, .24, .28, .03, i % 2 ? 0xFFF3B0 : 0xFFFDF5, { ombre: 0 }); }
    else for (let i = 0; i < 5; i++) v.boite(5.2 + i * .07, 2.05, .77, .05, .3, .16, i % 2 ? 0xFFF3B0 : 0xFFFDF5, { ombre: 0 });
    // le dossier passé d'un bureau à l'autre
    if (ici?.sorte === 'passe') { const u = doux(age() / 1); v.boite(mix(5.3, 4, u), 2, .9 + Math.sin(u * Math.PI) * .9, .34, .4, .05, 0xFFF3B0, { ombre: 0 }); }
    // le tiroir des archives et ses dossiers
    if (ici?.lieu === 'archives') { const o = doux(age() / .4) * .45; v.boite(ARCHIVES[0] - o, 2, .55, o + .05, .7, .22, 0xB7C4CC, { ombre: 0 }); for (let i = 0; i < 3; i++) v.boite(ARCHIVES[0] - o + .08, 2.08 + i * .2, .77, .28, .08, .14 + (Math.floor(t * 3) % 3 === i ? .16 : 0), [0xF2B42E, 0xD9574A, 0x4E9A6A][i], { ombre: 0 }); }
    // les paquets sur le câble entre le bureau et la baie : un appel au modèle est en cours
    const cable = [[2.2, 1.5], [1.35, 1.2], [.95, .55]];
    for (let i = 0; i < cable.length - 1; i++) v.os([...cable[i], .03], [...cable[i + 1], .03], .025, 0x2A2F39);
    if (pense) for (let n = 0; n < 6; n++) { const u = (t * .7 + n / 6) % 1, k = n % 2 ? u : 1 - u, p = surChemin(cable, k * longueur(cable)); v.boule(p.x, p.y, .1, .075, n % 2 ? 0x57C7FF : 0xF9D65C, { plat: 1 }); }
    if (pense) for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) if (bruit2(i + k * 9, Math.floor(t * 12)) > .35) v.boite(.22 + k * .2, .89, .2 + i * .2, .1, .02, .08, k === 1 ? 0x57C7FF : 0x6FE0A2, { ombre: 0 });
    // qui travaille vraiment, là, maintenant
    actifs.clear();
    if (act && act.qui === 'agent' && act.sorte !== 'erreur') actifs.add(AGENT_);
    if (robotActif) actifs.add(ROUTINE_);
    if (ici?.sorte === 'outil') actifs.add(MUR_);
    if (pense && act.ia) actifs.add(MODELE_);
    if (ici?.lieu === 'archives') { actifs.add(ARCHIVES_); actifs.delete(MUR_); }
    if (ici?.prim) actifs.add(PRIM_);
    if (ici && act.qui === 'agent' && (pense || ici.sorte === 'publier')) actifs.add(PC_);
    contours();
    for (let i = 0; i < N; i++) pix[i] = v.col[i] < 0 ? 0 : abgr(v.col[i], VA[i]); tg.putImageData(image, 0, 0);
  }

  // le contour de jeu vidéo : les numéros d'objet, puis un liseré tout autour de chacun
  function contours() {
    for (const [n, m] of F.masques) for (let i = 0; i < N; i++) if (!qui_[i] && m.col[i] >= 0 && m.prof[i] >= v.prof[i] - .12) qui_[i] = n;
    const bat = calme || Math.floor(t * 3) % 2;
    const lisere = (n, c, r) => { for (let i = 0; i < N; i++) {
      if (qui_[i] === n) continue; const x = i % AL, y = i / AL | 0;
      if ((x >= r && qui_[i - r] === n) || (x < AL - r && qui_[i + r] === n) || (y >= r && qui_[i - r * AL] === n) || (y < AH - r && qui_[i + r * AL] === n) || (r > 1 && ((x && qui_[i - 1] === n) || (x < AL - 1 && qui_[i + 1] === n) || (y && qui_[i - AL] === n) || (y < AH - 1 && qui_[i + AL] === n)))) { v.col[i] = c; VA[i] = 255; }
    } };
    for (const n of [MUR_, MODELE_, ARCHIVES_, PRIM_, PC_, ROUTINE_, AGENT_]) {
      if (actifs.has(n)) { lisere(n, 0x000000, 3); lisere(n, bat ? 0xFFD400 : 0xFF9F1A, 2); }
      else if (n === vise) lisere(n, 0x000000, 2);
      else lisere(n, 0xFFFFFF, 1);
    }
  }

  // ---------- le trait ----------
  let ctx = g, S = 1, dpr = 1, croquisFait = null, croquisCle = '';
  function trait(pts, a = .45, l = 1.3, graine = 1, j0 = 4) {
    for (let n = 0; n < 2; n++) { ctx.beginPath(); ctx.strokeStyle = CRAYON + (n ? a * .55 : a) * CONTOUR * 2 + ')'; ctx.lineWidth = l;
      for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], j = k => (alea(graine * 17 + i * 7 + n * 3 + k) - .5) * j0; ctx.moveTo(x0 + j(1), y0 + j(2)); ctx.quadraticCurveTo((x0 + x1) / 2 + j(3), (y0 + y1) / 2 + j(4), x1 + j(5), y1 + j(6)); } ctx.stroke(); }
  }
  function croquis() { // murs et sol prolongés au crayon
    for (const [a, b, s] of [[[-.16, -.16, SH], [-.16, -.16, SH + 1.1], 601], [[-.16, SY, SH], [-.16, SY + 1.8, SH], 611], [[SX, -.16, SH], [SX + 1.6, -.16, SH], 621], [[-.1, SY, 0], [-.1, SY + 1.8, 0], 631], [[SX, 0, 0], [SX + 1.6, 0, 0], 641], [[SX, SY, 0], [SX + 1.4, SY, 0], 651], [[SX, SY, 0], [SX, SY + 1.4, 0], 661]]) { const p = A(...a), q = A(...b); for (let i = 0; i < 6; i++) trait([[mix(p[0], q[0], i / 6), mix(p[1], q[1], i / 6)], [mix(p[0], q[0], (i + 1.15) / 6), mix(p[1], q[1], (i + 1.15) / 6)]], .45 * (1 - i / 6), 1.2, s + i, 2.6); }
    for (const [a, b, n, s] of [[[.1, SY], [SX, SY], 34, 900], [[SX, SY], [SX, .3], 26, 950]]) { const p = A(...a, -.45), q = A(...b, -.45); for (let i = 0; i < n; i++) { const k = (i + alea(s + i)) / n, x = mix(p[0], q[0], k), y = mix(p[1], q[1], k) + alea(s + i + 50) * 7, r = 14 * (.6 + alea(s + i + 90) * .8); trait([[x, y], [x - r, y + r * .8]], .26, 1, s + i * 3, 2); } }
  }
  const taille = n => Math.max(n * .8, 11.5 / (S / 2 / dpr)); // jamais sous 11 px à l'écran
  function ecrit(s, x, y, n, c = ENCRE, al = 'left', gras = 400) { ctx.font = `${gras} ${n}px ${POLICE}`; ctx.textAlign = al; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 5; ctx.strokeText(s, x, y); ctx.fillStyle = c; ctx.fillText(s, x, y); }
  function etiquette(x, y, s, c, k = 1) { // ce qu'il est en train de faire, au-dessus de lui
    const n = taille(19); ctx.save(); ctx.globalAlpha = k; ctx.font = `${n}px ${POLICE}`; const l = ctx.measureText(s).width + 20, h = n + 14, X = borne(x - l / 2, 4, AL * 2 - l - 4), Y = Math.max(4, y - h);
    ctx.beginPath(); ctx.roundRect(X, Y, l, h, 5); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 1.8; ctx.stroke(); ctx.fillStyle = ENCRE; ctx.textAlign = 'left'; ctx.fillText(s, X + 10, Y + h / 2 + n * .36); ctx.restore();
  }
  function avion(a, b, k, c) { if (k <= 0 || k >= 1 || calme) return; const pos = u => [mix(a[0], b[0], u), mix(a[1], b[1], u) - Math.sin(u * Math.PI) * 60];
    ctx.setLineDash([5, 7]); ctx.beginPath(); for (let i = 0; i <= 20; i++) { const u = doux(k) * i / 20; i ? ctx.lineTo(...pos(u)) : ctx.moveTo(...pos(u)); } ctx.strokeStyle = CRAYON + '.5)'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.setLineDash([]);
    const [x, y] = pos(doux(k)), [x2, y2] = pos(Math.min(1, doux(k) + .02)); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(y2 - y, x2 - x)); ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-13, -11); ctx.lineTo(-5, 0); ctx.lineTo(-13, 11); ctx.closePath(); ctx.fillStyle = '#FFFDF8'; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); }

  function textes() {
    const L = AL * 2, H = AH * 2, ici = arrive() ? act : null;
    // l'état, en haut à gauche
    const sec = depuis == null ? fige : Math.floor(t - depuis);
    ecrit(depuis != null ? 'au travail' : act?.sorte === 'erreur' ? 'pas de réponse' : act || file.length ? 'presque fini' : 'en attente d’une question', 14, 34, taille(22), depuis != null ? BLEU : ENCRE, 'left', 700);
    if (sec != null) ecrit(`${sec} s`, 14, 34 + taille(34), taille(28), ENCRE, 'left', 700);
    // le journal des étapes, en bas à gauche
    journal.forEach((j, i) => { const y = H - 16 - (journal.length - 1 - i) * taille(23); ecrit((j.texte === 'pas de réponse' ? '✗ ' : '✓ ') + j.texte, 14, y, taille(17), j.c); });
    // les données PRIM qui arrivent sur l'antenne
    const [px, py] = A(6.75, .14, 3.08);
    if (ici?.prim) for (let i = 0; i < 3; i++) { const u = (t * 1.3 + i / 3) % 1; ctx.beginPath(); ctx.arc(px, py, 10 + u * 22, -Math.PI * .75, Math.PI * .25); ctx.strokeStyle = `rgba(185,58,43,${1 - u})`; ctx.lineWidth = 2.2; ctx.stroke(); }
    // ce que fait chacun
    if (act && (ici || act.lieu)) {
      let p;
      if (act.qui === 'robot') p = A(...POSTES.routine.chaise, 2.05);
      else if (!ici) { const q = surChemin(act.route, (t - act.t0) * VITESSE); p = A(q.x, q.y, 2.05); }
      else p = A(...act.ou.p, 2.05);
      const s = act.sorte === 'penser' && act.tenue && age() > 3 ? `${act.mot} · ${Math.floor(age())} s` : act.ms ? `${act.mot} · ${duree(act.ms)}` : act.mot;
      // devant le mur, la pancarte passe à gauche pour ne pas cacher l'écran
      etiquette(p[0] - (act.lieu === 'plan' || act.lieu === 'tableau' ? 150 : 0), p[1], s, act.sorte === 'erreur' ? ROUGE : act.qui === 'robot' ? VERT : BLEU, ici ? doux(age() / .2) : 1);
    }
    // les messages qui arrivent et repartent
    if (ici?.sorte === 'recevoir') avion([-20, H * .5], A(5.7, 2, 1.2), age() / 1.05, BLEU);
    if (ici?.sorte === 'publier' && envoi && age() > .5) envole(act.qui);
    if (ici?.sorte === 'publier' && !act.pli) avion(A(...(act.qui === 'robot' ? [5.7, 2, 1.2] : [3.1, 2, 1.2])), [L + 30, 30], (age() - .5) / 1.1, VERT);
    if (ici?.sorte === 'publier' && age() > .1) { const [a, b] = A(...(act.qui === 'robot' ? [6.3, 2.2, 1.1] : [3.6, 2.2, 1.1])); ctx.save(); ctx.translate(a, b); ctx.rotate(-.18); const k = borne(1.6 - age() * 3, 1, 1.6); ctx.scale(k, k); ctx.strokeStyle = VERT; ctx.lineWidth = 2.5; ctx.strokeRect(-36, -14, 72, 26); ecrit('publié', 0, 6, taille(20), VERT, 'center', 700); ctx.restore(); }
    if (ici?.sorte === 'erreur') { const [a, b] = A(3.1, 1.7, 1.75); ctx.beginPath(); ctx.arc(a, b, 9 + Math.sin(t * 10) * 3, 0, 7); ctx.fillStyle = '#E0604F'; ctx.fill(); ctx.strokeStyle = ENCRE; ctx.lineWidth = 1.5; ctx.stroke(); }
  }

  function dessine() {
    dpr = devicePixelRatio; const W = Math.round(cv.clientWidth * dpr); if (!W) return; S = W / AL; const HH = Math.round(AH * S);
    if (cv.width !== W || cv.height !== HH) { cv.width = W; cv.height = HH; }
    const cle = `${W}`; if (cle !== croquisCle) { croquisCle = cle; croquisFait = el('canvas'); croquisFait.width = W; croquisFait.height = HH; ctx = croquisFait.getContext('2d'); ctx.setTransform(S / 2, 0, 0, S / 2, 0, 0); croquis(); }
    ctx = g; pixels(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, HH); g.drawImage(croquisFait, 0, 0);
    // agrandi d'abord d'un nombre entier, pour garder des pixels nets à toute largeur
    const n = Math.max(1, Math.ceil(S)); if (!dessine.c || dessine.c.width !== AL * n) { dessine.c = el('canvas'); dessine.c.width = AL * n; dessine.c.height = AH * n; }
    const q = dessine.c.getContext('2d'); q.imageSmoothingEnabled = false; q.clearRect(0, 0, AL * n, AH * n); q.drawImage(tampon, 0, 0, AL * n, AH * n);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(dessine.c, 0, 0, W, HH);
    g.setTransform(S / 2, 0, 0, S / 2, 0, 0); textes();
    if (ancre && !bulle.hidden) montre(vise, ...ancre);
  }

  // rien ne tourne quand la salle est hors de l'écran ; la file, elle, reprend où elle en était
  let visible = true, avant = performance.now(), image_ = 0, fini = false;
  const vigie = 'IntersectionObserver' in window ? new IntersectionObserver(l => { visible = l.at(-1).isIntersecting; if (!visible && envoi && !envoi.pli) livre(); }) : null; vigie?.observe(racine);
  function pas(dt) { t += dt; avance(); }
  function boucle(now) { if (fini) return; image_ = requestAnimationFrame(boucle); const dt = Math.max(0, Math.min(.1, (now - avant) / 1000)); avant = now; if (!visible || document.hidden) return; pas(envoi && !envoi.pli ? dt * 4 : dt); dessine(); } // une réponse attend : la salle se dépêche
  image_ = requestAnimationFrame(boucle);
  document.fonts?.ready.then(() => { croquisCle = ''; });

  return {
    question(texte) {
      livre();
      file = []; act && (act.tenue = false, act.d = 0); journal = []; vues = 0; depuis = t; fige = null; attente = String(texte); mur = { sorte: 'veille' };
      ligne('sd-q', `${heure()}  question : « ${attente} »`);
      ajoute(A_.recevoir()); ajoute(A_.fiches(false)); ajoute(A_.travaille());
    },
    etape(e) {
      if (!e || !e.genre) return;
      if (!vues) { file = file.filter(a => a.sorte === 'recevoir'); if (act?.sorte === 'penser') act.tenue = false; if (act?.sorte === 'fiches' && e.genre !== 'routine') act.tenue = false; }
      for (const [c, s] of lignesDe(e)) ligne(c, s);
      depuisEtape(e); vues++;
    },
    reponse(corps = {}, pli) {
      livre();
      if (!vues && Array.isArray(corps.etapes)) for (const e of corps.etapes) this.etape(e);
      const routine = corps.origine === 'routine';
      if (!vues) { // le service n'a pas envoyé les étapes : on ne montre que ce qu'il dit
        file = file.filter(a => a.sorte === 'recevoir' || a.sorte === 'fiches');
        if (routine) { if (act?.sorte === 'penser') act.tenue = false; if (act?.sorte !== 'fiches' && !file.some(a => a.sorte === 'fiches')) ajoute(A_.fiches(false)); }
        ligne('sd-sous', 'Le service n’a pas détaillé ses étapes pour cette réponse.');
      }
      if (act) act.tenue = false; for (const a of file) a.tenue = false;
      if (corps.modele) modele = corps.modele;
      // sans salle à l'écran, la réponse n'attend pas ; et si le message tarde, elle arrive quand même
      if (pli?.vers && visible && !document.hidden && !calme) envoi = { vers: pli.vers, arrivee: pli.arrivee, secours: setTimeout(livre, 10000) };
      else pli?.arrivee?.();
      ajoute({ pli: !!pli?.vers, sorte: 'publier', d: 1.8, qui: routine ? 'robot' : 'agent', mot: routine ? 'répond sans IA' : 'publie la réponse', debut: () => note('réponse publiée', VERT) });
      ligne('', `PUBLIÉ   « ${corps.reponse ?? ''} »`);
      ligne('sd-sous', `         ↳ écrit par ${routine ? 'la routine, sans IA' : `l'agent IA${corps.modele ? ' (' + corps.modele + ')' : ''}`}${depuis != null ? ` · ${(t - depuis).toFixed(0)} s` : ''}`);
      if (depuis != null) fige = Math.floor(t - depuis); depuis = null; attente = null;
    },
    erreur(message) {
      livre();
      file = []; if (act) { act.tenue = false; act.d = 0; } depuis = null; fige = null; attente = null;
      ligne('sd-err', `ERREUR   ${message}`);
      ajoute({ sorte: 'erreur', d: 3, qui: 'agent', mot: 'pas de réponse cette fois', debut: () => note('pas de réponse', ROUGE) });
    },
    ouvrirTerminal: ouvre,
    // pour les captures : avance le temps sans attendre
    avancer(secondes) { for (let s = 0; s < secondes; s += .05) pas(.05); dessine(); },
    detruire() { livre(); fini = true; cancelAnimationFrame(image_); vigie?.disconnect(); removeEventListener('keydown', touches); document.removeEventListener('pointerdown', dehors, true); document.removeEventListener('click', sansSuite, true); racine.remove(); },
  };
};
})();
