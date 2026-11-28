export const MAX_CATS = 20
export const MAX_TRAITS = 6
export const MAX_CAT_BIO = 300

export const BREEDS = [
  'Domestic Shorthair',
  'Domestic Longhair',
  'Mixed breed',
  'Abyssinian',
  'American Shorthair',
  'Bengal',
  'Birman',
  'Bombay',
  'British Shorthair',
  'Burmese',
  'Chartreux',
  'Cornish Rex',
  'Devon Rex',
  'Egyptian Mau',
  'Exotic Shorthair',
  'Himalayan',
  'Maine Coon',
  'Manx',
  'Norwegian Forest Cat',
  'Ocicat',
  'Oriental',
  'Persian',
  'Ragamuffin',
  'Ragdoll',
  'Russian Blue',
  'Savannah',
  'Scottish Fold',
  'Selkirk Rex',
  'Siamese',
  'Siberian',
  'Singapura',
  'Somali',
  'Sphynx',
  'Tonkinese',
  'Turkish Angora',
  'Turkish Van',
  'Other',
]

export const COATS = [
  'Black',
  'White',
  'Orange / Ginger',
  'Gray / Blue',
  'Cream',
  'Brown',
  'Tabby',
  'Orange tabby',
  'Gray tabby',
  'Calico',
  'Tortoiseshell',
  'Tuxedo',
  'Bicolor',
  'Colorpoint',
  'Smoke',
  'Silver',
  'Hairless',
]

export const EYE_COLORS = ['Green', 'Yellow', 'Amber', 'Gold', 'Copper', 'Hazel', 'Blue', 'Odd-eyed']

export const SEXES = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'unknown', label: 'Not sure' },
] as const

export const LIFESTYLES = [
  { value: 'indoor', label: 'Indoor' },
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'both', label: 'Indoor & outdoor' },
] as const

export const TRAITS = [
  'Playful',
  'Cuddly',
  'Lazy',
  'Curious',
  'Shy',
  'Vocal',
  'Independent',
  'Clingy',
  'Foodie',
  'Mischievous',
  'Gentle',
  'Energetic',
  'Sleepy',
  'Grumpy',
  'Smart',
  'Talkative',
  'Lap cat',
  'Hunter',
  'Friendly',
  'Dramatic',
]

/** "2 years", "7 months", "3 weeks old" style age from a "YYYY-MM" birth month. */
export function catAge(birthMonth: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(birthMonth)
  if (!m) return ''
  const now = new Date()
  const months = (now.getFullYear() - Number(m[1])) * 12 + (now.getMonth() + 1 - Number(m[2]))
  if (months < 0) return ''
  if (months < 1) return 'Newborn'
  if (months < 12) return `${months} month${months === 1 ? '' : 's'}`
  const years = Math.floor(months / 12)
  return `${years} year${years === 1 ? '' : 's'}`
}

/** Post title from the cats in it: "Mochi", "Mochi & Luna", "Mochi, Luna & Pepper". */
export function joinCatNames(names: string[]): string {
  if (names.length === 0) return ''
  let out = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
  if (out.length > 40) out = `${names[0]} & ${names.length - 1} more`
  return out.slice(0, 40)
}
