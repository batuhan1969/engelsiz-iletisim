/**
 * Local preview billing store for the Yönetim panel:
 * payments / invoices, corporate license codes, checkout links and admin PIN.
 * Everything stays on this device (localStorage). No real payment is processed.
 */

export const PAYMENTS_KEY = 'engelsiz.payments.v1'
export const LICENSES_KEY = 'engelsiz.corporateLicenses.v1'
export const CHECKOUT_LINKS_KEY = 'engelsiz.checkoutLinks.v1'
export const ADMIN_PIN_KEY = 'engelsiz.adminPin.v1'
export const BILLING_EVENT = 'engelsiz-billing-changed'
export const DEFAULT_ADMIN_PIN = '2026'

export type PlanId = 'bireysel' | 'kurumsal'
export type PaymentMethod = 'card' | 'wallet' | 'transfer'
export type PaymentStatus = 'paid-test' | 'pending' | 'refunded'

export type PaymentRecord = {
  id: string
  plan: PlanId
  customer: string
  email: string
  company?: string
  taxNo?: string
  amount: number
  currency: 'USD'
  method: PaymentMethod
  status: PaymentStatus
  createdAt: string
  note?: string
}

export type LicenseCode = {
  code: string
  createdAt: string
  usedBy?: string
  usedAt?: string
}

export type CheckoutLinks = { bireysel: string; kurumsal: string }

export const PLAN_PRICE: Record<PlanId, number> = { bireysel: 15, kurumsal: 250 }
export const PLAN_LABEL: Record<PlanId, string> = {
  bireysel: 'Bireysel — $15/ay',
  kurumsal: 'Kurumsal B2B — $250/ay',
}
export const METHOD_LABEL: Record<PaymentMethod, string> = {
  card: 'Kredi / Banka Kartı (iyzico / Stripe)',
  wallet: 'Apple Pay / Google Pay',
  transfer: 'Kurumsal Havale / EFT Fatura',
}
export const STATUS_LABEL: Record<PaymentStatus, string> = {
  'paid-test': 'Ödendi (Test)',
  pending: 'Bekliyor',
  refunded: 'İade',
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(BILLING_EVENT))
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : String(Date.now()) + Math.random().toString(16).slice(2)
}

export function loadPayments(): PaymentRecord[] {
  const list = readJson<PaymentRecord[]>(PAYMENTS_KEY, [])
  return Array.isArray(list) ? list : []
}

export function addPayment(input: Omit<PaymentRecord, 'id' | 'createdAt'> & { createdAt?: string }): PaymentRecord {
  const record: PaymentRecord = { ...input, id: newId(), createdAt: input.createdAt ?? new Date().toISOString() }
  writeJson(PAYMENTS_KEY, [record, ...loadPayments()])
  return record
}

export function updatePaymentStatus(id: string, status: PaymentStatus): void {
  writeJson(
    PAYMENTS_KEY,
    loadPayments().map((record) => (record.id === id ? { ...record, status } : record)),
  )
}

export function deletePayment(id: string): void {
  writeJson(
    PAYMENTS_KEY,
    loadPayments().filter((record) => record.id !== id),
  )
}

export function paymentsToCsv(records: PaymentRecord[]): string {
  const esc = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const header = ['id', 'plan', 'kullanici_kurum', 'eposta', 'sirket', 'vergi_no', 'tutar', 'para_birimi', 'yontem', 'durum', 'tarih']
  const rows = records.map((r) =>
    [r.id, r.plan, r.customer, r.email, r.company ?? '', r.taxNo ?? '', r.amount, r.currency, METHOD_LABEL[r.method], STATUS_LABEL[r.status], r.createdAt]
      .map(esc)
      .join(','),
  )
  return '\ufeff' + [header.join(','), ...rows].join('\n')
}

export function loadLicenses(): LicenseCode[] {
  const list = readJson<LicenseCode[]>(LICENSES_KEY, [])
  return Array.isArray(list) ? list : []
}

export function generateLicenseCode(): LicenseCode {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let suffix = ''
  for (let i = 0; i < 4; i += 1) suffix += alphabet[Math.floor(Math.random() * alphabet.length)]
  const entry: LicenseCode = { code: 'ATLAS-B2B-' + suffix, createdAt: new Date().toISOString() }
  writeJson(LICENSES_KEY, [entry, ...loadLicenses()])
  return entry
}

export function deleteLicense(code: string): void {
  writeJson(
    LICENSES_KEY,
    loadLicenses().filter((item) => item.code !== code),
  )
}

export function normalizeLicense(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '')
}

/** Returns the matching generated license, or null. */
export function findLicense(code: string): LicenseCode | null {
  const target = normalizeLicense(code)
  if (!target) return null
  return loadLicenses().find((item) => item.code === target) ?? null
}

export function markLicenseUsed(code: string, usedBy: string): void {
  const target = normalizeLicense(code)
  writeJson(
    LICENSES_KEY,
    loadLicenses().map((item) =>
      item.code === target ? { ...item, usedBy, usedAt: new Date().toISOString() } : item,
    ),
  )
}

export function loadCheckoutLinks(): CheckoutLinks {
  const links = readJson<Partial<CheckoutLinks>>(CHECKOUT_LINKS_KEY, {})
  return {
    bireysel: typeof links.bireysel === 'string' ? links.bireysel : '',
    kurumsal: typeof links.kurumsal === 'string' ? links.kurumsal : '',
  }
}

export function saveCheckoutLinks(links: CheckoutLinks): void {
  writeJson(CHECKOUT_LINKS_KEY, { bireysel: links.bireysel.trim(), kurumsal: links.kurumsal.trim() })
}

export function loadAdminPin(): string {
  try {
    return localStorage.getItem(ADMIN_PIN_KEY) || DEFAULT_ADMIN_PIN
  } catch {
    return DEFAULT_ADMIN_PIN
  }
}

export function saveAdminPin(pin: string): void {
  try {
    localStorage.setItem(ADMIN_PIN_KEY, pin)
  } catch {
    // ignore
  }
}
