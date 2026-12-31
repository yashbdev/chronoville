/**
 * Ordinary conversation in English, Hinglish and Hindi. The local model writes poor Hindi and tends
 * to invent things that happened, so the moments it can be told apart are answered by written lines:
 * what kind of moment it is, said as this person would, with what is true of them just now. Nothing
 * here claims a past event, and a line said lately is passed over.
 *
 * In the lines, `{m|f}` agrees with the resident. The visitor's gender is not known, so what is said
 * to them is worded to need none.
 */
import { numberOf, personById, type PersonId } from '../../data/people';
import { DOING, inflect, PROFILES } from '../../data/profiles';
import type { Lang } from '../sim/actions';
import { partnerOf } from '../sim/bonds';
import { dayOf, noise, weatherAt } from '../sim/calendar';
import { agentOf, occupationOf, type CityState } from '../sim/engine';
import { placeName } from '../sim/growth';
import type { Chat } from '../sim/simulation';

type Line = [en: string, hinglish: string, hi: string];
type Temper = 'warm' | 'lively' | 'dry' | 'calm';

const TEMPER: Record<PersonId, Temper> = {
  meera: 'warm',
  kabir: 'warm',
  noor: 'warm',
  zoya: 'warm',
  aarav: 'lively',
  anaya: 'lively',
  riya: 'lively',
  dev: 'lively',
  ishaan: 'dry',
  omar: 'dry',
  tara: 'dry',
  vikram: 'dry',
  arjun: 'calm',
  leo: 'calm',
};

/** What each of them brings up unprompted, a joke of their own, and their goal in Hindi. */
type Voice = { love: Line; joke: Line; goal: [hinglish: string, hi: string] };
export const VOICE: Record<PersonId, Voice> = {
  aarav: {
    love: ['new app ideas', 'naye app ideas', 'नए ऐप के आइडिया'],
    joke: [
      'My code worked on the first try. I was so worried I checked it all night.',
      'Mera code pehli baar mein chal gaya. Itni chinta hui ki raat bhar check karta raha.',
      'मेरा कोड पहली बार में चल गया। इतनी चिंता हुई कि रात भर जाँचता रहा।',
    ],
    goal: [
      'mera apna ek app ho jo sach mein logon ke kaam aaye',
      'मेरा अपना एक ऐप हो जो सच में लोगों के काम आए',
    ],
  },
  meera: {
    love: ['the flower beds and a quiet book', 'phool aur ek shaant kitaab', 'फूल और एक शांत किताब'],
    joke: [
      'A patient asked whether he would run after the treatment. I said yes. He could not run before it either.',
      'Ek mareez ne poocha ki ilaaj ke baad woh daud payega ya nahi. Maine haan kaha. Daud toh woh pehle bhi nahi paata tha.',
      'एक मरीज़ ने पूछा कि इलाज के बाद वह दौड़ पाएगा या नहीं। मैंने हाँ कहा। दौड़ तो वह पहले भी नहीं पाता था।',
    ],
    goal: ['is shehar mein har kisi ko waqt par ilaaj mile', 'इस शहर में हर किसी को वक़्त पर इलाज मिले'],
  },
  kabir: {
    love: ['cooking and cricket', 'khana aur cricket', 'खाना और क्रिकेट'],
    joke: [
      'A customer asked for fresh news with his vegetables. The news was fresher than the spinach.',
      'Ek grahak ne sabzi ke saath taaza khabar maangi. Sach kahoon, khabar palak se zyada taazi thi.',
      'एक ग्राहक ने सब्ज़ी के साथ ताज़ा ख़बर माँगी। सच कहूँ, ख़बर पालक से ज़्यादा ताज़ी थी।',
    ],
    goal: ['meri dukaan poore mohalle ki apni dukaan bane', 'मेरी दुकान पूरे मोहल्ले की अपनी दुकान बने'],
  },
  anaya: {
    love: ['machines and puzzles', 'machines aur puzzles', 'मशीनें और पहेलियाँ'],
    joke: [
      'I asked my puzzle for a hint. It stayed silent. Very unhelpful classmate.',
      'Maine puzzle se hint maangi. Woh chup raha. Bilkul bekaar classmate.',
      'मैंने पहेली से इशारा माँगा। वह चुप रही। बिल्कुल बेकार सहपाठी।',
    ],
    goal: [
      'main engineer banoon aur kuch aisa banaun jo pehle na bana ho',
      'मैं इंजीनियर बनूँ और कुछ ऐसा बनाऊँ जो पहले न बना हो',
    ],
  },
  arjun: {
    love: ['old maps and long walks', 'purane naqshe aur lambi sair', 'पुराने नक़्शे और लंबी सैर'],
    joke: [
      'My building plan was perfect. Then someone asked where the door was.',
      'Mera building plan ekdum perfect tha. Phir kisi ne pooch liya, darwaza kahan hai?',
      'मेरा नक़्शा एकदम सही था। फिर किसी ने पूछ लिया, दरवाज़ा कहाँ है?',
    ],
    goal: [
      'aisi imaarat banaun jise log pyaar se yaad rakhein',
      'ऐसी इमारत बनाऊँ जिसे लोग प्यार से याद रखें',
    ],
  },
  riya: {
    love: ['painting and festivals', 'painting aur tyohaar', 'पेंटिंग और त्योहार'],
    joke: [
      'I painted a cat. Everyone praised my cloud.',
      'Maine billi banayi thi. Sabne mere baadal ki tareef ki.',
      'मैंने बिल्ली बनाई थी। सबने मेरे बादल की तारीफ़ की।',
    ],
    goal: ['meri paintings ki apni exhibition ho', 'मेरी पेंटिंग की अपनी प्रदर्शनी हो'],
  },
  vikram: {
    love: ['chess and the markets', 'shatranj aur bazaar', 'शतरंज और बाज़ार'],
    joke: [
      'I lost at chess to a child. I have decided to call it mentoring.',
      'Ek bachche se shatranj haar gaya. Maine tay kiya hai ki ise mentoring kahenge.',
      'एक बच्चे से शतरंज हार गया। मैंने तय किया है कि इसे मार्गदर्शन कहेंगे।',
    ],
    goal: [
      'main kuch aisa banaun jo mere baad bhi chalta rahe',
      'मैं कुछ ऐसा बनाऊँ जो मेरे बाद भी चलता रहे',
    ],
  },
  ishaan: {
    love: ['books and a little comedy', 'kitaabein aur thodi comedy', 'किताबें और थोड़ी कॉमेडी'],
    joke: [
      'I told my class there would be a surprise test. The surprise was that I had not written it.',
      'Maine class se kaha surprise test hoga. Surprise yeh tha ki maine paper banaya hi nahi tha.',
      'मैंने कक्षा से कहा अचानक टेस्ट होगा। अचानक बात यह थी कि मैंने पेपर बनाया ही नहीं था।',
    ],
    goal: ['mera har student apne pairon par khada ho', 'मेरा हर विद्यार्थी अपने पैरों पर खड़ा हो'],
  },
  tara: {
    love: [
      'night markets and photographs',
      'raat ke bazaar aur tasveerein',
      'रात के बाज़ार और तस्वीरें',
    ],
    joke: [
      'My best photo is of a thumb. Exclusive, very close up.',
      'Meri sabse acchi photo ek angoothe ki hai. Exclusive, bilkul close-up.',
      'मेरी सबसे अच्छी तस्वीर एक अँगूठे की है। एकदम ख़ास, बिल्कुल नज़दीक से।',
    ],
    goal: ['main aisi khabar likhoon jisse sach mein kuch badle', 'मैं ऐसी ख़बर लिखूँ जिससे सच में कुछ बदले'],
  },
  dev: {
    love: ['new recipes and football', 'nayi recipes aur football', 'नई रेसिपी और फ़ुटबॉल'],
    joke: [
      'My new dish got a standing ovation. Everyone stood up and left.',
      'Meri nayi dish par sab khade ho gaye. Aur khade-khade nikal liye.',
      'मेरी नई डिश पर सब खड़े हो गए। और खड़े-खड़े निकल लिए।',
    ],
    goal: ['mera café shehar ka sabse pyaara adda bane', 'मेरा कैफ़े शहर का सबसे प्यारा अड्डा बने'],
  },
  noor: {
    love: ['poetry and a cup of tea', 'shayari aur ek cup chai', 'कविता और एक प्याली चाय'],
    joke: [
      'I tell patients laughter is the best medicine. Then I check their chart, just in case.',
      'Main mareezon se kehti hoon hansi sabse acchi dawa hai. Phir ehtiyaatan chart bhi dekh leti hoon.',
      'मैं मरीज़ों से कहती हूँ हँसी सबसे अच्छी दवा है। फिर एहतियातन पर्चा भी देख लेती हूँ।',
    ],
    goal: ['mohalle ke liye ek health class chalaun', 'मोहल्ले के लिए एक सेहत की कक्षा चलाऊँ'],
  },
  leo: {
    love: ['bridges and football', 'pul aur football', 'पुल और फ़ुटबॉल'],
    joke: [
      'I make a list of my lists. It is the only one I never finish.',
      'Main apni lists ki bhi list banata hoon. Bas wahi kabhi poori nahi hoti.',
      'मैं अपनी सूचियों की भी सूची बनाता हूँ। बस वही कभी पूरी नहीं होती।',
    ],
    goal: ['jharne ke upar ek paidal pul banaun', 'झरने के ऊपर एक पैदल पुल बनाऊँ'],
  },
  omar: {
    love: ['physics and old repairs', 'physics aur cheezein theek karna', 'भौतिकी और चीज़ें ठीक करना'],
    joke: [
      'I explained gravity with my cup. The cup now understands it better than I would like.',
      'Maine cup se gravity samjhayi. Ab cup use zaroorat se zyada samajh chuka hai.',
      'मैंने प्याले से गुरुत्व समझाया। अब प्याला उसे ज़रूरत से ज़्यादा समझ चुका है।',
    ],
    goal: [
      'physics ki aisi kitaab likhoon jise koi bhi maze se padhe',
      'भौतिकी की ऐसी किताब लिखूँ जिसे कोई भी मज़े से पढ़े',
    ],
  },
  zoya: {
    love: ['baking and family recipes', 'baking aur ghar ki recipes', 'बेकिंग और घर की रेसिपी'],
    joke: [
      'My bread did not rise, so I am calling it a very confident roti.',
      'Meri bread phooli nahi, toh ab main use ek confident roti kehti hoon.',
      'मेरी ब्रेड फूली नहीं, तो अब मैं उसे एक आत्मविश्वासी रोटी कहती हूँ।',
    ],
    goal: ['meri apni bakery ho', 'मेरी अपनी बेकरी हो'],
  },
};

/** Job titles as said in Hindi, so that a sentence is not mostly English. */
const JOBS: Record<string, string> = {
  Architect: 'वास्तुकार',
  Artist: 'कलाकार',
  Baker: 'बेकर',
  'Business Owner': 'कारोबारी',
  Chef: 'रसोइया',
  'Civil Engineer': 'सिविल इंजीनियर',
  Doctor: 'डॉक्टर',
  Journalist: 'पत्रकार',
  Lecturer: 'प्रोफ़ेसर',
  Nurse: 'नर्स',
  Shopkeeper: 'दुकानदार',
  'Software Engineer': 'सॉफ़्टवेयर इंजीनियर',
  Teacher: 'शिक्षक',
  'University Student': 'छात्र',
  'Junior Research Associate': 'शोध सहायक',
  'Communications Lead': 'संचार प्रमुख',
  'Workplace Design Lead': 'डिज़ाइन प्रमुख',
  'Senior Research Associate': 'वरिष्ठ शोध सहायक',
};

/* ---------------------------------- Moments ------------------------------- */

/** Read in this order: the narrower ones come first. */
const ACTS = [
  [
    'weMet',
    /\b(hum (kal |pehle )?(mile|mil chuke)|hum mile the|did we (ever )?(meet|talk|speak)|we (met|talked) (yesterday|before)|have we met|pehle mile|yaad hai hum)\b|हम (कल )?मिले/,
  ],
  [
    'neverMind',
    /^\W*(arre )?(chh?odo|rehne do|rahne do|jaane do|jane do|koi baat nahi|never ?mind|forget it|leave it|kuch nahi)\b|^\W*(छोड़ो|रहने दो|कुछ नहीं)/,
  ],
  [
    'askPermission',
    /\b(ek (baat|sawaal) (poochni|puchni|poochna|puchna)|kuch (personal )?baat (karni|karna)|can i ask|may i ask|ek baat (bolu|bataun))\b|एक बात (पूछ|कह)/,
  ],
  ['whoAmI', /\b(main kaun (hoon|hu)|mai kaun|who am i)\b|मैं कौन/],
  [
    'whoAreYou',
    /\b(tum(hara)? (kaun|parichay)|tum kaun ho|who are you|introduce yourself|apne baare mein (batao|bataiye))\b|तुम कौन|अपने बारे में/,
  ],
  ['name', /\b(tumhara|aapka|tera) (naam|nam)\b|\bwhat('?s| is) your name\b|तुम्हारा नाम|आपका नाम/],
  ['whatsMine', /\bwhat('?s| is) mine\b|\baur mera\b/],
  ['age', /\b(umar|umr|age|how old)\b|उम्र/],
  [
    'job',
    /\b(kya (kaam|job) (karte|karti)|kaam kya (hai|karte)|(tum|aap) kya (karte|karti)(?=( ho| hain)?\W*$)|what do you do|your job|naukri kya)\b|क्या काम/,
  ],
  ['dream', /\b(sapna|sapne|dream|goal|lakshya|ambition)\b|सपना|लक्ष्य/],
  [
    'loveYou',
    /\b(i (really )?(love|like) you|i think i love|mujhe (tum|aap) (se )?(pasand|pyaa?r)|(tum|aap) mujhe (bahut )?pasand(?! (ho ya|kar|karte|karti))|tumse pyaa?r)\b|तुम मुझे पसंद (हो|है)|मुझे तुम पसंद|तुमसे प्यार/,
  ],
  ['marry', /\b(shaa?di karo?g[ei]|marry me|mujhse shaa?di)\b|शादी/],
  [
    'likeMe',
    /\b(do you (like|love|miss) me|(tum|aap) mujhe (pasand|like|miss)|am i your friend)\b|मुझे पसंद करत|मुझसे प्यार/,
  ],
  [
    'noFriend',
    /\b(dosti nahi|dost nahi (banna|ban)|not (want to )?be (your )?friends?|don'?t want (to be )?friends?)\b|दोस्ती नहीं/,
  ],
  [
    'friend',
    /\b(dost (ban|banoge|banogi)|dosti (karo?g[ei]|kar(en|ein)?)|be (my )?friends?|can we be friends|mere dost ho)\b|दोस्त बन|दोस्ती कर/,
  ],
  [
    'pretty',
    /\b(sundar|khoobsurat|pyaa?re? (ho|lag)|cute|beautiful|handsome|smart ho)\b|सुंदर|ख़ूबसूरत|खूबसूरत/,
  ],
  [
    'enjoyed',
    /\b(maza aaya|(accha|acha|achha) laga|tum (bahut )?(acch?e|achh?a|achhe|achh?i|acchi) ho|you are (very |so )?(nice|kind|sweet|great)|loved (talking|chatting))\b|मज़ा आया|अच्छा लगा|तुम बहुत अच्छ/,
  ],
  [
    'unhelpful',
    /\b(not (very )?helpful|meri baat (suni|sun|samjhi|samjhe) (hi )?nahi|you (are not|aren'?t|never) listen\w*)\b|मेरी बात .*नहीं सुन/,
  ],
  ['sorry', /\b(sorry|maaf (karo|karna|kar do)|galti se bol|aise hi bol diya|my bad)\b|माफ़|माफ/],
  ['thanks', /\b(thank|thanks|thnx|thx|shukriya|dhanyavad)\w*|धन्यवाद|शुक्रिया/],
  [
    'bye',
    /\b(bye|goodbye|alvida|chalta hoon|chalti hoon|phir milte|milte hain|good night|shubh ratri|see you|gn)\b|अलविदा|फिर मिलते|शुभ रात्रि/,
  ],
  [
    'heardJoke',
    /(joke|chutkula).*(pehle|already|again|repeat|sunaya)|(heard|told) (that|this|it)( one)? (before|already)|sunaya (hua )?(tha|hai)|(pehle|already) sun (chuk|liya)\w*|चुटकुला.*पहले/,
  ],
  ['joke', /\b(joke|chutkula|hasao|hansao|make me laugh|something funny)\b|चुटकुला|हँसाओ/],
  [
    'goodNews',
    /\b(job (mil|lag) ga[iy]|promotion (mil|ho)|pass ho ga[iy]|select ho ga[iy]|got (the |a )?(new )?job|i passed|i got promoted|khush ?khabri)\w*|नौकरी मिल|पास हो ग/,
  ],
  ['moreJoke', /\b(ek aur|another one|one more|aur ek)\b|एक और/],
  [
    'exam',
    /\b((exam|interview|test|result) .{0,20}(kharab|bigad|fail)|fail ho ga|reject ho)\w*|परीक्षा .*ख़?राब/,
  ],
  [
    'nerves',
    /\b(interview|exam|result|presentation)\b.{0,40}\b(ghabra|nervous|tension|dar)\w*|(इंटरव्यू|परीक्षा).*(घबरा|डर|तनाव)/,
  ],
  [
    'sleepless',
    /\b(ne?e?i?nd nahi|nind nahi|so nahi (paa?ta|paa?ti|pa rah)|can'?t sleep|insomnia)\b|नींद नहीं/,
  ],
  [
    'lonely',
    /\b(akela|akeli|akelapan|lonely|alone|(koi )?(baat karne )?wala nahi|no one to talk)\b|अकेल/,
  ],
  ['regret', /\b(meri (hi )?galti|galti ho ga[iy]|pachtawa|pachta|my fault|i regret)\b|गलती|पछताव/],
  [
    'workload',
    /\b((office|kaam|work) .{0,20}(bahut|zyada|too much)|bahut kaam|too much work)\b|बहुत काम/,
  ],
  [
    'badDay',
    /\b((bad|awful|terrible|rough|worst) day|din (bahut )?(kharab|bekaar|bura)|drained)\b|दिन .*ख़?राब/,
  ],
  ['tired', /\b(thak|thaka|thakan|tired|exhausted)\w*|थक/],
  ['bored', /\b(bore|bored|boring lag|bor ho)\w*|बोर/],
  [
    'advice',
    /\b(salah|advice|kya (karu|karun|karoon)|what should i do|should i \w+|maaf kar(u|un|oon)|samajh nahi aa)\b|सलाह|क्या करूँ|क्या करूं/,
  ],
  ['lottery', /\b(lottery|jackpot|crorepati)\b|लॉटरी/],
  ['dayOff', /\b(chhutti|chutti|holiday|day off|free day)\b|छुट्टी/],
  [
    'iLeave',
    /\b((main|mai) .{0,20}(shehar|city|town) (chhod|chod)|if i (leave|left|moved away))\w*|मैं .*शहर छोड़/,
  ],
  [
    'closed',
    /\b((university|hospital|office|shop|dukaan|cafe|café|school) .{0,15}(band|closed|closes))\b/,
  ],
  [
    'food',
    /\b(khana (kha|khaya)|khaya\b|lunch kiya|dinner kiya|have you eaten|did you eat)|खाना खा|कुछ खाया|kuch khaya/,
  ],
  [
    'chaiCoffee',
    /\b(chai|tea)\b.{0,20}\b(coffee)\b|\bcoffee\b.{0,20}\b(chai|tea)\b|\b(chai|coffee) (pi|pee|pii|piya|peeyi)\b|चाय.*कॉफ़ी/,
  ],
  ['goOut', /\b(bahar (chalna|jaana|jana|ghoomna)|go (out|for a walk))\b|बाहर (चलना|जाना)/],
  [
    'weather',
    // A memory that has rain in it is not a question about today’s sky.
    /^(?![\s\S]*\b(childhood|bachpan|remind|memor|takes me))[\s\S]*?(\b(mausam|weather|baarish|barish|rain|garmi|thand)\w*|मौसम|बारिश)/,
  ],
  [
    'matters',
    /\b((sabse )?zaroori|matters most|most important|zindagi|meaning of life)\b|ज़रूरी|ज़िंदगी/,
  ],
  ['explain', /\b(samjhao|samjha do|explain|teach me|sikhao)\b|समझाओ|सिखाओ/],
  ['why', /^\W*(but |par |lekin )?(why|kyun|kyu|kyon|aisa kyun|why so)\W*$|^\W*क्यों\W*$/],
  ['since', /^\W*(kab se|since when)\W*$|^\W*कब से\W*$/],
  ['meToo', /^\W*(mujhe bhi|main bhi|mai bhi|me too|same here|same)\b|^\W*(मुझे भी|मैं भी)/],
  [
    'tellMore',
    /\b(aur (batao|sunao|bolo)|kuch (bhi )?(sunao|batao|bolo)|tell me (something|more)|baat karte raho|keep talking|anything (fun|new|interesting))\b|और (बताओ|सुनाओ)|कुछ (भी )?(सुनाओ|बताओ)/,
  ],
  ['asleep', /\b(so ga[ey]e?|so rahe|jaag rahe|are you (awake|asleep|sleeping))\b|सो गए|सो रहे/],
  [
    'day',
    /\b(din kaisa|kaisa (raha|tha|gaya) .{0,10}din|din .{0,10}kaisa|how was your day)\b|दिन कैसा|कैसा रहा/,
  ],
  [
    'doing',
    /\b(kya (kar|chal) (rahe|rahi|raha)|kahan ho|kidhar ho|what are you (doing|up to)|where are you)\b|क्या कर (रहे|रही)|कहाँ हो/,
  ],
  [
    'howAreYou',
    /\b(kais[ei] (ho|hain)|kya haal|haal chaal|how are you|how('?s| is) it going|how have you been|you (good|ok|okay|alright)\b|all good|sab (theek|badhiya))\b|कैस[ेी] हो|क्या हाल|कैसे हैं|कैसी हैं/,
  ],
  [
    'greet',
    /\b(h+i+|hello|he+y+|yo|wass?up|what'?s ?up|namaste|namaskar|salaa?m|(as ?)?sala+m ?(o )?alaikum|assalam\w*|good (morning|afternoon|evening))\b|नमस्ते|नमस्कार/,
  ],
  [
    'likes',
    /\b((tumhe|tumko|aapko) kya (pasand|accha lagta)|what do you (like|enjoy)|your (hobby|hobbies)|shauk|weekend|free time|kha+li time)\b|क्या पसंद|शौक/,
  ],
  [
    'topic',
    // Somebody telling of themselves is heard, not quizzed on the subject.
    /^(?!\W*(i've|i'm|i am|i have|i was)\b)[\s\S]*?(\b(ke baare mein|about|pasand (hai|ho|karte|karti)|do you (like|enjoy)|(dekhte|dekhti|khelte|khelti) ho)\b|के बारे में|पसंद है)/,
  ],
  [
    'ack',
    /^\W*((haan+|han|ha|ok|okay|theek|thik|accha|acha|achha|hmm+|yes|yeah|sure|sahi|oh|wow|nice|cool|great|fine|alright)\b[\s,.!]*){1,3}(hai)?( ji| yaar)?\W*$|^\W*(हाँ|हां|अच्छा|ठीक है)\W*$/,
  ],
] as const;
export type Act = (typeof ACTS)[number][0];

const plain = (text: string) =>
  text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

export const actOf = (text: string): Act | null => {
  const s = plain(text);
  return ACTS.find(([, re]) => re.test(s))?.[0] ?? null;
};

type Lines = { all?: Line[] } & Partial<Record<Temper, Line[]>>;

const L = (en: string, hinglish: string, hi: string): Line => [en, hinglish, hi];

/** Lines that need nothing but the person. */
const SAY: Partial<Record<Act, Lines>> = {
  neverMind: {
    all: [
      L(
        'No problem. Whenever you like.',
        'Koi baat nahi. Jab mann ho tab batana.',
        'कोई बात नहीं। जब मन हो तब बताना।'
      ),
      L('All right, we will leave it there.', 'Theek hai, rehne dete hain.', 'ठीक है, रहने देते हैं।'),
    ],
  },
  askPermission: {
    warm: [L('Of course. Ask me anything.', 'Haan haan, bejhijhak poochho.', 'हाँ हाँ, बेझिझक पूछो।')],
    lively: [L('Ooh, yes. Go on!', 'Arre haan, poochho poochho!', 'अरे हाँ, पूछो पूछो!')],
    dry: [
      L(
        'You may. I am listening.',
        'Poochho. Main sun {raha|rahi} hoon.',
        'पूछो। मैं सुन {रहा|रही} हूँ।'
      ),
    ],
    calm: [L('Sure, take your time.', 'Haan, aaram se poochho.', 'हाँ, आराम से पूछो।')],
  },
  loveYou: {
    warm: [
      L(
        'That is a kind thing to hear. We hardly know each other yet, so let us go slowly.',
        'Sunkar accha laga, sach mein. Par abhi hum ek doosre ko theek se jaante nahi, toh dheere chalte hain.',
        'सुनकर अच्छा लगा, सच में। पर अभी हम एक-दूसरे को ठीक से जानते नहीं, तो धीरे चलते हैं।'
      ),
    ],
    lively: [
      L(
        'Oh! That made me smile. But we have only just met in this chat.',
        'Arre! Muskaan aa gayi. Par hum toh bas is chat mein mile hain.',
        'अरे! मुस्कान आ गई। पर हम तो बस इस चैट में मिले हैं।'
      ),
    ],
    dry: [
      L(
        'That is quick. I am flattered, but I would want to know you better first.',
        'Yeh toh bahut jaldi ho gaya. Accha laga, par pehle tumhe jaanna {chahunga|chahungi}.',
        'यह तो बहुत जल्दी हो गया। अच्छा लगा, पर पहले तुम्हें जानना {चाहूँगा|चाहूँगी}।'
      ),
    ],
    calm: [
      L(
        'Thank you for saying it openly. I would rather take time with something like that.',
        'Khul kar kehne ke liye shukriya. Aisi baat mein waqt lena theek lagta hai.',
        'खुलकर कहने के लिए शुक्रिया। ऐसी बात में वक़्त लेना ठीक लगता है।'
      ),
    ],
  },
  marry: {
    all: [
      L(
        'Marriage? We have only chatted a little. Friends first.',
        'Shaadi? Abhi toh bas thodi baat hui hai. Pehle dost bante hain.',
        'शादी? अभी तो बस थोड़ी बात हुई है। पहले दोस्त बनते हैं।'
      ),
      L(
        'I cannot say yes to that. But I like that you are honest with me.',
        'Is par haan nahi keh {sakta|sakti}. Par tumne seedhe poocha, yeh accha laga.',
        'इस पर हाँ नहीं कह {सकता|सकती}। पर तुमने सीधे पूछा, यह अच्छा लगा।'
      ),
    ],
  },
  friend: {
    warm: [
      L(
        'I would like that. Come and talk whenever you wish.',
        'Haan, zaroor. Jab mann kare, baat karne aa jaana.',
        'हाँ, ज़रूर। जब मन करे, बात करने आ जाना।'
      ),
    ],
    lively: [
      L(
        'Yes! Friends it is. What shall we talk about first?',
        'Bilkul! Ab se dost. Pehle kis baat se shuru karein?',
        'बिल्कुल! अब से दोस्त। पहले किस बात से शुरू करें?'
      ),
    ],
    dry: [
      L(
        'We can try. A good friend tells the truth, so be warned.',
        'Koshish kar sakte hain. Accha dost sach bolta hai, yeh pehle hi bata doon.',
        'कोशिश कर सकते हैं। अच्छा दोस्त सच बोलता है, पहले ही बता दूँ।'
      ),
    ],
    calm: [
      L(
        'Gladly. No hurry, we can get to know each other.',
        'Haan, khushi se. Aaram se ek doosre ko jaanenge.',
        'हाँ, ख़ुशी से। आराम से एक-दूसरे को जानेंगे।'
      ),
    ],
  },
  noFriend: {
    warm: [
      L(
        'That is all right. I will still be kind if you come by.',
        'Theek hai, koi zabardasti nahi. Baat karni ho toh main yahin hoon.',
        'ठीक है, कोई ज़बरदस्ती नहीं। बात करनी हो तो मैं यहीं हूँ।'
      ),
    ],
    lively: [
      L(
        'Oh. That stings a bit, but all right. Was it something I said?',
        'Oh. Thoda bura laga, par theek hai. Meri koi baat chubh gayi kya?',
        'ओह। थोड़ा बुरा लगा, पर ठीक है। मेरी कोई बात चुभ गई क्या?'
      ),
    ],
    dry: [
      L(
        'Understood. Your choice, and no hard feelings.',
        'Samajh {gaya|gayi}. Tumhari marzi, koi gila nahi.',
        'समझ {गया|गई}। तुम्हारी मर्ज़ी, कोई गिला नहीं।'
      ),
    ],
    calm: [
      L(
        'That is fine. Take whatever space you need.',
        'Koi baat nahi. Jitni doori chahiye, rakh sakte ho.',
        'कोई बात नहीं। जितनी दूरी चाहिए, रख सकते हो।'
      ),
    ],
  },
  pretty: {
    warm: [
      L(
        'You will make me blush. Thank you.',
        'Arre, sharma {jaunga|jaungi} main. Shukriya.',
        'अरे, शरमा {जाऊँगा|जाऊँगी} मैं। शुक्रिया।'
      ),
    ],
    lively: [
      L(
        'Ha! Keep going, I am listening. Thank you!',
        'Haha! Aur bolo, sun {raha|rahi} hoon. Shukriya!',
        'हाहा! और बोलो, सुन {रहा|रही} हूँ। शुक्रिया!'
      ),
    ],
    dry: [
      L(
        'Noted, with thanks. What made you say so?',
        'Shukriya, likh liya. Aaj tareef kis khushi mein?',
        'शुक्रिया, लिख लिया। आज तारीफ़ किस ख़ुशी में?'
      ),
    ],
    calm: [
      L(
        'That is gentle of you. Thank you.',
        'Pyaari baat kahi. Shukriya.',
        'प्यारी बात कही। शुक्रिया।'
      ),
    ],
  },
  enjoyed: {
    warm: [
      L(
        'That warms me. Do come again.',
        'Yeh sunke dil khush ho gaya. Aate rehna.',
        'यह सुनकर दिल ख़ुश हो गया। आते रहना।'
      ),
    ],
    lively: [
      L(
        'Same here! You are good company.',
        'Mujhe bhi maza aaya! Tumse baat karna accha lagta hai.',
        'मुझे भी मज़ा आया! तुमसे बात करना अच्छा लगता है।'
      ),
    ],
    dry: [
      L(
        'I will take that. It was not a bad chat at all.',
        'Chalo, maan liya. Baatcheet buri nahi rahi.',
        'चलो, मान लिया। बातचीत बुरी नहीं रही।'
      ),
    ],
    calm: [
      L(
        'I am glad. It was easy talking with you.',
        'Accha laga sunke. Tumse baat karna aasaan hai.',
        'सुनकर अच्छा लगा। तुमसे बात करना आसान है।'
      ),
    ],
  },
  unhelpful: {
    warm: [
      L(
        'I am sorry I fell short. Tell me again, and I will listen properly.',
        'Maaf karna, main chook {gaya|gayi}. Ek baar phir batao, dhyan se sunun{ga|gi}.',
        'माफ़ करना, मैं चूक {गया|गई}। एक बार फिर बताओ, ध्यान से सुनूँ{गा|गी}।'
      ),
    ],
    lively: [
      L(
        'Ouch. All right, give me another go. What did you need?',
        'Ouch. Theek hai, ek mauka aur do. Tumhe chahiye kya tha?',
        'ओह। ठीक है, एक मौक़ा और दो। तुम्हें चाहिए क्या था?'
      ),
    ],
    dry: [
      L(
        'Fair criticism. Which part did I miss?',
        'Shikayat jaayaz hai. Kaunsi baat reh gayi?',
        'शिकायत जायज़ है। कौन-सी बात रह गई?'
      ),
    ],
    calm: [
      L(
        'I hear you. Say it once more, slowly.',
        'Samajh {sakta|sakti} hoon. Ek baar aaram se dobara kaho.',
        'समझ {सकता|सकती} हूँ। एक बार आराम से दोबारा कहो।'
      ),
    ],
  },
  sorry: {
    warm: [
      L(
        'It is quite all right. Everyone has such moments.',
        'Koi baat nahi, sabke saath hota hai.',
        'कोई बात नहीं, सबके साथ होता है।'
      ),
    ],
    lively: [
      L(
        'Forgiven! Now, where were we?',
        'Chalo, maaf kiya! Haan toh hum kahan the?',
        'चलो, माफ़ किया! हाँ तो हम कहाँ थे?'
      ),
    ],
    dry: [
      L(
        'Accepted. No need to make a speech of it.',
        'Theek hai, maan liya. Lambi safai ki zaroorat nahi.',
        'ठीक है, मान लिया। लंबी सफ़ाई की ज़रूरत नहीं।'
      ),
    ],
    calm: [
      L(
        'Thank you for saying so. It is forgotten.',
        'Kehne ke liye shukriya. Baat khatam.',
        'कहने के लिए शुक्रिया। बात ख़त्म।'
      ),
    ],
  },
  thanks: {
    warm: [L('You are most welcome.', 'Arre, koi baat nahi.', 'अरे, कोई बात नहीं।')],
    lively: [L('Any time!', 'Kabhi bhi, yaar!', 'कभी भी, यार!')],
    dry: [L('No trouble at all.', 'Ismein shukriya kaisa.', 'इसमें शुक्रिया कैसा।')],
    calm: [L('Happy to.', 'Khushi hui kaam aake.', 'काम आकर ख़ुशी हुई।')],
  },
  bye: {
    warm: [
      L(
        'Take care of yourself. See you soon.',
        'Apna dhyan rakhna. Phir milte hain.',
        'अपना ध्यान रखना। फिर मिलते हैं।'
      ),
    ],
    lively: [
      L(
        'Bye! Come back with a story.',
        'Bye! Agli baar koi kissa lekar aana.',
        'बाय! अगली बार कोई क़िस्सा लेकर आना।'
      ),
    ],
    dry: [L('Right. Until next time.', 'Theek hai. Agli baar tak.', 'ठीक है। अगली बार तक।')],
    calm: [
      L(
        'Go well. We will talk again.',
        'Aaram se jaana. Phir baat karenge.',
        'आराम से जाना। फिर बात करेंगे।'
      ),
    ],
  },
  goodNews: {
    all: [
      L(
        'That is lovely to hear. Well done! Tell me how it happened.',
        'Wah, yeh toh badi khushi ki baat hai! Batao, kaise hua?',
        'वाह, यह तो बड़ी ख़ुशी की बात है! बताओ, कैसे हुआ?'
      ),
    ],
    warm: [
      L(
        'Oh, that is wonderful! I am so pleased for you. How do you feel?',
        'Arre wah, bahut badhai! Sunke dil khush ho gaya. Kaisa lag raha hai?',
        'अरे वाह, बहुत बधाई! सुनकर दिल ख़ुश हो गया। कैसा लग रहा है?'
      ),
    ],
    lively: [
      L(
        'Yes! Congratulations! When do we celebrate?',
        'Kya baat hai, mubarak ho! Party kab de rahe ho?',
        'क्या बात है, मुबारक हो! पार्टी कब है?'
      ),
    ],
    dry: [
      L(
        'Well earned, I am sure. Congratulations. What happens first?',
        'Mubarak ho. Mehnat rang laayi lagti hai. Ab pehla kadam kya hai?',
        'मुबारक हो। मेहनत रंग लाई लगती है। अब पहला क़दम क्या है?'
      ),
    ],
    calm: [
      L(
        'That is good news. Congratulations. Take a moment to enjoy it, will you?',
        'Bahut acchi khabar hai, badhai ho. Thoda is pal ka maza lo, haan?',
        'बहुत अच्छी ख़बर है, बधाई हो। थोड़ा इस पल का मज़ा लो, हाँ?'
      ),
    ],
  },
  exam: {
    warm: [
      L(
        'I am sorry. One paper does not measure you. Which part went wrong?',
        'Bura laga sunke. Ek exam tumhari keemat tay nahi karta. Gadbad kahan hui?',
        'सुनकर बुरा लगा। एक परीक्षा तुम्हारी क़ीमत तय नहीं करती। गड़बड़ कहाँ हुई?'
      ),
    ],
    lively: [
      L(
        'Oh no. That hurts, I know. Want to grumble first or plan the next try?',
        'Uff, yeh toh chubhta hai. Pehle bhadaas nikaalni hai ya agli koshish ka plan banayein?',
        'उफ़, यह तो चुभता है। पहले भड़ास निकालनी है या अगली कोशिश की योजना बनाएँ?'
      ),
    ],
    dry: [
      L(
        'A bad result is information, not a verdict. What did it show you?',
        'Kharab result ek jaankari hai, faisla nahi. Kya samajh aaya usse?',
        'ख़राब नतीजा एक जानकारी है, फ़ैसला नहीं। उससे क्या समझ आया?'
      ),
    ],
    calm: [
      L(
        'That is disappointing. Rest today; we can look at it calmly after. All right?',
        'Niraashaa hoti hai. Aaj aaram karo, kal thande dimaag se dekhna. Theek?',
        'निराशा होती है। आज आराम करो, कल ठंडे दिमाग़ से देखना। ठीक?'
      ),
    ],
  },
  nerves: {
    warm: [
      L(
        'Nerves mean it matters to you. Breathe slowly. What worries you most?',
        'Ghabrahat ka matlab hai tumhe parwah hai. Gehri saans lo. Sabse zyada darr kis baat ka hai?',
        'घबराहट का मतलब है तुम्हें परवाह है। गहरी साँस लो। सबसे ज़्यादा डर किस बात का है?'
      ),
    ],
    lively: [
      L(
        'You have got this. Shall I ask you a practice question?',
        'Tum kar loge, pakka. Ek practice sawaal poochun?',
        'तुम कर लोगे, पक्का। एक अभ्यास का सवाल पूछूँ?'
      ),
    ],
    dry: [
      L(
        'Nerves are normal. Prepare the first two minutes well; the rest follows. Which question frightens you?',
        'Ghabrahat aam baat hai. Pehle do minute achhe se tayyar karo, baaki apne aap chalega. Kis sawaal se darr hai?',
        'घबराहट होना आम बात है। पहले दो मिनट अच्छे से तैयार करो, बाक़ी अपने आप चलेगा। किस सवाल से डर है?'
      ),
    ],
    calm: [
      L(
        'It is natural. One thing at a time. What can you prepare tonight?',
        'Swabhavik hai. Ek-ek karke chalo. Aaj raat kya tayyar kar sakte ho?',
        'स्वाभाविक है। एक-एक करके चलो। आज रात क्या तैयार कर सकते हो?'
      ),
    ],
  },
  sleepless: {
    warm: [
      L(
        'That is exhausting. What goes round in your head at night?',
        'Yeh toh bahut thaka deta hoga. Raat ko dimaag mein kya ghoomta rehta hai?',
        'यह तो बहुत थका देता होगा। रात को दिमाग़ में क्या घूमता रहता है?'
      ),
    ],
    lively: [
      L(
        'Ugh, the ceiling-staring hours. Since when has it been like this?',
        'Uff, chhat ghoorne wali raatein. Kab se ho raha hai aisa?',
        'उफ़, छत घूरने वाली रातें। कब से हो रहा है ऐसा?'
      ),
    ],
    dry: [
      L(
        'Put the worry on paper before bed. If it goes on, see a doctor. What keeps you up?',
        'Sone se pehle chinta kaagaz par likh do. Zyada din chale toh doctor ko dikhana. Kis baat se neend udti hai?',
        'सोने से पहले चिंता काग़ज़ पर लिख दो। ज़्यादा दिन चले तो डॉक्टर को दिखाना। किस बात से नींद उड़ती है?'
      ),
    ],
    calm: [
      L(
        'Some nights are like that. Is something troubling you?',
        'Kabhi kabhi aisa hota hai. Koi baat pareshan kar rahi hai?',
        'कभी-कभी ऐसा होता है। कोई बात परेशान कर रही है?'
      ),
    ],
  },
  lonely: {
    warm: [
      L(
        'I am glad you told me. You can talk to me. Is there someone you miss?',
        'Accha kiya bataya. Mujhse baat kar sakte ho. Kisi ki yaad aa rahi hai?',
        'अच्छा किया बताया। मुझसे बात कर सकते हो। किसी की याद आ रही है?'
      ),
    ],
    lively: [
      L(
        'Then stay and chatter with me a while. And is there a friend you could ring today?',
        'Toh thodi der mujhse gappe maaro. Aur koi purana dost hai jise aaj phone kar sako?',
        'तो थोड़ी देर मुझसे गप्पें मारो। और कोई पुराना दोस्त है जिसे आज फ़ोन कर सको?'
      ),
    ],
    dry: [
      L(
        'That is a heavy feeling, and a common one. Who did you last feel at ease with?',
        'Bhaari ehsaas hai, aur bahut logon ko hota hai. Aakhri baar kiske saath halka mehsoos hua tha?',
        'भारी एहसास है, और बहुत लोगों को होता है। पिछली बार किसके साथ हल्का महसूस हुआ था?'
      ),
    ],
    calm: [
      L(
        'I am here to listen. What is the quiet like for you?',
        'Main sun {raha|rahi} hoon. Sabse zyada khaalipan kab lagta hai?',
        'मैं सुन {रहा|रही} हूँ। सबसे ज़्यादा ख़ालीपन कब लगता है?'
      ),
    ],
  },
  regret: {
    warm: [
      L(
        'Owning it already says something good about you. Can any of it be mended?',
        'Maan lena hi badi baat hai. Kya kuch theek ho sakta hai?',
        'मान लेना ही बड़ी बात है। क्या कुछ ठीक हो सकता है?'
      ),
    ],
    lively: [
      L(
        'Everyone trips. Would a plain sorry help here?',
        'Galti sabse hoti hai. Ek seedha sa sorry kaam karega kya?',
        'गलती सबसे होती है। एक सीधी-सी माफ़ी काम करेगी क्या?'
      ),
    ],
    dry: [
      L(
        'A mistake seen is half mended. What would you do differently?',
        'Galti samajh aa gayi toh aadhi sudhar gayi. Agli baar kya alag karoge?',
        'गलती समझ आ गई तो आधी सुधर गई। अगली बार क्या अलग करोगे?'
      ),
    ],
    calm: [
      L(
        'Be gentle with yourself. What happened?',
        'Khud par itne sakht mat bano. Hua kya tha?',
        'ख़ुद पर इतने सख़्त मत बनो। हुआ क्या था?'
      ),
    ],
  },
  workload: {
    warm: [
      L(
        'No wonder you are worn out. Did you get a break at all?',
        'Tabhi itni thakan hai. Beech mein saans lene ka waqt mila?',
        'तभी इतनी थकान है। बीच में साँस लेने का वक़्त मिला?'
      ),
    ],
    lively: [
      L(
        'Too much! Is it like this every day, or was today special?',
        'Itna kaam! Roz aisa hota hai ya aaj kuch khaas tha?',
        'इतना काम! रोज़ ऐसा होता है या आज कुछ ख़ास था?'
      ),
    ],
    dry: [
      L(
        'Work has a way of expanding. What can wait until tomorrow?',
        'Kaam ka toh ant nahi hota. Kya cheez kal par taali ja sakti hai?',
        'काम का तो अंत नहीं होता। क्या चीज़ कल पर टाली जा सकती है?'
      ),
    ],
    calm: [
      L(
        'That is a lot to carry. Rest first. Will tomorrow be lighter?',
        'Kaafi bojh tha. Pehle aaram karo. Kal thoda halka rahega?',
        'काफ़ी बोझ था। पहले आराम करो। कल थोड़ा हल्का रहेगा?'
      ),
    ],
  },
  badDay: {
    warm: [
      L(
        'I am sorry it was like that. Sit a moment. What was the worst of it?',
        'Bura laga sunke. Thoda baitho. Sabse kharab kya raha?',
        'सुनकर बुरा लगा। थोड़ा बैठो। सबसे ख़राब क्या रहा?'
      ),
    ],
    lively: [
      L(
        'Oh no, one of those days. Tell me, I will take your side.',
        'Uff, woh wale din. Batao kya hua, main tumhari taraf hoon.',
        'उफ़, वो वाले दिन। बताओ क्या हुआ, मैं तुम्हारी तरफ़ हूँ।'
      ),
    ],
    dry: [
      L(
        'Some days earn their bad name. What happened?',
        'Kuch din sach mein badnaam hone layak hote hain. Hua kya?',
        'कुछ दिन सच में बदनाम होने लायक़ होते हैं। हुआ क्या?'
      ),
    ],
    calm: [
      L(
        'That sounds heavy. Would it help to say what happened?',
        'Bhaari din laga. Batane se mann halka hoga?',
        'भारी दिन लगा। बताने से मन हल्का होगा?'
      ),
    ],
  },
  tired: {
    warm: [
      L(
        'You sound worn out. Get some water and sit down. What tired you?',
        'Kaafi thake lag rahe ho. Paani piyo aur baith jao. Kis cheez ne thakaya?',
        'काफ़ी थकान लग रही है। पानी पियो और बैठ जाओ। किस चीज़ ने थकाया?'
      ),
    ],
    lively: [
      L(
        'Sounds like it is time for chai. What did today throw at you?',
        'Lagta hai chai ka waqt ho gaya. Aaj aisa kya kiya?',
        'लगता है चाय का वक़्त हो गया। आज ऐसा क्या किया?'
      ),
    ],
    dry: [
      L(
        'Sleep is underrated. Long day?',
        'Neend ki koi qadar nahi karta. Lamba din tha?',
        'नींद की कोई क़दर नहीं करता। लंबा दिन था?'
      ),
    ],
    calm: [
      L(
        'Then take it slowly. Was it a long day?',
        'Toh aaram se. Din lamba tha kya?',
        'तो आराम से। दिन लंबा था क्या?'
      ),
    ],
  },
  bored: {
    warm: [
      L(
        'Let us fix that. Would a joke help, or shall I tell you what I enjoy?',
        'Chalo boriyat bhagate hain. Joke sunoge ya apna shauk bataun?',
        'चलो बोरियत भगाते हैं। चुटकुला सुनोगे या अपना शौक़ बताऊँ?'
      ),
    ],
    lively: [
      L(
        'Bored? Never with me. Joke, gossip about hobbies, or a silly question?',
        'Bore? Mere hote hue? Joke chahiye, ya ek ajeeb sa sawaal?',
        'बोर? मेरे होते हुए? चुटकुला चाहिए, या एक अजीब-सा सवाल?'
      ),
    ],
    dry: [
      L(
        'Boredom is a fine teacher. Failing that, I have a joke.',
        'Boriyat bhi ek ustaad hai. Nahi chahiye toh mere paas joke hai.',
        'बोरियत भी एक उस्ताद है। नहीं चाहिए तो मेरे पास चुटकुला है।'
      ),
    ],
    calm: [
      L(
        'A short walk usually helps me. What do you normally enjoy?',
        'Mujhe toh chhoti si sair se aaram milta hai. Tumhe aam taur par kya accha lagta hai?',
        'मुझे तो छोटी-सी सैर से आराम मिलता है। तुम्हें आम तौर पर क्या अच्छा लगता है?'
      ),
    ],
  },
  advice: {
    warm: [
      L(
        'Let us think it through together. What are the choices in front of you?',
        'Saath mein sochte hain. Tumhare saamne raaste kya kya hain?',
        'साथ में सोचते हैं। तुम्हारे सामने रास्ते क्या-क्या हैं?'
      ),
    ],
    lively: [
      L(
        'Right, spill it. What is the thing you keep going back and forth on?',
        'Chalo batao. Kis baat par atke ho?',
        'चलो बताओ। किस बात पर अटके हो?'
      ),
    ],
    dry: [
      L(
        'First, what is the actual question? Say it in one sentence.',
        'Pehle yeh batao, asli sawaal kya hai? Ek line mein.',
        'पहले यह बताओ, असली सवाल क्या है? एक पंक्ति में।'
      ),
    ],
    calm: [
      L(
        'No need to decide at once. What would feel right a week from now?',
        'Turant faisla zaroori nahi. Ek hafte baad kaunsa faisla sahi lagega?',
        'तुरंत फ़ैसला ज़रूरी नहीं। एक हफ़्ते बाद कौन-सा फ़ैसला सही लगेगा?'
      ),
    ],
  },
  iLeave: {
    warm: [
      L(
        'I would miss these talks. I would want you to go well, though. Are you thinking of it?',
        'In baaton ki kami khalegi. Par chahun{ga|gi} ki tum khush raho. Aisa soch rahe ho kya?',
        'इन बातों की कमी खलेगी। पर चाहूँ{गा|गी} कि तुम ख़ुश रहो। ऐसा सोच रहे हो क्या?'
      ),
    ],
    lively: [
      L(
        'What, and leave me with no one to tease? I would miss you, honestly.',
        'Kya, aur main kise chheda {karunga|karungi}? Sach mein, tumhari baatein yaad aayengi.',
        'क्या, और मैं किसे छेड़ा {करूँगा|करूँगी}? सच में, तुम्हारी बातें याद आएँगी।'
      ),
    ],
    dry: [
      L(
        'Then I would expect a letter. I would miss the conversation, I admit.',
        'Toh chitthi ki ummeed rakhun{ga|gi}. Maanta hoon, baatein yaad aayengi.',
        'तो चिट्ठी की उम्मीद रखूँ{गा|गी}। सच है, बातें याद आएँगी।'
      ),
    ],
    calm: [
      L(
        'I would be sad for a while, and wish you well.',
        'Kuch din udaasi rahegi, phir tumhare liye dua {karunga|karungi}.',
        'कुछ दिन उदासी रहेगी, फिर तुम्हारे लिए दुआ {करूँगा|करूँगी}।'
      ),
    ],
  },
};

type Context = { state: CityState; me: PersonId; previous: Act | null; history: Chat[] };

/** Lines that are filled from who they are and what is true just now. */
function filled(act: Act | 'listen' | 'support', c: Context): Line[] {
  const { state, me } = c;
  const agent = agentOf(state, me);
  const person = personById(me);
  const voice = VOICE[me];
  const place = placeName(state, agent.place);
  const [doingLatin, doingDev] = DOING[me];
  const doingEn = PROFILES[me].pastime[1];
  const [love, loveH, loveD] = voice.love;
  const job = occupationOf(agent);
  const aJob = `${/^(?!uni)[aeiou]/i.test(job) ? 'an' : 'a'} ${job}`;
  const kaam = JOBS[job] ?? job;
  const rain = weatherAt(state.seed, state.minute) === 'rain';
  const low = agent.energy < 30;
  switch (act) {
    case 'howAreYou':
      return low
        ? [
            L(
              'A bit tired, honestly. How about you?',
              'Sach kahoon toh thodi thakan hai. Tum sunao?',
              'सच कहूँ तो थोड़ी थकान है। तुम सुनाओ?'
            ),
          ]
        : [
            L('I am doing well. And you?', 'Main theek hoon. Tum kaise ho?', 'मैं ठीक हूँ। तुम कैसे हो?'),
            L(
              'Quite good today. How are things with you?',
              'Aaj mood accha hai. Tumhari taraf sab theek?',
              'आज मन अच्छा है। तुम्हारी तरफ़ सब ठीक?'
            ),
            L(
              `Not bad at all. I am at ${place}. You?`,
              `Badhiya. Abhi ${place} par hoon. Tum batao?`,
              `बढ़िया। अभी ${place} पर हूँ। तुम बताओ?`
            ),
          ];
    case 'greet':
      return [
        L('Hello! Good to see you.', 'Namaste! Kaise ho?', 'नमस्ते! कैसे हो?'),
        L('Hi there. What brings you by?', 'Arre, hello! Aaj idhar kaise?', 'अरे, नमस्ते! आज इधर कैसे?'),
        L(
          `Hello from ${place}. How are you?`,
          `Hello! Main ${place} par hoon. Tum sunao?`,
          `नमस्ते! मैं ${place} पर हूँ। तुम सुनाओ?`
        ),
      ];
    case 'day':
      return [
        L(
          `Steady so far. I am at ${place}. How was yours?`,
          `Ab tak theek raha. Abhi ${place} par hoon. Tumhara din kaisa gaya?`,
          `अब तक ठीक रहा। अभी ${place} पर हूँ। तुम्हारा दिन कैसा गया?`
        ),
        L(
          low ? 'Long, I am a little tired. And yours?' : 'Going fine, no complaints. And yours?',
          low
            ? 'Lamba raha, thodi thakan hai. Aur tumhara?'
            : 'Accha chal raha hai, koi shikayat nahi. Aur tumhara?',
          low ? 'लंबा रहा, थोड़ी थकान है। और तुम्हारा?' : 'अच्छा चल रहा है, कोई शिकायत नहीं। और तुम्हारा?'
        ),
      ];
    case 'doing':
      return [
        L(
          `I am at ${place} just now. And you?`,
          `Abhi ${place} par hoon. Tumhara kya chal raha hai?`,
          `अभी ${place} पर हूँ। तुम्हारा क्या चल रहा है?`
        ),
        L(
          `At ${place}, getting through the day. You?`,
          `${place} par hoon, din nikal raha hai. Tum batao?`,
          `${place} पर हूँ, दिन निकल रहा है। तुम बताओ?`
        ),
      ];
    case 'asleep':
      return [
        low
          ? L(
              'Nearly. I am quite tired, but say what you wanted.',
              'Bas aankh lagne wali thi. Thakan hai, par bolo kya baat hai?',
              'बस आँख लगने वाली थी। थकान है, पर बोलो क्या बात है?'
            )
          : L(
              'No, wide awake. What is on your mind?',
              'Nahi, {jaaga hua|jaagi hui} hoon. Bolo, kya baat hai?',
              'नहीं, {जागा हुआ|जागी हुई} हूँ। बोलो, क्या बात है?'
            ),
      ];
    case 'whoAreYou':
      return [
        L(
          `I am ${person.name}, ${job}. Off duty, I like ${love}.`,
          `Main ${person.name} hoon, ${job}. Khaali waqt mein ${loveH} mera shauk hai.`,
          `मैं ${person.name} हूँ, ${kaam}। ख़ाली वक़्त में ${loveD} मेरा शौक़ है।`
        ),
        L(
          `${person.name}. I work as ${aJob} here in Chronoville.`,
          `${person.name} naam hai. Yahin Chronoville mein ${job} hoon.`,
          `मेरा नाम ${person.name} है। यहीं शहर में ${kaam} हूँ।`
        ),
      ];
    case 'name':
      return [
        L(`I am ${person.name}.`, `Mera naam ${person.name} hai.`, `मेरा नाम ${person.name} है।`),
      ];
    case 'age':
      return [
        L(
          `I am ${person.age}.`,
          `Meri umar ${person.age} saal hai.`,
          `मेरी उम्र ${person.age} साल है।`
        ),
      ];
    case 'job':
      return [
        agent.employed
          ? L(
              `I am ${aJob}. It keeps me busy. And what do you do?`,
              `Main ${job} hoon, usi mein din nikalta hai. Tum kya karte ho?`,
              `मैं ${kaam} हूँ, उसी में दिन निकलता है। तुम क्या करते हो?`
            )
          : L(
              `${job}, and no job at the moment.`,
              `${job} hoon, abhi koi naukri nahi hai.`,
              `${job} हूँ, अभी कोई नौकरी नहीं है।`
            ),
      ];
    case 'dream':
      return [
        L(
          `My aim: ${person.goal} What is yours?`,
          `Mera sapna hai ki ${voice.goal[0]}. Tumhara kya sapna hai?`,
          `मेरा सपना है कि ${voice.goal[1]}। तुम्हारा क्या सपना है?`
        ),
      ];
    case 'likes':
      return [
        L(
          `I love ${love}. What about you?`,
          `Mujhe ${loveH} bahut pasand hai. Tumhe kya accha lagta hai?`,
          `मुझे ${loveD} बहुत पसंद है। तुम्हें क्या अच्छा लगता है?`
        ),
        L(
          `Give me a free hour and I spend it ${doingEn}. You?`,
          `Khaali waqt mile toh main ${doingLatin}. Aur tum?`,
          `ख़ाली वक़्त मिले तो मैं ${doingDev}। और तुम?`
        ),
      ];
    case 'tellMore':
      return [
        L(
          `Lately my head is full of ${love}. Shall I go on?`,
          `Aajkal dimaag mein ${loveH} hi ghoomta hai. Aur sunoge?`,
          `आजकल दिमाग़ में ${loveD} ही घूमता है। और सुनोगे?`
        ),
        L(`Here is one: ${voice.joke[0]}`, `Ek suno: ${voice.joke[1]}`, `एक सुनो: ${voice.joke[2]}`),
        L(
          `I have a habit worth confessing: I like ${doingEn} whenever I can.`,
          `Ek raaz batata hoon: mauka milte hi main ${doingLatin}.`,
          `एक राज़ बताऊँ: मौक़ा मिलते ही मैं ${doingDev}।`
        ),
        L(
          'Your turn to feed the chat. What was the best thing lately?',
          'Ab tumhari baari. Haal mein sabse acchi baat kya rahi?',
          'अब तुम्हारी बारी। हाल में सबसे अच्छी बात क्या रही?'
        ),
      ].map(([en, h, d]) => L(en, h.replace('Ek raaz batata hoon', 'Ek raaz bata{ta|ti} hoon'), d));
    case 'joke':
      return [voice.joke];
    case 'heardJoke':
      return [
        L(
          'So I did, sorry. A different one: why did the clock in the square get told off? It kept running over.',
          'Haan, dohra diya, sorry. Doosra suno: chowk ki ghadi ko daant kyun padi? Woh hamesha aage bhaagti thi.',
          'हाँ, दोहरा दिया, माफ़ करना। दूसरा सुनो: चौक की घड़ी को डाँट क्यों पड़ी? वह हमेशा आगे भागती थी।'
        ),
        L(
          'You are right, my mistake. Try this: I asked the fountain for advice. It just went on and on.',
          'Sahi pakde, meri galti. Yeh lo: maine fountain se salah maangi. Woh bas bolta hi gaya.',
          'सही पकड़े, मेरी गलती। यह लो: मैंने फ़व्वारे से सलाह माँगी। वह बस बहता ही गया।'
        ),
      ];
    case 'moreJoke':
      return c.previous === 'joke' || c.previous === 'moreJoke' || c.previous === 'tellMore'
        ? [
            L(
              'Why did the clock in the square get told off? It kept running over.',
              'Chowk ki ghadi ko daant kyun padi? Woh hamesha aage bhaagti thi.',
              'चौक की घड़ी को डाँट क्यों पड़ी? वह हमेशा आगे भागती थी।'
            ),
            L(
              'I asked the fountain for advice. It just went on and on.',
              'Maine fountain se salah maangi. Woh bas bolta hi gaya.',
              'मैंने फ़व्वारे से सलाह माँगी। वह बस बहता ही गया।'
            ),
            L(
              'My diet starts tomorrow. It has been starting tomorrow for a while.',
              'Meri diet kal se shuru hogi. Yeh kal kaafi dinon se aa raha hai.',
              'मेरी डाइट कल से शुरू होगी। यह कल काफ़ी दिनों से आ रहा है।'
            ),
          ]
        : [L('One more of what? Tell me.', 'Ek aur kya? Batao.', 'एक और क्या? बताओ।')];
    case 'food':
      return [
        L(
          'I never say no to a good meal. Have you eaten?',
          'Accha khana toh main kabhi mana nahi {karta|karti}. Tumne khaya?',
          'अच्छे खाने को मैं कभी मना नहीं {करता|करती}। तुमने खाया?'
        ),
        L(
          'Food is always a good topic. What did you have?',
          'Khane ki baat hamesha acchi lagti hai. Aaj kya bana?',
          'खाने की बात हमेशा अच्छी लगती है। आज क्या बना?'
        ),
      ];
    case 'chaiCoffee':
      return [
        L(
          TEMPER[me] === 'lively'
            ? 'Coffee, and make it strong! You?'
            : 'Chai, for me. It goes with a slow talk. You?',
          TEMPER[me] === 'lively'
            ? 'Coffee, woh bhi kadak! Tum?'
            : 'Mere liye toh chai. Aaram se baat karne ke saath wahi jamti hai. Tum?',
          TEMPER[me] === 'lively'
            ? 'कॉफ़ी, वह भी कड़क! तुम?'
            : 'मेरे लिए तो चाय। आराम की बातों के साथ वही जमती है। तुम?'
        ),
      ];
    case 'weather':
    case 'goOut': {
      const sky: Line = rain
        ? L('It is raining just now.', 'Abhi baarish ho rahi hai.', 'अभी बारिश हो रही है।')
        : L('It is dry out just now.', 'Abhi mausam saaf hai.', 'अभी मौसम साफ़ है।');
      const then: Line =
        act === 'goOut'
          ? rain
            ? L(
                'I would wait a little, or take an umbrella.',
                'Thoda ruk jao, ya chhata le lo.',
                'थोड़ा रुक जाओ, या छाता ले लो।'
              )
            : L('A walk sounds good.', 'Ghoomne ke liye theek hai.', 'घूमने के लिए ठीक है।')
          : rain
            ? L(
                'Good weather for chai, though.',
                'Chai ke liye badhiya mausam hai.',
                'चाय के लिए बढ़िया मौसम है।'
              )
            : L(
                'Do you like days like this?',
                'Tumhe aisa din accha lagta hai?',
                'तुम्हें ऐसा दिन अच्छा लगता है?'
              );
      return [L(`${sky[0]} ${then[0]}`, `${sky[1]} ${then[1]}`, `${sky[2]} ${then[2]}`)];
    }
    case 'matters':
      return [
        L(
          `What matters to me is ${PROFILES[me].values.replace(', ', ' and ')}. What would you say?`,
          {
            warm: 'Mere liye apne log aur unki parwah. Tum kya kahoge?',
            lively: 'Mere liye dil se jeena aur seekhte rehna. Tum kya kahoge?',
            dry: 'Mere liye imaandari. Baaki sab uske baad. Tum kya kahoge?',
            calm: 'Mere liye sabr aur apna kaam dhang se karna. Tum kya kahoge?',
          }[TEMPER[me]],
          {
            warm: 'मेरे लिए अपने लोग और उनकी परवाह। तुम क्या कहोगे?',
            lively: 'मेरे लिए दिल से जीना और सीखते रहना। तुम क्या कहोगे?',
            dry: 'मेरे लिए ईमानदारी। बाक़ी सब उसके बाद। तुम क्या कहोगे?',
            calm: 'मेरे लिए सब्र और अपना काम ढंग से करना। तुम क्या कहोगे?',
          }[TEMPER[me]]
        ),
      ];
    case 'lottery':
      return [
        L(
          `Imagine! I would put some aside, and the rest towards this: ${person.goal} And you?`,
          `Socho bas! Thoda bachaun{ga|gi}, baaki is sapne mein lagaun{ga|gi} ki ${voice.goal[0]}. Tum kya karoge?`,
          `सोचो बस! थोड़ा बचाऊँ{गा|गी}, बाक़ी इस सपने में लगाऊँ{गा|गी} कि ${voice.goal[1]}। तुम क्या करोगे?`
        ),
      ];
    case 'dayOff':
      return [
        L(
          `A whole day? I would spend it ${doingEn}, with no hurry. What would you do?`,
          `Poora din? Main aaram se ${doingLatin}. Tum kya karoge?`,
          `पूरा दिन? मैं आराम से ${doingDev}। तुम क्या करोगे?`
        ),
      ];
    case 'closed':
      return [
        L(
          'That would shake things up. I would worry first, then look for what could be done. You?',
          'Bada jhatka hoga. Pehle chinta hogi, phir raasta dhoondhun{ga|gi}. Tum kya karte?',
          'बड़ा झटका होगा। पहले चिंता होगी, फिर रास्ता ढूँढूँ{गा|गी}। तुम क्या करते?'
        ),
      ];
    case 'explain':
      return [
        me === 'omar'
          ? L(
              'Gladly. Which part puzzles you? We will use whatever is on the table.',
              'Khushi se. Kaunsa hissa atka hai? Mez par jo hai, usi se samjhaunga.',
              'ख़ुशी से। कौन-सा हिस्सा अटका है? मेज़ पर जो है, उसी से समझाऊँगा।'
            )
          : L(
              `That is not my field, I am ${aJob}. I would not want to tell you something wrong.`,
              `Yeh mera field nahi hai, main ${job} hoon. Galat kuch nahi batana {chahta|chahti}.`,
              `यह मेरा विषय नहीं है, मैं ${kaam} हूँ। कुछ गलत नहीं बताना {चाहता|चाहती}।`
            ),
      ];
    case 'why':
      return c.previous === 'likes' || c.previous === 'topic' || c.previous === 'doing'
        ? [
            L(
              `Because ${love} clears my head.`,
              `Kyunki ${loveH} se mera mann halka ho jaata hai.`,
              `क्योंकि ${loveD} से मेरा मन हल्का हो जाता है।`
            ),
          ]
        : [
            L(
              'That is just how it strikes me. What made you ask?',
              'Bas mujhe aisa hi lagta hai. Tumne kyun poocha?',
              'बस मुझे ऐसा ही लगता है। तुमने क्यों पूछा?'
            ),
            L(
              'No grand reason. Do you see it differently?',
              'Koi badi wajah nahi. Tum kuch aur sochte ho?',
              'कोई बड़ी वजह नहीं। तुम कुछ और सोचते हो?'
            ),
          ];
    case 'since':
      return [
        L(
          'I could not put a date on it. It has been part of me for as long as I can say.',
          'Koi tareekh toh yaad nahi. Yeh shauk kaafi purana hai.',
          'कोई तारीख़ तो याद नहीं। यह शौक़ काफ़ी पुराना है।'
        ),
      ];
    case 'meToo':
      return [
        L(
          'Then we have something in common. What do you like best about it?',
          'Accha, yeh toh mil gayi hamari pasand! Tumhe usmein sabse accha kya lagta hai?',
          'अच्छा, यह तो मिल गई हमारी पसंद! तुम्हें उसमें सबसे अच्छा क्या लगता है?'
        ),
        L(
          'Good company, then. How did you get into it?',
          'Phir toh jamegi. Tumne shuru kaise kiya?',
          'फिर तो जमेगी। तुमने शुरू कैसे किया?'
        ),
      ];
    case 'whatsMine':
      return [
        L(
          'You have not told me your name yet.',
          'Apna naam tumne abhi tak nahi bataya.',
          'अपना नाम तुमने अभी तक नहीं बताया।'
        ),
      ];
    case 'whoAmI':
      return [
        L(
          'To me you are a visitor I am getting to know. Your name, if you have told me, I keep.',
          'Mere liye tum ek mehmaan ho jise main jaan {raha|rahi} hoon. Apna naam bataoge toh yaad rakhun{ga|gi}.',
          'मेरे लिए तुम एक मेहमान हो जिसे मैं जान {रहा|रही} हूँ। अपना नाम बताओगे तो याद रखूँ{गा|गी}।'
        ),
      ];
    case 'weMet': {
      // Only this chat: a resident's record holds no meeting with the visitor.
      const first = c.history.find((h) => h.from === 'you');
      const day = first && dayOf(first.minute);
      return [
        day && day < dayOf(state.minute)
          ? L(
              `We have only chatted here, first on Day ${day}. We have not met in the town.`,
              `Hamari baat sirf is chat mein hui hai, pehli baar Day ${day} ko. Shehar mein mile nahi.`,
              `हमारी बात सिर्फ़ इस चैट में हुई है, पहली बार Day ${day} को। शहर में मिले नहीं।`
            )
          : L(
              'No, we have not met in the town. I only know you from this chat.',
              'Nahi, hum shehar mein mile nahi hain. Main tumhe sirf is chat se {jaanta|jaanti} hoon.',
              'नहीं, हम शहर में मिले नहीं हैं। मैं तुम्हें सिर्फ़ इस चैट से {जानता|जानती} हूँ।'
            ),
      ];
    }
    case 'ack':
      return c.previous &&
        ['tired', 'badDay', 'lonely', 'workload', 'exam', 'regret', 'sleepless', 'nerves'].includes(
          c.previous
        )
        ? filled('support', c)
        : [
            L(
              'Good. What else is on your mind?',
              'Accha. Aur kya chal raha hai mann mein?',
              'अच्छा। और क्या चल रहा है मन में?'
            ),
            L('Right. Your turn, then.', 'Theek. Ab tum kuch sunao.', 'ठीक। अब तुम कुछ सुनाओ।'),
            L('Mm-hm. Go on.', 'Hmm, aage bolo.', 'हम्म, आगे बोलो।'),
          ];
    case 'support':
      return [
        L(
          'I understand. I am listening, go on.',
          'Samajh {sakta|sakti} hoon. Main sun {raha|rahi} hoon, bolte raho.',
          'समझ {सकता|सकती} हूँ। मैं सुन {रहा|रही} हूँ, बोलते रहो।'
        ),
        L(
          'That makes sense. What would make it a little easier?',
          'Baat samajh aati hai. Kis cheez se thoda aaraam milega?',
          'बात समझ आती है। किस चीज़ से थोड़ा आराम मिलेगा?'
        ),
        L(
          'No wonder it weighs on you. Do you want to say more?',
          'Tabhi mann bhaari hai. Aur kuch kehna hai?',
          'तभी मन भारी है। और कुछ कहना है?'
        ),
      ];
    case 'listen':
      return [
        L('I see. Tell me a little more.', 'Accha? Thoda aur batao.', 'अच्छा? थोड़ा और बताओ।'),
        L(
          'Hmm, I am listening. What do you make of it?',
          'Hmm, main sun {raha|rahi} hoon. Tumhe kya lagta hai?',
          'हम्म, मैं सुन {रहा|रही} हूँ। तुम्हें क्या लगता है?'
        ),
        L(
          'I did not quite follow. Could you put it another way?',
          'Main theek se samjh{a|i} nahi. Doosre tareeke se kahoge?',
          'मैं ठीक से समझ{ा|ी} नहीं। दूसरे तरीक़े से कहोगे?'
        ),
      ];
    default:
      return [];
  }
}

/** Something of theirs that a message is about, so that they can speak to it. */
const INTERESTS: Record<string, PersonId[]> = {
  cricket: ['kabir'],
  football: ['dev', 'leo'],
  photo: ['tara'],
  paint: ['riya'],
  chess: ['vikram'],
  shatranj: ['vikram'],
  bak: ['zoya'],
  cook: ['kabir', 'dev'],
  poetry: ['noor'],
  shayari: ['noor'],
  book: ['ishaan', 'meera'],
  kitaab: ['ishaan', 'meera'],
  garden: ['meera'],
  physics: ['omar', 'anaya'],
  app: ['aarav'],
  music: ['riya'],
  draw: ['arjun'],
};
function opinion(me: PersonId, text: string): Line {
  const s = plain(text);
  const key = Object.keys(INTERESTS).find((k) => new RegExp(`\\b${k}`).test(s));
  return key && INTERESTS[key].includes(me)
    ? L(
        'Oh, that is very much my thing. What would you like to know?',
        'Arre, yeh toh mera favourite hai! Kya jaanna hai?',
        'अरे, यह तो मेरी पसंद की चीज़ है! क्या जानना है?'
      )
    : L(
        'I do not follow it closely, to be honest. What do you enjoy about it?',
        'Sach kahoon toh main zyada jaan{ta|ti} nahi. Tumhe usmein kya accha lagta hai?',
        'सच कहूँ तो मैं ज़्यादा जान{ता|ती} नहीं। तुम्हें उसमें क्या अच्छा लगता है?'
      );
}

const EMOTIONAL: ReadonlyArray<Act> = [
  'tired',
  'badDay',
  'lonely',
  'workload',
  'exam',
  'regret',
  'sleepless',
  'nerves',
];

const sameAs = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

/**
 * The written line for a message, or null where it is not a moment these lines know. With `anyway`,
 * something is always said: an honest request to hear more.
 */
export function chatLine(
  state: CityState,
  me: PersonId,
  text: string,
  lang: Lang,
  history: Chat[],
  anyway = false
) {
  const said = history.filter((c) => c.from === 'you').map((c) => c.text);
  // The message itself may or may not be in the chat yet.
  if (said.at(-1) === text) said.pop();
  const previous = said.length ? actOf(said.at(-1)!) : null;
  const act = actOf(text);
  // Someone who has told of a partner is not asked to take things slowly with a stranger.
  const taken = (act === 'loveYou' || act === 'marry') && partnerOf(state, me);
  const context = { state, me, previous, history };
  let pool: Line[] = [];
  if (taken)
    pool = [
      L(
        `That is kind, but I am with ${personById(taken).name}.`,
        `Accha laga, par main ${personById(taken).name} ke saath hoon.`,
        `अच्छा लगा, पर मैं ${personById(taken).name} के साथ हूँ।`
      ),
    ];
  else if (act === 'topic') pool = [opinion(me, text)];
  else if (act) {
    const lines = SAY[act];
    pool = lines ? [...(lines.all ?? []), ...(lines[TEMPER[me]] ?? [])] : filled(act, context);
  }
  if (!pool.length && anyway) {
    pool = filled(previous && EMOTIONAL.includes(previous) ? 'support' : 'listen', context);
  }
  if (!pool.length) return null;
  const index = lang === 'en' ? 0 : lang === 'hinglish' ? 1 : 2;
  const lately = history
    .filter((c) => c.from === 'them')
    .slice(-8)
    .map((c) => sameAs(c.text));
  let lines = pool.map((l) => inflect(l[index], me));
  let fresh = lines.filter((l) => !lately.includes(sameAs(l)));
  // Where every line for this moment has just been said: a feeling is stayed with, and anything
  // else is said again openly, which reads better than pretending not to have followed.
  if (!fresh.length) {
    if (act && EMOTIONAL.includes(act)) {
      lines = filled('support', context).map((l) => inflect(l[index], me));
      fresh = lines.filter((l) => !lately.includes(sameAs(l)));
    } else if (act) {
      const again = ['As I said: ', 'Phir wahi {kahunga|kahungi}: ', 'फिर वही कहू{ँगा|ँगी}: '];
      fresh = lines
        .map((l) => inflect(again[index], me) + l)
        .filter((l) => !lately.includes(sameAs(l)));
    }
  }
  const from = fresh.length ? fresh : lines;
  return from[
    Math.floor(noise(state.seed, state.minute, numberOf(me), history.length) * from.length)
  ];
}
