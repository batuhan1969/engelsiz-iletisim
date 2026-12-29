import { useState } from 'react'
import { CheckoutModal } from './CheckoutModal'
import type { PlanId } from '../storage/adminBilling'
import {
  effectiveStatus,
  formatRemaining,
  remainingMs,
  useSubscription,
} from '../storage/subscription'

export function PaywallModal({ onClose }: { onClose?: () => void }) {
  const subscription = useSubscription()
  const status = effectiveStatus(subscription)
  const blocking = status === 'expired'
  const [licenseCode, setLicenseCode] = useState(subscription.licenseCode ?? '')
  const [message] = useState<string | null>(null)
  const [checkoutPlan, setCheckoutPlan] = useState<PlanId | null>(null)

  const activate = (plan: 'bireysel' | 'kurumsal') => {
    setCheckoutPlan(plan)
  }



  if (checkoutPlan) {
    return (
      <CheckoutModal
        plan={checkoutPlan}
        onClose={() => {
          setCheckoutPlan(null)
          if (onClose && effectiveStatus(subscription) !== 'expired') onClose()
        }}
      />
    )
  }

  return (
    <div className={'paywall-overlay' + (blocking ? ' blocking' : '')} role="dialog" aria-modal="true" aria-labelledby="paywall-title">
      <div className="paywall-modal">
        {!blocking && onClose ? (
          <button type="button" className="paywall-close" onClick={onClose} aria-label="Kapat">
            ×
          </button>
        ) : null}
        <p className="eyebrow">Atlas Connect · Abonelik</p>
        <h2 id="paywall-title">
          {blocking ? 'Deneme süreniz doldu' : 'Planınızı seçin'}
        </h2>
        <p className="muted">
          {status === 'trial'
            ? '3 Günlük Tam Erişim Ücretsiz Deneme: kalan süre ' + formatRemaining(remainingMs(subscription)) + '. Tüm özellikler açık.'
            : status === 'expired'
              ? '3 günlük ücretsiz deneme sona erdi. Kullanmaya devam etmek için bir plan seçin.'
              : status === 'bireysel'
                ? 'Şu an Bireysel plan etkin.'
                : 'Şu an Kurumsal plan etkin.'}
        </p>

        <div className="paywall-plans">
          <div className={'paywall-card' + (status === 'bireysel' ? ' current' : '')}>
            <p className="eyebrow">Bireysel Plan</p>
            <p className="paywall-price">
              $15 <span>/ ay</span>
            </p>
            <ul>
              <li>Kişisel kullanım</li>
              <li>Sınırsız canlı çeviri</li>
              <li>Stüdyo ve model eğitimi</li>
              <li>AI cümle oluşturma</li>
            </ul>
            <button type="button" className="btn primary" onClick={() => activate('bireysel')}>
              Bireysel Planı Seç ($15/ay)
            </button>
          </div>

          <div className={'paywall-card kurumsal' + (status === 'kurumsal' ? ' current' : '')}>
            <p className="eyebrow">Kurumsal Plan (B2B)</p>
            <p className="paywall-price">
              $250 <span>/ ay</span>
            </p>
            <ul>
              <li>Kurum lisansı</li>
              <li>Çoklu kullanıcı</li>
              <li>Özel TİD sözlüğü</li>
              <li>Öncelikli destek</li>
            </ul>
            <label className="paywall-license">
              Kurumsal lisans kodu
              <input
                type="text"
                value={licenseCode}
                placeholder="ATLAS-KURUM-XXXX"
                onChange={(event) => setLicenseCode(event.target.value)}
              />
            </label>
            <button type="button" className="btn primary" onClick={() => activate('kurumsal')}>
              Kurumsal Planı Seç ($250/ay)
            </button>
            <p className="muted small">
              Kurumsal lisans ve teklif için: Atlas Global Yazılım Ltd. ile iletişime geçin.
            </p>
          </div>
        </div>

        <p className="paywall-preview-note">
          Önizleme / Test Aktivasyonu — gerçek ödeme altyapısı bağlandığında aktif olacak.
        </p>
        {message ? (
          <p className="backup-message" role="status">
            {message}
          </p>
        ) : null}
        {blocking && onClose ? (
          <button type="button" className="btn ghost paywall-test-dismiss" onClick={onClose}>
            Önizleme: Şimdilik kapat (test)
          </button>
        ) : null}
      </div>
    </div>
  )
}
