/**
 * The speech model writes Hindi in Devanagari. Someone speaking Hinglish expects to see, and be
 * answered in, English letters, so the words are spelt the way they are usually typed.
 */
const USUAL: Record<string, string> = {
  मैं: 'main',
  में: 'mein',
  हूँ: 'hoon',
  हूं: 'hoon',
  है: 'hai',
  हैं: 'hain',
  नहीं: 'nahi',
  क्या: 'kya',
  क्यों: 'kyun',
  हाँ: 'haan',
  यह: 'yeh',
  वह: 'woh',
  और: 'aur',
  आप: 'aap',
  आज: 'aaj',
  मेरा: 'mera',
  मेरी: 'meri',
  मेरे: 'mere',
  तुम: 'tum',
  मुझे: 'mujhe',
  बात: 'baat',
  नाम: 'naam',
  याद: 'yaad',
  बाद: 'baad',
  भाई: 'bhai',
  काम: 'kaam',
  शाम: 'shaam',
  कॉल: 'call',
  फ़ोन: 'phone',
  फोन: 'phone',
  मिनट: 'minute',
  ऑफिस: 'office',
};
const CONSONANT: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  ङ: 'n',
  च: 'ch',
  छ: 'chh',
  ज: 'j',
  झ: 'jh',
  ञ: 'n',
  ट: 't',
  ठ: 'th',
  ड: 'd',
  ढ: 'dh',
  ण: 'n',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ल: 'l',
  व: 'v',
  श: 'sh',
  ष: 'sh',
  स: 's',
  ह: 'h',
};
const VOWEL: Record<string, string> = {
  अ: 'a',
  आ: 'aa',
  इ: 'i',
  ई: 'i',
  उ: 'u',
  ऊ: 'oo',
  ए: 'e',
  ऐ: 'ai',
  ओ: 'o',
  औ: 'au',
  ऑ: 'o',
  ऋ: 'ri',
};
const MATRA: Record<string, string> = {
  'ा': 'a',
  'ि': 'i',
  'ी': 'i',
  'ु': 'u',
  'ू': 'oo',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ॉ': 'o',
  'ृ': 'ri',
};

type Syllable = { start: string; vowel: string; end: string; unwritten: boolean };

function spell(word: string) {
  if (USUAL[word]) return USUAL[word];
  const out: Syllable[] = [];
  for (const c of word.normalize('NFD')) {
    const last = out.at(-1);
    if (CONSONANT[c]) out.push({ start: CONSONANT[c], vowel: 'a', end: '', unwritten: true });
    else if (VOWEL[c]) out.push({ start: '', vowel: VOWEL[c], end: '', unwritten: false });
    else if (MATRA[c] && last) Object.assign(last, { vowel: MATRA[c], unwritten: false });
    else if (c === '्' && last) Object.assign(last, { vowel: '', unwritten: false });
    else if ((c === 'ं' || c === 'ँ') && last) last.end = 'n';
    else if (c === '़' && last) last.start = last.start.replace(/^ph/, 'f').replace(/^j/, 'z');
  }
  // The unwritten “a” is left out at the end of a word, and often in the middle of one.
  for (let i = out.length - 1; i > 0; i--) {
    const s = out[i];
    if (!s.unwritten || s.end) continue;
    const next = out[i + 1];
    if (!next || (out[i - 1].vowel && next.start && next.vowel && !next.unwritten)) s.vowel = '';
  }
  return out.map((s) => s.start + s.vowel + s.end).join('');
}

export const romanize = (text: string) =>
  text.replace(/।/g, '.').replace(/[\u0900-\u0963\u0971-\u097F]+/g, spell);
