# InstaCat

Share your cats anonymously. Every account gets a random cat name; emails and
other personal details are never shown anywhere.

## Features

- Cat profiles: each user adds their cats (photo, breed, coat, eye color, sex, birth month / age,
  indoor or outdoor, personality traits, a short bio). Profiles list the cats, and clicking one
  filters the posts to that cat (shareable as `/u/<uid>?cat=<id>`)
- Posts tag which of your cats are in them, with a description and up to 10 photos/videos in a
  swipeable carousel
- Automatic moderation before anything is published: a profanity filter, plus Gemini
  (Firebase AI Logic) reviewing the text, photos and video frames
- Likes, comments with likes/dislikes, a share button (copies the post link) and a
  full-screen view with its own URL (`/p/<id>`)
- Search by cat name, description words or poster name
- Sign in with email/password or Google; profiles with stats and an "about me"
- Private messages between users (`/messages`), visible only to the two people in the chat
- Reports for posts, comments and users; an admin dashboard (`/admin`) to delete content,
  restrict accounts for a chosen time, or delete accounts

## Project setup (one time)

1. **Create the Firestore database** (it does not exist yet):
   `npx firebase firestore:databases:create "(default)" --location=nam5`
   or Firebase console → Firestore → Create database.
2. **Enable sign-in methods**: Firebase console → Authentication → Sign-in method →
   enable **Email/Password** and **Google**.
3. **Enable Cloud Storage** for the `catgram-ae236.firebasestorage.app` bucket
   (Firebase console → Storage). New projects need the Blaze plan for Storage.
4. **Enable Firebase AI Logic**: `npx firebase init ailogic` (Gemini Developer API).
5. **Recommended: App Check** to protect the AI quota. Create a reCAPTCHA Enterprise
   key, put `VITE_RECAPTCHA_ENTERPRISE_KEY=<key>` in `.env.local`, and enforce App
   Check for AI Logic in the console.

## Admins

Add Firebase Auth user IDs (Firebase console → Authentication → Users → *User UID*)
to [admins.json](admins.json), then deploy. `npm run sync-admins` copies the list into
`firestore.rules` and `storage.rules`; it also runs automatically on `firebase deploy`.
Admins moderate, like and comment; they cannot create posts.

## Develop

```bash
npm install
npm run dev
```

Against local emulators instead of the live project:

```bash
npx firebase emulators:start
VITE_USE_EMULATORS=true npm run dev
```

## Deploy

```bash
npx firebase deploy   # builds the app, syncs admins, deploys rules, indexes and hosting
```

## Notes

- Moderation runs in the browser before upload. A determined user could bypass it
  by calling the APIs directly, which is why reports and the admin tools exist. For
  tamper-proof moderation, move the Gemini check into a Cloud Function.
- "Delete account" in the admin panel removes the profile and all of the user's content and blocks
  the account permanently. Removing the login itself needs the Firebase console
  (Authentication → Users) or the Admin SDK.
