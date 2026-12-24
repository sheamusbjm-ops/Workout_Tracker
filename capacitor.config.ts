import type { CapacitorConfig } from '@capacitor/cli'

// iPhone app wrapper. The web app is built with `npm run build:native` into dist/
// and copied into ios/ by `npx cap sync ios`.
const config: CapacitorConfig = {
  // Bundle ID: permanent once the app is created in App Store Connect.
  appId: 'com.sheamusbjm.shea',
  appName: 'SHEA',
  webDir: 'dist',
  ios: {
    // Content runs under the notch/home bar like the installed web app does.
    contentInset: 'never',
    backgroundColor: '#0e0e10',
    // Lets the user long-press links etc. like Safari; no remote debugging in release builds.
    webContentsDebuggingEnabled: false,
  },
}

export default config
