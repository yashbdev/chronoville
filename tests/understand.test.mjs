/** Which sentences may move anyone, and which are only talk. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, u;
before(async () => {
  app = await open();
  u = await app.load('dashboard/ai/understand.ts');
});
after(() => app.close());

test('supposing, denying, telling and asking are not orders', () => {
  for (const [line, kind] of [
    ['Agar Anaya tumse baat karna band kar de toh tum kya karoge?', 'hypothetical'],
    ['What if Meera said no to you?', 'hypothetical'],
    ['Imagine you could go anywhere, where would you go?', 'hypothetical'],
    ['मान लो तुम्हारी नौकरी चली जाए तो क्या करोगे?', 'hypothetical'],
    ['Coffee shop mat jao', 'negated'],
    ["don't go to Meera", 'negated'],
    ['Mera naam Yash hai, mujhe travelling aur photography pasand hai.', 'personal'],
    [
      'Mera naam Yash hai, mujhe travelling aur photography pasand hai. Ye baat yaad rakhna.',
      'personal',
    ],
    ['Mera aaj office mein boss ke saath jhagda ho gaya.', 'emotional'],
    ['I am really nervous about my interview', 'emotional'],
    ['Anaya tumhari kya lagti hai?', 'question'],
    ['Do you like Meera?', 'question'],
    ['tum bahut bekaar ho', 'criticism'],
  ])
    assert.equal(u.speechOf(line), kind, line);
});

test('requests stay requests', () => {
  for (const line of [
    'Coffee shop jao',
    'Meera se milo',
    'Anaya ko phone karo aur pucho ki kya woh shaam 7 baje coffee shop mein mil sakti hai?',
    'Pehle coffee shop jao, phir Meera se milo aur uske baad ghar chale jaana.',
    'Kal subah 10 baje Meera se milna aur usse meri taraf se Good Morning bolna.',
    'Agar busy ho toh shaam ko chale jaana',
    'ask Meera if she will work with me',
    'Anaya ko propose karo',
    'can you patch things over with Dev for me',
    'Usko bolo main usse milna chahta hoon',
    'ask Kabir how he is',
  ])
    assert.equal(u.speechOf(line), 'open', line);
});

test('what the visitor says of themselves is kept, corrected and given back', async () => {
  const user = await app.load('dashboard/ai/user.ts');
  const facts = await app.load('dashboard/sim/facts.ts');
  const told = user.factsIn(
    'Mera naam Yash hai, mujhe travelling aur photography pasand hai. Ye baat yaad rakhna.'
  );
  assert.deepEqual(
    told.map((t) => `${t.key}=${t.value}`),
    ['name=Yash', 'like=travelling', 'like=photography']
  );
  const at = (list, minute = 0) => list.map((t) => ({ ...t, minute, who: 'aarav' }));
  const asked = user.asksAboutMe('Mera naam kya hai aur mujhe kya pasand hai?');
  assert.deepEqual(asked, ['name', 'like']);
  assert.equal(
    user.aboutMe(facts.known(at(told), 'aarav', 5), asked, 'hinglish'),
    'Tumhara naam Yash hai aur tumhe travelling aur photography pasand hai.'
  );
  assert.match(user.aboutMe(facts.known(at(told), 'meera', 5), asked, 'en'), /not told me/);
  const later = [
    ...at(told),
    ...at(user.factsIn('My name is Rohan. I do not like photography'), 9),
  ];
  const now = facts.known(later, 'aarav', 10);
  assert.deepEqual(facts.valuesOf(now, 'name'), ['Rohan']);
  assert.deepEqual(facts.valuesOf(now, 'like'), ['travelling']);
  assert.deepEqual(facts.valuesOf(now, 'dislike'), ['photography']);
  assert.deepEqual(facts.valuesOf(facts.known(later, 'aarav', 5), 'name'), ['Yash']);
  assert.deepEqual(user.factsIn('Anaya, mujhe tum pasand ho'), []);
  assert.deepEqual(user.factsIn('mera naam kya hai?'), []);
});
