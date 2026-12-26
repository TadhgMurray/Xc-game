// A stretch's name in a sentence ("takes the lead ..."): commentary.js onStretch. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { onStretch } = await import('../js/sim/commentary.js');
const { COURSES } = await import('../js/data/courses.js');
const { Track } = await import('../js/sim/track.js');

test("a stretch's name reads as a place in a sentence", () => {
  for (const [name, says] of [
    ['Start', 'at the start'], ['The Gun', 'at the start'], ['Finish', 'at the finish'], ['Start on the Range', 'at the start'],
    ['The West Loop', 'on the West Loop'], ['Switchbacks', 'on Switchbacks'], ['Back straight', 'on the back straight'], ['Back Hills', 'on Back Hills'],
    ['Back to the Start', 'on the way back to the Start'], ['Back Up the Field Edge', 'on the way back up the Field Edge'], ['Down the Heath', 'on the way down the Heath'],
    ['Behind the Houses', 'behind the Houses'], ['Up the Hill, Last Lap', 'on the way up the Hill'], ['Finish Straight', 'on Finish Straight'],
  ]) assert.equal(onStretch(name), says);
});

test('no stretch of any course is somewhere on "Start" or on "Back to" somewhere', () => {
  for (const c of COURSES) {
    for (const s of new Track(c, c.lap).sections) {
      assert.doesNotMatch(onStretch(s.name), /^on (the )?((start|finish|gun)$|(back )?(to|down|up|into|behind|along|around|past|across|through) )/i, `${c.id}: ${s.name}`);
    }
  }
});
