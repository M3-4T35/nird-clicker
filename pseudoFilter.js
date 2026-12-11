/**
 * Filtre restrictif des pseudos du leaderboard.
 *
 * 1. Format strict : 3 à 16 caractères, lettres non accentuées, chiffres, _ et -.
 * 2. Au moins 2 lettres (pas de pseudo uniquement numérique).
 * 3. Termes interdits, lus depuis banned-words.json (fichier privé, ignoré par
 *    git ; format dans banned-words.example.json). La comparaison se fait sur
 *    une forme normalisée qui déjoue le leet speak (l33t -> leet), les
 *    séparateurs (a_b-c) et les lettres répétées (aaab).
 */
const fs = require("fs");
const path = require("path");

const PSEUDO_FORMAT = /^[A-Za-z0-9_-]{3,16}$/;
const LEET = { 0: "o", 1: "i", 2: "z", 3: "e", 4: "a", 5: "s", 6: "g", 7: "t", 8: "b", 9: "g" };

/** Forme normalisée : minuscules, leet -> lettres, sans séparateurs ni répétitions. */
function normalize(value) {
  return value
    .toLowerCase()
    .replace(/[0-9]/g, (d) => LEET[d])
    .replace(/[^a-z]/g, "")
    .replace(/(.)\1+/g, "$1");
}

/** Variante qui garde les chiffres. */
function normalizeKeepDigits(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Charge les listes. Fichier absent : seul le format est vérifié (avertissement).
 * @param {string} file
 */
function loadLists(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      substrings: (data.substrings || []).map(normalize).filter(Boolean),
      words: data.words || [],
      numbers: data.numbers || [],
    };
  } catch (err) {
    console.warn(`⚠️  Liste de mots interdits introuvable ou invalide (${file}) : seul le format des pseudos est vérifié`);
    return { substrings: [], words: [], numbers: [] };
  }
}

const lists = loadLists(process.env.BANNED_WORDS_FILE || path.join(__dirname, "banned-words.json"));

/** Le texte (sans espaces) contient-il un terme interdit ? */
function containsBanned(value) {
  const tokens = value.toLowerCase().split(/[_-]+/).filter(Boolean);
  const flat = normalize(value);
  const flatNoDedupe = value.toLowerCase().replace(/[0-9]/g, (d) => LEET[d]).replace(/[^a-z]/g, "");

  const tokenForms = new Set([flat, normalizeKeepDigits(value)]);
  for (const t of tokens) {
    tokenForms.add(t);
    tokenForms.add(normalize(t));
    tokenForms.add(normalizeKeepDigits(t));
  }

  return (
    lists.substrings.some((w) => flat.includes(w) || flatNoDedupe.includes(w)) ||
    lists.words.some((w) => tokenForms.has(w) || tokenForms.has(normalize(w))) ||
    lists.numbers.some((n) => tokens.includes(n) || value.replace(/[^0-9]/g, "") === n)
  );
}

/**
 * Valide un pseudo.
 * @param {unknown} pseudo
 * @returns {{ ok: true, pseudo: string } | { ok: false, error: string }}
 */
function validatePseudo(pseudo) {
  if (typeof pseudo !== "string") {
    return { ok: false, error: "Pseudo invalide" };
  }
  const trimmed = pseudo.trim();

  if (!PSEUDO_FORMAT.test(trimmed)) {
    return {
      ok: false,
      error: "Pseudo invalide : 3 à 16 caractères, lettres sans accent, chiffres, _ ou - uniquement",
    };
  }
  if ((trimmed.match(/[A-Za-z]/g) || []).length < 2) {
    return { ok: false, error: "Le pseudo doit contenir au moins 2 lettres" };
  }
  if (containsBanned(trimmed)) {
    return { ok: false, error: "Ce pseudo n'est pas autorisé" };
  }
  return { ok: true, pseudo: trimmed };
}

module.exports = { validatePseudo, normalize };
