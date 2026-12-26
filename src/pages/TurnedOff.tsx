import { Page } from '../components/Page'

/** What an old link or the back button shows for a part of SHEA the person has turned off. */
export function TurnedOff({ what }: { what: 'My Gym' | 'Coach SHEA' }) {
  return (
    <Page title={what}>
      <p>{what} is turned off. Everything in it is still saved.</p>
      <a href="#/settings/features" className="mt-5 flex min-h-14 items-center justify-center rounded-xl bg-accent px-5 text-lg font-semibold text-on-accent active:brightness-90">Open Settings</a>
      <a href="#/" className="mt-2 flex min-h-12 items-center justify-center text-dim">Back to Train</a>
    </Page>
  )
}
