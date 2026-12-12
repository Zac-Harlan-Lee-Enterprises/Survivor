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
 * Shown for weeks 1–14: the seed carries no results, so the engine calls week 1
 * current until the live sync lands them, at which point week 14 is.
 *
 * The week 14 picks note, written once all three picks were public (the
 * Thursday, December 10 lock has passed) and before any week 14 game that
 * somebody picked was played. It pins no week 14 result. Short on purpose
 * (commissioner: less wordy, more funny). It never mentions how or when anyone
 * sent a pick.
 */
const WEEK_14_PICKS: { heading: string; lines: string[]; callout?: string } = {
  heading: 'Word from the late commissioner',
  lines: [
    'All three picks are in, and all three of you went shopping among the poor. Miami are 1–11 and Tennessee 2–10, so your two opponents have three wins between them. Last week it was two. The league is moving upmarket. Death asked if there is a rule against picking on the weak. I wrote the rules. There is not.',
    'Cindy and Tracy both took Chicago, at Miami. Cindy has now picked whoever plays Miami in eight of its thirteen games. She is not a fan. She is a creditor.',
    'With them, the league has picked against Miami 62 times. Miami has been right twice, both in week 7, the only game it has won. It is very proud.',
    'Dominic took Detroit, alone, at home to Tennessee. Detroit has lost three games all year: Buffalo, Carolina and Chicago. Tennessee is not on the list. Dominic is trusting the process of elimination. Death says it is his favourite process.',
    'What Sunday costs. If Chicago loses, Cindy and Tracy lose together and only one of them is buried. If Detroit loses, Dominic goes. If both lose, Tracy and Dominic go and Cindy wins the league, having lost. Two funerals and a trophy in one afternoon. Death says it is the most efficient day he has had.',
  ],
  // Set apart from the banter: the one thing in the note somebody will want to
  // find again, and a missed pick still costs a life.
  callout:
    'Chicago at Miami and Tennessee at Detroit both kick off Sunday, December 13, at noon Central. Week 15 picks lock Thursday, December 17, at 7:10 PM Central, five minutes before San Francisco at the Chargers. A missing pick still costs a life.',
}

export function LeagueMessage({ week }: { week: number }) {
  if (week < 1 || week > 14) return null
  const note = WEEK_14_PICKS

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
