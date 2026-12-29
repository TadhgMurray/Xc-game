// What lands in a coach's inbox (game/inbox.js): who it's from, what they say, and four to six things to do about it.
// {a} is the runner it's about, {b} another one, {p} the recruit, {m} the next meet, {g} the season's goal, {s} the staff
// member it's about. An answer works or it doesn't: `p` is its chance. What it does (End): `a` the runner's buy-in, `am` their
// mood, `all` everyone's buy-in, `mood` everyone's mood, `tired` (the runner's, or everyone's), `fit` fitness, `boss` what the
// director thinks, `cash` money in thousands (a high school's an eighth of it), `want` how keen the recruit is, `every` how
// keen all of them are, `trust` the team's in you, `heal` weeks off an injury, `clear` the sore spot goes, `do` something in
// game/inbox.js. `cost`: what an answer costs. `left`: the weeks it can wait; `late`: what comes of leaving it.

/** @typedef {{ t: string, a?: number, am?: number, all?: number, mood?: number, tired?: number, fit?: number, boss?: number, cash?: number, want?: number, every?: number, trust?: number, heal?: number, clear?: boolean, do?: string }} End */
/** @typedef {{ say: string, sub: string, ok: End, p?: number, no?: End, cost?: number, if?: string }} Choice */
/** @typedef {'runner' | 'parent' | 'recruit' | 'boss' | 'staff' | 'other'} From */
/** @typedef {{ from: From, by?: string, who?: string, at?: string, race?: boolean, when?: 'summer' | 'season' | 'track', left: number, label: string, open: string[], opts: Choice[], late?: End, w?: number }} Mail
 *   by: who it's from, when it isn't the runner or their parent; at: the levels it's for (all of them); w: how likely, 1 usual */

/** @param {string} say @param {string} sub @param {string} t @param {Omit<End, 't'>} fx @param {number} [p] @param {string} [no] @param {Omit<End, 't'>} [nofx] @param {number} [cost] @returns {Choice} */
const A = (say, sub, t, fx, p, no, nofx, cost) => ({ say, sub, ok: { t, ...fx }, ...(no ? { p, no: { t: no, ...nofx } } : {}), ...(cost ? { cost } : {}) });
/** an answer that costs money and always works @param {number} cost @param {string} say @param {string} sub @param {string} t @param {Omit<End, 't'>} fx @returns {Choice} */
const B = (cost, say, sub, t, fx) => ({ say, sub, ok: { t, ...fx }, cost });

/** @type {Record<string, Mail>} */
export const MAIL = {
  // --- runners -------------------------------------------------------------------------------------
  job: { from: 'runner', who: 'one', at: 'hs college', left: 1, label: 'A job', open: ['I got offered shifts at the grocery store. It means missing Wednesdays.', 'Can I work Saturdays? We need the money at home.'], opts: [
    A('Take it, we\'ll work around it', 'Misses one day a week', '{a} never missed a shift or a workout.', { a: 0.07, tired: 0.05 }),
    A('Find a job with better hours', 'You make some calls', 'The running store needed somebody on Sundays.', { a: 0.08 }, 0.6, 'Nobody was hiring.', { a: 0.01 }),
    A('Run before school on Wednesdays', 'Early, and tiring', '{a} got used to the alarm.', { a: 0.03, fit: 0.01, tired: 0.08 }),
    A('Not in the season', 'Clear', '{a} said okay, and looked at the floor.', { a: -0.05 }),
    A('Ask what they need it for', 'Takes a while', 'It was for spikes. You had a pair in the closet.', { a: 0.09 }, 0.5, '{a} didn\'t want to talk about it.', { a: -0.01 }),
  ] },
  quit: { from: 'runner', who: 'low', left: 0, w: 2, label: 'Thinking about stopping', open: ['I don\'t think I want to do this anymore.', 'I\'m not having fun. I haven\'t for a while.'], opts: [
    A('Go for a run together, no watch', 'You listen', 'Six miles, and most of it wasn\'t about running.', { a: 0.14, am: 0.08 }),
    A('Take two weeks off', 'They may not come back', '{a} came back after nine days.', { a: 0.12, tired: -0.2, fit: -0.03 }, 0.7, '{a} came back, but only for the friends.', { a: 0.02, fit: -0.04 }),
    A('Tell them what they\'re close to', 'True, and it may not help', '{a} put the time you wrote down on the fridge.', { a: 0.12 }, 0.5, '{a} said that\'s the problem.', { a: -0.05 }),
    A('Give them a job on the team', 'Something other than running fast', '{a} runs the warm-up now.', { a: 0.1, all: 0.005 }),
    A('Let them decide', 'Respectful, and a risk', '{a} thought about it and stayed.', { a: 0.06 }, 0.5, '{a} took it as you not caring.', { a: -0.1 }),
  ], late: { t: 'You never answered {a}.', a: -0.12 } },
  shoes: { from: 'runner', who: 'one', at: 'hs college', left: 2, label: 'Shoes', open: ['My shoes have 700 miles on them. I taped them.', 'Is it bad if I can see my sock through the bottom?'], opts: [
    B(0.2, 'Buy them a pair', 'From the budget', '{a} wore them to dinner.', { a: 0.07 }),
    A('Give them your old pair', 'A size too big', '{a} wears two pairs of socks.', { a: 0.04 }, 0.6, 'They gave {a} a blister the size of a quarter.', { a: -0.01, tired: 0.04 }),
    A('Ask the shoe store for a deal', 'They like the team', 'Twenty percent off for everybody.', { a: 0.04, mood: 0.01 }),
    A('Hold a shoe swap', 'Everyone brings a pair', 'Eleven pairs changed hands, and one of them smelled.', { a: 0.04, all: 0.01 }),
    A('Tell them to replace them', 'Fair enough', 'New shoes by Friday.', { a: 0 }, 0.5, '{a} ran on them another three weeks.', { a: -0.02, tired: 0.05 }),
  ] },
  sleep: { from: 'runner', who: 'tired', left: 0, label: 'Not sleeping', open: ['I slept four hours, the same as yesterday.', 'I keep waking up at 3 and thinking about splits.'], opts: [
    A('Skip today', 'Rest', '{a} slept eleven hours.', { a: 0.04, tired: -0.15 }),
    A('Take the watch away for a week', 'No splits', '{a} ran by feel and slept.', { a: 0.06, tired: -0.1 }, 0.65, '{a} counted steps instead.', { a: -0.02 }),
    A('Move practice to the afternoon', 'For everyone', 'Everyone slept better, {a} most of all.', { all: 0.01, tired: -0.08 }),
    A('Send them to somebody who knows', 'The right thing', 'It took three weeks, and it worked.', { a: 0.07 }),
    A('Say everyone sleeps badly before a race', 'It might help', '{a} laughed, at least.', { a: 0.02 }, 0.4, '{a} didn\'t sleep that night either.', { a: -0.04, tired: 0.1 }),
  ] },
  dance: { from: 'runner', who: 'one', at: 'hs', left: 1, label: 'The dance', open: ['The dance is Friday. The long run is Saturday at 7.', 'Half the team is going Friday. Can we start late?'], opts: [
    A('Start at 10', 'It gets hot', 'Everyone came, some of them in last night\'s shirts.', { all: 0.02, tired: 0.02 }),
    A('Seven is seven', 'Firm', 'Everyone came. Nobody spoke for three miles.', { all: -0.01, fit: 0.01 }),
    A('Run on Sunday', 'One day later', 'A good run in the end.', { all: 0.015 }),
    A('Chaperone it', 'They\'ll be mortified', 'You did the slide, and there is video.', { mood: 0.04, all: 0.01 }),
    A('Those who go run on their own', 'Trust', 'They all did it.', { all: 0.02 }, 0.55, 'Four of them did it.', { fit: -0.005 }),
  ] },
  major: { from: 'runner', who: 'one', at: 'college', left: 2, label: 'A lab on Tuesdays', open: ['My chemistry lab is the same time as practice, all semester.', 'I can only take the class I need at 3 on Tuesdays.'], opts: [
    A('Take the class', 'You coach them alone at 6 a.m.', 'Twelve mornings, two coffees each.', { a: 0.1 }),
    A('Put a teammate with them', 'Company in the dark', 'They both got faster.', { a: 0.06, all: 0.005 }),
    A('Ask for it in the spring', 'It may be full', 'It opened again in January.', { a: 0.02 }, 0.55, 'It was full, and {a} is behind now.', { a: -0.07 }),
    A('Move Tuesday to Wednesday', 'For the whole team', 'Nobody minded much.', { a: 0.08, all: -0.005 }),
    A('Practice comes first', 'They\'ll remember it', '{a} switched majors.', { a: -0.1, fit: 0.005 }),
  ] },
  event: { from: 'runner', who: 'one', when: 'track', left: 1, label: 'Another event', open: ['Can I try the steeple? I fell over a hurdle once and liked it.', 'I think I\'m a miler. Can we find out?'], opts: [
    A('Try it at practice', 'See how it looks', '{a} looked fine.', { a: 0.05 }),
    A('Time trial on Thursday', 'Two answers in one evening', 'Faster than you thought.', { a: 0.07, tired: 0.06 }, 0.5, '{a} knows now.', { a: 0.01, tired: 0.08 }),
    A('Next year', 'Not now', '{a} wrote it down with the date.', { a: -0.01 }),
    A('Ask what they don\'t like about theirs', 'There\'s usually a reason', '{a} was tired of getting boxed in. You can fix that.', { a: 0.06 }),
    A('No, they\'re good at what they do', 'True', '{a} took it as a compliment.', { a: 0.02 }, 0.5, '{a} didn\'t.', { a: -0.04 }),
  ] },
  long: { from: 'runner', who: 'star', left: 1, label: 'Too easy', open: ['The workouts feel easy, so can I do more?', 'I finished and I wasn\'t even tired. Is that right?'], opts: [
    A('That\'s how it should feel', 'And the truth', '{a} trusts you, mostly.', { a: 0.02 }, 0.65, '{a} did two more on the way home.', { tired: 0.1, a: -0.01 }),
    A('Two more reps next time', 'A bit more work', '{a} did them well.', { a: 0.05, fit: 0.02, tired: 0.08 }),
    A('Lead the workout for the others', 'Uses the energy', 'The whole group ran faster behind {a}.', { a: 0.05, all: 0.01 }),
    A('Add a second run on Mondays', 'Easy miles', '{a} got a little fitter.', { fit: 0.015, tired: 0.06, a: 0.03 }),
    A('Say it again in three weeks', 'They\'ll be tired by then', 'Three weeks later {a} was tired.', { a: 0.01 }),
  ] },
  hurt: { from: 'runner', who: 'hurt', left: 0, w: 2, label: 'When can I run', open: ['It doesn\'t hurt today, so can I run?', 'I did stairs and it was fine. Can I start?'], opts: [
    A('On grass, ten minutes', 'A test', 'It held up.', { a: 0.05, heal: 1 }, 0.6, 'It didn\'t hold up.', { a: -0.03, heal: -1 }),
    A('Wait for the full time', 'Safe', '{a} counted the days out loud.', { a: -0.01 }),
    A('Bike with you on Saturday', 'Something to do', 'You were sore for a week. {a} wasn\'t.', { a: 0.06, fit: 0.01 }),
    B(2, 'Pay for a scan', 'Then you know', 'It was less than you both thought.', { a: 0.05, heal: 1 }),
    A('Come and hold the watch', 'They stay part of it', '{a} yelled louder than you do.', { a: 0.05, all: 0.005 }),
  ] },
  sorer: { from: 'runner', who: 'sore', left: 0, w: 2, label: 'I should have said', open: ['It\'s been sore since Tuesday. I didn\'t want to miss the workout.', 'It hurts going down stairs. Only down.'], opts: [
    A('Three days off', 'Now, and not three weeks later', 'It settled.', { clear: true, a: 0.02, fit: -0.01 }),
    A('Pool until it\'s gone', 'Keeps the fitness', '{a} hates the pool, but it worked.', { clear: true, a: -0.02 }),
    B(0.3, 'See somebody today', 'Costs a little', 'Tape, and two exercises.', { clear: true, a: 0.04 }),
    A('Thank them for telling you', 'And keep an eye on it', 'Two others told you things too.', { a: 0.05, trust: 1 }),
    A('Run and see', 'A gamble', 'It went away by itself.', { clear: true, fit: 0.01 }, 0.35, 'It got worse.', { a: -0.03, heal: -2 }),
  ] },
  relay: { from: 'runner', who: 'two', left: 1, race: true, label: 'Running it together', open: ['{b} and I want to run the first mile of {m} together. Is that okay?', '{b} goes out too fast. Can I run with {b} at {m}?'], opts: [
    A('Good idea', 'A plan of their own', 'They did it to the second.', { a: 0.05, all: 0.005 }),
    A('Everyone runs their own race', 'Simple', 'Fine by {b}.', { a: -0.02 }),
    A('Until the hill, then go', 'You help with the plan', '{a} drew it on a hand.', { a: 0.04 }),
    A('Practice it on Thursday first', 'One hard day', 'They got it right on the third try.', { a: 0.04, tired: 0.04 }),
    A('Make it three of them', 'A pack', 'Three is better than two.', { all: 0.012 }),
  ] },
  phone: { from: 'runner', who: 'one', left: 1, label: 'Online', open: ['Somebody on a message board says I\'m washed up.', 'I read what they said about us. All of it.'], opts: [
    A('Read some of it out loud together', 'It gets funny fast', 'One of them had spelled your name wrong six ways.', { a: 0.06, mood: 0.01 }),
    A('Log out until the season is over', 'Good advice', '{a} did.', { a: 0.04 }, 0.6, '{a} has a second account.', { a: -0.03 }),
    A('Tell them about yours', 'You have been called worse', '{a} feels better about it.', { a: 0.05 }),
    A('Use it', 'A racer might', '{a} taped it inside a locker.', { a: 0.05 }, 0.5, '{a} read it before every run.', { a: -0.05 }),
    A('Answer them yourself', 'You know better', 'You won, if anybody can.', { mood: 0.02 }, 0.3, 'The director has seen it.', { boss: -5 }),
  ] },
  birthday: { from: 'runner', who: 'one', left: 0, label: 'A birthday', open: ['It\'s {b}\'s birthday and nobody planned anything.', 'We want to do something for {b} at practice.'], opts: [
    A('Cake after the cooldown', 'You buy it', 'Gone in four minutes.', { mood: 0.03 }),
    A('{b} picks the workout', 'What could go wrong', 'Everyone did hills. {b} is not popular today.', { all: 0.01, tired: 0.03 }),
    A('Everyone runs {b}\'s age in miles', 'Too many miles', 'Nobody finished and nobody minded.', { mood: 0.03, tired: 0.08 }),
    A('A card', 'Simple', 'Someone drew you on it.', { mood: 0.015 }),
    A('After the race', 'It\'s a busy week', '{b} said it was fine twice.', { mood: -0.01 }),
  ] },
  // --- parents ----------------------------------------------------------------------------------------
  mileage: { from: 'parent', who: 'one', at: 'hs', left: 1, label: 'The mileage', open: ['I read that nobody under 18 should run more than 20 miles a week.', 'How many miles is {a} running? {a} won\'t say.'], opts: [
    A('Show them the plan', 'All of it', 'They put a copy on the fridge.', { a: 0.04 }),
    A('Have dinner with them', 'An evening', 'Good lasagna, and they came around.', { a: 0.05 }, 0.75, 'They had printed more articles.', { a: -0.01 }),
    A('Take a few miles off', 'It keeps the peace', '{a} noticed, and didn\'t ask.', { a: -0.02, fit: -0.01, tired: -0.05 }),
    A('Have the trainer call', 'Somebody with a degree', 'That settled it.', { a: 0.03 }),
    A('Say it\'s all in hand', 'Short', 'They let it go.', {}, 0.45, 'They wrote to the director.', { boss: -4 }),
  ] },
  playing: { from: 'parent', who: 'jv', at: 'hs', left: 1, label: 'Why JV', open: ['{a} works harder than anyone. Why JV?', 'We were told {a} would run varsity this year.'], opts: [
    A('Show them the times', 'Hard to argue with', 'They hadn\'t seen them side by side.', { a: 0.02 }, 0.7, 'They argued.', { a: -0.02 }),
    A('Give {a} a time to aim for', 'A way in', '{a} has it written on a shoe.', { a: 0.08 }),
    A('A time trial for the last place', 'Fair, and tiring', 'Everybody ran out of their skin.', { all: 0.02, tired: 0.07 }),
    A('Say you talk to runners about that', 'A line', 'They took it well.', { a: 0.01 }, 0.5, 'They sat behind you at the next meet.', { boss: -2, a: -0.02 }),
    A('Ask {a} if they want to know', 'Often it\'s the parent asking', '{a} was embarrassed, and happy on the JV.', { a: 0.05 }),
  ] },
  trip: { from: 'parent', who: 'one', at: 'hs', left: 2, label: 'A family trip', open: ['We\'ve booked a week away. {a} will miss {m}.', 'Grandma turns 90 that weekend. {a} will miss practice until Tuesday.'], race: true, opts: [
    A('Have a good time', 'And mean it', '{a} came back rested.', { a: 0.05, tired: -0.1, fit: -0.01 }),
    A('Send a plan along', 'Runs from the hotel', '{a} did it on a beach.', { a: 0.04 }),
    A('Ask if they can come back a day early', 'It costs them', 'They changed the flight.', { a: 0.02 }, 0.4, 'They were not pleased to be asked.', { a: -0.04 }),
    A('Tell {a} the place in the lineup is open', 'Hard', 'They went anyway.', { a: -0.07 }),
    A('Say you need more warning next time', 'Fair', 'They sent the rest of the year\'s dates.', { a: 0.01 }),
  ] },
  booster: { from: 'parent', by: 'The booster club', at: 'hs', left: 3, label: 'Raising money', open: ['We have forty volunteers and no ideas. What should we do?', 'We\'d like to raise some money for the team. How?'], opts: [
    A('A car wash', 'Always works', '$500, and one very clean truck.', { cash: 4 }),
    A('A 5K in the park', 'Work, and more money', 'Two hundred people came.', { cash: 12, tired: 0.03 }, 0.7, 'It rained, and thirty-one came.', { cash: 2 }),
    A('Sell cookie dough', 'Everyone will be asked', 'You ate a lot of it yourself.', { cash: 8, mood: -0.01 }),
    A('A pasta dinner before the big meet', 'Fun, and a little money', 'Everybody\'s grandparents came.', { cash: 4, mood: 0.03 }),
    A('Snacks at meets instead', 'No money, happy runners', 'Orange slices for everyone.', { mood: 0.03, all: 0.01 }),
  ] },
  thanks: { from: 'parent', who: 'one', left: 2, w: 0.6, label: 'A thank you', open: ['{a} used to hate mornings. I don\'t know what you did.', 'I just wanted to say {a} talks about the team at every meal.'], opts: [
    A('Read it to the team', 'Without the name', 'Everyone knew who it was.', { all: 0.015, a: -0.01 }),
    A('Write back', 'Two lines', 'They framed it.', { a: 0.04 }),
    A('Pass it on to the director', 'No harm in it', 'It was read out at a meeting.', { boss: 3 }),
    A('Keep it in a drawer', 'For the bad days', 'It\'s there.', { a: 0.02 }),
  ] },
  money: { from: 'parent', who: 'one', at: 'college', left: 2, label: 'The scholarship', open: ['{a}\'s roommate gets more than {a} does. Why?', 'We can\'t cover next year without more help.'], opts: [
    B(6, 'Find something', 'Out of the budget', 'Their voice changed on the phone.', { a: 0.12 }),
    A('Send them to financial aid', 'There may be a grant', 'There was a grant nobody had asked for.', { a: 0.08 }, 0.5, 'There wasn\'t.', { a: -0.04 }),
    A('Say what it would take', 'A time to run', '{a} ran it in the next race, or says so.', { a: 0.05 }, 0.5, '{a} is trying too hard now.', { a: -0.02, tired: 0.05 }),
    A('Say you don\'t discuss the others', 'Correct', 'They understood.', {}, 0.5, 'They are looking at other schools.', { a: -0.08 }),
    A('A campus job with good hours', 'Counting towels', '{a} studies there.', { a: 0.05 }),
  ] },
  // --- recruits ----------------------------------------------------------------------------------------
  visitq: { from: 'recruit', who: 'hot', at: 'college', left: 1, w: 1.6, label: 'What is it like', open: ['What do you do on a normal Tuesday?', 'Does the team actually like each other?'], opts: [
    A('Put a sophomore on the phone', 'They\'ll be honest', 'They talked for an hour, a little of it about running.', { want: 0.1 }, 0.75, 'The sophomore was too honest.', { want: -0.05 }),
    A('Send the training log', 'All of it', '{p} read every page.', { want: 0.07 }),
    A('Invite them to watch practice', 'A Tuesday, as asked', 'It was raining, and {p} liked it more for that.', { want: 0.09 }),
    A('Say what\'s hard about it too', 'Honest', '{p} said nobody else had.', { want: 0.08 }, 0.65, '{p} thanked you and went quiet.', { want: -0.04 }),
    A('Send the brochure', 'It has a nice photo', '{p} already had it.', { want: 0.01 }),
  ], late: { t: '{p} never heard back from you.', want: -0.08 } },
  other: { from: 'recruit', who: 'offered', at: 'college', left: 0, w: 2, label: 'Another offer', open: ['Another school wants an answer by Friday. I like you more, I think.', 'They offered me more. I told them I\'d talk to you first.'], opts: [
    A('Drive there tonight', 'Six hours each way', '{p}\'s family had dinner ready.', { want: 0.18, tired: 0 }),
    B(5, 'Match it', 'Out of the budget', '{p} said that helps a lot.', { want: 0.2 }),
    A('Ask for a week', 'They may not get one', 'The other school waited.', { want: 0.05 }, 0.5, 'The other school didn\'t wait.', { do: 'lost' }),
    A('Say why they\'d be better here', 'What you\'d do with them', '{p} asked good questions.', { want: 0.12 }, 0.65, '{p} had heard it before.', { want: -0.02 }),
    A('Tell them to take it', 'If it\'s right for them', '{p} told other recruits about you.', { do: 'lost', every: 0.03 }),
  ], late: { t: '{p} took the other offer.', do: 'lost' } },
  parents2: { from: 'recruit', by: 'A recruit\'s mom', who: 'hot', at: 'college', left: 1, label: 'Before we decide', open: ['Who looks after {p} when {p} gets sick?', 'What happens to {p} if running doesn\'t work out?'], opts: [
    A('Talk about the degree', 'Four years, and then a life', 'That was the answer they wanted.', { want: 0.09 }),
    A('Give them your own number', 'They will use it', 'They have used it nine times.', { want: 0.1 }),
    A('Have another parent call', 'Somebody who has been there', 'They are friends now.', { want: 0.1 }, 0.75, 'The other parent talked about the food.', { want: -0.02 }),
    A('Show them the trainer\'s room', 'They\'ll like the ice tubs', 'They liked the trainer more.', { want: 0.06 }),
    A('Promise {p} will run every race', 'You can\'t know that', 'They wrote it down.', { want: 0.12, trust: -2 }),
  ] },
  wrote: { from: 'recruit', who: 'cold', at: 'college', left: 3, label: 'A letter', open: ['I know I\'m not fast enough yet. Can I send you my log?', 'I ran 14 seconds faster last week. Did you see?'], opts: [
    A('Say yes', 'And read it', '{p} runs more alone than your seven do.', { want: 0.16 }),
    A('Send a summer plan', 'Two pages', '{p} did every day of it.', { want: 0.15 }),
    A('Say what time you need', 'Straight', '{p} said that\'s fair.', { want: 0.06 }),
    A('Offer a walk-on place', 'No promises', '{p} cried a little, by the sound of it.', { want: 0.2 }, 0.8, '{p} hoped for more.', { want: 0.02 }),
    A('Wish them luck elsewhere', 'Kind, and final', '{p} said thanks for answering.', { want: -0.2 }),
  ] },
  rumor: { from: 'recruit', who: 'committed', at: 'college', left: 0, w: 1.4, label: 'Are you leaving', open: ['Somebody said you\'re taking another job. Is that true?', 'I committed to you, not the school. Are you staying?'], opts: [
    A('I\'m staying', 'Say it plainly', '{p} told the group chat.', { every: 0.015 }),
    A('Nobody knows what happens in a year', 'Honest', '{p} thought about it and stayed.', {}, 0.7, '{p} is taking calls again.', { do: 'open' }),
    A('Have the director call too', 'Somebody above you', 'Good call, by all accounts.', { every: 0.01, boss: 1 }),
    A('Introduce the assistant', 'They\'d still know somebody', '{p} likes the assistant more than you.', {}),
  ], late: { t: '{p} took your silence as an answer.', do: 'open' } },
  // --- the director -------------------------------------------------------------------------------------
  year: { from: 'boss', at: 'hs college', left: 3, w: 0, label: 'This year', open: ['{g} That\'s what we\'d like to see this year, and a couple of smaller things.'], opts: [
    A('Sounds right', 'The goals as they are', 'Settled.', { boss: 1 }),
    A('We can do better than that', 'Everything counts for more, both ways', 'The director wrote it down.', { boss: 2, do: 'stake' }),
    A('Swap one of the small ones', 'You\'ll get another', 'Fine, said the director.', { do: 'swap' }),
    A('Not with this budget', 'Ask for money first', 'A little more was found.', { cash: 8 }, 0.45, 'There isn\'t any.', { boss: -4 }),
    A('Ask for a year to build', 'An easier goal', 'You got it.', { do: 'ease', boss: -4 }, 0.6, 'No, said the director.', { boss: -3 }),
  ], late: { t: 'The year\'s goals stand as they are.' } },
  mid: { from: 'boss', at: 'hs college', left: 0, w: 0, label: 'How is it going', open: ['Halfway through. {g} How does that look?', 'I have to tell people something about your season. {g} Will it happen?'], opts: [
    A('We\'re on course', 'If it\'s true, good', 'The director looked pleased.', { boss: 3, do: 'on' }),
    A('We\'re behind, and here\'s why', 'A missed goal will cost you less', 'The director liked hearing it from you.', { boss: 1, do: 'behind' }),
    A('Ask for some help', 'Money', 'A check came on Thursday.', { cash: 10, boss: -1 }, 0.5, 'There\'s no money this year.', { boss: -3 }),
    A('Ask for an easier goal', 'It won\'t be forgotten', 'Agreed, not happily.', { do: 'ease', boss: -6 }, 0.65, 'The goal stays.', { boss: -5 }),
    A('Promise more', 'The year counts double', 'The director is telling everyone.', { boss: 5, do: 'stake' }),
  ], late: { t: 'The director is still waiting for an answer.', boss: -8 } },
  gala: { from: 'boss', at: 'college', left: 2, label: 'The donors\' dinner', open: ['We need a coach at the donors\' dinner. Can you talk for five minutes?', 'There\'s a dinner on Thursday. Bring a runner who can speak.'], opts: [
    A('Go, and tell a good story', 'You have a few', 'Somebody wrote a check on a napkin.', { cash: 14, boss: 3 }, 0.6, 'You went eleven minutes.', { boss: 1 }),
    A('Bring your captain', 'Better than you at this', 'Three donors asked for the captain\'s number.', { cash: 10, boss: 2, all: 0.005 }),
    A('Ask for a new track', 'In front of everyone', 'Someone at table four said yes.', { cash: 30 }, 0.25, 'It got quiet.', { boss: -5 }),
    A('Send the assistant', 'It counts, a little', 'The assistant ate well.', { cash: 3 }),
    A('Practice is on Thursday', 'True', 'The director said fine.', { boss: -3, fit: 0.005 }),
  ] },
  share: { from: 'boss', at: 'hs', left: 1, label: 'The bus', open: ['Soccer needs the bus on Saturday. Can you share it?', 'There are two teams and one bus. Ideas?'], opts: [
    A('Share it', 'Leave at five', 'A goalkeeper paced your freshmen in the parking lot.', { boss: 4, tired: 0.03 }),
    A('Parents will drive', 'You ask around', 'Nine cars, one of them lost.', { boss: 3 }, 0.75, 'Only four cars came.', { boss: 2, tired: 0.06 }),
    B(3, 'Rent a van', 'From the budget', 'It had a TV.', { boss: 2, mood: 0.02 }),
    A('You asked first', 'You did', 'The bus is yours. Soccer isn\'t speaking to you.', { boss: -3 }),
    A('Run there', 'It\'s nine miles', 'They will talk about it at the reunion.', { mood: 0.03, tired: 0.12, fit: 0.01 }),
  ] },
  grades: { from: 'boss', at: 'hs college', left: 1, label: 'Grades', open: ['Two of yours are close to not being allowed to run.', 'The grades came in. We should talk about a few.'], opts: [
    A('Study hall three nights a week', 'Everybody', 'The averages went up, and so did the noise.', { boss: 5, mood: -0.01, tired: 0.02 }),
    A('Sit down with those two', 'Quiet', 'One needed glasses.', { boss: 4 }, 0.7, 'One of them is still close.', { boss: -2 }),
    A('No grades, no racing', 'Your rule', 'They both passed.', { boss: 5 }, 0.6, 'They passed, and resent it.', { boss: 3, all: -0.01 }),
    A('Teammates teach them', 'In the van', 'Half the van learned biology.', { boss: 3, all: 0.012 }),
    A('Say it\'ll work out', 'Hope', 'It did.', {}, 0.35, 'It didn\'t. The director had to call home.', { boss: -8, all: -0.01 }),
  ], late: { t: 'You never answered about the grades.', boss: -5 } },
  cut: { from: 'boss', at: 'college', left: 1, w: 0.7, label: 'A tight year', open: ['Every team has to give some money back. What can you live without?', 'We\'re short. I need something from everyone.'], opts: [
    B(10, 'Hand over $10,000', 'It will be remembered', 'The director owes you one.', { boss: 10 }),
    B(4, 'Offer less', 'A gesture', 'Fine.', { boss: 3 }),
    A('Show what you did with it', 'Results', 'They took it from golf.', { boss: 2 }, 0.5, 'They took it anyway.', { cash: -8, boss: -2 }),
    A('Raise it yourself', 'Alumni', 'Forty alumni sent twenty dollars each. One sent more.', { boss: 6 }, 0.6, 'You raised half.', { cash: -5, boss: 3 }),
    A('Say no', 'You can', 'It\'s a no, then.', { boss: -9 }),
  ], late: { t: 'They took the money without asking you again.', cash: -8 } },
  newsletter: { from: 'boss', at: 'hs college', left: 3, w: 0.7, label: 'A few words', open: ['Can you write 200 words about the team for the website?', 'The website still has last year\'s team on it. Can you send 200 words?'], opts: [
    A('Write it tonight', 'Half an hour', 'It has one joke in it. People liked it.', { boss: 3 }),
    A('Let the freshmen write it', 'Who knows', 'The best thing on the website.', { boss: 3, all: 0.01 }, 0.7, 'They wrote about the dog.', { boss: 1, mood: 0.02 }),
    A('Write about the one who finishes last', 'A good story', 'It got more letters than the football team.', { boss: 4, mood: 0.02 }),
    A('Send last year\'s', 'Nobody will notice', 'Nobody noticed.', { boss: 1 }, 0.5, 'It mentioned three people who have graduated.', { boss: -3 }),
  ] },
  // --- the staff ----------------------------------------------------------------------------------------
  poach: { from: 'staff', who: 'staff', left: 1, w: 1.2, label: 'A job offer', open: ['{s} has an offer from another program.', '{s} asked to talk with the door closed. It\'s another job.'], opts: [
    { say: 'Match it', sub: 'A raise from now on', cost: 4, ok: { t: '{s} is staying, and costs more.', do: 'raise' } },
    A('Ask them to stay for the season', 'Then we\'ll see', '{s} said yes.', {}, 0.55, '{s} starts there on Monday.', { do: 'leave' }),
    A('Give them the workouts to write', 'More to do, same money', '{s} wanted that all along.', { all: 0.005 }, 0.6, '{s} wanted the money.', { do: 'leave' }),
    A('Tell them to take it', 'And write the letter', '{s} left, and sends you runners\' names.', { do: 'leave', every: 0.03, trust: 1 }),
    A('Ask what\'s wrong', 'There may be something', 'It was the parking.', {}, 0.5, 'Nothing was wrong, it\'s just a better job.', { do: 'leave' }),
  ], late: { t: '{s} took your silence as a no, and left.', do: 'leave' } },
  clash: { from: 'staff', who: 'assistant', left: 1, label: 'Two ideas', open: ['{s} thinks Thursday is too hard, and said so in front of the team.', '{s} changed the workout while you were at the dentist.'], opts: [
    A('Try it their way for two weeks', 'It costs you nothing', 'It wasn\'t worse.', { tired: -0.05, all: 0.005 }),
    A('Talk, just the two of you', 'As it should be', 'You split the week between you.', { all: 0.01 }),
    A('Your team, your workouts', 'Clear', 'Understood.', { fit: 0.005 }, 0.6, 'It\'s cold in the office now.', { all: -0.01 }),
    A('Ask the runners', 'They\'ll have a view', 'They wanted Thursday easier too.', { all: 0.015, tired: -0.04 }, 0.6, 'Now there are three ideas.', { all: -0.01 }),
    A('Laugh about it', 'It was the dentist', 'It\'s a running joke now.', { mood: 0.01 }),
  ] },
  tape: { from: 'staff', who: 'trainer', left: 2, label: 'From the trainer', open: ['{s} says four of them have tight calves and none of them told you.', '{s} would like everyone in twenty minutes early.'], opts: [
    A('Twenty minutes early it is', 'Every day', 'It helped, by the third week.', { tired: -0.06, mood: -0.005 }),
    A('Twice a week', 'A compromise', '{s} took it.', { tired: -0.03 }),
    A('Only those four', 'Quick', 'They\'re looser.', { tired: -0.02 }),
    A('Move the hills to grass', 'Softer', 'Everyone preferred it.', { tired: -0.04, all: 0.005 }),
    A('After the big race', 'Later', 'They got through it.', {}, 0.5, 'They got tighter.', { tired: 0.06 }),
  ] },
  find: { from: 'staff', who: 'recruiter', at: 'college', left: 1, label: 'From your recruiter', open: ['{s} watched {p} in the rain. "Nobody else is calling. They should be."', '{s} says {p} is better than the times say.'], opts: [
    A('Call {p} tonight', 'A good start', '{p} thought it was a prank.', { want: 0.14 }),
    A('Go and see for yourself', 'A long drive', '{s} was right.', { want: 0.18, do: 'seen' }),
    A('Have {s} keep in touch', 'Cheap', '{s} writes every week.', { want: 0.08 }),
    A('Look at the times again', 'You trust the clock', 'The times are the times.', { do: 'seen' }),
  ] },
  // --- everybody else ------------------------------------------------------------------------------------
  paper: { from: 'other', by: 'The local paper', left: 1, label: 'A reporter', open: ['We\'re doing a page on the team. Who should we talk to?', 'What are your chances this year? In one sentence.'], opts: [
    A('The captain', 'Good with people', 'A nice piece, and a good photo.', { mood: 0.02, boss: 1 }),
    A('The seventh runner', 'Nobody ever asks', '{a} bought ten copies.', { a: 0.07 }),
    A('Say you\'ll win it', 'It will be the headline', 'They taped it up in the locker room.', { mood: 0.03, boss: 2 }, 0.5, 'Your rivals taped it up in theirs.', { mood: -0.02, boss: -2 }),
    A('Say you\'re not that good', 'Humble', 'Nobody believed you.', {}, 0.6, 'The team read it too.', { all: -0.015 }),
    A('Say no', 'A quiet week', 'A quiet week.', { tired: -0.01 }),
  ], who: 'jv' },
  rival: { from: 'other', by: 'Another coach', left: 1, label: 'A coach down the road', open: ['Want to do a workout together on Tuesday? No watches.', 'We\'re short of runners for a workout. Yours look bored.'], opts: [
    A('Yes', 'Good company', 'Both teams ran better than usual.', { fit: 0.015, tired: 0.05, mood: 0.02 }),
    A('Yes, and beat them', 'You said no watches', 'You won a workout.', { all: 0.01, tired: 0.12, fit: 0.015 }),
    A('An easy run together', 'Nothing hard', 'They swapped shirts.', { mood: 0.025 }),
    A('After the season', 'You don\'t show your cards', 'Fair.', {}),
    A('Send the JV', 'They\'ll love it', 'They came home taller.', { all: 0.012 }),
  ] },
  alum: { from: 'other', by: 'A former runner', at: 'hs college', left: 2, label: 'Back in town', open: ['I\'m home for two weeks. Can I run with the team?', 'You coached me. I\'d like to help, if you\'ll have me.'], opts: [
    A('Every day if you like', 'They\'ll push the seven', 'The seven ran out of their skins.', { fit: 0.012, tired: 0.05, mood: 0.01 }),
    A('Talk to the freshmen', 'About being slow at first', 'Nobody looked at a phone for forty minutes.', { all: 0.02 }),
    A('Pace the workout', 'Useful', 'Even splits, for once.', { fit: 0.01 }),
    A('Ask for a donation', 'Direct', 'The check cleared.', { cash: 6 }, 0.6, 'They have loans.', { mood: -0.005 }),
    A('Hold the clipboard', 'Everyone starts there', 'They found your spelling mistakes.', { mood: 0.01 }),
  ] },
  trail: { from: 'other', by: 'The parks department', at: 'hs college', left: 1, label: 'The trail is closed', open: ['The bridge is out. Your loop is closed until spring.', 'Hunters are using the woods this month. Please stay out.'], opts: [
    A('Laps in the park', 'Boring, and safe', 'Forty laps of the duck pond. They named the ducks.', { mood: -0.01, fit: 0.005 }),
    A('Drive to the other trail', 'Half an hour each way', 'It\'s better than the old one.', { mood: 0.02, tired: 0.02 }),
    A('Help fix the bridge', 'A Saturday', 'It has a plaque with the team\'s name.', { all: 0.025, tired: 0.04, boss: 2 }),
    A('Roads', 'Hard on the legs', 'Fine for a month.', { fit: 0.008 }, 0.6, 'Their shins noticed.', { tired: 0.08 }),
    A('Wear orange hats', 'It isn\'t open', 'Nobody saw you.', { fit: 0.005 }, 0.5, 'A ranger saw you.', { boss: -5 }),
  ] },
  shoe: { from: 'other', by: 'A running store', at: 'hs college', left: 3, w: 0.8, label: 'An offer', open: ['We\'d like our name on your warm-ups. We can pay a little.', 'We have forty pairs of last year\'s shoes. Interested?'], opts: [
    A('Yes', 'A small logo', 'It looks fine.', { cash: 6 }),
    A('Ask for more', 'They might', 'They found some more.', { cash: 12 }, 0.45, 'They asked soccer instead.', {}),
    A('Shoes for those who need them', 'Not everyone can buy a pair', 'Nine pairs went quietly.', { all: 0.02 }),
    A('Ask them to host a team run', 'And pizza', 'The pizza went first.', { mood: 0.03, cash: 2 }),
    A('No logos', 'Clean', 'The warm-ups stay plain.', { boss: 1 }),
  ] },
  cookies: { from: 'other', by: 'The neighbors', left: 1, w: 0.7, label: 'Your team is loud', open: ['Your runners go past at 6 a.m. talking about breakfast.', 'One of them ran through my roses. Again.'], opts: [
    A('Say sorry, with cookies', 'Works on most people', 'They wave now.', { mood: 0.01 }),
    A('Change the route', 'Easy', 'It has a hill in it.', { fit: 0.006 }),
    A('Have the team plant roses', 'A Saturday morning', 'They come to meets now, with a sign.', { all: 0.015, boss: 1 }),
    A('Tell the team to whisper', 'They can\'t', 'They tried for a day.', {}, 0.4, 'They whispered louder.', { boss: -2 }),
    A('Don\'t answer', 'It\'s only roses', 'Nothing more was said.', {}, 0.5, 'They called the director.', { boss: -4 }),
  ] },
  heat: { from: 'other', by: 'The weather service', when: 'summer', left: 0, label: 'A heat warning', open: ['98 degrees on Thursday. Stay in if you can.', 'Air quality is bad through Friday.'], opts: [
    A('Run at 5:30 a.m.', 'Nobody will thank you', 'Cool, and beautiful, and nobody thanked you.', { fit: 0.008, tired: 0.03 }),
    A('Treadmills', 'If there are enough', 'Two people fell off.', { mood: -0.005 }),
    A('Swim', 'A day off by another name', 'The best practice of the summer.', { mood: 0.04, fit: -0.003 }),
    A('Cancel it', 'Rest', 'They rested.', { tired: -0.06, fit: -0.005 }),
    A('Run as planned', 'They\'ll race in heat too', 'They coped.', { fit: 0.012 }, 0.45, 'Three of them sat down and couldn\'t get up.', { tired: 0.15, boss: -5 }),
  ] },
};
