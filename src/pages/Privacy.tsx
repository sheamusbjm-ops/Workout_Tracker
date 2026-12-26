import type { ReactNode } from 'react'
import { Page } from '../components/Page'
import { BackLink } from '../components/ui'
import { HEALTH_NOTE, PRIVACY_CONTACT, PRIVACY_EFFECTIVE } from '../logic/legal'
import { NEVER_SENT, SENT_WITH_CHAT } from '../logic/coachFacts'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-1.5 space-y-2 text-sm text-soft">{children}</div>
    </section>
  )
}

/** The privacy policy, kept inside the app so it opens offline (App Review Guideline 5.1.1(i)). */
export function Privacy() {
  return (
    <Page title="Privacy and safety" back={<BackLink href="#/more">More</BackLink>}>
      {PRIVACY_EFFECTIVE && <p className="-mt-2 text-sm text-dim">Effective {PRIVACY_EFFECTIVE}</p>}

      <Section title="The short version">
        <p>SHEA has no accounts, no ads, no analytics and no tracking. Your workouts, food log, profile, coach chats and health data are saved on this phone, not on our servers.
          Two optional features send limited information off the phone, and only after you turn them on: AI chat and barcode lookup.</p>
      </Section>

      <Section title="What stays on your phone">
        <p>Everything you enter or SHEA works out, including your name, email and phone number if you give them, workouts, food log, body weight, goals, injuries,
          coach conversations and data from Apple Health. We can’t see any of it.</p>
      </Section>

      <Section title="Apple Health">
        <p>If you connect Apple Health in the iPhone app, SHEA reads your weight, body fat, sleep, steps and resting heart rate to show your trends and for your weekly summary.
          It stays on this phone, is never sent to AI chat or anyone else, is never used for advertising, and SHEA never stores it in iCloud. SHEA never writes to Apple Health.
          Stop syncing in More → Health data, or change access in the Health app (your picture → Apps → SHEA).</p>
      </Section>

      <Section title="AI chat (optional, 18 and over)">
        <p>AI chat is off until you turn it on. Then each message you send goes to SHEA’s chat server, which runs on Cloudflare and passes it to an AI model run by Cloudflare Workers AI. With each message:</p>
        <ul className="list-disc space-y-1 pl-5">{SENT_WITH_CHAT.map((x) => <li key={x}>{x}</li>)}</ul>
        <p>{NEVER_SENT} Anything you type in a message is sent, so leave out details you don’t want shared.</p>
        <p>SHEA picks up short facts about your training from what you type, like when you train, and keeps them on this phone. It never saves health details there. You can see and delete them in Coach → Options, and choose there whether AI chat may see them.</p>
        <p>Our server keeps no record of your messages. Your internet address is held for about a minute to limit how fast messages can be sent.
          Cloudflare states that Workers AI doesn’t keep your messages after replying and doesn’t use them to train AI models.
          Turn AI chat off any time in Coach → Options, or hide the coach in Settings. Nothing is sent while it’s off.</p>
      </Section>

      <Section title="Barcode lookup (optional)">
        <p>If you allow it, SHEA sends the barcode number you scan or type to Open Food Facts, a free public food database, to find the food’s nutrition.
          Like any website, it receives your internet address, and its own privacy policy says it keeps visit logs for up to 3 years.
          Turn lookups off in Food → Targets.</p>
      </Section>

      <Section title="Camera">
        <p>SHEA uses the camera only to read barcodes. Pictures aren’t saved or sent anywhere.</p>
      </Section>

      <Section title="Backups and calendar files">
        <p>Backing up or adding a reminder makes a file and opens your phone’s share menu. Where it goes is your choice. Backups hold all your SHEA data, so keep them somewhere private.</p>
      </Section>

      <Section title="The website">
        <p>The SHEA website is hosted on GitHub Pages. GitHub may log technical details such as your internet address when you visit. The website keeps your data in your browser, the same way the app does.</p>
      </Section>

      <Section title="Sharing">
        <p>We share data only with the services named above, and only for the features you turn on. We don’t sell or rent data or share it for advertising,
          and we choose services whose published terms protect your data at least as well as this policy.</p>
      </Section>

      <Section title="Keeping and deleting your data">
        <p>Your data is on your phone, so you control it. Deleting SHEA deletes its data, along with any backups you haven’t saved elsewhere.
          We don’t keep what AI chat sends after the reply. To withdraw consent, turn off AI chat or barcode lookup. For anything Open Food Facts holds, contact them directly.</p>
      </Section>

      <Section title="Children">
        <p>SHEA isn’t for children under 13, and asks your age during setup. AI chat is only for people who say they’re 18 or older.</p>
      </Section>

      <Section title="Not medical advice">
        <p>{HEALTH_NOTE}</p>
      </Section>

      <Section title="Changes">
        <p>If this changes, the app will show it before the change takes effect.</p>
      </Section>

      {PRIVACY_CONTACT && (
        <Section title="Contact">
          <p><a className="underline underline-offset-2" href={`mailto:${PRIVACY_CONTACT}`}>{PRIVACY_CONTACT}</a></p>
        </Section>
      )}
    </Page>
  )
}
