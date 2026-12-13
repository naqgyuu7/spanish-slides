import test from 'node:test';
import assert from 'node:assert/strict';
import {
  publishCarouselToInstagram,
  validateInstagramConfig,
} from './instagram_publisher.mjs';

function jsonResponse(data, ok = true, status = 200) {
  return {
    ok,
    status,
    statusText: ok ? 'OK' : 'Error',
    async text() {
      return JSON.stringify(data);
    },
  };
}

test('validateInstagramConfig resolves the professional account ID', async () => {
  const calls = [];
  const config = await validateInstagramConfig({
    env: { INSTAGRAM_ACCESS_TOKEN: 'IGAA-test-token' },
    fetchImpl: async url => {
      calls.push(String(url));
      return jsonResponse({ user_id: '12345', username: 'mr.spanish1229' });
    },
  });

  assert.equal(config.userId, '12345');
  assert.equal(config.username, 'mr.spanish1229');
  assert.match(calls[0], /^https:\/\/graph\.instagram\.com\/v24\.0\/me\?/);
});

test('validateInstagramConfig selects the expected Unified Login account', async () => {
  const calls = [];
  const config = await validateInstagramConfig({
    env: {
      INSTAGRAM_ACCESS_TOKEN: 'EAA-test-token',
      INSTAGRAM_EXPECTED_USERNAME: 'mr.spanish1229',
    },
    fetchImpl: async url => {
      const href = String(url);
      calls.push(href);
      if (href.includes('/me/assigned_instagram_accounts')) {
        return jsonResponse({
          data: [
            { id: 'personal-id', username: 'personal.account' },
            { id: 'content-id', username: 'mr.spanish1229' },
          ],
        });
      }
      if (href.includes('/content-id?')) {
        return jsonResponse({ id: 'content-id', username: 'mr.spanish1229' });
      }
      throw new Error(`Unexpected URL: ${href}`);
    },
  });

  assert.equal(config.host, 'graph.facebook.com');
  assert.equal(config.userId, 'content-id');
  assert.equal(config.username, 'mr.spanish1229');
  assert.match(calls[0], /^https:\/\/graph\.facebook\.com\/v24\.0\/me\/assigned_instagram_accounts\?/);
});

test('publishCarouselToInstagram creates children, parent, then publishes once', async () => {
  const calls = [];
  let child = 0;
  const fetchImpl = async (url, init = {}) => {
    const href = String(url);
    calls.push({ href, method: init.method || 'GET', body: init.body || '' });

    if (href.includes('/media_publish')) return jsonResponse({ id: 'media-1' });
    if (href.endsWith('/media') && init.body.includes('media_type=CAROUSEL')) {
      return jsonResponse({ id: 'parent-1' });
    }
    if (href.endsWith('/media')) {
      child += 1;
      return jsonResponse({ id: `child-${child}` });
    }
    if (href.includes('fields=status_code')) return jsonResponse({ status_code: 'FINISHED' });
    if (href.includes('fields=permalink')) {
      return jsonResponse({ permalink: 'https://www.instagram.com/p/example/' });
    }
    throw new Error(`Unexpected URL: ${href}`);
  };

  const result = await publishCarouselToInstagram({
    imageUrls: [
      'https://example.com/01.jpg',
      'https://example.com/02.jpg',
      'https://example.com/03.jpg',
    ],
    caption: 'درس اليوم\n\n#تعلم_الاسبانية',
    config: {
      accessToken: 'test-token',
      userId: '12345',
      host: 'graph.instagram.com',
      version: 'v24.0',
      username: 'mr.spanish1229',
    },
    fetchImpl,
    sleepImpl: async () => {},
  });

  assert.equal(result.id, 'media-1');
  assert.equal(result.permalink, 'https://www.instagram.com/p/example/');
  assert.equal(calls.filter(call => call.href.includes('/media_publish')).length, 1);
  assert.equal(
    calls.filter(call => call.body.includes('is_carousel_item=true')).length,
    3
  );
  const parentCall = calls.find(call => call.body.includes('media_type=CAROUSEL'));
  assert.match(parentCall.body, /children=child-1%2Cchild-2%2Cchild-3/);
});
