// Random, anonymous display names like "SleepyWhisker4821".
// The format must match the regex enforced in firestore.rules.
const ADJECTIVES = [
  'Fluffy', 'Sleepy', 'Velvet', 'Misty', 'Pouncy', 'Cozy', 'Silent', 'Curious', 'Sunny', 'Dusty',
  'Mellow', 'Tiny', 'Brave', 'Sneaky', 'Gentle', 'Purring', 'Snowy', 'Amber', 'Smoky', 'Quiet',
  'Nimble', 'Dreamy', 'Fuzzy', 'Lazy', 'Swift', 'Calm', 'Golden', 'Hazel', 'Ginger', 'Cocoa',
  'Maple', 'Sable', 'Plush', 'Wispy', 'Bouncy', 'Drowsy', 'Clever', 'Mossy', 'Peachy', 'Tawny',
]
const NOUNS = [
  'Whisker', 'Paw', 'Mitten', 'Tabby', 'Kitten', 'Pouncer', 'Napper', 'Meower', 'Biscuit', 'Tuna',
  'Yarn', 'Shadow', 'Moon', 'Pebble', 'Clover', 'Purr', 'Tail', 'Sardine', 'Muffin', 'Bean',
  'Sprout', 'Nugget', 'Button', 'Socks', 'Pudding', 'Comet', 'Fern', 'Acorn', 'Thistle', 'Willow',
  'Catnip', 'Feather', 'Lynx', 'Ocelot', 'Bobcat', 'Cushion', 'Blanket', 'Pillow', 'Sunbeam', 'Teacup',
]

function randomInt(max: number): number {
  const buf = new Uint32Array(1)
  crypto.getRandomValues(buf)
  return buf[0] % max
}

export function randomName(): string {
  const adjective = ADJECTIVES[randomInt(ADJECTIVES.length)]
  const noun = NOUNS[randomInt(NOUNS.length)]
  return `${adjective}${noun}${1000 + randomInt(9000)}`
}
