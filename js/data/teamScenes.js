// More of the team's moments (teamWords.js has the first ones and what each part means), one line to a telling, and more ways to
// answer the first ones (ALSO). Kept short: what happened, then what you do.

/** @typedef {import('./teamWords.js').Scene} Scene @typedef {import('./teamWords.js').Choice} Choice @typedef {import('./teamWords.js').End} End */
/** One answer: what you do, what to expect, its chance, how it goes, and how it goes wrong. @param {string} say @param {string} sub @param {[string, Omit<End, 't'>]} ok @param {number} [p] @param {[string, Omit<End, 't'>]} [no] @param {number} [lead] @returns {Choice} */
const A = (say, sub, ok, p, no, lead) => ({ say: [say], sub, ok: { t: [ok[0]], ...ok[1] }, ...(no ? { p, no: { t: [no[0]], ...no[1] } } : {}), ...(lead ? { lead } : {}) });

/** @type {Record<string, Scene>} */
export const MORE = {
  sick: { who: 'team', label: 'Something going around', open: ['Three of them are coughing and nobody wants to miss practice.', 'Half the team has a cold.'], opts: [
    A('Send the sick ones home', 'They miss a few days', ['It stopped at three.', { tired: -0.04, mood: 0.01 }]),
    A('Everyone runs alone this week', 'Safe, and lonely', ['Nobody else caught it.', { mood: -0.02, tired: -0.03 }]),
    A('Easy runs only', 'Might be enough', ['Everyone was better by Friday.', { tired: -0.03 }], 0.6, ['Two more of them caught it.', { tired: 0.06 }]),
    A('Practice as normal', 'A gamble', ['They ran it off somehow.', { all: 0.005 }], 0.4, ['Now most of the team is sick.', { tired: 0.12, mood: -0.02 }]),
    A('Make soup', 'It can\'t hurt', ['They finished the pot.', { all: 0.015, mood: 0.02 }]),
  ] },
  test: { who: 'one', label: 'A test', open: ['{a} has a big test the morning after your hardest workout.', '{a} is failing a class and just told you.'], opts: [
    A('Move their workout', 'They do it alone on Friday', ['{a} passed, and ran the workout Friday.', { a: 0.06 }]),
    A('Give them the day off', 'One session missed', ['{a} passed with a B.', { a: 0.05, tired: -0.04 }]),
    A('Find them a tutor', 'Slow, but it lasts', ['The tutor runs too, as it turns out.', { a: 0.05 }]),
    A('Study on the bus', 'They won\'t love it', ['It worked out.', { a: 0.01 }], 0.5, ['{a} gets carsick reading.', { a: -0.03 }]),
    A('Practice comes first', 'Hard line', ['{a} did both, and barely slept.', { a: 0.01, tired: 0.05 }], 0.35, ['{a} failed the test and blames you.', { a: -0.09 }]),
  ] },
  parent: { who: 'one', label: 'A parent calls', open: ['{a}\'s dad thinks the training is wrong, and has a spreadsheet.', '{a}\'s mom wants to know why {a} isn\'t running faster.'], opts: [
    A('Meet them and explain it', 'Takes an afternoon', ['They left happy, and you kept the spreadsheet.', { a: 0.04 }], 0.75, ['It turned into a two hour argument.', { a: -0.02 }]),
    A('Ask {a} what they think', 'It\'s their running', ['{a} trusts the plan and told them so.', { a: 0.06 }], 0.65, ['{a} agrees with the spreadsheet.', { a: -0.03 }]),
    A('Say you only talk to runners', 'Clear', ['They got the message.', { a: 0.01 }], 0.5, ['The next email went to your boss.', { a: -0.04 }]),
    A('Invite them to practice', 'They\'ll see for themselves', ['They came, and brought oranges.', { a: 0.04, mood: 0.01 }]),
    A('Don\'t reply', 'It may go away', ['It went away.', {}], 0.35, ['{a} heard about it at home.', { a: -0.05 }]),
  ] },
  couple: { who: 'cold', label: 'A breakup', open: ['{a} is seeing {b}\'s ex, and {b} found out at practice.'], opts: [
    A('Put them in different groups', 'Keeps the peace', ['Practice was quiet for once.', { ab: 0.05 }]),
    A('Talk to {b}', 'The one who\'s hurt', ['{b} needed somebody to hear it.', { b: 0.07 }]),
    A('Ask {a} to give it some room', 'Not really your business', ['{a} understood.', { ab: 0.12 }], 0.5, ['{a} said it wasn\'t your business.', { a: -0.05 }]),
    A('Tell both to leave it at home', 'Firm', ['They run together and don\'t mention it.', { ab: 0.08 }], 0.5, ['They didn\'t leave it at home.', { ab: -0.15 }]),
    A('Stay out of it', 'Wise, maybe', ['It blew over in two weeks.', { ab: 0.02 }], 0.5, ['The whole team is talking about it.', { ab: -0.1, all: -0.01 }]),
  ] },
  dog: { who: 'team', label: 'A stray dog', open: ['A stray dog followed the long run home and won\'t leave.'], opts: [
    A('Team dog', 'You know this is a mistake', ['The dog has a bib now.', { mood: 0.05, all: 0.015 }]),
    A('Find the owner', 'The right thing', ['The owner lives two miles away and lets them visit.', { mood: 0.03 }]),
    A('Take it to a shelter', 'Nobody will like it', ['A senior went back and adopted it.', { mood: 0.02 }], 0.4, ['Nobody talked on the drive back.', { mood: -0.03 }]),
    A('Take it home yourself', 'Your house, your problem', ['It sleeps on your couch and comes to every meet.', { mood: 0.04, all: 0.01 }]),
  ] },
  van: { who: 'team', race: true, label: 'The van broke down', open: ['The van died an hour from {m}.'], opts: [
    A('Call parents for rides', 'Slow', ['Everyone made it with an hour to spare.', { all: 0.01 }]),
    A('Pay for taxis', 'Quick', ['Five taxis in a row. They thought it was great.', { mood: 0.03 }]),
    A('Warm up by the road', 'They\'ll have a story', ['It got them laughing.', { all: 0.025 }], 0.6, ['It started raining.', { mood: -0.02, tired: 0.03 }]),
    A('Fix it yourself', 'Do you know how?', ['It was a loose hose. You\'re a hero.', { all: 0.035 }], 0.4, ['Now it\'s broken and you\'re covered in oil.', { mood: 0.01, tired: 0.03 }]),
  ] },
  hair: { who: 'team', race: true, label: 'Hair', open: ['They want to bleach their hair before {m}, all of them.'], opts: [
    A('Go ahead', 'Harmless', ['It came out orange, and they love it.', { all: 0.03 }]),
    A('Only if you win something', 'Something to run for', ['They\'ve bought the bleach already.', { all: 0.02, mood: 0.02 }]),
    A('Join in', 'You have a job to keep', ['Your hair is orange too.', { all: 0.045 }]),
    A('No', 'You\'ll be the bad guy', ['They did it anyway, one stripe each.', { all: 0.01 }], 0.5, ['They think you\'re no fun.', { mood: -0.03 }]),
  ] },
  diet: { who: 'one', label: 'Not eating enough', open: ['{a} has been skipping meals. Two teammates came to tell you.'], opts: [
    A('Talk to {a} alone, gently', 'Most of the time, right', ['{a} was relieved that somebody asked.', { a: 0.07 }], 0.75, ['{a} said everything is fine, and left.', { a: -0.02 }]),
    A('Set up a dietitian', 'Somebody who knows', ['{a} has a plan and looks better already.', { a: 0.06, tired: -0.04 }]),
    A('Hold {a} out until they\'ve seen a doctor', 'Safe, and hard to hear', ['The doctor said to keep running, and to eat.', { a: 0.02, tired: -0.08 }]),
    A('Team dinner every Sunday', 'Nobody gets singled out', ['Everyone comes, and {a} eats.', { a: 0.04, all: 0.02 }]),
  ] },
  job: { who: 'one', col: true, label: 'Rent', open: ['{a} needs to work more hours to pay rent and may have to quit.'], opts: [
    A('Change practice times for {a}', 'More work for you', ['{a} runs at six in the morning now, and you\'re there.', { a: 0.1 }]),
    A('Find {a} a job on campus', 'Takes a few calls', ['{a} hands out towels three afternoons a week.', { a: 0.08 }], 0.75, ['Nothing is open until spring.', { a: 0.01 }]),
    A('Let {a} run alone on work days', 'Keeps them on the team', ['It works, more or less.', { a: 0.04 }]),
    A('Tell {a} to choose', 'It might go badly', ['{a} chose the team.', { a: 0.02 }], 0.35, ['{a} is still here, but barely.', { a: -0.12 }]),
  ] },
  quit: { who: 'worked', label: 'Thinking of quitting', open: ['{a} says running isn\'t fun anymore.', '{a} cleaned out a locker, then came to talk to you.'], opts: [
    A('Take a week off, then decide', 'Fitness for a clear head', ['{a} was back in four days.', { a: 0.09, tired: -0.12 }], 0.75, ['{a} came back, but isn\'t sure.', { a: -0.01, tired: -0.1 }]),
    A('Ask what used to be fun', 'Let them talk', ['Trails, mostly. {a} ran trails all week.', { a: 0.08 }], 0.7, ['{a} couldn\'t remember.', { a: -0.03 }]),
    A('Cut {a}\'s miles', 'A promise not to raise them', ['{a} looks lighter already.', { a: 0.08, promise: 'miles' }]),
    A('Remind {a} how far they\'ve come', 'Bring the old times', ['{a} had forgotten how slow ninth grade was.', { a: 0.06 }], 0.6, ['It didn\'t land.', { a: -0.02 }]),
    A('Say the team needs them', 'True, and heavy', ['It was what {a} needed to hear.', { a: 0.07 }], 0.5, ['That made it worse.', { a: -0.07 }]),
  ] },
  watch: { who: 'one', label: 'The watch', open: ['{a}\'s watch says {a} is overtrained, and {a} believes the watch.'], opts: [
    A('Take the watch for a week', 'Might be a relief', ['{a} ran better without it.', { a: 0.05 }], 0.65, ['{a} borrowed another one.', { a: -0.02 }]),
    A('Go through the numbers together', 'Takes some time', ['Two of the numbers were actually useful.', { a: 0.04 }]),
    A('Trust the watch and rest', 'Easy week', ['{a} feels fresh, and so does the watch.', { a: 0.03, tired: -0.1 }]),
    A('Ask how {a} feels', 'Simple', ['{a} feels great, it turns out.', { a: 0.04 }]),
  ] },
  secret: { who: 'one', label: 'Extra miles', open: ['{a} has been running extra at night and hoping you wouldn\'t notice.'], opts: [
    A('Stop it today', 'They need the rest', ['{a} slept, for once.', { tired: -0.08, a: -0.02 }]),
    A('Put the miles in the plan', 'Meet halfway', ['Now {a} doesn\'t have to hide it.', { a: 0.06, tired: 0.03 }]),
    A('Ask why', 'There\'s usually a reason', ['{a} is scared of losing a spot. You talked about it.', { a: 0.07 }], 0.7, ['{a} shrugged.', { a: 0 }]),
    A('Say nothing', 'It might even help', ['{a} is getting fitter, so far.', { a: 0.02 }], 0.35, ['{a} is worn out.', { tired: 0.15 }]),
  ] },
  sore: { who: 'one', label: 'A limp', open: ['{a} is limping and says it\'s nothing.', '{a} iced a shin behind the bus so you wouldn\'t see.'], opts: [
    A('Three days in the pool', 'Boring and safe', ['It was gone by Thursday.', { tired: -0.08, a: -0.01 }]),
    A('Send {a} to the trainer', 'Find out for sure', ['It was the shoes. They were two years old.', { a: 0.03 }]),
    A('Let {a} decide', 'They know their body', ['{a} took two days off without being told.', { a: 0.05, tired: -0.05 }], 0.5, ['{a} ran on it all week.', { tired: 0.12 }]),
    A('Thank the one who told you', 'And then the pool', ['People will tell you sooner next time.', { all: 0.015, tired: -0.04 }]),
  ] },
  mail: { who: 'front', label: 'Another school', open: ['Another coach has been texting {a}.', '{a} has been asking what other schools are like.'], opts: [
    A('Ask {a} what would make them stay', 'You may have to give something', ['A say in the workouts was all {a} wanted.', { a: 0.09 }], 0.7, ['{a} wouldn\'t say.', { a: -0.01 }]),
    A('Promise {a} the lead at the next race', 'A promise', ['{a} stopped texting back.', { a: 0.08, promise: 'lead' }]),
    A('Get the team to talk to {a}', 'If they like {a}', ['They made {a} a card.', { a: 0.07, all: 0.01 }], 0.6, ['It felt like an ambush.', { a: -0.04 }]),
    A('Tell {a} to go look', 'Confident', ['{a} looked, and came back.', { a: 0.1 }], 0.55, ['{a} is still looking.', { a: -0.08 }]),
    A('Call the other coach', 'It could get ugly', ['The texts stopped.', { a: 0.02 }], 0.5, ['{a} found out you called.', { a: -0.07 }]),
  ] },
  streak: { who: 'one', label: 'The streak', open: ['{a} hasn\'t missed a day in 611 days, and has a fever.'], opts: [
    A('End it. You\'re sick', 'They\'ll be upset for a while', ['{a} slept fourteen hours.', { tired: -0.1, a: -0.03 }]),
    A('One mile, very slow', 'The streak lives', ['One mile in eleven minutes, in a hat.', { a: 0.05 }]),
    A('Bet {a} lunch it ends today', 'A way out', ['{a} took the bet and the day off.', { a: 0.04, tired: -0.08 }], 0.6, ['{a} ran three miles and wants lunch.', { a: 0.02, tired: 0.06 }]),
    A('Up to you', 'They\'ll run', ['{a} stopped, to your surprise.', { a: 0.05, tired: -0.08 }], 0.25, ['{a} ran six.', { tired: 0.12 }]),
  ] },
  pacer: { who: 'warm', label: 'Holding back', open: ['{a} keeps slowing down on workouts to stay with {b}.'], opts: [
    A('Send {a} ahead', 'Right for {a}, hard on {b}', ['{a} dropped ten seconds a rep.', { a: 0.04, b: -0.03 }]),
    A('Let them be', 'They like it', ['{b} has never run this well.', { b: 0.06, ab: 0.05 }]),
    A('Split it: half together, half not', 'Fair to both', ['It works for both of them.', { a: 0.03, b: 0.02 }]),
    A('Ask {b} to go with {a}', 'It might be too fast', ['{b} hung on for all of it.', { b: 0.08, ab: 0.05 }], 0.45, ['{b} was done after three.', { b: -0.03, tired: 0.05 }]),
  ] },
  tactic: { who: 'front', race: true, label: 'A plan of their own', open: ['{a} wants to go out with the leaders at {m}.'], opts: [
    A('Do it', 'Bold', ['{a} hasn\'t stopped smiling.', { a: 0.07 }]),
    A('Hold back until halfway', 'Safer', ['{a} agreed, a bit slowly.', { a: 0.02 }]),
    A('Practice it on Tuesday', 'Find out before race day', ['It looked good, actually.', { a: 0.06, tired: 0.02 }], 0.6, ['{a} blew up at two miles, and now knows.', { a: 0.01, tired: 0.05 }]),
    A('Take a teammate with you', 'Company up there', ['There are two of them in on it now.', { a: 0.05, all: 0.01 }]),
    A('Stick to my plan', 'They asked, you said no', ['{a} will stick to it.', { a: 0 }], 0.5, ['{a} stopped listening halfway through.', { a: -0.06 }]),
  ] },
  prank: { who: 'team', label: 'Your office', open: ['Your office is full of balloons. You can\'t reach the desk.', 'Everything in your office is upside down.'], opts: [
    A('Work like that all week', 'Give them nothing', ['They were waiting for you to say something. You didn\'t.', { mood: 0.04 }]),
    A('Get them back', 'War', ['Every left shoe is hanging from the flagpole.', { all: 0.035 }]),
    A('Make them clean it', 'Fair', ['They cleaned it, still laughing.', { mood: 0.02 }]),
    A('Hills on Tuesday', 'They\'ll know why', ['Worth it, they said.', { all: 0.02, tired: 0.05 }], 0.6, ['It wasn\'t even them. It was the swim team.', { all: -0.02, tired: 0.05 }]),
  ] },
  slump: { who: 'front', label: 'In a slump', open: ['{a} has raced badly three times in a row and is dreading the next one.'], opts: [
    A('Skip the next race', 'Time to breathe', ['{a} cheered, and wanted to be out there.', { a: 0.06, tired: -0.05 }], 0.65, ['{a} thinks you\'ve given up on them.', { a: -0.06 }]),
    A('Change nothing', 'Fitness is there', ['{a} trusts you.', { a: 0.03 }], 0.5, ['{a} wanted more than that.', { a: -0.03 }]),
    A('No watch, no splits, just race', 'Take the pressure off', ['{a} looked relieved.', { a: 0.06 }]),
    A('Do the workout {a} is best at', 'A win on Tuesday', ['{a} crushed it and knew it.', { a: 0.07, tired: 0.03 }], 0.75, ['It went badly too.', { a: -0.05 }]),
    A('Run an easy hour with {a}', 'Just talk', ['You talked about everything except running.', { a: 0.06 }]),
  ] },
  big: { who: 'front', label: 'A big head', open: ['{a} won one race and has stopped doing the cooldown.', '{a} has started signing things. Nobody asked for that.'], opts: [
    A('Have a word', 'Private', ['{a} hadn\'t noticed, and was embarrassed.', { a: 0.01, all: 0.02 }], 0.65, ['{a} thinks you\'re jealous.', { a: -0.05 }]),
    A('Let the team handle it', 'They will', ['They asked for forty autographs. It stopped.', { all: 0.03 }], 0.65, ['It got mean.', { a: -0.06, all: -0.01 }]),
    A('Give {a} a harder group', 'Somebody to chase', ['{a} got dropped on Tuesday and did the cooldown.', { a: 0.03, tired: 0.03 }]),
    A('Put {a} in charge of the freshmen', 'Something to live up to', ['{a} is good at it.', { a: 0.04, all: 0.02 }], 0.6, ['The freshmen are signing things now.', { mood: 0.01, all: -0.01 }]),
    A('Enjoy it', 'It won\'t last', ['It didn\'t last.', { a: 0.03 }], 0.5, ['It lasted.', { all: -0.025 }]),
  ] },
  weather: { who: 'team', label: 'Bad weather', open: ['It\'s pouring and they\'re all looking at you.', 'It\'s 95 degrees at practice time.'], opts: [
    A('Go anyway', 'They\'ll be proud of it, or sick of you', ['They talked about it for a week.', { all: 0.03, tired: 0.03 }], 0.6, ['It was miserable, and that was all it was.', { mood: -0.03, tired: 0.06 }]),
    A('Move it to the morning', 'Early', ['Better weather, and everyone in bed by nine.', { all: 0.005 }]),
    A('Move it inside', 'Treadmills and bikes', ['It got done.', { mood: -0.01 }]),
    A('Cancel it and get pizza', 'Popular', ['Best practice of the year, they said.', { mood: 0.04, all: 0.01, tired: -0.03 }]),
    A('Go out with them', 'You get wet too', ['You were last, and they waited for you.', { all: 0.035 }]),
  ] },
  form: { who: 'one', label: 'A new stride', open: ['{a} watched a video and is trying to run on their toes.'], opts: [
    A('Go back to how you ran', 'Safe', ['{a} went back, and the calves thanked you.', { a: 0 }]),
    A('Try it on strides only', 'A little at a time', ['It helped {a}\'s finish, a bit.', { a: 0.04 }]),
    A('Film {a} and look together', 'See what\'s real', ['{a} saw that nothing needed fixing.', { a: 0.05 }]),
    A('Let {a} find out', 'They will', ['It suits {a}.', { a: 0.04 }], 0.25, ['{a} can\'t walk down stairs.', { tired: 0.12 }]),
  ] },
  ref: { who: 'one', label: 'A protest', open: ['{a} says somebody cut a corner in the last race, and wants you to report it.'], opts: [
    A('Report it', 'If it\'s true', ['The other runner admitted it.', { a: 0.06 }], 0.5, ['There was no proof, and now it\'s awkward.', { a: 0.01, mood: -0.01 }]),
    A('Beat them next time', 'Something to run for', ['{a} has the date circled.', { a: 0.05 }], 0.65, ['{a} wanted you to do something.', { a: -0.04 }]),
    A('Talk to the other coach', 'Quietly', ['They\'ll look into it, and you believe them.', { a: 0.03 }]),
    A('Ask who else saw', 'Get the facts', ['Four people did, on both teams.', { a: 0.04 }], 0.5, ['Nobody did.', { a: -0.02 }]),
  ] },
  senior: { who: 'captain', label: 'Last season', open: ['{c} doesn\'t know what comes after this, and it\'s getting to them.'], opts: [
    A('Offer a job helping you next year', 'If they\'d want it', ['{c} said yes before you finished.', { all: 0.03 }], 0.7, ['{c} wants to get away from running for a bit.', { all: 0.005 }]),
    A('Tell them you didn\'t know either', 'It\'s true', ['{c} laughed, finally.', { all: 0.02, mood: 0.01 }]),
    A('Let {c} plan one whole week', 'A thing to remember', ['It ended with a relay in costumes.', { all: 0.035, tired: 0.02 }]),
    A('One race at a time', 'Back to running', ['It was enough for now.', { all: 0.01 }], 0.6, ['It wasn\'t what {c} meant.', { all: -0.015 }]),
  ] },
  split: { who: 'cold', label: 'Whose fault', open: ['{a} blames {b} for the last race. {b} went out too fast and took everyone along.'], opts: [
    A('It was on me', 'Take it yourself', ['That ended it.', { ab: 0.15, all: 0.015 }]),
    A('{b} did what I asked', 'Only if it\'s true', ['{a} dropped it.', { ab: 0.05, b: 0.05 }], 0.6, ['{a} knows you didn\'t ask for that.', { a: -0.05 }]),
    A('{a} is right', 'Somebody had to say it', ['{b} took it well and will start slower.', { a: 0.04, b: 0.02 }], 0.4, ['{b} didn\'t come to dinner.', { b: -0.08, ab: -0.1 }]),
    A('Nobody made {a} follow', 'Also true', ['{a} thought about it and said sorry.', { ab: 0.2 }], 0.45, ['{a} is mad at both of you.', { a: -0.06 }]),
    A('Watch the race together', 'All of them', ['By the end they were laughing at the start.', { ab: 0.12, all: 0.02 }]),
  ] },
  food: { who: 'team', race: true, label: 'Dinner before {m}', open: ['It\'s the night before {m} and they can\'t agree on where to eat.'], opts: [
    A('Pasta, same as always', 'Nobody ever got sick from it', ['Same table, same order.', { all: 0.01 }]),
    A('Let the freshmen pick', 'New places', ['They found a great noodle place.', { all: 0.025, mood: 0.02 }], 0.7, ['They picked all you can eat wings.', { tired: 0.06, mood: 0.03 }]),
    A('Cook for them', 'You can cook, right?', ['They want it before every race now.', { all: 0.035 }], 0.65, ['You burned it, and they ordered pizza.', { mood: 0.02 }]),
    A('Everyone on their own', 'Quick', ['Everybody ate, in five different places.', { all: -0.01 }]),
  ] },
};

/** More ways to answer the first ones. @type {Record<string, Choice[]>} */
export const ALSO = {
  fallout: [A('Make them long run partners', 'Two hours of it', ['By mile six they were talking.', { ab: 0.3 }], 0.5, ['They ran it in silence, ten feet apart.', { ab: -0.1 }])],
  roommates: [A('No, they never sleep', 'You know them', ['They complained, and slept.', { tired: -0.04, a: -0.01, b: -0.01 }]), A('Yes, and they load the van', 'A price', ['The van was loaded by six.', { ab: 0.08, all: 0.01 }])],
  homesick: [A('Put {a} in charge of something', 'A reason to be here', ['{a} runs the team playlist now, and it\'s good.', { a: 0.07 }])],
  tables: [A('Give the JV their own goal', 'Something that\'s theirs', ['They want to beat everyone else\'s JV.', { all: 0.03 }]), A('Eat at the other table yourself', 'Start with you', ['Two of the seven came over.', { all: 0.025 }])],
  rivals: [A('Race it out on Thursday', 'Settle it', ['{a} won by a step, and they shook hands.', { ab: 0.12, tired: 0.05 }], 0.6, ['It was a tie, so it\'s worse.', { ab: -0.1, tired: 0.06 }]), A('Separate them on hard days', 'Calmer', ['Less exciting, and nobody is hurt.', { ab: 0.03, tired: -0.03 }])],
  chat: [A('Ask {c} to deal with it', 'Depends on your captain', ['{c} had it sorted in an hour.', { a: 0.05, all: 0.015 }], 0.35, ['{c} had already liked the joke.', { a: -0.05 }], 0.6), A('Talk to {a} first', 'See how bad it is', ['{a} only wanted somebody to ask.', { a: 0.06 }])],
  late: [A('Pick {a} up yourself', 'It\'s on your way, sort of', ['{a} hasn\'t been late since.', { a: 0.05 }]), A('Start without {a}', 'No drama', ['{a} caught the group by mile two.', { a: 0.01 }])],
  shoes: [A('Give {b} the bill', 'Money talks', ['Paid in quarters.', { ab: 0.05, mood: 0.01 }]), A('Team rule: ask first', 'For everyone', ['It\'s on the wall now.', { all: 0.01, ab: 0.05 }])],
  worse: [A('Have {a} train with the seven', 'A look at the level', ['{a} hung on for most of it.', { a: 0.08, tired: 0.04 }], 0.55, ['{a} was dropped early, twice.', { a: -0.04, tired: 0.05 }])],
  miles: [A('Swap a run for the pool', 'Same work, softer', ['{a} hates the pool but the legs are better.', { a: 0.02, tired: -0.07 }]), A('Ask how {a} is sleeping', 'It may not be the miles', ['It was five hours a night, so you fixed that first.', { a: 0.05, tired: -0.06 }])],
  lead: [A('Take turns', 'Everyone gets a go', ['{a} did well with it, and so did two others.', { a: 0.03, all: 0.02 }]), A('Prove it on Tuesday', 'Earn it', ['{a} ran it perfectly even.', { a: 0.07 }], 0.55, ['{a} went out far too fast.', { a: -0.03, tired: 0.03 }])],
  rule: [A('Try it for two weeks', 'Then see', ['Two weeks went by, and nobody asked to stop.', { all: 0.025 }]), A('Change it a little, then yes', 'Meet halfway', ['{c} liked your version better.', { all: 0.025 }], 0.7, ['Now nobody likes it.', { all: -0.01 }])],
  out: [A('Bench the ones from the seven', 'Costs you too', ['Nobody has been out on a Thursday since.', { all: 0.02, mood: -0.03 }])],
  goal: [A('Something you can reach', 'Sensible', ['They nodded and got to work.', { all: 0.02 }]), A('Beat one team', 'Name a rival', ['It\'s in capital letters.', { all: 0.03 }])],
  newkid: [A('Seat {a} up front on the bus', 'Next to people who talk', ['{a} knows everyone\'s business now.', { a: 0.05, all: 0.01 }]), A('Say nothing. Let the racing do it', 'It might', ['One race and it was settled.', { a: 0.05 }], 0.5, ['It hasn\'t settled anything.', { a: -0.03 }])],
  birthday: [A('Have the team sing at the start line', 'Loud', ['Two other teams joined in.', { a: 0.05, mood: 0.02 }]), A('Keep it quiet', 'If that\'s what {a} wants', ['{a} thanked you for that.', { a: 0.04 }])],
};
