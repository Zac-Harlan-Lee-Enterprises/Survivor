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
 * Shown for weeks 1–13: the seed carries no results, so the engine calls week 1
 * current until the live sync lands them, at which point week 13 is.
 *
 * The week 12 review, written once Monday night settled the week (December 1).
 * Past weeks are public, so it names picks freely; it names no week 13 pick.
 */
const WEEK_12_REVIEW: { heading: string; lines: string[]; callout?: string } = {
  heading: 'Word from the late commissioner',
  lines: [
    'Two funerals this week, and I would like to thank the Dallas Cowboys, who catered. Allison and Melanie are dead. They put their last lives on Dallas on Thanksgiving. Dallas led 28–10 at half time. Dallas led 38–24 with ten minutes to play. Dallas lost 39–38 on a 59-yard field goal with two seconds left. Last week I told you Death had asked to carve. He carved. He did the whole bird, and then he stood up and asked who wanted a Cowboys leg.',
    'I want to be precise about how hard Philadelphia tried not to win this game. They went for two twice in the last ten minutes and failed both times. They needed a blocked punt for one touchdown. And the kick: Dallas’s own kicker hit from 59 yards in the third quarter, and then Philadelphia’s kicker hit from 59 to win it, so even the murder weapon was borrowed. This league has now picked the Cowboys 24 times and they are 0 for 24. Dallas has won five games this season, one of them by 17 over these same Eagles in week 7, when not one of you had them. They are not a football team. They are a serial killer who only works when we are home. Seven of the 27 headstones out there say Dallas on them.',
    'The dead deserve a word. Allison won her first game of the season by one point and lost her last by one point, which Death calls “tidy”. Melanie’s is worse. In week 2 she picked the Philadelphia Eagles, alone, and they won, and she lived. On Thursday the Eagles came back for her. Never accept a favour from Philadelphia; they keep the receipt. Each of them won nine games out of twelve. In the NFL that gets you a parade. Here it gets you a hole.',
    'Cindy and Dominic are alive, and nobody is more surprised than the New York Giants. They trailed Indianapolis 30–20 in the fourth quarter and won 34–30 on a 67-yard punt return, which means two of your lives were saved by a man catching a ball the other team gave away on purpose. Last week I called Dominic’s pick a will. The will has not been read. Death had the envelope open and his glasses on.',
    'Tracy took Washington by herself, and I said she was either the smartest person here or Death had saved her a seat. She is the smartest person here. Arizona turned the ball over six times. Washington scored two touchdowns eleven seconds apart, the second on a kickoff Arizona dropped, and won 27–17. Tracy picked the game where the other team might not turn up. They turned up. They just kept handing her the ball. Death has given her seat to Melanie.',
    'Elsewhere, Denver scored 5 points in Pittsburgh. Five. That is not a score, it is a shoe size. Tracy won with Denver in week 7, back when they were a football team and not a typo.',
    'So: 27 graves and three of you. Cindy has two lives. Dominic and Tracy have one each. You had won twenty in a row before Thursday, and Death had been checking his watch for a month. This week he put it away, took the straw boater out of its box and danced. He asked me to pass on one thing. Cindy is the only one of you who has never picked Dallas. He would like her to know they are available.',
    'Three of you left, so a word on how this ends, because it has always ended this way: there is one winner. Nobody goes out together. If a week would kill every one of you who is left, it kills nobody: you all carry on, on your last life, and keep picking until exactly one of you survives a week. There are no co-champions here. A shared title is not a championship, it is a group project, and I did not die to grade a group project. Death hates this rule. He says it is like a funeral where the body sits up. I told him that is called a wake, and he could stay for the sandwiches.',
    'The only thing that can stop it is the calendar. If week 18 ends with more than one of you still in it, or takes all of you at once, the tiebreaker settles it, not me: most lives left, then season point margin, which is every point your teams won by minus every point they lost by, then week 18 on its own. Through week 12, Cindy leads on both: two lives, plus 127. Tracy is plus 109 and Dominic plus 107. Twelve weeks of picking, and the gap between them is a safety. I am dead. Bring flowers.',
  ],
  // Set apart from the banter, because an instruction buried in jokes is an
  // instruction somebody misses, and two of the three are on their last life.
  callout:
    'Week 13: DM me your pick on Teams before 7:10 PM Thursday, December 3. A missing pick still costs a life, and there are only four lives left in this league.',
}

export function LeagueMessage({ week }: { week: number }) {
  if (week < 1 || week > 13) return null
  const note = WEEK_12_REVIEW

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
