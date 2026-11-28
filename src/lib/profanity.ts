import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity'

const matcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
})

/** True when the text contains profanity (handles l33tspeak, spacing tricks, etc.). */
export function hasProfanity(text: string): boolean {
  return !!text && matcher.hasMatch(text)
}

/** Returns a friendly error when any labelled field contains profanity. */
export function profanityError(fields: Record<string, string>): string | null {
  for (const [label, text] of Object.entries(fields)) {
    if (hasProfanity(text)) return `Please keep it friendly. Your ${label} contains words that aren't allowed.`
  }
  return null
}
