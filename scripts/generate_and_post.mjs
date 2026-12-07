import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';

const {
  GEMINI_API_KEY,
  TIKTOK_CLIENT_KEY,
  TIKTOK_CLIENT_SECRET,
  TIKTOK_REFRESH_TOKEN,
} = process.env;

const GITHUB_PAGES_BASE = 'https://naqgyuu7.github.io/spanish-slides';
const WATERMARK = '@mr.spanish1229';
const HASHTAGS = '#learnspanish #تعلم_اللغة_الاسبانية #تعلم_الاسبانية_للمبتدئين #تعلم_الاسبانية #spain🇪🇸';

// الـ 9 خلفيات المعتمدة نفسها (بالتناوب بين الفاتح والداكن)
const APPROVED_THEMES = [
  'easynotes',
  'dark-grid',
  'lined-cream',
  'dark-dots',
  'dots-gray',
  'dark-check',
  'lined-blue',
  'dark',
  'paper-warm',
];

// 10 قوالب هوك متنوعة للغلاف (لمنع التكرار)
const HOOK_STYLES = [
  'لا تخلط بين (كلمة1) و (كلمة2) بعد اليوم! السر البسيط للتفريق بينهما في دقيقة 🧠🇪🇸',
  'كلمتان صغيرتان تستخدمان يومياً في إسبانيا.. متى تقول (كلمة1) ومتى تقول (كلمة2)؟ ✨🇪🇸',
  'خطأ شائع يجعلك تبدو كمبتدئ: متى تستخدم (كلمة1) ومتى تستخدم (كلمة2)؟ 🤔🇪🇸',
  'كيف تقول "..." بالإسبانية بدون تفكير؟ السر الذي يغيّر مستواك فوراً 🔥🇪🇸',
  'سر إتقان (...) في أسرع وقت: 3 قوالب سحرية تغنيك عن الحفظ المعقد 🚀🇪🇸',
  'هل تعرف الفرق الحقيقي بين (...)؟ الشرح الأبسط الذي لن تنساه أبداً 💡🇪🇸',
  'لسه بتبدأ في الإسبانية؟ احفظ هذه القاعدة الذهبية وهتقدر تتكلم بثقة في أي موقف 🇪🇸✨',
  'تفصيلة صغيرة في الإسبانية يقع فيها الجميع.. كيف تتجنبها بذكاء؟ 👇🇪🇸',
  'أهم درس للمبتدئين بعد الأساسيات: كيف تستخدم (...) في حياتك اليومية بسهولة 📚🇪🇸',
  'لماذا يرتبك المتعلمون عند استخدام (...)؟ القاعدة المختصرة في 6 شرائح فقط ✅🇪🇸',
];

const THEMES_CSS = `
  .theme-easynotes { background-color:#e6ecf6; background-image:radial-gradient(rgba(30,58,138,.045) 1px,transparent 0),radial-gradient(rgba(15,23,42,.035) 1px,transparent 0),linear-gradient(180deg,rgba(255,255,255,.35) 0%,rgba(226,234,248,.2) 100%); background-size:16px 16px,24px 24px,100% 100%; background-position:0 0,8px 8px,0 0; color:#0f1f38; }
  .theme-paper-warm { background-color:#eceae5; background-image:radial-gradient(rgba(87,83,78,.055) 1px,transparent 0),radial-gradient(rgba(120,113,108,.04) 1px,transparent 0); background-size:14px 14px,22px 22px; background-position:0 0,7px 7px; color:#1c1917; }
  .theme-dots-gray { background-color:#ffffff; background-image:radial-gradient(rgba(148,163,184,.35) 3px,transparent 3px); background-size:36px 36px; background-position:0 0,18px 18px; color:#0f172a; }
  .theme-lined-blue { background-color:#ffffff; background-image:repeating-linear-gradient(to bottom,transparent,transparent 33px,rgba(147,197,253,.55) 33px,rgba(147,197,253,.55) 34.5px); color:#0f172a; }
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

function cleanSlideText(text) {
  return fixArabicConjunctionSpacing(text)
    .replace(/[ \t]*[-–—|]?[ \t]*\b(?:Nivel|Level)[ \t]+[A-C][12]\b/gi, '')
    .replace(/\([ \t]*\)/g, '')
    .replace(/[ \t]+\)/g, ')')
    .replace(/[ \t]{2,}/g, ' ');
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

// الشريحة 1: نفس تصميم الغلاف الأول بدون Pexels
function buildCoverSlide(coverHook) {
  const cleanHook = cleanSlideText(
    String(coverHook || '').replace(/==|~~|\+\+|^\s*#+\s*/g, '').trim()
  );
  return [
    '## ==تعلم اللغة الإسبانية 🇪🇸==',
    '',
    `# ${cleanHook}`,
    '',
    '~~اسحب لليسار لتفهم القاعدة بسهولة 👈~~',
  ].join('\n');
}

// الشريحة 7: التصويت والتفاعل فقط
function buildVotingSlide(lesson) {
  const category = (lesson.nextCategory || 'درس القواعد').trim();
  const opt1 = fixArabicConjunctionSpacing(
    (lesson.nextOption1 || 'ضمائر المفعول به المباشر: الفرق بين Lo / La / Los / Las في الجمل اليومية').trim()
  );
  const opt2 = fixArabicConjunctionSpacing(
    (lesson.nextOption2 || 'الأفعال الانعكاسية في الإسبانية: كيف تستخدم Me و Te و Se لوصف روتينك اليومي').trim()
  );

  return [
    `# ==💬 ما هو ${category} القادم الذي تفضله في (سلسلة المبتدئين الشاملة)؟==`,
    '',
    `لو أردت أن نتعلم (${opt1})، اكتب ~~(Sí)~~ 🔗`,
    '',
    `ولو أردت أن نتعلم (${opt2})، اكتب ~~(No)~~ ⚡`,
    '',
    'مستني كومنتاتكم تحت! 👇',
    '',
    '📌 احفظ الدرس للرجوع إليه لاحقاً، واسحب للشريحة الأخيرة لترى المرجع الكامل 👈',
  ].join('\n');
}

// الشريحة 8: 4 صيغ إعلانية قصيرة وقوية تتبدّل تلقائياً مع أغلفة كتبك
function buildPromoConfig(seedNumber) {
  const book1 = loadBookCoverDataUri('book1'); // أتقن الإسبانية من الصفر!
  const book2 = loadBookCoverDataUri('book2'); // جميع ملخصات القناة
  const book3 = loadBookCoverDataUri('book3'); // الإسبانية الآن!

  const variants = [
    {
      headline: '==📘 مرجع واحد يأخذك من A1 إلى C1 بدون تشتت!==',
      images: book1 ? [book1] : [],
      body: 'كتاب ==أتقن الإسبانية من الصفر!== — 130 صفحة تضم 42 درساً، 50 فعلاً مصرّفاً، ونطقاً عربياً لكل جملة.',
      subline: 'ابدأ رحلتك الآن صح والباقي سيأتي مع الوقت 🚀',
      cta: 'رابط الكتاب في البايو 🔗✅',
    },
    {
      headline: '==🗂️ كل ملخصات دروس القناة جاهزة في هاتفك!==',
      images: book2 ? [book2] : [],
      body: '==جميع ملخصات تعلّم اللغة الإسبانية== من دروس التيك توك والقناة في نسخة رقمية (PDF) للمراجعة بأي وقت.',
      subline: 'وداعاً للبحث بين الفيديوهات القديمة — كل شيء مرتّب في مكان واحد ✨',
      cta: 'احصل على نسختك من الرابط في البايو 🔗✅',
    },
    {
      headline: '==🚀 تبدأ من الصفر وتريد طريقاً سهلاً ومباشراً؟==',
      images: book3 ? [book3] : [],
      body: 'كتاب ==الإسبانية الآن!== — خطوات مبسطة، جداول واضحة، وأمثلة عملية صُمّمت خصيصاً للمبتدئين.',
      subline: 'تعلّم الأساسيات بثقة ومن أول يوم بدون تعقيد 💡',
      cta: 'رابط الكتاب في البايو 🔗✅',
    },
    {
      headline: '==📚 مكتبة omniscient الكاملة لتعلّم الإسبانية==',
      images: [book3, book1, book2].filter(Boolean),
      body: 'دليل المبتدئين، مرجع القواعد الشامل من A1 إلى C1، وجميع ملخصات القناة — اختر الكتاب الأنسب لمستواك اليوم.',
      subline: 'نسخ رقمية جاهزة على هاتفك للمراجعة في أي وقت 🇪🇸',
      cta: 'اكتشف كل الكتب عبر الرابط في البايو 🔗✅',
    },
  ];

  return variants[seedNumber % variants.length];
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

async function generateLessonWithGemini(usedTopics, hookStyle) {
  const allUsed = [...new Set([...BASE_USED_TOPICS, ...usedTopics])];

  const prompt = `أنت معلم لغة إسبانية محترف لحساب تيك توك عربي (${WATERMARK}).
اختر موضوعاً تعليمياً جديداً وعملياً جداً للمبتدئين (فروقات شائعة في الأفعال والكلمات، أدوات الربط، ضمائر المفعول به، الأفعال الانعكاسية، التعبير عن المشاعر، طلب الطعام، السفر والمطار، الزمن الماضي القريب Pretérito Perfecto، الفعل Gustar، المقارنة Más/Menos/Tan، إلخ) بشرط ألا يكون مكرراً أو مشابهاً لأي موضوع في هذه القائمة:
${allUsed.map((t, i) => `${i + 1}. ${t}`).join('\n')}

أعد كائن JSON صالحاً فقط بهذه الحقول:
{
  "topic": "اسم الموضوع باختصار",
  "title": "عنوان هوك قوي ومشوّق لتيك توك (أقل من 85 حرفاً مع إيموجي)",
  "coverHook": "نص الهوك للغلاف في سطرين إلى 3 أسطر قصيرة (بدون رموز == أو ~~ أو #)",
  "description": "وصف قصير مشوّق بالعربية يشجع على الحفظ والتعليق (سطران كحد أقصى، بدون هاشتاغات)",
  "nextCategory": "نوع الدرس القادم (مثل: درس القواعد أو درس المحادثة أو درس المفردات)",
  "nextOption1": "وصف مشوّق لموضوع درس قادم أول بدون أقواس خارجية وغير موجود في القائمة السابقة",
  "nextOption2": "وصف مشوّق لموضوع درس قادم ثانٍ بدون أقواس خارجية وغير موجود في القائمة السابقة",
  "slides": [
    "نص الشريحة 2 (مقدمة + أولاً: الخريطة السريعة)",
    "نص الشريحة 3 (ثانياً: القسم الأول مع أمثلة)",
    "نص الشريحة 4 (ثالثاً: القسم الثاني مع أمثلة)",
    "نص الشريحة 5 (رابعاً: السرّ الذي يخطئ فيه المبتدئون + قاعدة ذهبية)",
    "نص الشريحة 6 (خامساً: محادثة واقعية Diálogo real)"
  ]
}

قواعد صارمة للهوك (coverHook):
- استوحِ صياغة coverHook من هذا الأسلوب بالتحديد: "${hookStyle}"
- ممنوع نهائياً استخدام عبارة "أكبر خطأ يقع فيه 90% من مبتدئي الإسبانية".
- ضع الكلمات الإسبانية بين أقواس فقط بدون أي رموز تظليل == أو ~~.

قواعد صارمة لتنسيق الشرائح الداخلية الـ 5 (لا تكتب الغلاف ولا شريحة التصويت ولا الإعلان داخل slides لأنها تُركّب تلقائياً):
- استخدم فقط التظليل الأصفر ==...== للعناوين والتظليل السماوي ~~...~~ للكلمات المفتاحية القصيرة فقط (لا تستخدم التظليل الوردي نهائياً).
- اترك دائماً مسافة واضحة بين حرف العطف العربي (و) وأي كلمة إسبانية أو قوس (مثال: Gustar و Encantar وليس Gustar وEncantar).
- ممنوع نهائياً كتابة كلمة "Nivel A1" أو "Nivel A2" أو أي رمز مستوى داخل عنوان الشريحة الثانية.
- العنصر 1 في slides (الشريحة 2):
  تبدأ بـ # ~~عنوان الدرس بالعربية (Spanish Title):~~ بدون كتابة Nivel A1
  ثم سطر مقدمة قصيرة تشرح الفكرة ببساطة، ثم سطر فارغ، ثم ==🔑 أولاً: الخريطة السريعة ...:==
  ثم 3 نقاط مرقّمة (1. و 2. و 3.) تظلّل فيها الكلمات الإسبانية بـ ~~...~~ وتكتب النطق العربي بالتشكيل بين قوسين بعدها.
- العنصر 2 في slides (الشريحة 3):
  تبدأ بـ ==👇 ثانياً: [عنوان القسم الأول]:==
  ثم جملة شرح سريعة، ثم 3 أمثلة مرقّمة (1. و 2. و 3.)، لكل مثال:
  سطر العنوان (1. ...)، ثم سطر الجملة الإسبانية وحدها، ثم سطر "الترجمة: ..." ثم سطر "النطق: (النطق العربي بالتشكيل الكامل)."
- العنصر 3 في slides (الشريحة 4):
  تبدأ بـ ==👉 ثالثاً: [عنوان القسم الثاني أو المقارنة]:==
  وتتضمن نقطتين مرقّمتين (1. و 2.) مع جملتين إسبانيتين لكل نقطة، وبنفس التنسيق (الجملة الإسبانية ثم "الترجمة:" ثم "النطق: (...).").
- العنصر 4 في slides (الشريحة 5):
  تبدأ بـ ==🤯 رابعاً: السرّ الذي يخطئ فيه المبتدئون (...):==
  شرح مختصر للخطأ الشائع، ثم مثالان مرقّمان (1. و 2.) بالترجمة والنطق، ثم "3. قاعدة ذهبية:" مختصرة وواضحة تظلّل فيها الكلمة الصحيحة فقط بـ ~~...~~.
- العنصر 5 في slides (الشريحة 6):
  تبدأ بـ ==🗣️ خامساً: محادثة [الموقف الواقعي] تطبق الدرس (Diálogo real):==
  محادثة واقعية من 4 أدوار قصيرة (مثل أنت / البائع أو أنت / صديقك)، لكل دور:
  الشخص: [الجملة الإسبانية]
  الترجمة: [الترجمة العربية]
  النطق: ([النطق العربي بالتشكيل الكامل]).`;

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
      if (Array.isArray(parsed.slides) && parsed.slides.length >= 4) {
        let innerSlides = parsed.slides.map(cleanSlideText);
        if (innerSlides[0]?.trim().startsWith('## ')) {
          innerSlides = innerSlides.slice(1);
        }
        innerSlides = innerSlides.slice(0, 5);

        const coverSlide = buildCoverSlide(parsed.coverHook || parsed.title || parsed.topic);
        // 8 شرائح: 1 غلاف + 5 شرح + 7 تصويت + 8 إعلان الكتب
        parsed.slides = [coverSlide, ...innerSlides, buildVotingSlide(parsed), '__PROMO_SLIDE__'];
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

function buildRenderHtml(slides, theme, promoConfig) {
  const isDark = theme.startsWith('dark');
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800&family=Tajawal:wght@500;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: 'Tajawal', sans-serif; }
  ${THEMES_CSS}
  .hl-yellow { background: linear-gradient(180deg, transparent 18%, #f6ec7e 18%, #f6ec7e 86%, transparent 86%); padding: 0 5px; margin: 0 2px; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .is-dark-theme .hl-yellow { background: linear-gradient(180deg, transparent 18%, rgba(250,204,21,.34) 18%, rgba(250,204,21,.34) 86%, transparent 86%); color: #fef08a; }
  .hl-cyan { background: linear-gradient(180deg, transparent 18%, #c2f2e4 18%, #c2f2e4 86%, transparent 86%); padding: 0 5px; margin: 0 2px; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .is-dark-theme .hl-cyan { background: linear-gradient(180deg, transparent 18%, rgba(45,212,191,.30) 18%, rgba(45,212,191,.30) 86%, transparent 86%); color: #99f6e4; }
  .hl-pink { background: linear-gradient(180deg, transparent 18%, #fecdd3 18%, #fecdd3 86%, transparent 86%); padding: 0 5px; margin: 0 2px; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .is-dark-theme .hl-pink { background: linear-gradient(180deg, transparent 18%, rgba(251,113,133,.32) 18%, rgba(251,113,133,.32) 86%, transparent 86%); color: #fecdd3; }
  .ltr-run { direction: ltr; unicode-bidi: isolate; display: inline; padding: 0 2px; }

  .slide-canvas-inner { width: 540px; height: 675px; padding: 28px 28px 20px 28px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; font-size: 21px; line-height: 1.7; font-weight: 700; word-wrap: break-word; }
  .slide-body-content { display: flex; flex-direction: column; gap: 6px; }
  .slide-voting-mode .slide-body-content { margin: auto 0; gap: 10px; }
  .slide-cover-mode .slide-body-content { margin: auto 0; align-items: center; text-align: center; gap: 20px; }
  .slide-line-title { text-align: center; font-weight: 800; line-height: 1.62; }
  .slide-line-cover { text-align: center; font-weight: 800; line-height: 1.45; margin-bottom: 6px; }
  .slide-line-spacer { height: 0.5em; }
  .slide-footer { display: flex; align-items: center; justify-content: space-between; padding-top: 8px; margin-top: auto; opacity: 0.65; font-size: 14px; font-weight: 700; }

  /* الشريحة 8: بطاقة إعلان الكتب المستقلة */
  .promo-body {
    margin: auto 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 14px;
  }
  .promo-headline {
    font-size: 21px;
    font-weight: 800;
    line-height: 1.55;
  }
  .promo-stage-single {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 4px 0;
  }
  .promo-stage-single img {
    height: 272px;
    width: auto;
    max-width: 245px;
    object-fit: cover;
    border-radius: 14px;
    box-shadow: 0 14px 32px rgba(0, 0, 0, 0.26);
    border: 2px solid rgba(255, 255, 255, 0.65);
  }
  .promo-stage-fan {
    display: flex;
    justify-content: center;
    align-items: center;
    height: 256px;
    padding: 4px 0;
  }
.promo-stage-single img {
  max-height: 270px;
  max-width: 440px;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 14px;
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.26);
  border: 2px solid rgba(255, 255, 255, 0.65);
}
  }
.promo-stage-fan img:first-child { transform: rotate(7deg) translateX(-18px) translateY(8px); z-index: 1; }
  .promo-stage-fan img:nth-child(2) { height: 244px; z-index: 3; }
  .promo-stage-fan img:last-child { transform: rotate(-7deg) translateX(18px) translateY(8px); z-index: 2; }
  .promo-desc {
    font-size: 18.5px;
    line-height: 1.65;
    font-weight: 700;
    max-width: 96%;
  }
  .promo-subline {
    font-size: 16px;
    line-height: 1.55;
    opacity: 0.85;
    font-weight: 700;
  }
  .promo-cta-pill {
    display: inline-block;
    margin-top: 2px;
    background: #c2f2e4;
    color: #0f1f38;
    font-size: 19px;
    font-weight: 800;
    padding: 8px 22px;
    border-radius: 999px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  }
  .is-dark-theme .promo-cta-pill {
    background: rgba(45, 212, 191, 0.26);
    color: #99f6e4;
    border: 1.5px solid rgba(45, 212, 191, 0.5);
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
    h = h.replace(/\\+\\+(.+?)\\+\\+/g, '<span class="hl-pink">$1</span>');
    h = h.replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>');
    return h.split(/(<[^>]+>)/g).map(p => (p.startsWith('<') && p.endsWith('>')) ? p : isolateLatinRuns(p)).join('');
  }

  window.renderSlide = function(idx) {
    const mount = document.getElementById('mount');
    mount.innerHTML = '';

    // الشريحة 8: بطاقة إعلان الكتب المستقلة
    if (SLIDES[idx] === '__PROMO_SLIDE__') {
      const el = document.createElement('div');
      el.className = 'slide-canvas-inner theme-' + THEME + (IS_DARK ? ' is-dark-theme' : '');

      const body = document.createElement('div');
      body.className = 'promo-body';

      const hl = document.createElement('p');
      hl.className = 'promo-headline';
      hl.innerHTML = formatInline(PROMO.headline);
      body.appendChild(hl);

      if (Array.isArray(PROMO.images) && PROMO.images.length > 0) {
        const stage = document.createElement('div');
        stage.className = PROMO.images.length >= 3 ? 'promo-stage-fan' : 'promo-stage-single';
        PROMO.images.forEach(src => {
          const img = document.createElement('img');
          img.src = src;
          stage.appendChild(img);
        });
        body.appendChild(stage);
      }

      const desc = document.createElement('p');
      desc.className = 'promo-desc';
      desc.innerHTML = formatInline(PROMO.body);
      body.appendChild(desc);

      if (PROMO.subline) {
        const sub = document.createElement('p');
        sub.className = 'promo-subline';
        sub.innerHTML = formatInline(PROMO.subline);
        body.appendChild(sub);
      }

      const cta = document.createElement('div');
      cta.className = 'promo-cta-pill';
      cta.innerHTML = formatInline(PROMO.cta);
      body.appendChild(cta);

      const footer = document.createElement('div');
      footer.className = 'slide-footer';
      footer.innerHTML = '<span dir="ltr">' + WATERMARK + '</span><span dir="ltr">' + (idx + 1) + ' / ' + SLIDES.length + '</span>';

      el.appendChild(body);
      el.appendChild(footer);
      mount.appendChild(el);

      const maxAllowedH = 675 - 48 - footer.offsetHeight - 8;
      let scale = 1;
      while (body.scrollHeight > maxAllowedH && scale > 0.78) {
        scale = Math.round((scale - 0.04) * 100) / 100;
        body.style.gap = Math.max(8, Math.round(14 * scale)) + 'px';
        hl.style.fontSize = Math.round(21 * scale) + 'px';
        desc.style.fontSize = Math.round(18.5 * scale) + 'px';
        cta.style.fontSize = Math.round(19 * scale) + 'px';
        body.querySelectorAll('.promo-stage-single img').forEach(img => img.style.maxHeight = Math.round(270 * scale) + 'px');
      return;
    }

    // الشرائح 1 إلى 7 (الغلاف الأصلي + الشرح + شريحة التصويت)
    const text = SLIDES[idx];
    const lines = text.split('\\n');
    const isCover = lines.some(l => l.trim().startsWith('## '));
    const isVoting = idx === SLIDES.length - 2;
    const el = document.createElement('div');
    el.className = 'slide-canvas-inner theme-' + THEME + (IS_DARK ? ' is-dark-theme' : '') + (isCover ? ' slide-cover-mode' : '') + (isVoting ? ' slide-voting-mode' : '');
    let currentSize = 21;

    const body = document.createElement('div');
    body.className = 'slide-body-content';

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
        p.style.fontSize = Math.round(currentSize * (isCover ? 1.28 : 1.1)) + 'px';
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

    const maxAllowedH = 675 - 48 - footer.offsetHeight - 8;
    while (body.scrollHeight > maxAllowedH && currentSize > 12) {
      currentSize = Math.round((currentSize - 0.5) * 10) / 10;
      el.style.fontSize = currentSize + 'px';
      el.style.lineHeight = currentSize <= 16 ? '1.6' : '1.7';
      el.querySelectorAll('.slide-line-cover').forEach(t => t.style.fontSize = Math.round(currentSize * 1.9) + 'px');
      el.querySelectorAll('.slide-line-title').forEach(t => t.style.fontSize = Math.round(currentSize * (isCover ? 1.28 : 1.1)) + 'px');
    }
  };
</script>
</body>
</html>`;
}

async function renderSlidesToJpg(slides, theme, promoConfig, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 540, height: 675 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await page.setContent(buildRenderHtml(slides, theme, promoConfig), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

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
  console.log('TikTok Draft Sent Successfully:', data);
}

async function main() {
  const history = loadHistory();
  const lessonId = `Lesson_${String(history.nextNumber).padStart(2, '0')}_${Date.now()}`;
  const theme = APPROVED_THEMES[history.themeIndex % APPROVED_THEMES.length];
  const hookStyle = HOOK_STYLES[history.nextNumber % HOOK_STYLES.length];
  const promoConfig = buildPromoConfig(history.nextNumber);

  console.log(`Generating ${lessonId} with theme: ${theme}`);
  const lesson = await generateLessonWithGemini(history.usedTopics, hookStyle);

  const outDir = path.join('slides', lessonId);
  const files = await renderSlidesToJpg(lesson.slides, theme, promoConfig, outDir);

  gitPush([outDir], `Add slides for ${lessonId}`);

  const imageUrls = files.map(f => `${GITHUB_PAGES_BASE}/slides/${lessonId}/${f}`);
  await waitForGitHubPages(imageUrls[0]);

  const accessToken = await refreshTikTokToken();
  await sendDraftToTikTok(accessToken, lesson.title, lesson.description, imageUrls);

  history.nextNumber += 1;
  history.themeIndex = (history.themeIndex + 1) % APPROVED_THEMES.length;
  history.usedTopics.push(lesson.topic);
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf8');
  gitPush([HISTORY_PATH], `Mark ${lessonId} as sent`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
