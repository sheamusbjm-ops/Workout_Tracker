// Wording Apple asks for (App Review Guidelines 1.4.1 and 5.1.1(i)). Keep in step with the store privacy policy.

/** Reminder to check with a doctor, shown where SHEA gives exercise or diet guidance. */
export const HEALTH_NOTE =
  'SHEA gives general fitness and nutrition guidance, not medical advice. Check with a doctor before starting a new exercise or diet plan, and before making medical decisions.'

/** Contact for privacy questions. Filled in by the owner before release; null hides the line. */
export const PRIVACY_CONTACT: string | null = null

/** Date the policy takes effect, as shown on the page. null until the owner sets it. */
export const PRIVACY_EFFECTIVE: string | null = null
