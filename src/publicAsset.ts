/** Resolve a file from `public/` for root, subpath, and Capacitor WebView hosts. */
export function publicAsset(path: string): string {
  const base = import.meta.env.BASE_URL || './'
  const clean = path.replace(/^\//, '')
  return `${base}${clean}`
}
