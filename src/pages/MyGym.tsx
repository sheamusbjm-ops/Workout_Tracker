import { CoachAvatar } from '../components/CoachAvatar'
import { AppHeader, Row, Rows, Screen, Title } from '../components/kit'

/** A private corner for now: the coach this person designed. The full My Gym comes later. */
export function MyGym() {
  return (
    <Screen>
      <AppHeader />
      <Title note="Private to you, on this phone.">My Gym</Title>
      <CoachAvatar size={240} view="full" className="mx-auto mb-7" />
      <Rows>
        <Row href="#/coach/look" title="Change how SHEA looks" chevron />
        <Row href="#/coach" title="Talk to SHEA" chevron />
      </Rows>
    </Screen>
  )
}
