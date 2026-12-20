// Motivational and funny lifting quotes for the home screen. One per day; tap for another.
export interface Quote { text: string; by: string }

export const QUOTES: Quote[] = [
  { text: 'Everybody wants to be a bodybuilder, but nobody wants to lift no heavy-ass weights.', by: 'Ronnie Coleman' },
  { text: 'Yeah buddy! Light weight, baby!', by: 'Ronnie Coleman' },
  { text: 'The Iron never lies to you.', by: 'Henry Rollins' },
  { text: 'The last three or four reps is what makes the muscle grow.', by: 'Arnold Schwarzenegger' },
  { text: 'Strength does not come from winning. Your struggles develop your strengths.', by: 'Arnold Schwarzenegger' },
  { text: 'The worst thing I can be is the same as everybody else.', by: 'Arnold Schwarzenegger' },
  { text: 'Hard work beats talent when talent doesn’t work hard.', by: 'Tim Notke' },
  { text: 'It never gets easier, you just get better.', by: 'Unknown' },
  { text: 'Do something today that your future self will thank you for.', by: 'Unknown' },
  { text: 'Excuses don’t burn calories.', by: 'Unknown' },
  { text: 'Sore today, strong tomorrow.', by: 'Unknown' },
  { text: 'The only bad workout is the one that didn’t happen.', by: 'Unknown' },
  { text: 'Somewhere someone is training while you’re making excuses.', by: 'Unknown' },
  { text: 'Squat till you puke, then squat some more. (Please don’t.)', by: 'Gym folklore' },
  { text: 'I don’t sweat. I sparkle.', by: 'Unknown' },
  { text: 'Friends don’t let friends skip leg day.', by: 'Unknown' },
  { text: 'My warm-up is your workout. My workout is a nap afterwards.', by: 'Unknown' },
  { text: 'Rest day? Never heard of her. (Take your rest days.)', by: 'Unknown' },
  { text: 'You can’t flex fat.', by: 'Unknown' },
  { text: 'There are no shortcuts. Everything is reps, reps, reps.', by: 'Arnold Schwarzenegger' },
  { text: 'Pain is temporary. Quitting lasts forever.', by: 'Lance Armstrong' },
  { text: 'Discipline is choosing between what you want now and what you want most.', by: 'Unknown' },
  { text: 'Good things come to those who sweat.', by: 'Unknown' },
  { text: 'If it doesn’t challenge you, it doesn’t change you.', by: 'Fred DeVito' },
  { text: 'Lift heavy, eat clean, be patient.', by: 'Unknown' },
  { text: 'Nobody cares. Work harder.', by: 'Cameron Hanes' },
  { text: 'Be the type of person you want to meet.', by: 'Unknown' },
  { text: 'The bar doesn’t care how you feel today.', by: 'Unknown' },
  { text: 'Protein shake first, existential crisis second.', by: 'Unknown' },
  { text: 'Abs are made in the kitchen. Biceps are made in the squat rack, apparently.', by: 'Gym folklore' },
]

/** Same quote all day, a new one each day. */
export function quoteIndexForDay(now: number, count = QUOTES.length): number {
  const d = new Date(now)
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)
  return ((day % count) + count) % count
}
