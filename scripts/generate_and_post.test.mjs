import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HASHTAGS,
  assembleLessonSlides,
  buildPromoConfig,
  buildRenderHtml,
  draftSlotIndex,
  isTikTokPromoSlot,
} from './generate_and_post.mjs';

const lesson = {
  nextCategory: 'درس',
  nextOption1: 'التحيات والتعارف',
  nextOption2: 'الأرقام من 1 إلى 20',
};
const inner = ['شريحة 2', 'شريحة 3', 'شريحة 4', 'شريحة 5', 'شريحة 6'];
const banned = ['السحرية', 'الذهبية', 'الخارقة', 'المذهلة', 'بلا منازع'];

test('slot order is grammar, conversations, words', () => {
  assert.equal(draftSlotIndex(52), 0);
  assert.equal(draftSlotIndex(53), 1);
  assert.equal(draftSlotIndex(54), 2);
  assert.equal(isTikTokPromoSlot(52), false);
  assert.equal(isTikTokPromoSlot(53), false);
  assert.equal(isTikTokPromoSlot(54), true);
});

test('grammar and conversation drafts are value-only, ending in word-option voting', () => {
  for (const n of [52, 53]) {
    const slides = assembleLessonSlides(lesson, 'cover', inner, n);
    assert.equal(slides.length, 7);
    assert.ok(!slides.includes('__PROMO_SLIDE__'));
    const last = slides[slides.length - 1];
    assert.match(last, /الخيار الأول/);
    assert.match(last, /الخيار الثاني/);
    assert.doesNotMatch(last, /كتاب|البايو|شراء|المرجع الكامل/);
  }
});

test('words draft ends with exactly one soft single-book promo slide', () => {
  const slides = assembleLessonSlides(lesson, 'cover', inner, 54);
  assert.equal(slides.length, 8);
  assert.equal(slides.filter(s => s === '__PROMO_SLIDE__').length, 1);
  assert.equal(slides[slides.length - 1], '__PROMO_SLIDE__');
  assert.match(slides[slides.length - 2], /الخيار الأول/);

  const promo = buildPromoConfig();
  assert.equal(promo.images.length, 1);
  assert.match(promo.headline, /الإسبانية من الصفر إلى الطلاقة/);
  assert.match(promo.body, /جمعت هذه الدروس كلها في كتاب واحد/);
  assert.match(promo.cta, /الرابط في البايو/);
  const all = [promo.headline, promo.body, promo.subline, promo.cta].join('\n');
  for (const word of banned) assert.ok(!all.includes(word), word);

  const html = buildRenderHtml(slides, 'easynotes', 'Tajawal', promo);
  assert.match(html, /promo-stage-single|PROMO/);
  assert.ok(html.includes('جمعت هذه الدروس كلها في كتاب واحد'));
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
