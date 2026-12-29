import { useEffect, useState } from 'react'
import {
  BILLING_EVENT,
  METHOD_LABEL,
  PLAN_PRICE,
  STATUS_LABEL,
  addPayment,
  deleteLicense,
  deletePayment,
  generateLicenseCode,
  loadAdminPin,
  loadCheckoutLinks,
  loadLicenses,
  loadPayments,
  paymentsToCsv,
  saveAdminPin,
  saveCheckoutLinks,
  updatePaymentStatus,
  type LicenseCode,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentStatus,
  type PlanId,
} from '../storage/adminBilling'
import { effectiveStatus, useSubscription } from '../storage/subscription'

export function AdminPanel() {
  const subscription = useSubscription()
  const [payments, setPayments] = useState<PaymentRecord[]>(() => loadPayments())
  const [licenses, setLicenses] = useState<LicenseCode[]>(() => loadLicenses())
  const [links, setLinks] = useState(() => loadCheckoutLinks())
  const [linksNotice, setLinksNotice] = useState('')
  const [pin, setPin] = useState('')
  const [pinNotice, setPinNotice] = useState('')
  const [newPlan, setNewPlan] = useState<PlanId>('bireysel')
  const [newCustomer, setNewCustomer] = useState('')
  const [newStatus, setNewStatus] = useState<PaymentStatus>('paid-test')

  useEffect(() => {
    const sync = () => {
      setPayments(loadPayments())
      setLicenses(loadLicenses())
    }
    window.addEventListener(BILLING_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(BILLING_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const activeIndividual = payments.filter((p) => p.plan === 'bireysel' && p.status === 'paid-test').length
  const activeCorporate = payments.filter((p) => p.plan === 'kurumsal' && p.status === 'paid-test').length
  const mrr = activeIndividual * PLAN_PRICE.bireysel + activeCorporate * PLAN_PRICE.kurumsal
  const total = payments.filter((p) => p.status === 'paid-test').reduce((sum, p) => sum + p.amount, 0)
  const trialActive = effectiveStatus(subscription) === 'trial' ? 1 : 0

  const exportCsv = () => {
    const blob = new Blob([paymentsToCsv(payments)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'atlas-connect-odemeler.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  return (
    <div className="stack admin-panel">
      <section className="panel">
        <p className="eyebrow">Yönetim</p>
        <h2>Yönetim Ödeme Paneli</h2>
        <p className="muted small">
          Önizleme paneli — kayıtlar yalnızca bu cihazda saklanır. Gerçek ödeme altyapısı bağlandığında sunucuya taşınacak.
        </p>
        <div className="admin-stats">
          <div className="admin-stat"><span>Aylık Tekrarlayan Gelir (MRR)</span><strong>{'$' + mrr}</strong></div>
          <div className="admin-stat"><span>Toplam Tahsilat</span><strong>{'$' + total}</strong></div>
          <div className="admin-stat"><span>Aktif Bireysel ($15)</span><strong>{activeIndividual}</strong></div>
          <div className="admin-stat"><span>Aktif Kurumsal ($250)</span><strong>{activeCorporate}</strong></div>
          <div className="admin-stat"><span>Aktif Deneme</span><strong>{trialActive}</strong></div>
        </div>
      </section>

      <section className="panel">
        <h2>Ödeme ve Abonelik Kayıtları</h2>
        <div className="admin-add-row">
          <input value={newCustomer} onChange={(e) => setNewCustomer(e.target.value)} placeholder="Kullanıcı / kurum" />
          <select value={newPlan} onChange={(e) => setNewPlan(e.target.value as PlanId)}>
            <option value="bireysel">Bireysel ($15)</option>
            <option value="kurumsal">Kurumsal ($250)</option>
          </select>
          <select value={newStatus} onChange={(e) => setNewStatus(e.target.value as PaymentStatus)}>
            <option value="paid-test">Ödendi (Test)</option>
            <option value="pending">Bekliyor</option>
          </select>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              addPayment({
                plan: newPlan,
                customer: newCustomer.trim() || 'Manuel kayıt',
                email: '',
                amount: PLAN_PRICE[newPlan],
                currency: 'USD',
                method: 'transfer' as PaymentMethod,
                status: newStatus,
                note: 'Yönetim tarafından eklendi',
              })
              setNewCustomer('')
            }}
          >
            Kayıt Ekle
          </button>
          <button type="button" className="btn ghost" onClick={exportCsv} disabled={payments.length === 0}>
            CSV Dışa Aktar
          </button>
        </div>
        {payments.length === 0 ? (
          <p className="muted">Henüz ödeme kaydı yok.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Kullanıcı / Kurum</th>
                  <th>Tutar</th>
                  <th>Yöntem</th>
                  <th>Tarih</th>
                  <th>Durum</th>
                  <th>İşlem</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{p.plan === 'kurumsal' ? 'Kurumsal' : 'Bireysel'}</td>
                    <td>{p.company || p.customer}{p.email ? <><br /><span className="muted small">{p.email}</span></> : null}</td>
                    <td>{'$' + p.amount}</td>
                    <td>{METHOD_LABEL[p.method]}</td>
                    <td>{new Date(p.createdAt).toLocaleString('tr-TR')}</td>
                    <td><span className={'pay-status pay-' + p.status}>{STATUS_LABEL[p.status]}</span></td>
                    <td className="admin-row-actions">
                      {p.status !== 'paid-test' ? (
                        <button type="button" className="btn ghost" onClick={() => updatePaymentStatus(p.id, 'paid-test')}>
                          Onayla
                        </button>
                      ) : (
                        <button type="button" className="btn ghost" onClick={() => updatePaymentStatus(p.id, 'refunded')}>
                          İade
                        </button>
                      )}
                      <button type="button" className="btn ghost" onClick={() => deletePayment(p.id)}>
                        Sil
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Kurumsal Lisans Kodları</h2>
        <button type="button" className="btn primary" onClick={() => generateLicenseCode()}>
          Yeni Kurumsal Kod Üret
        </button>
        {licenses.length === 0 ? (
          <p className="muted">Henüz kod üretilmedi.</p>
        ) : (
          <ul className="admin-license-list">
            {licenses.map((l) => (
              <li key={l.code}>
                <code>{l.code}</code>
                <span className="muted small">
                  {l.usedBy ? 'Kullanıldı: ' + l.usedBy : 'Kullanılmadı'} · {new Date(l.createdAt).toLocaleDateString('tr-TR')}
                </span>
                <button type="button" className="btn ghost" onClick={() => deleteLicense(l.code)}>
                  Sil
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Ödeme Altyapısı Ayarları</h2>
        <div className="account-form">
          <label>
            iyzico / Stripe / PayTR Bireysel Ödeme Linki
            <input value={links.bireysel} onChange={(e) => setLinks({ ...links, bireysel: e.target.value })} placeholder="https://" inputMode="url" />
          </label>
          <label>
            Kurumsal Ödeme Linki
            <input value={links.kurumsal} onChange={(e) => setLinks({ ...links, kurumsal: e.target.value })} placeholder="https://" inputMode="url" />
          </label>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            saveCheckoutLinks(links)
            setLinksNotice('Ödeme linkleri kaydedildi.')
          }}
        >
          Kaydet
        </button>
        {linksNotice ? <p className="muted small">{linksNotice}</p> : null}
      </section>

      <section className="panel">
        <h2>Yönetim PIN</h2>
        <div className="account-form">
          <label>
            Yeni PIN
            <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" inputMode="numeric" autoComplete="off" />
          </label>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            const next = pin.trim()
            if (next.length < 4) {
              setPinNotice('PIN en az 4 karakter olmalı.')
              return
            }
            saveAdminPin(next)
            setPin('')
            setPinNotice('Yönetim PIN güncellendi.')
          }}
        >
          PIN’i Değiştir
        </button>
        <p className="muted small">
          {pinNotice || (loadAdminPin() ? 'Önizleme PIN yerel olarak saklanır — canlı sürümde sunucu doğrulamasına bağlanacak.' : '')}
        </p>
      </section>
    </div>
  )
}
