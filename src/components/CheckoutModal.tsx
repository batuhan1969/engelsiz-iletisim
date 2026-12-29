import { useState } from 'react'
import {
  METHOD_LABEL,
  PLAN_LABEL,
  PLAN_PRICE,
  addPayment,
  loadCheckoutLinks,
  type PaymentMethod,
  type PlanId,
} from '../storage/adminBilling'
import { activatePlan } from '../storage/subscription'
import { loadAccount } from '../storage/account'
import { loadProfile } from '../storage/profile'

export function CheckoutModal({ plan, onClose, onPaid }: { plan: PlanId; onClose: () => void; onPaid?: () => void }) {
  const account = loadAccount()
  const profile = loadProfile()
  const corporate = plan === 'kurumsal'
  const [fullName, setFullName] = useState(account.orgName ?? profile?.fullName ?? '')
  const [company, setCompany] = useState(account.orgName ?? '')
  const [taxNo, setTaxNo] = useState('')
  const [email, setEmail] = useState(account.orgEmail ?? profile?.email ?? '')
  const [method, setMethod] = useState<PaymentMethod>('card')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const liveUrl = loadCheckoutLinks()[plan]
  const price = PLAN_PRICE[plan]

  const validate = () => {
    if (!fullName.trim()) return 'Ad Soyad zorunludur.'
    if (corporate && !company.trim()) return 'Şirket ünvanı zorunludur.'
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Geçerli bir e-posta girin.'
    return ''
  }

  const openLiveCheckout = () => {
    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }
    window.open(liveUrl, '_blank', 'noopener,noreferrer')
  }

  const completeTestPayment = () => {
    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }
    addPayment({
      plan,
      customer: fullName.trim(),
      email: email.trim(),
      company: corporate ? company.trim() : undefined,
      taxNo: corporate ? taxNo.trim() || undefined : undefined,
      amount: price,
      currency: 'USD',
      method,
      status: method === 'transfer' ? 'pending' : 'paid-test',
    })
    if (method !== 'transfer') activatePlan(plan, account.licenseCode)
    setDone(true)
    onPaid?.()
  }

  return (
    <div className="paywall-overlay checkout-overlay" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
      <div className="paywall-modal checkout-modal">
        <button type="button" className="paywall-close" onClick={onClose} aria-label="Kapat">
          ×
        </button>
        <p className="eyebrow">Atlas Connect · Ödeme</p>
        <h2 id="checkout-title">Ödeme ve Abonelik</h2>

        {done ? (
          <div className="checkout-done" role="status">
            <p>
              {method === 'transfer'
                ? 'Havale / EFT talebiniz kaydedildi (Bekliyor). Ödeme onaylanınca plan etkinleşir.'
                : 'Test ödemesi tamamlandı. ' + (corporate ? 'Kurumsal' : 'Bireysel') + ' plan etkinleştirildi.'}
            </p>
            <button type="button" className="btn primary" onClick={onClose}>
              Tamam
            </button>
          </div>
        ) : (
          <>
            <section className="checkout-section">
              <h3>Sipariş Özeti</h3>
              <dl className="checkout-summary">
                <div>
                  <dt>Seçilen plan</dt>
                  <dd>{PLAN_LABEL[plan]}</dd>
                </div>
                <div>
                  <dt>Yenileme</dt>
                  <dd>3 günlük ücretsiz deneme sonrası aylık yenilenir</dd>
                </div>
                <div>
                  <dt>Satıcı</dt>
                  <dd>Atlas Global Yazılım Ltd.</dd>
                </div>
              </dl>
            </section>

            <section className="checkout-section">
              <h3>Fatura Bilgileri</h3>
              <div className="account-form">
                <label>
                  Ad Soyad
                  <input value={fullName} onChange={(e) => { setFullName(e.target.value); setError('') }} autoComplete="name" />
                </label>
                {corporate ? (
                  <>
                    <label>
                      Şirket Ünvanı
                      <input value={company} onChange={(e) => { setCompany(e.target.value); setError('') }} autoComplete="organization" />
                    </label>
                    <label>
                      Vergi No
                      <input value={taxNo} onChange={(e) => setTaxNo(e.target.value)} inputMode="numeric" />
                    </label>
                  </>
                ) : null}
                <label>
                  E-posta
                  <input value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} type="email" autoComplete="email" />
                </label>
              </div>
            </section>

            <section className="checkout-section">
              <h3>Ödeme Yöntemi</h3>
              <div className="checkout-methods" role="radiogroup" aria-label="Ödeme yöntemi">
                {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((item) => (
                  <label key={item} className={'checkout-method' + (method === item ? ' active' : '')}>
                    <input type="radio" name="checkout-method" checked={method === item} onChange={() => setMethod(item)} />
                    {METHOD_LABEL[item]}
                  </label>
                ))}
              </div>
            </section>

            <section className="checkout-preview">
              <p className="eyebrow">Önizleme / Test Ödeme Onayı</p>
              <p className="muted small">
                Güvenlik için kart numarası ve CVV bu uygulamada girilmez veya saklanmaz. Gerçek kart girişi,
                Yönetim Paneli’nde tanımlanan iyzico / Stripe / PayTR güvenli ödeme sayfasında yapılacaktır.
              </p>
              {liveUrl ? (
                <button type="button" className="btn primary" onClick={openLiveCheckout}>
                  Güvenli Ödeme Sayfasına Git
                </button>
              ) : (
                <p className="muted small">Canlı ödeme linki henüz tanımlı değil.</p>
              )}
            </section>

            {error ? (
              <p className="error" role="alert">
                {error}
              </p>
            ) : null}

            <button type="button" className="btn primary checkout-test-btn" onClick={completeTestPayment}>
              {method === 'transfer' ? 'Havale / EFT Talebi Oluştur' : 'Test Ödemesini Tamamla ($' + price + ')'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
