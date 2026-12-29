import { useMemo, useState } from 'react'
import {
  REGISTER_METHODS,
  clearProfile,
  digitsOnly,
  isValidEmail,
  isValidPhone,
  isValidTcKimlik,
  loadProfile,
  maskSecret,
  methodLabel,
  signInBadge,
  saveProfile,
  type LocalProfile,
  type RegisterMethod,
} from '../storage/profile'

const KVKK_TEXT =
  'ATLAS 0-1 kayıt bilgilerinizi yalnızca bu cihazda, tarayıcınızın yerel deposunda tutar. Ad soyad, telefon, e-posta, T.C. kimlik numarası, engelli kimlik kartı numarası ve acil durum iletişim bilgisi; profilinizi göstermek ve gerektiğinde size ulaşılmasını kolaylaştırmak için kullanılır. Canlı sunucu veya OAuth bağlantısı henüz yoktur; bilgiler cihazınızdan silinene kadar bu tarayıcıda kalır. Kaydı silerek bu verileri kaldırabilirsiniz.'

type FormState = {
  fullName: string
  phone: string
  email: string
  tcKimlik: string
  disabilityCard: string
  emergencyName: string
  emergencyPhone: string
  kvkkAccepted: boolean
}

const EMPTY_FORM: FormState = {
  fullName: '',
  phone: '',
  email: '',
  tcKimlik: '',
  disabilityCard: '',
  emergencyName: '',
  emergencyPhone: '',
  kvkkAccepted: false,
}

function formFromProfile(profile: LocalProfile): FormState {
  return {
    fullName: profile.fullName,
    phone: profile.phone,
    email: profile.email,
    tcKimlik: profile.tcKimlik,
    disabilityCard: profile.disabilityCard,
    emergencyName: profile.emergencyName,
    emergencyPhone: profile.emergencyPhone,
    kvkkAccepted: profile.kvkkAccepted,
  }
}

export function AccountPanel() {
  const [profile, setProfile] = useState<LocalProfile | null>(() => loadProfile())
  const [method, setMethod] = useState<RegisterMethod | null>(profile?.method ?? null)
  const [editing, setEditing] = useState(!profile)
  const [form, setForm] = useState<FormState>(profile ? formFromProfile(profile) : EMPTY_FORM)
  const [error, setError] = useState('')

  const showForm = editing || !profile

  const update = (patch: Partial<FormState>) => {
    setForm((current) => ({ ...current, ...patch }))
  }

  const validationError = useMemo(() => {
    if (!form.fullName.trim()) return 'Ad Soyad zorunludur.'
    if (form.phone.trim() && !isValidPhone(form.phone)) return 'Telefon numarası en az 10 haneli olmalıdır.'
    if (form.email.trim() && !isValidEmail(form.email)) return 'Geçerli bir e-posta girin.'
    if (form.tcKimlik.trim() && !isValidTcKimlik(form.tcKimlik)) {
      return 'T.C. Kimlik Numarası 11 haneli olmalı ve 0 ile başlamamalıdır.'
    }
    if (form.emergencyPhone.trim() && !isValidPhone(form.emergencyPhone)) {
      return 'Acil durum telefonu en az 10 haneli olmalıdır.'
    }
    if (!form.kvkkAccepted) return 'Kayıt için KVKK Aydınlatma Metni onayı zorunludur.'
    return ''
  }, [form])

  const startMethod = (next: RegisterMethod) => {
    setMethod(next)
    setEditing(true)
    setError('')
    if (!profile) setForm(EMPTY_FORM)
  }

  const submit = () => {
    if (validationError) {
      setError(validationError)
      return
    }
    const now = new Date().toISOString()
    const next: LocalProfile = {
      method: method ?? (form.email.trim() ? 'email' : 'phone'),
      fullName: form.fullName.trim(),
      phone: digitsOnly(form.phone),
      email: form.email.trim(),
      tcKimlik: digitsOnly(form.tcKimlik),
      disabilityCard: form.disabilityCard.trim(),
      emergencyName: form.emergencyName.trim(),
      emergencyPhone: digitsOnly(form.emergencyPhone),
      kvkkAccepted: true,
      createdAt: profile?.createdAt ?? now,
      updatedAt: now,
    }
    saveProfile(next)
    setProfile(next)
    setEditing(false)
    setError('')
  }

  const removeAccount = () => {
    clearProfile()
    setProfile(null)
    setMethod(null)
    setEditing(true)
    setForm(EMPTY_FORM)
    setError('')
  }

  return (
    <section className="panel account-panel" aria-labelledby="hesap-kayit">
      <p className="eyebrow">Hesap</p>
      <h2 id="hesap-kayit">Hesap ve Kayıt</h2>
      <p className="local-note">
        Veriler yalnızca bu cihazda yerel olarak saklanır; canlı sunucu/OAuth bağlantısına hazırdır.
      </p>

      {profile && !editing ? (
        <div className="profile-card">
          <p className="col-label">Profil özeti</p>
          <dl className="profile-grid">
            <div>
              <dt>Kayıt yöntemi</dt>
              <dd>
                <span className={'signin-badge signin-' + profile.method}>{signInBadge(profile.method)}</span>
                <span className="muted small"> · {methodLabel(profile.method)}</span>
              </dd>
            </div>
            <div>
              <dt>Ad Soyad</dt>
              <dd>{profile.fullName}</dd>
            </div>
            <div>
              <dt>Telefon</dt>
              <dd>{profile.phone}</dd>
            </div>
            {profile.email ? (
              <div>
                <dt>E-posta</dt>
                <dd>{profile.email}</dd>
              </div>
            ) : null}
            <div>
              <dt>T.C. Kimlik Numarası</dt>
              <dd>{maskSecret(profile.tcKimlik)}</dd>
            </div>
            <div>
              <dt>Engelli Kimlik Kartı Numarası</dt>
              <dd>{maskSecret(profile.disabilityCard)}</dd>
            </div>
            {profile.emergencyName || profile.emergencyPhone ? (
              <div>
                <dt>Acil durum iletişimi</dt>
                <dd>
                  {[profile.emergencyName, profile.emergencyPhone].filter(Boolean).join(' · ')}
                </dd>
              </div>
            ) : null}
          </dl>
          <div className="toolbar-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setMethod(profile.method)
                setForm(formFromProfile(profile))
                setEditing(true)
                setError('')
              }}
            >
              Bilgileri Düzenle
            </button>
            <button type="button" className="btn danger" onClick={removeAccount}>
              Çıkış Yap
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="account-methods" role="group" aria-label="Kayıt ve giriş seçenekleri">
            {REGISTER_METHODS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn ${method === item.id ? 'primary' : 'ghost'}`}
                aria-pressed={method === item.id}
                onClick={() => startMethod(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {showForm ? (
            <form
              className="account-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                submit()
              }}
            >
              <label>
                Ad Soyad
                <input
                  value={form.fullName}
                  onChange={(event) => update({ fullName: event.target.value })}
                  autoComplete="name"
                  required
                />
              </label>
              <label>
                Telefon Numarası (isteğe bağlı)
                <input
                  value={form.phone}
                  onChange={(event) => update({ phone: event.target.value })}
                  inputMode="tel"
                  autoComplete="tel"
                />
              </label>
              <label>
                E-posta (isteğe bağlı)
                <input
                  value={form.email}
                  onChange={(event) => update({ email: event.target.value })}
                  type="email"
                  autoComplete="email"
                />
              </label>
              <label>
                T.C. Kimlik Numarası (isteğe bağlı)
                <input
                  value={form.tcKimlik}
                  onChange={(event) => update({ tcKimlik: digitsOnly(event.target.value).slice(0, 11) })}
                  inputMode="numeric"
                  maxLength={11}
                  placeholder="11 hane"
                />
              </label>
              <label>
                Engelli Kimlik Kartı Numarası
                <input
                  value={form.disabilityCard}
                  onChange={(event) => update({ disabilityCard: event.target.value })}
                />
              </label>
              <label>
                Acil Durum İletişim Kişisi
                <input
                  value={form.emergencyName}
                  onChange={(event) => update({ emergencyName: event.target.value })}
                  placeholder="İsteğe bağlı"
                />
              </label>
              <label>
                Acil Durum Telefonu
                <input
                  value={form.emergencyPhone}
                  onChange={(event) => update({ emergencyPhone: event.target.value })}
                  inputMode="tel"
                  placeholder="İsteğe bağlı"
                />
              </label>

              <details className="kvkk-box">
                <summary>KVKK Aydınlatma Metni</summary>
                <p>{KVKK_TEXT}</p>
              </details>
              <label className="check">
                <input
                  type="checkbox"
                  checked={form.kvkkAccepted}
                  onChange={(event) => update({ kvkkAccepted: event.target.checked })}
                />
                KVKK Aydınlatma Metni’ni okudum ve kabul ediyorum.
              </label>

              {error ? <p className="error">{error}</p> : null}

              <div className="toolbar-actions">
                <button type="submit" className="btn primary">
                  {profile ? 'Bilgileri Kaydet / Güncelle' : 'Kaydı Tamamla'}
                </button>
                {profile ? (
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => {
                      setEditing(false)
                      setForm(formFromProfile(profile))
                      setError('')
                    }}
                  >
                    Vazgeç
                  </button>
                ) : null}
              </div>
            </form>
          ) : (
            <p className="muted small">Kayıt için yukarıdaki yöntemlerden birini seçin.</p>
          )}
        </>
      )}
    </section>
  )
}
