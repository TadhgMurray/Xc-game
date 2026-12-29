// More of the coach's mail (game/inbox.js, in the way of data/inboxWords.js): the coaches of your rivals (game/rivalCoach.js), and the ones who
// used to run for you (game/alumni.js). {r} is the rival coach, {v} their program, {x} the one who used to run for you. Three more things
// an answer can `do`: `watch` the recruit has been seen, `trip` one more scouting trip, `bet` something rides on the next time you meet them,
// `off` the other coach stops asking, `take` the recruit goes to them.

/** @typedef {import('./inboxWords.js').End} End @typedef {import('./inboxWords.js').Choice} Choice @typedef {import('./inboxWords.js').Mail} Mail */
/** @param {string} say @param {string} sub @param {string} t @param {Omit<End, 't'>} fx @param {number} [p] @param {string} [no] @param {Omit<End, 't'>} [nofx] @param {number} [cost] @returns {Choice} */
const A = (say, sub, t, fx, p, no, nofx, cost) => ({ say, sub, ok: { t, ...fx }, ...(no ? { p, no: { t: no, ...nofx } } : {}), ...(cost ? { cost } : {}) });
/** @param {number} cost @param {string} say @param {string} sub @param {string} t @param {Omit<End, 't'>} fx @returns {Choice} */
const B = (cost, say, sub, t, fx) => ({ say, sub, ok: { t, ...fx }, cost });

/** @type {Record<string, Mail>} */
export const RIVAL_MAIL = {
  // --- after the same recruit ------------------------------------------------------------------------------
  rvcall: { from: 'recruit', who: 'chased', at: 'college', left: 1, w: 6, label: 'Somebody else is calling', open: ['{r} from {v} calls every night. What should I tell them?', 'I got a letter from {r} at {v}. A real one, in an envelope.'], opts: [
    A('Go and see {p} this week', 'A long drive', 'You were the one who came.', { want: 0.13, do: 'watch' }),
    A('Say what {p} would run here', 'With a plan on paper', '{p} put it on the wall.', { want: 0.12 }, 0.7, '{p} said {v} has a plan too.', { want: 0.01 }),
    A('Have the captain call', 'Somebody their own age', 'They talked for an hour. Mostly about food.', { want: 0.09 }),
    A('Go and listen to them', 'You sound sure of yourself', '{p} did, and wasn\'t impressed.', { want: 0.16, do: 'off' }, 0.5, '{p} liked {v} a lot.', { want: -0.08 }),
    A('Leave it to {p}', 'No pressure', '{p} said thanks for not calling every night.', { want: 0.04 }),
  ], late: { t: '{p} hasn\'t heard from you. {v} calls every night.', want: -0.07 } },
  rvsaid: { from: 'recruit', who: 'chased', at: 'college', left: 1, w: 5, label: 'What they say about you', open: ['{r} told me you run people into the ground. Is that true?', '{r} says half your runners get hurt.'], opts: [
    A('Show {p} the injury list', 'All of it', '{p} counted, and it was fine.', { want: 0.14 }, 0.65, 'It was a bad year for it.', { want: -0.05 }),
    A('Give {p} the captain\'s number', 'Ask somebody who runs here', 'The captain said it\'s hard, and good.', { want: 0.11 }),
    A('Say something about {v}', 'Two can do that', '{p} laughed.', { want: 0.06 }, 0.4, '{p} said that\'s what {r} did.', { want: -0.09 }),
    A('Call {r}', 'Coach to coach', '{r} said sorry, and stopped.', { want: 0.03, do: 'off' }, 0.5, '{r} said good luck.', {}),
    A('Say that you do work hard', 'True, and some leave over it', '{p} said good.', { want: 0.12 }, 0.6, '{p} got quiet.', { want: -0.06 }),
  ], late: { t: '{p} took it as a yes.', want: -0.06 } },
  rvoffer: { from: 'recruit', who: 'chased', at: 'college', left: 0, w: 4, label: 'A better offer', open: ['{v} offered me more. I have to tell {r} on Friday.', '{r} says there\'s a place for me at {v} if I sign this week.'], opts: [
    B(4, 'Match it', 'Out of the budget', '{p} never wanted to go to {v} anyway.', { want: 0.18, do: 'off' }),
    A('Have {p} here on Thursday', 'The day before', '{p} ate with the team and forgot about Friday.', { want: 0.14 }, 0.75, '{p} came, and still wasn\'t sure.', { want: 0.03 }),
    A('Say a good offer has no deadline', 'You\'re guessing', 'The Friday came and went.', { want: 0.1, do: 'off' }, 0.55, '{r} meant it.', { do: 'take' }),
    A('Ask what {p} would miss', 'About here', 'It was a long list.', { want: 0.08 }),
    A('Let {p} go', 'And be nice about it', '{p} told two others how you took it.', { do: 'take', every: 0.03 }),
  ], late: { t: '{p} signed with {v}.', do: 'take' } },
  // --- everything else between you -----------------------------------------------------------------------------
  rvbet: { from: 'other', who: 'coach', left: 1, w: 1.3, label: 'A bet', open: ['Loser wears the other team\'s hat for a week. You in?', 'My team against yours, next time out. I have a hat for you.'], opts: [
    A('You\'re on', 'The team hears about it', 'Everybody knows about the hat.', { mood: 0.01, do: 'bet' }),
    A('You\'re on, and the JV too', 'All of them care now', 'The JV made a poster.', { all: 0.01, do: 'bet' }),
    A('A cake for the losers', 'You like them', '{r} said chocolate.', { mood: 0.01 }),
    A('No bets', 'It\'s only a race', '{r} said you\'re no fun.', {}),
  ] },
  rvpaper: { from: 'other', who: 'coach', left: 1, label: 'In the paper', open: ['I told the paper you\'ll fade. Nothing personal.', 'They asked me who to beat. I didn\'t say you. Sorry.'], opts: [
    A('Pin it on the board', 'They\'ll read it every day', 'Somebody underlined it.', { all: 0.018 }, 0.75, 'Some of them believed it.', { mood: -0.02 }),
    A('Say something back', 'In the same paper', 'It was a good line.', { mood: 0.02, boss: -1 }, 0.6, 'It read worse than it sounded.', { mood: -0.01, boss: -2 }),
    A('Say {r} is right to worry', 'Calm', 'The team liked that.', { mood: 0.015 }),
    A('Say nothing', 'It\'s Tuesday', 'By Friday nobody remembered.', {}),
    A('Send {r} the bus schedule', 'So they know when you get in', '{r} sent back a map to second place.', { mood: 0.01 }),
  ] },
  rvshare: { from: 'other', who: 'coach', left: 1, label: 'Half a bus', open: ['We have half a bus free for the next one. Want it?', 'Same hotel as you next time. Split the van?'], opts: [
    A('Yes', 'Cheaper, and strange', 'They sang the whole way. Yours joined in.', { cash: 1.5, mood: 0.01 }),
    A('Yes, and sit with {r}', 'You might learn something', '{r} talked about training for two hours.', { cash: 1.5, fit: 0.008 }),
    A('Lend them ours', 'Your turn to be nice', '{r} owes you one.', { boss: 1 }),
    A('No thanks', 'Your team wants quiet', 'It was quiet.', { tired: -0.01 }),
  ] },
  rvstaff: { from: 'other', who: 'coach', left: 2, label: 'A question about you', open: ['How do you get them to run like that in November? Honestly.', 'What are you doing on Tuesdays? They look good.'], opts: [
    A('Tell them everything', 'It isn\'t a secret', '{r} told you theirs. You wrote some of it down.', { fit: 0.01 }),
    A('Say it\'s the sleep', 'It mostly is', 'Your runners heard, and went to bed.', { tired: -0.03 }),
    A('Tell them half', 'The boring half', '{r} said there has to be more.', {}),
    A('Make something up', 'Backwards Tuesdays', '{r} tried it for a week.', { mood: 0.02 }, 0.7, '{r} checked with your runners.', { mood: -0.005 }),
  ] },
  rvrun: { from: 'other', who: 'coach', when: 'summer', left: 1, label: 'A summer run', open: ['Both teams, one trail, Saturday at six. I\'ll bring melon.', 'Yours and mine run together this weekend? Nobody has to know.'], opts: [
    A('We\'ll be there', 'Good company', 'They came back covered in dust and talking.', { mood: 0.025, fit: 0.005 }),
    A('Only the ones who want to', 'In summer', 'Everybody wanted to.', { mood: 0.015 }),
    A('Yes, and race the last mile', 'It will happen anyway', 'You\'d call it a tie.', { fit: 0.012, tired: 0.06 }),
    A('Not this year', 'You keep your plans', '{r} saved you some melon.', {}),
  ] },
};

/** @type {Record<string, Mail>} */
export const ALUM_MAIL = {
  algive: { from: 'other', who: 'alum', left: 2, w: 1.6, label: 'Wants to give', open: ['I did all right for myself. What does the team need?', 'I never paid for a pair of spikes at your place. I\'d like to now.'], opts: [
    A('Whatever you want to give', 'No strings', '{x} sent a check and a note.', { cash: 7 }),
    A('Something with your name on it', 'More, if they like the idea', 'There\'s a bench now with {x} on it.', { cash: 12, boss: 1 }, 0.6, '{x} didn\'t want the fuss.', { cash: 3 }),
    A('Shoes for the ones who need them', 'It goes straight to them', 'Four boxes came on Monday.', { mood: 0.025, all: 0.01 }),
    A('A little every year', 'Slower', '{x} set it up that night.', { cash: 5, boss: 2 }),
    A('Come and eat with us first', 'Before any money', '{x} stayed until ten, and gave anyway.', { cash: 5, mood: 0.015 }),
  ] },
  alrun: { from: 'other', who: 'alum', left: 1, w: 1.4, label: 'In town on Thursday', open: ['I\'m in town. Can I jump in on Thursday?', 'I still have the singlet. Is there a workout this week?'], opts: [
    A('Pace the workout', 'Even laps', '{x} hit every split and couldn\'t walk after.', { fit: 0.015 }),
    A('Run with the slow ones', 'They never get a guest', '{x} told them how slow {x} used to be.', { all: 0.018 }),
    A('Race the seven', 'One mile', '{x} lost by a stride. Everyone was very happy.', { mood: 0.03, tired: 0.05 }),
    A('Talk after practice', 'Ten minutes, on the grass', 'It went forty.', { mood: 0.015, all: 0.008 }),
    A('Take {a} for a long run', 'Just the two of them', '{a} came back with a plan.', { a: 0.09, tired: 0.02 }),
  ] },
  alfind: { from: 'other', who: 'alumrec', at: 'college', left: 1, w: 2.4, label: 'One for you', open: ['There\'s a kid here called {p}. You should look.', 'I coach against {p}\'s school now. I\'d call, if I were you.'], opts: [
    A('What\'s {p} like?', '{x} has seen plenty', '{x} told you all of it.', { do: 'watch', want: 0.04 }),
    A('Can you talk to {p}?', 'It means more from a runner', '{x} said the right things.', { want: 0.14 }),
    A('Drive over together', 'A day out', '{x} still talks the whole way.', { do: 'watch', want: 0.1, tired: 0 }),
    A('Keep an eye out for more', 'Not only this one', '{x} sent you a list of meets, with one circled.', { do: 'trip' }),
    A('You have enough names', 'You do', '{x} said okay.', {}),
  ] },
  aleye: { from: 'other', who: 'alum', at: 'hs pro', left: 2, w: 1.6, label: 'Eyes out there', open: ['I time meets on weekends. I see everybody. Want me to look?', 'I coach the little ones now. Some of them can really go.'], opts: [
    A('Yes, tell me who', 'A free look', '{x} circled a meet on the calendar.', { do: 'trip' }),
    A('Tell them about us', 'Good word of mouth', '{x} wears the old shirt to every meet.', { all: 0.006, boss: 1 }),
    A('Come and help here', 'Once a week', '{x} runs the drills on Mondays.', { fit: 0.01 }),
    A('Just say hi for me', 'You have your own list', '{x} did.', { mood: 0.005 }),
  ] },
  aljob: { from: 'other', who: 'alum', left: 1, label: 'A favor', open: ['I\'m up for a coaching job. Would you put in a word?', 'They want a reference. You\'re the only boss I ever liked.'], opts: [
    A('Call them today', 'You mean every word', '{x} got it.', { boss: 1, mood: 0.01 }, 0.7, 'They had somebody already. {x} was glad you called.', { mood: 0.005 }),
    A('Write a letter', 'A long one', '{x} framed it.', { mood: 0.01 }),
    A('Come and work here first', 'See if you like it', '{x} holds the watch on Tuesdays now.', { fit: 0.01 }),
    A('Tell {x} what it\'s really like', 'The hours, the buses', '{x} still wants it.', { mood: 0.005 }),
  ] },
  alteam: { from: 'other', who: 'alum', when: 'season', left: 1, label: 'About the team', open: ['I watched the last one. We used to go out harder than that.', 'I read the results and got worried. Are they okay?'], opts: [
    A('Come and tell them', 'In person', '{x} was nicer to their faces.', { all: 0.015 }, 0.7, 'It turned into a speech about the old days.', { mood: -0.015 }),
    A('Ask what {x} saw', 'From the outside', '"They stop talking to each other after two miles."', { all: 0.01 }),
    A('Say it\'s a different team', 'It is', '{x} said fair enough.', {}),
    A('Say you know', 'You do', '{x} sent cookies.', { mood: 0.015 }),
  ] },
  alrace: { from: 'other', who: 'alum', left: 1, label: 'Old against new', open: ['Us against your team, two miles, in the park. We\'ve been training. A little.', 'There are nine of us. Set a date.'], opts: [
    A('This Saturday', 'A hard two miles', 'The old ones went out in 4:50 and paid for it.', { mood: 0.03, tired: 0.08, fit: 0.01 }),
    A('Send the JV', 'About fair', 'It came down to the last bend.', { all: 0.018 }),
    A('Make it a relay', 'Mixed teams', 'Nobody knows who won.', { mood: 0.03, tired: 0.02 }),
    A('Sell tickets', 'Hot dogs too', 'Forty people came.', { cash: 3, mood: 0.01, tired: 0.05 }),
    A('After the season', 'Fresh legs first', '{x} said they need the time anyway.', { mood: 0.005 }),
  ] },
  alwarn: { from: 'other', who: 'alum', at: 'hs college', left: 1, label: 'About {a}', open: ['I had coffee with {a}. I think something\'s wrong.', '{a} wrote to me. You should ask how it\'s going.'], opts: [
    A('Ask {a} today', 'On the warm-up', '{a} had been waiting for somebody to.', { a: 0.12, am: 0.05 }),
    A('Ask {x} to stay in touch', 'They talk already', 'They run together on Sundays.', { a: 0.08 }),
    A('Give {a} an easy week', 'Without saying why', '{a} noticed.', { a: 0.06, tired: -0.12, fit: -0.01 }),
    A('Wait for {a} to come to you', 'It\'s theirs to say', '{a} did, on Friday.', { a: 0.08 }, 0.5, '{a} didn\'t.', { a: -0.06 }),
  ], late: { t: '{a} heard that you knew, and never asked.', a: -0.08 } },
};
