import config from '../../admins.json'

const adminSet = new Set<string>(config.admins as string[])

export function isAdminUid(uid: string | null | undefined): boolean {
  return !!uid && adminSet.has(uid)
}
