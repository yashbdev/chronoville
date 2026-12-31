/**
 * “Kyun?”, “kaise?”, “kya karu?” mean nothing by themselves: they are about what was just said.
 * These written lines find what the talk has been about and answer that. They offer advice and
 * sympathy only, and state nothing as having happened.
 */
import type { PersonId } from '../../data/people';
import { inflect } from '../../data/profiles';
import type { Lang } from '../sim/actions';
import type { Chat } from '../sim/simulation';

type Kind = 'todo' | 'how' | 'why';
type Three = [en: string, hinglish: string, hi: string];
type Topic = {
  words: RegExp;
  /** What is said on first hearing of it. */
  feel: Three;
  todo: Three;
  how: Three;
  why: Three;
};

/** The nearest fit comes first. */
const TOPICS: Record<string, Topic> = {
  credit: {
    words: /\bcredit\b|क्रेडिट|श्रेय/i,
    feel: [
      'Having your work claimed by someone else stings. Does your lead know who did it?',
      'Apna kaam kisi aur ke naam ho jaye toh bura lagta hi hai. Boss ko pata hai ki kaam kisne kiya?',
      'अपना काम किसी और के नाम हो जाए तो बुरा लगता ही है। बॉस को पता है कि काम किसने किया?',
    ],
    todo: [
      'Calmly tell your lead what you did, with the dates, and copy them in on the next piece.',
      'Shaant hokar boss ko batao ki tumne kya kiya, tareekh ke saath. Aage ka kaam likh kar bhejo.',
      'शांत होकर बॉस को बताओ कि तुमने क्या किया, तारीख़ के साथ। आगे का काम लिखकर भेजो।',
    ],
    how: [
      'A short note works: “Sharing where my part stands”, then the facts, with no blame in it.',
      'Chhota sa message kaafi hai: “Mera hissa yahan tak hua hai”, phir bas facts. Kisi par ilzaam nahi.',
      'छोटा सा संदेश काफ़ी है: “मेरा हिस्सा यहाँ तक हुआ है”, फिर बस तथ्य। किसी पर इल्ज़ाम नहीं।',
    ],
    why: [
      'Because people remember what they can see, and a written trail is hard to argue with.',
      'Kyunki jo saamne likha ho, wahi yaad rehta hai, aur us par behas karna mushkil hota hai.',
      'क्योंकि जो सामने लिखा हो, वही याद रहता है, और उस पर बहस करना मुश्किल होता है।',
    ],
  },
  sleep: {
    words: /\b(ne?e?i?nd|sleep|so nahi|raat bhar|insomnia)\b|नींद/i,
    feel: [
      'A night without sleep makes everything heavier. What was going round your head?',
      'Neend na aaye toh sab kuch bhaari lagta hai. Dimaag mein kya chal raha tha?',
      'नींद न आए तो सब कुछ भारी लगता है। दिमाग़ में क्या चल रहा था?',
    ],
    todo: [
      'Tonight, put the phone away an hour early and write the worry down before you lie down.',
      'Aaj raat sone se ek ghanta pehle phone rakh do, aur jo chinta hai use kaagaz par likh do.',
      'आज रात सोने से एक घंटा पहले फ़ोन रख दो, और जो चिंता है उसे काग़ज़ पर लिख दो।',
    ],
    how: [
      'Dim the lights, breathe out longer than you breathe in, and if sleep will not come, get up for a little.',
      'Roshni kam karo, saans andar se lambi bahar chhodo, aur neend na aaye toh thodi der uth jao.',
      'रोशनी कम करो, साँस अंदर से लंबी बाहर छोड़ो, और नींद न आए तो थोड़ी देर उठ जाओ।',
    ],
    why: [
      'Often it is a busy mind, a screen late at night, or tea and coffee in the evening. If it goes on, see a doctor.',
      'Aksar wajah chinta, der raat tak screen, ya shaam ki chai-coffee hoti hai. Kai din chale toh doctor ko dikhao.',
      'अक्सर वजह चिंता, देर रात तक स्क्रीन, या शाम की चाय-कॉफ़ी होती है। कई दिन चले तो डॉक्टर को दिखाओ।',
    ],
  },
  study: {
    words: /\b(exam|interview|test|result|padhai|recital|presentation)\b|परीक्षा|इंटरव्यू|पढ़ाई/i,
    feel: [
      'Waiting on something that matters is hard. Which part worries you most?',
      'Jo cheez zaroori ho, uski ghabrahat hoti hi hai. Sabse zyada dar kis hisse ka hai?',
      'जो चीज़ ज़रूरी हो, उसकी घबराहट होती ही है। सबसे ज़्यादा डर किस हिस्से का है?',
    ],
    todo: [
      'Pick the one part that scares you and practise only that for twenty minutes.',
      'Jis ek hisse se dar lagta hai, sirf usi ki bees minute practice karo.',
      'जिस एक हिस्से से डर लगता है, सिर्फ़ उसी का बीस मिनट अभ्यास करो।',
    ],
    how: [
      'Set a timer, do it once badly, then once again slowly. The second time is the useful one.',
      'Timer lagao, ek baar jaise bhi ho karo, phir dheere se dobara. Asli fayda doosri baar mein hai.',
      'टाइमर लगाओ, एक बार जैसे भी हो करो, फिर धीरे से दोबारा। असली फ़ायदा दूसरी बार में है।',
    ],
    why: [
      'Because nerves shrink once the hard part has been done a few times where nothing is at stake.',
      'Kyunki mushkil hissa kuch baar bina dabaav ke kar lo, toh ghabrahat apne aap kam hoti hai.',
      'क्योंकि मुश्किल हिस्सा कुछ बार बिना दबाव के कर लो, तो घबराहट अपने आप कम होती है।',
    ],
  },
  health: {
    words: /\b(hospital|bimar|beemar|tabiyat|sick|unwell|ill)\b|अस्पताल|बीमार|तबीयत/i,
    feel: [
      'That is a heavy worry to carry. How are they doing now?',
      'Apno ki tabiyat ki chinta bahut bhaari hoti hai. Ab haal kaisa hai?',
      'अपनों की तबीयत की चिंता बहुत भारी होती है। अब हाल कैसा है?',
    ],
    todo: [
      'Ask the doctors your questions plainly, and let someone share the waiting with you.',
      'Doctor se apne sawaal seedhe poochho, aur kisi apne ko saath rakho, akele mat jhelo.',
      'डॉक्टर से अपने सवाल सीधे पूछो, और किसी अपने को साथ रखो, अकेले मत झेलो।',
    ],
    how: [
      'Write the questions down before you go, and note what they answer.',
      'Jaane se pehle sawaal likh lo, aur jo jawab mile woh bhi note kar lo.',
      'जाने से पहले सवाल लिख लो, और जो जवाब मिले वह भी नोट कर लो।',
    ],
    why: [
      'Because worry makes it easy to forget things, and clear answers leave less to imagine.',
      'Kyunki chinta mein baatein bhool jaati hain, aur saaf jawab mile toh dar kam hota hai.',
      'क्योंकि चिंता में बातें भूल जाती हैं, और साफ़ जवाब मिले तो डर कम होता है।',
    ],
  },
  marriage: {
    words: /\b(shaadi|shadi|marriage|rishta)\b|शादी|रिश्ता/i,
    feel: [
      'Marriage is a big thing to be unsure about, and being unsure is allowed. What holds you back?',
      'Shaadi badi baat hai, confusion hona bilkul theek hai. Kis baat par atak rahe ho?',
      'शादी बड़ी बात है, उलझन होना बिल्कुल ठीक है। किस बात पर अटक रहे हो?',
    ],
    todo: [
      'Write down what you want from a life with someone, then say that much to your family. No yes before you are sure.',
      'Likho ki tum shaadi se kya chahte ho, phir wahi ghar par batao. Pakka hone se pehle haan mat bolo.',
      'लिखो कि तुम शादी से क्या चाहते हो, फिर वही घर पर बताओ। पक्का होने से पहले हाँ मत बोलो।',
    ],
    how: [
      'Choose a calm moment, begin with what you do agree on, and ask for time rather than refusing.',
      'Shaant waqt chuno, pehle woh kaho jis par sab sehmat hain, phir mana karne ke bajaye thoda time maango.',
      'शांत वक़्त चुनो, पहले वह कहो जिस पर सब सहमत हैं, फिर मना करने के बजाय थोड़ा समय माँगो।',
    ],
    why: [
      'Because it is your life for a long while, and a hurried yes is hard to take back.',
      'Kyunki zindagi tumhari hai aur lambi hai, jaldi mein boli haan wapas lena mushkil hota hai.',
      'क्योंकि ज़िंदगी तुम्हारी है और लंबी है, जल्दी में बोली हाँ वापस लेना मुश्किल होता है।',
    ],
  },
  family: {
    words:
      /\b(family|ghar ?wal\w*|mummy|papa|parents|bhai|behen|sister|brother)\b|परिवार|घर ?वाले|मम्मी|पापा|भाई|बहन/i,
    feel: [
      'It hurts more when it is family. What happened between you?',
      'Ghar ki baat dil par zyada lagti hai. Hua kya tha?',
      'घर की बात दिल पर ज़्यादा लगती है। हुआ क्या था?',
    ],
    todo: [
      'Let it cool a little, then send one gentle line that asks for nothing.',
      'Thoda thanda hone do, phir pyaar se ek chhota message bhejo, bina koi shart ke.',
      'थोड़ा ठंडा होने दो, फिर प्यार से एक छोटा संदेश भेजो, बिना कोई शर्त के।',
    ],
    how: [
      'Something like “I miss talking to you, tell me when you feel like it” is enough.',
      'Bas itna likho: “Tumse baat karne ka mann hai, jab theek lage batana.”',
      'बस इतना लिखो: “तुमसे बात करने का मन है, जब ठीक लगे बताना।”',
    ],
    why: [
      'Because a door left open is easier to walk through than an argument about who was right.',
      'Kyunki kaun sahi tha, is behas se achha hai ki baat ka darwaza khula rahe.',
      'क्योंकि कौन सही था, इस बहस से अच्छा है कि बात का दरवाज़ा खुला रहे।',
    ],
  },
  work: {
    words:
      /\b(office|boss|manager|kaam|work|job|naukri|deadline|daant)\w*|ऑफ़िस|ऑफिस|बॉस|काम|नौकरी/i,
    feel: [
      'A day like that at work stays with you. What part is bothering you most?',
      'Kaam par aisa din ho toh mann wahin atka rehta hai. Sabse zyada kya chubh raha hai?',
      'काम पर ऐसा दिन हो तो मन वहीं अटका रहता है। सबसे ज़्यादा क्या चुभ रहा है?',
    ],
    todo: [
      'Do not answer while it stings. Tomorrow, ask your manager for ten minutes and say what you need.',
      'Gusse mein jawab mat do. Kal manager se das minute maango aur saaf batao ki tumhe kya chahiye.',
      'ग़ुस्से में जवाब मत दो। कल मैनेजर से दस मिनट माँगो और साफ़ बताओ कि तुम्हें क्या चाहिए।',
    ],
    how: [
      'Start with the fact, say what it did to your work, and end with one thing you are asking for.',
      'Pehle jo hua woh batao, phir kaam par uska asar, aur aakhir mein ek saaf si maang.',
      'पहले जो हुआ वह बताओ, फिर काम पर उसका असर, और आख़िर में एक साफ़ सी माँग।',
    ],
    why: [
      'Because a calm, specific request is far more likely to be heard than a complaint.',
      'Kyunki shaant aur saaf baat shikayat se zyada suni jaati hai.',
      'क्योंकि शांत और साफ़ बात शिकायत से ज़्यादा सुनी जाती है।',
    ],
  },
  money: {
    words: /\b(paisa|paise|money|karz|loan|rent|kharch\w*|salary)\b|पैसा|पैसे|कर्ज़|किराया/i,
    feel: [
      'Money worries do not switch off easily. Is it something due soon?',
      'Paise ki chinta peechha nahi chhodti. Kya kuch jaldi chukana hai?',
      'पैसे की चिंता पीछा नहीं छोड़ती। क्या कुछ जल्दी चुकाना है?',
    ],
    todo: [
      'List what comes in and what must go out this month, and ring whoever you owe before the date.',
      'Is mahine ki aamdani aur zaroori kharch likho, aur jise dena hai usse date se pehle baat karo.',
      'इस महीने की आमदनी और ज़रूरी ख़र्च लिखो, और जिसे देना है उससे तारीख़ से पहले बात करो।',
    ],
    how: [
      'Two columns on one page are enough. Mark what cannot wait.',
      'Ek panne par do column kaafi hain. Jo ruk nahi sakta, us par nishaan lagao.',
      'एक पन्ने पर दो कॉलम काफ़ी हैं। जो रुक नहीं सकता, उस पर निशान लगाओ।',
    ],
    why: [
      'Because a number on paper is smaller than the one that keeps you awake.',
      'Kyunki kaagaz par likha hisaab dimaag wale dar se chhota nikalta hai.',
      'क्योंकि काग़ज़ पर लिखा हिसाब दिमाग़ वाले डर से छोटा निकलता है।',
    ],
  },
  friend: {
    words: /\b(friend|dost|jhagd\w*|fight|lied|jhooth|naraa?z)\w*|दोस्त|झगड़ा|झूठ|नाराज़/i,
    feel: [
      'That hurts, coming from someone close. What did they do?',
      'Kareebi se aisa ho toh zyada chubhta hai. Unhone kiya kya?',
      'क़रीबी से ऐसा हो तो ज़्यादा चुभता है। उन्होंने किया क्या?',
    ],
    todo: [
      'Tell them what it did to you, once and calmly, and then listen.',
      'Ek baar shaanti se batao ki tumhe kaisa laga, phir unki bhi suno.',
      'एक बार शांति से बताओ कि तुम्हें कैसा लगा, फिर उनकी भी सुनो।',
    ],
    how: [
      'Speak of yourself: “I felt let down when that happened”, not “you always do this”.',
      'Apni baat karo: “mujhe bura laga”, na ki “tum hamesha aise karte ho”.',
      'अपनी बात करो: “मुझे बुरा लगा”, न कि “तुम हमेशा ऐसे करते हो”।',
    ],
    why: [
      'Because blame makes people defend themselves, and a feeling is something they can answer.',
      'Kyunki ilzaam par log bachaav karne lagte hain, par ehsaas ka jawab de paate hain.',
      'क्योंकि इल्ज़ाम पर लोग बचाव करने लगते हैं, पर एहसास का जवाब दे पाते हैं।',
    ],
  },
  lonely: {
    words: /\b(akel\w*|lonely|alone|invisible)\b|no one (calls|talks)|koi (call|baat) nahi|अकेल/i,
    feel: [
      'Feeling unseen is a quiet, heavy thing. When is it worst?',
      'Akelapan andar hi andar bhaari lagta hai. Sabse zyada kab mehsoos hota hai?',
      'अकेलापन अंदर ही अंदर भारी लगता है। सबसे ज़्यादा कब महसूस होता है?',
    ],
    todo: [
      'Message one person you have missed, just to say hello. One is enough for today.',
      'Kisi ek ko, jise miss karte ho, bas hello likh do. Aaj ke liye itna kaafi hai.',
      'किसी एक को, जिसे याद करते हो, बस हैलो लिख दो। आज के लिए इतना काफ़ी है।',
    ],
    how: [
      'Keep it light: ask how their week is going, with no explaining needed.',
      'Halka rakho: bas poochho ki unka hafta kaisa ja raha hai. Safai dene ki zaroorat nahi.',
      'हल्का रखो: बस पूछो कि उनका हफ़्ता कैसा जा रहा है। सफ़ाई देने की ज़रूरत नहीं।',
    ],
    why: [
      'Because people are often glad to hear from you, and waiting to be asked makes the days longer.',
      'Kyunki aksar log sunkar khush hote hain, aur intezaar karne se din aur lambe lagte hain.',
      'क्योंकि अक्सर लोग सुनकर ख़ुश होते हैं, और इंतज़ार करने से दिन और लंबे लगते हैं।',
    ],
  },
};

const ASKS: [Kind, RegExp][] = [
  [
    'todo',
    /\b(kya (karu|karun|karoon|karoo|kare|karein)|ab kya(?=\W*$)|meri jagah|in my (place|shoes)|what (should|do|can) i do)\b|क्या करूँ|क्या करूं/i,
  ],
  [
    'how',
    /^\W*(par |but |toh |to |so |and )?(kaise( karu[mn]?)?|how( so| do i do that)?|कैसे( करूँ)?)\W*$/i,
  ],
  [
    'why',
    /^\W*(par |but |toh |haha |lol )?(kyun|kyu|kyon|why|aisa kyun|क्यों)( so| though| aisa hota hai)?\W*$|^\W*(kyun|kyu|why) (aisa|does (that|this))\b|^\W*क्यों ऐसा/i,
  ],
];

const askOf = (text: string) => ASKS.find(([, re]) => re.test(text))?.[0];
export const isFollowUp = (text: string) => !!askOf(text);

/** “Kisi kaam mein dil nahi” is about nothing holding their interest, not about a job. */
const NOTHING_APPEALS =
  /\bkisi (bhi )?kaam (mein|me) (bhi )?(mera )?(dil|man|mann) (nahi|nahin)\b|किसी (भी )?काम में (भी )?(मेरा )?(दिल|मन) नहीं/gi;
const topicOf = (text: string) => {
  const meant = text.replace(NOTHING_APPEALS, ' ');
  return Object.values(TOPICS).find((t) => t.words.test(meant));
};

const INDEX: Record<Lang, number> = { en: 0, hinglish: 1, hi: 2 };
const same = (a: string, b: string) => a.replace(/\W/g, '') === b.replace(/\W/g, '');

/** The written answer to a short follow-up; null where the message is not one. */
export function followUp(history: Chat[], me: PersonId, text: string, lang: Lang): string | null {
  const kind = askOf(text);
  if (!kind) return null;
  const said = (who: Chat['from']) => history.filter((c) => c.from === who).map((c) => c.text);
  const topic =
    topicOf(text) ??
    said('you')
      .slice(-5)
      .reverse()
      .map(topicOf)
      .find((t) => t !== undefined);
  const line = (three: Three) => inflect(three[INDEX[lang]], me);
  if (!topic) {
    if (kind === 'why') return null;
    return line([
      'About what? Tell me a little, and we can think it through.',
      'Kis baare mein? Thoda batao, phir saath sochte hain.',
      'किस बारे में? थोड़ा बताओ, फिर साथ सोचते हैं।',
    ]);
  }
  const lately = said('them').slice(-6);
  // Asked again, the next part of the answer is given rather than the same words.
  const order: Kind[] = [kind, 'how', 'todo', 'why'];
  const lines = order.map((k) => line(topic[k]));
  return lines.find((l) => !lately.some((s) => same(s, l))) ?? lines[0];
}

/** First words about a trouble, for the languages the model does not write well. */
export function feeling(history: Chat[], me: PersonId, text: string, lang: Lang): string | null {
  const topic = topicOf(text);
  if (!topic) return null;
  const line = inflect(topic.feel[INDEX[lang]], me);
  const lately = history.filter((c) => c.from === 'them').slice(-6);
  return lately.some((c) => same(c.text, line)) ? inflect(topic.todo[INDEX[lang]], me) : line;
}
