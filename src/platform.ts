import { Capacitor } from '@capacitor/core'

/** True inside the iPhone/Android store app, false in a browser or the installed web app. */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform()

/** The public website, used where a link must open outside the app (calendar events). */
export const WEBSITE_URL = 'https://sheamusbjm-ops.github.io/Workout_Tracker/'
