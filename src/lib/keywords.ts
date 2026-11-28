const MAX_KEYWORDS = 250

function words(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, '$1 $2') // split CamelCase names
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2)
}

function prefixes(word: string): string[] {
  const out: string[] = []
  for (let i = 2; i <= Math.min(word.length, 20); i++) out.push(word.slice(0, i))
  return out
}

/**
 * Search tokens stored on each post. Cat names and author names get every
 * prefix (so "whi" finds "Whiskers"); description words are stored whole.
 */
export function buildKeywords(catName: string, description: string, authorName: string, extra: string[] = []): string[] {
  const set = new Set<string>()
  prefixes(authorName.toLowerCase()).forEach((p) => set.add(p))
  for (const w of [...words(catName), ...words(authorName)]) prefixes(w).forEach((p) => set.add(p))
  for (const w of words(extra.join(' '))) set.add(w.slice(0, 20))
  for (const w of words(description)) {
    if (set.size >= MAX_KEYWORDS) break
    set.add(w.slice(0, 20))
  }
  return [...set].slice(0, MAX_KEYWORDS)
}

/** Normalized search terms for a user query. */
export function searchTerms(query: string): string[] {
  return [...new Set(words(query).map((w) => w.slice(0, 20)))]
}

/** Client-side check that a post matches every term (used to refine results). */
export function postMatches(haystack: string, terms: string[]): boolean {
  const text = words(haystack).join(' ')
  return terms.every((t) => text.includes(t))
}
