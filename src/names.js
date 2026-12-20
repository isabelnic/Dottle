// Turn a country name into a simple form for comparing guesses:
// lowercase, no accents, no punctuation, "&" -> "and", "st" -> "saint".
// So "Côte d'Ivoire", "cote divoire" and "Cote d Ivoire" all match.
export function normalizeName(s) {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\bst\b/g, "saint");
}

// All the names that count as a correct answer for a manifest entry.
export function namesFor(country) {
  return [country?.answer, ...(country?.aliases || [])].filter(Boolean);
}
