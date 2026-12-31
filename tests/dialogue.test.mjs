/** Ordinary conversation: the right language, the right gender, nothing made up and nothing undone. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

const DAY = 1440;
let app, sim, ai, talk, task, people, command, cards;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  ai = await app.load('dashboard/ai/service.ts');
  talk = await app.load('dashboard/ai/smalltalk.ts');
  task = await app.load('dashboard/ai/task.ts');
  people = await app.load('data/people.ts');
  command = await app.load('dashboard/ai/command.ts');
  cards = await app.load('dashboard/ai/taskText.ts');
});
after(() => app.close());

const town = () => {
  const s = new sim.Simulation(sim.createWorld('Chronoville', 7));
  s.seek(DAY + 10 * 60);
  return s;
};
const say = async (service, s, who, text) => {
  await service.talk(who, text);
  return s.chatsWith(who).at(-1);
};

/** One message for each kind of moment, in each language. */
const MOMENTS = `kya haal|how are you|क्या हाल
namaste|hello|नमस्ते
din kaisa tha|how was your day|आपका दिन कैसा रहा
kya kar rahe ho|what are you doing|क्या कर रहे हो
aur batao|tell me more|और बताओ
ek joke sunao|tell me a joke|चुटकुला सुनाओ
tum kaun ho|who are you|तुम कौन हो
tum kya kaam karte ho|what do you do|तुम क्या काम करते हो
tumhara sapna kya hai|what is your dream|तुम्हारा सपना क्या है
tumhe kya pasand hai|what do you like|तुम्हें क्या पसंद है
mujhe tum pasand ho|i love you|मुझे तुम पसंद हो
kya hum dost ban sakte hain|can we be friends|दोस्ती करोगे
tum bahut sundar ho|you are cute|तुम सुंदर हो
chalo bye|goodbye|अलविदा
mera exam kharab gaya|i failed my test|परीक्षा बहुत खराब गई
bahut thak gaya|i am exhausted|बहुत थकान है
mujhe akela lagta hai|i feel lonely|अकेला लगता है
salah do|what should i do|सलाह दो
mausam kaisa hai|how is the weather|मौसम कैसा है
so gaye the kya|are you asleep|सो गए क्या
kal hum mile the na|did we meet yesterday|कल हम मिले थे
kuch ajeeb baat|something strange entirely|कुछ अजीब बात`
  .split('\n')
  .map((row) => row.split('|'));

test('all fourteen residents, every kind of moment, three languages', () => {
  const s = town();
  const bad = [];
  for (const { id } of people.PEOPLE)
    for (const row of MOMENTS)
      for (const [i, lang] of ['hinglish', 'en', 'hi'].entries())
        for (let n = 0; n < 3; n++) {
          s.state.minute += 1;
          const state = s.state.agents.some((a) => a.id === id)
            ? s.state
            : { ...s.state, agents: [...s.state.agents, { ...s.state.agents[0], id }] };
          const line = talk.chatLine(state, id, row[i], lang, [], true);
          if (!line || /[{}[\]|]|undefined/.test(line)) bad.push([id, row[i], line]);
          // Names of people and places stay in Latin letters, in Hindi too.
          else if (
            !task.inLanguage(lang === 'hi' ? line.replace(/[A-Z][A-Za-z]+/g, '') : line, lang) ||
            !task.rightGender(line, id)
          )
            bad.push([id, row[i], lang, line]);
        }
  assert.deepEqual(bad.slice(0, 5), []);
});

test('a language is read from what is said, and “ok” keeps the one in use', () => {
  for (const [text, lang] of [
    ['kya haal', 'hinglish'],
    ['so gaye the kya?', 'hinglish'],
    ['thank you yaar', 'hinglish'],
    ['chhodo, rehne do', 'hinglish'],
    ['tum kaun ho?', 'hinglish'],
    ['good morning!', 'en'],
    ['invite Tara for coffee', 'en'],
    ['क्या कर रहे हो', 'hi'],
  ])
    assert.equal(command.langOf(text), lang, text);
  assert.ok(command.saysNoLanguage('ok haha') && !command.saysNoLanguage('ok go home'));
});

test('“never mind” and “tell me more” are talk: no plan is dropped, no name asked for', async () => {
  const s = town();
  s.seek(3 * DAY + 8 * 60);
  const service = new ai.AiService(s, 'rules');
  const open = () => (s.state.plans ?? []).filter((p) => !['done', 'cancelled'].includes(p.status));
  const who = open()[0].who;
  const before = open().length;
  await say(service, s, who, 'arre suno, ek baat poochni thi');
  await say(service, s, who, 'chhodo, rehne do');
  const more = await say(service, s, who, 'aur batao');
  assert.equal(open().length, before);
  assert.doesNotMatch(more.text, /Naam batao/);
});

test('saying the same thing again is not met with “I did not follow”', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const first = (await say(service, s, 'tara', 'thank you yaar')).text;
  const second = (await say(service, s, 'tara', 'thank you yaar')).text;
  assert.notEqual(second, first);
  assert.ok(second.endsWith(first), second);
});

test('the visitor is never given a resident’s past, and names are not swapped', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  assert.match((await say(service, s, 'vikram', 'kal hum mile the na?')).text, /nahi/i);
  assert.match((await say(service, s, 'dev', 'tumhara naam kya hai?')).text, /Dev/);
  await say(service, s, 'dev', 'mera naam Rohan hai');
  assert.match((await say(service, s, 'dev', 'main kaun hoon?')).text, /Rohan/);
  assert.doesNotMatch((await say(service, s, 'dev', 'tumhara naam kya hai?')).text, /Rohan/);
});

test('a Hindi request is acknowledged and shown in Hindi, and the record is not rewritten', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const ack = await say(service, s, 'arjun', 'अनाया को कॉफ़ी के लिए बुलाओ');
  assert.match(ack.text, /ठीक है/);
  const t = s.state.tasks.at(-1);
  const kept = JSON.stringify(t);
  const card = cards.cardText(s.state, t);
  assert.match(card.label + card.status + card.note, /बुलाना.*[\u0900-\u097F]/);
  assert.doesNotMatch(card.note, /Walking|About to/);
  assert.equal(JSON.stringify(t), kept);
  assert.equal(
    cards.noteText(
      'Meera is asleep, so I could not ask. Try again later.',
      'hinglish',
      'aarav',
      'meera'
    ),
    'Meera so rahi hain, isliye pooch nahi paya. Baad mein dobara kehna.'
  );
});

test('a card says someone asked how they are answered, not that they agreed', () => {
  const s = town();
  const card = cards.cardText(s.state, {
    action: 'ask',
    subject: 'wellbeing',
    who: 'meera',
    to: 'kabir',
    lang: 'hinglish',
    status: 'completed',
    verdict: 'accept',
    reply: 'Main theek hoon, shukriya.',
    note: '',
  });
  assert.equal(card.report, 'Kabir ne jawab diya: “Main theek hoon, shukriya.”');
});

test('an answer the model chose and written words say is marked as assisted', () => {
  const s = town();
  const ask = {
    id: 't1',
    who: 'aarav',
    action: 'ask',
    to: 'meera',
    subject: 'wellbeing',
    lang: 'hinglish',
    words: '',
  };
  const made =
    task.validateAnswer(
      s.state,
      JSON.stringify({ ask: '', reply: 'Haan kuch bhi', verdict: 'accept' }),
      ask
    ) ?? task.ruleAnswer(s.state, ask);
  assert.notEqual(made.source, 'ai');
  assert.match(made.lines[1].text, /thakan|theek|mushkil/);
});
