import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_THEMES,
  HASHTAGS,
  assertNoLeakedMarkers,
  assembleLessonSlides,
  BIO_BOOK_LINE,
  VOTING_BOOK_TEXT,
  VOTING_CTA_LINE,
  arabicOrdinal,
  buildCoverSlide,
  buildInstagramBooksSlide,
  buildRenderHtml,
  draftSlotIndex,
} from './generate_and_post.mjs';

const lesson = {
  nextCategory: 'درس',
  nextOption1: 'التحيات والتعارف',
  nextOption2: 'الأرقام من 1 إلى 20',
};
// Real inner slides have several lines; 1-line placeholders would now
// merge as near-empty slides (run111 mergeSparseSlides).
const inner = [2, 3, 4, 5, 6].map(n => `شريحة ${n}\nسطر شرح ${n}\nمثال ${n}`);
const banned = ['السحرية', 'الذهبية', 'الخارقة', 'المذهلة', 'بلا منازع'];

test('slot order is grammar, conversations, words', () => {
  assert.equal(draftSlotIndex(52), 0);
  assert.equal(draftSlotIndex(53), 1);
  assert.equal(draftSlotIndex(54), 2);
});

test('grammar and conversation drafts end in Akai voting slide, no share line', () => {
  for (const n of [0, 1]) {
    const slides = assembleLessonSlides(lesson, 'cover', inner, n, 4);
    assert.equal(slides.length, 6); // no cover slide 2026-12-27
    assert.ok(!slides.includes('__PROMO_SLIDE__'));
    const last = slides[slides.length - 1];
    assert.match(last, /\(Sí\)/);
    assert.match(last, /\(No\)/);
    assert.ok(last.startsWith('# ==ما الدرس التالي ؟==')); // Akai 2026-12-27 no lesson number
    assert.ok(last.includes(VOTING_BOOK_TEXT));
    assert.equal(last.split(VOTING_BOOK_TEXT).length - 1, 1);
    assert.ok(!last.includes(BIO_BOOK_LINE));
    assert.doesNotMatch(last, /وشاركه مع صديق|مستني كومنتاتكم|شراء|اشتر|\$/);
  }
  assert.equal(arabicOrdinal(5), 'الخامس');
  assert.equal(arabicOrdinal(74), 'الرابع والسبعون');
});

test('words draft has NO promo slide and no share line, book text once', () => {
  const slides = assembleLessonSlides(lesson, 'cover', inner, 2, 73);
  assert.equal(slides.length, 6); // no cover slide 2026-12-27
  assert.ok(!slides.includes('__PROMO_SLIDE__'));
  const last = slides[slides.length - 1];
  assert.match(last, /\(Sí\)/);
  assert.ok(last.startsWith('# ==ما الدرس التالي ؟=='));
  assert.ok(!last.includes('احفظ الدرس'));
  assert.ok(!last.includes('وشاركه مع صديق'));
  assert.equal(last.split(VOTING_BOOK_TEXT).length - 1, 1);
  assert.ok(last.trimEnd().endsWith(VOTING_CTA_LINE));
  const html = buildRenderHtml(slides, 'cream-dashed', 'Cairo', { headline:'', images:[], body:'', subline:'', cta:'' });
  assert.ok(!html.includes('__PROMO_SLIDE__'));
  assert.match(html, /voting-book-text/);
  assert.match(html, /voting-wrap-line/);
});

test('TikTok caption hashtags stay at exactly five', () => {
  assert.equal((HASHTAGS.match(/#/g) || []).length, 5);
});

import { resolveDraftSlotIndex } from './generate_and_post.mjs';

test('slot resolves from explicit input and scheduled UTC hour', () => {
  process.env.LESSON_SLOT = 'words';
  assert.equal(resolveDraftSlotIndex(52), 2);
  delete process.env.LESSON_SLOT;
  process.env.GITHUB_EVENT_NAME = 'schedule';
  assert.equal(resolveDraftSlotIndex(99, new Date('2026-12-15T13:47:00Z')), 0);
  assert.equal(resolveDraftSlotIndex(99, new Date('2026-12-15T16:47:00Z')), 1);
  assert.equal(resolveDraftSlotIndex(99, new Date('2026-12-15T18:47:00Z')), 2);
  delete process.env.GITHUB_EVENT_NAME;
});

test('cover slide is the previous text design: no photo, no marker', () => {
  const cover = buildCoverSlide('أهم أدوات التعريف (El و La و Los و Las) لتبدأ التحدث بالإسبانية بشكل صحيح');
  assert.doesNotMatch(cover, /COVERIMG|COVERURL|\[\[|https?:\/\//);
  assert.match(cover, /## @@تعلم اللغة الإسبانية/);
  assert.match(cover, /اسحب لليسار/);
  const html = buildRenderHtml([cover], 'dots-gray', 'Tajawal', {});
  assert.doesNotMatch(html, /photo-cover-mode|COVERURL|COVERIMG/);
});

test('leaked-marker guard fails closed, valid word-image line passes', () => {
  assert.throws(() => assertNoLeakedMarkers(['[[COVERURL:https://cdn.stocksnap.io/x.jpg]]']));
  assert.throws(() => assertNoLeakedMarkers(['نص [[IMG:house]]']));
  assert.throws(() => assertNoLeakedMarkers(['رابط https://example.com في النص']));
  assert.doesNotThrow(() => assertNoLeakedMarkers(['[[IMGURL:https://example.com/house.jpg]]', 'شريحة نظيفة']));
});

test('TikTok hashtags are exactly the approved five', () => {
  assert.equal(HASHTAGS, '#learnspanish #تعلم_اللغة_الاسبانية #تعلم_الاسبانية_للمبتدئين #تعلم_الاسبانية #spain🇪🇸');
});

import { rankGeminiModels } from './generate_and_post.mjs';
test('flash models rank before pro for quota fallback', () => {
  const ranked = rankGeminiModels(['models/gemini-3.1-pro','models/gemini-2.5-flash','models/gemini-2.0-flash','models/gemini-2.5-flash-lite']);
  assert.equal(ranked[0], 'models/gemini-2.5-flash');
  assert.equal(ranked[ranked.length-1], 'models/gemini-3.1-pro');
});

test('instagram final slide is a light text-only books ad', () => {
  const slide = buildInstagramBooksSlide();
  assert.match(slide, /الإسبانية من الصفر إلى الطلاقة/);
  assert.match(slide, /الرابط في البايو/);
  assert.doesNotMatch(slide, /COVERURL|COVERIMG|\[\[|https?:\/\/|\$|اشتر|شراء الآن/);
  for (const word of banned) assert.ok(!slide.includes(word), word);
});

test('TikTok backgrounds rotate all light backgrounds', () => {
  // Default TARGET_PLATFORM in tests is tiktok. Akai 2026-12-19:
  // «ارجع الخلفيات كلها» — all previous light themes + creamy dotted.
  assert.deepEqual(APPROVED_THEMES, ['easynotes', 'lined-cream', 'dots-gray', 'lined-blue', 'paper-warm', 'cream-dashed']);
  const html = buildRenderHtml(['شريحة اختبار'], 'cream-dashed', 'Cairo', {});
  assert.match(html, /theme-cream-dashed/);
  assert.match(html, /#fdf9ef/);
});

import { stripImageMarkers, enforceImagePolicy, enforceSpainVocabulary, scoreWordImage } from './generate_and_post.mjs';

test('TikTok: image markers stripped from every slot incl. words; Instagram words keeps them', () => {
  const slides = ['درس\n[[IMG:coffee]]\nنص'];
  assert.equal(stripImageMarkers(slides, 0)[0].includes('[[IMG'), false);
  assert.equal(stripImageMarkers(slides, 1)[0].includes('[[IMG'), false);
  assert.equal(stripImageMarkers(slides, 2)[0].includes('[[IMG'), false);
  // Instagram unchanged: explicit words slot keeps markers.
  assert.equal(stripImageMarkers(slides, 2, true)[0].includes('[[IMG:coffee]]'), true);
  assert.equal(stripImageMarkers(slides, 0, true)[0].includes('[[IMG'), false);
  // Deny by default: no/unknown slot never keeps images.
  assert.equal(stripImageMarkers(slides)[0].includes('[[IMG'), false);
  assert.equal(stripImageMarkers(slides, undefined)[0].includes('[[IMG'), false);
});

test('regression Lesson 67: grammar lesson with IMG markers leaves with zero images', () => {
  // Este/Esta/Esto grammar content, model emitted word-card images.
  const grammarSlides = [
    'Este libro = هذا الكتاب\n[[IMG:book]]\nEste libro es bueno',
    'Este coche = هذه السيارة\n[[IMG:car]]\n[[IMGURL:https://x.test/dollar.jpg]]',
    'Esto = هذا\n[[IMG:box]]\n¿Qué es esto?',
  ];
  for (const slot of [0, 1, 2]) {
    const out = enforceImagePolicy(grammarSlides, slot);
    assert.equal(out.some(slide => slide.includes('[[IMG')), false);
    assert.match(out[0], /Este libro/);
  }
  // Instagram words slot keeps markers for relevance-checked resolution.
  assert.equal(enforceImagePolicy(grammarSlides, 2, true)[0].includes('[[IMG:book]]'), true);
});

test('Spain vocabulary enforced deterministically', () => {
  assert.equal(enforceSpainVocabulary('Quiero un jugo y un carro'), 'Quiero un zumo y un coche');
});

test('word image scoring rejects irrelevant and graphic results', () => {
  const good = { title: 'Fresh apple on table', tags: [{ name: 'apple' }], url: 'https://x.test/apple.jpg', width: 1600, height: 1000, source: 'stocksnap' };
  const bad = { title: 'human rights food shelter', tags: [], url: 'https://x.test/rights.jpg', width: 1600, height: 1000 };
  const graphic = { title: 'apple icon illustration', tags: [{ name: 'apple' }], url: 'https://x.test/a.jpg', width: 1600, height: 1000 };
  assert.ok(scoreWordImage(good, 'apple') >= 0);
  assert.equal(scoreWordImage(bad, 'right direction'), -1);
  assert.equal(scoreWordImage(graphic, 'apple'), -1);
});

import { innerSlidesTemplate, innerSlideCount } from './generate_and_post.mjs';

test('each draft type has its own explanation format', () => {
  const grammar = innerSlidesTemplate(0);
  const sentences = innerSlidesTemplate(1);
  const words = innerSlidesTemplate(2);
  assert.ok(grammar.includes('الشرائح الداخلية الـ 5') && grammar.includes('مثال:') && grammar.includes('خامساً: اقرأ هذه المحادثة') && !grammar.includes('سادساً'));
  assert.ok(sentences.includes('محادثات وجمل يومية') && sentences.includes('جمل جاهزة ستحتاجها') && sentences.includes('~~الترجمة:~~') && sentences.includes('@@النطق:@@'));
  assert.ok(!sentences.includes('==🔑 أولاً: القاعدة ببساطة:=='));
  assert.ok(words.includes('مراجعة الكلمات') && !words.includes('[[IMG:english'));
  assert.ok(words.includes('ممنوع نهائياً أي صورة'));
  assert.ok(!words.includes('==🔑 أولاً: القاعدة ببساطة:=='));
  assert.ok(sentences.includes('ممنوع نهائياً أي صورة'));
});

test('sentences draft: Akai conversations format, 4 conversations + ready phrases', () => {
  const sentences = innerSlidesTemplate(1);
  assert.equal(innerSlideCount(1), 5);
  assert.equal(innerSlideCount(0), 5);
  assert.equal(innerSlideCount(2), 6);
  assert.ok(sentences.includes('4 محادثات قصيرة ثم جمل جاهزة'));
  assert.ok(sentences.includes('# ~~محادثات وجمل يومية بالإسبانية (للمبتدئين)~~'));
  assert.ok(sentences.includes('==1. محادثة') && sentences.includes('==4. محادثة'));
  assert.ok(sentences.includes('5 جمل مرقمة'));
  assert.ok(!sentences.includes('تُقال عندما: [سطر'));
  const html = buildRenderHtml(['==1. محادثة التعارف==\n• Hola.\n~~الترجمة:~~ مرحباً.\n@@النطق:@@ (أُولَا).'], 'easynotes', 'Cairo', {});
  assert.ok(html.includes('slide-conv-mode'));
  assert.ok(html.includes('line-height: 1.95'));
});

import { colorizeLabels, assembleLessonSlides as assemble2 } from './generate_and_post.mjs';
test('الترجمة mint and النطق pistachio colored in every slot', () => {
  assert.deepEqual(colorizeLabels(['1. Hola.\nالترجمة: مرحباً.\nالنطق: (أُولَا).']),
    ['1. Hola.\n~~الترجمة:~~ مرحباً.\n@@النطق:@@ (أُولَا).']);
  // already colored stays single
  assert.deepEqual(colorizeLabels(['~~الترجمة:~~ x\n@@النطق:@@ y']), ['~~الترجمة:~~ x\n@@النطق:@@ y']);
  for (const slot of [0, 1, 2]) {
    const slides = assemble2({ nextOption1: 'أ', nextOption2: 'ب' }, buildCoverSlide('هوك', slot), ['الترجمة: x\nالنطق: y'], slot, 5);
    assert.ok(slides[0].includes('~~الترجمة:~~') && slides[0].includes('@@النطق:@@'), `slot ${slot}`);
  }
  assert.match(buildCoverSlide('هوك', 1), /## @@محادثات إسبانية للمبتدئين 🇪🇸@@/);
  assert.match(buildCoverSlide('هوك', 1), /~~اسحب لليسار لقراءة المحادثات~~/);
  const voting = assemble2({ nextOption1: 'في الفندق والمطار', nextOption2: 'بين الأصدقاء والعمل' }, buildCoverSlide('هوك', 1), ['x'], 1, 5).at(-1);
  assert.ok(voting.includes('# ==ما الدرس التالي ؟=='));
  assert.ok(voting.includes('>> ~~(Sí)~~ محادثات: في الفندق والمطار'));
  assert.ok(voting.includes('>> ~~(No)~~ قواعد وأزمنة: بين الأصدقاء والعمل'));
});

import fs from 'node:fs';
import { FONT_FAMILY, CAIRO_FONT_FACE_CSS } from './generate_and_post.mjs';

test('slides always use bundled Cairo, no Google Fonts network dependency', () => {
  assert.equal(FONT_FAMILY, 'Cairo');
  const html = buildRenderHtml(['شريحة اختبار'], 'dots-gray', 'Tajawal', {});
  assert.ok(!html.includes('fonts.googleapis.com'));
  assert.match(html, /font-family: 'Cairo', 'Tajawal', 'Noto Color Emoji'/);
  for (const weight of [600, 700, 800]) {
    assert.ok(CAIRO_FONT_FACE_CSS.includes(`cairo-${weight}.woff2`) || CAIRO_FONT_FACE_CSS.includes('data:font/woff2;base64,'), `weight ${weight}`);
    assert.ok(fs.existsSync(new URL(`../assets/fonts/cairo-${weight}.woff2.b64`, import.meta.url)));
  }
  assert.ok(fs.existsSync(new URL('../assets/fonts/OFL.txt', import.meta.url)));
});

import { waitForAllGitHubPages, pollTikTokDraftStatus, sendDraftToTikTok } from './generate_and_post.mjs';

test('waitForAllGitHubPages verifies every URL then settles', async () => {
  const checked = [];
  const sleeps = [];
  await waitForAllGitHubPages(['u1', 'u2', 'u3'], {
    fetchFn: async url => { checked.push(url); return { ok: true }; },
    sleep: async ms => { sleeps.push(ms); },
    settleMs: 45000,
  });
  assert.deepEqual(checked, ['u1', 'u2', 'u3']);
  assert.deepEqual(sleeps, [45000]);
});

test('pollTikTokDraftStatus succeeds only on SEND_TO_USER_INBOX', async () => {
  const statuses = ['PROCESSING_DOWNLOAD', 'SEND_TO_USER_INBOX'];
  const status = await pollTikTokDraftStatus('tok', 'pid', {
    fetchFn: async () => ({ ok: true, json: async () => ({ error: { code: 'ok' }, data: { status: statuses.shift() } }) }),
    sleep: async () => {},
  });
  assert.equal(status, 'SEND_TO_USER_INBOX');
});

test('pollTikTokDraftStatus throws on timeout instead of reporting success', async () => {
  await assert.rejects(
    pollTikTokDraftStatus('tok', 'pid', {
      fetchFn: async () => ({ ok: true, json: async () => ({ error: { code: 'ok' }, data: { status: 'PROCESSING_DOWNLOAD' } }) }),
      sleep: async () => {},
      attempts: 3,
    }),
    /did not reach inbox/
  );
});

test('sendDraftToTikTok re-inits once after FAILED then succeeds', async () => {
  let inits = 0;
  const statusByPid = { pid1: 'FAILED', pid2: 'SEND_TO_USER_INBOX' };
  const result = await sendDraftToTikTok('tok', 't', 'd', ['u1'], {
    fetchFn: async (url, opts) => {
      if (url.includes('/content/init/')) {
        inits += 1;
        return { ok: true, json: async () => ({ error: { code: 'ok' }, data: { publish_id: `pid${inits}` } }) };
      }
      const pid = JSON.parse(opts.body).publish_id;
      return { ok: true, json: async () => ({ error: { code: 'ok' }, data: { status: statusByPid[pid] } }) };
    },
    sleep: async () => {},
  });
  assert.equal(inits, 2);
  assert.equal(result.status, 'SEND_TO_USER_INBOX');
});

test('sendDraftToTikTok fails loudly when re-init also fails', async () => {
  let inits = 0;
  await assert.rejects(
    sendDraftToTikTok('tok', 't', 'd', ['u1'], {
      fetchFn: async url => {
        if (url.includes('/content/init/')) {
          inits += 1;
          return { ok: true, json: async () => ({ error: { code: 'ok' }, data: { publish_id: `pid${inits}` } }) };
        }
        return { ok: true, json: async () => ({ error: { code: 'ok' }, data: { status: 'FAILED', fail_reason: 'pull_failed' } }) };
      },
      sleep: async () => {},
    }),
    /failed after re-init/
  );
  assert.equal(inits, 2);
});

import { splitCrowdedSlides, wrapLongSlideLine } from './generate_and_post.mjs';

test('grammar slides are uncrowded: 7 inner slides, max 7 short lines', () => {
  const grammar = innerSlidesTemplate(0);
  assert.ok(grammar.includes('7 أسطر قصيرة كحد أقصى'));
  assert.ok(grammar.includes('45 حرفاً كحد أقصى'));
  assert.ok(grammar.includes('لا تزاحم الجمل'));
  assert.ok(!grammar.includes('9 أسطر'));
  const crowded = ['==رابعاً: أخطاء شائعة:==\n\n❌ Voy en casa\n✅ Voy a casa\nمعناها: أذهب إلى البيت.\n\n❌ Soy en España\n✅ Soy de España\nمعناها: أنا من إسبانيا.\n\n❌ Voy a el parque\n✅ Voy al parque\nمعناها: أذهب إلى الحديقة.'];
  // Akai format: numbered-example / dialogue slides stay whole like his result
  const examples = ['==رابعاً: كوّن 4 جمل كاملة الآن==\n\n1. ¿Qué es esto?\nالترجمة: ما هذا؟\nالنطق: (كِي إِس إِسْتُو؟).\n\n2. ¿Dónde está el baño?\nالترجمة: أين يوجد الحمام؟\nالنطق: (دُونْدِي إِسْتَا إِل بَانْيُو؟).'];
  assert.equal(splitCrowdedSlides(examples).length, 1);
  const split = splitCrowdedSlides(crowded);
  assert.ok(split.length >= 2);
  for (const slide of split) {
    assert.ok(slide.split('\n').filter(l => l.trim()).length <= 7, slide);
  }
  const wrapped = wrapLongSlideLine('حرف En يعني في للمكان أو وسيلة النقل وحرف De يعني من للأصل أو للملكية دائماً');
  assert.ok(wrapped.length >= 2);
  assert.ok(wrapped.every(l => l.length <= 48));
});

test('render has safe side margins and per-line width overflow check', () => {
  const html = buildRenderHtml(['شريحة قواعد طويلة للاختبار'], 'lined-blue', 'Cairo', {});
  // Akai original 2026-12-27: NO frame/border, background edge-to-edge
  assert.ok(html.includes('.slide-canvas-inner.slide-his-mode { position: relative; padding: 32px 30px 20px 30px; }'));
  assert.ok(!html.includes('.slide-his-mode::after'));
  assert.ok(!html.includes('border-radius: 22px'));
  assert.ok(html.includes('justify-content: space-evenly'));
  assert.ok(html.includes('text-wrap: pretty'));
  assert.ok(html.includes('(isConv ? 25 : 27)')); // Akai 2026-12-27 enlarged font + smart fill
  assert.ok(html.includes('__slideFill'));
  assert.ok(html.includes('lineWidthOverflow'));
  // Dialogue auto-fit: cap is the body box itself (a smaller cap shrank
  // 6-turn dialogue to the 13px floor), his-mode beats sentences-mode
  // gap, and unreadable <15px fails the rendered QA gate.
  assert.ok(html.includes('const contentHeight = () => {'));
  assert.ok(html.includes('.slide-his-mode.slide-sentences-mode.slide-dense .slide-body-content { gap: 2px; }'));
  assert.ok(html.includes('small writing: body font'));
});

import { HOOK_STYLES, PINNED_TITLE_RULES, seriesForLesson, ensureDistinctCatchyTitle, buildDescriptionWithPromiseFirstLine } from './generate_and_post.mjs';

test('pinned strategy: hooks are promise/situation, never lesson names', () => {
  for (const hook of HOOK_STYLES) assert.doesNotMatch(hook, /تصريف أفعال|الفرق بين|ضمائر الفاعل|القاعدة المختصرة/);
  assert.match(PINNED_TITLE_RULES, /وعد واضح أو موقف حقيقي/);
  assert.match(PINNED_TITLE_RULES, /مختلف تماماً عن coverHook/);
});

test('series rotation: situations, 10 words, alternating pronunciation', () => {
  assert.equal(seriesForLesson(53, []).name, 'مواقف في إسبانيا');
  assert.equal(seriesForLesson(54, []).name, '10 كلمات');
  assert.equal(seriesForLesson(49, []), null);
  assert.equal(seriesForLesson(52, []).name, 'أسرار النطق');
  const next = seriesForLesson(53, ['سلسلة مواقف في إسبانيا: أوقفك شرطي في الشارع']);
  assert.doesNotMatch(next.topic, /شرطي/);
  assert.equal(innerSlideCount(2), 6);
  assert.match(innerSlidesTemplate(2), /10 كلمات بالضبط/);
});

test('catchy title distinct from hook; caption first line is the promise', () => {
  const hook = 'لو أوقفك شرطي في إسبانيا، احفظ هذه الجمل';
  assert.notEqual(ensureDistinctCatchyTitle(hook, hook, 53), hook);
  assert.equal(ensureDistinctCatchyTitle('تعلم اسباني 🇪🇸 جمل تنقذك', hook, 53), 'تعلم اسباني 🇪🇸 جمل تنقذك');
  const desc = buildDescriptionWithPromiseFirstLine('احفظ الدرس وعلّق', hook);
  assert.equal(desc.split('\n')[0], hook);
});

test('regression: pronunciation series is grammar slot and strips images', () => {
  const series = seriesForLesson(52, [], 0);
  assert.equal(series.name, 'أسرار النطق');
  const out = enforceImagePolicy(['حرف C\n[[IMG:letter]]\ncasa'], 0);
  assert.equal(out[0].includes('[[IMG'), false);
  // Explicit slot wins over lesson-number rotation (desync guard).
  assert.equal(seriesForLesson(67, [], 2).name, '10 كلمات');
  assert.equal(seriesForLesson(67, [], 0), null);
});

test('slide text design: == yellow, @@ pistachio, ~~ mint (Akai legend بيستاج)', () => {
  const html = buildRenderHtml(['# @@العنوان الرئيسي@@\n\n==عنوان فرعي:==\n\nكلمة ~~Ser~~ مهمة'], 'easynotes', 'Cairo', {});
  assert.match(html, /\.hl-pistachio \{[^}]*#f5fe93/); assert.ok(!/\.hl-pistachio \{[^}]*#f3eb7a/.test(html)); assert.match(html, /\.hl-blue \{[^}]*#b4f1ea/);
  assert.match(html, /\.hl-yellow \{[^}]*#f3eb7a/);
  
  assert.ok(html.includes("'<span class=\"hl-pistachio\">$1</span>'"));
  assert.match(html, /\.hl-mint \{[^}]*#b4f1ea/);
  assert.match(html, /hl-blue/);
  assert.doesNotMatch(html, /hl-cyan|hl-pink|#fecdd3/);
  for (const slot of [0, 1, 2]) {
    const tpl = innerSlidesTemplate(slot);
    assert.match(tpl, /البيستاج الليموني الفاتح @@\.\.\.@@/);
    assert.match(tpl, /الأصفر ==\.\.\.== لعناوين الأقسام/);
    assert.match(tpl, /السماوي ~~\.\.\.~~ لعنوان الدرس/);
    if (slot === 1) { assert.match(tpl, /# ~~محادثات وجمل يومية/); assert.match(tpl, /~~الترجمة:~~/); assert.match(tpl, /@@النطق:@@/); }
    else { assert.match(tpl, /# ~~الدرس \[الترتيبي\]/); assert.match(tpl, /• @@\[/); }
  }
  assert.match(buildCoverSlide('لو أوقفك شرطي في إسبانيا'), /## @@تعلم اللغة الإسبانية/);
});

test('cover hook shortened deterministically so slide 1 title passes QA', async () => {
  const { shortenCoverHook } = await import('./generate_and_post.mjs');
  const long = 'لو أوقفك شرطي في إسبانيا وسألك عن أوراقك ولم تفهم كلمة واحدة منه احفظ هذه الجمل القصيرة ورد بثقة من أول مرة';
  const short = shortenCoverHook(long);
  assert.ok(short.length <= 76, short);
  assert.ok(long.startsWith(short));
  assert.ok(!/[،,—-]$/.test(short));
  const cover = buildCoverSlide(long, 1);
  for (const line of cover.split('\n')) {
    if (/^#{1,2}\s/.test(line.trim())) assert.ok(line.trim().replace(/@@|==|~~/g, '').length <= 80, line);
  }
  assert.equal(shortenCoverHook('هوك قصير'), 'هوك قصير');
});

test('cover title includes Spain flag emoji', () => { assert.match(fs.readFileSync(new URL('./generate_and_post.mjs', import.meta.url), 'utf8'), /@@تعلم اللغة الإسبانية 🇪🇸@@/); });

test('cover title stays on one line: nowrap, wide bar, auto-fit font', () => {
  const html = buildRenderHtml([buildCoverSlide('الدرس الثاني من الصفر: الأرقام من 1 إلى 10 بالإسبانية وطريقة نطقها')], 'cream-dashed', 'Cairo', {});
  assert.match(html, /\.slide-line-cover \{[^}]*white-space: nowrap;[^}]*width: calc\(100% \+ 88px\)/);
  assert.match(html, /while \(t\.scrollWidth > t\.clientWidth && coverSz > 28\)/);
});

import { buildVotingSlide } from './generate_and_post.mjs';

test('voting slide: Akai exact structure, example topics, no share line', () => {
  const slide = buildVotingSlide({
    nextOption1: 'كيف تسأل: أين، متى، كم، وماذا بالإسبانية من الصفر',
    nextOption2: 'الأشهر والفصول الأربعة بالإسبانية وطريقة نطقها',
  }, 'tiktok-value', 4);
  assert.equal(slide, [
    '# ==ما الدرس التالي ؟==',
    '',
    '>> ~~(Sí)~~ محادثات: كيف تسأل',
    'جمل جاهزة تستعملها كل يوم، وتتحدث بها بثقة في مواقف حقيقية',
    '>> ~~(No)~~ قواعد وأزمنة: الأشهر والفصول الأربعة',
    'افهم القاعدة خطوة بخطوة، بأمثلة سهلة وتمارين قصيرة تثبّت الدرس',
    '==صوّت الآن في التعليقات 👇==',
    '',
    VOTING_BOOK_TEXT,
    VOTING_CTA_LINE,
  ].join('\n'));
  assert.doesNotMatch(slide, /وشاركه مع صديق|مستني كومنتاتكم/);
  assert.ok(!slide.includes(BIO_BOOK_LINE));
  const html = buildRenderHtml([slide], 'cream-dashed', 'Cairo', { headline:'', images:[], body:'', subline:'', cta:'' });
  assert.match(html, /voting-wrap-line/);
  // Akai 2026-12-20: voting text starts from the right (RTL), never centered
  assert.match(html, /\.slide-voting-rtl \.slide-body-content p \{ text-align: right !important; text-wrap: pretty/);
  assert.match(html, /slide-voting-rtl/);
  assert.match(html, /voting line not right-aligned \(RTL\)/);
});

import { CONJUGATION_PRONOUNS, NEXT_CONJUGATION_TOPIC, validateConjugationSlides } from './generate_and_post.mjs';

const conjSlide = ['==الحاضر: hablar==','yo — ~~hablo~~ (آبْلو)','tú — ~~hablas~~ (آبْلاس)','usted — ~~habla~~ (آبْلا)','él/ella — ~~habla~~ (آبْلا)','nosotros/as — ~~hablamos~~ (آبْلاموس)','vosotros/as — ~~habláis~~ (آبْلايس)','ustedes — ~~hablan~~ (آبْلان)','ellos/ellas — ~~hablan~~ (آبْلان)'].join('\n');

test('conjugation: all 8 pronouns in one slide per tense (Akai)', () => {
  assert.deepEqual(CONJUGATION_PRONOUNS, ['yo','tú','usted','él/ella','nosotros/as','vosotros/as','ustedes','ellos/ellas']);
  assert.doesNotThrow(() => validateConjugationSlides([conjSlide], NEXT_CONJUGATION_TOPIC));
  // partial pronoun list is rejected
  assert.throws(() => validateConjugationSlides([conjSlide.split('\n').slice(0,5).join('\n')], NEXT_CONJUGATION_TOPIC), /8 pronouns|no complete/);
  // conjugation lesson without a complete slide is rejected
  assert.throws(() => validateConjugationSlides(['شرح عام بلا ضمائر'], NEXT_CONJUGATION_TOPIC), /no complete/);
  // non-conjugation lesson untouched
  assert.doesNotThrow(() => validateConjugationSlides(['شرح عام'], 'أدوات التعريف'));
  // crowded-splitter keeps the 9-line conjugation slide whole
  const split = splitCrowdedSlides([conjSlide]);
  assert.equal(split.length, 1);
  assert.equal(split[0].split('\n').length, 9);
  // grammar template carries the rule
  const tpl = innerSlidesTemplate(0);
  assert.match(tpl, /كل زمن في شريحة واحدة كاملة بكل الضمائر الثمانية/);
  assert.match(tpl, /nosotros\/as/);
});

test('next grammar lesson is the conjugation lesson, once', () => {
  const next = seriesForLesson(73, [], 0);
  assert.equal(next.topic, NEXT_CONJUGATION_TOPIC);
  assert.match(next.instruction, /كل الضمائر الثمانية/);
  // after it is used, normal rotation resumes (no repeat)
  const after = seriesForLesson(76, [NEXT_CONJUGATION_TOPIC], 0);
  assert.notEqual(after?.topic, NEXT_CONJUGATION_TOPIC);
});

import { validateVisualQa, LIGHT_THEMES } from './generate_and_post.mjs';

// Akai 2026-12-19: visual verification gate — if conditions are not met,
// the draft must NOT be sent. Every failure below must throw.
const qaSlides = (slot = 0) => assembleLessonSlides(
  lesson, buildCoverSlide('لو أوقفك شرطي في إسبانيا، احفظ هذه الجمل 🚨'), inner, slot);

test('visual QA gate passes a compliant draft on all light backgrounds', () => {
  for (const theme of LIGHT_THEMES) {
    assert.equal(validateVisualQa(qaSlides(0), { slot: 0, theme }).ok, true);
    assert.equal(validateVisualQa(qaSlides(2), { slot: 2, theme }).ok, true);
  }
  assert.deepEqual(LIGHT_THEMES, ['easynotes', 'lined-cream', 'dots-gray', 'lined-blue', 'paper-warm', 'cream-dashed']);
});

test('visual QA gate rejects dark backgrounds', () => {
  for (const theme of ['dark', 'dark-grid', 'dark-dots', 'dark-check']) {
    assert.throws(() => validateVisualQa(qaSlides(0), { slot: 0, theme }), /Visual QA gate failed; draft NOT sent/);
  }
});

test('visual QA gate rejects first/cover slide (removed 2026-12-27)', () => {
  const slides = [buildCoverSlide('هوك'), ...qaSlides(0)];
  assert.throws(() => validateVisualQa(slides, { slot: 0, theme: 'dots-gray' }), /first\/cover slide present/);
});

test('visual QA gate rejects a promo slide / price CTA', () => {
  const withPromo = [...qaSlides(2), '__PROMO_SLIDE__'];
  assert.throws(() => validateVisualQa(withPromo, { slot: 2, theme: 'cream-dashed' }), /promo|voting/);
  const withPrice = qaSlides(0);
  withPrice[1] += '\nالكتاب كاملاً بـ $24.99 فقط';
  assert.throws(() => validateVisualQa(withPrice, { slot: 0, theme: 'dots-gray' }), /price\/purchase CTA/);
});

test('voting book text catchy short (Akai 2026-12-27)', () => {
  assert.equal(VOTING_BOOK_TEXT, '==كتاب الإسبانية من الصفر إلى الطلاقة==\n50 درسًا من ==A1 إلى C1==: قواعد وحوارات وتمارين ونطق بالعربية.');
  assert.equal(VOTING_CTA_LINE, '~~الرابط في البايو — ابدأ اليوم 👇~~');
});

test('visual QA gate requires voting book text exactly once, on voting slide', () => {
  const missing = qaSlides(0);
  missing[missing.length - 1] = missing[missing.length - 1].replace(VOTING_BOOK_TEXT, '');
  assert.throws(() => validateVisualQa(missing, { slot: 0, theme: 'dots-gray' }), /exactly once/);
  const twice = qaSlides(0);
  twice[1] += '\n' + VOTING_BOOK_TEXT;
  assert.throws(() => validateVisualQa(twice, { slot: 0, theme: 'dots-gray' }), /exactly once/);
  const share = qaSlides(0);
  share[share.length - 1] += '\nوشاركه مع صديق يتعلم الإسبانية 👈';
  assert.throws(() => validateVisualQa(share, { slot: 0, theme: 'dots-gray' }), /deleted share/);
  const oldAd = qaSlides(0);
  oldAd[oldAd.length - 1] += '\n' + BIO_BOOK_LINE;
  assert.throws(() => validateVisualQa(oldAd, { slot: 0, theme: 'dots-gray' }), /old small ad line/);
  const notVotingLast = [...qaSlides(0), 'شريحة إضافية بعد التصويت'];
  assert.throws(() => validateVisualQa(notVotingLast, { slot: 0, theme: 'dots-gray' }), /not the voting slide/);
});

test('visual QA gate rejects images in every TikTok slot incl. words', () => {
  const img = '[[IMGURL:https://example.com/house.jpg]]';
  const grammar = qaSlides(0); grammar[1] += '\n' + img;
  assert.throws(() => validateVisualQa(grammar, { slot: 0, theme: 'dots-gray' }), /no images allowed/);
  const sentences = qaSlides(1); sentences[1] += '\n' + img;
  assert.throws(() => validateVisualQa(sentences, { slot: 1, theme: 'dots-gray' }), /no images allowed/);
  const words = qaSlides(2); words[1] += '\n' + img;
  assert.throws(() => validateVisualQa(words, { slot: 2, theme: 'cream-dashed' }), /no images allowed/);
  assert.equal(validateVisualQa(qaSlides(2), { slot: 2, theme: 'cream-dashed' }).ok, true);
});

test('visual QA gate rejects crowded, overlong, and unbalanced slides', () => {
  const crowded = qaSlides(0);
  crowded[1] = Array.from({ length: 13 }, (_, i) => `سطر ${i + 1}`).join('\n');
  assert.throws(() => validateVisualQa(crowded, { slot: 0, theme: 'dots-gray' }), /crowded/);
  const long = qaSlides(0);
  long[1] = 'كلمة '.repeat(40).trim();
  assert.throws(() => validateVisualQa(long, { slot: 0, theme: 'dots-gray' }), /overlong line/);
  const unbalanced = qaSlides(0);
  unbalanced[1] = 'عنوان @@غير مغلق';
  assert.throws(() => validateVisualQa(unbalanced, { slot: 0, theme: 'dots-gray' }), /unbalanced/);
  const empty = qaSlides(0); empty[2] = '   ';
  assert.throws(() => validateVisualQa(empty, { slot: 0, theme: 'dots-gray' }), /empty slide/);
});

test('rendered visual QA is wired into the render HTML and send path', () => {
  const html = buildRenderHtml(qaSlides(0), 'cream-dashed', 'Cairo', { headline: '', images: [], body: '', subline: '', cta: '' });
  assert.match(html, /__slideQa/);
  assert.match(html, /one-line title\/line wrapped/);
  assert.match(html, /clipped line outside slide/);
  assert.match(html, /lines stuck\/overlapping/);
  assert.doesNotMatch(html, /cover flag/); // cover removed 2026-12-27
});

test('last slide yellow+sky only, no pistachio; no small writing floors (Akai 2026-12-27)', () => {
  const last = buildVotingSlide({ nextOption1: 'في الفندق والمطار', nextOption2: 'تصريف فعل tener في الحاضر' }, 'tiktok-value', 7, 0);
  assert.ok(!last.includes('@@'), 'pistachio @@ on last slide');
  assert.ok(last.includes('==A1 إلى C1=='));
  assert.ok(!buildInstagramBooksSlide().includes('@@'));
  const html = buildRenderHtml(['# ==عنوان==', 'نص'], 'dots-gray', 'Cairo', {});
  assert.match(html, /currentSize > 22/);
  assert.match(html, /small writing/);
  assert.match(html, /slide-footer \{[^}]*font-size: 16px/);
  assert.doesNotMatch(html, /ts > 1[034]|currentSize > 13|font-size: 1[34]px/);
});

test('long inner title shortened to fit one line; no cover flag QA (run108/109)', async () => {
  const { fitSlideTitles } = await import('./generate_and_post.mjs');
  const out = fitSlideTitles(['# ~~الدرس الخامس والسبعون: الفرق بين حرفي الجر في الإسبانية واستعمالهما الصحيح~~\nمحتوى']);
  const title = out[0].split('\n')[0].replace(/[#~]/g,'').trim();
  assert.ok(title.length <= 34, title);
  assert.ok(!title.startsWith('الدرس'), title);
  // Run109 exact title (33 chars) stays whole; CSS box + measured
  // render-fit keep it one line at >=28px.
  const run109 = fitSlideTitles(['# ~~الدرس التاسع: في السوق: كم الثمن؟~~\nمحتوى']);
  assert.equal(run109[0].split('\n')[0], '# ~~الدرس التاسع: في السوق: كم الثمن؟~~');
  const html = buildRenderHtml(['# ==عنوان==', 'نص'], 'dots-gray', 'Cairo', {});
  assert.match(html, /slide-his-mode \.slide-body-content p\.slide-line-title \{[^}]*width: calc\(100% \+ 48px\)[^}]*white-space: nowrap/);
  assert.match(html, /t\.scrollWidth > t\.clientWidth && ts > 28/);
});

test('sparse slide smart fill: grow past 30px + space-between distribution (run110)', () => {
  const html = buildRenderHtml(['# ~~عنوان قصير~~', 'سطر واحد فقط.'], 'dots-gray', 'Cairo', {});
  // Few lines may grow bigger than the usual 30px cap.
  assert.match(html, /sparseLineCount <= 4 \? 40 : \(sparseLineCount <= 7 \? 34 : 30\)/);
  assert.match(html, /currentSize < growCap/);
  // Still sparse after growing: distribute edge-to-edge instead of
  // space-evenly leaving a ~200px empty bottom.
  assert.match(html, /!isCover && !isVoting && contentHeight\(\) < maxAllowedH \* 0\.92\) \{\s*body\.style\.justifyContent = 'space-between';/);
  // Empty-bottom QA stays fail-closed; no small writing introduced.
  assert.match(html, /empty bottom too large \(smart fill\)/);
  assert.match(html, /currentSize < 22/);
});

import { mergeSparseSlides } from './generate_and_post.mjs';

test('near-empty slide merges into neighbour (run111 heading-only slide 2)', () => {
  const lines = s => s.split('\n').filter(l => l.trim()).length;
  // Heading alone between real slides joins the content it introduces.
  const out = mergeSparseSlides([
    '# ~~في السوق~~\nمقدمة قصيرة.\n• @@el precio@@ — الثمن',
    '==ثانياً: اسأل عن الثمن==',
    '• @@¿Cuánto cuesta?@@ — كم الثمن؟\n• @@Gracias@@ — شكراً\n• @@De nada@@ — عفواً',
  ]);
  assert.equal(out.length, 2);
  assert.ok(out[1].startsWith('==ثانياً: اسأل عن الثمن=='));
  assert.ok(out.every(s => lines(s) > 2));
  // Trailing sparse slide merges into the previous one.
  const tail = mergeSparseSlides(['سطر\nسطر\nسطر\nسطر', '==مراجعة==\nكم كلمة حفظت؟']);
  assert.equal(tail.length, 1);
  assert.ok(tail[0].includes('==مراجعة=='));
  // Dense neighbours: rebalance blocks instead of exceeding 12 lines.
  const dense = Array.from({ length: 12 }, (_, i) => 'سطر ' + i).join('\n');
  const blocks = ['كتلة أولى\nسطر', 'كتلة ثانية\nسطر', 'كتلة ثالثة\nسطر', 'كتلة رابعة\nسطر', 'كتلة خامسة\nسطر', 'كتلة سادسة\nسطر'].join('\n\n');
  const rebalanced = mergeSparseSlides([dense, '==عنوان وحيد==', blocks]);
  assert.ok(rebalanced.every(s => lines(s) > 2 && lines(s) <= 12), rebalanced.map(lines).join(','));
  // Normal slides untouched; empty slides dropped.
  const normal = mergeSparseSlides(['أ\nب\nج', '', 'د\nهـ\nو']);
  assert.deepEqual(normal, ['أ\nب\nج', 'د\nهـ\nو']);
  // Assemble path: heading-only inner slide never reaches rendering.
  const assembled = assembleLessonSlides(lesson, '', [
    '# ~~درس~~\nمقدمة.\n• @@hola@@ — مرحباً',
    '==ثانياً: التطبيق==',
    '• @@gracias@@ — شكراً\n• @@adiós@@ — وداعاً\n• @@por favor@@ — من فضلك',
  ], 0, 91);
  assert.ok(assembled.slice(0, -1).every(s => lines(s) > 2));
});

import { splitOverflowingSlide } from './generate_and_post.mjs';

test('crowded slide splits instead of aborting (run113 slide 6 h=150)', () => {
  const lines = s => s.split('\n').filter(l => l.trim()).length;
  // 6-turn dialogue (heading + 18 lines): the shape that overflowed.
  const turn = n => `أحمد: ¿Dónde está la estación número ${n} de la ciudad?\n~~الترجمة:~~ أين توجد المحطة رقم ${n} في المدينة؟\n@@النطق:@@ (دُونْدِي إِسْتَا لَا إِسْتَاثْيُون نُومِيرُو ${n}).`;
  const dialogue = ['==محادثة في المحطة==', ...[1, 2, 3, 4, 5, 6].map(turn)].join('\n\n');
  const parts = splitOverflowingSlide(dialogue);
  assert.equal(parts.length, 2);
  // Balanced, heading only on first half, no turn torn apart.
  assert.ok(Math.abs(lines(parts[0]) - lines(parts[1])) <= 3, parts.map(lines).join(','));
  assert.ok(parts[0].startsWith('==محادثة في المحطة=='));
  assert.ok(!parts[1].includes('==محادثة'));
  for (const p of parts) {
    assert.equal((p.match(/الترجمة:/g) || []).length, (p.match(/النطق:/g) || []).length, p);
    assert.ok(lines(p) <= 12, p);
  }
  assert.equal([1, 2, 3, 4, 5, 6].every(n => parts.join('\n').includes(`número ${n}`)), true);
  // Numbered examples keep example+translation+pronunciation together.
  const examples = ['==أمثلة==', ...[1, 2, 3, 4].map(n => `${n}. Quiero un billete para mañana por la mañana.\n~~الترجمة:~~ أريد تذكرة لغد في الصباح.\n@@النطق:@@ (كْيِيرُو أُون بِيِّيتِي).`)].join('\n\n');
  const exParts = splitOverflowingSlide(examples);
  assert.equal(exParts.length, 2);
  for (const p of exParts) assert.equal((p.match(/^\d+\./gm) || []).length, (p.match(/الترجمة:/g) || []).length, p);
  // Voting and conjugation slides never split (fail closed instead).
  assert.equal(splitOverflowingSlide(buildVotingSlide(lesson, 'tiktok-value', 91, 0)), null);
  assert.equal(splitOverflowingSlide(conjSlide), null);
  // Tiny slide: nothing sensible to split.
  assert.equal(splitOverflowingSlide('سطر واحد\nسطر ثانٍ'), null);
  // Renderer wires measured overflow to the splitter + re-render.
  const src = fs.readFileSync(new URL('./generate_and_post.mjs', import.meta.url), 'utf8');
  assert.match(src, /overflow\.heightOverflow > 4[\s\S]{0,300}splitOverflowingSlide\(renderSlides\[i\]\)/);
  assert.match(src, /split into two and re-rendering/);
});
