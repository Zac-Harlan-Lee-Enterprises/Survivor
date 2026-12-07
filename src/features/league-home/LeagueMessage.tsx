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
 * The week 13 review, written once every picked game was final (December 7;
 * Monday night's Dallas at Seattle, picked by nobody, still to play). Short on
 * purpose (commissioner: less wordy, more funny). It names no week 14 pick.
 */
const WEEK_13_REVIEW: { heading: string; lines: string[]; callout?: string } = {
  heading: 'Word from the late commissioner',
  lines: [
    'Nobody died. All three of you won, so Death has put the straw boater back in its box and taken out the pocket watch. He held it to his ear to check it was still going. It is. So, annoyingly, are you.',
    'Last week I called Denver’s 5 points in Pittsburgh a shoe size. So Cindy and Dominic picked Denver, and Denver scored 41. Miami did not find the end zone until it was 41–3. I would apologise to the Broncos, but I am dead, and they started it.',
    'Tracy took Tampa Bay, alone, one week after Tampa lost at home by 18. Brave, until you see the Chargers are 1–11 and scored four field goals and nothing else. Last week her opponent turned it over six times. Tracy does not pick winners. She picks victims. Miami are 1–11 as well. Three of you, two opponents, two wins between them. Death says picking on the weak is his job.',
    'Elsewhere, justice. Philadelphia beat Dallas 39–38 last week and buried Allison and Melanie. This week Philadelphia led 28–14, gave up a 91-yard touchdown with three and a half minutes left, and lost. 39–38. Allison and Melanie cannot gloat. I am doing it for them.',
    'So: still 27 graves and three of you. Cindy has two lives; Dominic and Tracy have one each. Dominic has won eight in a row on his last life and Tracy seven. Death keeps making up the spare room and nobody comes. One winner, nobody goes out together, and if week 18 ends with more than one of you it goes to lives, then point margin: Cindy plus 158, Dominic plus 138, Tracy plus 117. Last week Tracy led Dominic by a safety. Now she trails him by three touchdowns. I am dead. Bring flowers.',
  ],
  // Set apart from the banter, because an instruction buried in jokes is an
  // instruction somebody misses, and two of the three are on their last life.
  callout:
    'Week 14: DM me your pick on Teams before 7:10 PM Thursday, December 10. A missing pick still costs a life, and there are still only four left.',
}

export function LeagueMessage({ week }: { week: number }) {
  if (week < 1 || week > 14) return null
  const note = WEEK_13_REVIEW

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
