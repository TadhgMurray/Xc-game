// What comes up on a college visit (js/game/visit.js): who puts you up, what happens on Saturday, Sunday's long run and what you can
// ask the coach. Four to six answers each. What an answer does goes by the school: its team, its coach, its classes.

/** @typedef {import('../game/programs.js').CultureKey} CultureKey */
/** What you can find out on a visit: how the team gets along, where you'd stand, how much they run, how the coach treats freshmen, the money,
 * who gets hurt, and the classes. @typedef {'team' | 'rank' | 'load' | 'fresh' | 'money' | 'hurt' | 'class'} Know */
/** @typedef {Partial<Record<CultureKey | 'all', number>>} ByTeam */
/** @typedef {{ p: import('../game/programs.js').Program, c: import('../game/career.js').Career, he: string, him: string, his: string, top: string, frosh: string, offer: boolean, full: boolean, fans: number, m: number }} Ctx
 *   top, frosh: their best runner and one of their freshmen, by name; m: how far you are over what the coach looks for */
/**
 * @typedef {object} Answer
 * @property {string} t the answer
 * @property {string} sub what to expect of it
 * @property {ByTeam} [like] what the coach thinks of it, by what sort of team it is (all: any other)
 * @property {number} [fat] tiredness
 * @property {number} [mor] mood
 * @property {number} [end] endurance
 * @property {Know[]} [know] what you find out
 * @property {number} [others] what it does to the other schools' interest
 * @property {'commit'} [does]
 * @property {string | ((x: Ctx) => string)} say what came of it
 */
/** @typedef {{ k: string, when?: (x: Ctx) => boolean, q: string | ((x: Ctx) => string), a: Answer[] }} Scene */

/** Where you sleep @type {Scene[]} */
export const HOSTS = [
  { k: 'host1', q: 'Friday night. The coach asks who you want to stay with.', a: [
    { t: 'Their best runner', sub: 'Up early, and you hear how they train', know: ['load'], fat: -0.01, like: { driven: 2, all: 1 }, say: (x) => `${x.top} had the training log open on the desk.` },
    { t: 'The freshmen', sub: 'You hear what the first year is like', know: ['fresh'], fat: 0.02, say: (x) => `${x.frosh} told you everything about the first year.` },
    { t: 'The captains', sub: 'You hear how the team gets along', know: ['team'], fat: 0.03, like: { tight: 1.5, all: 0.5 }, say: 'The captains talked until midnight.' },
    { t: 'The runner who\'s hurt', sub: 'You hear who gets hurt, and why', know: ['hurt'], say: 'Nobody had asked about it for a while, so you heard it all.' },
    { t: 'A hotel, on your own', sub: 'A good night, and you learn nothing', fat: -0.05, like: { tight: -2, all: -0.5 }, say: 'You slept nine hours.' },
  ] },
  { k: 'host2', q: 'Your host turns out to be away. Three doors are open.', a: [
    { t: 'The seniors\' house', sub: 'Loud, but they\'ve seen it all', know: ['team', 'hurt'], fat: 0.05, say: 'Four years of stories, most of them about injuries and each other.' },
    { t: 'The freshman dorm', sub: 'A mattress on the floor', know: ['fresh'], fat: 0.03, say: (x) => `You slept on ${x.frosh}'s floor and asked about the first year.` },
    { t: 'Ask the coach to sort it out', sub: 'A proper bed. The coach hears about it', fat: -0.03, like: { tight: -1.5, all: -0.5 }, say: 'The coach found you a guest room, and had a word with your host.' },
    { t: 'The runners who study', sub: 'Quiet. You hear about the classes', know: ['class'], fat: -0.02, say: 'They were still at their desks at eleven.' },
  ] },
  { k: 'host3', q: (x) => `${x.top} says you can have the couch, but gets up at 5:30 to run.`, a: [
    { t: 'Take it and run too', sub: 'More miles. You see how they really train', know: ['load', 'rank'], fat: 0.07, end: 0.05, like: { driven: 3, competitive: 2, all: 1 }, say: (x) => `Four miles in the dark with ${x.top}. You know now how much they do.` },
    { t: 'Take it and sleep on', sub: 'You\'re woken anyway', know: ['load'], fat: 0.02, like: { driven: -1, all: 0 }, say: 'The door shut at 5:35. The training plan was on the fridge.' },
    { t: 'Stay with the freshmen', sub: 'You hear what the first year is like', know: ['fresh'], fat: 0.01, say: (x) => `${x.frosh} was glad somebody asked.` },
    { t: 'Stay with the captains', sub: 'You hear how the team gets along', know: ['team'], fat: 0.02, say: 'You heard who gets along with whom.' },
    { t: 'Stay where your parents are', sub: 'A good night, and you learn nothing', fat: -0.05, like: { tight: -1.5, all: -0.5 }, say: 'You slept well.' },
  ] },
  { k: 'host4', q: 'The coach hands you a list of the team and says to pick a host.', a: [
    { t: 'The one ranked seventh', sub: 'You hear what it takes to make the seven', know: ['rank', 'fresh'], fat: 0.02, say: 'You heard how close it is for the last place in the seven.' },
    { t: 'The one from your state', sub: 'You\'ll like it there', know: ['team'], mor: 0.03, fat: 0.02, say: 'You knew the same courses, and talked about the team here.' },
    { t: 'The one with the best grades', sub: 'You hear about the classes', know: ['class'], fat: -0.02, say: 'You saw a week\'s homework, on paper.' },
    { t: 'The one who runs the most', sub: 'You hear about the miles', know: ['load', 'hurt'], fat: 0.02, like: { driven: 1.5, all: 0.5 }, say: 'You saw a month of miles, and a boot in the corner.' },
  ] },
];

/** Friday and Saturday @type {Scene[]} */
export const SCENES = [
  { k: 'party', q: 'There\'s a party off campus. The team wants you there.', a: [
    { t: 'Stay to the end', sub: 'They\'ll like you. Your legs won\'t', know: ['team'], fat: 0.12, mor: 0.04, like: { tight: 1, relaxed: 2, driven: -3, competitive: -1 }, say: 'Home at two. You know them all by name.' },
    { t: 'Go for an hour', sub: 'You meet them and still sleep', know: ['team'], fat: 0.04, mor: 0.02, like: { all: 0.5 }, say: 'You met most of the team and were in bed by eleven.' },
    { t: 'Drive the others home', sub: 'Late, but they\'ll remember it', fat: 0.07, like: { tight: 3, all: 2 }, say: 'Three trips. The captains told the coach.' },
    { t: 'Watch a movie with the ones who stay in', sub: 'You hear who doesn\'t go, and why', know: ['load'], fat: 0.01, like: { driven: 1.5, all: 0 }, say: 'They stay in before a long run, and told you how long it is.' },
    { t: 'Go to bed', sub: 'Fresh legs', fat: -0.03, like: { driven: 1, tight: -1.5, relaxed: -1 }, say: 'You were asleep by ten.' },
  ] },
  { k: 'table', q: 'Team dinner. You can sit where you like.', a: [
    { t: 'By the coach', sub: 'The coach gets to know you', like: { all: 2 }, know: ['load'], say: 'You talked about training for an hour.' },
    { t: 'By the captain', sub: 'You hear how the team gets along', know: ['team'], like: { all: 0.5 }, say: 'You heard how they get along, and saw it.' },
    { t: 'With the freshmen', sub: 'You hear what the first year is like', know: ['fresh'], say: (x) => `${x.frosh} told you how the first fall went.` },
    { t: 'By the assistant coach', sub: 'An assistant says more than the coach', know: ['money', 'hurt'], like: { all: -0.5 }, say: 'The assistant told you more than the coach would have.' },
    { t: 'By the other recruits', sub: 'You find out who else is after your place', know: ['rank'], say: 'You compared times down the table.' },
  ] },
  { k: 'recruit', q: 'Another recruit is here this weekend, about as fast as you. There may be one place.', a: [
    { t: 'Get along', sub: 'It could be a teammate', mor: 0.03, like: { tight: 2, relaxed: 1, all: 0 }, say: 'You swapped numbers.' },
    { t: 'Race every stride on the easy run', sub: 'The coach is watching', fat: 0.06, like: { competitive: 3, driven: 1, tight: -2, relaxed: -2 }, say: 'An easy run turned into a race. You were ahead at the end.' },
    { t: 'Ask the coach how many places there are', sub: 'A straight question', know: ['money'], like: { all: 0.5, relaxed: 0 }, say: 'The coach answered it straight.' },
    { t: 'Compare times with the team', sub: 'You see where you both stand', know: ['rank'], say: 'You went down the list of the team together.' },
    { t: 'Keep to yourself', sub: 'Nothing gained or lost', like: { tight: -1.5, all: 0 }, say: 'You hardly spoke.' },
  ] },
  { k: 'workout', q: 'Saturday morning is mile repeats. You can\'t join in, but you can come along.', a: [
    { t: 'Stand with the coach', sub: 'You see how the coach talks to them', know: ['fresh'], like: { all: 1.5 }, say: 'You saw who got the attention, and who didn\'t.' },
    { t: 'Hold a watch and write down times', sub: 'You see how fast they are', know: ['rank'], like: { all: 1 }, say: 'You wrote down every split, and thought about yours.' },
    { t: 'Sit with the ones who are hurt', sub: 'You hear why', know: ['hurt'], say: 'You counted them, and asked.' },
    { t: 'Read the plan on the wall', sub: 'The whole month is on it', know: ['load'], say: 'The whole month was there, miles and all.' },
    { t: 'Do your own run', sub: 'You keep your week. You see nothing', end: 0.05, fat: 0.02, like: { driven: 0.5, all: -1 }, say: 'You had a good run around the campus.' },
  ] },
  { k: 'altitude', when: (x) => x.p.altitude, q: 'They live at altitude. You\'re out of breath on the stairs.', a: [
    { t: 'Say so', sub: 'They all went through it', like: { tight: 1, relaxed: 1, all: 0 }, know: ['fresh'], say: (x) => `They laughed. ${x.frosh} said it took a month.` },
    { t: 'Hide it', sub: 'You\'ll pay for it on Sunday', fat: 0.05, like: { driven: 1, competitive: 1, all: 0 }, say: 'Nobody noticed, and you didn\'t sleep much.' },
    { t: 'Ask how it changes their training', sub: 'It\'s why they\'re here', know: ['load'], like: { all: 1.5 }, say: 'You got the numbers.' },
    { t: 'Drink water and take a nap', sub: 'You\'ll be better on Sunday', fat: -0.03, like: { all: -0.5 }, say: 'It helped a bit.' },
  ] },
  { k: 'locker', when: (x) => x.p.facilities <= 2, q: 'The locker room is small and half the lights are out. The coach asks what you think.', a: [
    { t: '"I came for the running."', sub: 'What the coach hopes to hear', like: { driven: 2.5, all: 1.5 }, say: 'The coach nodded.' },
    { t: '"It\'s small."', sub: 'Honest', like: { relaxed: 1, competitive: 1, all: -0.5 }, say: '"It is," said the coach.' },
    { t: '"What\'s the money for the team like?"', sub: 'You learn where you\'d stand', know: ['money'], like: { all: -0.5 }, say: 'You got an answer, and it wasn\'t long.' },
    { t: 'Ask the team later instead', sub: 'They\'ll tell you', know: ['team'], say: 'They like it as it is, and told you more besides.' },
  ] },
  { k: 'class', when: (x) => x.p.acad >= 70, q: 'You can sit in on a class, two hours long.', a: [
    { t: 'Go, and ask a question', sub: 'It\'s why some of them came here', know: ['class'], fat: 0.01, like: { all: 1.5 }, say: 'The professor asked if you were coming.' },
    { t: 'Go with a runner who takes it', sub: 'You hear how they fit it all in', know: ['class', 'load'], fat: 0.02, say: 'The two of you walked there from practice. That was all the time there was.' },
    { t: 'Meet the tutor for athletes', sub: 'You hear how much help there is', know: ['class'], like: { all: 0.5 }, say: 'There\'s help, and you\'d need it.' },
    { t: 'Skip it and rest', sub: 'Fresher legs', fat: -0.04, like: { all: -1.5 }, say: 'You slept on a bench. The coach saw.' },
  ] },
  { k: 'parents', when: (x) => !x.full, q: 'At dinner your parents ask the coach about money.', a: [
    { t: 'Let them', sub: 'They\'ll get an answer', know: ['money'], like: { all: -0.5 }, say: 'They got one.' },
    { t: 'Change the subject', sub: 'Good for the evening', like: { relaxed: 1, all: 0.5 }, say: 'You talked about the course instead.' },
    { t: 'Ask yourself, straight', sub: 'The coach may like that', know: ['money'], like: { competitive: 2, driven: 1.5, all: 0.5 }, say: 'You asked, and the coach looked at you when answering.' },
    { t: 'Say you\'d walk on for a place', sub: 'The coach will like it. It won\'t help the offer', like: { all: 2.5 }, know: ['fresh'], say: 'The coach told you what a walk-on\'s first year looks like.' },
  ] },
  { k: 'course', q: 'They take you around the home course in the rain.', a: [
    { t: 'Run the whole loop', sub: 'You\'ll be tired, and know the course', fat: 0.05, end: 0.05, like: { driven: 2, all: 1.5 }, say: 'You were soaked, and so were the two who came with you.' },
    { t: 'Run the big hill, twice', sub: 'The coach is standing at the top', fat: 0.05, like: { competitive: 2.5, all: 1.5 }, say: 'The coach timed the second one.' },
    { t: 'Walk it with the captain', sub: 'Time to talk', know: ['team'], like: { all: 0.5 }, say: 'It takes 50 minutes to walk, and you talked the whole way.' },
    { t: 'Ask how the freshmen did here', sub: 'It\'s written up in the van', know: ['fresh', 'rank'], say: 'You saw the times from the last race here.' },
    { t: 'Stay in the van', sub: 'Dry', fat: -0.02, like: { all: -1.5, relaxed: -0.5 }, say: 'You saw it through a wet window.' },
  ] },
  { k: 'post', when: (x) => x.fans >= 1500, q: 'They take your picture in their uniform. You could post it.', a: [
    { t: 'Post it', sub: 'This coach is pleased. The others see it', like: { all: 3 }, others: -2, say: 'The other coaches saw it too.' },
    { t: 'Post it, and say you\'re still looking', sub: 'Honest with everyone', like: { all: 1 }, say: 'Nobody could complain about that.' },
    { t: 'Post the long run instead', sub: 'Your followers like it, and it says nothing', like: { all: 0.5 }, mor: 0.02, say: 'It did well.' },
    { t: 'Keep it for later', sub: 'Nothing gained or lost', say: 'You kept it.' },
  ] },
  { k: 'warn', when: (x) => x.p.phil === 'mileage' || x.p.phil === 'strength', q: 'A senior tells you quietly that half the team was hurt last year.', a: [
    { t: 'Ask the coach about it', sub: 'You\'ll get the real number', know: ['hurt'], like: { competitive: 1, all: -1 }, say: 'The coach didn\'t enjoy it, but answered.' },
    { t: 'Ask the others', sub: 'You\'ll hear all sides', know: ['hurt', 'team'], fat: 0.01, say: 'You asked four of them. They agreed on most of it.' },
    { t: 'Ask how much they run', sub: 'That\'s usually why', know: ['load'], say: 'You did the math yourself.' },
    { t: 'Thank the senior and leave it', sub: 'You don\'t know how true it is', say: 'You thought about it on the way home.' },
  ] },
  { k: 'soccer', q: 'The team plays soccer on the grass on Saturday afternoon.', a: [
    { t: 'Play hard', sub: 'Fun, and hard on the legs', fat: 0.08, mor: 0.04, know: ['team'], like: { competitive: 2, tight: 2, all: 1 }, say: 'You scored, and got kicked for it.' },
    { t: 'Play in goal', sub: 'You\'re in it, and your legs aren\'t', fat: 0.02, mor: 0.02, like: { tight: 1.5, all: 1 }, say: 'You let in five and nobody minded.' },
    { t: 'Watch with the coach', sub: 'Time to talk', like: { all: 1.5 }, know: ['fresh'], say: 'The coach pointed at players and told you how each one started.' },
    { t: 'Say you\'re saving your legs', sub: 'Some teams respect that', like: { driven: 1.5, tight: -2, all: -1 }, fat: -0.01, say: 'You stretched on the sideline.' },
  ] },
  { k: 'game', when: (x) => x.p.life >= 72, q: 'There\'s a big home game at night, and they saved you a seat.', a: [
    { t: 'Stay for all of it', sub: 'You see what college is like', fat: 0.06, mor: 0.05, like: { tight: 1.5, relaxed: 1.5, driven: -1 }, say: 'You had no voice left on Sunday.' },
    { t: 'Leave at halftime', sub: 'Some of both', fat: 0.02, mor: 0.02, say: 'You heard the rest from your bed.' },
    { t: 'Sit with the freshmen', sub: 'You hear about the first year', fat: 0.04, know: ['fresh'], mor: 0.02, say: (x) => `${x.frosh} shouted most of it in your ear.` },
    { t: 'Stay in and stretch', sub: 'Fresh for Sunday', fat: -0.03, like: { driven: 1.5, tight: -1.5, all: -0.5 }, say: 'You had the building to yourself.' },
  ] },
  { k: 'now', when: (x) => x.offer && !x.c.recruit.committed, q: 'The coach wants an answer this weekend. "There\'s another runner who\'ll take it."', a: [
    { t: 'Commit now', sub: 'It\'s settled. The others stop', does: 'commit', like: { all: 5 }, say: 'You shook hands on it.' },
    { t: 'Ask for two weeks', sub: 'Fair', like: { all: 0, driven: -1 }, say: 'You got them.' },
    { t: 'Say you have other visits', sub: 'Honest. The coach may not like it', like: { competitive: 1, driven: -2, all: -1 }, say: '"I\'d do the same," said the coach, more or less.' },
    { t: 'Ask for more money first', sub: 'It could go either way', know: ['money'], like: { competitive: 1, all: -2 }, say: 'There was a long pause.' },
    { t: 'Ask who the other runner is', sub: 'You\'ll see where you stand', know: ['rank'], like: { all: -0.5 }, say: 'The coach wouldn\'t say, but showed you the team list.' },
  ] },
  { k: 'lift', q: 'They lift at 6 on Saturday morning.', a: [
    { t: 'Go and lift with them', sub: 'Early, and heavy for you', fat: 0.07, like: { driven: 2.5, competitive: 2, all: 1 }, say: 'You could hardly lift your fork at breakfast.' },
    { t: 'Go, and do the light part', sub: 'You\'re there, and it costs little', fat: 0.02, like: { all: 1.5 }, say: 'Nobody minded what was on the bar.' },
    { t: 'Go and ask who got hurt doing it', sub: 'The trainer knows', know: ['hurt'], fat: 0.01, say: 'The trainer had a list.' },
    { t: 'Sleep', sub: 'Fresher legs', fat: -0.03, like: { driven: -2, all: -0.5, relaxed: 0.5 }, say: 'You woke at nine.' },
  ] },
  { k: 'lost', q: 'You take a wrong turn on Saturday\'s easy run and end up alone, three miles out.', a: [
    { t: 'Run back hard', sub: 'You\'re back with them', fat: 0.06, like: { all: 1 }, end: 0.05, say: 'You came in with the group, and nobody had noticed.' },
    { t: 'Call your host', sub: 'They come and get you', know: ['team'], like: { all: 0 }, say: 'Half the team came in the van.' },
    { t: 'Jog back your own way', sub: 'You see the town', mor: 0.02, fat: 0.01, say: 'You saw more of the place than anyone meant you to.' },
    { t: 'Ask a runner going by', sub: 'It\'s one of theirs, coming back from an injury', know: ['hurt'], say: 'It was one of the team, on the way back from an injury.' },
  ] },
];

/** What you can ask the coach, two of them, and what you find out @type {{ k: string, q: string, know: Know[], like?: ByTeam }[]} */
export const ASKS = [
  { k: 'load', q: 'How much would I run?', know: ['load'], like: { all: 0.5 } },
  { k: 'fresh', q: 'Would I race as a freshman?', know: ['fresh', 'rank'], like: { competitive: 1, all: 0.5 } },
  { k: 'money', q: 'How much money is there?', know: ['money'], like: { competitive: 0.5, all: -0.5 } },
  { k: 'hurt', q: 'How many of your runners get hurt?', know: ['hurt'], like: { all: 0 } },
  { k: 'team', q: 'How does the team get along?', know: ['team'], like: { tight: 1, all: 0.5 } },
  { k: 'class', q: 'How do they manage the classes?', know: ['class'], like: { all: 0.5 } },
  { k: 'me', q: 'What would you want from me?', know: [], like: { all: 2 } },
];
