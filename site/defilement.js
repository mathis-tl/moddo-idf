// Tous les défilements de la page passent par ici : un geste, une section (ou une vue de la scène),
// avec la même durée et la même courbe, à la molette, au pavé tactile, au clavier et au clic.
const DUREE_GLISSE = 600, glissades = new Map();

// fait glisser un élément vers une position ; l'aimantation CSS est coupée le temps du trajet, sinon les deux se battent
function glisse(boite, cible, fini) {
  const x = 'left' in cible, axe = x ? 'left' : 'top', lit = () => x ? boite.scrollLeft : boite.scrollTop;
  const pose = v => boite.scrollTo({ [axe]: v, behavior: 'instant' });
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches, de = lit(), vers = cible[axe], debut = performance.now();
  cancelAnimationFrame(glissades.get(boite)?.image); boite.style.scrollSnapType = 'none';
  const g = { image: 0, debut, vers }; glissades.set(boite, g);
  const pas = () => {
    const u = calme ? 1 : Math.min(1, (performance.now() - debut) / DUREE_GLISSE); pose(de + (vers - de) * (1 - (1 - u) ** 3));
    if (u < 1) { g.image = requestAnimationFrame(pas); return; }
    glissades.delete(boite); boite.style.scrollSnapType = ''; fini?.();
  };
  pas();
}

{
  const page = document.documentElement, sections = [...document.querySelectorAll('.ecran')];
  const etroit = () => innerWidth <= 900; // sur téléphone, le défilement reste celui du navigateur
  // un dépassement plus petit que la marge vide sous les cartes ne cache aucun texte
  const marge = s => s.querySelector('.grille') && !s.querySelector('footer') ? 24 : 2;

  // va à la section voisine, ou avance dans la section si elle est plus haute que l'écran ; dit ce qui a été fait
  function avance(sens, lecture, doux) {
    const h = innerHeight, y = glissades.get(page)?.vers ?? scrollY;
    const S = sections.map(s => { const r = s.getBoundingClientRect(); return { haut: r.top + scrollY, bas: r.bottom + scrollY, haute: r.height > h + marge(s) }; });
    let i = 0; S.forEach((s, k) => { if (s.haut <= y + 2) i = k; });
    const s = S[i], fin = s.haute ? s.bas - h : s.haut, reste = sens > 0 ? fin - y : y - s.haut;
    if (reste > 2 && fin > s.haut) {
      const v = y + sens * Math.min(reste, lecture); if (doux) glisse(page, { top: v }); else scrollTo({ top: v, behavior: 'instant' });
      return 'lit';
    }
    const c = sens > 0 ? S[i + 1] : reste > 2 ? s : S[i - 1]; if (!c) return 'bout';
    glisse(page, { top: sens < 0 && c.haute ? c.bas - h : c.haut }); return 'change';
  }

  // Le navigateur ne laisse retenir un geste de pavé que si son tout premier événement l'est :
  // on le retient donc dès le départ, même minuscule, puis on avale l'élan jusqu'au geste suivant.
  let geste = null, dernier = 0;
  const neuf = t => ({ depuis: t, x: 0, y: 0, axe: '', sens: 0, fait: false, forces: [], creux: Infinity });
  function relance(g, dx, dy, t) { // un nouveau geste commence-t-il avant la fin de l'élan ?
    const [d, autre] = g.axe === 'x' ? [dx, dy] : [dy, dx], a = Math.abs(d);
    if (Math.abs(autre) > 20 && Math.abs(autre) > 3 * a) return true;
    if (t - g.depuis < DUREE_GLISSE / 2) return false;
    if (d * g.sens < 0 && a >= 4) return true;
    g.forces.push(a); if (g.forces.length > 3) g.forces.shift();
    const force = g.forces.reduce((s, v) => s + v, 0) / g.forces.length; g.creux = Math.min(g.creux, force);
    return t - g.depuis > DUREE_GLISSE && force > 2 * g.creux + 8;
  }
  addEventListener('wheel', e => {
    if (e.ctrlKey || !e.cancelable || visualViewport?.scale > 1.01) return;
    const panneau = e.target.closest?.('.coulisses'); if (panneau && panneau.scrollHeight > panneau.clientHeight + 1) return;
    const u = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1, dx = e.deltaX * u, dy = e.deltaY * u, t = e.timeStamp, piste = e.target.closest?.('.piste');
    if (!geste || t - dernier > 160 || geste.fait && relance(geste, dx, dy, t)) geste = neuf(t);
    dernier = t; const g = geste;
    // hors de la scène, un geste franchement horizontal reste au navigateur (page précédente)
    if (!g.axe && !g.x && !g.y && (etroit() ? Math.abs(dy) >= Math.abs(dx) : !piste && Math.abs(dx) > 2 * Math.abs(dy))) g.axe = 'libre';
    if (g.axe === 'libre') return;
    e.preventDefault(); if (g.fait) return;
    g.x += dx; g.y += dy; const ax = Math.abs(g.x), ay = Math.abs(g.y);
    if (!g.axe) {
      if (!piste) g.axe = 'y'; // seule la scène glisse sur le côté
      else if (ax + ay >= 12 || ax + ay >= 4 && !(ax && ay)) g.axe = ax >= ay * .8 ? 'x' : 'y';
      else return;
    }
    if (g.axe === 'x') { g.fait = true; g.sens = Math.sign(g.x); piste?.vers(g.sens); return; }
    if (!g.lit && ay < 4) return;
    g.sens = Math.sign(g.lit ? dy : g.y); if (!g.sens) return;
    const r = g.lit ? Math.abs(dy) : ay;
    // une section qu'on finit de lire arrête le geste à son bord ; la suivante attend le prochain geste
    if (g.lit && glissades.has(page)) return;
    if (g.lit && !peutLire(g.sens)) { g.fait = true; g.depuis = t; return; }
    if (avance(g.sens, r) === 'lit') g.lit = true; else g.fait = true;
  }, { passive: false });
  function peutLire(sens) {
    const h = innerHeight; return sections.some(s => { const r = s.getBoundingClientRect(); return r.height > h + marge(s) && r.top <= 2 && r.bottom >= h - 2 && (sens > 0 ? r.bottom > h + 2 : r.top < -2); });
  }

  // au clavier, le même trajet
  const TOUCHES = { ArrowDown: [1, 80], ArrowUp: [-1, 80], PageDown: [1, .85], PageUp: [-1, .85], ' ': [1, .85] };
  addEventListener('keydown', e => {
    const k = TOUCHES[e.key]; if (!k || e.defaultPrevented || etroit() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('.coulisses, input, textarea, select') || e.key === ' ' && e.target.closest?.('button, summary, a')) return;
    e.preventDefault(); if (e.repeat && glissades.has(page)) return;
    avance(e.key === ' ' && e.shiftKey ? -1 : k[0], k[1] < 1 ? k[1] * innerHeight : k[1], true);
  });
}
