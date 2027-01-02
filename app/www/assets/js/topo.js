// Moteur de calcul topographique (portage JavaScript de packages/topo_core).
// Convention : X = Est, Y = Nord, gisement depuis le Nord (sens horaire),
// angles en GRADES (400 g = tour complet), distances en mètres.
// Aucune dépendance : utilisable dans le navigateur et dans le mode démo.

export const TOUR_GRADES = 400;
export const DEMI_TOUR_GRADES = 200;

/** Ramène un angle dans [0, 400[. */
export function normaliserGrades(grade) {
  const g = Number(grade);
  if (!Number.isFinite(g)) return NaN;
  const r = g % TOUR_GRADES;
  return r < 0 ? r + TOUR_GRADES : r;
}

export function gradesVersRadians(grade) {
  return (normaliserGrades(grade) * Math.PI) / DEMI_TOUR_GRADES;
}

/** Gisement du tronçon suivant après un angle horizontal observé. */
export function gisementApres({ gisementPrecedent, angleG, sens }) {
  const angle = Math.abs(Number(angleG));
  const g = Number(gisementPrecedent);
  if (!Number.isFinite(angle) || !Number.isFinite(g)) return NaN;
  return normaliserGrades(sens === 'gauche' ? g - angle : g + angle);
}

/** Gisement d'une direction à partir de ses composantes (dx = Est, dy = Nord). */
export function gisementDeDelta(dx, dy) {
  if (dx === 0 && dy === 0) {
    throw new Error('Gisement indéterminé : dx et dy sont nuls');
  }
  return normaliserGrades((Math.atan2(dx, dy) * DEMI_TOUR_GRADES) / Math.PI);
}

function hypot(x, y) {
  const a = Math.abs(x);
  const b = Math.abs(y);
  const m = Math.max(a, b);
  if (m === 0) return 0;
  const r = Math.hypot(a, b);
  return Number.isFinite(r) ? r : m * Math.sqrt((a / m) ** 2 + (b / m) ** 2);
}

function nettoyerNombre(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return NaN;
  // Évite -0 dans les affichages et les données enregistrées.
  return Object.is(n, -0) ? 0 : n;
}

/**
 * Calcule un cheminement encadré ou fermé, puis compense par la règle de
 * Bowditch (compensation proportionnelle aux distances).
 *
 * Règles métier (identiques à topo_core) :
 *  - angles en grades, gisement depuis le Nord (X = Est, Y = Nord) ;
 *  - tolérance = min(toleranceCm / 100, sommeDistances / dénominateur) ;
 *  - aucune valeur manquante n'est inventée : les données invalides lèvent
 *    une erreur explicite.
 */
export function calculerCheminement(c) {
  const cfg = c || {};
  const observations = Array.isArray(cfg.observations) ? cfg.observations : [];
  const type = cfg.type === 'encadre' ? 'encadre' : 'ferme';
  const sensAngles = cfg.sensAngles === 'gauche' ? 'gauche' : 'droite';
  const toleranceCm = Number(cfg.toleranceCm ?? 2);
  const denominateur = Number(cfg.toleranceRelativeDenominateur ?? 10000);
  const gisementInitial = Number(cfg.gisementInitialG);

  if (!observations.length) {
    throw new Error('Le cheminement ne contient aucune observation.');
  }
  if (!Number.isFinite(toleranceCm) || toleranceCm <= 0) {
    throw new Error('La tolérance en centimètres doit être positive.');
  }
  if (!Number.isFinite(denominateur) || denominateur <= 0) {
    throw new Error('Le dénominateur de tolérance relative doit être positif.');
  }
  if (!Number.isFinite(gisementInitial)) {
    throw new Error('Le gisement initial doit être un nombre (en grades).');
  }
  if (type === 'encadre' && (!cfg.pointDepart || !cfg.pointArrivee)) {
    throw new Error('Un cheminement encadré exige un point de départ et un point d’arrivée connus.');
  }
  if (type === 'encadre' &&
      cfg.pointDepart.code && cfg.pointArrivee.code &&
      cfg.pointDepart.code === cfg.pointArrivee.code) {
    throw new Error('Le point de départ et le point d’arrivée doivent être différents.');
  }

  // Comme dans topo_core : le point de départ fournit l'origine (0 ; 0) par défaut.
  const x0 = cfg.pointDepart ? Number(cfg.pointDepart.x) : 0;
  const y0 = cfg.pointDepart ? Number(cfg.pointDepart.y) : 0;
  if (!Number.isFinite(x0) || !Number.isFinite(y0)) {
    throw new Error('Coordonnées du point de départ invalides.');
  }
  if (type === 'encadre') {
    const xa = Number(cfg.pointArrivee.x);
    const ya = Number(cfg.pointArrivee.y);
    if (!Number.isFinite(xa) || !Number.isFinite(ya)) {
      throw new Error('Coordonnées du point d’arrivée invalides.');
    }
  }

  let gisement = normaliserGrades(gisementInitial);
  let x = x0;
  let y = y0;
  let sommeDistances = 0;
  const bruts = [];

  for (const o of observations) {
    const station = String((o && o.station) || '').trim() || 'Station';
    const angleG = Number(o && o.angleG);
    const distanceM = Number(o && o.distanceM);
    if (!Number.isFinite(distanceM) || distanceM <= 0) {
      throw new Error(`Distance invalide à la station ${station}.`);
    }
    if (!Number.isFinite(angleG)) {
      throw new Error(`Angle invalide à la station ${station}.`);
    }
    gisement = gisementApres({ gisementPrecedent: gisement, angleG, sens: sensAngles });
    const theta = gradesVersRadians(gisement);
    const dx = distanceM * Math.sin(theta);
    const dy = distanceM * Math.cos(theta);
    x += dx;
    y += dy;
    sommeDistances += distanceM;
    bruts.push({
      station,
      gisementG: gisement,
      angleG,
      distanceM,
      dx,
      dy,
      x,
      y,
      correctionX: 0,
      correctionY: 0,
      xCompense: x,
      yCompense: y,
    });
  }

  const fx = type === 'encadre' ? x - Number(cfg.pointArrivee.x) : x - x0;
  const fy = type === 'encadre' ? y - Number(cfg.pointArrivee.y) : y - y0;
  // En dessous du nanomètre, la fermeture est numériquement nulle
  // (bruit de virgule flottante sur sin/cos des angles en grades).
  const fermetureBrute = hypot(fx, fy);
  const fermetureM = fermetureBrute < 1e-9 ? 0 : fermetureBrute;

  const toleranceM = Math.min(toleranceCm / 100, sommeDistances / denominateur);
  // Rapport = null lorsque la fermeture est nulle (rapport infini).
  const rapportFermeture = fermetureM === 0 ? null : sommeDistances / fermetureM;
  const conforme = fermetureM <= toleranceM + 1e-9;

  // Compensation de Bowditch : vX_i = -fX * D_i / somme(D), idem pour Y.
  let cx = x0;
  let cy = y0;
  const stations = bruts.map((s) => {
    const correctionX = -fx * s.distanceM / sommeDistances;
    const correctionY = -fy * s.distanceM / sommeDistances;
    cx += s.dx + correctionX;
    cy += s.dy + correctionY;
    return {
      station: s.station,
      gisementG: nettoyerNombre(s.gisementG),
      angleG: nettoyerNombre(s.angleG),
      distanceM: s.distanceM,
      dx: nettoyerNombre(s.dx),
      dy: nettoyerNombre(s.dy),
      x: nettoyerNombre(s.x),
      y: nettoyerNombre(s.y),
      correctionX: nettoyerNombre(correctionX),
      correctionY: nettoyerNombre(correctionY),
      xCompense: nettoyerNombre(cx),
      yCompense: nettoyerNombre(cy),
    };
  });

  return {
    type,
    stations,
    sommeDistances: nettoyerNombre(sommeDistances),
    fx: nettoyerNombre(fx),
    fy: nettoyerNombre(fy),
    fermetureM: nettoyerNombre(fermetureM),
    toleranceM: nettoyerNombre(toleranceM),
    rapportFermeture: rapportFermeture === null ? null : nettoyerNombre(rapportFermeture),
    conforme,
    xDepart: nettoyerNombre(x0),
    yDepart: nettoyerNombre(y0),
    xArriveeCompense: nettoyerNombre(cx),
    yArriveeCompense: nettoyerNombre(cy),
  };
}

/**
 * Nivellement (boucle fermée ou entre deux repères connus) avec répartition
 * proportionnelle de l'erreur de fermeture aux distances.
 * Portage fidèle de packages/topo_core/lib/src/nivellement.dart.
 */
export function calculerNivellement(cfg) {
  const c = cfg || {};
  const observations = Array.isArray(c.observations) ? c.observations : [];
  const boucle = Boolean(c.boucle);
  const zDepart = Number(c.zDepart);
  const zArrivee = c.zArrivee === null || c.zArrivee === undefined || c.zArrivee === ''
    ? null : Number(c.zArrivee);
  const toleranceM = Number(c.toleranceM ?? 0.02);

  if (!observations.length) {
    throw new Error('Le nivellement ne contient aucune observation.');
  }
  if (!Number.isFinite(toleranceM) || toleranceM <= 0) {
    throw new Error('La tolérance doit être positive.');
  }
  if (!Number.isFinite(zDepart)) {
    throw new Error('L’altitude de départ doit être un nombre.');
  }
  if (!boucle && (zArrivee === null || !Number.isFinite(zArrivee))) {
    throw new Error('Un nivellement encadré exige une altitude d’arrivée.');
  }

  const lignes = observations.map((o, i) => {
    const station = String((o && o.station) || '').trim() || `P${i + 1}`;
    const distanceM = Number(o && o.distanceM);
    const deltaZM = Number(o && o.deltaZM);
    if (!Number.isFinite(distanceM) || distanceM <= 0) {
      throw new Error(`Distance invalide à la station ${station}.`);
    }
    if (!Number.isFinite(deltaZM)) {
      throw new Error(`Dénivelé invalide à la station ${station}.`);
    }
    return { station, distanceM, deltaZM };
  });

  const sommeDistances = lignes.reduce((s, o) => s + o.distanceM, 0);
  const zAttendu = boucle ? zDepart : zArrivee;
  let zCalcule = zDepart;
  for (const o of lignes) zCalcule += o.deltaZM;
  const fermetureBrute = zCalcule - zAttendu;
  const fermetureM = Math.abs(fermetureBrute) < 1e-12 ? 0 : nettoyerNombre(fermetureBrute);

  let z = zDepart;
  const stations = lignes.map((o) => {
    const correctionZ = -fermetureBrute * o.distanceM / sommeDistances;
    z += o.deltaZM + correctionZ;
    return {
      station: o.station,
      distanceM: nettoyerNombre(o.distanceM),
      deltaZM: nettoyerNombre(o.deltaZM),
      correctionZ: nettoyerNombre(correctionZ),
      altitudeCompensee: nettoyerNombre(z),
    };
  });

  return {
    boucle,
    stations,
    sommeDistances: nettoyerNombre(sommeDistances),
    fermetureM,
    toleranceM: nettoyerNombre(toleranceM),
    conforme: Math.abs(fermetureM) <= toleranceM + 1e-9,
    zDepart: nettoyerNombre(zDepart),
    zArrivee: nettoyerNombre(zAttendu),
  };
}

// ------------------------------------------------------------------ UTM
// Projection Transverse Mercator WGS84 (série de Kruger d'ordre 6, Karney /
// GeographicLib) pour les fuseaux UTM 30N et 31N. Portage de utm.dart.

export const UTM_ZONES = {
  30: { numero: 30, longitudeCentraleDeg: -3.0, epsg: 32630, label: 'UTM 30N (EPSG:32630)' },
  31: { numero: 31, longitudeCentraleDeg: 3.0, epsg: 32631, label: 'UTM 31N (EPSG:32631)' },
};

const UTM_A_ELL = 6378137.0;
const UTM_F = 1 / 298.257223563;
const UTM_K0 = 0.9996;
const UTM_E0 = 500000.0;
const UTM_N0 = 0.0;
const UTM_E2 = UTM_F * (2 - UTM_F);
const UTM_E = Math.sqrt(UTM_E2);
const UTM_N = UTM_F / (2 - UTM_F);
const UTM_A = UTM_A_ELL * (
  1 - UTM_E2 / 4 - (3 * UTM_E2 ** 2) / 64 - (5 * UTM_E2 ** 3) / 256
  - (175 * UTM_E2 ** 4) / 16384
);

function sinh(x) {
  const e = Math.exp(x);
  return (e - 1 / e) / 2;
}

function cosh(x) {
  const e = Math.exp(x);
  return (e + 1 / e) / 2;
}

function tanh(x) {
  if (x > 20) return 1;
  if (x < -20) return -1;
  const e = Math.exp(2 * x);
  return (e - 1) / (e + 1);
}

function asinh(x) {
  if (x === 0) return 0;
  const a = Math.abs(x);
  const r = Math.log(a + Math.sqrt(a * a + 1));
  return x < 0 ? -r : r;
}

function atanh(x) {
  return 0.5 * Math.log((1 + x) / (1 - x));
}

function calculerSerie(c) {
  const resultat = [];
  let d = UTM_N;
  let o = 0;
  for (let l = 1; l <= 6; l += 1) {
    const m = 6 - l;
    let p = 0;
    for (let k = 0; k <= m; k += 1) p = p * UTM_N + c[o + k];
    resultat.push((d * p) / c[o + m + 1]);
    o += m + 2;
    d *= UTM_N;
  }
  return resultat;
}

const UTM_ALPHA = calculerSerie([
  31564, -66675, 34440, 47250, -100800, 75600, 151200,
  -1983433, 863232, 748608, -1161216, 524160, 1935360,
  670412, 406647, -533952, 184464, 725760,
  6601661, -7732800, 2230245, 7257600,
  -13675556, 3438171, 7983360,
  212378941, 319334400,
]);

const UTM_BETA = calculerSerie([
  384796, -382725, -6720, 932400, -1612800, 1209600, 2419200,
  -1118711, 1695744, -1174656, 258048, 80640, 3870720,
  22276, -16929, -15984, 12852, 362880,
  -830251, -158400, 197865, 7257600,
  -435388, 453717, 15966720,
  20648693, 638668800,
]);

function resoudreZone(zone) {
  const num = zone && typeof zone === 'object' ? Number(zone.numero) : Number(zone);
  const z = UTM_ZONES[num];
  if (!z) throw new Error('Fuseau UTM non pris en charge (30N ou 31N).');
  return z;
}

/** Coordonnées géographiques WGS84 (degrés) -> UTM (x = Est, y = Nord, mètres). */
export function wgs84ToUtm(latitudeDeg, longitudeDeg, zone) {
  const z = resoudreZone(zone);
  const lat = Number(latitudeDeg);
  const lon = Number(longitudeDeg);
  if (!Number.isFinite(lat) || lat < -80 || lat > 84) {
    throw new Error('Latitude invalide ou hors domaine UTM (-80° à 84°).');
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new Error('Longitude invalide (-180° à 180°).');
  }
  const phi = lat * Math.PI / 180;
  const lambda = (lon - z.longitudeCentraleDeg) * Math.PI / 180;

  const psi = asinh(Math.tan(phi));
  const psiPrime = psi - UTM_E * atanh(UTM_E * Math.sin(phi));
  const tauPrime = sinh(psiPrime);
  const cosLambda = Math.cos(lambda);
  const xiPrime = Math.atan2(tauPrime, cosLambda);
  const etaPrime = asinh(Math.sin(lambda) / hypot(tauPrime, cosLambda));

  let xi = xiPrime;
  let eta = etaPrime;
  for (let j = 1; j <= UTM_ALPHA.length; j += 1) {
    const a = UTM_ALPHA[j - 1];
    xi += a * Math.sin(2 * j * xiPrime) * cosh(2 * j * etaPrime);
    eta += a * Math.cos(2 * j * xiPrime) * sinh(2 * j * etaPrime);
  }
  return {
    x: UTM_E0 + UTM_K0 * UTM_A * eta,
    y: UTM_N0 + UTM_K0 * UTM_A * xi,
    zone: z.numero,
    epsg: z.epsg,
  };
}

/** UTM (x = Est, y = Nord, mètres) -> coordonnées géographiques WGS84 (degrés). */
export function utmToWgs84(x, y, zone) {
  const z = resoudreZone(zone);
  const est = Number(x);
  const nord = Number(y);
  if (!Number.isFinite(est) || !Number.isFinite(nord)) {
    throw new Error('Coordonnées X et Y invalides.');
  }
  const xi = (nord - UTM_N0) / (UTM_K0 * UTM_A);
  const eta = (est - UTM_E0) / (UTM_K0 * UTM_A);

  let xiPrime = xi;
  let etaPrime = eta;
  for (let j = 1; j <= UTM_BETA.length; j += 1) {
    const b = UTM_BETA[j - 1];
    xiPrime -= b * Math.sin(2 * j * xi) * cosh(2 * j * eta);
    etaPrime -= b * Math.cos(2 * j * xi) * sinh(2 * j * eta);
  }

  const sinXi = Math.sin(xiPrime);
  const cosXi = Math.cos(xiPrime);
  const sinhEta = sinh(etaPrime);
  const psiPrime = asinh(sinXi / hypot(sinhEta, cosXi));

  let psi = psiPrime;
  for (let i = 0; i < 8; i += 1) {
    const suivant = psiPrime + UTM_E * atanh(UTM_E * tanh(psi));
    if (Math.abs(suivant - psi) < 1e-14) {
      psi = suivant;
      break;
    }
    psi = suivant;
  }

  const phi = Math.atan(sinh(psi));
  const lambda = z.longitudeCentraleDeg * Math.PI / 180
    + Math.atan2(sinhEta, cosXi);
  return {
    latitudeDeg: phi * 180 / Math.PI,
    longitudeDeg: lambda * 180 / Math.PI,
    zone: z.numero,
    epsg: z.epsg,
  };
}

/** Conversion directe entre deux fuseaux UTM (ex. 30N -> 31N). */
export function changerFuseau(x, y, from, to) {
  const zFrom = resoudreZone(from);
  const zTo = resoudreZone(to);
  if (zFrom.numero === zTo.numero) {
    const est = Number(x);
    const nord = Number(y);
    if (!Number.isFinite(est) || !Number.isFinite(nord)) {
      throw new Error('Coordonnées X et Y invalides.');
    }
    return { x: est, y: nord, zone: zTo.numero, epsg: zTo.epsg };
  }
  const ll = utmToWgs84(x, y, zFrom.numero);
  return wgs84ToUtm(ll.latitudeDeg, ll.longitudeDeg, zTo.numero);
}
