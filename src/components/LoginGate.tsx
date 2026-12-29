import { useMemo, useState } from 'react'
import { AtlasLogo } from '../brand/AtlasLogo'
import {
  digitsOnly,
  isValidEmail,
  isValidPhone,
  isValidTcKimlik,
  saveProfile,
  type LocalProfile,
  type RegisterMethod,
} from '../storage/profile'
import { saveAccount, type AccountRole } from '../storage/account'
import { findLicense, loadAdminPin, markLicenseUsed } from '../storage/adminBilling'
import { activatePlan } from '../storage/subscription'

const KVKK_TEXT =
  'ATLAS CONNECT kayıt bilgilerinizi yalnızca bu cihazda, tarayıcınızın yerel deposunda tutar. Ad soyad, telefon, e-posta, T.C. kimlik numarası, engelli kimlik kartı numarası ve acil durum iletişim bilgisi; profilinizi göstermek ve gerektiğinde size ulaşılmasını kolaylaştırmak için kullanılır. Canlı sunucu veya OAuth bağlantısı henüz yoktur; bilgiler cihazınızdan silinene kadar bu tarayıcıda kalır. Ayarlar → Hesap bölümünden çıkış yaparak bu verileri kaldırabilirsiniz.'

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

function GoogleIcon() {
  return (
    <svg className="oauth-icon" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

function AppleIcon() {
  return (
    <svg className="oauth-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
      <path d="M16.365 1.43c0 1.14-.42 2.2-1.12 2.98-.84.93-2.2 1.64-3.36 1.55-.14-1.1.42-2.27 1.1-3 .77-.83 2.13-1.46 3.38-1.53zM20.9 17.1c-.55 1.27-.82 1.84-1.53 2.96-.99 1.56-2.39 3.5-4.12 3.51-1.54.02-1.93-1-4.02-.99-2.09.01-2.52 1.01-4.06.99-1.73-.01-3.06-1.77-4.05-3.33C.36 16.06-.03 11.2 1.66 8.62c1.2-1.84 3.1-2.91 4.88-2.91 1.81 0 2.95 1 4.45 1 1.45 0 2.34-1 4.44-1 1.59 0 3.27.87 4.47 2.36-3.93 2.15-3.29 7.77 1 9.03z" />
    </svg>
  )
}

export function LoginGate() {
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<AccountRole>('bireysel')
  const [orgName, setOrgName] = useState('')
  const [orgEmail, setOrgEmail] = useState('')
  const [orgCode, setOrgCode] = useState('')
  const [adminPin, setAdminPin] = useState('')

  const update = (patch: Partial<FormState>) => {
    setForm((current) => ({ ...current, ...patch }))
    if (error) setError('')
  }

  const quickSignIn = (method: Extract<RegisterMethod, 'google' | 'apple'>) => {
    const now = new Date().toISOString()
    const profile: LocalProfile = {
      method,
      fullName: method === 'google' ? 'Google Kullanıcısı' : 'Apple Kullanıcısı',
      phone: '',
      email: '',
      tcKimlik: '',
      disabilityCard: '',
      emergencyName: '',
      emergencyPhone: '',
      kvkkAccepted: true,
      createdAt: now,
      updatedAt: now,
    }
    saveAccount({ role: 'bireysel' })
    saveProfile(profile)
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
    if (!form.kvkkAccepted) return 'Giriş için KVKK Aydınlatma Metni onayı zorunludur.'
    return ''
  }, [form])

  const submit = () => {
    if (validationError) {
      setError(validationError)
      return
    }
    const now = new Date().toISOString()
    const email = form.email.trim()
    const profile: LocalProfile = {
      method: email ? 'email' : 'phone',
      fullName: form.fullName.trim(),
      phone: digitsOnly(form.phone),
      email,
      tcKimlik: digitsOnly(form.tcKimlik),
      disabilityCard: form.disabilityCard.trim(),
      emergencyName: form.emergencyName.trim(),
      emergencyPhone: digitsOnly(form.emergencyPhone),
      kvkkAccepted: true,
      createdAt: now,
      updatedAt: now,
    }
    saveAccount({ role: 'bireysel' })
    saveProfile(profile)
  }

  const kurumsalSignIn = () => {
    const name = orgName.trim()
    const email = orgEmail.trim()
    if (!name) {
      setError('Kurum adı zorunludur.')
      return
    }
    if (!isValidEmail(email)) {
      setError('Geçerli bir kurumsal e-posta girin.')
      return
    }
    const code = orgCode.trim()
    const license = code ? findLicense(code) : null
    if (code && !license) {
      setError('Kurumsal lisans kodu bulunamadı. Kodu boş bırakıp 3 günlük kurumsal deneme ile devam edebilirsiniz.')
      return
    }
    const now = new Date().toISOString()
    if (license) {
      markLicenseUsed(license.code, name)
      activatePlan('kurumsal', license.code)
    }
    saveAccount({ role: 'kurumsal', orgName: name, orgEmail: email, licenseCode: license?.code })
    saveProfile({
      method: 'email',
      fullName: name,
      phone: '',
      email,
      tcKimlik: '',
      disabilityCard: '',
      emergencyName: '',
      emergencyPhone: '',
      kvkkAccepted: true,
      createdAt: now,
      updatedAt: now,
    })
  }

  const adminSignIn = () => {
    if (adminPin.trim() !== loadAdminPin()) {
      setError('Yönetim PIN kodu hatalı.')
      return
    }
    const now = new Date().toISOString()
    saveAccount({ role: 'admin' })
    saveProfile({
      method: 'email',
      fullName: 'Yönetim',
      phone: '',
      email: '',
      tcKimlik: '',
      disabilityCard: '',
      emergencyName: '',
      emergencyPhone: '',
      kvkkAccepted: true,
      createdAt: now,
      updatedAt: now,
    })
  }

  const switchMode = (next: AccountRole) => {
    setMode(next)
    setError('')
  }

  return (
    <div className="login-gate">
      <div className="login-gate-inner">
        <header className="login-brand">
          <AtlasLogo size={64} />
          <p className="login-brand-title">ATLAS CONNECT</p>
          <p className="login-brand-sub">Engelsiz İletişim, Sınırsız Dünya</p>
        </header>

        <section className="panel login-card" aria-labelledby="giris-baslik">
          <p className="eyebrow">Giriş</p>
          <h1 id="giris-baslik">Atlas Connect Giriş Ekranı</h1>

          <div className="login-mode-tabs" role="tablist" aria-label="Giriş türü">
            {(['bireysel', 'kurumsal', 'admin'] as AccountRole[]).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={mode === item}
                className={'login-mode-tab' + (mode === item ? ' active' : '')}
                onClick={() => switchMode(item)}
              >
                {item === 'bireysel' ? 'Bireysel' : item === 'kurumsal' ? 'Kurumsal' : 'Yönetim'}
              </button>
            ))}
          </div>

          {mode === 'kurumsal' ? (
            <form
              className="account-form login-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                kurumsalSignIn()
              }}
            >
              <label>
                Kurum Adı
                <input value={orgName} onChange={(event) => { setOrgName(event.target.value); setError('') }} autoComplete="organization" />
              </label>
              <label>
                Kurumsal E-posta
                <input value={orgEmail} onChange={(event) => { setOrgEmail(event.target.value); setError('') }} type="email" autoComplete="email" />
              </label>
              <label>
                Kurumsal Lisans Kodu (isteğe bağlı)
                <input value={orgCode} onChange={(event) => { setOrgCode(event.target.value); setError('') }} placeholder="ATLAS-B2B-XXXX" />
              </label>
              <p className="muted small">
                Geçerli lisans kodu girilirse Kurumsal plan hemen açılır. Kod yoksa 3 günlük kurumsal deneme başlar.
              </p>
              {error ? (
                <p className="error login-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button type="submit" className="btn primary login-submit">
                Kurumsal Giriş
              </button>
            </form>
          ) : null}

          {mode === 'admin' ? (
            <form
              className="account-form login-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                adminSignIn()
              }}
            >
              <label>
                Yönetim PIN
                <input
                  value={adminPin}
                  onChange={(event) => { setAdminPin(event.target.value); setError('') }}
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                />
              </label>
              <p className="muted small">Önizleme PIN: 2026 — canlı sürümde sunucu doğrulamasına bağlanacak</p>
              {error ? (
                <p className="error login-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button type="submit" className="btn primary login-submit">
                Yönetim Girişi
              </button>
            </form>
          ) : null}

          {mode === 'bireysel' ? (
          <>

          <div className="oauth-stack">
            <button type="button" className="oauth-btn oauth-google" onClick={() => quickSignIn('google')}>
              <GoogleIcon />
              <span>Google ile Devam Et</span>
            </button>
            <button type="button" className="oauth-btn oauth-apple" onClick={() => quickSignIn('apple')}>
              <AppleIcon />
              <span>Apple ile Devam Et</span>
            </button>
          </div>
          <p className="muted small oauth-note">
            Tek dokunuşla hızlı giriş — bilgilerini daha sonra Ayarlar’dan ekleyebilirsin.
          </p>

          <div className="login-divider" role="separator">
            <span>veya kişisel bilgilerle giriş yap</span>
          </div>

          <form
            className="account-form login-form"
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
              Telefon (isteğe bağlı)
              <input
                value={form.phone}
                onChange={(event) => update({ phone: event.target.value })}
                inputMode="tel"
                autoComplete="tel"
                placeholder="05xx xxx xx xx"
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

            <details className="login-optional">
              <summary>Ek bilgiler (isteğe bağlı)</summary>
              <div className="login-optional-fields">
                <label>
                  Engelli Kimlik Kartı No
                  <input
                    value={form.disabilityCard}
                    onChange={(event) => update({ disabilityCard: event.target.value })}
                  />
                </label>
                <label>
                  Acil Durum Kişisi Adı
                  <input
                    value={form.emergencyName}
                    onChange={(event) => update({ emergencyName: event.target.value })}
                  />
                </label>
                <label>
                  Acil Durum Kişisi Telefonu
                  <input
                    value={form.emergencyPhone}
                    onChange={(event) => update({ emergencyPhone: event.target.value })}
                    inputMode="tel"
                  />
                </label>
              </div>
            </details>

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

            {error ? (
              <p className="error login-error" role="alert">
                {error}
              </p>
            ) : null}

            <button type="submit" className="btn primary login-submit">
              Giriş Yap
            </button>
          </form>
          </>
          ) : null}
        </section>
      </div>
    </div>
  )
}
