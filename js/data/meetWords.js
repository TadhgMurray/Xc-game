// After an event at a meet of the sprints, jumps, throws, relays, multis or a head coach's distance runners (game/meetTalk.js): what they
// say coming over to you, by what they did and how it went, and what you can answer.

/** @typedef {'sprint' | 'hurdles' | 'jump' | 'bar' | 'throw' | 'relay' | 'multi' | 'dist'} Kind bar: high jump and pole vault */
/** @typedef {'won' | 'pr' | 'close' | 'ok' | 'flat' | 'none'} How none: no mark, or it didn't finish */

/** @type {Record<Kind, Record<How, string[]>>} */
export const OFF = {
  sprint: {
    won: ['I didn\'t see anybody near me. Did I win?', 'I got out and that was it.', 'My ears are ringing.', 'I want the next one right now.'], pr: ['Is the wind legal?', 'I leaned. Did you see me lean?', 'Tell me the time again.', 'It felt slow the whole way. That\'s good, right?'],
    close: ['I had her until eighty.', 'It was two steps, that\'s all.', 'I tightened up when I felt them.', 'I looked over.'], ok: ['My start was okay.', 'I stumbled a little on the second step.', 'I couldn\'t get my knees up.', 'It was over so fast.'],
    flat: ['I popped straight up.', 'My legs were cement.', 'I heard the gun late.', 'I don\'t know. I pushed and nothing happened.'], none: ['I didn\'t even hear it go twice.', 'I felt it grab, so I stopped.', 'I\'m sorry.'],
  },
  hurdles: {
    won: ['I didn\'t touch one.', 'Three steps the whole way.', 'I just kept attacking them.', 'The last one was close.'], pr: ['I finally got my trail leg down.', 'I took them so low.', 'Three steps to the end. Finally.'],
    close: ['I hit the eighth.', 'I floated over the last two.', 'I was up until the sixth one.'], ok: ['I hit two.', 'I got close to them.', 'My lead leg was all right.', 'I chopped my steps.'],
    flat: ['I hit the first one and never got it back.', 'I four-stepped the end.', 'My shin is bleeding.', 'I was scared of them today.'], none: ['I went down at seven.', 'I ran out of my lane, I think.', 'It just came up at me.'],
  },
  jump: {
    won: ['I knew it in the air.', 'I was a mile behind the board, too.', 'I wanted to jump again.', 'Sand in everything.'], pr: ['It felt like nothing, I just ran.', 'Say it again, how far?', 'I hung there forever.'],
    close: ['My best one was a foul.', 'He got it on the last jump.', 'I needed two more inches.'], ok: ['My steps were off all day.', 'Second one was the good one.', 'I reached for the board.', 'I landed on my butt.'],
    flat: ['I slowed down before the board.', 'I couldn\'t find my mark.', 'I took off from way back.', 'I got nothing off the ground.'], none: ['All three were red.', 'It was this much over.', 'I moved back a foot and still hit it.'],
  },
  bar: {
    won: ['I had one left in me.', 'I could see it stay up.', 'I heard everybody go quiet.', 'I hit it and it stayed. It stayed.'], pr: ['I\'ve never been that high.', 'I was over it with room.', 'I opened my eyes and it was still up there.'],
    close: ['I had it. My heel had it off.', 'We were tied, but I missed one early.', 'One more try and I make it.'], ok: ['I ran out of legs.', 'My second heights are always better.', 'I came in too fast.', 'I should have passed the first one.'],
    flat: ['I was under it every time.', 'I kept looking at the bar.', 'My run got short.', 'I was thinking the whole time.'], none: ['I started too high.', 'I couldn\'t get over my opening height.', 'I ran through twice.'],
  },
  throw: {
    won: ['I caught that one.', 'Did you hear me yell?', 'They only needed the first one.', 'I felt it leave my hand.'], pr: ['It came off so easy.', 'I didn\'t even try on that one.', 'Can we measure it again?'],
    close: ['I had it on the last throw and fouled.', 'Four inches.', 'I tried too hard on the last one.'], ok: ['The ring was slick.', 'I was all arm.', 'My second one was okay.', 'I rushed the back.'],
    flat: ['I muscled it.', 'It went sideways.', 'My legs never got into it.', 'I pulled my head every time.'], none: ['I stepped out three times.', 'I hit the cage twice.', 'I couldn\'t stay in the ring.'],
  },
  relay: {
    won: ['Did you see that last leg?', 'We didn\'t even practice it that well.', 'We want the record.', 'I couldn\'t hear anything.'], pr: ['Best one we\'ve ever run.', 'The sticks were perfect.', 'Nobody waited for anybody.'],
    close: ['One bad handoff.', 'We were right there.', 'I got it a step late.'], ok: ['It was a little too safe.', 'I left late.', 'The second one was slow.'],
    flat: ['We never got going.', 'I had to stop for it.', 'We looked like we met today.'], none: ['It hit the ground.', 'I had it. I thought I had it.', 'We ran out of the zone.'],
  },
  multi: {
    won: ['I can\'t feel my legs.', 'I counted points in my head the whole last race.', 'I\'m never doing that again. When\'s the next one?'], pr: ['I finally had a whole one.', 'I didn\'t have one bad event.', 'I added it up twice.'],
    close: ['I gave it away in the throws.', 'I needed three seconds in the last race.', 'One more centimeter somewhere.'], ok: ['Good first day, bad second.', 'I got through it.', 'I\'m so hungry.'],
    flat: ['I lost it early and never came back.', 'I was tired by the second event.', 'I kept doing the math.'], none: ['No height. That\'s the whole thing gone.', 'My back went.', 'I couldn\'t finish it.'],
  },
  dist: {
    won: ['They let me go.', 'I waited like you said.', 'I had so much left.'], pr: ['I stopped looking at the clock.', 'It hurt and it kept being fast.', 'Is that right?'],
    close: ['I went a second too late.', 'I was boxed in at the bell.', 'I saw the line and so did they.'], ok: ['It was about what I had.', 'I ran in lane two all day.', 'I couldn\'t tell how fast we were going.'],
    flat: ['They went, and I didn\'t.', 'I had nothing at the bell.', 'I lost touch on the third lap.'], none: ['I stepped off.', 'I couldn\'t breathe.', 'I got spiked.'],
  },
};
/** the one thing to fix @type {Record<Kind, string[]>} */
export const FIX = {
  sprint: ['Stay low for five steps', 'Relax your hands at sixty', 'Run through the line, not to it', 'Push, don\'t reach'], hurdles: ['Get the lead leg down fast', 'Attack the first one', 'Quick arms over the last three'],
  jump: ['Start your run four inches back', 'Tall in the last two steps', 'Drive the knee and hold it'], bar: ['Look past the bar, not at it', 'Same run every time. Count it', 'Come in a step slower'],
  throw: ['Legs first, then the arm', 'Slow at the back, fast at the front', 'Keep your head back'], relay: ['Leave on the mark, not on the noise', 'Hand up early and leave it there', 'Outgoing runner, trust it'],
  multi: ['One event at a time. Forget the last one', 'Eat between events, every time', 'Safe first mark, then swing'], dist: ['Get to the outside before the bell', 'Go before you want to', 'Even laps, then the last one'],
};
/** @type {Record<'good' | 'ok' | 'bad', Record<'lift' | 'push' | 'ask', string[]>>} */
export const BACK = {
  good: { lift: ['I\'m proud of that one', 'That was yours all the way', 'Best I\'ve seen you do it', 'Go find your parents'], push: ['There\'s more in there', 'Now do it at the big one', 'That\'s the new normal', 'Don\'t get comfortable'], ask: ['What felt different?', 'When did you know?', 'What would you change?'] },
  ok: { lift: ['Solid. We can use that', 'You did your job', 'It\'s coming', 'That\'s a fine place to start'], push: ['I want more next week', 'You\'ve got a better one in you', 'Close isn\'t what we train for'], ask: ['What did you feel?', 'Where did it go?', 'How was the warm-up?'] },
  bad: { lift: ['Everybody has one of these', 'I\'m not worried about you', 'It\'s gone. Next week is new', 'You\'re better than today'], push: ['You know what went wrong. Fix it', 'That can\'t happen at the big one', 'I expect more than that'], ask: ['What happened out there?', 'Are you hurt?', 'What were you thinking about?'] },
};
export const COOL = ['Go cool down, then eat something', 'Jacket on. Get off your feet', 'Shake it out and go cheer for the others'];
export const NONE = ['*Say nothing', '*Hand over a water', '*Pat on the back, that\'s all'];
/** what you hear when you ask, by how it went @type {Record<How, string[]>} */
export const TOLD = {
  won: ['"I just stopped thinking."', '"I heard you. I heard you the whole way."', '"The warm-up was bad, so I figured it would be good."'], pr: ['"I slept. That\'s all I did different."', '"I didn\'t try to do anything. I just did it."', '"I was mad about last week."'],
  close: ['"I felt them and I tried harder. That\'s when it went."', '"I think I can beat them. I really do."'], ok: ['"I was thinking about too many things."', '"It was cold and I didn\'t warm up enough."', '"I don\'t know. Okay?"'],
  flat: ['"I\'ve been tired all week."', '"I was nervous. I don\'t know why."', '"My legs hurt since Thursday."', '"I didn\'t eat lunch."'], none: ['"I wanted it too much."', '"I couldn\'t see straight."', '"I was scared of doing it again, and then I did it again."'],
};
