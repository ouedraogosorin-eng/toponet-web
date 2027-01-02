// Petites fonctions utilitaires partagées par le site TopoNet.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Échappe une valeur avant insertion dans du HTML. */
export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** Texte libre : conserve les retours à la ligne, borne la longueur. */
export function cleanText(value, max = 500) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

/** Texte court sur une seule ligne (noms, titres, villes…). */
export function oneLine(value, max = 80) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function initials(prenom, nom) {
  const p = String(prenom ?? '').trim();
  const n = String(nom ?? '').trim();
  const a = p ? p[0] : '';
  const b = n ? n[0] : (p[1] || '');
  return (a + b || '?').toUpperCase();
}

export function fullName(user) {
  if (!user) return 'Membre';
  const name = `${user.prenom ?? ''} ${user.nom ?? ''}`.trim();
  return name || (user.email ? String(user.email).split('@')[0] : 'Membre');
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email ?? '').trim());
}

export function timeAgo(ts) {
  const t = Number(ts) || 0;
  if (!t) return 'à l’instant';
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `il y a ${d} j`;
  return formatDate(t);
}

export function formatDate(ts) {
  const t = Number(ts) || 0;
  if (!t) return '—';
  try {
    return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
}

export function debounce(fn, delay = 250) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/** Convertit un ArrayBuffer en chaîne hexadécimale. */
export function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomHex(bytes = 16) {
  const arr = new Uint8Array(bytes);
  if (globalThis.crypto && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i += 1) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** PBKDF2-SHA256 (mode démo local uniquement). */
export async function hashPassword(password, saltHex, iterations = 120000) {
  const subtle = globalThis.crypto && crypto.subtle;
  if (!subtle) return fallbackHash(`${saltHex}:${password}`);
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array((saltHex.match(/.{2}/g) || []).map((h) => parseInt(h, 16)));
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    keyMaterial,
    256,
  );
  return bufferToHex(bits);
}

/** Repli très simple si crypto.subtle est indisponible (http sans localhost). */
export function fallbackHash(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function truncate(text, max = 140) {
  const t = String(text ?? '');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Analyse une saisie numérique (virgule ou point décimal). Renvoie NaN si invalide. */
export function parseDecimal(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const t = String(value ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!t) return NaN;
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t)) return NaN;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

/** Champ numérique facultatif : null si vide, NaN si la saisie est invalide. */
export function parseOptionalDecimal(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  return parseDecimal(value);
}

/** Formate un nombre à la française (virgule décimale, sans séparateur de milliers). */
export function formatDecimal(value, digits = 3) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const fixed = (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toFixed(digits);
  return fixed.replace('.', ',');
}
