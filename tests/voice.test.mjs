/** Voice on calls: only voices on the computer, and no listening that would send sound away. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, voice;
before(async () => {
  app = await open();
  voice = await app.load('dashboard/ui/voice.ts');
});
after(() => app.close());

const v = (name, lang, localService = true) => ({ name, lang, localService });

test('a voice that would send the words away is never chosen', () => {
  const voices = [v('Google हिन्दी', 'hi-IN', false), v('Google US English', 'en-US', false)];
  assert.equal(voice.pickVoice(voices, 'hi', true), null);
  assert.equal(voice.pickVoice(voices, 'en', false), null);
});

test('the voice suits the language and, where it can, the resident', () => {
  const voices = [
    v('Daniel', 'en-GB'),
    v('Rishi', 'en-IN'),
    v('Veena', 'en_IN'),
    v('Lekha', 'hi-IN'),
  ];
  assert.equal(voice.pickVoice(voices, 'hi', true).name, 'Lekha');
  assert.equal(voice.pickVoice(voices, 'hinglish', true).name, 'Veena');
  assert.equal(voice.pickVoice(voices, 'en', false).name, 'Rishi');
});

test('without the browser saying it can listen on the computer, the microphone is not used', async () => {
  assert.equal(await voice.hearing('en-IN'), 'none');
  // A recogniser that cannot say where the sound goes is treated as sending it away.
  globalThis.webkitSpeechRecognition = class {};
  assert.equal(await voice.hearing('en-IN'), 'none');
  const asked = [];
  globalThis.webkitSpeechRecognition = class {
    static available = async (o) => (asked.push(o), 'downloadable');
  };
  assert.equal(await voice.hearing('hi-IN'), 'needs-pack');
  assert.deepEqual(asked, [{ langs: ['hi-IN'], processLocally: true }]);
  delete globalThis.webkitSpeechRecognition;
});
