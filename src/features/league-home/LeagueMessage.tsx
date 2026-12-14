import { Megaphone, Send } from 'lucide-react'

/**
 * The commissioner's note to the league, between the scoreboard and the
 * standings. He was buried in week 6, so it comes from the late commissioner,
 * with Death in the room: the voice the league liked best (the message from
 * beyond, week 7).
 *
 * Every number and result in it is checked against the season in
 * tests/unit/leagueMessageFacts.test.ts. Death's habits are the only fiction.
 *
 * Shown for weeks 1–15: the seed carries no results, so the engine calls week 1
 * current until the live sync lands them, at which point week 15 is.
 *
 * The week 14 review, written once every game somebody picked was final
 * (December 14; Monday night's Pittsburgh at Jacksonville, picked by nobody,
 * still to play). Short on purpose (commissioner: less wordy, more funny). It
 * names no week 15 pick and never mentions how or when anyone sent a pick.
 */
const WEEK_14_REVIEW: { heading: string; lines: string[]; callout?: string } = {
  heading: 'Word from the late commissioner',
  lines: [
    'Nobody died. Last week Death pencilled in two funerals and a trophy for one Sunday afternoon. Chicago and Detroit both won, so he spent it like the rest of you: watching Miami lose.',
    'Cindy and Tracy took Chicago, who beat Miami 29–23. Miami kicked a field goal with 1:13 left to make it one score, then remembered who they were. They are 1–12. Cindy has picked against Miami in eight of their thirteen games and won all eight. Miami is looking into a restraining order.',
    'Dominic took Detroit, who led Tennessee 31–10 and then let them score twice in the fourth quarter, the second with 1:56 to play. It finished 31–24. Death had his coat on. Dominic has now won nine straight on his last life. Death calls that loitering.',
    'So: 27 graves, three of you, four lives. Cindy has two; Dominic and Tracy one each. On point margin Cindy is plus 164, Dominic plus 145, Tracy plus 123. Tracy has won eight straight on her last life and is still third. I am dead, and even I think that is harsh.',
  ],
  // Set apart from the banter: the one thing in the note somebody will want to
  // find again, and a missed pick still costs a life.
  callout:
    'Week 15 picks lock Thursday, December 17, at 7:10 PM Central, five minutes before San Francisco at the Chargers. A missing pick still costs a life, and there are only four left.',
}

export function LeagueMessage({ week }: { week: number }) {
  if (week < 1 || week > 15) return null
  const note = WEEK_14_REVIEW

  return (
    <section className="card border-sky-400/25 p-5 md:p-6" aria-labelledby="league-message-title">
      <h2 id="league-message-title" className="eyebrow flex items-center gap-2">
        <Megaphone className="h-4 w-4 text-sky-400" aria-hidden="true" />
        {note.heading}
      </h2>
      <div className="mt-3 space-y-2 text-ink-200 lg:columns-2 lg:gap-10">
        {note.lines.map((line) => (
          <p key={line} className="max-w-3xl break-inside-avoid leading-relaxed">
            {line}
          </p>
        ))}
      </div>
      {/* Set apart on purpose: an instruction buried in a joke is an
          instruction somebody misses, and missing costs a life. */}
      {note.callout && (
        <p className="mt-4 flex max-w-3xl items-start gap-3 rounded-xl border border-gold-400/40 bg-gold-400/10 p-4 font-medium text-ink-100">
          <Send className="mt-0.5 h-4 w-4 shrink-0 text-gold-300" aria-hidden="true" />
          <span>{note.callout}</span>
        </p>
      )}
    </section>
  )
}
