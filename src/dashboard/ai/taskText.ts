/**
 * A request's card in the visitor's own language. The record keeps its English: this only changes
 * how it is shown, so saved cities, replays and rewinds are untouched. A sentence it does not know is
 * shown as it stands.
 */
import { personById } from '../../data/people';
import { inflect } from '../../data/profiles';
import type { Lang } from '../sim/actions';
import type { CityState } from '../sim/engine';
import { placeName } from '../sim/growth';
import { reportOf, type Task, type TaskStatus } from '../sim/tasks';
import { taskLabel } from './command';

type Two = [hinglish: string, hi: string];

const STATUS: Record<TaskStatus | 'scheduled', [en: string, ...Two]> = {
  waiting: ['Waiting', 'Intezaar mein', 'इंतज़ार में'],
  walking: ['On the way', 'Raaste mein', 'रास्ते में'],
  talking: ['In progress', 'Baat chal rahi hai', 'बात चल रही है'],
  paused: ['Paused', 'Ruka hua', 'रुका हुआ'],
  completed: ['Completed', 'Ho gaya', 'पूरा हुआ'],
  declined: ['Declined', 'Mana ho gaya', 'मना हो गया'],
  cancelled: ['Cancelled', 'Radd', 'रद्द'],
  failed: ['Failed', 'Nahi ho paya', 'नहीं हो पाया'],
  scheduled: ['Scheduled', 'Tay hai', 'तय है'],
};

const LABELS: Record<Task['action'], Two> = {
  propose: ['$ ko propose karna', '$ को प्रपोज़ करना'],
  breakup: ['$ se rishta khatam karna', '$ से रिश्ता ख़त्म करना'],
  reconcile: ['$ se sulah karna', '$ से सुलह करना'],
  befriend: ['$ se dosti karna', '$ से दोस्ती करना'],
  pitch: ['$ ko business idea batana', '$ को बिज़नेस आइडिया बताना'],
  invite: ['$ ko bulana', '$ को बुलाना'],
  tell: ['$ ko sandesh dena', '$ को संदेश देना'],
  ask: ['$ se poochna', '$ से पूछना'],
  talk: ['$ se baat karna', '$ से बात करना'],
  visit: ['$ se milne jaana', '$ से मिलने जाना'],
  home: ['Ghar jaana', 'घर जाना'],
  go: ['$ jaana', '$ जाना'],
};

/** Each sentence the record may hold, and how it reads. `$1` and so on are the parts it names. */
const NOTES: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/^About to start\.$/, 'Bas shuru hone wala hai.', 'बस शुरू होने वाला है।'],
  [/^About to carry on\.$/, 'Kaam dobara shuru ho raha hai.', 'काम दोबारा शुरू हो रहा है।'],
  [/^Cancelled\.$/, 'Radd kar diya.', 'रद्द कर दिया।'],
  [/^Paused\.$/, 'Abhi ruka hua hai.', 'अभी रुका हुआ है।'],
  [/^I am home\.$/, 'Main ghar pahunch {gaya|gayi}.', 'मैं घर पहुँच {गया|गई}।'],
  [/^I am at (.+)\.$/, 'Main $1 pahunch {gaya|gayi}.', 'मैं $1 पहुँच {गया|गई}।'],
  [
    /^Walking to (.+) at (.+)\.$/,
    '$2 par $1 ke paas ja {raha|rahi} hoon.',
    '$2 पर $1 के पास जा {रहा|रही} हूँ।',
  ],
  [/^Walking to (.+)\.$/, '$1 ki taraf ja {raha|rahi} hoon.', '$1 की ओर जा {रहा|रही} हूँ।'],
  [/^Calling (.+)…$/, '$1 ko call lag raha hai…', '$1 को कॉल लग रही है…'],
  [/^Sending (.+) a message…$/, '$1 ko message ja raha hai…', '$1 को संदेश जा रहा है…'],
  [
    /^(.+)’s line was busy\. I will try again at (.+)\.$/,
    '$1 ka phone busy tha. $2 par dobara koshish {karunga|karungi}.',
    '$1 का फ़ोन व्यस्त था। $2 पर दोबारा कोशिश करू{ँगा|ँगी}।',
  ],
  [/^(.+)’s line was busy\.$/, '$1 ka phone busy tha.', '$1 का फ़ोन व्यस्त था।'],
  [
    /^(.+) did not (?:pick up|reply): asleep\.$/,
    '$1 so [rahe|rahi] hain, jawab nahi mila.',
    '$1 सो [रहे|रही] हैं, जवाब नहीं मिला।',
  ],
  [
    /^(.+) declined the call while at work\.$/,
    '$1 kaam par [the|thi], call nahi uthayi.',
    '$1 काम पर [थे|थीं], कॉल नहीं उठाई।',
  ],
  [/^On the phone with (.+)\.$/, '$1 se phone par baat ho rahi hai.', '$1 से फ़ोन पर बात हो रही है।'],
  [/^Waiting for (.+) to write back\.$/, '$1 ke jawab ka intezaar hai.', '$1 के जवाब का इंतज़ार है।'],
  [
    /^(.+) is busy\. I will go back at (.+)\.$/,
    '$1 abhi busy hain. Main $2 par dobara {jaunga|jaungi}.',
    '$1 अभी व्यस्त हैं। मैं $2 पर दोबारा {जाऊँगा|जाऊँगी}।',
  ],
  [
    /^I could not catch up with (.+)\.$/,
    'Main $1 se mil nahi {paya|payi}.',
    'मैं $1 से मिल नहीं {पाया|पाई}।',
  ],
  [
    /^(.+) is asleep, so I could not ask\. Try again later\.$/,
    '$1 so [rahe|rahi] hain, isliye pooch nahi {paya|payi}. Baad mein dobara kehna.',
    '$1 सो [रहे|रही] हैं, इसलिए पूछ नहीं {पाया|पाई}। बाद में दोबारा कहना।',
  ],
  [
    /^(.+) is busy with someone\. I am waiting\.$/,
    '$1 kisi ke saath busy hain. Main ruk {raha|rahi} hoon.',
    '$1 किसी के साथ व्यस्त हैं। मैं रुक {रहा|रही} हूँ।',
  ],
  [/^(.+) is coming out\.$/, '$1 bahar aa [rahe|rahi] hain.', '$1 बाहर आ [रहे|रही] हैं।'],
  [
    /^(.+) is on the way\. Waiting\.$/,
    '$1 raaste mein hain. Intezaar hai.',
    '$1 रास्ते में हैं। इंतज़ार है।',
  ],
  [
    /^I have messaged (.+) to ask them to come out\.$/,
    'Maine $1 ko bahar aane ka message bheja hai.',
    'मैंने $1 को बाहर आने का संदेश भेजा है।',
  ],
  [
    /^(.+) is working and could not come out\.$/,
    '$1 kaam mein [the|thi], bahar nahi aa [sake|saki].',
    '$1 काम में [थे|थीं], बाहर नहीं आ [सके|सकीं]।',
  ],
  [
    /^(.+) is coming to the door\.$/,
    '$1 darwaze par aa [rahe|rahi] hain.',
    '$1 दरवाज़े पर आ [रहे|रही] हैं।',
  ],
  [/^Waiting for (.+)’s answer\.$/, '$1 ke jawab ka intezaar hai.', '$1 के जवाब का इंतज़ार है।'],
  [
    /^(.+) said yes\. We are going for (coffee|lunch)\.$/,
    '$1 ne haan kaha. Hum $2 ke liye ja rahe hain.',
    '$1 ने हाँ कहा। हम $2 के लिए जा रहे हैं।',
  ],
  [
    /^Having (coffee|lunch) together at Corner Coffee\.$/,
    'Corner Coffee par saath mein $1 chal raha hai.',
    'Corner Coffee पर साथ में $1 चल रहा है।',
  ],
  [/^We had coffee together\.$/, 'Humne saath mein coffee pi.', 'हमने साथ में कॉफ़ी पी।'],
  [/^We had lunch together\.$/, 'Humne saath mein lunch kiya.', 'हमने साथ में लंच किया।'],
  [/^Next, after the one before\.$/, 'Pichhle kaam ke baad yeh.', 'पिछले काम के बाद यह।'],
  [/^Not needed, as things turned out\.$/, 'Ab iski zaroorat nahi rahi.', 'अब इसकी ज़रूरत नहीं रही।'],
  [/^(.+) gave no answer\.$/, '$1 ne koi jawab nahi diya.', '$1 ने कोई जवाब नहीं दिया।'],
  [/^I will go at (.+)\.$/, 'Main $1 par {jaunga|jaungi}.', 'मैं $1 पर {जाऊँगा|जाऊँगी}।'],
  [
    /^I am helping with another request\. I will go afterwards\.$/,
    'Abhi ek aur kaam mein hoon, uske baad {jaunga|jaungi}.',
    'अभी एक और काम में हूँ, उसके बाद {जाऊँगा|जाऊँगी}।',
  ],
  [
    /^I am asleep\. I will do it once I am up\.$/,
    'Main so {raha|rahi} hoon. Uthkar {karunga|karungi}.',
    'मैं सो {रहा|रही} हूँ। उठकर करू{ँगा|ँगी}।',
  ],
  [
    /^I am worn out\. I will go after a rest\.$/,
    'Bahut thakan hai. Aaram ke baad {jaunga|jaungi}.',
    'बहुत थकान है। आराम के बाद {जाऊँगा|जाऊँगी}।',
  ],
  [
    /^I am in a conversation\. I will go when it ends\.$/,
    'Abhi ek baat chal rahi hai, khatam hote hi {jaunga|jaungi}.',
    'अभी एक बात चल रही है, ख़त्म होते ही {जाऊँगा|जाऊँगी}।',
  ],
  [/^I never got to it\.$/, 'Yeh kaam ho hi nahi paya.', 'यह काम हो ही नहीं पाया।'],
  [/^(.+) and I met at (.+)\.$/, '$1 aur main $2 par mile.', '$1 और मैं $2 पर मिले।'],
  [/^The meeting did not happen(: .+)?\.$/, 'Mulaqat nahi ho paayi$1.', 'मुलाक़ात नहीं हो पाई$1।'],
];
/** What may follow a report or a note. */
const TAILS: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/ We are together now\.$/, ' Ab hum saath hain.', ' अब हम साथ हैं।'],
  [
    / This was only a conversation: real jobs change through job offers\.$/,
    ' Yeh sirf baatcheet thi: asli naukri job offer se hi badalti hai.',
    ' यह सिर्फ़ बातचीत थी: असली नौकरी job offer से ही बदलती है।',
  ],
  [/ We meet at (.+)\.$/, ' Hum $1 par milenge.', ' हम $1 पर मिलेंगे।'],
  [
    / I will go back to (.+) at (.+)\.$/,
    ' Main $2 par $1 ke paas dobara {jaunga|jaungi}.',
    ' मैं $2 पर $1 के पास दोबारा {जाऊँगा|जाऊँगी}।',
  ],
  [/ I was (\d+) minutes late\.$/, ' Main $1 minute late {tha|thi}.', ' मुझे $1 मिनट की देर हुई।'],
  [/ It was done in time\.$/, ' Kaam waqt par ho gaya.', ' काम वक़्त पर हो गया।'],
];
const HOW: Record<NonNullable<Task['verdict']>, [en: string, ...Two]> = {
  accept: ['agreed', 'ne haan kaha', 'ने हाँ कहा'],
  decline: ['said no', 'ne mana kiya', 'ने मना किया'],
  negotiate: [
    'wants to discuss terms',
    'pehle baat karna [chahte|chahti] hain',
    'पहले बात करना [चाहते|चाहती] हैं',
  ],
  postpone: ['would rather wait', 'ne baad mein kehne ko kaha', 'ने बाद में कहने को कहा'],
  answer: ['answered', 'ne jawab diya', 'ने जवाब दिया'],
};

const fill = (to: string, m: RegExpMatchArray) => to.replace(/\$(\d)/g, (_, i) => m[+i] ?? '');

/** One recorded sentence, or several run together, as said by the one the request was made of. */
export function noteText(note: string, lang: Lang, who: Task['who'], them?: Task['who']): string {
  if (lang === 'en' || !note) return note;
  const i = lang === 'hinglish' ? 1 : 2;
  for (const tail of TAILS) {
    const m = note.match(tail[0]);
    if (m)
      return (
        noteText(note.slice(0, m.index), lang, who, them) + inflect(fill(tail[i], m), who, them)
      );
  }
  for (const line of NOTES) {
    const m = note.match(line[0]);
    if (m) return inflect(fill(line[i], m), who, them);
  }
  // A report kept as a note: “Meera agreed: “…””.
  const said = note.match(
    /^(\S+) (agreed|said no|wants to discuss terms|would rather wait|answered): (“.*”)$/
  );
  const how = said && Object.values(HOW).find((h) => h[0] === said[2]);
  return how ? `${said[1]} ${inflect(how[i], who, them)}: ${said[3]}` : note;
}

export function cardText(state: CityState, t: Task, scheduled = false) {
  const lang = t.lang ?? 'en';
  const i = lang === 'en' ? 0 : lang === 'hinglish' ? 1 : 2;
  const status = STATUS[scheduled ? 'scheduled' : t.status][i];
  const them = t.to ? personById(t.to).name : '';
  const report = t.reply ? reportOf(t, them) : '';
  if (lang === 'en') return { label: taskLabel(state, t), status, note: t.note, report };
  const label = LABELS[t.action][i - 1].replace(
    '$',
    them || (t.place ? placeName(state, t.place) : '')
  );
  // “How are you?” is answered, not agreed to.
  const how = HOW[t.subject === 'wellbeing' && t.verdict !== 'decline' ? 'answer' : t.verdict!];
  const head = report && `${them} ${inflect(how[i], t.who, t.to)}: “${t.reply}”`;
  const extra = report ? report.slice(report.indexOf(`“${t.reply}”`) + t.reply!.length + 2) : '';
  return {
    label,
    status,
    note: noteText(t.note, lang, t.who, t.to),
    report: report && head + noteText(extra, lang, t.who, t.to),
  };
}
