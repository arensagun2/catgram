/** Thrown when content is rejected; `message` is safe to show to the user. */
export class ModerationRejected extends Error {}

/** Thrown when moderation could not run; the post is NOT published. */
export class ModerationUnavailable extends Error {}
