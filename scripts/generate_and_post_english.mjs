import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';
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
const HASHTAGS = IS_INSTAGRAM
  ? '#learnenglish #تعلم_اللغة_الانجليزية #تعلم_الانجليزية #كلمات_انجليزية #englishvocabulary #englishlearning'
  : '#learnenglish #تعلم_اللغة_الانجليزية #تعلم_الانجليزية #كلمات_انجليزية #englishvocabulary';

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

const HOOK_STYLES = [
  '7 كلمات إنجليزية قوية تجعلك تتحدث بثقة بدلاً من الكلمات العادية 🔥🇬🇧',
  'توقف عن تكرار نفس الكلمات البسيطة! 7 كلمات إنجليزية ترفع مستواك فوراً 🚀🇬🇧',
  '7 كلمات إنجليزية يومية تسمعها في كل فيلم ومحادثة.. كم واحدة تعرفها؟ 🎬🇬🇧',
  'إذا كنت تتعلم الإنجليزية للعمل أو الدراسة.. احفظ هذه الكلمات الـ 7 الآن 💼🇬🇧',
  '7 كلمات إنجليزية ذكية ستجعلك تبدو كمتحدث متمكن في أقل من دقيقة 🧠🇬🇧',
  'أهم 7 كلمات إنجليزية يحتاجها كل مبتدئ في حياته اليومية مع النطق والأمثلة ✨🇬🇧',
  'هل تفهم هذه الكلمات الـ 7 في الإنجليزية؟ اختبر مستواك الآن 👇🇬🇧',
  '7 كلمات إنجليزية قصيرة لكنها تصنع فرقاً كبيراً في حديثك اليومي 💡🇬🇧',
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
    '~~اسحب لليسار لتتعلم الكلمات الـ 7 مع النطق والأمثلة 👈~~',
  ].join('\n');
}

function buildWordSlide(item, idx) {
  const num = idx + 1;
  const word = String(item.word || '').trim();
  const pos = String(item.partOfSpeech || '').trim();
  const pron = String(item.pronunciation || '').trim();
  const meaning = fixArabicConjunctionSpacing(String(item.meaning || '').trim());
  const explanation = fixArabicConjunctionSpacing(String(item.explanation || '').trim());
  const exampleEn = String(item.exampleEn || '').trim();
  const exampleAr = fixArabicConjunctionSpacing(String(item.exampleAr || '').trim());
  const examplePron = String(item.examplePronunciation || '').trim();
  const tip = fixArabicConjunctionSpacing(String(item.usageTip || '').trim());

  const lines = [
    `# ==${num}. ${word}==`,
    `النطق: ~~(${pron})~~${pos ? ` — ${pos}` : ''}`,
    '',
    `المعنى: ==${meaning}==`,
    `الشرح: ${explanation}`,
    '',
    '💬 مثال في جملة:',
    exampleEn,
    `الترجمة: ${exampleAr}`,
    `نطق الجملة: (${examplePron}).`,
  ];

  if (tip) {
    lines.push('', `💡 ملاحظة: ${tip}`);
  }

  return lines.join('\n');
}

function buildClosingSlide(lesson) {
  const opt1 = fixArabicConjunctionSpacing(
    (lesson.nextOption1 || '7 كلمات إنجليزية احترافية للعمل ومقابلات التوظيف').trim()
  );
  const opt2 = fixArabicConjunctionSpacing(
    (lesson.nextOption2 || '7 عبارات إنجليزية شائعة في المحادثات اليومية').trim()
  );

  return [
    '# ==📚 هل تريد إتقان اللغة الإنجليزية من الصفر؟==',
    '',
    'إذا استفدت من كلمات اليوم وتبحث عن مرجع عملي متكامل يأخذك خطوة بخطوة مع القواعد، الأزمنة، النطق العربي، وتمارين حقيقية للدراسة والعمل:',
    '',
    '📘 كتابنا الرئيسي ==كتاب تعلم اللغة الإنجليزية== إلى جانب باقي كتب وملخصات تعلم اللغات متوفرة الآن في موقعنا — ~~الرابط في البايو 🔗✅~~',
    '',
    '💬 أي مجموعة كلمات نجهزها للدرس القادم؟',
    `لو أردت (${opt1})، اكتب ~~(1)~~ 👇`,
    `ولو أردت (${opt2})، اكتب ~~(2)~~ 🔥`,
  ].join('\n');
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
اختر محوراً تعليمياً جديداً وعملياً لتعليم 7 كلمات إنجليزية مفيدة جداً للمبتدئين والمتوسطين (A1-B1) — مثل: بدائل ذكية للكلمات الشائعة، كلمات العمل والدراسة، كلمات المشاعر والوصف، أفعال يومية أساسية، كلمات السفر، كلمات المحادثات والأفلام، أو كلمات تُحسّن الطلاقة.

تجنّب تكرار هذه المواضيع السابقة:
${usedTopics.length ? usedTopics.map((t, i) => `${i + 1}. ${t}`).join('\n') : 'لا يوجد مواضيع سابقة بعد.'}

وتجنّب تكرار أي من هذه الكلمات الإنجليزية السابقة:
${recentWords.length ? recentWords.join(', ') : 'لا يوجد كلمات سابقة بعد.'}

أعد كائن JSON صالحاً فقط بهذه الحقول بالضبط:
{
  "topic": "اسم محور الدرس باختصار بالعربية",
  "title": "عنوان جذاب ل${PLATFORM_NAME} (أقل من 85 حرفاً مع إيموجي)",
  "coverHook": "عنوان هوك قوي ومختصر للغلاف (بدون رموز == أو ~~ أو #) مستوحى من هذا الأسلوب: ${hookStyle}",
  "description": "وصف قصير مشوّق بالعربية يشجع على حفظ المنشور وزيارة الرابط في البايو (سطران كحد أقصى، بدون هاشتاغات)",
  "nextOption1": "اقتراح مشوّق لمجموعة كلمات في الدرس القادم (بدون أقواس خارجية)",
  "nextOption2": "اقتراح ثانٍ مشوّق لمجموعة كلمات في الدرس القادم (بدون أقواس خارجية)",
  "words": [
    {
      "word": "الكلمة الإنجليزية",
      "partOfSpeech": "نوعها بالعربية (مثل: فعل أو صفة أو اسم أو ظرف)",
      "pronunciation": "النطق العربي الدقيق بالتشكيل الكامل (مثل: رِيزِيلْيِنْت)",
      "meaning": "المعنى العربي المباشر والدقيق",
      "explanation": "شرح مبسط وواضح لمعناها ومتى تُستخدم في سطر أو سطرين",
      "exampleEn": "جملة إنجليزية طبيعية وواضحة تحتوي على الكلمة",
      "exampleAr": "ترجمة الجملة بالعربية السلسة",
      "examplePronunciation": "نطق الجملة الإنجليزية كاملة بالعربي بالتشكيل",
      "usageTip": "ملاحظة قصيرة مفيدة أو بديل شائع لها في سطر واحد"
    }
  ]
}

قواعد صارمة:
- مصفوفة words يجب أن تحتوي على **7 كلمات بالضبط** (ليصبح مجموع الشرائح 9: غلاف + 7 كلمات + شريحة ختامية).
- لا تستخدم رموز == أو ~~ أو # داخل الحقول النصية لأن التنسيق يُضاف تلقائياً.
- تأكد من دقة النطق العربي بالتشكيل لكل كلمة ولكل جملة.
- حافظ على طول كل حقل متوسطاً ومقروءاً بوضوح على شاشة الهاتف.`;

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
      if (Array.isArray(parsed.words) && parsed.words.length >= 7) {
        const sevenWords = parsed.words.slice(0, 7);
        const slides = [
          buildCoverSlide(parsed.coverHook || parsed.title || parsed.topic),
          ...sevenWords.map((w, idx) => buildWordSlide(w, idx)),
          buildClosingSlide(parsed),
        ];
        console.log(`English lesson generated successfully with ${modelName} (${slides.length} slides)`);
        return {
          ...parsed,
          words: sevenWords,
          slides,
        };
      }
      lastError = `${modelName} returned fewer than 7 words`;
    } catch (err) {
      lastError = `${modelName} request/parse error: ${err.message}`;
      console.warn(`Skipping ${lastError}`);
    }
  }

  throw new Error(`All Gemini models failed. Last error: ${lastError}`);
}

function buildRenderHtml(slides, theme) {
  const isDark = theme.startsWith('dark');
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800&family=Tajawal:wght@500;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Cairo', 'Tajawal', sans-serif; }
  ${THEMES_CSS}
  .hl-yellow { background: linear-gradient(180deg, transparent 18%, #f6ec7e 18%, #f6ec7e 86%, transparent 86%); padding: 0 5px; margin: 0 2px; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .is-dark-theme .hl-yellow { background: linear-gradient(180deg, transparent 18%, rgba(250,204,21,.34) 18%, rgba(250,204,21,.34) 86%, transparent 86%); color: #fef08a; }
  .hl-cyan { background: linear-gradient(180deg, transparent 18%, #c2f2e4 18%, #c2f2e4 86%, transparent 86%); padding: 0 5px; margin: 0 2px; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .is-dark-theme .hl-cyan { background: linear-gradient(180deg, transparent 18%, rgba(45,212,191,.30) 18%, rgba(45,212,191,.30) 86%, transparent 86%); color: #99f6e4; }
  .ltr-run { direction: ltr; unicode-bidi: isolate; display: inline; padding: 0 2px; }
  .slide-canvas-inner { width: 540px; height: 675px; padding: 30px 28px 20px 28px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; font-size: 21px; line-height: 1.72; font-weight: 700; word-wrap: break-word; }
  .slide-body-content { display: flex; flex-direction: column; gap: 6px; margin: auto 0; }
  .slide-cover-mode .slide-body-content { align-items: center; text-align: center; gap: 20px; }
  .slide-line-title { text-align: center; font-weight: 800; line-height: 1.55; margin-bottom: 4px; }
  .slide-line-cover { text-align: center; font-weight: 800; line-height: 1.45; margin-bottom: 6px; }
  .slide-line-spacer { height: 0.45em; }
  .slide-footer { display: flex; align-items: center; justify-content: space-between; padding-top: 8px; margin-top: auto; opacity: 0.65; font-size: 14px; font-weight: 700; }
</style>
</head>
<body>
<div id="mount"></div>
<script>
  const SLIDES = ${JSON.stringify(slides)};
  const THEME = ${JSON.stringify(theme)};
  const IS_DARK = ${JSON.stringify(isDark)};
  const WATERMARK = ${JSON.stringify(WATERMARK)};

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
        p.style.fontSize = Math.round(currentSize * (isCover ? 1.28 : (isWordSlide ? 1.45 : 1.15))) + 'px';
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
    while (body.scrollHeight > maxAllowedH && currentSize > 13) {
      currentSize = Math.round((currentSize - 0.5) * 10) / 10;
      el.style.fontSize = currentSize + 'px';
      el.style.lineHeight = currentSize <= 16 ? '1.6' : '1.72';
      el.querySelectorAll('.slide-line-cover').forEach(t => t.style.fontSize = Math.round(currentSize * 1.9) + 'px');
      el.querySelectorAll('.slide-line-title').forEach(t => t.style.fontSize = Math.round(currentSize * (isCover ? 1.28 : (isWordSlide ? 1.45 : 1.15))) + 'px');
    }
  };
</script>
</body>
</html>`;
}

async function renderSlidesToJpg(slides, theme, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 540, height: 675 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await page.setContent(buildRenderHtml(slides, theme), { waitUntil: 'networkidle' });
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
    '📌 احفظ المنشور للمراجعة، واكتب في التعليقات: كم كلمة كنت تعرفها؟',
    '📘 كتبي ومكتبة Omniscient كاملة في الرابط بالبايو.',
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
  const hookStyle = HOOK_STYLES[history.nextNumber % HOOK_STYLES.length];

  console.log(`Generating ${lessonId} with theme: ${theme}`);
  const lesson = await generateEnglishLessonWithGemini(history.usedTopics, history.usedWords, hookStyle);

  const outDir = path.join(OUTPUT_ROOT, lessonId);
  const files = await renderSlidesToJpg(lesson.slides, theme, outDir);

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
  history.usedWords.push(...lesson.words.map(w => String(w.word || '').trim()).filter(Boolean));
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf8');
  gitPush([HISTORY_PATH], `Mark ${lessonId} as sent`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
