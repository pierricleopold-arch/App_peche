/* =====================================================================
   Marée à Brest par la méthode harmonique (constantes SHOM, dossier TIPE)
   h(t) = Z0 + Σ fᵢ Aᵢ cos(Vᵢ(t) + uᵢ − Gᵢ)
   - Aᵢ, Gᵢ : amplitude et phase de l'onde i à Brest
   - Vᵢ(t)  : argument astronomique, fᵢ et uᵢ : corrections nodales
   Fonctionne hors connexion, pour n'importe quelle date passée ou future.
   ===================================================================== */
(function (racine) {
  const RAD = Math.PI / 180;
  const Z0 = 4.13; // niveau moyen au-dessus du zéro hydrographique (m)
  // [nom, amplitude (m), phase G (°), type]
  const ONDES = [
    ['Sa', 0.047, 243], ['Q1', 0.020, 294], ['O1', 0.067, 342], ['K1', 0.065, 89],
    ['N2', 0.415, 119], ['M2', 2.040, 138], ['S2', 0.746, 178],
    ['MN4', 0.019, 117], ['M4', 0.054, 164], ['MS4', 0.034, 239],
    // Ondes déduites par rapport d'équilibre (même principe que le SHOM pour son calcul simplifié)
    ['K2', 0.272 * 0.746, 178], ['T2', 0.059 * 0.746, 178], ['P1', 0.065 / 3, 89],
    ['NU2', 0.194 * 0.415, 121.5], ['2N2', 0.133 * 0.415, 100], ['L2', 0.028 * 2.040, 157],
  ];
  const SEMI = ['M2', 'S2', 'N2', 'K2', 'NU2', '2N2', 'L2', 'T2'];
  const DECALAGE_H = 1;       // les phases sont données en heure légale d'hiver (UTC+1) — vérifié sur les annuaires
  const U = 3.12;             // unité de hauteur de Brest (m), calée sur les coefficients officiels

  // Arguments astronomiques (°) ; D = jours depuis J2000.0 (2000-01-01 12h UT)
  function astro(ms) {
    const D = (ms - Date.UTC(2000, 0, 1, 12)) / 864e5;
    return {
      s: 218.3164 + 13.17639648 * D,  // longitude moyenne de la Lune
      h: 280.4661 + 0.98564736 * D,   // longitude moyenne du Soleil
      p: 83.3532 + 0.11140353 * D,    // périgée lunaire
      N: 125.0445 - 0.05295377 * D,   // nœud ascendant de la Lune
      t: ((ms / 36e5) % 24 + 24 + DECALAGE_H) % 24, // heure (h) dans le fuseau des constantes
    };
  }
  // Argument V, facteur f et phase u de chaque onde
  function argumentsAstro(a) {
    const { s, h, p, N, t } = a;
    const c = x => Math.cos(x * RAD), si = x => Math.sin(x * RAD);
    const fM2 = 1.0004 - 0.0373 * c(N) + 0.0002 * c(2 * N), uM2 = -2.14 * si(N);
    const fK1 = 1.0060 + 0.1150 * c(N) - 0.0088 * c(2 * N) + 0.0006 * c(3 * N);
    const uK1 = -8.86 * si(N) + 0.68 * si(2 * N) - 0.07 * si(3 * N);
    const fO1 = 1.0089 + 0.1871 * c(N) - 0.0147 * c(2 * N) + 0.0014 * c(3 * N);
    const uO1 = 10.80 * si(N) - 1.34 * si(2 * N) + 0.19 * si(3 * N);
    const vM2 = 30 * t - 2 * s + 2 * h, vS2 = 30 * t, vN2 = 30 * t - 3 * s + 2 * h + p;
    const fK2 = 1.0241 + 0.2863 * c(N) + 0.0083 * c(2 * N) - 0.0015 * c(3 * N);
    const uK2 = -17.74 * si(N) + 0.68 * si(2 * N) - 0.04 * si(3 * N);
    return {
      Sa: [h, 1, 0],
      Q1: [15 * t - 3 * s + h + p + 90, fO1, uO1],
      O1: [15 * t - 2 * s + h + 90, fO1, uO1],
      K1: [15 * t + h - 90, fK1, uK1],
      N2: [vN2, fM2, uM2], M2: [vM2, fM2, uM2], S2: [vS2, 1, 0],
      K2: [30 * t + 2 * h, fK2, uK2], T2: [30 * t - h + 282.94, 1, 0], P1: [15 * t - h + 90, 1, 0],
      NU2: [30 * t - 3 * s + 4 * h - p, fM2, uM2], '2N2': [30 * t - 4 * s + 2 * h + 2 * p, fM2, uM2],
      L2: [30 * t - s + 2 * h - p + 180, fM2, uM2],
      MN4: [vM2 + vN2, fM2 * fM2, 2 * uM2], M4: [2 * vM2, fM2 * fM2, 2 * uM2], MS4: [vM2 + vS2, fM2, uM2],
    };
  }
  // Hauteur d'eau à Brest (m au-dessus du zéro des cartes)
  function hauteur(ms) {
    const g = argumentsAstro(astro(ms));
    let z = Z0;
    for (const [n, A, G] of ONDES) { const [V, f, u] = g[n]; z += f * A * Math.cos((V + u - G) * RAD); }
    return z;
  }
  // Coefficient : amplitude de la marée semi-diurne (enveloppe M2+S2+N2) / U × 100
  function coefficientA(ms) {
    const g = argumentsAstro(astro(ms));
    let re = 0, im = 0;
    for (const [n, A, G] of ONDES) {
      if (!SEMI.includes(n)) continue;
      const [V, f, u] = g[n]; const ph = (V + u - G) * RAD;
      re += f * A * Math.cos(ph); im += f * A * Math.sin(ph);
    }
    return Math.round(100 * Math.hypot(re, im) / U);
  }
  // Pleines et basses mers entre deux instants (ms)
  function extremums(debut, fin) {
    const pas = 6 * 60000, out = [];
    let a = hauteur(debut - pas), b = hauteur(debut);
    for (let t = debut; t <= fin; t += pas) {
      const c = hauteur(t + pas);
      if ((b > a && b >= c) || (b < a && b <= c)) {
        const den = a - 2 * b + c; const dx = den ? 0.5 * (a - c) / den : 0; // sommet de la parabole
        const tm = t + dx * pas;
        out.push({ type: b > a ? 'PM' : 'BM', t: tm, h: hauteur(tm) });
      }
      a = b; b = c;
    }
    return out;
  }
  // Situation de marée à un instant : coefficient, PM la plus proche, sens, heures depuis/avant PM
  function situation(date) {
    const ms = new Date(date).getTime();
    const ex = extremums(ms - 14 * 36e5, ms + 14 * 36e5);
    const pms = ex.filter(e => e.type === 'PM');
    const pm = pms.reduce((m, e) => Math.abs(e.t - ms) < Math.abs(m.t - ms) ? e : m, pms[0]);
    const avant = ex.filter(e => e.t <= ms).pop(), apres = ex.find(e => e.t > ms);
    return {
      coef: coefficientA(pm.t),
      pm: new Date(pm.t).toISOString(),
      dtPM: (ms - pm.t) / 36e5,                       // heures par rapport à la PM de Brest (négatif = avant)
      sens: avant && avant.type === 'BM' ? 'montante' : 'descendante',
      hauteur: hauteur(ms),
      extremums: ex.map(e => ({ type: e.type, t: new Date(e.t).toISOString(), h: e.h })),
    };
  }
  const api = { hauteur, extremums, situation, coefficient: coefficientA };
  if (typeof module !== 'undefined') module.exports = api; else racine.Maree = api;
})(this);
