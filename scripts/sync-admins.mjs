// Copies the admin UIDs from admins.json into firestore.rules and storage.rules.
// Security rules cannot read files, so the list is written into a generated block
// between the "ADMINS:BEGIN" and "ADMINS:END" markers in each rules file.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { admins } = JSON.parse(readFileSync(join(root, 'admins.json'), 'utf8'))

if (!Array.isArray(admins) || admins.some((id) => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id))) {
  console.error('admins.json: "admins" must be an array of Firebase Auth UIDs')
  process.exit(1)
}

const list = admins.map((id) => `'${id}'`).join(', ')
const block = [
  '    // ADMINS:BEGIN (generated from admins.json by scripts/sync-admins.mjs; do not edit by hand)',
  `    function adminUids() { return [${list}]; }`,
  '    // ADMINS:END',
].join('\n')

for (const file of ['firestore.rules', 'storage.rules']) {
  const path = join(root, file)
  const src = readFileSync(path, 'utf8')
  const next = src.replace(/^[ \t]*\/\/ ADMINS:BEGIN[\s\S]*?\/\/ ADMINS:END/m, block)
  if (next === src && !src.includes(block)) {
    console.error(`${file}: could not find the ADMINS:BEGIN / ADMINS:END block`)
    process.exit(1)
  }
  writeFileSync(path, next)
}
console.log(`Synced ${admins.length} admin UID(s) into firestore.rules and storage.rules`)
