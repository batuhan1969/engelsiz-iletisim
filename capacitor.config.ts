import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.atlasconnect.engelsiziletisim',
  appName: 'Atlas Connect',
  webDir: 'dist',
  backgroundColor: '#020612',
  server: {
    hostname: 'localhost',
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#020612',
    webContentsDebuggingEnabled: false,
  },
  ios: {
    backgroundColor: '#020612',
    contentInset: 'automatic',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
}

export default config
