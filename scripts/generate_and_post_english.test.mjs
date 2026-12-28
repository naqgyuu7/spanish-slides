import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReadingSlide,
  highlightVocab,
  isValidReadingLesson,
  READING_HOOK_STYLES,
  TIKTOK_CATCHY_TITLE,
  buildTikTokTitleAndDescription,
  HASHTAGS,
  APPROVED_THEMES,
  FONT_FAMILY,
  CAIRO_FONT_FACE_CSS,
  buildRenderHtml,
} from './generate_and_post_english.mjs';

const lesson = {
  readingTitleEn: 'A Simple Morning',
  readingTitleAr: 'صباح بسيط',
  sentences: [
    { en: 'Today is a nice and sunny day.', vocab: 'sunny', ar: 'اليوم يوم جميل ومشمس.' },
    { en: 'I wake up early and open the window.', vocab: 'window', ar: 'أستيقظ مبكراً وأفتح النافذة.' },
    { en: 'The air is fresh and cool.', vocab: 'cool', ar: 'الهواء منعش وبارد.' },
    { en: 'I drink a hot cup of coffee and eat bread.', vocab: 'coffee', ar: 'أشرب كوباً ساخناً من القهوة وآكل الخبز.' },
    { en: 'Then, I go for a short walk in the park.', vocab: 'walk', ar: 'ثم أذهب في نزهة قصيرة للمشي في الحديقة.' },
    { en: 'I feel happy and ready for a new day.', vocab: 'happy', ar: 'أشعر بالسعادة والاستعداد ليوم جديد.' },
  ],
};

test('English TikTok reading slide matches Akai example format', () => {
  const slide = buildReadingSlide(lesson);
  assert.ok(slide.startsWith('==A Simple Morning — صباح بسيط=='));
  assert.ok(slide.includes('~~English Text:~~'));
  assert.ok(slide.includes('==sunny==') && slide.includes('==window==') && slide.includes('==happy=='));
  assert.ok(slide.includes('~~الترجمة العربية:~~'));
  assert.ok(slide.indexOf('~~English Text:~~') < slide.indexOf('~~الترجمة العربية:~~'));
  assert.equal(slide.split('\n').filter(Boolean).length, 15); // title+2 labels+6 EN+6 AR, one dense slide
  assert.ok(isValidReadingLesson(lesson));
  assert.ok(!isValidReadingLesson({ sentences: lesson.sentences.slice(0, 5) }));
  assert.equal(highlightVocab('A Sunny day.', 'sunny'), 'A ==Sunny== day.');
});

test('reading hooks varied and hashtags keep fyp set', () => {
  assert.ok(READING_HOOK_STYLES.length >= 5);
  assert.equal(new Set(READING_HOOK_STYLES).size, READING_HOOK_STYLES.length);
  assert.equal(HASHTAGS, '#learnenglish #englishlearning #speakenglish #تعلم_الانجليزية #fyp');
  assert.equal(APPROVED_THEMES.length, 6);
});

test('English slides use embedded Cairo like Spanish, no Google Fonts', () => {
  assert.equal(FONT_FAMILY, 'Cairo');
  const html = buildRenderHtml([buildReadingSlide(lesson)], 'dots-gray', {});
  assert.ok(!html.includes('fonts.googleapis.com'));
  assert.match(html, /@font-face \{ font-family: 'Cairo'/);
  assert.match(html, /font-family: 'Cairo', 'Tajawal', 'Noto Color Emoji'/);
  for (const weight of [600, 700, 800]) {
    assert.ok(CAIRO_FONT_FACE_CSS.includes(`font-weight: ${weight}`), `weight ${weight}`);
  }
  assert.ok(CAIRO_FONT_FACE_CSS.includes('data:font/woff2;base64,'));
});

test('TikTok catchy title always exact, hook is one-sentence description', () => {
  assert.equal(TIKTOK_CATCHY_TITLE, 'Improve Your English 🇬🇧');
  for (const hook of READING_HOOK_STYLES) {
    const { title, description } = buildTikTokTitleAndDescription(hook);
    assert.equal(title, 'Improve Your English 🇬🇧');
    assert.equal(description, hook);
    assert.ok(!description.includes('\n') && !description.includes('#'));
  }
});
