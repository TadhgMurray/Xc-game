// After a race on the track (game/trackTalk.js): what a runner says walking off, by how it went, and what you can say. Short:
// the next race is coming.

/** @typedef {'won' | 'pr' | 'up' | 'ok' | 'blew' | 'fell' | 'faded' | 'flat'} How */
/** @type {Record<How, string[]>} */
export const OFF = {
  won: ['Did you see that?', 'I knew it with 200 to go.', 'I wasn\'t even tired. Okay, maybe a little bit tired.', 'Nobody came with me. I kept waiting for somebody.', 'I want to do that again right now.', 'My legs are shaking.'],
  pr: ['Is that really my time?', 'I looked at the clock and thought it was broken.', 'I could have gone faster.', 'It didn\'t even feel fast.', 'Tell me the time again.', 'Finally.'],
  up: ['They all came back to me.', 'I passed so many people.', 'I waited, like you said.', 'I had way too much left.', 'I should have gone sooner.', 'That last lap was fun.'],
  ok: ['That was about what I had.', 'I can\'t tell if that was good.', 'I was boxed in the whole way.', 'It went by fast.', 'I kept looking for a gap.', 'Fine, I guess.'],
  blew: ['I went too early.', 'I couldn\'t feel my arms at the end.', 'It was so easy, and then it wasn\'t.', 'I got excited.', 'The bell went and I had nothing.', 'I thought I could hold it.'],
  fell: ['Somebody got my heel.', 'I was right there, and then I was on the ground.', 'Is my knee bleeding?', 'I didn\'t even see it.', 'I got up. That\'s all I\'ve got.'],
  faded: ['They went, and I didn\'t go.', 'I lost them on the back straight.', 'I stopped racing in the third lap.', 'I kept telling myself next lap.', 'Every time I looked up there was another one.'],
  flat: ['I had nothing today.', 'My legs were gone in the warm-up.', 'I felt slow from the gun.', 'I don\'t want to talk about it.', 'I\'m better than that.', 'It was over before it started.'],
};
/** what you say, when it went well, so-so and badly */
export const BACK = {
  good: {
    lift: ['That was great', 'I\'m proud of that one', 'You ran it perfectly', 'Best I\'ve seen you run'],
    push: ['There\'s more in there', 'Now do it at the big one', 'You can go sooner next time', 'Good. Don\'t get comfortable'],
    ask: ['How did it feel?', 'When did you know?', 'What did you see at the bell?', 'What would you change?'],
  },
  ok: {
    lift: ['Solid. We can use that', 'You did your job', 'That\'s a fine place to start', 'You stayed in it'],
    push: ['There\'s more in there', 'Next time, make a move', 'You can go sooner next time', 'I want you closer at the bell'],
    ask: ['How did it feel?', 'Where could you have gone?', 'What did you see at the bell?', 'What would you change?'],
  },
  bad: {
    lift: ['You were brave out there', 'Everybody has one of these', 'I\'m not worried about you', 'There\'s another race next week'],
    push: ['You\'re better than that', 'Tell me how you\'ll run the next one', 'You let them go', 'You know what went wrong. Fix it'],
    ask: ['What happened out there?', 'When did it go?', 'How were your legs?', 'What did you see at the bell?'],
  },
  jog: ['Keep moving, jog ten minutes', 'Stay loose, and don\'t sit down'],
  sit: ['Sit down and eat something', 'Get your feet up in the shade'],
  cool: ['Go cool down with the others', 'Long cooldown, then watch the rest'],
  none: ['Say nothing', 'Hand over a water and wait'],
};
/** what they say when you ask about it, by what the race did to them @type {Record<How, string[]>} */
export const TOLD = {
  won: ['"I just wanted it more, I think."', '"I heard you. On the back straight. I heard you."'], pr: ['"Smooth. Then it hurt, and I was nearly done."', '"I counted laps and didn\'t think about anything."'],
  up: ['"I picked one jersey at a time."', '"I was scared to go early. I shouldn\'t be."'], ok: ['"I never really decided to race."', '"I was boxed in and I waited too long."'],
  blew: ['"I felt good at 400 and got greedy."', '"I was trying to beat one person and forgot the rest."'], fell: ['"I was too close to the ones in front."', '"I\'ll run wider next time."'],
  faded: ['"I started thinking about how far was left."', '"I heard breathing behind me and gave up a bit."'], flat: ['"I haven\'t slept well this week."', '"I think I\'m just tired."'],
};
