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
    'I thought I was brave. I think I was just early.',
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
    'I started where I wanted to finish. Then I went backward.',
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
    'I\'ve got kids behind me on the JV who\'d have run faster today.',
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
    'I did every single thing on the sheet. Every one.',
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
/** what you can say back @type {{ lift: Record<import('../game/busHome.js').Why, string[]>, push: Record<import('../game/busHome.js').Why, string[]>, rest: string[] }} */
export const SAY = {
  lift: {
    blew: ['You found out where the edge is. Most people never go and look.', 'You were in that race. I\'d rather have that than safe.', 'It happens to everyone who ever tried to win one.', 'One bad mile. You had two good ones in front of it.'],
    fell: ['You got up and finished. I saw that.', 'That\'s bad luck, and you\'ve had yours for the year.', 'Nobody on this bus would have caught more of them than you did.', 'You were running well before it. Remember that part.'],
    close: ['Seven people ran today, and any one of them could say the same.', 'We don\'t get that close without you.', 'There\'s points all over that course. Don\'t go picking up yours.', 'I\'d send you out there again tomorrow.'],
    faded: ['Everybody has one of these. You\'ve had it now.', 'You finished it, and it was no fun at all. That counts.', 'I\'ve watched you all fall. This isn\'t who you are.', 'You\'ll have forgotten this one by the next one.'],
    flat: ['Some days there\'s nothing there. It isn\'t a reason.', 'One race. I\'ve got two months of you running well.', 'I\'m not worried about you. Don\'t you be.', 'It\'s in there. I\'ve seen it.'],
  },
  push: {
    blew: ['You went out too hard. Next time you run the first mile I give you.', 'You raced the first mile. The race is the last one.', 'You know what you did. So don\'t do it again.', 'Next time, count to a hundred before you pass anybody.'],
    fell: ['Get out wider next time. You were in traffic you didn\'t need.', 'You chased it all back in one go. Take a mile to do it.', 'Eyes up in a crowd. That one\'s on you to fix.', 'You had time to come back, and you panicked. We\'ll work on that.'],
    close: ['It was yours to get. Next time you get it.', 'Remember that jersey, because you\'ll be seeing it again.', 'Everybody in the seven matters. Now you know how much.', 'You had more. I want it before the line, not after.'],
    faded: ['You let them go. Next time you pick one and you stay.', 'The middle is where you lost it, so the middle is where we work.', 'When it gets hard, that\'s the race starting.', 'I need you to fight for the next one. Can you do that?'],
    flat: ['You weren\'t in it from the gun. I want you in it.', 'You\'re better than that and you know it. Show me.', 'Tell me your plan before the next one, and then run it.', 'That spot in the seven isn\'t a gift.'],
  },
  rest: ['Take it easy till Wednesday. You\'re tired, that\'s all it is.', 'Leave the watch at home this week and just go and run.', 'Your legs are telling you something. Two days easy.', 'Eat, sleep, and skip the strides. That\'s an order.', 'Go jog with the freshmen Monday. Talk about anything else.', 'You\'re done until Tuesday, so go be a person for a while.'],
};
