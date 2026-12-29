// What lands in the inbox of a pro club's coach (game/inbox.js; written as data/inboxWords.js says). {c} is a club that's after
// the runner. Money is in thousands, and twice what's written: a club's sums are bigger. `do`: `extend` a year more on the
// contract and a fifth more pay, `sold` they've promised another club, `free` they go now.

/** @typedef {import('./inboxWords.js').Mail} Mail @typedef {import('./inboxWords.js').End} End @typedef {import('./inboxWords.js').Choice} Choice */
/** @param {string} say @param {string} sub @param {string} t @param {Omit<End, 't'>} fx @param {number} [p] @param {string} [no] @param {Omit<End, 't'>} [nofx] @returns {Choice} */
const A = (say, sub, t, fx, p, no, nofx) => ({ say, sub, ok: { t, ...fx }, ...(no ? { p, no: { t: no, ...nofx } } : {}) });
/** @param {number} cost @param {string} say @param {string} sub @param {string} t @param {Omit<End, 't'>} fx @returns {Choice} */
const B = (cost, say, sub, t, fx) => ({ say, sub, ok: { t, ...fx }, cost });

/** The messages every coach gets that a club's coach gets too */
export const CLUB_TOO = ['quit', 'sleep', 'event', 'long', 'hurt', 'sorer', 'relay', 'birthday', 'poach', 'clash', 'tape', 'paper', 'heat'];

/** @type {Record<string, Mail>} */
export const CLUB_MAIL = {
  // --- the sponsor -----------------------------------------------------------------------------------
  syear: { from: 'boss', at: 'pro', left: 3, w: 0, label: 'This year', open: ['{g} That\'s what the money is for this year, and a couple of smaller things.'], opts: [
    A('Sounds right', 'The goals as they are', 'Your sponsor signed it.', { boss: 1 }),
    A('We can do better than that', 'Everything counts for more, both ways', 'They put it in the press release.', { boss: 2, do: 'stake' }),
    A('Swap one of the small ones', 'You\'ll get another', 'They had a list of them.', { do: 'swap' }),
    A('Ask for a bit more money', 'Everything costs more now', 'They found some.', { cash: 12 }, 0.4, 'They showed you their own numbers.', { boss: -4 }),
    A('Ask for a year to build', 'An easier goal', 'One year, they said.', { do: 'ease', boss: -4 }, 0.6, 'They\'ve heard that from other clubs.', { boss: -3 }),
  ], late: { t: 'The year\'s goals stand as they are.' } },
  smid: { from: 'boss', at: 'pro', left: 0, w: 0, label: 'How is it going', open: ['Budget meeting on Monday. {g} What do I tell them?', 'My boss asked about the club. {g} Will it happen?'], opts: [
    A('We\'re on course', 'If it\'s true, good', 'They were glad to hear it.', { boss: 3, do: 'on' }),
    A('We\'re behind, and here\'s why', 'A missed goal will cost you less', 'They liked hearing it from you first.', { boss: 1, do: 'behind' }),
    A('Ask for some help', 'Money', 'It came out of the golf budget.', { cash: 12, boss: -1 }, 0.45, 'They were hoping you\'d need less.', { boss: -3 }),
    A('Ask for an easier goal', 'It won\'t be forgotten', 'They changed the slide.', { do: 'ease', boss: -6 }, 0.6, 'The slide is already printed.', { boss: -5 }),
    A('Promise more', 'The year counts double', 'It\'s on a poster in their lobby now.', { boss: 5, do: 'stake' }),
  ], late: { t: 'Your sponsor went into the meeting without an answer.', boss: -8 } },
  shoot: { from: 'boss', at: 'pro', left: 1, w: 1.2, label: 'A photo shoot', open: ['We need four runners on a beach on Thursday. It\'s for the spring line.', 'Can {a} come to a shoot on Thursday? It\'s nine hours, with lunch.'], who: 'star', opts: [
    A('Send {a}', 'A long day standing up', '{a} is on a bus stop in Ohio.', { boss: 5, tired: 0.12, cash: 4 }),
    A('Send the ones who are hurt', 'They have time', 'You can\'t tell from the pictures.', { boss: 3 }, 0.7, 'They wanted {a}, and said so.', { boss: -2 }),
    A('Shoot it at the workout', 'They come to you', 'The best pictures they\'ve had, and one drone in a tree.', { boss: 5, all: 0.005 }, 0.65, 'The camera car was in lane one for all of it.', { boss: 2, fit: -0.008 }),
    A('After the big race', 'If they can wait', 'They could.', { boss: 1 }, 0.5, 'Spring can\'t wait, it turns out.', { boss: -5 }),
    A('Do it yourself', 'You still have the legs', 'They used one, from behind.', { boss: 2, mood: 0.03 }),
  ] },
  proto: { from: 'boss', at: 'pro', left: 2, label: 'New shoes', open: ['The new racing shoe is ready. We\'d like everyone in it on Saturday.', 'It\'s our fastest shoe in the lab. Can the club race in it?'], opts: [
    A('Everyone wears it', 'They may not suit everyone', 'Everyone ran well in them.', { boss: 6, fit: 0.012 }, 0.6, 'Two of them came back with black toenails.', { boss: 3, tired: 0.08 }),
    A('Workouts first', 'Three weeks of testing', 'They changed the heel because of you.', { boss: 3, fit: 0.006 }),
    A('Whoever wants to', 'Up to them', 'Five wanted to, and one of those won\'t take them off.', { boss: 1, mood: 0.01 }),
    A('Not before the championships', 'They won\'t like it', 'They said they understood.', { boss: -4 }),
    A('Paint the old ones', 'It\'s been done before', 'Nobody looked closely.', { boss: 3 }, 0.55, 'Somebody zoomed in.', { boss: -9 }),
  ] },
  store: { from: 'boss', at: 'pro', left: 2, label: 'A store opening', open: ['We\'re opening a store in Denver. Can the club lead a fun run?', 'Three hundred people want to run with the club on Saturday.'], opts: [
    A('Everyone goes', 'A slow five miles', 'It was the best attended thing they\'ve done.', { boss: 6, tired: 0.05, mood: 0.01 }),
    A('Send two', 'Enough for the photos', 'They signed shoes for an hour.', { boss: 3 }),
    A('Make it the long run', 'Come along if you can', 'Eleven people could, for a while.', { boss: 3, fit: 0.005 }),
    A('Ask what it pays', 'A fair question', 'It paid, once you asked.', { cash: 8, boss: 1 }, 0.5, 'It was meant to be a favor.', { boss: -4 }),
    A('Say it\'s a heavy week', 'It is', 'They got a baseball player.', { boss: -4 }),
  ] },
  cutback: { from: 'boss', at: 'pro', left: 1, w: 0.7, label: 'A bad quarter', open: ['Shoes aren\'t selling. We need some of the money back.', 'Every team we pay is giving something up this quarter.'], opts: [
    B(10, 'Hand it over', 'It will be remembered', 'They said they\'d make it up to you.', { boss: 10 }),
    B(5, 'Offer half', 'A gesture', 'Half was better than the cyclists did.', { boss: 4 }),
    A('Show them the TV minutes', 'Your singlets were on for a while', 'They hadn\'t added it up before.', { boss: 3 }, 0.5, 'They had, and took it anyway.', { cash: -10, boss: -1 }),
    A('Offer more appearances', 'Paid in Saturdays', 'Six store visits, and the money stays.', { boss: 3, tired: 0.08 }),
    A('Point at the contract', 'You\'re right', 'The lawyers agreed with you.', { boss: -9 }),
  ], late: { t: 'They took it out of the next payment.', cash: -10 } },
  // --- runners ---------------------------------------------------------------------------------------------
  wooed: { from: 'runner', who: 'wanted', at: 'pro', left: 0, w: 2.2, label: 'Another club', open: ['{c} called me. They want me when my contract is up.', '{c} have a house in the mountains, and they asked me to come see it.'], opts: [
    A('A longer contract, and a raise', 'A year more, a fifth more pay', '{a} signed it on the hood of your car.', { a: 0.08, do: 'extend' }, 0.8, '{a} wants to see how the season goes.', { a: 0.02 }),
    A('Ask what\'s missing here', 'It may not be money', 'It was the rent, and a teammate has a spare room.', { a: 0.1 }, 0.6, 'It was a mountain, and you don\'t have one.', { a: -0.03 }),
    A('Go and look at it', 'You trust them', '{a} came back with a hat and stayed.', { a: 0.12 }, 0.55, '{a} liked it, and leaves when the contract is up.', { do: 'sold' }),
    B(6, 'A bonus now', 'No strings', '{a} fixed the car with it.', { a: 0.09 }),
    A('Remind them there\'s a contract', 'There is', '{a} knows.', { a: -0.06 }, 0.6, '{a} will be gone the day it ends.', { a: -0.08, do: 'sold' }),
    A('Let them go today', 'Their pay for this year is spent', '{a} was packed by noon.', { do: 'free' }),
  ], late: { t: '{a} said yes to {c}, for when the contract ends.', do: 'sold' } },
  lastyear: { from: 'runner', who: 'last', at: 'pro', left: 2, w: 1.8, label: 'After this year', open: ['My contract is up in the fall. Do you want me back?', 'I\'d like to know where I\'m living next year.'], opts: [
    A('Sign a new one now', 'A year more, a fifth more pay', '{a} is staying.', { a: 0.07, do: 'extend' }, 0.85, '{a}\'s agent says to wait.', { a: 0.01 }),
    A('Yes, and we\'ll talk in the fall', 'Nothing signed', '{a} said that\'s enough.', { a: 0.04 }, 0.65, '{a} has heard that before.', { a: -0.04 }),
    A('Say what you\'d need to see', 'A place at the US Championships', '{a} wrote it down.', { a: 0.04, fit: 0.008 }),
    A('Tell them to look around', 'Honest', '{a} thanked you, and is looking.', { a: -0.02, trust: 1 }),
    A('Say you don\'t know yet', 'Also honest', '{a} lay awake for a week.', { a: -0.05, tired: 0.05 }),
  ] },
  dlane: { from: 'runner', who: 'star', at: 'pro', when: 'track', left: 0, w: 1.4, label: 'A lane in Europe', open: ['A meet in Oslo has a lane open. I\'d leave tonight.', 'They need a pacer in Monaco, and it pays.'], opts: [
    A('Go', 'Nineteen hours of travel', '{a} learned more in one night than in a month.', { a: 0.09, fit: 0.012, tired: 0.18 }),
    B(3, 'Go, and fly well', 'You pay for the good seat', '{a} slept over the ocean.', { a: 0.1, fit: 0.012, tired: 0.08 }),
    A('Not this week', 'The next race matters more', '{a} watched it on a phone.', { a: -0.04 }),
    A('Send a teammate', 'Somebody who needs it', 'The teammate came home with a cowbell.', { a: -0.01, all: 0.01 }),
    A('Ask for a lane next year too', 'Two for one', 'They put it in writing.', { a: 0.1, tired: 0.15 }, 0.45, 'They called somebody else.', { a: -0.03 }),
  ] },
  rent: { from: 'runner', who: 'kid', at: 'pro', left: 1, label: 'The rent', open: ['I work mornings at a coffee shop. I fall asleep at the workout.', 'My roommates are up until 3. I can\'t find anywhere else I can pay for.'], opts: [
    B(3, 'Help with the rent', 'From the budget', '{a} is asleep by nine.', { a: 0.1, tired: -0.1 }),
    A('Ask who has a room', 'Someone might', 'A teammate had one, with a cat.', { a: 0.09, all: 0.005 }, 0.7, 'Nobody had one.', { a: 0.01 }),
    A('Your couch, for a month', 'Your family gets a say', 'It turned into five weeks, and the dog misses {a}.', { a: 0.11 }),
    A('Move the workout to noon', 'For everyone', 'Hotter, and everybody was awake.', { a: 0.05, tired: -0.03 }),
    A('Get them hours at a shoe store', 'Your sponsor has one', 'Afternoons, and a discount.', { a: 0.07, boss: 1 }),
  ] },
  retire: { from: 'runner', who: 'old', at: 'pro', left: 2, w: 1.4, label: 'One more year', open: ['I\'m thinking about stopping after this one. What do you think?', 'My kids asked if I\'m still fast. I said I\'d ask you.'], opts: [
    A('You have one more in you', 'You mean it', '{a} runs like someone who has decided.', { a: 0.1, fit: 0.01 }, 0.7, '{a} thinks you need the numbers.', { a: -0.02 }),
    A('Come and coach afterward', 'There\'s always room', '{a} started writing workouts on napkins.', { a: 0.1, all: 0.01 }),
    A('Choose the last race together', 'Something to aim at', 'It\'s circled on the calendar at home.', { a: 0.09, fit: 0.008 }),
    A('Ask what the family says', 'Takes an evening', 'They said one more, and come to all of it.', { a: 0.08 }),
    A('Stop while it\'s good', 'Kind, and it stings', '{a} went quiet, and then agreed.', { a: -0.05, trust: 1 }),
  ] },
  visa: { from: 'runner', who: 'one', at: 'pro', left: 0, label: 'A passport', open: ['My passport ran out in March. Is that a problem?', 'I can\'t find my passport. I had it in Boston.'], opts: [
    B(1, 'Pay to have it rushed', 'Four days', 'It came in three.', { a: 0.03 }),
    A('Drive there and stand in line', 'All day', 'You both know a lot about the building now.', { a: 0.05, tired: 0.05 }),
    A('Check the bag again', 'You have a feeling', 'It was in a shoe.', { a: 0.02 }, 0.5, 'It wasn\'t in the bag.', { a: -0.01, tired: 0.03 }),
    A('Keep all of them in your drawer', 'From now on', 'Eleven passports and a gym card.', { all: 0.006 }),
    A('Tell them to sort it out', 'They\'re an adult', '{a} did.', {}, 0.5, '{a} missed a trip the others went on.', { a: -0.06 }),
  ] },
  books: { from: 'runner', who: 'one', at: 'pro', left: 2, w: 0.7, label: 'A book', open: ['Somebody wants to write a book about us. They\'d be here all year.', 'A film crew asked to follow me until the Championships.'], opts: [
    A('Let them in', 'All of it', 'You come out of it well, apart from chapter six.', { boss: 6, mood: 0.01 }, 0.65, 'They were in the way from June on.', { boss: 3, tired: 0.06, mood: -0.01 }),
    A('Only at races', 'Not at practice', 'They got what they needed.', { boss: 3 }),
    A('Ask the team', 'It\'s their year too', 'They voted, seven to three.', { all: 0.012, boss: 2 }),
    A('Ask {a}', 'It\'s mostly about them', '{a} would rather run.', { a: 0.05 }),
    A('No', 'A quiet year', 'They wrote about a team in Kenya.', { boss: -2, all: 0.005 }),
  ] },
  // --- everybody else -------------------------------------------------------------------------------------------
  agent: { from: 'other', by: 'An agent', who: 'star', at: 'pro', left: 1, w: 1.2, label: 'An agent', open: ['I look after {a} now. We should talk about money.', '{a} is worth more than you pay, and I have a chart.'], opts: [
    A('A new contract', 'A year more, a fifth more pay', 'Signed, and the agent took the pen.', { a: 0.07, do: 'extend' }),
    A('Pay by results', 'More if they place at a championship', '{a} likes it better than the agent does.', { a: 0.05, fit: 0.01 }, 0.6, 'The agent laughed for a long time.', { a: -0.03 }),
    A('Talk to {a} without the agent', 'You have each other\'s numbers', '{a} only wanted a better hotel.', { a: 0.06 }, 0.55, 'The agent heard about it.', { a: -0.07 }),
    A('Ask to see the chart', 'You like charts', 'It had your times on the wrong axis.', { a: 0.01 }),
    A('A contract is a contract', 'Firm', 'The agent will call again.', { a: -0.05 }),
  ] },
  anti: { from: 'other', by: 'The testers', who: 'one', at: 'pro', left: 0, w: 0.9, label: '6 a.m. at the door', open: ['We came to test {a} and nobody was home. That\'s one missed.', 'We have {a} down at last year\'s address.'], opts: [
    A('Go through the form with everyone', 'An evening', 'Three others had it wrong too.', { all: 0.01, a: 0.02 }),
    A('Do the form for {a}', 'Every quarter, from now on', '{a} hasn\'t missed one since.', { a: 0.05 }),
    A('Ask {a} what happened', 'Before anything else', 'A sister\'s wedding, and a phone in a coat.', { a: 0.04, trust: 1 }),
    A('Fight it', 'You have the receipts', 'They took it off the record.', { a: 0.08 }, 0.35, 'It stands, and everyone is tired.', { a: -0.02, tired: 0.06 }),
    A('Say it can\'t happen twice', 'Clear', '{a} has four alarms now.', { a: -0.02 }),
  ], late: { t: 'Nobody answered the testers, and your sponsor read about it.', boss: -6 } },
  kids: { from: 'other', by: 'A high school coach', at: 'pro', left: 3, w: 0.8, label: 'Forty kids', open: ['Could a couple of your runners talk to my team? They won\'t listen to me.', 'My team will be at your track on Tuesday. Would you mind?'], opts: [
    A('Run with them', 'An easy day', 'One of them kept up for two miles, and knows it.', { mood: 0.03, all: 0.008 }),
    A('Give them your old singlets', 'You have boxes', 'They wear them to school.', { mood: 0.015, boss: 2 }),
    A('Bring the camera people', 'Your sponsor will like it', 'It has been watched two million times.', { boss: 6 }, 0.6, 'The camera people talked for most of it.', { boss: 2, mood: -0.01 }),
    A('Let them watch the workout', 'From the infield', 'Nobody has ever run a rep like that one.', { fit: 0.008, tired: 0.03, mood: 0.01 }),
    A('Another time', 'A busy month', 'The coach said of course.', { mood: -0.005 }),
  ] },
  altroom: { from: 'staff', who: 'staff', at: 'pro', left: 2, label: 'Up the mountain', open: ['{s} thinks half the club should go up for three weeks.', '{s} found a cabin at 8,000 feet, for not very much.'], opts: [
    B(7, 'Send everyone', 'Three weeks', 'They came down fitter, and good at cards.', { fit: 0.03, tired: 0.05, mood: 0.01 }),
    B(4, 'Send half', 'The ones who need it', 'Half of them can breathe now.', { fit: 0.016 }),
    A('Tents that thin the air', 'You borrow some', 'It hums, and it works.', { fit: 0.012, mood: -0.015 }, 0.6, 'Nobody could sleep in them.', { tired: 0.1 }),
    A('Stay down and train hard', 'It\'s warmer', 'A good three weeks.', { fit: 0.01, tired: 0.06 }),
    A('Ask {s} to go and look first', 'A free weekend for {s}', 'It has no road.', { all: 0.003 }),
  ] },
  crowdrace: { from: 'other', by: 'A road race', at: 'pro', left: 1, label: 'A start line', open: ['We pay well for a few fast runners on Sunday. It\'s a flat 10K.', 'Our race turns 50 this year. Could the club come?'], opts: [
    A('Send four', 'A hard Sunday, and it pays', 'They split the front between them.', { cash: 10, tired: 0.09 }),
    A('Send one', 'For the poster', 'Their name was spelled three ways.', { cash: 4, tired: 0.02 }),
    A('Run it as a workout', 'Easier, if they can hold back', 'They held back, mostly.', { cash: 5, fit: 0.008, tired: 0.05 }, 0.65, 'Nobody held back.', { cash: 5, tired: 0.13 }),
    A('Fire the starting gun yourself', 'No legs needed', 'You were a second early.', { boss: 2, mood: 0.02 }),
    A('Not this year', 'You have a plan', 'They\'ll ask again.', {}),
  ] },
};

/** The team's scenes (data/teamWords.js) that only fit a school */
export const NOT_CLUB = ['roommates', 'homesick', 'tables', 'late', 'worse', 'miles', 'rule', 'newkid', 'test', 'parent', 'job', 'mail', 'big', 'food', 'quit', 'van'];
/** @type {[RegExp, string][]} */
const SAYS = [[/home from the school/g, 'home'], [/Half the JV/g, 'Half of group B'], [/There are kids on the JV/g, 'There are people in group B'], [/with the freshmen/g, 'with the new ones'], [/Good for freshmen/g, 'Good for the new ones'],
  [/The seniors ask/g, 'The older ones ask'], [/\(JV, /g, '(group B, '], [/on the JV/g, 'in group B'], [/The JV/g, 'Group B'], [/the JV/g, 'group B'], [/\(JV\)/g, '(group B)'],
  [/everybody at school knows/g, 'everybody in town knows'], [/asleep in history/g, 'asleep at lunch'], [/on the bus/g, 'in the van']];
/** What everyone says to a school's team, said to a club. @param {string} t */
export const clubSay = (t) => SAYS.reduce((s, [a, b]) => s.replace(a, b), t);
