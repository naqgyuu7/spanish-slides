import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';
import {
  publishCarouselToInstagram,
  validateInstagramConfig,
} from './instagram_publisher.mjs';

const {
  GEMINI_API_KEY,
  TIKTOK_CLIENT_KEY,
  TIKTOK_CLIENT_SECRET,
  TIKTOK_REFRESH_TOKEN_EN,
} = process.env;

const GITHUB_PAGES_BASE = 'https://naqgyuu7.github.io/spanish-slides';
const TARGET_PLATFORM = String(process.env.TARGET_PLATFORM || 'tiktok').toLowerCase();
const IS_INSTAGRAM = TARGET_PLATFORM === 'instagram';
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true';
const PLATFORM_NAME = IS_INSTAGRAM ? 'إنستغرام' : 'تيك توك';
const OUTPUT_ROOT = IS_INSTAGRAM ? 'slides-instagram-english' : 'slides';
// English TikTok uses @1omniscient13; Instagram publishing targets the
// connected @mr.spanish1229 account, so its watermark must match that account.
const WATERMARK = IS_INSTAGRAM ? '@mr.spanish1229' : '@1omniscient13';
// خط Cairo دائماً مثل الإسباني (Akai 2026-12-28: «الخط غريب» ثم وافق على Cairo)
// — مضمّن من assets/fonts حتى لا يعتمد الرسم على الشبكة أو Google Fonts.
const FONT_FAMILY = 'Cairo';
const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fonts');
const CAIRO_FONT_FACE_CSS = [600, 700, 800].map(weight => {
  const file = path.join(FONT_DIR, `cairo-${weight}.woff2`);
  const b64File = `${file}.b64`;
  const src = fs.existsSync(b64File)
    ? `url('data:font/woff2;base64,${fs.readFileSync(b64File, 'utf8').replace(/\s+/g, '')}')`
    : fs.existsSync(file)
      ? `url('${pathToFileURL(file).href}')`
      : '';
  if (!src) return '';
  return `@font-face { font-family: 'Cairo'; src: ${src} format('woff2'); font-weight: ${weight}; font-style: normal; font-display: swap; }`;
}).filter(Boolean).join('\n  ');

const HASHTAGS = IS_INSTAGRAM
  ? '#تعلم_الانجليزية #الانجليزية_للمبتدئين #السعودية #الخليج #الرياض #جدة #الامارات #الكويت #قطر #learnenglish'
  : '#learnenglish #englishlearning #speakenglish #تعلم_الانجليزية #fyp';

// TikTok: light/colored themes only — no black/dark slides (Akai, 2026-12-15).
// Instagram keeps the full rotation including dark themes.
const LIGHT_THEMES = ['easynotes', 'lined-cream', 'dots-gray', 'lined-blue', 'paper-warm', 'cream-dashed'];
const DARK_THEMES = ['dark-grid', 'dark-dots', 'dark-check', 'dark'];
const APPROVED_THEMES = LIGHT_THEMES; // Akai 2026-12-27: 6 light backgrounds everywhere

// Akai 2026-12-28: English TikTok = ONE reading-text slide like his example.
// Catchy-title field is ALWAYS exactly this; rotating hook goes in the
// one-sentence description above the hashtags instead.
const TIKTOK_CATCHY_TITLE = 'Improve Your English 🇬🇧';
const READING_HOOK_STYLES = [
  'لو بتفهم إنجليزي بس بتتوقف عند القراءة… ابدأ بهذا النص',
  'اقرأ 6 سطور إنجليزية فقط… واختبر نفسك قبل ما تنظر للترجمة',
  'أبسط نص إنجليزي تقرأه اليوم وتفهمه من أول مرة',
  'خدعة بسيطة لتحسين قراءتك في الإنجليزية في دقيقة واحدة',
  'تقدر تقرأ هذا النص الإنجليزي بدون ما تترجم كلمة بكلمة؟',
  'نص إنجليزي قصير للمبتدئين: اقرأ، خمّن، ثم قارن بالترجمة',
  'إذا قرأت هذا النص بسهولة فمستواك A2 على الأقل',
  'تحدي قراءة سريع: 6 جمل إنجليزية من حياتك اليومية',
];

function buildTikTokTitleAndDescription(hook) {
  return { title: TIKTOK_CATCHY_TITLE, description: String(hook || '').trim() };
}

const FORMAT_STYLES = [
  'موقف حقيقي: عبارات تحتاجها قبل أن تصل إلى مكان محدد، مثل المطار أو الفندق أو المطعم. العنوان يبدأ بالموقف والنتيجة، لا بعدد الكلمات.',
  'اختبار فضول: قصة أو محادثة قصيرة جداً، والعنوان يتحدى المتابع أن يفهمها ليحدد مستواه A1 أو A2.',
  'خطأ شائع: عبارة يقولها العرب خطأً، ثم الصواب الطبيعي الذي يقوله المتحدثون. العنوان يذكر الخطأ نفسه.',
  'الفرق بين عبارتين متشابهتين يخلط بينهما المبتدئون، مع مثال واحد واضح لكل عبارة.',
  'محادثة يومية: سؤال ورد طبيعي في موقف واحد، بحيث يستطيع المتابع استعمال الحوار كاملاً فوراً.',
  'عبارة واحدة قوية: تعبير يومي واحد بأربعة استعمالات قصيرة مختلفة، والعنوان يعد بنتيجة عملية محددة.',
];

const THEMES_CSS = `
  .theme-easynotes { background-color:#e6ecf6; background-image:radial-gradient(rgba(30,58,138,.045) 1px,transparent 0),radial-gradient(rgba(15,23,42,.035) 1px,transparent 0),linear-gradient(180deg,rgba(255,255,255,.35) 0%,rgba(226,234,248,.2) 100%); background-size:16px 16px,24px 24px,100% 100%; background-position:0 0,8px 8px,0 0; color:#0f1f38; }
  .theme-paper-warm { background-color:#eceae5; background-image:radial-gradient(rgba(87,83,78,.055) 1px,transparent 0),radial-gradient(rgba(120,113,108,.04) 1px,transparent 0); background-size:14px 14px,22px 22px; background-position:0 0,7px 7px; color:#1c1917; }
  .theme-cream-dashed { background-color:#fdf9ef; background-image:radial-gradient(rgba(196,170,128,.48) 1.2px,transparent 1.2px),linear-gradient(to right,rgba(214,191,152,.25) 1px,transparent 1px),linear-gradient(to bottom,rgba(214,191,152,.25) 1px,transparent 1px); background-size:10px 10px,40px 40px,40px 40px; color:#261d12; }
  .theme-dots-gray { background-color:#ffffff; background-image:radial-gradient(rgba(148,163,184,.35) 3px,transparent 3px); background-size:36px 36px; background-position:0 0,18px 18px; color:#0f172a; }
  .theme-lined-blue { background-color:#ffffff; background-image:repeating-linear-gradient(to bottom,transparent,transparent 33px,rgba(147,197,253,.55) 33px,rgba(147,197,253,.55) 34.5px); color:#0f172a; }
  .theme-lined-cream { background-color:#fffaf0; background-image:repeating-linear-gradient(to bottom,transparent,transparent 33px,rgba(217,188,145,.45) 33px,rgba(217,188,145,.45) 34.5px); color:#23190f; }
  .theme-dark { background-color:#111827; background-image:radial-gradient(rgba(255,255,255,.05) 1px,transparent 0); background-size:20px 20px; color:#f8fafc; }
  .theme-dark-dots { background-color:#141518; background-image:radial-gradient(rgba(255,255,255,.16) 1.25px,transparent 1.25px); background-size:26px 26px; color:#f8fafc; }
  .theme-dark-grid { background-color:#181a1f; background-image:linear-gradient(to right,rgba(255,255,255,.07) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,.07) 1px,transparent 1px); background-size:32px 32px; color:#f8fafc; }
  .theme-dark-check { background-color:#13151a; background-image:linear-gradient(45deg,rgba(255,255,255,.035) 25%,transparent 25%,transparent 75%,rgba(255,255,255,.035) 75%,rgba(255,255,255,.035)),linear-gradient(45deg,rgba(255,255,255,.035) 25%,transparent 25%,transparent 75%,rgba(255,255,255,.035) 75%,rgba(255,255,255,.035)); background-size:64px 64px; background-position:0 0,32px 32px; color:#f8fafc; }
`;

const HISTORY_PATH = 'history-english.json';

function loadHistory() {
  if (fs.existsSync(HISTORY_PATH)) {
    const h = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
    return {
      nextNumber: h.nextNumber ?? 1,
      themeIndex: h.themeIndex ?? 0,
      usedTopics: Array.isArray(h.usedTopics) ? h.usedTopics : [],
      usedWords: Array.isArray(h.usedWords) ? h.usedWords : [],
    };
  }
  return {
    nextNumber: 1,
    themeIndex: 0,
    usedTopics: [],
    usedWords: [],
  };
}

function fixArabicConjunctionSpacing(text) {
  return String(text || '').replace(/(^|\s)و(?=[A-Za-zÀ-ÖØ-öø-ÿ(])/g, '$1و ');
}

function buildCoverSlide(coverHook) {
  const cleanHook = fixArabicConjunctionSpacing(
    String(coverHook || '').replace(/==|~~|\+\+|^\s*#+\s*/g, '').trim()
  );
  return [
    '## ==تعلم اللغة الإنجليزية 🇬🇧==',
    '',
    `# ${cleanHook}`,
    '',
    '~~اسحب لليسار… الإجابة في 4 شرائح قصيرة 👈~~',
  ].join('\n');
}

function buildPhraseSlide(item, idx) {
  const num = idx + 1;
  const phrase = String(item.phrase || item.word || '').trim();
  const pron = String(item.pronunciation || '').trim();
  const meaning = fixArabicConjunctionSpacing(String(item.meaning || '').trim());
  const when = fixArabicConjunctionSpacing(String(item.whenToUse || item.explanation || '').trim());
  const exampleEn = String(item.exampleEn || '').trim();
  const exampleAr = fixArabicConjunctionSpacing(String(item.exampleAr || '').trim());
  const examplePron = String(item.examplePronunciation || '').trim();

  return [
    `# ==${num}. ${phrase}==`,
    `النطق: ~~(${pron})~~`,
    '',
    `المعنى: ==${meaning}==`,
    `متى تقولها؟ ${when}`,
    '',
    '💬 في موقف حقيقي:',
    exampleEn,
    `الترجمة: ${exampleAr}`,
    `نطق الجملة: (${examplePron}).`,
  ].join('\n');
}

function highlightVocab(sentence, vocab) {
  const en = String(sentence || '').trim();
  const word = String(vocab || '').trim();
  if (!word) return en;
  const idx = en.toLowerCase().indexOf(word.toLowerCase());
  if (idx < 0) return en;
  return `${en.slice(0, idx)}==${en.slice(idx, idx + word.length)}==${en.slice(idx + word.length)}`;
}

// Akai 2026-12-28 exact reading format: ==title==, ~~English Text:~~,
// 6 sentences with highlighted vocab, ~~الترجمة العربية:~~, ONE dense slide.
function buildReadingSlide(lesson) {
  const titleEn = String(lesson.readingTitleEn || lesson.topic || '').trim();
  const titleAr = fixArabicConjunctionSpacing(String(lesson.readingTitleAr || '').trim());
  const sentences = (lesson.sentences || []).slice(0, 6);
  return [
    `==${titleEn} — ${titleAr}==`,
    '',
    '~~English Text:~~',
    ...sentences.map(x => highlightVocab(x.en, x.vocab)),
    '',
    '~~الترجمة العربية:~~',
    ...sentences.map(x => fixArabicConjunctionSpacing(String(x.ar || '').trim())),
  ].join('\n');
}

function isValidReadingLesson(parsed) {
  const sentences = parsed?.sentences;
  return Array.isArray(sentences) && sentences.length >= 6 && sentences.slice(0, 6).every(x =>
    String(x.en || '').trim() && String(x.ar || '').trim() &&
    String(x.vocab || '').trim() &&
    String(x.en).toLowerCase().includes(String(x.vocab).trim().toLowerCase()));
}

function buildClosingSlide(lesson) {
  const challenge = fixArabicConjunctionSpacing(
    (lesson.challenge || 'أي عبارة ستستعملها أولاً؟').trim()
  );
  const opt1 = fixArabicConjunctionSpacing(
    (lesson.nextOption1 || 'محادثات يومية جاهزة').trim()
  );
  const opt2 = fixArabicConjunctionSpacing(
    (lesson.nextOption2 || 'قواعد وأزمنة مبسّطة').trim()
  );

  if (!IS_INSTAGRAM) {
    // Akai 2026-12-27: strong vote Yes=conversations, No=grammar/tenses; catchy short book text.
    return [
      '# ==ما الدرس التالي ؟==',
      '',
      `>> ~~(Yes)~~ محادثات: ${opt1}`,
      'جمل جاهزة تستعملها كل يوم، وتتحدث بها بثقة في مواقف حقيقية',
      `>> ~~(No)~~ قواعد وأزمنة: ${opt2}`,
      'افهم القاعدة خطوة بخطوة، بأمثلة سهلة وتمارين قصيرة تثبّت الدرس',
      '==صوّت الآن في التعليقات 👇==',
      '',
      '==سلسلة كتب تعلّم الإنجليزية==\nمن ==A1 إلى C2==: قواعد وحوارات وتمارين ونطق بالعربية.',
      '~~الرابط في البايو — ابدأ اليوم 👇~~',
    ].join('\n');
  }
  return [
    '# ==💬 دورك الآن!==',
    '',
    challenge,
    '',
    'اكتب إجابتك في التعليقات 👇',
    'واحفظ المنشور حتى تراجعه قبل موقفك القادم 📌',
    '',
    `>> ~~(Yes)~~ محادثات: ${opt1}`,
    `>> ~~(No)~~ قواعد وأزمنة: ${opt2}`,
    '==صوّت الآن في التعليقات 👇==',
    '',
    '📌 اسحب للشريحة الأخيرة 👈',
  ].join('\n');
}

function loadEnglishSeriesDataUri() {
  const fullPath = path.join('books', 'english-series.jpg');
  if (!fs.existsSync(fullPath)) return '';
  return `data:image/jpeg;base64,${fs.readFileSync(fullPath).toString('base64')}`;
}


// شريحة إنستغرام الأخيرة (قرار Akai 2026-12-15): إعلان خفيف للكتب
// نصيًا بنفس تصميم الشرائح، بلا صورة وبلا سعر وبلا دعوة شراء.
function buildInstagramBooksSlide() {
  return [
    '# ==📚 كتبي لتعلم الإنجليزية==',
    '',
    'كتب الإنجليزية من A1 إلى C2 مجموعة في مكان واحد، للتعلم خطوة بخطوة والمراجعة في أي وقت.',
    '',
    '~~الرابط في البايو 🔗~~',
  ].join('\n');
}

// الشريحة الأخيرة في تيك توك: إعلان ثابت لسلسلة الإنجليزية، بنفس أسلوب إعلان Mr Spanish
function buildPromoConfig() {
  return {
    headline: '==📚 مكتبة omniscient الكاملة لتعلّم الإنجليزية==',
    image: loadEnglishSeriesDataUri(),
    body: 'سلسلة تعلّم الإنجليزية الكاملة: ==أربعة كتب== من A1 إلى C2، و200 صفحة، من الصفر حتى الاحتراف — اختر مستواك وابدأ اليوم.',
    subline: 'نسخ رقمية جاهزة على هاتفك للمراجعة في أي وقت 🇬🇧',
    cta: 'اكتشف كل الكتب عبر الرابط في البايو 🔗✅',
  };
}


function assertNoLeakedMarkers(texts) {
  for (const text of texts) {
    for (const line of String(text || '').split('\n')) {
      const tr = line.trim();
      if (/COVERURL|COVERIMG|\[\[|https?:\/\//.test(tr)) {
        throw new Error('Leaked marker/URL in slide text; aborting before sending: ' + tr.slice(0, 80));
      }
    }
  }
}

async function getAvailableGeminiModels() {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${GEMINI_API_KEY}`
  );
  if (!res.ok) throw new Error(`ListModels Error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const models = (data.models || [])
    .filter(m =>
      m.supportedGenerationMethods?.includes('generateContent') &&
      /^models\/gemini-/i.test(m.name) &&
      !/(embedding|imagen|veo|tts|audio|image|live|robotics|computer-use|gemma|learnlm|aqa)/i.test(m.name)
    )
    .map(m => m.name);

  const score = (name) => {
    let s = 0;
    const verMatch = name.match(/gemini-(\d+)(?:\.(\d+))?/i);
    if (verMatch) {
      s += parseInt(verMatch[1], 10) * 1000 + parseInt(verMatch[2] || '0', 10) * 100;
    }
    if (/flash/i.test(name)) s += 50;
    if (/lite/i.test(name)) s -= 10;
    if (/preview|exp/i.test(name)) s -= 5;
    if (/-\d{3}$|-\d{2}-\d{4}$/.test(name)) s -= 2;
    return s;
  };

  return models.sort((a, b) => score(b) - score(a));
}

async function generateEnglishLessonWithGemini(usedTopics, usedWords, hookStyle) {
  const recentWords = usedWords.slice(-120);

  const prompt = `أنت معلم لغة إنجليزية محترف لحساب ${PLATFORM_NAME} عربي (${WATERMARK}).
الجمهور المستهدف هو المتابعون الخليجيون، خصوصاً السعوديون، لأن أغلب المشترين من السعودية. اجعل المواقف والأمثلة قريبة من حياتهم: السفر، المطار، الفندق، المطعم، التسوق، العمل، الدراسة، والمقابلات، واستعمل عربية فصيحة سهلة مع لمسات خليجية خفيفة مفهومة للجميع، بدون ادعاء أن الحساب من السعودية. العنوان يخاطب موقفاً يهم السعودي والخليجي مباشرة.
اصنع درساً قصيراً جداً للمبتدئين A1-A2 يصلح لتيك توك ويجعل المتابع يكمل الشرائح. صيغة درس اليوم إلزامية:
${hookStyle}

اختر موقفاً يومياً محدداً واحداً فقط (المطار، الفندق، المطعم، التسوق، الطبيب، العمل، التعارف، الاتجاهات، الهاتف، أو موقف مشابه). علّم 4 عبارات إنجليزية كاملة قابلة للاستعمال فوراً، لا كلمات مفردة معزولة. ممنوع نهائياً عنوان أو فكرة «7 كلمات» أو «كلمات قوية» أو وعود عامة مثل «ارفع مستواك فوراً». العنوان يجب أن يذكر الموقف أو الخطأ أو التحدي نفسه ويخلق فضولاً محدداً في أقل من 70 حرفاً.

تجنّب تكرار هذه المواضيع السابقة:
${usedTopics.length ? usedTopics.map((t, i) => `${i + 1}. ${t}`).join('\n') : 'لا يوجد مواضيع سابقة بعد.'}

وتجنّب تكرار هذه الكلمات والعبارات السابقة:
${recentWords.length ? recentWords.join(', ') : 'لا يوجد سابق بعد.'}

أعد كائن JSON صالحاً فقط بهذه الحقول بالضبط:
{
  "topic": "الموقف والفكرة باختصار بالعربية",
  "title": "عنوان محدد ومشوّق للموقف أو الخطأ أو التحدي، أقل من 75 حرفاً مع إيموجي، بدون عدد كلمات",
  "coverHook": "نفس فكرة العنوان بصياغة قصيرة جداً للغلاف، سطران كحد أقصى، بدون رموز == أو ~~ أو #",
  "description": "سؤال قصير للتعليقات يشجع المتابع على الإجابة من تجربته، سطران كحد أقصى، بدون هاشتاغات",
  "challenge": "سؤال تطبيقي واحد قصير يطلب من المتابع اختيار أو كتابة عبارة من الدرس",
  "nextOption1": "موضوع المحادثات القادم في الطابور (خيار Yes)، قصير ومحدد حتى 6 كلمات",
  "nextOption2": "موضوع القواعد والأزمنة القادم في الطابور (خيار No)، قصير ومحدد حتى 6 كلمات",
  "words": [
    {
      "phrase": "عبارة إنجليزية كاملة قصيرة تُقال في الموقف",
      "pronunciation": "نطق العبارة بالعربي بالتشكيل الكامل",
      "meaning": "المعنى العربي المباشر",
      "whenToUse": "متى تقال بالضبط في سطر واحد بسيط",
      "exampleEn": "حوار أو جملة قصيرة جداً تستعمل العبارة في الموقف",
      "exampleAr": "ترجمة المثال بالعربية",
      "examplePronunciation": "نطق المثال كاملاً بالعربي بالتشكيل"
    }
  ]
}

قواعد صارمة:
- مصفوفة words تحتوي على **4 عبارات بالضبط** (المجموع 6 شرائح: غلاف + 4 عبارات + تحدٍّ ختامي).
- كل عبارة قصيرة وسهلة A1-A2، والمثال أقصر ما يمكن.
- لا تستخدم رموز == أو ~~ أو # داخل الحقول لأن التنسيق يضاف تلقائياً.
- تأكد من دقة النطق العربي بالتشكيل.
- لا تكرر كلمة «كلمات» في العنوان، ولا تجعل الدرس قائمة مفردات عامة.`;

  const readingPrompt = `أنت معلم لغة إنجليزية لحساب تيك توك عربي (${WATERMARK})، الجمهور خليجي/سعودي خصوصاً.
اصنع نص قراءة إنجليزياً قصيراً جداً للمبتدئين A1-A2 في موضوع يومي واحد جديد (الصباح، السوق، السفر، المدرسة، العمل، الحديقة، المطبخ، الطقس...).
لا تكتب title ولا description؛ العنوان والوصف يضافان تلقائياً.
تجنّب تكرار هذه المواضيع: ${usedTopics.length ? usedTopics.slice(-40).join('، ') : 'لا يوجد بعد.'}
أعد JSON فقط:
{
  "topic": "موضوع النص بالعربية باختصار",
  "readingTitleEn": "A Simple Morning",
  "readingTitleAr": "صباح بسيط",
  "sentences": [
    {"en": "Today is a nice and sunny day.", "vocab": "sunny", "ar": "اليوم يوم جميل ومشمس."}
  ]
}
قواعد صارمة:
- sentences = 6 جمل إنجليزية بالضبط، قصيرة وسهلة، قصة/وصف مترابط واحد.
- كل جملة فيها vocab كلمة واحدة مهمة موجودة حرفياً داخل en لتظليلها.
- ar ترجمة عربية فصيحة سهلة لكل جملة بنفس الترتيب.
- لا رموز == أو ~~ أو # داخل الحقول؛ التنسيق يضاف تلقائياً.
- لا أخطاء قواعد أو إملاء.`;

  const candidates = await getAvailableGeminiModels();
  console.log('Available Gemini models:', candidates.slice(0, 8));
  if (!candidates.length) {
    throw new Error('No Gemini models available for this API key');
  }

  let lastError = '';
  for (const modelName of candidates) {
    console.log(`Trying Gemini model: ${modelName}`);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: IS_INSTAGRAM ? prompt : readingPrompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
          }),
        }
      );

      if (!res.ok) {
        lastError = `${modelName} -> ${res.status}: ${await res.text()}`;
        console.warn(`Skipping ${lastError}`);
        continue;
      }

      const data = await res.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleanJson = rawText.replace(/^\u0060{3}(?:json)?\s*|\s*\u0060{3}$/g, '').trim();
      const parsed = JSON.parse(cleanJson);
      if (!IS_INSTAGRAM && isValidReadingLesson(parsed)) {
        const sentences = parsed.sentences.slice(0, 6);
        console.log(`English reading lesson generated successfully with ${modelName} (1 slide)`);
        return {
          ...parsed,
          ...buildTikTokTitleAndDescription(hookStyle),
          sentences,
          words: sentences.map(x => ({ phrase: x.vocab })),
          slides: [buildReadingSlide({ ...parsed, sentences })],
        };
      }
      if (IS_INSTAGRAM && Array.isArray(parsed.words) && parsed.words.length >= 4) {
        const fourPhrases = parsed.words.slice(0, 4);
        const slides = [
          ...fourPhrases.map((w, idx) => buildPhraseSlide(w, idx)),
          buildClosingSlide(parsed),
          ...(IS_INSTAGRAM ? [buildInstagramBooksSlide()] : []),
        ];
        console.log(`English lesson generated successfully with ${modelName} (${slides.length} slides)`);
        return {
          ...parsed,
          words: fourPhrases,
          slides,
        };
      }
      lastError = `${modelName} returned invalid ${IS_INSTAGRAM ? 'phrases' : 'reading lesson'}`;
    } catch (err) {
      lastError = `${modelName} request/parse error: ${err.message}`;
      console.warn(`Skipping ${lastError}`);
    }
  }

  throw new Error(`All Gemini models failed. Last error: ${lastError}`);
}

function buildRenderHtml(slides, theme, promoConfig) {
  const isDark = theme.startsWith('dark');
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<style>
  ${CAIRO_FONT_FACE_CSS}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Cairo', 'Tajawal', 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
  ${THEMES_CSS}
  .hl-yellow { background: linear-gradient(180deg, transparent 18%, #f6ec7e 18%, #f6ec7e 86%, transparent 86%); padding: 0 5px; margin: 0 2px; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .is-dark-theme .hl-yellow { background: linear-gradient(180deg, transparent 18%, rgba(250,204,21,.34) 18%, rgba(250,204,21,.34) 86%, transparent 86%); color: #fef08a; }
  .hl-cyan { background: linear-gradient(180deg, transparent 18%, #c2f2e4 18%, #c2f2e4 86%, transparent 86%); padding: 0 5px; margin: 0 2px; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .is-dark-theme .hl-cyan { background: linear-gradient(180deg, transparent 18%, rgba(45,212,191,.30) 18%, rgba(45,212,191,.30) 86%, transparent 86%); color: #99f6e4; }
  .ltr-run { direction: ltr; unicode-bidi: isolate; display: inline; padding: 0 2px; }
  .slide-canvas-inner { width: 540px; height: 675px; padding: 30px 28px 20px 28px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; font-size: 25px; line-height: 1.65; font-weight: 700; word-wrap: break-word; }
  .slide-body-content { display: flex; flex-direction: column; gap: 6px; flex: 1; justify-content: space-evenly; width: 100%; }
  .slide-cover-mode .slide-body-content { align-items: center; text-align: center; gap: 20px; }
  .slide-line-title { text-align: center; font-weight: 800; line-height: 1.55; margin-bottom: 4px; }
  .slide-line-cover { text-align: center; font-weight: 800; line-height: 1.45; margin-bottom: 6px; }
  .slide-line-spacer { height: 0.45em; }
  .promo-body { align-items:center; text-align:center; gap:10px; }
  .promo-headline { font-size:24px; font-weight:800; line-height:1.48; }
  .promo-image { width:250px; height:300px; object-fit:contain; border-radius:14px; box-shadow:0 14px 30px rgba(15,23,42,.28); }
  .promo-desc { font-size:20px; line-height:1.52; font-weight:700; }
  .promo-subline { font-size:18px; line-height:1.48; opacity:.86; font-weight:700; }
  .promo-cta-pill { display:inline-block; padding:9px 18px; border-radius:999px; background:#0f1f38; color:#fff; font-size:19px; font-weight:800; }
  .is-dark-theme .promo-cta-pill { background:#f6ec7e; color:#0f1f38; }
  .slide-footer { display: flex; align-items: center; justify-content: space-between; padding-top: 8px; margin-top: auto; opacity: 0.65; font-size: 16px; font-weight: 700; }
</style>
</head>
<body>
<div id="mount"></div>
<script>
  const SLIDES = ${JSON.stringify(slides)};
  const THEME = ${JSON.stringify(theme)};
  const IS_DARK = ${JSON.stringify(isDark)};
  const WATERMARK = ${JSON.stringify(WATERMARK)};
  const PROMO = ${JSON.stringify(promoConfig)};

  function escapeHtml(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function hasArabic(t){ return /[\\u0600-\\u06FF]/.test(t); }
  function isolateLatinRuns(escaped){
    const re = /(?:[¡¿]\\s*)?[A-Za-zÀ-ÖØ-öø-ÿ](?:[A-Za-zÀ-ÖØ-öø-ÿ0-9\\s,.'’"\\/\\-–—:+¡¿!?]*[A-Za-zÀ-ÖØ-öø-ÿ0-9!?\\.])?/g;
    return escaped.split(/(&[a-zA-Z0-9#]+;)/g).map(seg =>
      (seg.startsWith('&') && seg.endsWith(';')) ? seg : seg.replace(re, m => '<bdi dir="ltr" class="ltr-run">' + m + '</bdi>')
    ).join('');
  }
  function formatInline(raw){
    let h = escapeHtml(raw);
    h = h.replace(/==(.+?)==/g, '<span class="hl-yellow">$1</span>');
    h = h.replace(/~~(.+?)~~/g, '<span class="hl-cyan">$1</span>');
    h = h.replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>');
    return h.split(/(<[^>]+>)/g).map(p => (p.startsWith('<') && p.endsWith('>')) ? p : isolateLatinRuns(p)).join('');
  }

  window.renderSlide = function(idx) {
    const mount = document.getElementById('mount');
    mount.innerHTML = '';
    const text = SLIDES[idx];
    const lines = text.split('\\n');
    const isCover = lines.some(l => l.trim().startsWith('## '));
    const isWordSlide = idx >= 1 && idx <= SLIDES.length - 2;
    const el = document.createElement('div');
    el.className = 'slide-canvas-inner theme-' + THEME + (IS_DARK ? ' is-dark-theme' : '') + (isCover ? ' slide-cover-mode' : '');
    let currentSize = 25; // Akai 2026-12-27 enlarge + smart fill
    const isReading = text.includes('English Text:');
    if (isReading) { currentSize = 23; el.style.fontSize = '23px'; el.style.lineHeight = '1.5'; }

    const body = document.createElement('div');
    body.className = 'slide-body-content';
    if (text.includes('English Text:')) body.style.gap = '2px';

    if (text === '__PROMO_SLIDE__') {
      body.className += ' promo-body';
      const hl = document.createElement('p');
      hl.className = 'promo-headline';
      hl.innerHTML = formatInline(PROMO.headline);
      body.appendChild(hl);
      if (PROMO.image) {
        const img = document.createElement('img');
        img.className = 'promo-image';
        img.src = PROMO.image;
        body.appendChild(img);
      }
      const desc = document.createElement('p');
      desc.className = 'promo-desc';
      desc.innerHTML = formatInline(PROMO.body);
      body.appendChild(desc);
      const sub = document.createElement('p');
      sub.className = 'promo-subline';
      sub.innerHTML = formatInline(PROMO.subline);
      body.appendChild(sub);
      const cta = document.createElement('p');
      const pill = document.createElement('span');
      pill.className = 'promo-cta-pill';
      pill.innerHTML = formatInline(PROMO.cta);
      cta.appendChild(pill);
      body.appendChild(cta);
      const footer = document.createElement('div');
      footer.className = 'slide-footer';
      footer.innerHTML = '<span dir="ltr">' + WATERMARK + '</span><span dir="ltr">' + (idx + 1) + ' / ' + SLIDES.length + '</span>';
      el.appendChild(body);
      el.appendChild(footer);
      mount.appendChild(el);
      return;
    }

    lines.forEach(line => {
      const tr = line.trim();
      if (!tr) {
        if (!isCover) { const sp = document.createElement('div'); sp.className = 'slide-line-spacer'; body.appendChild(sp); }
        return;
      }
      const p = document.createElement('p');
      const isCoverTitle = tr.startsWith('## ');
      const isTitle = !isCoverTitle && tr.startsWith('# ');
      const clean = isCoverTitle ? tr.slice(3) : (isTitle ? tr.slice(2) : tr);
      if (isCoverTitle) {
        p.className = 'slide-line-cover';
        p.style.fontSize = Math.round(currentSize * 1.9) + 'px';
        p.dir = hasArabic(clean) ? 'rtl' : 'ltr';
      } else if (isTitle) {
        p.className = 'slide-line-title';
        p.style.fontSize = Math.round(currentSize * (isCover ? 1.28 : (isWordSlide ? 1.45 : 1.35))) + 'px';
        p.dir = hasArabic(clean) ? 'rtl' : 'ltr';
      } else {
        p.dir = hasArabic(clean) ? 'rtl' : 'ltr';
        p.style.textAlign = isCover ? 'center' : (hasArabic(clean) ? 'right' : 'left');
      }
      p.innerHTML = formatInline(clean);
      body.appendChild(p);
    });

    const footer = document.createElement('div');
    footer.className = 'slide-footer';
    footer.innerHTML = '<span dir="ltr">' + WATERMARK + '</span><span dir="ltr">' + (idx + 1) + ' / ' + SLIDES.length + '</span>';

    el.appendChild(body);
    el.appendChild(footer);
    mount.appendChild(el);

    const maxAllowedH = 675 - 50 - footer.offsetHeight - 8;
    const contentH = () => [...body.children].reduce((a,k)=>a+k.getBoundingClientRect().height,0) + 6*Math.max(0,body.children.length-1);
    while (contentH() < maxAllowedH * 0.92 && currentSize < 30) {
      const prev = currentSize; currentSize += 0.5; el.style.fontSize = currentSize + 'px';
      el.querySelectorAll('.slide-line-title').forEach(t => t.style.fontSize = Math.round(currentSize * (isCover ? 1.28 : (isWordSlide ? 1.45 : 1.35))) + 'px');
      if (contentH() > maxAllowedH) { currentSize = prev; el.style.fontSize = currentSize + 'px';
        el.querySelectorAll('.slide-line-title').forEach(t => t.style.fontSize = Math.round(currentSize * (isCover ? 1.28 : (isWordSlide ? 1.45 : 1.35))) + 'px'); break; }
    }
    while (contentH() > maxAllowedH && currentSize > 20) /* لا كتابة صغيرة: body floor 22px */ {
      currentSize = Math.round((currentSize - 0.5) * 10) / 10;
      el.style.fontSize = currentSize + 'px';
      el.style.lineHeight = currentSize <= 23 ? '1.6' : '1.72';
      el.querySelectorAll('.slide-line-cover').forEach(t => t.style.fontSize = Math.round(currentSize * 1.9) + 'px');
      el.querySelectorAll('.slide-line-title').forEach(t => t.style.fontSize = Math.round(currentSize * (isCover ? 1.28 : (isWordSlide ? 1.45 : 1.35))) + 'px');
    }
  };
</script>
</body>
</html>`;
}

async function renderSlidesToJpg(slides, theme, promoConfig, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 540, height: 675 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await page.setContent(buildRenderHtml(slides, theme, promoConfig), { waitUntil: 'load' });
  const cairoLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([600, 700, 800].map(w => document.fonts.load(`${w} 22px "Cairo"`).catch(() => [])));
    return document.fonts.check('700 22px "Cairo"');
  });
  if (!cairoLoaded) throw new Error('Visual QA gate failed; draft NOT sent: Cairo font did not load');

  const files = [];
  for (let i = 0; i < slides.length; i++) {
    await page.evaluate(idx => window.renderSlide(idx), i);
    const filename = `${String(i + 1).padStart(2, '0')}.jpg`;
    await page.screenshot({ path: path.join(outDir, filename), type: 'jpeg', quality: 92 });
    files.push(filename);
  }
  await browser.close();
  return files;
}

function gitPush(pathsToAdd, message) {
  execSync('git config user.name "github-actions[bot]"');
  execSync('git config user.email "github-actions[bot]@users.noreply.github.com"');
  execSync(`git add ${pathsToAdd.join(' ')}`);
  const status = execSync('git status --porcelain').toString().trim();
  if (!status) {
    console.log('No git changes to commit.');
    return;
  }
  execSync(`git commit -m "${message}"`);
  execSync('git pull --rebase --autostash origin main');
  execSync('git push');
}

async function waitForGitHubPages(url) {
  for (let attempt = 1; attempt <= 24; attempt++) {
    const res = await fetch(url, { method: 'HEAD' });
    if (res.ok) {
      console.log(`GitHub Pages ready: ${url}`);
      return;
    }
    console.log(`Waiting for GitHub Pages (${attempt}/24)...`);
    await new Promise(r => setTimeout(r, 10000));
  }
  throw new Error(`Timed out waiting for GitHub Pages: ${url}`);
}

async function refreshTikTokToken() {
  if (!TIKTOK_REFRESH_TOKEN_EN) {
    throw new Error('Missing TIKTOK_REFRESH_TOKEN_EN secret');
  }
  const params = new URLSearchParams({
    client_key: TIKTOK_CLIENT_KEY,
    client_secret: TIKTOK_CLIENT_SECRET,
    grant_type: 'refresh_token',
    refresh_token: TIKTOK_REFRESH_TOKEN_EN,
  });
  const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`TikTok Token Refresh Failed: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function sendDraftToTikTok(accessToken, title, description, imageUrls) {
  const res = await fetch('https://open.tiktokapis.com/v2/post/publish/content/init/', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({
      post_info: {
        title: title.slice(0, 88),
        description: `${description}\n\n${HASHTAGS}`,
      },
      source_info: {
        source: 'PULL_FROM_URL',
        photo_cover_index: 0,
        photo_images: imageUrls,
      },
      post_mode: 'MEDIA_UPLOAD',
      media_type: 'PHOTO',
    }),
  });
  const data = await res.json();
  if (!res.ok || data.error?.code !== 'ok') {
    throw new Error(`TikTok Publish Failed: ${JSON.stringify(data)}`);
  }
  console.log('TikTok English Draft Sent Successfully:', data);
}

function buildInstagramCaption(lesson) {
  return [
    lesson.title,
    '',
    lesson.description,
    '',
    '📌 احفظ المنشور للمراجعة، واكتب إجابتك في التعليقات.',
    '📚 كتبي لتعلم الإنجليزية، الرابط في البايو.',
    '',
    HASHTAGS,
  ].filter((line, index, lines) => line || (index > 0 && lines[index - 1])).join('\n');
}

async function main() {
  if (!['tiktok', 'instagram'].includes(TARGET_PLATFORM)) {
    throw new Error(`Unsupported TARGET_PLATFORM: ${TARGET_PLATFORM}`);
  }

  // Validate Instagram credentials before spending a Gemini generation.
  const instagramConfig = IS_INSTAGRAM && !DRY_RUN
    ? await validateInstagramConfig()
    : null;
  if (instagramConfig?.username) {
    console.log(`Instagram target account: @${instagramConfig.username}`);
  }

  const history = loadHistory();
  const lessonId = `${IS_INSTAGRAM ? 'Lesson_EN_IG_' : 'Lesson_EN_'}${String(history.nextNumber).padStart(2, '0')}_${Date.now()}`;
  const theme = APPROVED_THEMES[history.themeIndex % APPROVED_THEMES.length];
  const hookStyle = IS_INSTAGRAM
    ? FORMAT_STYLES[history.nextNumber % FORMAT_STYLES.length]
    : READING_HOOK_STYLES[history.nextNumber % READING_HOOK_STYLES.length];

  console.log(`Generating ${lessonId} with theme: ${theme}`);
  const lesson = await generateEnglishLessonWithGemini(history.usedTopics, history.usedWords, hookStyle);

  const outDir = path.join(OUTPUT_ROOT, lessonId);
  assertNoLeakedMarkers([lesson.title, lesson.description, ...lesson.slides]);
  const files = await renderSlidesToJpg(lesson.slides, theme, buildPromoConfig(), outDir);

  if (DRY_RUN) {
    console.log(`Dry run only: rendered ${files.length} slides in ${outDir}; nothing was pushed or published.`);
    if (IS_INSTAGRAM) console.log(`Caption preview:\n${buildInstagramCaption(lesson)}`);
    return;
  }

  gitPush([outDir], `Add English slides for ${lessonId}`);

  const imageUrls = files.map(f => `${GITHUB_PAGES_BASE}/${OUTPUT_ROOT}/${lessonId}/${f}`);
  await waitForGitHubPages(imageUrls[0]);
  if (IS_INSTAGRAM) {
    // Instagram fetches every carousel image, so verify the whole set.
    for (const imageUrl of imageUrls.slice(1)) await waitForGitHubPages(imageUrl);
  }

  if (IS_INSTAGRAM) {
    await publishCarouselToInstagram({
      imageUrls,
      caption: buildInstagramCaption(lesson),
      config: instagramConfig,
    });
  } else {
    const accessToken = await refreshTikTokToken();
    await sendDraftToTikTok(accessToken, lesson.title, lesson.description, imageUrls);
  }

  history.nextNumber += 1;
  history.themeIndex = (history.themeIndex + 1) % APPROVED_THEMES.length;
  history.usedTopics.push(lesson.topic);
  history.usedWords.push(...lesson.words.map(w => String(w.phrase || w.word || '').trim()).filter(Boolean));
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf8');
  gitPush([HISTORY_PATH], `Mark ${lessonId} as sent`);
}

export { FONT_FAMILY, CAIRO_FONT_FACE_CSS, buildReadingSlide, highlightVocab, isValidReadingLesson, READING_HOOK_STYLES, buildRenderHtml, renderSlidesToJpg, HASHTAGS, APPROVED_THEMES, TIKTOK_CATCHY_TITLE, buildTikTokTitleAndDescription };

const isDirectRun = process.argv[1] &&
  import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isDirectRun) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
