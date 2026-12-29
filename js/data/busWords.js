// What is said on the bus home (game/busHome.js): what a runner says after a race that hurt, by what happened to them and by
// who they are, and what a coach can say back. In the order given: a line is known by its place, so add new ones at the end.

/** what happened @type {Record<import('../game/busHome.js').Why, string[]>} */
export const QUOTES = {
  blew: [
    'I felt great at the mile. That was the problem, wasn\'t it?',
    'My legs just quit. I kept telling them and they weren\'t listening.',
    'I could see the whole race going by me and I couldn\'t do anything.',
    'I went out with people I had no business running with.',
    'The last mile took about a year.',
    'I went way too early. I thought I was being brave.',
    'I had nothing at the top of that last hill. Nothing.',
    'Did you see how many went by me? I stopped counting.',
    'I was running so well right up until I wasn\'t.',
    'I looked at my watch at halfway and got excited. I won\'t do that again.',
  ],
  fell: [
    'I never even saw what I tripped on.',
    'Somebody clipped my heel and I was looking at grass.',
    'I\'ve still got half the course in my knee.',
    'I got up. That\'s about the only good thing I did today.',
    'By the time I was on my feet they were gone, and I chased too hard.',
    'I keep playing it back. If I\'d been one step wider, I\'m fine.',
    'My mom got it on video. I\'m not going to watch it.',
    'I was right there, and then I was on the ground.',
  ],
  close: [
    'I looked at the scores. That was one or two people, and I let more than that go by.',
    'If I hold my place we get them. I did the math twice.',
    'Nobody\'s said anything to me about it. I kind of wish they would.',
    'We were that close and I didn\'t know. Would\'ve been nice to know.',
    'The one who got me at the line. That was it, wasn\'t it?',
    'Everybody else did their job today.',
    'I had one more gear and I was saving it. I don\'t know what for.',
    'They were celebrating right next to our tent.',
    'I can live with getting beat. I can\'t stop thinking about how little it was.',
    'I heard you yell to go and I couldn\'t. I heard you, though.',
  ],
  faded: [
    'I kept waiting to feel better and I never did.',
    'They went by in ones and twos, and I let every one of them go.',
    'I think I gave up a little in the middle. I\'m just being honest.',
    'I was fine until I started thinking about how far was left.',
    'I was right where I wanted to be, and then I just went backward.',
    'I lost the pack on the hill and ran by myself the rest of the way.',
    'It wasn\'t even my legs. I just stopped racing.',
    'Every time I went to go with somebody, I talked myself out of it.',
    'I don\'t think I passed one person after the first mile.',
    'I got boxed, I got mad, and then I got tired.',
  ],
  flat: [
    'I don\'t know what that was. It wasn\'t me.',
    'I felt heavy on the warm-up. I should have said something.',
    'I\'ve been running better than that at practice. You\'ve seen it.',
    'I never got into it. It was over and I hadn\'t started.',
    'My brother asked if I was hurt. I\'m not hurt.',
    'I slept fine, I ate fine, I ran like that. I don\'t get it.',
    'I had a plan and I forgot it at the gun.',
    'I couldn\'t find anybody to run with, and I didn\'t go looking.',
    'Half the JV would\'ve beat me today.',
  ],
};
/** who they are (coaching.js PERS) @type {Record<string, string[]>} */
export const FROM_THEM = {
  worrier: [
    'I was sick to my stomach at the line. I used it all up before the gun.',
    'Are you mad? You can tell me if you\'re mad.',
    'What if that\'s just how good I am?',
    'I didn\'t sleep. I ran it about forty times in my head last night.',
  ],
  racer: [
    'I want them again. When do we see them again?',
    'I hate this. I hate sitting here having lost.',
    'Don\'t tell me it was a good effort.',
    'I\'m not talking to anybody until Monday. Except you, I guess.',
  ],
  grinder: [
    'I think I need more miles. Do I need more miles?',
    'I did every single thing on the sheet.',
    'Can I run home from the school when we get back?',
    'I\'ll be out there tomorrow at six. I just want you to know that.',
  ],
  free: [
    'I ran it how I felt, and I guess that\'s how I felt.',
    'I might have gone kind of hard on Thursday.',
    'I was having fun for a while there.',
    'You\'re going to say it\'s the easy days, aren\'t you?',
  ],
  leader: [
    'The younger ones are looking at me and I don\'t know what to tell them.',
    'It\'s so quiet back there. I should say something, and I don\'t know what.',
    'I\'m supposed to be the one they follow.',
    'I told them we\'d do it today. I said it out loud.',
  ],
  steady: [
    'That wasn\'t great, was it?',
    'I don\'t want to make a big thing of it. I just didn\'t have it.',
    'I\'ll be all right. It just stings a bit.',
    'So what do we do Monday?',
  ],
};
/** what you can say back @type {{ lift: Record<import('../game/busHome.js').Why, string[]>, push: Record<import('../game/busHome.js').Why, string[]>, rest: string[], ask: string[] }} */
export const SAY = {
  lift: {
    blew: ['I\'d rather you blow up trying than jog it in.', 'You were in that race for a while. I liked that part.', 'Happens to everybody. Happened to me plenty.', 'It was one bad mile. Forget it.'],
    fell: ['You got up and finished. I saw that.', 'That\'s bad luck, and you\'ve had yours for the year.', 'Nobody on this bus would have caught more of them than you did.', 'You were running well till you went down.'],
    close: ['All seven of you could say the same thing.', 'We don\'t get that close without you.', 'Everybody left a few points out there. It wasn\'t just you.', 'I\'d send you out there again tomorrow.'],
    faded: ['Everybody has one of these every season.', 'That was no fun, and you finished it anyway.', 'It was a bad day. You get a few of those.', 'Give it a week and you\'ll forget about it.'],
    flat: ['Some days you just don\'t have it.', 'One race. I\'ve got two months of you running well.', 'I\'m not worried about you.', 'You\'ve got a better one in you. I see it at practice.'],
  },
  push: {
    blew: ['You went out too hard. Next time you run the first mile I give you.', 'You raced the first mile and jogged the last one. Flip it.', 'You know what you did. Don\'t do it again.', 'Next time, count to a hundred before you pass anybody.'],
    fell: ['Get out wider next time. You were in traffic you didn\'t need.', 'You chased it all back in one go. Take a mile to do it.', 'Eyes up in a crowd. That one\'s on you to fix.', 'You had time to come back, and you panicked. We\'ll work on that.'],
    close: ['That spot was right there. Next time go get it.', 'Remember that jersey, because you\'ll be seeing it again.', 'This is why I tell you every place matters.', 'You had more in you. Use it next time.'],
    faded: ['You let them all go. Next time pick one and stay with them.', 'You lost it in the middle, so that\'s what we\'ll work on.', 'It\'s supposed to get hard. You still have to race.', 'I need you to fight for the next one. Can you do that?'],
    flat: ['You weren\'t racing today. You were just out there.', 'You\'re better than that and you know it. Show me.', 'Tell me your plan before the next one, and then run it.', 'There are kids on the JV who want your spot.'],
  },
  ask: ['Tell me about it. Start at the gun.', 'What do you think it was?', 'When did you know?', 'What would you do different?', 'How\'s the training feel? Be honest.', 'What are you not telling me?', 'If you were me, what would you change?', 'Go on. I\'m listening.'],
  rest: ['Take it easy till Wednesday. You\'re tired, that\'s all it is.', 'Leave the watch at home this week and just go and run.', 'Your legs are shot, so take two days easy.', 'Eat, sleep, and skip the strides this week.', 'Go jog with the freshmen Monday. Talk about anything else.', 'You\'re done until Tuesday, so go be a person for a while.'],
};
