/**
 * Account role for the 3-mode login (Bireysel / Kurumsal / Yönetim).
 * Stored separately from the profile so existing profiles stay valid.
 * NOTE: this is a local preview; there is no server-side authentication.
 */

export type AccountRole = 'bireysel' | 'kurumsal' | 'admin'

export type AccountInfo = {
  role: AccountRole
  orgName?: string
  orgEmail?: string
  licenseCode?: string
}

export const ACCOUNT_KEY = 'engelsiz.account.v1'
export const ACCOUNT_EVENT = 'engelsiz-account-changed'

export function loadAccount(): AccountInfo {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY)
    if (!raw) return { role: 'bireysel' }
    const parsed = JSON.parse(raw) as Partial<AccountInfo>
    const role: AccountRole =
      parsed.role === 'kurumsal' || parsed.role === 'admin' ? parsed.role : 'bireysel'
    return {
      role,
      orgName: typeof parsed.orgName === 'string' ? parsed.orgName : undefined,
      orgEmail: typeof parsed.orgEmail === 'string' ? parsed.orgEmail : undefined,
      licenseCode: typeof parsed.licenseCode === 'string' ? parsed.licenseCode : undefined,
    }
  } catch {
    return { role: 'bireysel' }
  }
}

export function saveAccount(info: AccountInfo): void {
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(info))
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(ACCOUNT_EVENT))
}

export function clearAccount(): void {
  try {
    localStorage.removeItem(ACCOUNT_KEY)
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(ACCOUNT_EVENT))
}

export function roleLabel(role: AccountRole): string {
  return role === 'admin' ? 'Yönetim' : role === 'kurumsal' ? 'Kurumsal' : 'Bireysel'
}
