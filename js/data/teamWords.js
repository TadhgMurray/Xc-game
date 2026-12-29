// The team's own moments (game/chemistry.js): what happens, a few ways of telling it, and what a coach can do about it.
// {a} and {b} are the runners in it, {c} the captain, {m} the next meet. An answer works or it doesn't: `p` is its chance, and
// `lead` how much of that hangs on the captain. What it does: `ab` between the two, `a`, `b`, `all` buy-in, `mood` everyone's, `tired`.

/** @typedef {{ t: string[], ab?: number, a?: number, b?: number, all?: number, mood?: number, tired?: number, promise?: 'race' | 'miles' | 'lead' }} End */
/** @typedef {{ say: string[], sub: string, p?: number, lead?: number, ok: End, no?: End }} Choice */
/** @typedef {{ who: 'cold' | 'warm' | 'rivals' | 'fresh' | 'one' | 'out' | 'worked' | 'front' | 'team' | 'captain', hs?: boolean, col?: boolean, race?: boolean, label: string, open: string[], opts: Choice[] }} Scene */

import { ALSO, MORE } from './teamScenes.js';

/** @type {Record<string, Scene>} */
const FIRST = {
  fallout: { who: 'cold', label: 'Two runners', open: [
    '{a} and {b} haven\'t talked since Tuesday. Everyone else has started picking sides.',
    '{a} moved seats on the bus to get away from {b}. Nobody will tell you why.',
    '{b} warmed up alone today. {a} watched and didn\'t say anything.',
    'There was yelling after practice. It was {a} and {b}, and it was about a missed ride.',
  ], opts: [
    { say: ['Sit them both down', 'Get them in one room'], sub: 'Could clear it up. Could be loud', p: 0.6, ok: { t: ['{a} and {b} talked for an hour. They left together.', 'It was about something from August. {a} said sorry first.'], ab: 0.35 }, no: { t: ['It got loud, and {b} walked out.', 'Neither of them gave an inch.'], ab: -0.2, a: -0.02, b: -0.02 } },
    { say: ['Ask {c} to deal with it', 'Leave it to {c}'], sub: 'Depends on your captain', p: 0.3, lead: 0.6, ok: { t: ['{c} took them both for a long run. It\'s fine now.', '{c} fixed it by dinner. You never heard how.'], ab: 0.3, all: 0.01 }, no: { t: ['{c} tried. Now they\'re both mad at {c}.', '{c} didn\'t know what to say, and said it badly.'], ab: -0.1, all: -0.01 } },
    { say: ['Put them in different groups', 'Keep them apart for a while'], sub: 'Quiet, and nothing gets fixed', ok: { t: ['It\'s quieter, but they still don\'t talk.'], ab: -0.05 } },
    { say: ['Pair them up on Thursday', 'Make them partners in the workout'], sub: 'They may push each other. They may race it', p: 0.5, ok: { t: ['{a} and {b} ran every rep side by side. Something shifted.'], ab: 0.25, a: 0.02, b: 0.02 }, no: { t: ['They raced the whole workout and neither can walk today.'], ab: -0.1, tired: 0.08 } },
  ] },
  roommates: { who: 'warm', label: 'Rooming for {m}', race: true, open: [
    '{a} and {b} want to room together for {m}. Again.',
    '{a} asked, on behalf of {b}, if they can share a room at {m}.',
    'The room list for {m} is due. {a} and {b} have already filled in theirs.',
  ], opts: [
    { say: ['Sure', 'Fine, lights out at ten'], sub: 'They\'ll be happy', ok: { t: ['{a} and {b} are sharing. They were asleep by ten, or said so.'], ab: 0.1, a: 0.02, b: 0.02 } },
    { say: ['Put each with a freshman', 'Split them up, a freshman each'], sub: 'Good for the freshmen', ok: { t: ['Two freshmen had somebody to follow around all weekend.', '{a} grumbled about it, then taught the freshman to tape a blister.'], all: 0.015, ab: -0.05 } },
    { say: ['Draw the rooms from a hat', 'Names in a hat'], sub: 'Anything can happen', p: 0.55, ok: { t: ['The hat did better than you would have. New friends.'], all: 0.02 }, no: { t: ['The hat put the two loudest snorers with your two lightest sleepers.'], mood: -0.02 } },
  ] },
  homesick: { who: 'fresh', col: true, label: 'A freshman', open: [
    '{a} has gone home three weekends in a row.',
    '{a} asked how many days until Thanksgiving. Then asked again on Friday.',
    'You found {a} sitting in the locker room an hour after everyone left.',
    '{a}\'s roommate says {a} eats dinner alone.',
  ], opts: [
    { say: ['Have {a} over for dinner', 'Dinner at your house on Sunday'], sub: 'Takes your evening', ok: { t: ['{a} ate three plates and beat you at cards.', '{a} stayed until ten and helped with the dishes.'], a: 0.08 } },
    { say: ['Ask {c} to look out for {a}', 'Tell {c}'], sub: 'Depends on your captain', p: 0.35, lead: 0.6, ok: { t: ['{c} saves {a} a seat at every meal now.', '{a} has been doing easy runs with {c}.'], a: 0.09, all: 0.01 }, no: { t: ['{c} forgot. {a} noticed.'], a: -0.04 } },
    { say: ['Tell {a} to take a weekend at home', 'Go home, no training, come back Monday'], sub: 'Misses a few runs', ok: { t: ['{a} came back Monday with a pie for the team.'], a: 0.05, tired: 0 } },
    { say: ['Say it gets better by spring', 'Tell {a} you felt the same once'], sub: 'It might be enough', p: 0.5, ok: { t: ['It helped a little. {a} said so.'], a: 0.04 }, no: { t: ['{a} nodded. {a} went home on Friday.'], a: -0.03 } },
  ] },
  tables: { who: 'team', label: 'Lunch', open: [
    'The seven eat at one table. Everyone else eats at another.',
    'The JV stopped cheering at the end of races. You noticed on Saturday.',
    'The fast group left for the trails without waiting for anybody.',
    'Someone wrote "varsity only" on the good foam roller. As a joke, maybe.',
  ], opts: [
    { say: ['One long run together, slowest leads', 'Everyone together on Saturday'], sub: 'The seven run easier than they\'d like', ok: { t: ['It took forever and everybody talked the whole way.'], all: 0.03 } },
    { say: ['Mix the groups for relays', 'Relays, and you pick the teams'], sub: 'Fun, and hard on the legs', ok: { t: ['The winning team had two JV runners on it. They will not shut up about it.'], all: 0.03, tired: 0.03 } },
    { say: ['Tell the seven to fix it', 'Have {c} say something'], sub: 'Depends on your captain', p: 0.35, lead: 0.55, ok: { t: ['Monday, the seven sat down at the other table. No speech.'], all: 0.045 }, no: { t: ['The seven gave a speech about unity. It went over badly.'], all: -0.02 } },
    { say: ['Leave it', 'It\'s lunch. Leave it'], sub: 'It may get worse', p: 0.4, ok: { t: ['It sorted itself out by the next week.'] }, no: { t: ['The tables are still split. So is the team, a bit.'], all: -0.02 } },
  ] },
  rivals: { who: 'rivals', label: 'Two runners, one spot', open: [
    '{a} and {b} were half a second apart again. Neither slowed down on the cooldown.',
    '{a} keeps {b}\'s splits in a notebook. {b} found it.',
    '{b} did an extra mile on Sunday. {a} did two on Monday.',
    'You said easy. {a} and {b} finished the easy run at race pace.',
  ], opts: [
    { say: ['Let them go at it', 'Good. Keep going'], sub: 'Both get better, or both get tired', p: 0.55, ok: { t: ['It\'s making them both faster, and they know it.'], a: 0.05, b: 0.05, ab: 0.05 }, no: { t: ['They ran each other into the ground this week.'], tired: 0.1, ab: -0.1 } },
    { say: ['Send them out as a pair at {m}', 'Give them one job to share'], sub: 'If they like each other at all', p: 0.55, ok: { t: ['{a} and {b} worked out a plan on a napkin. You\'ve seen worse.'], ab: 0.25 }, no: { t: ['Each of them thinks the plan is to beat the other one.'], ab: -0.08 } },
    { say: ['Take their watches on easy days', 'No watches until Thursday'], sub: 'Fresher legs, some complaining', ok: { t: ['They talked for eight miles. First time all year.'], ab: 0.1, tired: -0.06, a: -0.01, b: -0.01 } },
  ] },
  chat: { who: 'one', label: 'The group chat', open: [
    'A joke in the group chat was about {a}\'s last race. {a} left the chat.',
    'Somebody turned {a}\'s finish photo into a sticker. The whole team has it. {a} doesn\'t think it\'s funny.',
    'There are two group chats now. {a} is only in one of them and just found out.',
  ], opts: [
    { say: ['Talk to whoever did it', 'Find out who, and talk to them alone'], sub: 'Quiet', ok: { t: ['The one who did it bought {a} lunch.', 'You got an apology out of them, and {a} got a better one.'], a: 0.05 } },
    { say: ['Bring it up in front of everyone', 'Say it at practice, to everybody'], sub: 'Everyone hears it, and so does {a}', p: 0.5, ok: { t: ['It got quiet. Then three of them said sorry.'], a: 0.04, all: 0.02 }, no: { t: ['{a} wished you hadn\'t.'], a: -0.05 } },
    { say: ['Send a worse photo of yourself', 'Post your own worst finish photo'], sub: 'Depends how bad the photo is', p: 0.7, ok: { t: ['It\'s the new sticker. {a} is back in the chat.', 'Nobody has mentioned {a}\'s since. You regret the shorts.'], a: 0.05, all: 0.02 }, no: { t: ['They now have two stickers.'], a: -0.02, mood: 0.01 } },
  ] },
  late: { who: 'one', label: 'Late again', open: [
    '{a} was late three times this week. The others ran an extra lap waiting.',
    '{a} missed the van by four minutes. It waited. People weren\'t happy.',
    '{a} says it was the alarm. It was the alarm last week too.',
  ], opts: [
    { say: ['Leave without {a} next time', 'The van leaves at six'], sub: 'Fair, and it stings', p: 0.65, ok: { t: ['{a} was the first one there on Monday.'], a: -0.01, all: 0.025 }, no: { t: ['{a} missed the van and took it personally.'], a: -0.07 } },
    { say: ['Ask what\'s going on', 'Find out why'], sub: 'There may be a reason', p: 0.6, ok: { t: ['{a} has been closing at a pizza place four nights a week. You worked out new practice times.', '{a} drives a little brother to school. You moved practice by ten minutes.'], a: 0.08 }, no: { t: ['There isn\'t a reason, {a} just sleeps in.'], a: 0.01, all: -0.01 } },
    { say: ['Have {a} carry the water for a week', 'Water jugs, one week'], sub: 'Everyone knows the rule', ok: { t: ['{a} carried the jugs all week and named them.'], all: 0.015, a: -0.01 } },
  ] },
  shoes: { who: 'cold', label: 'Missing spikes', open: [
    '{b} wore {a}\'s spikes on Thursday without asking. They came back muddy.',
    '{a}\'s lucky socks turned up in {b}\'s bag. {b} says it was an accident. {a} doesn\'t.',
    '{b} ate the last of {a}\'s peanut butter. It had {a}\'s name on it in marker.',
  ], opts: [
    { say: ['Make {b} fix it', '{b} replaces it by Friday'], sub: 'Simple', ok: { t: ['{b} paid up. {a} pretended it wasn\'t a big deal.'], ab: 0.1 } },
    { say: ['Hold a trial', 'A trial, with the team as the jury'], sub: 'Silly. Could go either way', p: 0.65, ok: { t: ['{b} was found guilty and sentenced to a week of laundry. {a} has forgiven everything.', 'The defense called four witnesses. {a} laughed so hard it stopped mattering.'], ab: 0.25, mood: 0.03 }, no: { t: ['The jury let {b} off. {a} has not let {b} off.'], ab: -0.12 } },
    { say: ['Stay out of it', 'They can sort it out'], sub: 'They might', p: 0.5, ok: { t: ['They sorted it out.'], ab: 0.05 }, no: { t: ['They did not sort it out.'], ab: -0.15 } },
  ] },
  worse: { who: 'out', label: 'Left out of the seven', open: [
    '{a} hasn\'t raced in a while and has stopped asking about it.',
    '{a} asked what it would take to race at {m}. You could tell it had been practiced.',
    '{a}\'s parents emailed. {a} doesn\'t know they did.',
  ], race: true, opts: [
    { say: ['Promise {a} a race this season', 'You\'ll race. I promise'], sub: 'A promise. Keep it', ok: { t: ['{a} wrote it down. In pen.'], a: 0.1, promise: 'race' } },
    { say: ['Say exactly how far off it is', 'Show {a} the gap'], sub: 'Honest. Racers like it', p: 0.6, ok: { t: ['{a} wanted a number, and now has one.'], a: 0.05 }, no: { t: ['It was a bigger number than {a} expected.'], a: -0.05 } },
    { say: ['Give {a} a job at {m}', 'You\'re calling splits at the mile'], sub: 'Part of it, without racing', ok: { t: ['{a} called splits so loud that two other teams used them.'], a: 0.04, all: 0.01 } },
    { say: ['Say keep working', 'Keep at it'], sub: 'They\'ve heard it before', p: 0.35, ok: { t: ['{a} kept at it.'], a: 0.01 }, no: { t: ['{a} has heard that one.'], a: -0.04 } },
  ] },
  miles: { who: 'worked', label: 'Too many miles', open: [
    '{a} came to your office and sat down before talking. The miles are too much.',
    '{a} says it\'s fine. {a} fell asleep in class twice.',
    '{a} asked if you could hold the miles where they are. Just for the season.',
  ], opts: [
    { say: ['Promise no more than now', 'It won\'t go up. I promise'], sub: 'A promise, to the season\'s end', ok: { t: ['{a} slept nine hours that night and told everyone about it.'], a: 0.09, tired: 0, promise: 'miles' } },
    { say: ['One easy week, then back on', 'Take this week off the plan'], sub: 'Fresher, a little fitness given up', ok: { t: ['{a} read a whole book this week.'], a: 0.03, tired: -0.1 } },
    { say: ['Say this is what it takes', 'It\'s supposed to be hard'], sub: 'Some need to hear it', p: 0.4, ok: { t: ['{a} got quiet, then asked what Thursday\'s workout was.'], a: 0.05 }, no: { t: ['{a} said okay in the way people say okay.'], a: -0.08 } },
  ] },
  lead: { who: 'front', label: 'Who leads', race: true, open: [
    '{a} thinks the pack should be running off {a}. {a} said it to you, not to them.',
    '{a} has been calling the pace on workouts. Nobody asked, and everybody\'s been following.',
    '{a} wants the pack at {m}.',
  ], opts: [
    { say: ['Promise {a} the pack at {m}', 'It\'s yours at {m}'], sub: 'A promise. Make them pack leader', ok: { t: ['{a} has already told two people.'], a: 0.09, promise: 'lead' } },
    { say: ['Ask who else thinks so', 'See what the others say'], sub: 'Could settle it', p: 0.5, ok: { t: ['Everyone else thinks so too. Good to know.'], a: 0.03, all: 0.02 }, no: { t: ['Awkward. Nobody else had thought about it.'], a: -0.04 } },
    { say: ['Not this year', 'Next year, maybe'], sub: 'It\'s a no', p: 0.3, ok: { t: ['{a} took it well.'], a: 0 }, no: { t: ['{a} led the next workout anyway, too fast.'], a: -0.04, tired: 0.02 } },
  ] },
  rule: { who: 'captain', label: 'Your captain', open: [
    '{c} wants a rule: no phones at team dinner. Half of them will hate it.',
    '{c} thinks the team goes to bed too late before races, and wants you to back a curfew.',
    '{c} wants everyone at every JV race, no excuses.',
    '{c} wants to cancel Friday\'s easy run and go swimming at the quarry.',
  ], opts: [
    { say: ['Back {c}', 'You heard {c}'], sub: 'Depends on your captain', p: 0.4, lead: 0.55, ok: { t: ['There was some moaning, then it was just what the team does.', 'It was {c}\'s idea and it worked. They look at {c} differently now.'], all: 0.04 }, no: { t: ['Nobody listened, and {c} looks smaller for it.'], all: -0.02 } },
    { say: ['Put it to a vote', 'Let them vote'], sub: 'Fair', p: 0.6, ok: { t: ['It passed by two votes, and both of them were freshmen.'], all: 0.025 }, no: { t: ['It lost. {c} is being very quiet about it.'], all: 0.005 } },
    { say: ['Tell {c} no, in private', 'Not this one'], sub: '{c} won\'t love it', ok: { t: ['{c} said it was fine, and it was not fine.'], all: -0.005 } },
  ] },
  out: { who: 'team', col: true, label: 'Thursday night', open: [
    'Four of them were out until two on Thursday. The workout on Friday looked like it.',
    'There are photos from Thursday night. One of the seven is wearing a traffic cone.',
    'A professor mentioned seeing your team at midnight. Several of them. Singing.',
  ], opts: [
    { say: ['Six in the morning, everybody', 'Hill sprints at sunrise'], sub: 'They\'ll remember it', p: 0.6, ok: { t: ['Nobody was sick, quite. It won\'t happen again this month.'], all: 0.02, tired: 0.05 }, no: { t: ['The ones who stayed home are furious.'], all: -0.03, tired: 0.05 } },
    { say: ['Let {c} handle it', 'Ask {c} what happened'], sub: 'Depends on your captain', p: 0.3, lead: 0.55, ok: { t: ['{c} already had. There\'s a team rule now about Thursdays.'], all: 0.035 }, no: { t: ['{c} is the one in the traffic cone.'], all: -0.015 } },
    { say: ['Say nothing. Show them the splits', 'Post Friday\'s splits on the wall'], sub: 'They can read', p: 0.6, ok: { t: ['Somebody taped a sorry note next to the splits.'], all: 0.025 }, no: { t: ['Somebody drew a traffic cone on them.'], all: 0 } },
    { say: ['They\'re in college', 'Let it go'], sub: 'Popular', p: 0.5, ok: { t: ['It was one night.'], mood: 0.03 }, no: { t: ['It was also this Thursday.'], tired: 0.06, mood: 0.02 } },
  ] },
  goal: { who: 'team', label: 'The wall', open: [
    'They want to write a goal on the locker room wall. In paint.',
    'Someone taped a blank sheet to the locker room door with "WHAT DO WE WANT" at the top.',
    'The team asked what you think they can do this year. They want a real answer.',
  ], opts: [
    { say: ['Aim high', 'Write the big one'], sub: 'Some will feel it', ok: { t: ['It\'s up there in letters a foot tall. A few of them look a little pale.'], all: 0.025, mood: -0.01 } },
    { say: ['Everyone writes their own', 'One line each, no names'], sub: 'You\'ll learn something', ok: { t: ['One just says "break 17." One says "make friends."', 'Eleven of them wrote about the team. You kept that one to yourself.'], all: 0.03 } },
    { say: ['Leave it blank until {m}', 'We\'ll write it after the next race'], sub: 'Patient', p: 0.6, ok: { t: ['They keep looking at the blank space.'], all: 0.02 }, no: { t: ['Somebody drew a frog in it.'], mood: 0.02 } },
  ] },
  newkid: { who: 'fresh', label: 'The new one', open: [
    '{a} is good, and new, and has beaten people who\'ve been here three years. They\'ve noticed.',
    'Nobody told {a} where the long run was meeting.',
    '{a} has been running in the middle of the group with nobody on either side.',
  ], opts: [
    { say: ['Give {a} a running partner', 'Put {a} with one of the steady ones'], sub: 'Slow and sure', ok: { t: ['It took a week. Now {a} has a nickname.'], a: 0.06 } },
    { say: ['Have {c} take {a} under a wing', 'Ask {c} for a favor'], sub: 'Depends on your captain', p: 0.35, lead: 0.6, ok: { t: ['{c} told the story of being new. {a} hadn\'t heard it.'], a: 0.09, all: 0.01 }, no: { t: ['{c} sees {a} as one more person to beat.'], a: -0.04 } },
    { say: ['Let {a} pick Friday\'s route', '{a} leads on Friday'], sub: 'A bit of a risk', p: 0.65, ok: { t: ['{a} found a waterfall three years of seniors had missed.'], a: 0.07, all: 0.015 }, no: { t: ['Eight miles became thirteen. {a} is famous now, and not in a good way.', '{a} got everyone lost by mile two.'], a: -0.02, tired: 0.05, mood: 0.01 } },
  ] },
  birthday: { who: 'one', label: 'A birthday', open: [
    'It\'s {a}\'s birthday on Wednesday. Wednesday is ten by a thousand.',
    '{a} turns a year older this week and has told nobody but you. By accident.',
  ], opts: [
    { say: ['A lap for every year', 'Birthday laps, with everyone'], sub: 'Tiring', ok: { t: ['Everybody did all of them. {a} cried a little and blamed the wind.'], a: 0.05, all: 0.02, tired: 0.04 } },
    { say: ['Bring a cake', 'Cake after the last rep'], sub: 'Costs you a cake', ok: { t: ['It was gone in ninety seconds. {a} got the corner.'], a: 0.05, mood: 0.02 } },
    { say: ['Let {a} call the workout', '{a} picks Wednesday\'s workout'], sub: 'Anything could happen', p: 0.6, ok: { t: ['{a} picked a harder one. Nobody could believe it.'], a: 0.06, all: 0.01 }, no: { t: ['{a} picked ultimate frisbee. Two people are sore in new places.'], a: 0.05, mood: 0.03, tired: 0.03 } },
  ] },
};

/** all of them, the first ones with their further answers @type {Record<string, Scene>} */
export const SCENES = { ...Object.fromEntries(Object.entries(FIRST).map(([k, S]) => [k, { ...S, opts: [...S.opts, ...(ALSO[k] ?? [])] }])), ...MORE };

/** what a captain is like, from worst to best */
export const LEADS = ['People don\'t follow them yet', 'Some people follow them', 'Most people follow them', 'Everybody follows them'];
/** the team, from worst to best */
export const MOODS = ['Coming apart', 'Not talking much', 'Getting along', 'Close', 'Would do anything for each other'];
