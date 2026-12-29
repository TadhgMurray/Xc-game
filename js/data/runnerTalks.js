// A word with one of yours during the week (game/runnerTalk.js): what's going on, what they say, and what you can answer (from a *: something you do, not say). {n} the
// name, {f} the first name, {he} {his} {him}, {m} the next meet, {p} their last place, {o} a teammate, {e} their event.

/** @typedef {'tired' | 'nerves' | 'school' | 'home' | 'bored' | 'place' | 'none'} Cause what's behind it */
/** @typedef {'lift' | 'push' | 'ask' | 'rest' | 'time' | 'mate' | 'fun' | 'spot' | 'plain' | 'plan' | 'wait'} Say */
/** @typedef {{ who?: 'xc' | 'tf', title: string, lead: string, q: string[], why: Cause[], says: [Say, string][] }} Situation */

/** @type {Record<string, Situation>} */
export const TALKS = {
  bad: { title: 'A bad one', lead: '{p} last time out. A long way back for {him}.', q: ['I don\'t know what happened.', 'I just didn\'t have it.', 'Can we not watch the video?'], why: ['tired', 'nerves', 'school', 'home', 'none'],
    says: [['lift', 'Everybody has one of these'], ['push', 'Next time you race it, all of it'], ['ask', 'What happened out there?'], ['rest', 'Take two days easy'], ['mate', 'Run with {o} this week'], ['plain', 'It was bad. It\'s over']] },
  twobad: { title: 'Two in a row', lead: 'Two bad ones in a row now.', q: ['Maybe I\'m just not that good.', 'I train fine, and then the gun goes.', 'Are you going to sit me?'], why: ['nerves', 'tired', 'home', 'place'],
    says: [['spot', 'You\'re in at the next one, whatever happens'], ['push', 'The third one has to be better'], ['ask', 'When did it start?'], ['rest', 'You\'re worn out. Easy week'], ['fun', 'No watch until Saturday'], ['wait', '*Just walk with {him}']] },
  bigpr: { title: 'A big PR', lead: 'The best race of {his} life last time.', q: ['Did you see the clock?', 'I think I can go faster.', 'My mom put it on the fridge.'], why: ['none', 'none', 'nerves'],
    says: [['lift', 'You earned that'], ['push', 'Now do it when it counts'], ['ask', 'What was different?'], ['plan', 'Let\'s move your workouts up'], ['plain', 'One race. Keep doing the work']] },
  won: { title: 'After a win', lead: '{he} won, and everybody at school knows.', q: ['I kind of like this.', 'They all know my name now.', 'What if I can\'t do it again?'], why: ['none', 'nerves', 'none'],
    says: [['lift', 'Enjoy it. Really'], ['push', 'They\'ll all be watching you at {m}'], ['ask', 'What did you see with a lap to go?'], ['fun', 'You pick Friday\'s run'], ['plain', 'Good. Practice is at three']] },
  stuck: { title: 'Not moving', lead: 'The same times for weeks.', q: ['I\'m doing everything you say.', 'Everybody else is getting faster.', 'What am I doing wrong?'], why: ['bored', 'tired', 'none', 'school'],
    says: [['lift', 'It\'s coming. It always comes late'], ['plan', 'We change your week, starting now'], ['ask', 'How do the easy days feel?'], ['rest', 'Back off for a week and see'], ['fun', 'Run in the woods, no watch'], ['push', 'Then you do it harder']] },
  leftout: { who: 'xc', title: 'Not in the seven', lead: '{he} saw the list for {m}. {he} isn\'t on it.', q: ['What do I have to do?', 'I beat {o} on Tuesday.', 'Did I do something?'], why: ['place', 'place', 'none'],
    says: [['plain', 'This is the gap. Close it'], ['spot', 'You run the next one'], ['push', 'Beat somebody who\'s in it'], ['lift', 'You\'re close, I see it'], ['ask', 'Who do you think you can beat?']] },
  justin: { who: 'xc', title: 'Seventh of seven', lead: 'Last one on the list for {m}.', q: ['I won\'t let you down.', 'Is it because {o} is hurt?', 'What if I\'m last?'], why: ['nerves', 'place', 'none'],
    says: [['lift', 'You\'re there because you\'re good'], ['push', 'I want you in our five'], ['mate', 'Go out with {o} and stay there'], ['fun', 'Pass one person a minute. That\'s all'], ['ask', 'What are you worried about?']] },
  back: { title: 'Back from being hurt', lead: 'First full week since the injury.', q: ['I feel great. Can I do the whole workout?', 'I keep waiting for it to hurt.', 'I\'m so far behind.'], why: ['nerves', 'none', 'bored'],
    says: [['rest', 'Half of it, and we see on Friday'], ['push', 'Do all of it'], ['lift', 'You didn\'t lose as much as you think'], ['ask', 'Does it still hurt?'], ['mate', '{o} runs with you this week']] },
  sore: { title: 'Limping a little', lead: '{he} says it\'s nothing. You saw it from across the field.', q: ['It loosens up after a mile.', 'I\'m not missing {m}.', 'You weren\'t supposed to see that.'], why: ['tired', 'place', 'none'],
    says: [['rest', 'Off until it\'s gone'], ['ask', 'How long has it hurt?'], ['spot', 'Your place is safe. Rest it'], ['plain', 'Run on it and you lose a month'], ['push', 'You decide. You know your leg']] },
  tired: { title: 'Dragging', lead: 'Last one out of the locker room all week.', q: ['I\'m fine.', 'I fell asleep in history.', 'My legs feel like somebody else\'s.'], why: ['tired', 'tired', 'school'],
    says: [['rest', 'Three easy days, now'], ['time', 'Sleep in on Thursday, skip the morning'], ['ask', 'How much are you sleeping?'], ['lift', 'It\'s supposed to be hard this month'], ['push', 'Everybody\'s tired. Keep up']] },
  fedup: { title: 'Fed up', lead: '{he} barely says hello anymore.', q: ['What\'s the point?', 'It isn\'t fun like it was.', 'I thought about quitting. I\'m not, but I thought about it.'], why: ['bored', 'home', 'tired', 'place'],
    says: [['fun', 'Friday we play capture the flag'], ['ask', 'What changed?'], ['time', 'Take the weekend off. All of it'], ['lift', 'We need you here'], ['plain', 'Tell me now if you want out'], ['plan', 'You help me write next week']] },
  doubt: { title: '{he} doesn\'t buy it', lead: 'Does the workouts, but {his} own way.', q: ['My old coach never did this many.', 'I read that hills don\'t do anything.', 'I know my body.'], why: ['none', 'bored', 'none'],
    says: [['plain', 'Here\'s why we do it'], ['ask', 'What did your old coach do?'], ['plan', 'You pick one day a week'], ['push', 'My way, or run with the JV'], ['wait', '*Let the next race answer it']] },
  homesick: { title: 'A long way from home', lead: 'Freshman. On the phone every night.', q: ['Everybody else seems fine.', 'I miss my dog. That\'s stupid.', 'I might go home this weekend.'], why: ['home'],
    says: [['time', 'Go home this weekend'], ['mate', '{o} has you over for dinner'], ['lift', 'Everybody feels it. They don\'t say so'], ['ask', 'What do you miss?'], ['push', 'Running helps. Be here every day']] },
  last: { title: 'Senior year', lead: 'It just hit {him} that this is the last one.', q: ['That was my last first practice.', 'I want to leave with something.', 'I don\'t know what I do after this.'], why: ['none', 'nerves', 'school'],
    says: [['push', 'Then leave with something big'], ['lift', 'I\'ve loved having you here'], ['mate', 'Take {o} under your wing'], ['ask', 'What do you want out of it?'], ['fun', 'You pick every Friday run from now on']] },
  tooeasy: { title: 'Racing the easy days', lead: 'Easy day yesterday. {he} was a minute a mile too fast.', q: ['It felt easy.', '{o} was right next to me.', 'I get bored.'], why: ['bored', 'none', 'place'],
    says: [['plain', 'Slow is part of the plan'], ['mate', 'Easy days with {o}, at {o}\'s pace'], ['fun', 'Trails, no watch'], ['push', 'Do it again and you sit'], ['ask', 'Who are you racing?']] },
  beat: { title: 'Beat a teammate', lead: '{he} beat {o} for the first time.', q: ['{o} hasn\'t talked to me since.', 'I didn\'t mean to pass. Okay, I did.', 'So am I ahead now?'], why: ['place', 'none', 'none'],
    says: [['plain', 'One race. Do it again'], ['mate', 'Run with {o} tomorrow, both of you'], ['lift', 'You earned it'], ['push', 'Now catch the next one'], ['ask', 'What did {o} say?']] },
  captain: { title: 'Your captain', lead: 'The captain has been quiet for a week.', q: ['They don\'t listen to me.', 'I can\'t tell people what to do when I run like this.', 'Maybe pick somebody else.'], why: ['nerves', 'tired', 'place'],
    says: [['lift', 'They listen more than you think'], ['spot', 'You\'re my captain. That\'s settled'], ['ask', 'Who doesn\'t listen?'], ['rest', 'Take a week off from being in charge'], ['plain', 'Say less. Show up early'], ['mate', 'Ask {o} to help you']] },
  more: { title: 'Wants more', lead: '{he} came by before practice with a plan written out.', q: ['I can handle ten more a week.', 'What if I doubled on Tuesdays?', 'I looked up what the pros do.'], why: ['none', 'place', 'bored'],
    says: [['plan', 'A little more, and we watch it'], ['plain', 'Not this year'], ['ask', 'Why now?'], ['push', 'Do what\'s there, but better'], ['lift', 'I love that you asked']] },
  event: { who: 'tf', title: 'Another event', lead: '{he} wants to try something else.', q: ['I just want one try at it.', 'I think I\'m in the wrong event.', '{o} says I\'d be good.'], why: ['bored', 'place', 'none'],
    says: [['fun', 'Friday. Three tries, for fun'], ['plain', '{e} is where you\'re good'], ['plan', 'One day a week on it'], ['ask', 'What do you like about it?'], ['push', 'Win {e} first, then we talk']] },
  flatwork: { title: 'Off in practice', lead: '{he} dropped out of the last workout two reps early.', q: ['I had nothing.', 'Somebody stepped on my shoe.', 'I\'ll do them tomorrow.'], why: ['tired', 'school', 'home', 'nerves'],
    says: [['rest', 'Forget the two. Easy until Friday'], ['push', 'You finish what we start'], ['ask', 'Did you eat today?'], ['lift', 'One workout. Doesn\'t matter'], ['time', 'Go home and sleep']] },
  exams: { title: 'Exam week', lead: 'Three exams in four days.', q: ['I was up until two.', 'Can I miss Wednesday?', 'I have to get a B or I can\'t run.'], why: ['school'],
    says: [['time', 'Miss Wednesday. Study'], ['mate', '{o} had that class. Ask {o}'], ['plain', 'School first. Run when you can'], ['rest', 'Half workouts this week'], ['push', 'Run early, then study']] },
  nervous: { title: 'Before {m}', lead: '{he} hasn\'t eaten much since Monday. {m} is this week.', q: ['I keep dreaming I miss the start.', 'What if I blow it for everybody?', 'I threw up. I\'m fine.'], why: ['nerves'],
    says: [['lift', 'You\'re ready. I\'ve watched you get ready'], ['fun', '*Tell {him} about the time you lost a shoe'], ['ask', 'What\'s the worst that happens?'], ['mate', 'Warm up with {o}, stay with {o}'], ['push', 'We need you on Saturday'], ['wait', '*Say nothing, hand {him} a sandwich']] },
  missed: { title: 'Didn\'t get through', lead: '{he} missed the next round. Season over for {him}.', q: ['It was one place.', 'So what do I do now?', 'I should have gone earlier.'], why: ['none', 'home', 'place'],
    says: [['lift', 'It\'s going to hurt a while. That\'s fine'], ['push', 'Remember this in August'], ['ask', 'What would you do over?'], ['time', 'Two weeks off, no running'], ['mate', 'Come along and help {o}']] },
  nomark: { who: 'tf', title: 'No mark', lead: 'Three fouls last time, so no mark at all.', q: ['It was this much.', 'I moved my run back and it still happened.', 'I can\'t stop thinking about the board.'], why: ['nerves', 'none', 'tired'],
    says: [['plan', 'We fix the run-up, nothing else'], ['plain', 'Get one safe one in first'], ['lift', 'The third one was huge. It just didn\'t count'], ['fun', 'Jump from grass this week, no board'], ['ask', 'What do you see on the runway?'], ['push', 'Get it right or you don\'t travel']] },
  baton: { who: 'tf', title: 'The handoff', lead: 'The relay lost the baton last time. It was {his} end.', q: ['Everybody says it\'s fine, and it isn\'t.', 'I felt it touch my hand.', 'Take me off it.'], why: ['nerves', 'place'],
    says: [['spot', 'You\'re on it next week'], ['mate', 'Fifty handoffs with {o}, every day'], ['lift', 'It takes two to drop it'], ['plain', 'You left early. We\'ll mark it'], ['push', 'Don\'t let it happen again'], ['fun', 'Handoffs at lunch, with a banana']] },
  last3: { who: 'tf', title: 'Not getting on at the end', lead: '{he} is with them until the last part, every time.', q: ['I tighten up.', 'I can hear them coming.', 'I look over. I know I\'m not supposed to.'], why: ['nerves', 'none', 'tired'],
    says: [['plan', 'Longer reps on Thursdays'], ['plain', 'Relax your face. The rest follows'], ['push', 'Hold on for three more steps'], ['lift', 'You\'re closer every week'], ['ask', 'When does it go?']] },
  fine: { title: 'Doing fine', lead: 'Nothing wrong. {he} stayed to help put the cones away.', q: ['Good week, right?', 'Can we do that workout again?', 'I like it when it rains.'], why: ['none'],
    says: [['lift', 'I see how hard you work'], ['push', 'There\'s another level. I want it'], ['ask', 'What\'s the best part of the week?'], ['fun', 'You pick the music on the bus'], ['wait', '*Say thanks for the cones']] },
  quiet: { title: 'Quiet lately', lead: 'Sits alone on the bus. {he} never used to.', q: ['I\'m just tired.', 'It\'s nothing.', 'Did somebody say something?'], why: ['home', 'school', 'place', 'tired'],
    says: [['ask', 'Something going on?'], ['mate', '*Put {him} with {o} on the next trip'], ['wait', '*Sit down next to {him}'], ['time', 'Take tomorrow for yourself'], ['lift', 'I\'m glad you\'re on this team'], ['push', 'Whatever it is, leave it at the gate']] },
};

/** What you know before you talk, by what's behind it: the line that gives it away. @type {Record<Cause, { at: 'work' | 'life' | 'mood', t: string[] }>} */
export const SIGNS = {
  tired: { at: 'work', t: ['Slower on every rep, two weeks running.', 'Heart rate up on easy days.', 'Finishes them, but it takes more every time.'] },
  nerves: { at: 'mood', t: ['Fine all week, sick before the race.', 'Checks the entry list ten times a day.', 'Talks fast and doesn\'t eat.'] },
  school: { at: 'life', t: ['Two papers due, up past one.', 'A grade that has to come up.', 'Asleep in class, a teacher called.'] },
  home: { at: 'life', t: ['Quiet after calls home.', 'Something going on at home. {he} hasn\'t said what.', 'Sleeps fine, hates Sundays.'] },
  bored: { at: 'work', t: ['Does them all. Looks at the clock a lot.', 'Same loop for a month, and it shows.', 'Fast when it\'s new, flat when it isn\'t.'] },
  place: { at: 'mood', t: ['Always asking who\'s in and who\'s out.', 'Watches {o} more than the clock.', 'Counts the names on the list.'] },
  none: { at: 'mood', t: ['Same as ever.', 'Jokes with everybody.', 'In a good mood, mostly.'] },
};
/** and when that isn't it */
export const PLAIN = {
  work: ['All of them, on time.', 'Hit every one last week.', 'Good on Tuesday, okay on Friday.', 'Even, start to finish.', 'Nothing to say about them.'],
  life: ['Eight hours a night, and good grades.', 'In bed by ten, or says so.', 'Nothing due until next month.', 'Classes are fine.', 'Sleeps on the bus like a rock.'],
  club: ['Eight hours a night, and a nap.', 'In bed by ten, or says so.', 'All quiet at home.', 'Cooks for half the team.', 'Sleeps on the plane like a rock.'],
  mood: ['Same as ever.', 'Hard to tell with {him}.', 'Laughs at the right places.', 'A little short with people.', 'Fine at dinner.'],
};
/** What they tell you when you ask. @type {Record<Cause, string[]>} */
export const TOLD = {
  tired: ['"I wake up tired. Every day."', '"My legs hurt going down stairs."', '"I haven\'t felt good on a run in two weeks."'],
  nerves: ['"I start thinking about it on Wednesday."', '"I\'m scared of being slow in front of everybody."', '"I hear my heart in my ears."'],
  school: ['"I\'m failing chemistry."', '"I do homework from ten to one."', '"I have a paper I haven\'t started."'],
  home: ['"My parents are splitting up."', '"My grandpa is in the hospital."', '"I just miss my room."'],
  bored: ['"It\'s the same week every week."', '"I used to run for fun."', '"I count telephone poles."'],
  place: ['"I don\'t know if I matter on this team."', '"I look at the list before I say hi."', '"I think {o} is going to take my spot."'],
  none: ['"Nothing. Honest."', '"I\'m good. I just wanted to talk."', '"I just want to go faster."'],
};
/** How it went: right for what was behind it, wrong, or in between. */
export const AFTER = {
  good: ['{f} nodded, and stayed to talk.', '{f} looked lighter walking out.', '"Okay," {he} said. "Thanks, Coach."', '{f} was first to practice the next day.', 'That was what {he} needed.'],
  ok: ['{f} said okay.', '{f} listened. Hard to say if it helped.', '"Sure," {he} said.', '{f} shrugged, and went to warm up.'],
  bad: ['{f} looked at the floor.', '"You don\'t get it," {he} said.', '{f} said fine, and it wasn\'t.', '{f} left before you were done.', 'It was the wrong thing to say.'],
};
