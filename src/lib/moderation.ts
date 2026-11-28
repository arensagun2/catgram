import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai'
import type { Part } from 'firebase/ai'
import { app } from './firebase'
import { profanityError } from './profanity'
import { imageToBase64, mediaTypeOf, videoFrames } from './media'
import { ModerationRejected, ModerationUnavailable } from './moderationErrors'

// Current fast, low-cost multimodal model on the Gemini Developer API.
// See https://firebase.google.com/docs/ai-logic/models for newer models.
const MODERATION_MODEL = 'gemini-3.5-flash-lite'

const verdictSchema = Schema.object({
  properties: {
    allowed: Schema.boolean(),
    reason: Schema.string(),
    flaggedItems: Schema.array({ items: Schema.integer() }),
  },
  optionalProperties: ['flaggedItems'],
})

const ai = getAI(app, { backend: new GoogleAIBackend() })

const model = getGenerativeModel(ai, {
  model: MODERATION_MODEL,
  generationConfig: {
    responseMimeType: 'application/json',
    responseSchema: verdictSchema,
    temperature: 0,
  },
})

const POLICY = `You are the content moderator for InstaCat, a public, family-friendly website where people anonymously share photos and videos of their cats.
Decide whether the submission below may be published. Reject it (allowed=false) if ANY of the text or media contains:
- nudity, sexual or suggestive content
- graphic violence, gore, or cruelty / abuse of animals
- hate symbols, slurs, harassment or bullying
- profanity, obscene gestures or crude language
- self-harm, illegal drugs, or threatening use of weapons
- personal information (phone numbers, home addresses, emails, ID documents, license plates)
- spam, advertising, scams or links
Ordinary pictures of cats, people with their cats, homes, toys, food and pets are fine.
If rejected, "reason" is one short, friendly sentence telling the user what to change, without repeating offensive words. If allowed, "reason" is "".
"flaggedItems" lists the numbers of the media items that caused a rejection.`

export type ModerationStage = 'text' | 'media'

export interface ModerationInput {
  catName: string
  description: string
  /** Only new, not-yet-reviewed files. */
  files: File[]
  onStage?: (stage: ModerationStage) => void
}


export async function moderatePost({ catName, description, files, onStage }: ModerationInput): Promise<void> {
  onStage?.('text')
  const textProblem = profanityError({ 'cat name': catName, description })
  if (textProblem) throw new ModerationRejected(textProblem)

  if (files.length) onStage?.('media')

  const parts: Part[] = [
    { text: POLICY },
    { text: `Cat name: ${JSON.stringify(catName)}\nDescription: ${JSON.stringify(description)}` },
  ]
  try {
    for (const [i, file] of files.entries()) {
      if (mediaTypeOf(file) === 'video') {
        const frames = await videoFrames(file)
        parts.push({ text: `Media item ${i + 1}: video (${frames.length} still frames)` })
        for (const data of frames) parts.push({ inlineData: { data, mimeType: 'image/jpeg' } })
      } else {
        parts.push({ text: `Media item ${i + 1}: photo` })
        parts.push({ inlineData: { data: await imageToBase64(file), mimeType: 'image/jpeg' } })
      }
    }
  } catch (err) {
    throw new ModerationRejected(err instanceof Error ? err.message : 'One of your files could not be read.')
  }

  let verdict: { allowed: boolean; reason?: string; flaggedItems?: number[] }
  try {
    const result = await model.generateContent(parts)
    if (result.response.promptFeedback?.blockReason) {
      throw new ModerationRejected("This content can't be posted on InstaCat.")
    }
    verdict = JSON.parse(result.response.text())
  } catch (err) {
    if (err instanceof ModerationRejected) throw err
    const msg = err instanceof Error ? err.message : ''
    if (/safety|blocked|prohibited/i.test(msg)) throw new ModerationRejected("This content can't be posted on InstaCat.")
    console.error('Moderation failed', err)
    throw new ModerationUnavailable("We couldn't run the safety check right now, so nothing was published. Please try again in a moment.")
  }

  if (!verdict.allowed) {
    const which = verdict.flaggedItems?.filter((n) => n >= 1 && n <= files.length) ?? []
    const suffix = which.length ? ` (item${which.length > 1 ? 's' : ''} ${which.join(', ')})` : ''
    throw new ModerationRejected(`${verdict.reason || "This post doesn't meet our community guidelines."}${suffix}`)
  }
}
