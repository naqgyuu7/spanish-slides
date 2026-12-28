import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';
import {
  publishCarouselToInstagram,
  publishReelToInstagram,
  validateInstagramConfig,
} from './instagram_publisher.mjs';

const {
  GEMINI_API_KEY,
  TIKTOK_CLIENT_KEY,
  TIKTOK_CLIENT_SECRET,
  TIKTOK_REFRESH_TOKEN,
} = process.env;

const GITHUB_PAGES_BASE = 'https://naqgyuu7.github.io/spanish-slides';
const TARGET_PLATFORM = String(process.env.TARGET_PLATFORM || 'tiktok').toLowerCase();
const IS_INSTAGRAM = TARGET_PLATFORM === 'instagram';
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true';
const PLATFORM_NAME = IS_INSTAGRAM ? 'إنستغرام' : 'تيك توك';
const OUTPUT_ROOT = IS_INSTAGRAM ? 'slides-instagram' : 'slides';
const INSTAGRAM_FORMAT = String(process.env.INSTAGRAM_FORMAT || 'carousel').toLowerCase();
const IS_REEL = IS_INSTAGRAM && INSTAGRAM_FORMAT === 'reel';
const WATERMARK = '@mr.spanish1229';
const HASHTAGS = '#learnspanish #تعلم_اللغة_الاسبانية #تعلم_الاسبانية_للمبتدئين #تعلم_الاسبانية #spain🇪🇸';

// خط Cairo دائماً (Akai: «اختر خط cero») — مضمّن في المستودع حتى لا يعتمد
// الرسم في GitHub Actions على الشبكة أو Google Fonts.
const FONT_FAMILY = 'Cairo';
const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fonts');
const CAIRO_FONT_FACE_CSS = [600, 700, 800].map(weight => {
  const file = path.join(FONT_DIR, `cairo-${weight}.woff2`);
  const b64File = `${file}.b64`;
  // Prefer the bundled woff2 file path; the .b64 text copy is what travels
  // through text-only pushes, so fall back to an inline data URI from it.
  const src = fs.existsSync(file)
    ? `url('${pathToFileURL(file).href}')`
    : fs.existsSync(b64File)
      ? `url('data:font/woff2;base64,${fs.readFileSync(b64File, 'utf8').replace(/\s+/g, '')}')`
      : '';
  if (!src) return '';
  return `@font-face { font-family: 'Cairo'; src: ${src} format('woff2'); font-weight: ${weight}; font-style: normal; font-display: swap; }`;
}).filter(Boolean).join('\n  ');

// TikTok: all light backgrounds rotating (Akai 2026-12-19: «ارجع
// الخلفيات كلها») — previous light themes plus white dotted and
// creamy dotted «كريمي منقّط»; no black/dark slides (2026-12-15).
// Instagram keeps the full rotation including dark themes.
const LIGHT_THEMES = ['easynotes', 'lined-cream', 'dots-gray', 'lined-blue', 'paper-warm', 'cream-dashed'];
const DARK_THEMES = ['dark-grid', 'dark-dots', 'dark-check', 'dark'];
// Akai 2026-12-27: restore his 6 light backgrounds rotation on TikTok AND
// Instagram (white dotted + sky lined included); no dark slides.
const APPROVED_THEMES = LIGHT_THEMES;

// قوالب هوك على نهج المنشورات المثبتة الناجحة (Akai 2026-12-19):
// المثبتة 155K/233.6K/146K بدأت بوعد أو موقف، والحديثة 676/527/308
// بدأت باسم الدرس. الهوك وعد أو موقف حقيقي دائماً، لا اسم قاعدة أبداً.
const HOOK_STYLES = [
  'لو أوقفك شرطي في إسبانيا، احفظ هذه الجمل قبل أن تسافر 🚨🇪🇸',
  'تعرف تقول «أنا جائع» بالإسبانية... لكن هل تعرف تطلب أكلك؟ 🇪🇸',
  '10 كلمات إسبانية سريعة وسهلة للمبتدئين ⚡🇪🇸',
  'كيف تنطق الحروف التي يتغير صوتها في الإسبانية؟ 🇪🇸',
  'في مطعم في مدريد: جمل تنقذك من أول مرة 🇪🇸',
  'لا تقل «أنا جائع» بطريقة خاطئة! 🇪🇸',
  'احفظها كلها في دقيقة واحدة، دون جدول طويل 🇪🇸',
  'وصلت إلى الفندق ولا تعرف ماذا تقول؟ ابدأ بهذه الجمل 🇪🇸',
];
const PINNED_TITLE_RULES = `قاعدة العناوين المثبتة الناجحة (Akai 2026-12-19، إلزامية):
- coverHook وأول سطر في description: وعد واضح أو موقف حقيقي يعيشه المشاهد (مطعم، شرطة، فندق، مطار، سوق)، وممنوع نهائياً أن يبدأ أيٌّ منهما باسم الدرس أو القاعدة أو التصريف (لا «تصريف أفعال...» ولا «الفرق بين...» ولا «ضمائر الفاعل...»).
- catchyTitle عنوان جذاب مختلف تماماً عن coverHook: لا يعيد صياغته ولا يشاركه عباراته، ويصلح لخانة Add a catchy title.
- title هو نفس catchyTitle حرفياً.`;

const THEMES_CSS = `
  .theme-easynotes { background-color:#e6ecf6; background-image:radial-gradient(rgba(30,58,138,.045) 1px,transparent 0),radial-gradient(rgba(15,23,42,.035) 1px,transparent 0),linear-gradient(180deg,rgba(255,255,255,.35) 0%,rgba(226,234,248,.2) 100%); background-size:16px 16px,24px 24px,100% 100%; background-position:0 0,8px 8px,0 0; color:#182232; }
  .theme-paper-warm { background-color:#eceae5; background-image:radial-gradient(rgba(87,83,78,.055) 1px,transparent 0),radial-gradient(rgba(120,113,108,.04) 1px,transparent 0); background-size:14px 14px,22px 22px; background-position:0 0,7px 7px; color:#1c1917; }
  .theme-dots-gray { background-color:#ffffff; background-image:radial-gradient(rgba(148,163,184,.35) 3px,transparent 3px); background-size:36px 36px; background-position:0 0,18px 18px; color:#182232; }
  .theme-cream-dashed { background-color:#fdf9ef; background-image:radial-gradient(rgba(196,170,128,.48) 1.2px,transparent 1.2px),linear-gradient(to right,rgba(214,191,152,.25) 1px,transparent 1px),linear-gradient(to bottom,rgba(214,191,152,.25) 1px,transparent 1px); background-size:10px 10px,40px 40px,40px 40px; color:#261d12; }
  .theme-lined-blue { background-color:#ffffff; background-image:repeating-linear-gradient(to bottom,transparent,transparent 33px,rgba(147,197,253,.55) 33px,rgba(147,197,253,.55) 34.5px); color:#182232; }
  .theme-lined-cream { background-color:#fffaf0; background-image:repeating-linear-gradient(to bottom,transparent,transparent 33px,rgba(217,188,145,.45) 33px,rgba(217,188,145,.45) 34.5px); color:#23190f; }
  .theme-dark { background-color:#111827; background-image:radial-gradient(rgba(255,255,255,.05) 1px,transparent 0); background-size:20px 20px; color:#f8fafc; }
  .theme-dark-dots { background-color:#141518; background-image:radial-gradient(rgba(255,255,255,.16) 1.25px,transparent 1.25px); background-size:26px 26px; color:#f8fafc; }
  .theme-dark-grid { background-color:#181a1f; background-image:linear-gradient(to right,rgba(255,255,255,.07) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,.07) 1px,transparent 1px); background-size:32px 32px; color:#f8fafc; }
  .theme-dark-check { background-color:#13151a; background-image:linear-gradient(45deg,rgba(255,255,255,.035) 25%,transparent 25%,transparent 75%,rgba(255,255,255,.035) 75%,rgba(255,255,255,.035)),linear-gradient(45deg,rgba(255,255,255,.035) 25%,transparent 25%,transparent 75%,rgba(255,255,255,.035) 75%,rgba(255,255,255,.035)); background-size:64px 64px; background-position:0 0,32px 32px; color:#f8fafc; }
`;

const HISTORY_PATH = 'history.json';

const BASE_USED_TOPICS = [
  'أهم 20 صفة وعكسها بالإسبانية',
  'الفرق بين Ser و Estar في الإسبانية',
  'أسماء الإشارة في الإسبانية (Este و Ese و Aquel)',
  'الفرق بين Pero و Sino',
  'الفرق بين Oír و Escuchar',
  'الفرق بين Después و Luego',
  'الفرق بين Ver و Mirar',
  'الفرق بين Traer و Llevar (أحضر لي وسآخذ هذا)',
  'الفرق بين Saber و Conocer',
  'الفرق بين Preguntar و Pedir',
  'الفرق بين Por و Para',
  'الفرق بين Muy و Mucho',
  'تصريف الأفعال في الأزمنة الأربعة (Comer و Vivir)',
  'الفرق بين الأزمنة الأساسية في الإسبانية',
  'أسماء أفراد العائلة بالإسبانية',
  'الملابس والألوان بالإسبانية',
  'شهور السنة والفصول وتاريخ الميلاد بالإسبانية',
  'أيام الأسبوع والأرقام بالإسبانية',
  'أهم 10 جمل للمبتدئين في الإسبانية',
  'الفرق بين Quedar و Quedarse',
  'النبرة في الإسبانية La Tilde (Él/El و Tú/Tu و Mí/Mi)',
  'الفرق بين Por qué و Porque',
  'الفرق بين Ya و Todavía',
  'الفرق بين Hay و Está',
  'كيف تسأل عن الاتجاهات في الشارع بالإسبانية',
  'حروف الجر Por و En و A',
  'صفات وضمائر الملكية في الإسبانية',
  'التسوق وشراء الملابس بالإسبانية',
  '5 قواعد ذهبية لبناء أي جملة بالإسبانية',
];

function loadHistory() {
  if (fs.existsSync(HISTORY_PATH)) {
    const h = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
    return {
      nextNumber: h.nextNumber ?? 2,
      themeIndex: h.themeIndex ?? 0,
      usedTopics: Array.isArray(h.usedTopics) ? h.usedTopics : [...BASE_USED_TOPICS],
    };
  }
  return {
    nextNumber: 2,
    themeIndex: 0,
    usedTopics: [...BASE_USED_TOPICS],
  };
}

function fixArabicConjunctionSpacing(text) {
  return String(text || '').replace(/(^|\s)و(?=[A-Za-zÀ-ÖØ-öø-ÿ(])/g, '$1و ');
}

function normalizeNewlines(text) {
  let s = String(text || '');
  // معالجة فواصل الأسطر المهروبة مثل \n أو \\n وتحويلها إلى أسطر حقيقية
  for (let i = 0; i < 3; i++) {
    s = s
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\n')
      .replace(/\\t/g, ' ');
  }
  return s.replace(/\r\n?/g, '\n');
}

// إسبانية إسبانيا فقط (Akai): استبدالات حتمية لمفردات أمريكا اللاتينية
// الشائعة قبل أي تدقيق، حتى لا تصل إلى مسودة أبداً.
function enforceSpainVocabulary(text) {
  return String(text || '')
    .replace(/\bjugo\b/gi, m => m[0] === 'J' ? 'Zumo' : 'zumo')
    .replace(/\bjugos\b/gi, m => m[0] === 'J' ? 'Zumos' : 'zumos')
    .replace(/\bcarro\b/gi, m => m[0] === 'C' ? 'Coche' : 'coche')
    .replace(/\bcarros\b/gi, m => m[0] === 'C' ? 'Coches' : 'coches')
    .replace(/\bcelular\b/gi, m => m[0] === 'C' ? 'Móvil' : 'móvil')
    .replace(/\bcomputadora\b/gi, m => m[0] === 'C' ? 'Ordenador' : 'ordenador');
}

function cleanSlideText(text) {
  return enforceSpainVocabulary(fixArabicConjunctionSpacing(normalizeNewlines(text)))
    .replace(/`/g, '')
    .replace(/[ \t]*[-–—|]?[ \t]*\b(?:Nivel|Level)[ \t]+[A-C][12]\b/gi, '')
    .replace(/\([ \t]*\)/g, '')
    .replace(/[ \t]+\)/g, ')')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function loadBookCoverDataUri(baseName) {
  const exts = ['.jpg', '.jpeg', '.png', '.webp'];
  for (const ext of exts) {
    const fullPath = path.join('books', `${baseName}${ext}`);
    if (fs.existsSync(fullPath)) {
      const buf = fs.readFileSync(fullPath);
      const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
      return `data:${mime};base64,${buf.toString('base64')}`;
    }
  }
  return '';
}

// Lesson74 (2026-12-20) failed visual QA twice: cover hook title too
// long (>80 chars with '# '). Shorten deterministically at a word
// boundary so '# ' + hook always fits the one-line title limit.
const COVER_HOOK_MAX_CHARS = 76;
function shortenCoverHook(hook, maxChars = COVER_HOOK_MAX_CHARS) {
  const text = String(hook || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxChars) return text;
  let cut = text.slice(0, maxChars + 1);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > maxChars * 0.5) cut = cut.slice(0, lastSpace);
  else cut = text.slice(0, maxChars);
  cut = cut.replace(/[\s،,؛:—\-]+$/u, '').trim();
  // Drop dangling connectors/demonstratives left by the cut (e.g. «احفظ هذه»).
  while (/\s+(و|أو|ثم|في|من|إلى|على|هذه|هذا|تلك|ذلك|احفظ|تعلّم|تعلم)$/u.test(cut)) {
    cut = cut.replace(/\s+(و|أو|ثم|في|من|إلى|على|هذه|هذا|تلك|ذلك|احفظ|تعلّم|تعلم)$/u, '').replace(/[\s،,؛:—\-]+$/u, '').trim();
  }
  return cut;
}

// الشريحة 1: الغلاف النصي المعتمد
function buildCoverSlide(coverHook, slot) {
  const cleanHook = shortenCoverHook(cleanSlideText(
    String(coverHook || '').replace(/@@|==|~~|\+\+|^\s*#+\s*/g, '').replace(/\n+/g, ' ').trim()
  ));
  // Akai 2026-12-20 sentences/conversations slot (2nd daily): cover
  // @@محادثات إسبانية للمبتدئين 🇪🇸@@ yellow/pistachio + mint swipe line.
  if (!IS_INSTAGRAM && slot === 1) {
    return [
      '## @@محادثات إسبانية للمبتدئين 🇪🇸@@',
      '',
      `# ${cleanHook}`,
      '',
      '~~اسحب لليسار لقراءة المحادثات~~',
    ].join('\n');
  }
  return [
    '## @@تعلم اللغة الإسبانية 🇪🇸@@',
    '',
    `# ${cleanHook}`,
    '',
    IS_INSTAGRAM ? '~~اسحب لليسار 👈~~' : '~~اسحب لليسار للبدء~~',
  ].join('\n');
}

// نص خفيف لتوجيه المشاهدين للكتاب في البايو (قرار Akai 2026-12-15):
// سطر واحد بلا غلاف ولا سعر ولا دعوة شراء.
// Akai 2026-12-20: نص الإعلان يذكر الكتاب المصمم مع النطق بالعربي.
const BIO_BOOK_LINE = '📚 كتاب «الإسبانية من الصفر إلى الطلاقة» مع النطق بالعربي في البايو';
// Akai 2026-12-20: شريحة التصويت الأخيرة بنصه حرفياً، بلا سطر مشاركة
// وبلا سطر الإعلان الصغير القديم (النص أدناه هو الإعلان الوحيد، مرة واحدة).
const VOTING_BOOK_TEXT = '==كتاب الإسبانية من الصفر إلى الطلاقة==\n50 درسًا من ==A1 إلى C1==: قواعد وحوارات وتمارين ونطق بالعربية.';
const VOTING_CTA_LINE = '~~الرابط في البايو — ابدأ اليوم 👇~~';

// العدد الترتيبي العربي لعنوان «ما هو الدرس ... الذي تريده من الصفر؟»
function arabicOrdinal(n) {
  const ones = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع'];
  const tens = ['', 'العاشر', 'العشرون', 'الثلاثون', 'الأربعون', 'الخمسون', 'الستون', 'السبعون', 'الثمانون', 'التسعون'];
  n = Math.trunc(Number(n));
  if (!Number.isFinite(n) || n < 1) return 'الخامس';
  if (n > 99) return String(n);
  if (n < 10) return ones[n];
  if (n === 10) return 'العاشر';
  if (n < 20) return (n === 11 ? 'الحادي' : ones[n - 10].replace(/^ال/, 'ال')) + ' عشر';
  const o = n % 10, t = Math.floor(n / 10);
  return o === 0 ? tens[t] : (o === 1 ? 'الحادي' : ones[o]) + ' و' + tens[t];
}

// الشريحة 7: التصويت والتفاعل فقط
// variant: 'legacy' (إنستغرام، كما هو دون تغيير) أو 'tiktok-value'
// (مسودة قيمة خالصة: خيارا التصويت Sí / No بقرار Akai 2026-12-15، ولا إشارة لأي شريحة ترويجية)
// أو 'tiktok-promo' (مسودة الكلمات مع الشريحة الترويجية الناعمة بعدها).
function shortVotingTopic(raw, fallback) {
  // اسم موضوع قصير فقط: ما قبل النقطتين، بلا وصف طويل يلتفّ بشكل ملخبط
  let t = cleanSlideText(raw || fallback).replace(/\n+/g, ' ').split(/[:：]/)[0].trim();
  t = t.replace(/^[()«»"']+|[()«»"']+$/g, '').trim();
  if (t.length > 30) {
    t = t.slice(0, 30).replace(/\s+\S*$/, '').trim();
  }
  return t || fallback;
}

function votingTopic(raw, fallback) {
  // موضوع وصفي كامل كما في مثال Akai (قد يحوي نقطتين داخل قوسين)،
  // بلا قصّ عند أول نقطتين؛ حدّ طول فقط حتى لا تزدحم الشريحة.
  let t = cleanSlideText(raw || fallback).replace(/\n+/g, ' ').trim();
  t = t.replace(/^[()«»"']+|[()«»"']+$/g, '').trim();
  if (t.length > 78) t = t.slice(0, 78).replace(/\s+\S*$/, '').trim();
  return t || fallback;
}

function buildVotingSlide(lesson, variant = 'legacy', lessonNumber, slot) {
  // Akai 2026-12-27: strong clear vote — Sí = daily ready conversations,
  // No = simplified grammar & tenses. Big Sí/No, comment CTA, catchy short book text.
  // Dynamic per Akai 2026-12-27 «على حسب الدرس التالي»: Sí = next
  // conversation topic in queue, No = next grammar/tenses topic.
  const convTopic = shortVotingTopic(lesson.nextOption1, 'محادثات يومية جاهزة');
  const gramTopic = shortVotingTopic(lesson.nextOption2, 'قواعد وأزمنة مبسّطة');
  const voteLines = [
    `>> ~~(Sí)~~ محادثات: ${convTopic}`,
    'جمل جاهزة تستعملها كل يوم، وتتحدث بها بثقة في مواقف حقيقية',
    `>> ~~(No)~~ قواعد وأزمنة: ${gramTopic}`,
    'افهم القاعدة خطوة بخطوة، بأمثلة سهلة وتمارين قصيرة تثبّت الدرس',
    '==صوّت الآن في التعليقات 👇==',
  ];
  if (variant === 'legacy') {
    // Instagram light: same vote, no book text (books slide follows), save line.
    return [
      '# ==ما الدرس التالي ؟==',
      '',
      ...voteLines,
      '',
      '📌 احفظ الدرس للرجوع إليه لاحقاً',
      'واسحب للشريحة الأخيرة 👈',
    ].join('\n');
  }
  return [
    '# ==ما الدرس التالي ؟==',
    '',
    ...voteLines,
    '',
    VOTING_BOOK_TEXT,
    VOTING_CTA_LINE,
  ].join('\n');
}


// شريحة إنستغرام الأخيرة (قرار Akai 2026-12-15): إعلان خفيف للكتب
// نصيًا بنفس تصميم الشرائح، بلا صورة غلاف وبلا سعر وبلا دعوة شراء.
function buildInstagramBooksSlide() {
  return [
    '# ==📚 الإسبانية من الصفر إلى الطلاقة==',
    '',
    'كتابي الكامل لتعلم الإسبانية خطوة بخطوة، من أول حرف حتى الطلاقة، للمراجعة في أي وقت.',
    '',
    '~~الرابط في البايو 🔗~~',
  ].join('\n');
}

// Pure ranking, exported for tests: Flash (high quota) before Pro,
// newer versions first within a tier, lite/preview last.
function rankGeminiModels(models) {
  const score = (name) => {
    let s = 0;
    const verMatch = name.match(/gemini-(\d+)(?:\.(\d+))?/i);
    if (verMatch) {
      s += parseInt(verMatch[1], 10) * 1000 + parseInt(verMatch[2] || '0', 10) * 100;
    }
    if (/flash/i.test(name)) s += 100000;
    if (/lite/i.test(name)) s -= 5000;
    if (/preview|exp/i.test(name)) s -= 5;
    if (/-\d{3}$|-\d{2}-\d{4}$/.test(name)) s -= 2;
    return s;
  };
  return [...models].sort((a, b) => score(b) - score(a));
}

async function getAvailableGeminiModels() {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${GEMINI_API_KEY}`,
    { signal: AbortSignal.timeout(30000) }
  );
  if (!res.ok) throw new Error(`ListModels Error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const models = (data.models || [])
    .filter(m =>
      m.supportedGenerationMethods?.includes('generateContent') &&
      /^models\/gemini-/i.test(m.name) &&
      !/(embedding|imagen|veo|tts|audio|image|live|robotics|computer-use|gemma|learnlm|aqa|transcribe|translate|nano|banana)/i.test(m.name)
    )
    .map(m => m.name);

  // Flash models first: far higher free-tier quota than Pro. Run #55
  // (2026-12-15) died because Pro models exhausted quota (retry ~18h)
  // and proofread only tried the top Pro models. Pro stays as fallback.
  const fallbacks = ['models/gemini-2.5-flash', 'models/gemini-2.0-flash'];
  for (const f of fallbacks) if (!models.includes(f)) models.push(f);
  return rankGeminiModels(models);
}

const TOPIC_POOL = [
  'تصريف الفعل في الأزمنة الثلاثة: الماضي والحاضر والمستقبل (hablé / hablo / hablaré)',
  'الأزمنة الثلاثة: الماضي والحاضر والمستقبل بأمثلة بسيطة',
  'التحية والتعارف: Hola و Buenos días و ¿Cómo te llamas؟',
  'الفرق بين Ser و Estar للمبتدئين',
  'أدوات التعريف El و La و Los و Las',
  'المذكر والمؤنث في الأسماء الإسبانية',
  'الجمع البسيط بإضافة s و es',
  'الأرقام من 1 إلى 20',
  'أيام الأسبوع والشهور',
  'أفراد العائلة',
  'الألوان الأساسية',
  'الطعام والشراب في المطعم',
  'طلب شيء بأدب: Quiero و Por favor و Gracias',
  'الاتجاهات: يمين ويسار وأمام وخلف',
  'فعل Tener: العمر والجوع والعطش',
  'ضمائر الفاعل Yo و Tú و Él و Ella',
  'تصريف الأفعال المنتظمة المنتهية بـ ar في الحاضر',
  'تصريف الأفعال المنتظمة المنتهية بـ er و ir في الحاضر',
  'الفرق بين Muy و Mucho',
  'الفرق بين Hay و Está',
  'حروف الجر En و De و A و Con',
  'الملكية: Mi و Tu و Su',
  'هذا وهذه: Este و Esta و Esto',
  'الوقت: كم الساعة؟',
  'الطقس: Hace calor و Hace frío',
  'في المطار: عبارات أساسية للمسافر',
  'في الفندق: الحجز والغرفة',
  'في السوق: كم الثمن؟',
  'أعضاء الجسم',
  'الملابس الأساسية',
  'وسائل النقل',
  'أماكن المدينة: مستشفى وصيدلية ومحطة',
  'فعل Ir: الذهاب إلى مكان',
  'فعل Querer: أريد أن...',
  'فعل Poder: أستطيع أن...',
  'السؤال بـ ¿Dónde؟ و ¿Cuándo؟ و ¿Cómo؟',
  'النفي بـ No قبل الفعل',
  'الفرق بين Bueno و Bien',
  'الفرق بين Grande و Pequeño وعكسها من الصفات',
  'الروتين اليومي: أستيقظ وأعمل وأنام',
  'الهوايات: Me gusta',
  'الفرق بين También و Tampoco',
  'عبارات المجاملة: Perdón و Disculpe و De nada',
  'في الصيدلية: عندي ألم',
  'المهن الأساسية',
  'البيت وغرفه',
  'الحيوانات الأليفة',
  'الفواكه والخضار',
  'المشروبات: ماء وقهوة وعصير',
  'الفرق بين Aquí و Allí',
  'الفرق بين Ahora و Hoy و Mañana',
  'أسماء البلدان والجنسيات',
];

function pickTopic(usedTopics) {
  const used = new Set(usedTopics.map(t => String(t).trim()));
  const fresh = TOPIC_POOL.filter(t => !used.has(t));
  if (fresh.length) return fresh[0];
  return TOPIC_POOL[usedTopics.length % TOPIC_POOL.length];
}

// ترتيب المسودات الثلاث اليومية بقرار Akai (2026-12-14):
// الأولى قواعد، الثانية جمل أو محادثات، الأخيرة كلمات أو أهم الجمل.
// الجمهور المستهدف دائماً: المبتدئون.
const DRAFT_FORMATS = [
  'مسودة قواعد: قاعدة واحدة مبسطة للمبتدئين بشرح قصير وأمثلة قليلة واضحة، دون تعقيد أو استثناءات كثيرة. ممنوع نهائياً أي صورة أو علامة [[IMG:...]] في هذه المسودة.',
  'مسودة جمل ومحادثات: محادثة يومية قصيرة أو جمل كاملة للمبتدئين في موقف واحد، قابلة للاستعمال فوراً، مع الترجمة والنطق لكل جملة. ممنوع نهائياً أي صورة أو علامة [[IMG:...]] في هذه المسودة.',
  'مسودة كلمات وأهم الجمل: أهم الكلمات والجمل اليومية القصيرة للمبتدئين في موضوع واحد، كل كلمة وجملة بترجمتها ونطقها. في هذه المسودة فقط، ضع بعد كل كلمة في سطر مستقل علامة صورة حقيقية توضح معناها بهذا الشكل بالضبط: [[IMG:house]] حيث الكلمة داخل العلامة هي اسم الشيء بالإنجليزية (مثل [[IMG:car]] أو [[IMG:apple]]). صورة واحدة لكل كلمة، ولا تستعمل الإيموجي. لا تضع علامات الصور في مسودتي القواعد والمحادثات.',
];
function draftSlotIndex(lessonNumber) {
  return (lessonNumber - 1) % 3;
}
// الخانة تُحسم بالوقت/الإدخال لا برقم الدرس وحده، حتى لا ينكسر الترتيب
// (قواعد 13:47، جمل/محادثات 16:47، كلمات 18:47 UTC؛ المغرب UTC+0
// والسعودية UTC+3) إذا سقط تشغيل مجدول أو أطلقه مشغّل Cloudflare
// الاحتياطي بمدخل slot صريح. إنستغرام يبقى على تناوب رقم الدرس كما هو.
const SLOT_BY_NAME = { grammar: 0, sentences: 1, words: 2 };
const SLOT_BY_UTC_HOUR = { 13: 0, 16: 1, 18: 2 };
function resolveDraftSlotIndex(lessonNumber, now = new Date()) {
  if (IS_INSTAGRAM) return draftSlotIndex(lessonNumber);
  const named = SLOT_BY_NAME[String(process.env.LESSON_SLOT || '').toLowerCase()];
  if (named !== undefined) return named;
  if (process.env.GITHUB_EVENT_NAME === 'schedule') {
    const byHour = SLOT_BY_UTC_HOUR[now.getUTCHours()];
    if (byHour !== undefined) return byHour;
  }
  return draftSlotIndex(lessonNumber);
}
function draftFormat(slot) {
  // Akai 2026-12-20: لا صور في شرائح تيك توك إطلاقاً، بما فيها الكلمات.
  // إنستغرام يبقى كما هو (صور الكلمات فقط).
  if (!IS_INSTAGRAM && slot === 2) {
    return 'مسودة كلمات وأهم الجمل: أهم الكلمات والجمل اليومية القصيرة للمبتدئين في موضوع واحد، كل كلمة وجملة بترجمتها ونطقها. ممنوع نهائياً أي صورة أو علامة [[IMG:...]] في هذه المسودة وفي كل مسودات تيك توك.';
  }
  return DRAFT_FORMATS[slot];
}

// سلاسل المنشورات المثبتة الناجحة (Akai 2026-12-19): إعادة نفس الصيغ
// الثلاث بمحتوى جديد كل مرة. الجمل = مواقف في إسبانيا، الكلمات =
// 10 كلمات، والقواعد تتناوب بين درس قواعد وأسرار النطق.
const SITUATION_SERIES = ['أوقفك شرطي في الشارع','طلب الطعام في مطعم','حجز غرفة في فندق','في المطار عند الجوازات','شراء تذكرة قطار','سؤال عن الاتجاهات في مدريد','في الصيدلية وأنت مريض','التسوق وسؤال عن الثمن','ركوب سيارة أجرة','في المستشفى','حجز طاولة بالهاتف','ضاع جواز سفرك'];
const TEN_WORDS_SERIES = ['كلمات المطعم والطعام','كلمات السفر والمطار','كلمات الفندق','كلمات السوق والتسوق','كلمات الجسم والصحة','كلمات البيت','كلمات المدينة والاتجاهات','كلمات الوقت والأيام','كلمات العائلة','كلمات الملابس','كلمات الطقس','كلمات العمل والمهن'];
const PRONUNCIATION_SERIES = ['حرفا C و Z وصوت الثاء','حرف G قبل e و i','حرف J القوي','حرف H الصامت','حرفا B و V','حرف Ñ','حرفا LL و Y','حرف R و RR','الحروف المتحركة الخمسة','حرفا D و T في آخر الكلمة','حرفا P و B','النبرة وعلامة الهمزة فوق الحرف'];
function pickUnusedSeriesItem(pool, usedTopics) {
  const used = new Set((usedTopics || []).map(t => String(t)));
  const fresh = pool.filter(item => ![...used].some(t => t.includes(item)));
  if (fresh.length) return fresh[0];
  return pool[used.size % pool.length];
}
function seriesForLesson(lessonNumber, usedTopics = [], slot = resolveDraftSlotIndex(lessonNumber)) {
  if (IS_INSTAGRAM) return null;
  if (slot === 1) {
    const item = pickUnusedSeriesItem(SITUATION_SERIES, usedTopics);
    return { name: 'مواقف في إسبانيا', topic: `سلسلة مواقف في إسبانيا: ${item}`,
      instruction: `هذه حلقة من سلسلة «مواقف في إسبانيا»: كل العبارات والمحادثة من موقف واحد حقيقي هو «${item}»، بجمل جديدة لم تُستعمل في حلقات سابقة، والهوك يضع المشاهد داخل الموقف مباشرة.` };
  }
  if (slot === 2) {
    const item = pickUnusedSeriesItem(TEN_WORDS_SERIES, usedTopics);
    return { name: '10 كلمات', topic: `سلسلة 10 كلمات: ${item}`,
      instruction: `هذه حلقة من سلسلة «10 كلمات»: عشر كلمات بالضبط في موضوع «${item}»، كلمات جديدة لم تُستعمل في حلقات سابقة، والهوك يعد بعشر كلمات سريعة وسهلة للمبتدئين.` };
  }
  // Akai 2026-12-19: طبّق قاعدة التصريف في الدرس القادم — أول درس
  // قواعد من الدرس 71 هو تصريف بكل الضمائر، مرة واحدة حتى يُستعمل.
  if (lessonNumber >= 71 && !(usedTopics || []).some(t => String(t).includes(NEXT_CONJUGATION_TOPIC))) {
    return { name: 'تصريف بكل الضمائر', topic: NEXT_CONJUGATION_TOPIC,
      instruction: `هذا درس تصريف: فعل hablar في ثلاثة أزمنة، كل زمن شريحة واحدة كاملة بكل الضمائر الثمانية (yo وtú وusted وél/ella وnosotros/as وvosotros/as وustedes وellos/ellas): شريحة الحاضر ثم شريحة الماضي ثم شريحة المستقبل، سطر مرتب لكل ضمير مع التصريف والنطق، ثم أمثلة قصيرة ومراجعة.` };
  }
  const grammarCycle = Math.floor((lessonNumber - 1) / 3);
  if (grammarCycle % 2 === 1) {
    const item = pickUnusedSeriesItem(PRONUNCIATION_SERIES, usedTopics);
    return { name: 'أسرار النطق', topic: `سلسلة أسرار النطق: ${item}`,
      instruction: `هذه حلقة من سلسلة «أسرار النطق»: اشرح نطق «${item}» بنفس بنية درس القواعد (قاعدة، أمثلة، أخطاء شائعة، محادثة، مراجعة)، بأمثلة جديدة، والهوك سؤال أو وعد عن النطق الصحيح لا اسم الدرس.` };
  }
  return null;
}
const CATCHY_TITLE_FALLBACKS = [
  'تعلم اسباني 🇪🇸 جمل تنقذك في إسبانيا',
  'تعلم اسباني 🇪🇸 احفظها قبل سفرك',
  'تعلم اسباني 🇪🇸 كلمات تستعملها كل يوم',
  'تعلم اسباني 🇪🇸 انطقها صح من أول مرة',
];
function normalizeTitleForCompare(text) {
  return String(text || '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}
function ensureDistinctCatchyTitle(catchyTitle, coverHook, lessonNumber = 1) {
  const catchy = cleanSlideText(catchyTitle || '').replace(/\n+/g, ' ').trim();
  const a = normalizeTitleForCompare(catchy);
  const b = normalizeTitleForCompare(coverHook);
  if (catchy && a && b && a !== b && !a.includes(b) && !b.includes(a)) return catchy.slice(0, 88);
  return CATCHY_TITLE_FALLBACKS[Math.abs(lessonNumber) % CATCHY_TITLE_FALLBACKS.length];
}
function buildDescriptionWithPromiseFirstLine(description, coverHook) {
  // Akai 2026-12-27: ONE sentence above hashtags; hook in catchy title field.
  const hook = cleanSlideText(coverHook || description || '').replace(/\n+/g, ' ').trim();
  return hook.split(/(?<=[.!؟?])\s+/)[0].trim();
}
// Akai 2026-12-20: «احدف الصور من الشرائح الخاص ب تكتوك» — لا صور في
// أي مسودة تيك توك، بما فيها الكلمات. إنستغرام يبقى كما هو: الصور
// لمسودة الكلمات فقط. النموذج يضع علامات IMG أحياناً رغم التعليمات،
// فنحذفها حتمياً قبل العرض.
function stripImageMarkers(slides, slot, isInstagram = IS_INSTAGRAM) {
  // Deny by default: only Instagram's explicit words slot (2) may keep
  // images. TikTok never keeps images in any slot.
  if (isInstagram && slot === 2) return slides;
  return slides.map(slide => String(slide)
    .replace(/\[\[IMG(?:URL)?:[^\]]+\]\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim());
}
// Final gate before rendering: TikTok leaves with zero images in every
// slot (words included); Instagram grammar/sentences leave with zero.
function enforceImagePolicy(slides, slot, isInstagram = IS_INSTAGRAM) {
  const cleaned = stripImageMarkers(slides, slot, isInstagram);
  if (!(isInstagram && slot === 2) && cleaned.some(slide => /\[\[IMG(?:URL)?:/.test(String(slide)))) {
    throw new Error('Image marker survived in a no-images draft; refusing to render');
  }
  return cleaned;
}

// Akai 2026-12-19 «احفضها»: دروس التصريف بكل الضمائر في شريحة واحدة
// لكل زمن (الحاضر شريحة، الماضي شريحة، وهكذا)، سطر مرتب لكل ضمير.
const CONJUGATION_PRONOUNS = ['yo', 'tú', 'usted', 'él/ella', 'nosotros/as', 'vosotros/as', 'ustedes', 'ellos/ellas'];
const CONJUGATION_RULES = `قاعدة التصريف الإلزامية (Akai): إن كان الدرس تصريف فعل، فكل زمن في شريحة واحدة كاملة بكل الضمائر الثمانية دون استثناء وبنفس الترتيب دائماً: yo ثم tú ثم usted ثم él/ella ثم nosotros/as ثم vosotros/as ثم ustedes ثم ellos/ellas. الشريحة الأولى للزمن الأول (الحاضر)، والشريحة التالية للزمن الثاني (الماضي)، ثم المستقبل إن كان في الموضوع، وهكذا. ممنوع تقسيم ضمائر الزمن الواحد على شريحتين وممنوع الاكتفاء ببعض الضمائر. كل ضمير في سطر مستقل مرتب بهذا الشكل بالضبط: «• yo — @@[التصريف]@@ ([النطق بالتشكيل])» وبلا أسطر فارغة بين الضمائر حتى تبقى الشريحة غير مزدحمة، وعنوان الشريحة سطر واحد مثل ==الحاضر: hablar==.`;
const NEXT_CONJUGATION_TOPIC = 'تصريف فعل hablar في الحاضر والماضي والمستقبل بكل الضمائر';
function isConjugationTopic(topic) { return /تصريف/.test(String(topic || '')); }
const PRONOUN_LINE_PATTERNS = [
  /^\s*•?\s*yo\s*[—\-:]/im,
  /^\s*•?\s*t[úu]\s*[—\-:]/im,
  /^\s*•?\s*usted\s*[—\-:]/im,
  /^\s*•?\s*(?:él\/ella|ella\/él|él|ella)\s*[—\-:]/im,
  /^\s*•?\s*nosotros(?:\/as)?\s*[—\-:]/im,
  /^\s*•?\s*vosotros(?:\/as)?\s*[—\-:]/im,
  /^\s*•?\s*ustedes\s*[—\-:]/im,
  /^\s*•?\s*(?:ellos\/ellas|ellas\/ellos|ellos|ellas)\s*[—\-:]/im,
];
function pronounGroupsInSlide(slide) {
  return PRONOUN_LINE_PATTERNS.filter(re => re.test(String(slide))).length;
}
// Deterministic gate: any slide that starts listing pronouns (>=3) is a
// conjugation slide and must list ALL 8 groups; a conjugation lesson
// must contain at least one complete tense slide.
function validateConjugationSlides(slides, topic) {
  let complete = 0;
  for (const slide of slides) {
    const groups = pronounGroupsInSlide(slide);
    if (groups >= 3 && groups < CONJUGATION_PRONOUNS.length) {
      throw new Error(`Conjugation slide lists ${groups}/8 pronouns; all pronouns required in one slide per tense`);
    }
    if (groups === CONJUGATION_PRONOUNS.length) complete++;
  }
  if (isConjugationTopic(topic) && complete === 0) {
    throw new Error('Conjugation lesson has no complete all-pronouns tense slide');
  }
  return slides;
}

async function proofreadSlides(slides, title) {
  const prompt = `أنت مدقق لغوي صارم لدرس إسبانية للعرب المبتدئين. راجع الشرائح التالية وصحّح كل خطأ: قواعد الإسبانية واتفاق الجنس والعدد (mucho/mucha/muchos/muchas وغيرها)، الإملاء، الترجمة العربية، النطق العربي بالتشكيل، والعربية الركيكة أو اللهجية أو المبتذلة أو السوقية؛ الشرح بعربية فصيحة بسيطة محترمة فقط، واستبدل أي كلمة مبتذلة أو ركيكة بكلمة فصيحة واضحة. ممنوع كلمات المبالغة والتسويق مثل: السحرية، الذهبية، السر، الخارقة، المذهلة، الرائعة جداً، بلا منازع، في دقيقة واحدة، فوراً؛ استعمل وصفاً بسيطاً صادقاً بدلها. إسبانية إسبانيا فقط: zumo لا jugo، coche لا carro، patata لا papa (للبطاطس)، móvil لا celular، ordenador لا computadora، ونطق z وce وci ثاءً. اختصر أي شريحة شرح طويلة: 7 أسطر قصيرة كحد أقصى ولا يتجاوز السطر 45 حرفاً تقريباً (شرائح الأمثلة المرقمة والمحادثة مستثناة من حد الأسطر)، واكسر السطر الطويل يدوياً بسطر جديد قبل أن يصل إلى حافة الشريحة، احذف الحشو ولا تحذف المثالين. تحقق أيضاً أن عناوين الشرائح قصيرة وفي سطر واحد، وأنه لا توجد كلمات أجنبية زائدة في العناوين. احذف أي تكرار للكلمة أو النطق أو الترجمة. في شرائح التصريف احتفظ بكل الضمائر الثمانية (yo وtú وusted وél/ella وnosotros/as وvosotros/as وustedes وellos/ellas) في شريحة الزمن الواحدة ولا تحذف أي ضمير ولا تقسمها، وشريحة التصريف الكاملة (عنوان + 8 أسطر ضمائر) مستثناة من حد 7 أسطر. خيارا التصويت في أي شريحة هما Sí وNo حرفيًا، لا تستبدلهما بـ«الخيار الأول/الثاني» ولا تحذف همزة Sí. لا تغيّر البنية ولا التظليل @@...@@ و==...== و~~...~~ ولا نقاط • ولا ترقيم الأمثلة ولا أسطر >> ولا علامات الصور [[IMG:...]] ولا عدد الشرائح، ولا تضف أمثلة جديدة. أعد JSON فقط: {"slides":[...]} بنفس عدد الشرائح ونفس ترتيبها.
العنوان: ${title}
الشرائح:
${JSON.stringify(slides)}`;
  const models = await getAvailableGeminiModels();
  for (const modelName of models.slice(0, 10)) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
          }),
        }
      );
      if (!res.ok) { console.warn(`Proofread model ${modelName} -> ${res.status} (quota/error), trying next model`); continue; }
      const data = await res.json();
      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = JSON.parse(raw.replace(/^\u0060{3}(?:json)?\s*|\s*\u0060{3}$/g, '').trim());
      if (Array.isArray(parsed.slides) && parsed.slides.length === slides.length &&
          parsed.slides.every(x => typeof x === 'string' && x.trim().length > 20)) {
        console.log(`Proofread pass completed with ${modelName}`);
        return parsed.slides.map(cleanSlideText);
      }
    } catch (err) {
      console.warn(`Proofread attempt failed (${modelName}): ${err.message}`);
    }
  }
  // بقرار Akai (2026-12-14): لا نشر ولا إرسال دون تدقيق. إن تعذر التدقيق
  // يفشل التشغيل بدل إرسال درس غير مدقق.
  throw new Error('Proofread pass unavailable; aborting so no unchecked lesson is sent');
}


// Akai 2026-12-18 «لمادا مازلت تزاحم الجمل»: deterministic density guard
// for grammar slides. Long lines are broken at a space/comma before they
// reach the slide edge, and any slide over 7 non-empty lines is split at
// blank-line blocks into extra slides (grammar may reach 10 slides total).
const GRAMMAR_MAX_LINES = 7;
const GRAMMAR_MAX_LINE_CHARS = 48;
function wrapLongSlideLine(line, maxChars = GRAMMAR_MAX_LINE_CHARS) {
  const text = String(line);
  if (text.length <= maxChars || text.startsWith('[[IMG')) return [text];
  const words = text.split(/\s+/);
  const out = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > maxChars) { out.push(cur); cur = w; }
    else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) out.push(cur);
  // Avoid an orphan single short word on the last line.
  if (out.length > 1 && out[out.length - 1].split(/\s+/).length === 1 && out[out.length - 1].length < 8) {
    const prev = out[out.length - 2].split(/\s+/);
    if (prev.length > 2) out[out.length - 1] = prev.pop() + ' ' + out[out.length - 1], out[out.length - 2] = prev.join(' ');
  }
  return out;
}
function splitCrowdedSlides(slides, { maxLines = GRAMMAR_MAX_LINES, maxSlides = 8 } = {}) {
  const out = [];
  for (const slide of slides) {
    const rawLines = String(slide).split('\n');
    // Akai format: numbered-example and dialogue slides stay whole (font auto-shrinks), like his Slides Studio result.
    if (!IS_INSTAGRAM && (rawLines.some(l => /^\s*\d+\.\s/.test(l)) || rawLines.filter(l => l.includes('الترجمة:')).length >= 3)) { out.push(slide); continue; }
    const lines = rawLines.flatMap(l => l.trim() && !/@@|==|~~/.test(l) ? wrapLongSlideLine(l) : [l]);
    const blocks = [];
    let block = [];
    for (const l of lines) {
      if (!l.trim()) { if (block.length) blocks.push(block), block = []; }
      else block.push(l);
    }
    if (block.length) blocks.push(block);
    let cur = [];
    const flush = () => { if (cur.length) out.push(cur.map(b => b.join('\n')).join('\n\n')), cur = []; };
    for (const b of blocks) {
      if (pronounGroupsInSlide(b.join('\n')) >= 6) {
        // Conjugation slide: all pronouns of one tense stay in ONE slide.
        flush(); out.push(b.join('\n'));
      } else if (b.length > maxLines) {
        flush();
        for (let i = 0; i < b.length; i += maxLines) out.push(b.slice(i, i + maxLines).join('\n'));
      } else if (cur.flat().length + b.length > maxLines) { flush(); cur = [b]; }
      else cur.push(b);
    }
    flush();
  }
  return out.slice(0, maxSlides);
}


// Akai 2026-12-20: الترجمة/النطق ملونتان في كل الخانات — الترجمة سماوي
// ~~الترجمة:~~ والنطق بيستاج @@النطق:@@، بما فيها الأمثلة
// المرقمة والمحادثة. حتمي هنا حتى لو نسي النموذج التظليل.
function colorizeLabels(slides) {
  return slides.map(slide => String(slide)
    .replace(/^الترجمة:/gm, '~~الترجمة:~~')
    .replace(/^النطق:/gm, '@@النطق:@@'));
}

// Run108/109 (2026-12-28): inner title wrapped even at 28px floor —
// measured «الدرس التاسع: في السوق: كم الثمن؟» (33 chars) = 473px at
// 28px Cairo 800 vs 468px box. Title box widened to 516px in CSS and
// render-fit shrinks to measured width; here cap visible title at 34
// chars, dropping a «الدرس <ordinal>:» prefix first so the topic stays.
function fitSlideTitles(slides) {
  return slides.map(slide => String(slide).split('\n').map(line => {
    const m = line.match(/^(#{1,2}\s+)(~~|==|@@)?(.+?)(~~|==|@@)?\s*$/);
    if (!m || line.includes('ما الدرس التالي')) return line;
    let text = m[3].replace(/@@|==|~~/g, '').trim();
    if (text.length <= 34) return line;
    text = text.replace(/^الدرس\s+[^:：]{1,24}[:：]\s*/u, '');
    if (text.length > 34) text = shortenCoverHook(text, 34);
    const mark = m[2] || '~~';
    return `${m[1]}${mark}${text}${mark}`;
  }).join('\n'));
}

// Run111 (2026-12-28): slide 2 was a lone section heading (model put
// the heading on its own slide, content on the next; splitCrowdedSlides
// can emit the same shape when a heading block precedes a full block).
// One line grown to the 40px cap still ends ~108px from the top of the
// 675px canvas => empty bottom 567px, and space-between cannot
// distribute a single child. No font size fixes a 1-line slide, so
// merge near-empty inner slides (<=2 lines) into a neighbour instead:
// heading joins the content it introduces (next slide) when that stays
// within the 12-line crowded cap, else the previous slide, else pull
// leading blocks from the next slide until both sides are real slides.
function mergeSparseSlides(slides) {
  const lineCount = s => String(s).split('\n').filter(l => l.trim()).length;
  const out = slides.map(s => String(s)).filter(s => lineCount(s) > 0);
  for (let i = 0; i < out.length; i++) {
    if (lineCount(out[i]) > 2 || out.length < 2) continue;
    const next = out[i + 1], prev = out[i - 1];
    if (next !== undefined && lineCount(out[i]) + lineCount(next) <= 12) {
      out[i + 1] = out[i].trim() + '\n' + next.trim();
      out.splice(i, 1); i--;
    } else if (prev !== undefined && lineCount(prev) + lineCount(out[i]) <= 12) {
      out[i - 1] = prev.trim() + '\n\n' + out[i].trim();
      out.splice(i, 1); i--;
    } else if (next !== undefined) {
      // Both neighbours dense: rebalance by moving leading blocks of
      // the next slide up into the sparse one (block = blank-line group).
      const blocks = next.split(/\n\s*\n/);
      while (blocks.length > 1 && lineCount(out[i]) < 5 && lineCount(blocks.slice(1).join('\n\n')) >= 5) {
        out[i] = out[i].trim() + '\n\n' + blocks.shift().trim();
      }
      out[i + 1] = blocks.join('\n\n');
    }
    // Lone sparse slide with no neighbour: left as-is, rendered QA
    // stays fail-closed rather than sending a near-empty slide.
  }
  return out;
}

// Run113 (2026-12-28): slide 6 overflowed by h=150px at the 22px
// no-small-writing floor and the whole draft aborted. A crowded slide
// is not a bad lesson — split it into two balanced slides instead.
// Units stay intact: a numbered example / dialogue turn keeps its
// الترجمة/النطق lines, a heading never ends the first half. Voting
// and conjugation slides (all pronouns in ONE slide, Akai) never
// split; those still fail closed if they truly overflow.
function splitOverflowingSlide(slide) {
  const text = String(slide);
  if (text.includes('ما الدرس التالي') || text.includes('صوّت الآن')) return null;
  if (pronounGroupsInSlide(text) >= 6) return null;
  const units = [];
  let blankBefore = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { blankBefore = true; continue; }
    if (/^(~~|@@)?(الترجمة|النطق):/.test(line) && units.length) {
      units[units.length - 1].lines.push(line);
    } else {
      units.push({ lines: [line], blankBefore });
    }
    blankBefore = false;
  }
  const total = units.reduce((a, u) => a + u.lines.length, 0);
  if (units.length < 2 || total < 4) return null;
  const isHeading = u => u.lines.length === 1 && (/^#{1,2}\s/.test(u.lines[0]) || /^==.+==$/.test(u.lines[0]));
  let best = null;
  let firstLines = 0;
  for (let i = 0; i < units.length - 1; i++) {
    firstLines += units[i].lines.length;
    const restLines = total - firstLines;
    if (firstLines < 2 || restLines < 2 || isHeading(units[i])) continue;
    const score = Math.abs(firstLines - restLines);
    if (!best || score < best.score) best = { at: i + 1, score };
  }
  if (!best) return null;
  const render = part => part.map((u, i) => (i > 0 && u.blankBefore ? '\n' : '') + u.lines.join('\n')).join('\n');
  return [render(units.slice(0, best.at)), render(units.slice(best.at))];
}

function assembleLessonSlides(parsed, coverSlide, innerSlides, slot, lessonNumber) {
  // إنستغرام (قرار Akai 2026-12-15): لا صورة في الشريحة الأولى،
  // ويُختم الدرس بشريحة التصويت ثم إعلان خفيف نصي للكتب.
  if (IS_INSTAGRAM) {
    return [...mergeSparseSlides(innerSlides), buildVotingSlide(parsed), buildInstagramBooksSlide()];
  }
  // تيك توك الإسباني (Akai 2026-12-19): لا شريحة إعلان في أي مسودة،
  // بما فيها الكلمات. الختام شريحة التصويت وبأسفلها سطر الكتاب الصغير.
  return [...fitSlideTitles(colorizeLabels(mergeSparseSlides(innerSlides))), buildVotingSlide(parsed, 'tiktok-value', lessonNumber, slot)];
}

// شكل الشرح يتبع نوع المسودة بقرار Akai (2026-12-17): القواعد شرح،
// والجمل عبارات ومحادثة جاهزة، والكلمات بطاقات مفردات بصور ومراجعة.
// الجمل عبارة واحدة في الشريحة (Akai: لا تزاحم الجمل) فتحتاج 7 شرائح
// داخلية؛ القواعد والكلمات تبقى 5 كما هي.
function innerSlideCount(slot) { return IS_INSTAGRAM ? 7 : (slot === 2 ? 6 : 5); } // TikTok: grammar 5, sentences 5 (4 conversations + ready phrases), words 6

// Akai 2026-12-20: TikTok slides replicate HIS Slides Studio format exactly
// (screenshots + Lesson 5 text): right-aligned RTL, # ~~الدرس...~~ mint
// title, ==أولاً:...== yellow section headings, bullets
// • @@Spanish@@ — Arabic (pronunciation), numbered examples with Spanish
// LTR on the left and الترجمة/النطق on the right, dialogue on the right,
// sections separated per slide. Highlights: == yellow, @@ mint, ~~ mint.
// No images, no share line. Instagram templates below are unchanged.
function tiktokInnerTemplate(slot) {
  const common = `قواعد صارمة لبنية الشرائح الداخلية بصيغة Akai بالضبط:
- التظليل إلزامي: البيستاج الليموني الفاتح @@...@@ للكلمات والعبارات الإسبانية وعنوان الغلاف و@@النطق:@@ و@@A1 إلى C1@@، والأصفر ==...== لعناوين الأقسام (أولاً، ثانياً...)، والسماوي ~~...~~ لعنوان الدرس و~~الترجمة:~~ وشريحة التصويت. لا ألوان أخرى نهائياً، وممنوع نهائياً أي صورة أو علامة [[IMG:...]] في كل شرائح تيك توك بما فيها الكلمات.
- النص العربي يبدأ من اليمين دائماً، مرتب من الأعلى إلى الأسفل، ولا تزاحم الجمل: شرائح الشرح 7 أسطر قصيرة كحد أقصى وكل سطر 45 حرفاً كحد أقصى.
- كل كلمة أو أداة في سطر نقطة بهذا الشكل بالضبط: «• @@[الإسبانية]@@ — [المعنى بالعربية] ([النطق بالتشكيل])».
- الأمثلة الكاملة مرقمة: سطر «1. [الجملة الإسبانية]» ثم سطر «~~الترجمة:~~ [...]» ثم سطر «@@النطق:@@ ([...]).» وسطر فارغ بين كل مثال والذي يليه.
- المحادثة: كل دور ثلاثة أسطر «[الاسم]: [الجملة الإسبانية]» ثم «~~الترجمة:~~ [...]» ثم «@@النطق:@@ ([...]).» وسطر فارغ بين كل دور والذي يليه. عنوانا «الترجمة:» و«النطق:» ملونان دائماً في كل الشرائح والخانات.
- ${CONJUGATION_RULES}
- إسبانية إسبانيا فقط: zumo لا jugo، coche لا carro، patata لا papa، móvil لا celular، ordenador لا computadora، ونطق z وce وci ثاءً. عربية فصحى بسيطة، وراجع الاتفاق النحوي قبل الإخراج. ممنوع "Nivel A1" و"Nivel A2".
- الشريحة الداخلية الأولى تبدأ بعنوان الدرس: # ~~الدرس [العدد الترتيبي بالعربية]: [موضوع الدرس]~~ ثم سطر أو سطرا مقدمة قصيرة، ثم عنوان القسم الأول. (مسودة المحادثات تستثنى: عنوانها # ~~محادثات وجمل يومية بالإسبانية (للمبتدئين)~~ بلا مقدمة.)
`;
  if (slot === 1) return common + `
هذه مسودة محادثات وجمل (الدرس الثاني في اليوم، بعد القواعد)، بصيغة Akai حرفياً: 4 محادثات قصيرة ثم جمل جاهزة، وليست درس قواعد: ممنوع عناوين «القاعدة ببساطة» و«أخطاء شائعة» وممنوع «تُقال عندما».
كل دور في المحادثة ثلاثة أسطر بالضبط وبهذا الشكل حرفياً:
• [الجملة الإسبانية]
~~الترجمة:~~ [الترجمة العربية].
@@النطق:@@ ([النطق بالتشكيل]).
وسطر فارغ بين كل دور والذي يليه. التظليل: == أصفر، @@ بيستاج، ~~ سماوي، # عنوان بالوسط، ## غلاف كبير.
الشرائح الداخلية الـ 5 بالضبط (المجموع 7 مع الغلاف والتصويت):
1) # ~~محادثات وجمل يومية بالإسبانية (للمبتدئين)~~ ثم ==1. محادثة [الموقف الأول]== ثم 4 أدوار بالشكل أعلاه.
2) ==2. محادثة [الموقف الثاني]== ثم 4 أدوار بنفس الشكل.
3) ==3. محادثة [الموقف الثالث]== ثم 4 أدوار بنفس الشكل.
4) ==4. محادثة [الموقف الرابع]== ثم 4 أدوار بنفس الشكل.
5) ==جمل جاهزة ستحتاجها في أي محادثة== ثم 5 جمل مرقمة، كل جملة ثلاثة أسطر: «1. [الجملة الإسبانية]» ثم «~~الترجمة:~~ [...]» ثم «@@النطق:@@ ([...]).» وسطر فارغ بين كل جملة والتي تليها.
`;
  if (slot === 2) return common + `
هذه مسودة كلمات، وليست درس قواعد: ممنوع عناوين «القاعدة ببساطة» و«أخطاء شائعة». 10 كلمات بالضبط، كلمتان في كل شريحة.
الشرائح الداخلية الـ 6:
1) # ~~الدرس [الترتيبي]: [موضوع الكلمات]~~ ثم مقدمة قصيرة، ثم ==أولاً: كلمات تحتاجها== ونقطتا كلمتين «• @@[الكلمة مع أداة التعريف]@@ — [المعنى] ([النطق])» وبعد كل كلمة مثال مرقم قصير «1. [جملة فيها الكلمة]» و«~~الترجمة:~~ [...]» و«@@النطق:@@ ([...]).»
2) ==ثانياً: كلمات جديدة== كلمتان جديدتان بنفس الشكل تماماً.
3) ==ثالثاً: كلمات جديدة== كلمتان جديدتان بنفس الشكل.
4) ==رابعاً: كلمات جديدة== كلمتان جديدتان بنفس الشكل.
5) ==خامساً: كلمات جديدة== كلمتان جديدتان بنفس الشكل. المجموع 10 كلمات بالضبط، لا أقل ولا أكثر.
6) ==سادساً: مراجعة الكلمات== نقاط الكلمات العشر «• @@[الكلمة]@@ — [معناها] ([النطق])» ثم سطر: كم كلمة حفظت؟ اكتب الرقم في التعليقات.
`;
  return common + `
الشرائح الداخلية الـ 5 بالضبط، قسم واحد في كل شريحة (المجموع 7 مع الغلاف والتصويت):
1) # ~~الدرس [الترتيبي]: [موضوع الدرس]~~ ثم مقدمة قصيرة (سطر أو سطران)، ثم ==أولاً: [عنوان القسم]== و4 نقاط «• @@[الإسبانية]@@ — [المعنى] ([النطق])» وتحت كل نقطة سطر «مثال: [جملة إسبانية قصيرة] = [معناها] ([النطق])».
2) ==ثانياً: [عنوان القسم]== سطر توجيه قصير ثم 4 نقاط بنفس الشكل، وتحت كل نقطة سطر «مثال: [...]»، وإن لزم سطر «ملاحظة بسيطة: [...]» بدل مثال أخير.
3) ==ثالثاً: [عنوان القسم]== سطر توجيه قصير ثم مجموعات نقاط قصيرة «• @@[الإسبانية]@@ — [المعنى] ([النطق])» (5 نقاط كحد أقصى).
4) ==رابعاً: كوّن 4 جمل كاملة الآن== سطر توجيه قصير ثم 4 أمثلة مرقمة: «1. [الجملة الإسبانية]» و«~~الترجمة:~~ [...]» و«@@النطق:@@ ([...]).» وسطر فارغ بين كل مثال والذي يليه.
5) ==خامساً: اقرأ هذه المحادثة القصيرة للتطبيق== سطر توجيه قصير ثم محادثة من 6 أدوار في شريحة واحدة: الاسم: الجملة الإسبانية / ~~الترجمة:~~ / @@النطق:@@، وسطر فارغ بين كل دور والذي يليه.
`;
}
function innerSlidesTemplate(slot, series = null) {
  if (!IS_INSTAGRAM) return tiktokInnerTemplate(slot);
  if (slot === 1) return `قواعد صارمة لبنية الشرائح الداخلية الـ 7:
- الألوان إلزامية (Akai 2026-12-19): التظليل الأصفر @@...@@ للعنوان الرئيسي، والتظليل الأصفر ==...== للعناوين الفرعية، والتظليل السماوي النعناعي ~~...~~ للقواعد والكلمات والعبارات الإسبانية المهمة (لا ألوان أخرى نهائياً).
- اترك مسافة واضحة دائماً بين حرف العطف العربي (و) وأي كلمة إسبانية أو قوس.
- ممنوع نهائياً كتابة "Nivel A1" أو "Nivel A2" في أي مكان.
- تأكد أن النطق العربي بالتشكيل الكامل يطابق الكلمة الإسبانية المكتوبة حرفياً.
- لا تزاحم الجمل: عبارة جاهزة واحدة فقط في كل شريحة عبارات، ودوران فقط كحد أقصى في كل شريحة محادثة. كل شريحة 6 أسطر قصيرة كحد أقصى (كل سطر 55 حرفاً تقريباً ولا يتجاوز 70 حرفاً)، واترك سطراً فارغاً بين كل عنصر والذي يليه حتى تتنفس الشريحة.
- إسبانية إسبانيا فقط في المفردات والنطق: zumo لا jugo، coche لا carro، patata لا papa، móvil لا celular، ordenador لا computadora.
- عربية فصحى بسيطة فقط، وراجع الاتفاق النحوي (mucho/mucha/muchos/muchas) قبل الإخراج.
- السطر الذي يبدأ بـ >> يُعرض بخط إسباني كبير؛ استعمله للعبارة الإسبانية الرئيسية الوحيدة في الشريحة فقط.

هذه مسودة جمل ومحادثات جاهزة للاستعمال، وليست درس قواعد: ممنوع نهائياً عناوين «القاعدة ببساطة» و«أخطاء شائعة» و«متى نستخدمها» وشرح القواعد، وممنوع أي صورة أو علامة [[IMG:...]].
الشرائح الداخلية الـ 7 بهذا الشكل بالضبط، عبارة واحدة في كل شريحة:
1) العنصر 1 (الشريحة 2): عنوان الموقف ثم عبارة واحدة:
# @@[عنوان الموقف بالعربية]:@@

==عبارة جاهزة للموقف:==

>> [عبارة إسبانية قصيرة 1]

الترجمة: [الترجمة العربية].

النطق: ([النطق بالتشكيل]).

تُقال عندما: [سطر واحد قصير].
2) العنصر 2 (الشريحة 3): ==عبارة أخرى تحتاجها:== ثم عبارة واحدة جديدة بنفس الشكل تماماً (سطر فارغ بين كل عنصر: >> عبارة، الترجمة، النطق، تُقال عندما)، دون عنوان #.
3) العنصر 3 (الشريحة 4): ==عبارة أخرى تحتاجها:== ثم عبارة واحدة جديدة بنفس الشكل.
4) العنصر 4 (الشريحة 5): ==جرّب بنفسك:== عبارة واحدة جديدة بنفس الشكل دون تكرار ما سبق.
5) العنصر 5 (الشريحة 6): ==محادثة قصيرة:== دوران فقط لا أكثر، مع سطر فارغ بين الدورين:
أ: [جملة إسبانية قصيرة]

الترجمة: [الترجمة] — النطق: ([النطق]).

ب: [جملة إسبانية قصيرة]

الترجمة: [الترجمة] — النطق: ([النطق]).
6) العنصر 6 (الشريحة 7): ==تكملة المحادثة:== دوران أخيران بنفس شكل الشريحة السابقة تماماً (أ ثم ب، سطر فارغ بين كل عنصر).
7) العنصر 7 (الشريحة 8): ==احفظ هذه العبارات:== قائمة مراجعة سريعة بعبارات الدرس الأربع: كل سطر «[العبارة الإسبانية] = [معناها بالعربية]»، وسطر فارغ بين كل عبارة والتي تليها، ثم سطر أخير: اكتب في التعليقات عبارة ستستعملها اليوم.
`;
  if (slot === 2) return `قواعد صارمة لبنية الشرائح الداخلية الـ ${IS_INSTAGRAM ? 5 : 6}:
- الألوان إلزامية (Akai 2026-12-19): التظليل الأصفر @@...@@ للعنوان الرئيسي، والتظليل الأصفر ==...== للعناوين الفرعية، والتظليل السماوي النعناعي ~~...~~ للقواعد والكلمات والعبارات الإسبانية المهمة (لا ألوان أخرى نهائياً).
- اترك مسافة واضحة دائماً بين حرف العطف العربي (و) وأي كلمة إسبانية أو قوس.
- ممنوع نهائياً كتابة "Nivel A1" أو "Nivel A2" في أي مكان.
- تأكد أن النطق العربي بالتشكيل الكامل يطابق الكلمة الإسبانية المكتوبة حرفياً.
- كل شريحة 9 أسطر قصيرة كحد أقصى (كل سطر 55 حرفاً تقريباً ولا يتجاوز 70 حرفاً). الشريحة المزدحمة تُقص حوافها، فالاختصار إلزامي.
- إسبانية إسبانيا فقط في المفردات والنطق: zumo لا jugo، coche لا carro، patata لا papa، móvil لا celular، ordenador لا computadora.
- عربية فصحى بسيطة فقط، وراجع الاتفاق النحوي (mucho/mucha/muchos/muchas) قبل الإخراج.
- السطر الذي يبدأ بـ >> يُعرض بخط إسباني كبير؛ استعمله للعبارة أو الكلمة الإسبانية الرئيسية فقط.

هذه مسودة كلمات ببطاقات مفردات، وليست درس قواعد: ممنوع نهائياً عناوين «القاعدة ببساطة» و«أخطاء شائعة» و«متى نستخدمها» وشرح القواعد. كل شريحة كلمة واحدة أو كلمتان كحد أقصى، ${IS_INSTAGRAM ? 'ولكل كلمة صورة حقيقية بعلامة [[IMG:english-noun]] في سطر مستقل بعد النطق مباشرة (اسم الشيء بالإنجليزية، صورة واحدة لكل كلمة، دون إيموجي).' : 'ممنوع نهائياً أي صورة أو علامة [[IMG:...]] في كل شرائح تيك توك بما فيها الكلمات.'}
الشرائح الداخلية بهذا الشكل بالضبط:
1) العنصر 1 (الشريحة 2): كلمتان:
# @@[عنوان موضوع الكلمات بالعربية]:@@
>> ~~[الكلمة الإسبانية 1 مع أداة التعريف]~~ = [المعنى بالعربية]
النطق: ([النطق بالتشكيل]).
${IS_INSTAGRAM ? '[[IMG:english-noun-1]]\n' : ''}مثال: [جملة إسبانية قصيرة فيها الكلمة] = [ترجمتها].
>> ~~[الكلمة الإسبانية 2 مع أداة التعريف]~~ = [المعنى بالعربية]
النطق: ([النطق بالتشكيل]).
${IS_INSTAGRAM ? '[[IMG:english-noun-2]]\n' : ''}مثال: [جملة إسبانية قصيرة فيها الكلمة] = [ترجمتها].
2) العنصر 2 (الشريحة 3): كلمتان جديدتان بنفس شكل الشريحة السابقة تماماً، دون عنوان #.
3) العنصر 3 (الشريحة 4): كلمتان جديدتان بنفس الشكل.
${IS_INSTAGRAM ? '4) العنصر 4 (الشريحة 5): كلمتان جديدتان بنفس الشكل. المجموع 8 كلمات.' : '4) العنصر 4 (الشريحة 5): كلمتان جديدتان بنفس الشكل.\n5) العنصر 5 (الشريحة 6): كلمتان جديدتان بنفس الشكل. المجموع 10 كلمات بالضبط، لا أقل ولا أكثر.'}
${IS_INSTAGRAM ? '5' : '6'}) العنصر الأخير: ==مراجعة الكلمات:== قائمة بكل الكلمات ${IS_INSTAGRAM ? 'الثماني' : 'العشر'} (سطر قصير لكل كلمة): كل سطر «[الكلمة الإسبانية] = [معناها بالعربية]»، ثم سطر أخير: كم كلمة حفظت؟ اكتب الرقم في التعليقات. ممنوع الصور في شريحة المراجعة.
`;
  return `قواعد صارمة لبنية الشرائح الداخلية الـ 7 (Akai 2026-12-18: «لمادا مازلت تزاحم الجمل» — شريحة خفيفة تتنفس خير من شريحة ممتلئة مقصوصة الحواف):
- الألوان إلزامية (Akai 2026-12-19): التظليل الأصفر @@...@@ للعنوان الرئيسي، والتظليل الأصفر ==...== للعناوين الفرعية، والتظليل السماوي النعناعي ~~...~~ للقواعد والكلمات والعبارات الإسبانية المهمة (لا ألوان أخرى نهائياً).
- اترك مسافة واضحة دائماً بين حرف العطف العربي (و) وأي كلمة إسبانية أو قوس.
- ممنوع نهائياً كتابة "Nivel A1" أو "Nivel A2" في أي مكان، وممنوع أي صورة أو علامة [[IMG:...]].
- تأكد أن النطق العربي بالتشكيل الكامل يطابق تصريف الكلمة الإسبانية المكتوبة حرفياً.
- ${CONJUGATION_RULES}
- لا تزاحم الجمل: كل شريحة 7 أسطر قصيرة كحد أقصى، وكل سطر 45 حرفاً كحد أقصى. (شريحة التصريف الكاملة مستثناة: عنوان + 8 أسطر ضمائر قصيرة). اكسر أي سطر أطول يدوياً إلى سطرين بسطر جديد، ولا تترك كلمة وحيدة يتيمة في آخر سطر. مثالان فقط في الشريحة الواحدة كحد أقصى، وسطر فارغ بين كل عنصر والذي يليه.
- إسبانية إسبانيا فقط: zumo لا jugo، coche لا carro، patata لا papa، móvil لا celular، ordenador لا computadora، ونطق z وce وci ثاءً.
- عربية فصحى بسيطة فقط، وراجع الاتفاق النحوي (mucho/mucha/muchos/muchas) قبل الإخراج. لا تخترع عناوين غامضة؛ كل عنوان عربي سليم ومفهوم للمبتدئ.

الشرائح الداخلية الـ 7 بهذا الشكل بالضبط، فكرة واحدة في كل شريحة:
1) العنصر 1 (الشريحة 2): عنوان الدرس والقاعدة الأولى فقط:
# @@[عنوان الدرس بالعربية]:@@

==🔑 أولاً: القاعدة ببساطة:==

كلمة ~~[الأداة 1]~~ ([النطق]):
معناها: [المعنى في سطر قصير].
[سطر شرح واحد قصير لقاعدتها].
2) العنصر 2 (الشريحة 3): القاعدة الثانية فقط:
==✨ ثانياً: الكلمة الأخرى:==

كلمة ~~[الأداة 2]~~ ([النطق]):
معناها: [المعنى في سطر قصير].
[سطر شرح واحد قصير لقاعدتها].

الفرق باختصار: [سطر واحد].
3) العنصر 3 (الشريحة 4): مثالان على الأولى فقط:
==📦 ثالثاً: أمثلة على الأولى:==

[جملة إسبانية قصيرة 1]
الترجمة: [الترجمة العربية].
النطق: ([النطق بالتشكيل]).

[جملة إسبانية قصيرة 2]
الترجمة: [الترجمة العربية].
النطق: ([النطق بالتشكيل]).
4) العنصر 4 (الشريحة 5): مثالان على الثانية فقط، بنفس شكل الشريحة السابقة تماماً وعنوان ==📦 رابعاً: أمثلة على الثانية:==.
5) العنصر 5 (الشريحة 6): خطآن شائعان فقط:
==🤯 خامساً: أخطاء شائعة:==

❌ [الجملة الخاطئة 1]
✅ ~~[الجملة الصحيحة 1]~~
الترجمة: [الترجمة العربية].

❌ [الجملة الخاطئة 2]
✅ ~~[الجملة الصحيحة 2]~~
الترجمة: [الترجمة العربية].
6) العنصر 6 (الشريحة 7): محادثة، دوران فقط:
==🗣️ سادساً: محادثة قصيرة:==

صديقك: [جملة إسبانية قصيرة]
الترجمة: [الترجمة العربية].
النطق: ([النطق بالتشكيل]).

أنت: [جملة إسبانية قصيرة]
الترجمة: [الترجمة العربية].
النطق: ([النطق بالتشكيل]).
7) العنصر 7 (الشريحة 8): مراجعة سريعة:
==✅ سابعاً: احفظ الفرق:==

~~[الأداة 1]~~ = [معناها باختصار]

~~[الأداة 2]~~ = [معناها باختصار]

اكتب في التعليقات جملة
تستعمل فيها إحداهما اليوم.`;
}

async function generateLessonWithGemini(usedTopics, hookStyle, lessonNumber = 1, slot = resolveDraftSlotIndex(lessonNumber)) {
  const allUsed = [...new Set([...BASE_USED_TOPICS, ...usedTopics])];
  const series = seriesForLesson(lessonNumber, allUsed, slot);
  const assignedTopic = series ? series.topic : pickTopic(allUsed);

  const audienceInstruction = IS_INSTAGRAM
    ? 'الجمهور المستهدف هو متعلمو الإسبانية العرب المبتدئون، للسفر إلى إسبانيا أو من الصفر. اجعل الأمثلة من مواقف السفر والمطار والفندق والمطعم والتسوق في مدريد وبرشلونة كلما أمكن، واستعمل عربية فصيحة سهلة مفهومة للجميع. العنوان يجب أن يخاطب موقفاً يهم المسافر مباشرة.'
    : 'الجمهور هو متعلمو الإسبانية العرب المبتدئون.';
  const promoInstruction = IS_INSTAGRAM
    ? ''
    : 'هذه مسودة قيمة خالصة: ممنوع ذكر أي كتاب أو شراء أو رابط أو ترويج في الشرائح أو الوصف، وركّز على الدرس والحفظ والتعليق فقط.';
  const draftSlot = slot;
  const innerCount = innerSlideCount(draftSlot);
  const innerSlideList = Array.from({ length: innerCount }, (_, i) => `    "الشريحة ${i + 2}"`).join(',\n');
  const prompt = `أنت معلم لغة إسبانية محترف لحساب ${PLATFORM_NAME} عربي (${WATERMARK}).
${promoInstruction}
${audienceInstruction}
موضوع هذا الدرس محدد مسبقاً ولا يجوز تغييره أو استبداله: «${assignedTopic}». نوع هذه المسودة: ${draftFormat(draftSlot)} الجمهور المستهدف دائماً المبتدئون، فاجعل كل شيء بسيطاً جداً. اكتب الدرس عن هذا الموضوع فقط، بمفردات وجمل قصيرة سهلة للمبتدئين تماماً A1، والحاضر البسيط فقط عند الحاجة. ممنوع موضوعات B1 أو أعلى والشرطية وضمائر المفعول به والأفعال الانعكاسية المعقدة. إن كان الموضوع عن الأزمنة الثلاثة، فالدرس عن تصريف الفعل نفسه في الماضي والحاضر والمستقبل: مثال hablar يصبح hablé (ماضٍ) وhablo (حاضر) وhablaré (مستقبل)، مع تصريف كل زمن بكل الضمائر الثمانية (yo وtú وusted وél/ella وnosotros/as وvosotros/as وustedes وellos/ellas) في شريحة واحدة لكل زمن ومثالين كاملين. لا تجعل الدرس عن كلمات ayer وhoy وmañana وحدها.

أعد كائن JSON صالحاً فقط بهذه الحقول:
{
  "topic": "${assignedTopic}",
  "catchyTitle": "عنوان جذاب لخانة Add a catchy title، مختلف تماماً عن coverHook (أقل من 85 حرفاً مع إيموجي)",
  "title": "نفس catchyTitle حرفياً",
  "coverHook": "هوك الغلاف: وعد أو موقف حقيقي في سطرين إلى 3 أسطر قصيرة، لا اسم الدرس أبداً (بدون رموز @@ أو == أو ~~ أو #)",
  "description": "السطر الأول وعد أو موقف حقيقي، ثم سطر يشجع على الحفظ والتعليق (بدون هاشتاغات)",
  "nextCategory": "نوع الدرس القادم (مثل: الدرس أو درس القواعد أو درس المحادثة)",
  "nextOption1": "موضوع المحادثات القادم في الطابور (خيار Sí): موقف يومي قصير محدد للمبتدئين A1، مثال: في الفندق والمطار (حتى 6 كلمات)",
  "nextOption2": "موضوع القواعد والأزمنة القادم في الطابور (خيار No): قاعدة أو زمن قصير محدد للمبتدئين A1، مثال: تصريف فعل tener في الحاضر (حتى 6 كلمات)",
  "slides": [
${innerSlideList}
  ]
}

قواعد صارمة للهوك والأسلوب اللغوي:
- استوحِ صياغة coverHook من هذا الأسلوب بالتحديد: "${hookStyle}"
${PINNED_TITLE_RULES}
${series ? series.instruction : ''}
- ممنوع نهائياً استخدام أي كلمات مبالغة أو مبتذلة مثل: (سحرية، سحري، مذهلة، خيالية، أسطورية، معجزة، لا تصدق، رهيبة) في أي شريحة أو عنوان.
- ممنوع استخدام عبارة "أكبر خطأ يقع فيه 90% من مبتدئي الإسبانية".
- في coverHook ضع الكلمات الإسبانية بين أقواس فقط بدون أي رموز تظليل @@ أو == أو ~~.
- ممنوع نهائياً استخدام علامة النجمة المفردة أو علامة \` (backtick) حول أي كلمة.
- لا تضاعف الشرطة المائلة قبل فواصل الأسطر في JSON (استخدم فاصل سطر JSON قياسي واحد فقط).

${innerSlidesTemplate(draftSlot, series)}`;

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
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.45 },
          }),
        }
      );

      if (!res.ok) {
        lastError = `${modelName} -> ${res.status}: ${await res.text()}`;
        console.warn(res.status === 429 ? `Quota exhausted on ${modelName}; falling back to next model` : `Skipping ${lastError}`);
        continue;
      }

      const data = await res.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleanJson = rawText.replace(/^\u0060{3}(?:json)?\s*|\s*\u0060{3}$/g, '').trim();
      const parsed = JSON.parse(cleanJson);
      if (Array.isArray(parsed.slides) && parsed.slides.length >= 4) {
        let innerSlides = parsed.slides.map(cleanSlideText);
        if (innerSlides[0]?.trim().startsWith('## ')) {
          innerSlides = innerSlides.slice(1);
        }
        innerSlides = innerSlides.slice(0, innerCount);
        parsed.topic = assignedTopic;
        innerSlides = stripImageMarkers(await proofreadSlides(innerSlides, parsed.title || parsed.topic || ''), draftSlot);
        if (draftSlot === 0) innerSlides = splitCrowdedSlides(innerSlides);
        validateConjugationSlides(innerSlides, assignedTopic);

        parsed.coverHook = shortenCoverHook(cleanSlideText(parsed.coverHook || parsed.title || parsed.topic).replace(/\n+/g, ' '));
        const coverSlide = buildCoverSlide(parsed.coverHook, draftSlot);
        parsed.catchyTitle = ensureDistinctCatchyTitle(parsed.catchyTitle || parsed.title, parsed.coverHook, lessonNumber);
        parsed.title = parsed.catchyTitle;
        parsed.description = buildDescriptionWithPromiseFirstLine(parsed.description || '', parsed.coverHook);
        parsed.slides = assembleLessonSlides(parsed, coverSlide, innerSlides, draftSlot, lessonNumber);
        console.log(`Lesson generated successfully with ${modelName} (${parsed.slides.length} slides)`);
        return parsed;
      }
      lastError = `${modelName} returned invalid slides array`;
    } catch (err) {
      lastError = `${modelName} request/parse error: ${err.message}`;
      console.warn(`Skipping ${lastError}`);
    }
  }

  throw new Error(`All Gemini models failed. Last error: ${lastError}`);
}

function buildRenderHtml(slides, theme, fontFamily, promoConfig) {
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

  .hl-yellow {
    /* == أصفر (Akai legend): pale yellow #f3eb7a sampled from Akai heading screenshots (~240,232,120),
       not orange #ffe873; distinct from @@ pistachio lime #f5fe93 and ~~ mint #b4f1ea */
    background: linear-gradient(180deg, transparent 16%, #f3eb7a 16%, #f3eb7a 86%, transparent 86%);
    padding: 0 5px;
    margin: 0 2px;
    border-radius: 3px;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  .is-dark-theme .hl-yellow {
    background: linear-gradient(180deg, transparent 16%, rgba(250,204,21,.34) 16%, rgba(250,204,21,.34) 86%, transparent 86%);
    color: #fef08a;
  }
  /* تصميم نص الشرائح (مرجع Akai): أصفر للعناوين الرئيسية والفرعية، سماوي نعناعي للقواعد والكلمات المهمة وسطر السحب */
  .hl-pistachio {
    /* @@ بيستاج (Akai legend): pistachio pale lime-yellow (#f5fe93, sampled from Akai cover screenshot), distinct
       from == yellow and ~~ mint */
    background: linear-gradient(180deg, transparent 8%, #f5fe93 8%, #f5fe93 92%, transparent 92%);
    padding: 0 10px;
    margin: 0 2px;
    border-radius: 3px;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  .is-dark-theme .hl-pistachio {
    background: linear-gradient(180deg, transparent 8%, rgba(163,230,53,.32) 8%, rgba(163,230,53,.32) 92%, transparent 92%);
    color: #d9f99d;
  }
  .hl-blue {
    background: linear-gradient(180deg, transparent 12%, #b4f1ea 12%, #b4f1ea 90%, transparent 90%);
    padding: 0 5px;
    margin: 0 2px;
    border-radius: 3px;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  .is-dark-theme .hl-blue {
    background: linear-gradient(180deg, transparent 16%, rgba(147,197,253,.34) 16%, rgba(147,197,253,.34) 86%, transparent 86%);
    color: #bfdbfe;
  }
  .hl-mint {
    background: linear-gradient(180deg, transparent 12%, #b4f1ea 12%, #b4f1ea 90%, transparent 90%);
    padding: 0 5px;
    margin: 0 2px;
    border-radius: 3px;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  /* Akai Slides Studio original (2026-12-27 «احدف الاطار... هده هي الاصل»):
     4:5, NO frame/border, background edge-to-edge, right-aligned RTL,
     footer @handle bottom-right + n / total bottom-left. */
  .slide-canvas-inner.slide-his-mode { position: relative; padding: 32px 30px 20px 30px; }
  .slide-his-mode .slide-body-content { flex: 1; justify-content: space-evenly; gap: 8px; padding: 14px 6px 0; margin: 0; } /* Akai 2026-12-27 smart fill: no empty bottom */
  .slide-his-mode .slide-body-content p { text-wrap: pretty; line-height: 1.55; }
  .slide-his-mode .slide-line-spacer { height: 0.22em; }
  .slide-his-mode .slide-body-content p.slide-line-title { width: calc(100% + 48px); max-width: none; margin-inline: -24px; align-self: stretch; text-align: center; white-space: nowrap; overflow-wrap: normal; word-break: keep-all; } /* # عنوان بالوسط سطر واحد: صندوق 516px (12px من الحافة) + قياس وتصغير حتى 28px، run109 */
  .slide-his-mode .slide-line-cover { width: 100%; max-width: 100%; }
  .slide-his-mode.slide-cover-mode .slide-body-content { justify-content: center; align-items: center; text-align: center; gap: 30px; padding-top: 0; }
  .slide-his-mode.slide-cover-mode .slide-line-title { text-align: center; }
  .slide-his-mode .slide-line-example { font-weight: 800; margin-top: 4px; }
  .slide-his-mode.slide-dense .slide-body-content { gap: 2px; padding-top: 8px; }
  .slide-his-mode.slide-dense .slide-body-content p { line-height: 1.45; }
  .slide-his-mode.slide-dense .slide-line-spacer { height: 0.05em; }
  /* Dialogue slides also match sentences-mode (gap 17px, margin auto):
     his-mode wins so a 6-turn dialogue fills the slide at a readable
     size instead of shrinking to the floor (Akai 2026-12-20). */
  .slide-his-mode.slide-sentences-mode .slide-body-content { margin: 0; gap: 8px; }
  .slide-his-mode.slide-sentences-mode.slide-dense .slide-body-content { gap: 2px; }
  .slide-his-mode .slide-body-content p { width: 100%; align-self: stretch; }
  .slide-his-mode .slide-footer { padding: 8px 6px 0; font-size: 16px; } /* Akai 2026-12-27 لا كتابة صغيرة: footer min 16px */
  /* Sentences/conversations (Akai settings): أزرق مذكرة, Cairo 22px,
     line spacing 1.95. Spanish bullets LTR left, الترجمة mint right,
     النطق pistachio/yellow right (inline markers carry the colors). */
  .slide-his-mode.slide-conv-mode .slide-body-content { gap: 2px; padding-top: 8px; }
  .slide-his-mode.slide-conv-mode .slide-body-content p { line-height: 1.95; }
  .slide-his-mode.slide-conv-mode .slide-line-spacer { height: 0.35em; }
  .ltr-run { direction: ltr; unicode-bidi: isolate; display: inline; padding: 0 2px; }

  .slide-canvas-inner {
    width: 540px;
    height: 675px;
    padding: 34px 72px 24px 72px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    font-size: 21px;
    line-height: 1.7;
    font-weight: 700;
    word-wrap: break-word;
    overflow-wrap: anywhere;
  }
  .slide-body-content { display: flex; flex-direction: column; gap: 20px; width: 100%; flex: 1; justify-content: center; padding: 18px 0; }
  .slide-body-content p { text-wrap: balance; overflow-wrap: break-word; }
  /* شريحة التصويت (Akai 2026-12-20: الخطوط غير مرتبة): أحجام موحدة،
     مسافات متساوية بين كل السطور، محاذاة وسط، وملء متوازن بلا فراغ
     سفلي — الأسطر الفارغة لا تضيف مسافة إضافية فوق gap الموحد. */
  .slide-voting-mode .slide-body-content { margin: 0; gap: 13px; padding: 12px 0; justify-content: space-evenly; }
  .slide-voting-mode .slide-body-content p { text-align: center !important; text-wrap: balance; line-height: 1.45; margin: 0; }
  .slide-voting-mode .slide-line-title { font-size: 28px; line-height: 1.45; }
  .slide-voting-mode .slide-line-spacer { display: none; }
  .slide-voting-mode .bio-book-line { margin-top: 0; }
  /* Akai 2026-12-20: شريحة التصويت في تيك توك مثل صورته حرفياً —
     نص عربي يبدأ من اليمين (RTL)، لا في الوسط؛ التظليل inline،
     وشريط العنوان الأصفر بعرض الشريحة والنص يبدأ من اليمين. */
  .slide-voting-rtl { padding: 34px 36px 24px 36px; }
  .slide-voting-rtl .slide-body-content { justify-content: space-between; align-items: stretch; gap: 6px; padding: 6px 0 8px; } /* tight gaps so big font fits: لا كتابة صغيرة */
  .slide-voting-rtl .slide-body-content p { text-align: right !important; text-wrap: pretty; line-height: 1.42; }
  .slide-voting-rtl .slide-line-title { width: 100%; margin-inline: 0; align-self: stretch; text-align: right !important; }
  .slide-voting-rtl .slide-line-title .hl-yellow { display: block; text-align: right; padding: 2px 10px; white-space: nowrap; }
  .voting-wrap-line, .voting-book-text { width: 100%; align-self: center; }
  .voting-one-line, .conjugation-one-line { white-space: nowrap; overflow-wrap: normal; word-break: keep-all; width: calc(100% + 88px); max-width: none; align-self: center; flex-shrink: 0; }
  /* الجمل: عبارة واحدة في الشريحة ومساحات سخية (Akai: لا تزاحم الجمل) */
  .slide-sentences-mode { line-height: 1.68; }
  .slide-sentences-mode .slide-body-content { margin: auto 0; gap: 17px; }
  .slide-sentences-mode .slide-line-spacer { height: 0.9em; }
  .slide-sentences-mode .slide-line-big { margin: 8px 0; line-height: 1.5; }
  .slide-cover-mode .slide-body-content { align-items: center; text-align: center; gap: 34px; }
  .slide-line-title { text-align: center; font-weight: 800; line-height: 1.5; white-space: nowrap; overflow-wrap: normal; word-break: keep-all; width: calc(100% + 88px); max-width: none; align-self: center; flex-shrink: 0; }
  .slide-line-title .hl-pistachio, .slide-line-title .hl-yellow { white-space: nowrap; }
  .slide-line-big { font-weight: 800; line-height: 1.4; }
  /* عنوان الغلاف في سطر واحد دائماً مثل مرجع Akai: شريط أصفر بعرض الشريحة تقريباً والعلم inline */
  .slide-line-cover { text-align: center; font-weight: 800; line-height: 1.4; margin-bottom: 6px; white-space: nowrap; overflow-wrap: normal; word-break: keep-all; width: calc(100% + 88px); max-width: none; flex-shrink: 0; }
  .slide-line-cover .hl-pistachio { white-space: nowrap; overflow-wrap: normal; word-break: keep-all; }
  .slide-line-spacer { height: 0.48em; }
  .slide-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 8px;
    margin-top: auto;
    opacity: 0.65;
    font-size: 16px;
    font-weight: 700;
    flex-shrink: 0;
  }

  /* الشريحة 8: بطاقة إعلان الكتب المستقلة بمقاسات صارمة تمنع التمدد أو القص */
  .bio-book-line { font-size: 18px; font-weight: 700; opacity: .88; line-height: 1.45; margin-top: 6px; white-space: nowrap; overflow-wrap: normal; word-break: keep-all; width: calc(100% + 88px); max-width: none; align-self: center; flex-shrink: 0; }
  .promo-body {
    width: 100%;
    margin: auto 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 16px;
  }
  .promo-headline { font-size: 24px; font-weight: 800; line-height: 1.4; white-space: nowrap; overflow-wrap: normal; word-break: keep-all; width: calc(100% + 88px); max-width: none; flex-shrink: 0; }
  .promo-headline .hl-pistachio { white-space: nowrap; }

  .promo-stage-single {
    width: 100%;
    height: 232px;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 16px;
    flex-shrink: 0;
    overflow: hidden;
    padding: 4px 0;
  }
  .promo-stage-single img {
    display: block;
    width: auto;
    height: auto;
    max-height: 224px;
    max-width: 390px;
    object-fit: contain;
    border-radius: 14px;
    box-shadow: 0 12px 26px rgba(0, 0, 0, 0.22);
    border: 2px solid rgba(255, 255, 255, 0.7);
  }
  .promo-stage-single.is-pair img {
    max-width: 210px;
    max-height: 225px;
  }

  .promo-stage-fan {
    position: relative;
    width: 460px;
    height: 215px;
    flex-shrink: 0;
    margin: 4px auto;
    overflow: visible;
  }
  .promo-fan-slot {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .promo-fan-slot.slot-left {
    left: 16px;
    top: 14px;
    width: 145px;
    height: 190px;
    transform: rotate(-7deg);
    z-index: 1;
  }
  .promo-fan-slot.slot-center {
    left: 50%;
    top: 4px;
    width: 205px;
    height: 205px;
    transform: translateX(-50%);
    z-index: 3;
  }
  .promo-fan-slot.slot-right {
    right: 16px;
    top: 14px;
    width: 145px;
    height: 190px;
    transform: rotate(7deg);
    z-index: 2;
  }
  .promo-stage-fan.is-four .promo-fan-slot.slot-1 {
    left: 0;
    top: 20px;
    width: 122px;
    height: 178px;
    transform: rotate(-8deg);
    z-index: 1;
  }
  .promo-stage-fan.is-four .promo-fan-slot.slot-2 {
    left: 104px;
    top: 2px;
    width: 158px;
    height: 208px;
    transform: rotate(-2deg);
    z-index: 4;
  }
  .promo-stage-fan.is-four .promo-fan-slot.slot-3 {
    right: 104px;
    top: 8px;
    width: 148px;
    height: 198px;
    transform: rotate(3deg);
    z-index: 3;
  }
  .promo-stage-fan.is-four .promo-fan-slot.slot-4 {
    right: 0;
    top: 20px;
    width: 122px;
    height: 178px;
    transform: rotate(8deg);
    z-index: 2;
  }
  .promo-stage-fan.is-five .promo-fan-slot.slot-1 { left: -6px; top: 28px; width: 104px; height: 160px; transform: rotate(-9deg); z-index: 1; }
  .promo-stage-fan.is-five .promo-fan-slot.slot-2 { left: 82px; top: 14px; width: 122px; height: 184px; transform: rotate(-5deg); z-index: 2; }
  .promo-stage-fan.is-five .promo-fan-slot.slot-3 { left: 50%; top: 0; width: 150px; height: 210px; transform: translateX(-50%); z-index: 5; }
  .promo-stage-fan.is-five .promo-fan-slot.slot-4 { right: 82px; top: 14px; width: 122px; height: 184px; transform: rotate(5deg); z-index: 3; }
  .promo-stage-fan.is-five .promo-fan-slot.slot-5 { right: -6px; top: 28px; width: 104px; height: 160px; transform: rotate(9deg); z-index: 1; }
  .promo-fan-slot img {
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    border-radius: 12px;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.26);
    border: 2px solid rgba(255, 255, 255, 0.8);
  }

  .promo-desc { display: flex; flex-direction: column; align-items: center; gap: 7px; font-size: 19px; line-height: 1.5; font-weight: 700; }
  .promo-desc p { white-space: nowrap; }
  .promo-subline { font-size: 18px; white-space: nowrap; line-height: 1.48; opacity: 0.86; font-weight: 700; max-width: 96%; }
  .promo-cta-pill {
    display: inline-block;
    margin-top: 2px;
    background: #b4f1ea;
    color: #182232;
    font-size: 19px;
    font-weight: 800;
    padding: 8px 22px;
    border-radius: 999px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  }
  .is-dark-theme .promo-cta-pill {
    background: rgba(45, 212, 191, 0.28);
    color: #99f6e4;
    border: 1.5px solid rgba(45, 212, 191, 0.55);
  }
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
  const IS_INSTAGRAM = ${JSON.stringify(IS_INSTAGRAM)};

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
    h = h.replace(/@@(.+?)@@/g, IS_INSTAGRAM ? '<span class="hl-yellow">$1</span>' : '<span class="hl-pistachio">$1</span>'); // @@ بيستاج pistachio everywhere on TikTok: Spanish, النطق, A1-C1, covers
    h = h.replace(/==(.+?)==/g, '<span class="hl-yellow">$1</span>');
    h = h.replace(/~~(.+?)~~/g, '<span class="hl-blue">$1</span>');
    h = h.replace(/\\+\\+(.+?)\\+\\+/g, '<span class="hl-blue">$1</span>');
    h = h.replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>');
    return h.split(/(<[^>]+>)/g).map(p => (p.startsWith('<') && p.endsWith('>')) ? p : isolateLatinRuns(p)).join('');
  }

  window.renderSlide = async function(idx) {
    const mount = document.getElementById('mount');
    mount.innerHTML = '';

    // الشرائح 1 إلى 7 (الغلاف + الشرح + التصويت)
    const rawText = String(SLIDES[idx] || '').replace(/\\\\r\\\\n|\\\\n/g, '\\n').replace(/\\r\\n?/g, '\\n');
    const lines = rawText.split('\\n');
    const isCover = lines.some(l => l.trim().startsWith('## '));
    window.__isCoverSlide = isCover;
    window.__isConvCover = isCover && rawText.includes('محادثات إسبانية للمبتدئين');
    const isVoting = IS_INSTAGRAM ? idx === SLIDES.length - 2 : rawText.includes('صوّت الآن في التعليقات');
    const el = document.createElement('div');
    const isDense = !IS_INSTAGRAM && lines.filter(l => l.trim()).length > 14;
    const isConv = !IS_INSTAGRAM && !isCover && !isVoting && rawText.includes('~~الترجمة:~~');
    const isSentences = !isCover && !isVoting && (rawText.includes('تُقال عندما') || rawText.includes('محادثة قصيرة') || rawText.includes('تكملة المحادثة') || rawText.includes('احفظ هذه العبارات'));
    el.className = 'slide-canvas-inner theme-' + THEME + (IS_DARK ? ' is-dark-theme' : '') + (IS_INSTAGRAM ? '' : ' slide-his-mode') + (isCover ? ' slide-cover-mode' : '') + (isVoting ? ' slide-voting-mode' + (IS_INSTAGRAM ? '' : ' slide-voting-rtl') : '') + (isSentences ? ' slide-sentences-mode' : '') + (isConv ? ' slide-conv-mode' : '') + (isDense ? ' slide-dense' : '');

    let currentSize = isCover ? 23 : (isVoting ? (IS_INSTAGRAM ? 25 : 27) : (IS_INSTAGRAM ? 26 : (isConv ? 25 : 27))); // Akai 2026-12-27: enlarge font, smart fill, no large gaps
    el.style.fontSize = currentSize + 'px';
    el.style.lineHeight = '1.7';

    const body = document.createElement('div');
    body.className = 'slide-body-content';

    lines.forEach(line => {
      const tr = line.trim();
      if (!tr) {
        if (!isCover) { const sp = document.createElement('div'); sp.className = 'slide-line-spacer'; body.appendChild(sp); }
        return;
      }
      const imgMatch = tr.match(/^\\[\\[IMGURL:(.+)\\]\\]$/);
      if (imgMatch) {
        const wrap = document.createElement('div');
        wrap.style.textAlign = 'center';
        const im = document.createElement('img');
        im.src = imgMatch[1];
        im.style.cssText = 'width:56%;max-height:150px;object-fit:cover;border-radius:18px;box-shadow:0 6px 18px rgba(0,0,0,.18);margin:4px auto;display:block;';
        wrap.appendChild(im);
        body.appendChild(wrap);
        return;
      }
      const p = document.createElement('p');
      const isCoverTitle = tr.startsWith('## ');
      const isTitle = !isCoverTitle && tr.startsWith('# ');
      const isBig = !isCoverTitle && !isTitle && tr.startsWith('>> ');
      const clean = isCoverTitle ? tr.slice(3) : (isTitle ? tr.slice(2) : (isBig ? tr.slice(3) : tr));
      if (isCoverTitle) {
        p.className = 'slide-line-cover';
        p.dir = hasArabic(clean) ? 'rtl' : 'ltr';
      } else if (isTitle) {
        p.className = 'slide-line-title';
        p.dir = hasArabic(clean) ? 'rtl' : 'ltr';
      } else if (isBig) {
        p.className = 'slide-line-big';
        p.dir = hasArabic(clean) ? 'rtl' : 'ltr';
        p.style.textAlign = hasArabic(clean) ? 'right' : 'left';
      } else {
        p.dir = hasArabic(clean) ? 'rtl' : 'ltr';
        p.style.textAlign = isCover ? 'center' : (hasArabic(clean) ? 'right' : 'left');
        if (clean.includes('كتاب الإسبانية من الصفر إلى الطلاقة')) {
          p.className = 'voting-book-text';
          p.style.textAlign = (isVoting && !IS_INSTAGRAM) ? 'right' : 'center';
        } else if (isVoting && !IS_INSTAGRAM) {
          // سطور التصويت الطويلة تلتفّ متوازنة كما في مثال Akai، لا تُصغَّر لسطر واحد
          p.className = 'voting-wrap-line';
        } else if (isVoting) {
          p.className = 'voting-one-line';
        } else if (/^\d+\.\s/.test(clean) && !hasArabic(clean)) {
          p.className = 'slide-line-example';
        } else if (/^•?\s*(yo|tú|tu|usted|él\\/ella|ella|él|nosotros(\\/as)?|vosotros(\\/as)?|ustedes|ellos\\/ellas|ellos|ellas)\\s*[—\\-:]/.test(clean)) {
          // سطر ضمير تصريف: سطر واحد مرتب بلا التفاف
          p.className = 'conjugation-one-line';
        }
      }
      if (!IS_INSTAGRAM && !isVoting && clean.startsWith('==')) p.classList.add('slide-line-heading');
      p.innerHTML = formatInline(clean);
      body.appendChild(p);
    });

    const footer = document.createElement('div');
    footer.className = 'slide-footer';
    footer.innerHTML = '<span dir="ltr">' + WATERMARK + '</span><span dir="ltr">' + (idx + 1) + (IS_INSTAGRAM ? '/' : ' / ') + SLIDES.length + '</span>';

    el.appendChild(body);
    el.appendChild(footer);
    mount.appendChild(el);

    function applyHeadingSizes(sz) {
      el.querySelectorAll('.slide-line-cover').forEach(t => {
        // auto-fit: أكبر خط يبقي «تعلم اللغة الإسبانية 🇪🇸» في سطر واحد داخل عرض الشريط
        let coverSz = Math.round(sz * (IS_INSTAGRAM ? 1.72 : 1.38));
        t.style.fontSize = coverSz + 'px';
        while (t.scrollWidth > t.clientWidth && coverSz > 28) {
          coverSz -= 0.5;
          t.style.fontSize = coverSz + 'px';
        }
      });
      el.querySelectorAll('.slide-line-title').forEach(t => {
        let ts = Math.round(sz * (isCover ? 1.2 : 1.35));
        t.style.fontSize = ts + 'px';
        // Run109: measured one-line fit (nowrap => scrollWidth is the
        // natural width), floor 28px لا كتابة صغيرة. Runs on every
        // applyHeadingSizes call so smart-fill grow cannot undo it.
        if (!isCover && !isVoting) {
          while (t.scrollWidth > t.clientWidth && ts > 28) { ts -= 0.5; t.style.fontSize = ts + 'px'; }
        }
      });
      el.querySelectorAll('.slide-line-heading').forEach(t => t.style.fontSize = Math.round(sz * 1.22) + 'px');
      el.querySelectorAll('.slide-line-big').forEach(t => t.style.fontSize = Math.round(sz * 1.28) + 'px');
    }
    // انتظر الصور قبل حساب الارتفاع، واحذف أي صورة مكسورة حتى لا
    // تظهر أيقونة صورة معطوبة ولا تدفع النص خارج الشريحة.
    await Promise.all([...el.querySelectorAll('img')].map(im =>
      im.complete ? Promise.resolve() : new Promise(r => { im.onload = r; im.onerror = r; setTimeout(r, 8000); })));
    el.querySelectorAll('img').forEach(im => {
      if (!im.naturalWidth) (im.parentElement || im).remove();
    });
    applyHeadingSizes(currentSize);
    if (!IS_INSTAGRAM) el.querySelectorAll('.slide-line-heading').forEach(t => { let ts = parseFloat(t.style.fontSize) || currentSize; while (t.getBoundingClientRect().height > ts * 2.6 && ts > 26) { ts -= 0.5; t.style.fontSize = ts + 'px'; } });
    // شريحة التصويت: كل سطر في سطر واحد (خيارا Sí/No والحفظ والمشاركة
    // وسطر الكتاب الصغير) بتصغير تلقائي بدل الالتفاف الملخبط
    el.querySelectorAll('.voting-one-line, .conjugation-one-line').forEach(t => { let ts = currentSize; t.style.fontSize = ts + 'px'; while (t.scrollWidth > t.clientWidth && ts > 22) { ts -= 0.5; t.style.fontSize = ts + 'px'; } });
    el.querySelectorAll('.bio-book-line').forEach(t => { let ts = 18; t.style.fontSize = ts + 'px'; while (t.scrollWidth > t.clientWidth && ts > 18) { ts -= 0.5; t.style.fontSize = ts + 'px'; } });

    // Measure real content height against the fixed available box.
    // scrollHeight/clientHeight grow with overflowing content (and
    // never drop below the box), which shrank dense dialogue slides
    // to the 13px floor with a huge empty bottom (Akai 2026-12-20).
    const elStyle = getComputedStyle(el);
    const maxAllowedH = el.clientHeight - parseFloat(elStyle.paddingTop) - parseFloat(elStyle.paddingBottom) - footer.offsetHeight;
    const contentHeight = () => {
      const bs = getComputedStyle(body);
      const kids = [...body.children];
      const gap = parseFloat(bs.rowGap) || 0;
      return parseFloat(bs.paddingTop) + parseFloat(bs.paddingBottom)
        + kids.reduce((a, k) => a + k.getBoundingClientRect().height, 0)
        + gap * Math.max(0, kids.length - 1);
    };
    // عنوان الغلاف أعرض من الجسم عمداً (سطر واحد) لكنه داخل الشريحة، فلا يُحسب تجاوزاً
    const bodyWidthOverflow = () => Math.max(0, ...[...body.querySelectorAll('p:not(.slide-line-cover):not(.slide-line-title):not(.voting-one-line):not(.conjugation-one-line):not(.bio-book-line)')].map(t => t.scrollWidth - t.clientWidth)); // title fit separately to 28px floor; body shrink cannot fix it (run109)
    while ((contentHeight() > maxAllowedH || bodyWidthOverflow() > 1) && currentSize > 22) /* لا كتابة صغيرة: body floor 22px, overflow fails QA -> split content */ {
      currentSize = Math.round((currentSize - 0.5) * 10) / 10;
      el.style.fontSize = currentSize + 'px';
      el.style.lineHeight = currentSize <= 23 ? '1.55' : '1.7'; if (isConv) el.querySelectorAll('.slide-body-content p').forEach(t => t.style.lineHeight = currentSize <= 23 ? '1.6' : '1.95');
      applyHeadingSizes(currentSize);
      el.querySelectorAll('.voting-one-line, .conjugation-one-line').forEach(t => { let ts = currentSize; t.style.fontSize = ts + 'px'; while (t.scrollWidth > t.clientWidth && ts > 22) { ts -= 0.5; t.style.fontSize = ts + 'px'; } });
    }
    // Smart fill (Akai 2026-12-27 «فراغات كتيرة يمكنك تكبير الخط»):
    // grow font until slide is ~92% full, revert if overflow. Sparse
    // slides (run110 slide 1: empty bottom 198px) may grow past the
    // usual 30px cap — cap by line count so few lines fill big
    // instead of sitting small over a huge empty bottom.
    const sparseLineCount = body.querySelectorAll('p').length;
    const growCap = sparseLineCount <= 4 ? 40 : (sparseLineCount <= 7 ? 34 : 30);
    while (!isCover && contentHeight() < maxAllowedH * 0.92 && currentSize < growCap) {
      const prevSize = currentSize;
      currentSize = Math.round((currentSize + 0.5) * 10) / 10;
      el.style.fontSize = currentSize + 'px';
      applyHeadingSizes(currentSize);
      el.querySelectorAll('.voting-one-line, .conjugation-one-line').forEach(t => { let ts = currentSize; t.style.fontSize = ts + 'px'; while (t.scrollWidth > t.clientWidth && ts > 22) { ts -= 0.5; t.style.fontSize = ts + 'px'; } });
      if (contentHeight() > maxAllowedH || bodyWidthOverflow() > 1) {
        currentSize = prevSize;
        el.style.fontSize = currentSize + 'px';
        applyHeadingSizes(currentSize);
        el.querySelectorAll('.voting-one-line, .conjugation-one-line').forEach(t => { let ts = currentSize; t.style.fontSize = ts + 'px'; while (t.scrollWidth > t.clientWidth && ts > 22) { ts -= 0.5; t.style.fontSize = ts + 'px'; } });
        break;
      }
    }
    // Still sparse after growing (run110): space-evenly splits the
    // leftover into equal top/middle/bottom gaps, leaving a ~200px
    // empty bottom on a 2-line slide. Distribute space-between
    // instead: first line at top, last line at the footer, leftover
    // spread between lines — the slide fills edge to edge.
    if (!isCover && !isVoting && contentHeight() < maxAllowedH * 0.92) {
      body.style.justifyContent = 'space-between';
    }
    window.__slideFill = { idx, fontSize: currentSize, fillRatio: Math.round(contentHeight() / maxAllowedH * 100) / 100 };
    const lineWidthOverflow = Math.max(0, ...[...body.querySelectorAll('p:not(.slide-line-title)')].map(t => t.scrollWidth - t.clientWidth));
    window.__slideOverflow = {
      idx,
      heightOverflow: Math.max(0, Math.round(contentHeight() - maxAllowedH)),
      widthOverflow: lineWidthOverflow,
    };

    // فحص بصري على الشريحة المرسومة نفسها (Akai): عنوان سطر واحد، بلا قص،
    // سطور مرتبة غير ملتصقة، خلفية فاتحة معتمدة، علم الغلاف، نص الإعلان مرة واحدة.
    {
      const failures = [];
      const elRect = el.getBoundingClientRect();
      if (!IS_INSTAGRAM && !/(theme-easynotes|theme-lined-cream|theme-dots-gray|theme-lined-blue|theme-paper-warm|theme-cream-dashed)/.test(el.className)) {
        failures.push('background is not an approved light background: ' + el.className);
      }
      const ps = [...body.querySelectorAll('p')];
      let prevRect = null;
      for (const t of ps) {
        const r = t.getBoundingClientRect();
        const label = (t.textContent || '').trim().slice(0, 40);
        if (r.left < elRect.left - 3 || r.right > elRect.right + 3 || r.top < elRect.top - 3 || r.bottom > elRect.bottom + 3) {
          failures.push('clipped line outside slide: ' + label);
        }
        // Cover hook (slide-line-title on cover) wraps by design over
        // 2-3 centered lines; only the yellow title bar is one line.
        const isCoverHook = isCover && t.classList.contains('slide-line-title');
        if (!isCoverHook && t.scrollWidth > t.clientWidth + 4) failures.push('line wider than slide (clipped): ' + label);
        if (!isCoverHook && /(slide-line-cover|slide-line-title|voting-one-line|conjugation-one-line|bio-book-line)/.test(t.className)) {
          const fs = parseFloat(getComputedStyle(t).fontSize) || 0;
          if (fs && r.height > fs * 2.1) failures.push('one-line title/line wrapped to two lines: ' + label);
        }
        if (prevRect && r.top < prevRect.bottom - 4) failures.push('lines stuck/overlapping: ' + label);
        if (r.height > 0) prevRect = r;
      }
      if (isVoting && !IS_INSTAGRAM) {
        for (const t of ps) {
          if (getComputedStyle(t).textAlign !== 'right') failures.push('voting line not right-aligned (RTL): ' + (t.textContent || '').trim().slice(0, 40));
        }
      }
      const lastP = ps.filter(t => t.getBoundingClientRect().height > 0).pop();
      if (!isCover && lastP) { const emptyBottom = elRect.bottom - lastP.getBoundingClientRect().bottom; if (emptyBottom > elRect.height * 0.22) failures.push('empty bottom too large (smart fill): ' + Math.round(emptyBottom) + 'px'); }
      const imgs = [...el.querySelectorAll('img')];
      if (imgs.some(im => !im.naturalWidth)) failures.push('broken image rendered');
      if (currentSize < 22) failures.push('small writing: body font ' + currentSize + 'px < 22px minimum (لا كتابة صغيرة)');
      for (const t of ps) { const fs = parseFloat(getComputedStyle(t).fontSize) || 0; const minFs = t.classList.contains('slide-line-title') || t.classList.contains('slide-line-cover') ? 28 : (t.classList.contains('slide-line-heading') ? 26 : 22); if (fs && fs < minFs) failures.push('small writing: ' + fs + 'px < ' + minFs + 'px minimum: ' + (t.textContent || '').trim().slice(0, 40)); }
      const footerFs = parseFloat(getComputedStyle(footer).fontSize) || 0; if (footerFs && footerFs < 16) failures.push('small writing: footer ' + footerFs + 'px < 16px minimum');
      window.__slideQa = {
        idx,
        failures,
        imageCount: imgs.length,
        bioLineCount: el.querySelectorAll('.voting-book-text').length,
      };
    }

    if (IS_INSTAGRAM && !isCover && !isVoting && !isSentences && contentHeight() < maxAllowedH * 0.78) {
      body.style.margin = 'auto 0';
      body.style.gap = '8px';
    }
  };
</script>
</body>
</html>`;
}

// صور حقيقية لمسودة الكلمات فقط: [[IMG:house]] تتحول إلى صورة من Openverse
// (رخص حرة). إن تعذر جلب صورة تُحذف العلامة ولا يتعطل الدرس.
// لا صور غلاف إطلاقاً بقرار Akai (2026-12-15): الشريحة الأولى نصية كما كانت.
// صورة كلمة مقبولة فقط إذا طابق عنوانها/وسومها الاسم المطلوب وكانت
// صورة فوتوغرافية حقيقية؛ غير ذلك تُحذف الصورة بدل صورة خاطئة/رسمية.
const IMAGE_REJECT_WORDS = ['poster', 'icon', 'illustration', 'vector', 'graphic', 'logo', 'diagram', 'cartoon', 'drawing', 'infographic', 'human rights', 'text', 'sign', 'banner', 'chart'];
function scoreWordImage(hit, query) {
  const title = String(hit.title || '').toLowerCase();
  const tags = (hit.tags || []).map(t => String(t.name || t).toLowerCase()).join(' ');
  const hay = title + ' ' + tags;
  const tokens = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);
  if (!tokens.length || !tokens.every(t => hay.includes(t))) return -1;
  if (IMAGE_REJECT_WORDS.some(w => hay.includes(w))) return -1;
  if (!/\.(jpe?g)(\?|$)/i.test(hit.url || '')) return -1;
  const w = hit.width || 0, h = hit.height || 0;
  if (w && (w < 700 || h < 400)) return -1;
  if (w && h && (w / h < 0.55 || w / h > 2.2)) return -1;
  let score = tokens.reduce((a, t) => a + (title.includes(t) ? 2 : 1), 0);
  if (['stocksnap', 'rawpixel'].includes(String(hit.source || '').toLowerCase())) score += 2;
  if (w >= 1200) score += 1;
  return score;
}

async function resolveWordImages(slides) {
  const out = [];
  for (const slide of slides) {
    let text = String(slide);
    const markers = [...text.matchAll(/\[\[IMG:([^\]]+)\]\]/g)];
    for (const m of markers) {
      const query = m[1].trim();
      let url = '';
      try {
        const api = 'https://api.openverse.org/v1/images/?q=' + encodeURIComponent(query) +
          '&license=cc0,pdm,by,by-sa&page_size=20&filter_dead=false';
        const res = await fetch(api, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'OmniscientSlides/1.0' } });
        if (res.ok) {
          const data = await res.json();
          const ranked = (data.results || [])
            .map(r => ({ r, score: scoreWordImage(r, query) }))
            .filter(x => x.score >= 0)
            .sort((a, b) => b.score - a.score);
          for (const { r } of ranked.slice(0, 4)) {
            try {
              const head = await fetch(r.url, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
              const type = head.headers.get('content-type') || '';
              const len = Number(head.headers.get('content-length') || 0);
              if (head.ok && type.startsWith('image/') && (len === 0 || len > 12000)) { url = r.url; break; }
            } catch { /* جرّب التالية */ }
          }
        }
      } catch (e) { console.warn('Word image fetch failed for', query, e.message); }
      if (!url) console.warn('No relevant photo for word image, omitting:', query);
      text = text.replace(m[0], url ? '[[IMGURL:' + url + ']]' : '');
    }
    out.push(text.replace(/\n{3,}/g, '\n\n').trim());
  }
  return out;
}


// حارس fail-closed (2026-12-15): أي علامة داخلية أو رابط خام تسرب إلى نص
// شريحة يوقف التشغيل قبل الإرسال، بدل أن يصل مشوّهاً إلى مسودة Akai.
// الاستثناء الوحيد سطر صورة الكلمات الصالح [[IMGURL:https://...]] وحده.
function assertNoLeakedMarkers(texts) {
  for (const text of texts) {
    for (const line of String(text || '').split('\n')) {
      const tr = line.trim();
      if (/^\[\[IMGURL:https?:\/\/[^\]]+\]\]$/.test(tr)) continue;
      if (/COVERURL|COVERIMG|\[\[|https?:\/\//.test(tr)) {
        throw new Error('Leaked internal marker or raw URL in slide text; aborting before sending: ' + tr.slice(0, 120));
      }
    }
  }
}

// بوابة تحقق بصري fail-closed (Akai 2026-12-19): «افحص وتحقق من كل شيء
// قبل اعطائه لي» + «اذا لم تستوفي الشروط لن تصل للمسودة». أي شرط يسقط
// = throw قبل الرفع وقبل الإرسال إلى تيك توك، فلا تصل مسودة معيبة أبداً.
// طبقتان: فحص نصي هنا، وفحص مرئي على DOM المرسوم في renderSlide
// (window.__slideQa) يُفرض في renderSlidesToJpg قبل إرجاع أي ملف.
function validateVisualQa(slides, { slot, theme } = {}) {
  const failures = [];
  const list = Array.isArray(slides) ? slides.map(x => String(x ?? '')) : [];
  if (list.length < 3) failures.push(`slide count ${list.length} < 3`);
  if (theme !== undefined && !LIGHT_THEMES.includes(theme)) {
    failures.push(`background "${theme}" is not an approved light background (${LIGHT_THEMES.join(', ')})`);
  }
  if (/^##\s/m.test(list[0] || '')) failures.push('first/cover slide present (removed 2026-12-27)');
  const last = list[list.length - 1] || '';
  if (!last.startsWith('# ==ما الدرس التالي ؟==')) failures.push('last slide top title is not «ما الدرس التالي ؟» (no lesson number)');
  if (!last.includes('صوّت الآن في التعليقات')) failures.push('last slide is not the voting slide');
  if (!last.includes('(Sí)') || !last.includes('(No)')) failures.push('voting slide missing Sí/No options');
  if (last.includes('@@')) failures.push('last slide has pistachio @@ highlight (Akai 2026-12-27: yellow+sky only on last slide)');
  if (/وشاركه مع صديق|مستني كومنتاتكم/.test(last)) failures.push('voting slide still has deleted share/comment line');
  const bookCount = list.join('\n').split(VOTING_BOOK_TEXT).length - 1;
  if (bookCount !== 1) failures.push(`voting book text appears ${bookCount} times, must be exactly once`);
  if (!last.includes(VOTING_BOOK_TEXT)) failures.push('voting book text is not on the voting slide');
  if (list.join('\n').includes(BIO_BOOK_LINE)) failures.push('old small ad line still present (duplicate)');
  list.forEach((slide, i) => {
    const n = i + 1;
    if (/__PROMO_SLIDE__|promo-headline|promo-cta/.test(slide)) failures.push(`slide ${n}: promo slide present`);
    if (/\$\s?\d|\d+\s?\$|اشترِ الآن|اشتري الآن|شراء الآن|الرابط في البايو 🔗/.test(slide)) {
      failures.push(`slide ${n}: price/purchase CTA present (promo)`);
    }
    if (/\[\[IMG(?:URL)?:/.test(slide)) {
      failures.push(`slide ${n}: image marker in TikTok draft (no images allowed, words included)`);
    }
    const lines = slide.split('\n').filter(l => l.trim());
    if (!lines.length) failures.push(`slide ${n}: empty slide`);
    const maxLines = (lines.some(l => /^\s*\d+\.\s/.test(l)) || lines.filter(l => l.includes('الترجمة:')).length >= 3) ? 22 : 12;
    if (lines.length > maxLines) failures.push(`slide ${n}: crowded (${lines.length} lines > ${maxLines})`);
    for (const line of lines) {
      const tr = line.trim();
      if (tr === VOTING_BOOK_TEXT) continue;
      if (tr.length > 170) failures.push(`slide ${n}: overlong line (${tr.length} chars) risks clipping`); // his intro paragraphs wrap naturally; rendered QA catches real clipping
      if (/^#{1,2}\s/.test(tr) && tr.replace(/@@|==|~~/g, '').length > 80) {
        failures.push(`slide ${n}: title too long for one line`);
      }
    }
    for (const marker of ['@@', '==', '~~']) {
      if ((slide.split(marker).length - 1) % 2 !== 0) {
        failures.push(`slide ${n}: unbalanced ${marker} highlight marker`);
      }
    }
  });
  if (failures.length) {
    throw new Error('Visual QA gate failed; draft NOT sent: ' + failures.join('; '));
  }
  return { ok: true, slides: list.length };
}

async function renderSlidesToJpg(slides, theme, fontFamily, promoConfig, outDir, qaOptions = {}) {
  // Run113: split crowded slides instead of aborting the draft.
  // Pre-split anything over the textual crowded cap (validateVisualQa
  // would abort it), then measured height overflow during rendering
  // splits that slide and re-renders (below). TikTok only.
  let renderSlides = slides.map(s => String(s));
  if (!IS_INSTAGRAM) {
    for (let guard = 0; guard < 8; guard++) {
      const idx = renderSlides.findIndex((s, i) => {
        if (i === renderSlides.length - 1) return false; // voting slide
        const lines = s.split('\n').filter(l => l.trim());
        const cap = (lines.some(l => /^\s*\d+\.\s/.test(l)) || lines.filter(l => l.includes('الترجمة:')).length >= 3) ? 22 : 12;
        return lines.length > cap && splitOverflowingSlide(s);
      });
      if (idx < 0) break;
      renderSlides.splice(idx, 1, ...splitOverflowingSlide(renderSlides[idx]));
      console.log(`Split crowded slide ${idx + 1} before rendering (now ${renderSlides.length} slides).`);
    }
  }
  // Fail closed BEFORE rendering/pushing/sending (TikTok only; Instagram unchanged).
  if (!IS_INSTAGRAM) validateVisualQa(renderSlides, { slot: qaOptions.slot, theme });
  fs.mkdirSync(outDir, { recursive: true });
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 540, height: 675 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  // Render from a temp file (not setContent) so the bundled Cairo @font-face
  // file:// URLs are allowed to load; remote slide images still load over https.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-render-'));
  const tmpHtml = path.join(tmpDir, 'slides.html');
  try {
   for (let splitAttempt = 0; splitAttempt <= 6; splitAttempt++) {
    fs.writeFileSync(tmpHtml, buildRenderHtml(renderSlides, theme, fontFamily, promoConfig), 'utf8');
    await page.goto(pathToFileURL(tmpHtml).href, { waitUntil: 'networkidle' });
    const cairoLoaded = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([600, 700, 800].map(w => document.fonts.load(`${w} 22px "Cairo"`).catch(() => [])));
      return document.fonts.check('700 22px "Cairo"');
    });
    if (!cairoLoaded) throw new Error('Visual QA gate failed; draft NOT sent: Cairo font did not load');

    const files = [];
    let renderedImages = 0;
    let renderedBioLines = 0;
    let overflowSplit = null;
    for (let i = 0; i < renderSlides.length; i++) {
      await page.evaluate(async idx => await window.renderSlide(idx), i);
      const overflow = await page.evaluate(() => window.__slideOverflow || null);
      if (overflow && (overflow.heightOverflow > 4 || overflow.widthOverflow > 4)) {
        // Run113 slide 6 h=150: split the crowded slide and re-render
        // instead of aborting the whole draft. Width-only overflow
        // (one unbreakable line) and voting/conjugation still abort.
        const parts = (!IS_INSTAGRAM && overflow.heightOverflow > 4 && i < renderSlides.length - 1)
          ? splitOverflowingSlide(renderSlides[i]) : null;
        if (parts && splitAttempt < 6) { overflowSplit = { i, parts, overflow }; break; }
        throw new Error(`Slide ${i + 1} still overflows after shrinking (h=${overflow.heightOverflow}px w=${overflow.widthOverflow}px); aborting so no clipped lesson is sent`);
      }
      // Rendered visual QA: any failure throws here, before gitPush and
      // before sendDraftToTikTok, so the draft never reaches TikTok.
      const qa = await page.evaluate(() => window.__slideQa || null);
      if (!IS_INSTAGRAM) {
        if (!qa) throw new Error(`Visual QA gate failed; draft NOT sent: slide ${i + 1} produced no QA report`);
        if (qa.failures.length) {
          throw new Error(`Visual QA gate failed; draft NOT sent: slide ${i + 1}: ${qa.failures.join('; ')}`);
        }
        renderedImages += qa.imageCount;
        renderedBioLines += qa.bioLineCount;
      }
      const filename = `${String(i + 1).padStart(2, '0')}.jpg`;
      await page.screenshot({ path: path.join(outDir, filename), type: 'jpeg', quality: 96 });
      files.push(filename);
    }
    if (overflowSplit) {
      console.log(`Slide ${overflowSplit.i + 1} overflowed h=${overflowSplit.overflow.heightOverflow}px; split into two and re-rendering (now ${renderSlides.length + 1} slides).`);
      renderSlides.splice(overflowSplit.i, 1, ...overflowSplit.parts);
      if (!IS_INSTAGRAM) validateVisualQa(renderSlides, { slot: qaOptions.slot, theme });
      continue;
    }
    if (!IS_INSTAGRAM) {
      if (renderedImages > 0) {
        throw new Error(`Visual QA gate failed; draft NOT sent: ${renderedImages} rendered image(s) in TikTok draft (no images allowed)`);
      }
      if (renderedBioLines !== 1) {
        throw new Error(`Visual QA gate failed; draft NOT sent: voting book text rendered ${renderedBioLines} times, must be exactly once`);
      }
      console.log(`Visual QA gate passed: ${renderSlides.length} slides checked (titles one line, no clipping/overflow, light background, no promo slide, ad text once, zero images, no cover slide).`);
    }
    return files;
   }
   throw new Error('Visual QA gate failed; draft NOT sent: slides still overflow after splitting');
  } finally {
    await browser.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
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

const sleepMs = ms => new Promise(r => setTimeout(r, ms));

async function waitForGitHubPages(url, deps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const sleep = deps.sleep || sleepMs;
  for (let attempt = 1; attempt <= 24; attempt++) {
    const res = await fetchFn(url, { method: 'HEAD' });
    if (res.ok) {
      console.log(`GitHub Pages ready: ${url}`);
      return;
    }
    console.log(`Waiting for GitHub Pages (${attempt}/24)...`);
    await sleep(10000);
  }
  throw new Error(`Timed out waiting for GitHub Pages: ${url}`);
}

// TikTok PULL_FROM_URL fetches every photo itself; if the Pages CDN has not
// propagated all slides yet, the draft lands broken/unopenable in the inbox.
// Verify EVERY image URL, then settle so TikTok's fetch sees a warm CDN.
async function waitForAllGitHubPages(urls, deps = {}) {
  const sleep = deps.sleep || sleepMs;
  const settleMs = deps.settleMs ?? 45000;
  for (const url of urls) await waitForGitHubPages(url, deps);
  if (settleMs > 0) {
    console.log(`All ${urls.length} images live on GitHub Pages; settling ${settleMs / 1000}s before TikTok pull...`);
    await sleep(settleMs);
  }
}

async function refreshTikTokToken() {
  const params = new URLSearchParams({
    client_key: TIKTOK_CLIENT_KEY,
    client_secret: TIKTOK_CLIENT_SECRET,
    grant_type: 'refresh_token',
    refresh_token: TIKTOK_REFRESH_TOKEN,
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

const TIKTOK_INBOX_STATUSES = ['SEND_TO_USER_INBOX', 'PUBLISH_COMPLETE'];
const TIKTOK_FAILED_STATUSES = ['FAILED', 'PUBLISH_FAILED'];

async function fetchTikTokPublishStatus(accessToken, publishId, deps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const res = await fetchFn('https://open.tiktokapis.com/v2/post/publish/status/fetch/', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({ publish_id: publishId }),
  });
  const data = await res.json();
  if (!res.ok || data.error?.code !== 'ok') {
    throw new Error(`TikTok Status Fetch Failed: ${JSON.stringify(data)}`);
  }
  return data.data || {};
}

// Poll until the draft actually reaches the user inbox. Returns the terminal
// status string; throws on timeout so a stuck draft fails the run loudly
// instead of being reported as sent.
async function pollTikTokDraftStatus(accessToken, publishId, deps = {}) {
  const sleep = deps.sleep || sleepMs;
  const attempts = deps.attempts ?? 12;
  const intervalMs = deps.intervalMs ?? 10000;
  let lastStatus = 'UNKNOWN';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const info = await fetchTikTokPublishStatus(accessToken, publishId, deps);
    lastStatus = info.status || 'UNKNOWN';
    console.log(`TikTok draft status (${attempt}/${attempts}): ${lastStatus}` +
      (info.fail_reason ? ` fail_reason=${info.fail_reason}` : ''));
    if (TIKTOK_INBOX_STATUSES.includes(lastStatus)) return lastStatus;
    if (TIKTOK_FAILED_STATUSES.includes(lastStatus)) return lastStatus;
    if (attempt < attempts) await sleep(intervalMs);
  }
  throw new Error(`TikTok draft did not reach inbox after ${attempts} status checks (last status: ${lastStatus}, publish_id: ${publishId})`);
}

async function initTikTokDraft(accessToken, title, description, imageUrls, deps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const res = await fetchFn('https://open.tiktokapis.com/v2/post/publish/content/init/', {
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
  const publishId = data.data?.publish_id;
  if (!publishId) {
    throw new Error(`TikTok Publish Failed: no publish_id in response: ${JSON.stringify(data)}`);
  }
  console.log(`TikTok draft init ok, publish_id: ${publishId}`);
  return publishId;
}

async function sendDraftToTikTok(accessToken, title, description, imageUrls, deps = {}) {
  for (let initAttempt = 1; initAttempt <= 2; initAttempt++) {
    const publishId = await initTikTokDraft(accessToken, title, description, imageUrls, deps);
    const status = await pollTikTokDraftStatus(accessToken, publishId, deps);
    if (TIKTOK_INBOX_STATUSES.includes(status)) {
      console.log(`TikTok Draft Sent Successfully: publish_id=${publishId} status=${status}`);
      return { publishId, status };
    }
    // Terminal failure (e.g. TikTok could not pull an image): re-init once
    // with the same URLs, now that the CDN is certainly warm.
    console.log(`TikTok draft failed (status=${status}, publish_id=${publishId}); ` +
      (initAttempt === 1 ? 're-initializing once...' : 'giving up.'));
    if (initAttempt === 2) {
      throw new Error(`TikTok draft failed after re-init (status: ${status}, publish_id: ${publishId})`);
    }
  }
}

function buildInstagramCaption(lesson) {
  return [
    lesson.title,
    '',
    lesson.description,
    '',
    '📌 احفظ المنشور قبل سفرك إلى إسبانيا، وشاركه مع صديقك المسافر.',
    'تابع @mr.spanish1229 لدرس إسباني قصير كل يوم للمبتدئين والمسافرين.',
    '📚 الكتاب الكامل «الإسبانية من الصفر إلى الطلاقة» في البايو 🔗',
    '',
    HASHTAGS,
  ].filter((line, index, lines) => line || (index > 0 && lines[index - 1])).join('\n');
}

function buildReelVideo(outDir, files) {
  const listPath = path.join(outDir, 'reel-list.txt');
  const lines = [];
  for (const f of files) {
    lines.push(`file '${f}'`);
    lines.push('duration 3.5');
  }
  lines.push(`file '${files[files.length - 1]}'`);
  fs.writeFileSync(listPath, lines.join('\n'), 'utf8');
  const videoPath = path.join(outDir, 'reel.mp4');
  execSync(
    `ffmpeg -y -f concat -safe 0 -i reel-list.txt ` +
    `-f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 ` +
    `-vf "scale=1080:1350,pad=1080:1920:0:285:color=0x0f1f38,format=yuv420p" ` +
    `-r 30 -c:v libx264 -preset medium -crf 20 -c:a aac -shortest reel.mp4`,
    { cwd: outDir, stdio: 'inherit' }
  );
  fs.rmSync(listPath, { force: true });
  return videoPath;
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
  const lessonId = `${IS_INSTAGRAM ? 'Lesson_IG_' : 'Lesson_'}${String(history.nextNumber).padStart(2, '0')}_${Date.now()}`;
  const theme = APPROVED_THEMES[history.themeIndex % APPROVED_THEMES.length]; // Akai 2026-12-27: rotate his 6 light backgrounds, never hardcode one
  const fontFamily = FONT_FAMILY;
  const hookStyle = HOOK_STYLES[history.nextNumber % HOOK_STYLES.length];
  const draftSlot = resolveDraftSlotIndex(history.nextNumber);
  const promoConfig = { headline: '', images: [], body: '', subline: '', cta: '' };
  if (!IS_INSTAGRAM) console.log('TikTok draft: no promo slide; small book line at bottom of voting slide only.');

  console.log(`Generating ${lessonId} with theme: ${theme}, font: ${fontFamily}`);
  const lesson = await generateLessonWithGemini(history.usedTopics, hookStyle, history.nextNumber, draftSlot);

  const outDir = path.join(OUTPUT_ROOT, lessonId);
  {
    const banned = ['السحرية','الذهبية','الخارقة','المذهلة','بلا منازع','Diálogo real'];
    const all = [lesson.title || '', lesson.description || '', ...lesson.slides, promoConfig.headline, promoConfig.body, promoConfig.subline, promoConfig.cta].join('\n');
    const hit = banned.find(w => all.includes(w));
    if (hit) throw new Error('Banned hype word found before sending: ' + hit);
  }
  lesson.slides = (IS_INSTAGRAM && draftSlot === 2)
    ? await resolveWordImages(enforceImagePolicy(lesson.slides, draftSlot))
    : enforceImagePolicy(lesson.slides, draftSlot);
  assertNoLeakedMarkers([lesson.title, lesson.description, ...lesson.slides]);
  const files = await renderSlidesToJpg(lesson.slides, theme, fontFamily, promoConfig, outDir, { slot: draftSlot });

  if (DRY_RUN) {
    console.log(`Dry run only: rendered ${files.length} slides in ${outDir}; nothing was pushed or published.`);
    if (IS_INSTAGRAM) console.log(`Caption preview:\n${buildInstagramCaption(lesson)}`);
    return;
  }

  if (IS_REEL) buildReelVideo(outDir, files);
  gitPush([outDir], `Add slides for ${lessonId}`);

  const imageUrls = files.map(f => `${GITHUB_PAGES_BASE}/${OUTPUT_ROOT}/${lessonId}/${f}`);
  // Both TikTok (PULL_FROM_URL) and Instagram fetch every image themselves,
  // so verify the whole set is live before handing over the URLs. The extra
  // settle delay guards against Pages CDN propagation lag on TikTok's side.
  await waitForAllGitHubPages(imageUrls, { settleMs: IS_INSTAGRAM ? 0 : 45000 });

  if (IS_REEL) {
    const videoUrl = `${GITHUB_PAGES_BASE}/${OUTPUT_ROOT}/${lessonId}/reel.mp4`;
    await waitForGitHubPages(videoUrl);
    await publishReelToInstagram({
      videoUrl,
      caption: buildInstagramCaption(lesson),
      config: instagramConfig,
    });
  } else if (IS_INSTAGRAM) {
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
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf8');
  gitPush([HISTORY_PATH], `Mark ${lessonId} as sent`);
}

export {
  APPROVED_THEMES,
  FONT_FAMILY,
  CAIRO_FONT_FACE_CSS,
  BIO_BOOK_LINE,
  VOTING_BOOK_TEXT,
  VOTING_CTA_LINE,
  arabicOrdinal,
  HASHTAGS,
  assertNoLeakedMarkers,
  buildCoverSlide,
  shortenCoverHook,
  fitSlideTitles,
  colorizeLabels,
  assembleLessonSlides,
  buildRenderHtml,
  buildVotingSlide,
  buildInstagramBooksSlide,
  draftSlotIndex,
  resolveDraftSlotIndex,
  rankGeminiModels,
  stripImageMarkers,
  enforceImagePolicy,
  enforceSpainVocabulary,
  scoreWordImage,
  resolveWordImages,
  innerSlidesTemplate,
  innerSlideCount,
  splitCrowdedSlides,
  splitOverflowingSlide,
  mergeSparseSlides,
  wrapLongSlideLine,
  CONJUGATION_PRONOUNS,
  CONJUGATION_RULES,
  NEXT_CONJUGATION_TOPIC,
  isConjugationTopic,
  validateConjugationSlides,
  renderSlidesToJpg,
  validateVisualQa,
  LIGHT_THEMES,
  waitForGitHubPages,
  waitForAllGitHubPages,
  fetchTikTokPublishStatus,
  pollTikTokDraftStatus,
  sendDraftToTikTok,
  HOOK_STYLES,
  PINNED_TITLE_RULES,
  seriesForLesson,
  ensureDistinctCatchyTitle,
  buildDescriptionWithPromiseFirstLine,
};

const isDirectRun = process.argv[1] &&
  import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isDirectRun) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
