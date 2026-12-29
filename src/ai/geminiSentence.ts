export const GEMINI_API_KEY_STORAGE = 'engelsiz.geminiApiKey'
export const GEMINI_ENABLED_STORAGE = 'engelsiz.geminiEnabled'
export const GEMINI_SETTINGS_EVENT = 'engelsiz-gemini-settings'
export const GEMINI_MODEL_STORAGE = 'engelsiz.geminiModel'

const GEMINI_FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'] as const
const GEMINI_DISCOVERY_LIMIT = 5
const GEMINI_EXCLUDED_KEYWORDS = [
  'embedding',
  'imagen',
  'veo',
  'tts',
  'audio',
  'robotics',
  'computer-use',
  'aqa',
  'bisect',
  'learnlm',
  'image',
  'live',
  'native',
  'dialog',
]
const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

export type GeminiOutputLang = 'tr' | 'en'

export type GeminiKeyTestResult = {
  ok: boolean
  message: string
  model?: string
}

type GeminiErrorKind = 'missing' | 'invalid' | 'quota' | 'offline' | 'unsupported' | 'failed'

function notifyGeminiSettings(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(GEMINI_SETTINGS_EVENT))
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage
  } catch {
    return null
  }
}

// ---- IndexedDB mirror of the Gemini key/model (survives localStorage loss) ----
const GEMINI_IDB_NAME = 'engelsiz-settings'
const GEMINI_IDB_STORE = 'kv'

function openGeminiIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(GEMINI_IDB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(GEMINI_IDB_STORE)) db.createObjectStore(GEMINI_IDB_STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB açılamadı'))
  })
}

async function idbGet(key: string): Promise<string> {
  try {
    const db = await openGeminiIdb()
    const value = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction(GEMINI_IDB_STORE, 'readonly').objectStore(GEMINI_IDB_STORE).get(key)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return typeof value === 'string' ? value : ''
  } catch {
    return ''
  }
}

async function idbSet(key: string, value: string | null): Promise<void> {
  try {
    const db = await openGeminiIdb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GEMINI_IDB_STORE, 'readwrite')
      const store = tx.objectStore(GEMINI_IDB_STORE)
      if (value === null) store.delete(key)
      else store.put(value, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // mirror is best-effort
  }
}

function mirrorGeminiToIdb(): void {
  const store = storage()
  if (!store) return
  const key = store.getItem(GEMINI_API_KEY_STORAGE)?.trim() ?? ''
  const model = store.getItem(GEMINI_MODEL_STORAGE)?.trim() ?? ''
  const enabled = store.getItem(GEMINI_ENABLED_STORAGE)
  void idbSet(GEMINI_API_KEY_STORAGE, key || null)
  void idbSet(GEMINI_MODEL_STORAGE, model || null)
  if (enabled !== null) void idbSet(GEMINI_ENABLED_STORAGE, enabled)
}

/**
 * Keep the Gemini API key + model in both localStorage and IndexedDB.
 * If one side is empty (e.g. localStorage cleared by the browser) restore it from the other.
 */
export async function syncGeminiKeyStorage(): Promise<void> {
  const store = storage()
  if (!store || typeof indexedDB === 'undefined') return
  try {
    const localKey = store.getItem(GEMINI_API_KEY_STORAGE)?.trim() ?? ''
    const idbKey = (await idbGet(GEMINI_API_KEY_STORAGE)).trim()
    if (!localKey && idbKey) {
      store.setItem(GEMINI_API_KEY_STORAGE, idbKey)
      const idbModel = (await idbGet(GEMINI_MODEL_STORAGE)).trim()
      if (idbModel) store.setItem(GEMINI_MODEL_STORAGE, idbModel)
      const idbEnabled = await idbGet(GEMINI_ENABLED_STORAGE)
      store.setItem(GEMINI_ENABLED_STORAGE, idbEnabled === '0' ? '0' : '1')
      notifyGeminiSettings()
      return
    }
    if (localKey) {
      const localModel = store.getItem(GEMINI_MODEL_STORAGE)?.trim() ?? ''
      if (!localModel && idbKey === localKey) {
        const idbModel = (await idbGet(GEMINI_MODEL_STORAGE)).trim()
        if (idbModel) store.setItem(GEMINI_MODEL_STORAGE, idbModel)
      }
      mirrorGeminiToIdb()
    }
  } catch {
    // never block startup
  }
}

function loadCachedGeminiModel(): string {
  return storage()?.getItem(GEMINI_MODEL_STORAGE)?.trim() ?? ''
}

function saveCachedGeminiModel(model: string): void {
  if (model) storage()?.setItem(GEMINI_MODEL_STORAGE, model)
}

function clearCachedGeminiModel(): void {
  storage()?.removeItem(GEMINI_MODEL_STORAGE)
}

export function loadGeminiApiKey(): string {
  return storage()?.getItem(GEMINI_API_KEY_STORAGE)?.trim() ?? ''
}

export function saveGeminiApiKey(apiKey: string, model?: string): void {
  const store = storage()
  if (!store) return
  const trimmed = apiKey.trim()
  if (!trimmed) {
    clearGeminiApiKey()
    return
  }
  if ((store.getItem(GEMINI_API_KEY_STORAGE)?.trim() ?? '') !== trimmed) clearCachedGeminiModel()
  store.setItem(GEMINI_API_KEY_STORAGE, trimmed)
  store.setItem(GEMINI_ENABLED_STORAGE, '1')
  if (model?.trim()) saveCachedGeminiModel(model.trim())
  mirrorGeminiToIdb()
  notifyGeminiSettings()
}

export function clearGeminiApiKey(): void {
  const store = storage()
  if (!store) return
  store.removeItem(GEMINI_API_KEY_STORAGE)
  store.removeItem(GEMINI_MODEL_STORAGE)
  store.setItem(GEMINI_ENABLED_STORAGE, '0')
  void idbSet(GEMINI_API_KEY_STORAGE, null)
  void idbSet(GEMINI_MODEL_STORAGE, null)
  void idbSet(GEMINI_ENABLED_STORAGE, '0')
  notifyGeminiSettings()
}

export function isGeminiEnabled(): boolean {
  const key = loadGeminiApiKey()
  if (!key) return false
  const raw = storage()?.getItem(GEMINI_ENABLED_STORAGE)
  if (raw === null) return true
  return raw === '1' || raw === 'true'
}

export function setGeminiEnabled(enabled: boolean): void {
  storage()?.setItem(GEMINI_ENABLED_STORAGE, enabled ? '1' : '0')
  notifyGeminiSettings()
}

export function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

export function canUseGemini(): boolean {
  return Boolean(loadGeminiApiKey()) && isGeminiEnabled() && isBrowserOnline()
}

export function geminiLangFromTarget(target: 'TR' | 'EN'): GeminiOutputLang {
  return target === 'EN' ? 'en' : 'tr'
}

function errorMessage(kind: GeminiErrorKind, lang: GeminiOutputLang): string {
  if (lang === 'en') {
    if (kind === 'missing') return 'Enter a Gemini API key first.'
    if (kind === 'invalid') return 'The Gemini API key is invalid or unauthorized.'
    if (kind === 'quota') return 'The Gemini API quota is exhausted. Try again later.'
    if (kind === 'offline') return 'You are offline. Gemini needs an internet connection.'
    if (kind === 'unsupported') return 'The Gemini model is unavailable for this key.'
    return 'Gemini could not complete the request. Local sentence rules will be used.'
  }
  if (kind === 'missing') return 'Önce bir Gemini API anahtarı girin.'
  if (kind === 'invalid') return 'Gemini API anahtarı geçersiz veya yetkisiz.'
  if (kind === 'quota') return 'Gemini API kotası doldu. Lütfen daha sonra tekrar deneyin.'
  if (kind === 'offline') return 'Çevrimdışısınız. Gemini için internet bağlantısı gerekir.'
  if (kind === 'unsupported') return 'Bu anahtar için Gemini modeli kullanılamıyor.'
  return 'Gemini isteği tamamlanamadı. Yerel cümle kuralları kullanılacak.'
}

function classifyHttpError(status: number, body: string): GeminiErrorKind {
  const text = body.toLowerCase()
  if (status === 401 || status === 403) return 'invalid'
  if (status === 429 || text.includes('resource_exhausted') || text.includes('quota')) return 'quota'
  if (
    status === 400 &&
    (text.includes('api key') || text.includes('api_key') || text.includes('invalid') || text.includes('permission'))
  ) {
    return 'invalid'
  }
  if (status === 404 || text.includes('not found') || text.includes('not supported')) return 'unsupported'
  return 'failed'
}

function extractModelText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''
  const candidates = (payload as { candidates?: unknown }).candidates
  if (!Array.isArray(candidates) || candidates.length === 0) return ''
  const content = (candidates[0] as { content?: { parts?: Array<{ text?: string }> } }).content
  const parts = content?.parts ?? []
  return parts
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join(' ')
    .trim()
}

export function sanitizeGeminiSentence(raw: string): string {
  let text = raw.trim()
  if (!text) return ''
  text = text.replace(/^```(?:\w+)?\s*/g, '').replace(/\s*```$/g, '')
  text = text.replace(/^["'`“”‘’«»]+|["'`“”‘’«»]+$/g, '')
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0)
  text = (firstLine ?? '').replace(/^[-*]\s+/, '').trim()
  text = text.replace(/^["'`“”‘’«»]+|["'`“”‘’«»]+$/g, '').trim()
  return text
}

function buildPrompt(glosses: string[], lang: GeminiOutputLang): string {
  const languageName = lang === 'en' ? 'English' : 'Turkish'
  return [
    'You convert Turkish Sign Language (TİD) gloss tokens into one fluent spoken sentence.',
    `Output language: ${languageName} (${lang}).`,
    'Return ONLY one natural, fluent, grammatically correct sentence in that language.',
    'Preserve the exact meaning of the sign glosses.',
    'Be concise. Do not use quotes, markdown, labels, or extra explanation.',
    `Glosses: ${glosses.join(' ')}`,
  ].join('\n')
}

async function generateContent(
  model: string,
  apiKey: string,
  prompt: string,
  signal?: AbortSignal,
): Promise<{ ok: true; text: string } | { ok: false; status: number; body: string }> {
  const url = `${GEMINI_ENDPOINT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 300,
      },
    }),
    signal,
  })
  const body = await response.text()
  if (!response.ok) return { ok: false, status: response.status, body }
  try {
    return { ok: true, text: extractModelText(JSON.parse(body) as unknown) }
  } catch {
    return { ok: false, status: response.status, body }
  }
}

type GeminiAttemptFailure = {
  ok: false
  kind: GeminiErrorKind
  message: string
  status?: number
  detail?: string
}

type GeminiTextResult = { ok: true; text: string; model: string } | GeminiAttemptFailure

function googleErrorSnippet(body: string, apiKey: string): string {
  let message = ''
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown; status?: unknown } }
    if (typeof parsed.error?.message === 'string') message = parsed.error.message
    else if (typeof parsed.error?.status === 'string') message = parsed.error.status
  } catch {
    message = body
  }
  message = message.replace(/\s+/g, ' ').trim()
  if (apiKey) message = message.split(apiKey).join('***')
  message = message.replace(/AIza[0-9A-Za-z_-]{10,}/g, '***').replace(/key=[^&\s]+/gi, 'key=***')
  return message.length > 140 ? `${message.slice(0, 137)}...` : message
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function modelVersion(name: string): number {
  const match = name.match(/(\d+(?:\.\d+)?)/)
  return match ? Number.parseFloat(match[1]!) : 0
}

function rankDiscoveredModels(names: string[]): string[] {
  const unique = [...new Set(names)]
  const gemini = unique.filter((name) => name.includes('gemini'))
  const gemma = unique.filter((name) => !name.includes('gemini') && name.includes('gemma'))
  const flash = gemini.filter((name) => name.includes('flash'))
  const other = gemini.filter((name) => !name.includes('flash'))
  const byPreference = (a: string, b: string) => {
    const versionDiff = modelVersion(b) - modelVersion(a)
    if (versionDiff !== 0) return versionDiff
    const latestDiff = Number(b.includes('latest')) - Number(a.includes('latest'))
    if (latestDiff !== 0) return latestDiff
    const previewPenalty = (n: string) => (/(preview|exp)/.test(n) ? 1 : 0)
    const previewDiff = previewPenalty(a) - previewPenalty(b)
    if (previewDiff !== 0) return previewDiff
    // Same version: prefer the plain/lite flash over specialized variants.
    return a.length - b.length || a.localeCompare(b)
  }
  return [...flash.sort(byPreference), ...other.sort(byPreference), ...gemma.sort(byPreference)]
}

export async function discoverGeminiModels(
  apiKey: string,
  signal?: AbortSignal,
): Promise<{ ok: true; models: string[] } | { ok: false; status: number; body: string }> {
  const names: string[] = []
  let pageToken = ''
  for (let page = 0; page < 5; page += 1) {
    const params = new URLSearchParams({ key: apiKey, pageSize: '1000' })
    if (pageToken) params.set('pageToken', pageToken)
    const response = await fetch(`${GEMINI_ENDPOINT}?${params.toString()}`, { method: 'GET', signal })
    const body = await response.text()
    if (!response.ok) return { ok: false, status: response.status, body }
    let payload: { models?: unknown; nextPageToken?: unknown }
    try {
      payload = JSON.parse(body) as typeof payload
    } catch {
      return { ok: false, status: response.status, body }
    }
    const models = Array.isArray(payload.models) ? payload.models : []
    for (const entry of models) {
      if (!entry || typeof entry !== 'object') continue
      const model = entry as { name?: unknown; supportedGenerationMethods?: unknown }
      if (typeof model.name !== 'string') continue
      const methods = Array.isArray(model.supportedGenerationMethods) ? model.supportedGenerationMethods : []
      if (!methods.includes('generateContent')) continue
      const name = model.name.replace(/^models\//, '').toLowerCase()
      if (!name.includes('gemini') && !name.includes('gemma')) continue
      if (GEMINI_EXCLUDED_KEYWORDS.some((keyword) => name.includes(keyword))) continue
      names.push(name)
    }
    pageToken = typeof payload.nextPageToken === 'string' ? payload.nextPageToken : ''
    if (!pageToken) break
  }
  return { ok: true, models: rankDiscoveredModels(names) }
}

async function requestGeminiText(
  prompt: string,
  lang: GeminiOutputLang,
  signal?: AbortSignal,
): Promise<GeminiTextResult> {
  const apiKey = loadGeminiApiKey()
  if (!apiKey) return { ok: false, kind: 'missing', message: errorMessage('missing', lang) }
  if (!isBrowserOnline()) return { ok: false, kind: 'offline', message: errorMessage('offline', lang) }

  const state: { lastKind: GeminiErrorKind } = { lastKind: 'failed' }
  let lastStatus: number | undefined
  let lastDetail = ''
  let sawModelProblem = false
  const tried = new Set<string>()

  const attempt = async (model: string): Promise<GeminiTextResult | 'next' | 'stop'> => {
    tried.add(model)
    try {
      const result = await generateContent(model, apiKey, prompt, signal)
      if (result.ok) {
        const text = sanitizeGeminiSentence(result.text)
        if (!text) {
          state.lastKind = 'failed'
          lastStatus = 200
          lastDetail = 'empty response'
          return 'next'
        }
        saveCachedGeminiModel(model)
        return { ok: true, text, model }
      }
      const kind = classifyHttpError(result.status, result.body)
      state.lastKind = kind
      lastStatus = result.status
      lastDetail = googleErrorSnippet(result.body, apiKey)
      if (kind === 'invalid') return 'stop'
      if (kind === 'unsupported' || kind === 'quota') sawModelProblem = true
      return 'next'
    } catch (error) {
      if (isAbort(error)) throw error
      if (!isBrowserOnline()) {
        state.lastKind = 'offline'
        return 'stop'
      }
      state.lastKind = 'failed'
      lastDetail = error instanceof Error ? error.message : ''
      return 'next'
    }
  }

  const cached = loadCachedGeminiModel()
  const initial = [...(cached ? [cached] : []), ...GEMINI_FALLBACK_MODELS].filter(
    (model, index, list) => list.indexOf(model) === index,
  )
  for (const model of initial) {
    const outcome = await attempt(model)
    if (outcome === 'stop') break
    if (outcome !== 'next') return outcome
  }

  if (state.lastKind !== 'invalid' && state.lastKind !== 'offline' && (sawModelProblem || state.lastKind === 'failed')) {
    try {
      const discovered = await discoverGeminiModels(apiKey, signal)
      if (!discovered.ok) {
        const kind = classifyHttpError(discovered.status, discovered.body)
        if (kind === 'invalid') state.lastKind = 'invalid'
        lastStatus = discovered.status
        lastDetail = googleErrorSnippet(discovered.body, apiKey)
      } else {
        const candidates = discovered.models.filter((model) => !tried.has(model)).slice(0, GEMINI_DISCOVERY_LIMIT)
        for (const model of candidates) {
          const outcome = await attempt(model)
          if (outcome === 'stop') break
          if (outcome !== 'next') return outcome
        }
        if (discovered.models.length === 0 && !lastDetail) lastDetail = 'no generateContent models listed'
      }
    } catch (error) {
      if (isAbort(error)) throw error
      if (!isBrowserOnline()) state.lastKind = 'offline'
    }
  }

  if (cached && state.lastKind === 'unsupported') clearCachedGeminiModel()
  return { ok: false, kind: state.lastKind, message: errorMessage(state.lastKind, lang), status: lastStatus, detail: lastDetail }
}

export type GeminiEnhanceResult =
  | { ok: true; text: string; model: string }
  | { ok: false; message: string; detail?: string; aborted?: boolean }

export async function enhanceGlossSentenceDetailed(
  glosses: string[],
  lang: GeminiOutputLang,
  signal?: AbortSignal,
): Promise<GeminiEnhanceResult> {
  const tokens = glosses.map((token) => token.trim()).filter(Boolean)
  if (tokens.length === 0) {
    return { ok: false, message: lang === 'en' ? 'No signs to enhance.' : 'İyileştirilecek işaret yok.' }
  }
  if (!loadGeminiApiKey()) return { ok: false, message: errorMessage('missing', lang) }
  if (!isGeminiEnabled()) {
    return { ok: false, message: lang === 'en' ? 'Gemini enhancement is turned off.' : 'Gemini iyileştirme kapalı.' }
  }
  if (!isBrowserOnline()) return { ok: false, message: errorMessage('offline', lang) }
  try {
    const result = await requestGeminiText(buildPrompt(tokens, lang), lang, signal)
    if (result.ok) return { ok: true, text: result.text, model: result.model }
    const bits = [result.status ? `HTTP ${result.status}` : '', result.detail ?? ''].filter(Boolean).join(': ')
    return { ok: false, message: result.message, detail: bits || undefined }
  } catch (error) {
    if (isAbort(error)) return { ok: false, message: 'aborted', aborted: true }
    return { ok: false, message: errorMessage('failed', lang), detail: error instanceof Error ? error.message : undefined }
  }
}

export async function enhanceGlossSentence(
  glosses: string[],
  lang: GeminiOutputLang,
  signal?: AbortSignal,
): Promise<string | null> {
  const result = await enhanceGlossSentenceDetailed(glosses, lang, signal)
  return result.ok ? result.text : null
}

export async function testGeminiKey(
  apiKey = loadGeminiApiKey(),
  lang: GeminiOutputLang = 'tr',
): Promise<GeminiKeyTestResult> {
  const trimmed = apiKey.trim()
  if (!trimmed) return { ok: false, message: errorMessage('missing', lang) }
  if (!isBrowserOnline()) return { ok: false, message: errorMessage('offline', lang) }

  const previous = loadGeminiApiKey()
  const store = storage()
  const previousModel = loadCachedGeminiModel()
  const keyChanged = previous !== trimmed
  store?.setItem(GEMINI_API_KEY_STORAGE, trimmed)
  if (keyChanged) clearCachedGeminiModel()
  let discoveredModel = ''
  try {
    const result = await requestGeminiText(
      lang === 'en'
        ? 'Reply with exactly: OK'
        : 'Yalnızca şunu yaz: TAMAM',
      lang,
    )
    if (result.ok) {
      discoveredModel = result.model
      return {
        ok: true,
        model: result.model,
        message:
          lang === 'en'
            ? `Gemini connection succeeded (${result.model}).`
            : `Gemini bağlantısı başarılı (${result.model}).`,
      }
    }
    const bits = [result.status ? `HTTP ${result.status}` : '', result.detail ?? ''].filter(Boolean).join(': ')
    return { ok: false, message: bits ? `${result.message} (${bits})` : result.message }
  } catch {
    return { ok: false, message: errorMessage('failed', lang) }
  } finally {
    if (previous) store?.setItem(GEMINI_API_KEY_STORAGE, previous)
    else store?.removeItem(GEMINI_API_KEY_STORAGE)
    if (!keyChanged) {
      // Testing the saved key: always remember the model that worked.
      if (discoveredModel) saveCachedGeminiModel(discoveredModel)
      mirrorGeminiToIdb()
    } else if (previousModel) {
      saveCachedGeminiModel(previousModel)
    } else {
      clearCachedGeminiModel()
    }
  }
}
