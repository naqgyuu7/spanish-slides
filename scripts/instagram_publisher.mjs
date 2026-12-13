// Instagram carousel publisher (Instagram API with Instagram Login by default).
//
// Required secret:
//   INSTAGRAM_ACCESS_TOKEN  Long-lived token with
//                           instagram_business_basic +
//                           instagram_business_content_publish.
// Optional:
//   INSTAGRAM_USER_ID       Professional-account ID. When omitted and the
//                           Instagram Login host is used, it is resolved from
//                           GET /me?fields=user_id,username.
//   INSTAGRAM_GRAPH_HOST    graph.instagram.com (default, Instagram Login)
//                           or graph.facebook.com (Facebook Login).
//   INSTAGRAM_GRAPH_VERSION Graph API version, e.g. v24.0 (default).

const DEFAULT_HOST = 'graph.instagram.com';
const DEFAULT_VERSION = 'v24.0';
const ALLOWED_HOSTS = new Set(['graph.instagram.com', 'graph.facebook.com']);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function getInstagramConfig(env = process.env) {
  const accessToken = String(env.INSTAGRAM_ACCESS_TOKEN || '').trim();
  const userId = String(env.INSTAGRAM_USER_ID || '').trim();
  const host = String(env.INSTAGRAM_GRAPH_HOST || DEFAULT_HOST).trim().toLowerCase();
  const version = String(env.INSTAGRAM_GRAPH_VERSION || DEFAULT_VERSION).trim();

  if (!accessToken) {
    throw new Error(
      'Missing INSTAGRAM_ACCESS_TOKEN secret. Add it in GitHub: ' +
      'Settings > Secrets and variables > Actions.'
    );
  }
  if (!ALLOWED_HOSTS.has(host)) {
    throw new Error(`Unsupported INSTAGRAM_GRAPH_HOST: ${host}`);
  }
  if (!/^v\d+\.\d+$/.test(version)) {
    throw new Error(`Invalid INSTAGRAM_GRAPH_VERSION: ${version}`);
  }
  if (host === 'graph.facebook.com' && !userId) {
    throw new Error(
      'INSTAGRAM_USER_ID is required when INSTAGRAM_GRAPH_HOST=graph.facebook.com.'
    );
  }

  return { accessToken, userId, host, version };
}

function redact(text, accessToken) {
  return String(text || '').split(accessToken).join('[redacted]');
}

async function graphRequest(config, path, { method = 'GET', params = {}, fetchImpl = fetch } = {}) {
  const url = new URL(`https://${config.host}/${config.version}/${path.replace(/^\/+/, '')}`);
  const init = { method, headers: {} };

  if (method === 'GET') {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
    url.searchParams.set('access_token', config.accessToken);
  } else {
    const body = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        body.set(key, String(value));
      }
    }
    body.set('access_token', config.accessToken);
    init.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    init.body = body.toString();
  }

  let response;
  try {
    response = await fetchImpl(url, init);
  } catch (error) {
    // Do not retry here: for media_publish an uncertain result may already
    // have published the post, and retrying could duplicate it.
    throw new Error(`Instagram API network error: ${redact(error.message, config.accessToken)}`);
  }

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok || data.error) {
    const detail = data.error?.message || data.error?.error_user_msg || text || response.statusText;
    const code = data.error?.code ? ` (code ${data.error.code})` : '';
    throw new Error(`Instagram API error${code}: ${redact(detail, config.accessToken)}`);
  }
  return data;
}

export async function validateInstagramConfig({
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const config = getInstagramConfig(env);

  if (config.host === 'graph.instagram.com') {
    const me = await graphRequest(config, 'me', {
      params: { fields: 'user_id,username' },
      fetchImpl,
    });
    const resolvedUserId = String(me.user_id || me.id || '');
    if (!resolvedUserId) {
      throw new Error('Instagram token is valid, but /me did not return a user_id.');
    }
    if (config.userId && config.userId !== resolvedUserId) {
      throw new Error(
        'INSTAGRAM_USER_ID does not match the account that owns INSTAGRAM_ACCESS_TOKEN.'
      );
    }
    const username = me.username || '';
    const expected = String(env.INSTAGRAM_EXPECTED_USERNAME || '').replace(/^@/, '').trim();
    if (expected && username.toLowerCase() !== expected.toLowerCase()) {
      throw new Error(
        `INSTAGRAM_ACCESS_TOKEN belongs to @${username || 'unknown'}, not @${expected}.`
      );
    }
    return { ...config, userId: resolvedUserId, username };
  }

  // Facebook Login route: validate the configured professional account.
  const account = await graphRequest(config, config.userId, {
    params: { fields: 'id,username' },
    fetchImpl,
  });
  const username = account.username || '';
  const expected = String(env.INSTAGRAM_EXPECTED_USERNAME || '').replace(/^@/, '').trim();
  if (expected && username.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(
      `INSTAGRAM_USER_ID belongs to @${username || 'unknown'}, not @${expected}.`
    );
  }
  return { ...config, username };
}

async function waitForContainer(config, containerId, { fetchImpl, sleepImpl }) {
  for (let attempt = 1; attempt <= 24; attempt += 1) {
    const data = await graphRequest(config, containerId, {
      params: { fields: 'status_code,status' },
      fetchImpl,
    });
    const status = String(data.status_code || '').toUpperCase();
    if (status === 'FINISHED' || status === 'PUBLISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED') {
      throw new Error(`Instagram media container ${containerId} failed with status ${status}.`);
    }
    if (attempt < 24) await sleepImpl(5000);
  }
  throw new Error(`Timed out waiting for Instagram media container ${containerId}.`);
}

export async function publishCarouselToInstagram({
  imageUrls,
  caption,
  config,
  env = process.env,
  fetchImpl = fetch,
  sleepImpl = sleep,
} = {}) {
  if (!Array.isArray(imageUrls) || imageUrls.length < 2 || imageUrls.length > 10) {
    throw new Error('Instagram carousel needs between 2 and 10 images.');
  }
  for (const imageUrl of imageUrls) {
    const parsed = new URL(imageUrl);
    if (parsed.protocol !== 'https:') {
      throw new Error(`Instagram image URL must be HTTPS: ${imageUrl}`);
    }
  }
  const cleanCaption = String(caption || '').trim().slice(0, 2200);
  if (!cleanCaption) throw new Error('Instagram caption is empty.');

  const resolved = config?.userId
    ? config
    : await validateInstagramConfig({ env, fetchImpl });

  const childIds = [];
  for (const imageUrl of imageUrls) {
    const child = await graphRequest(resolved, `${resolved.userId}/media`, {
      method: 'POST',
      params: { image_url: imageUrl, is_carousel_item: 'true' },
      fetchImpl,
    });
    if (!child.id) throw new Error('Instagram did not return a child container ID.');
    childIds.push(String(child.id));
  }

  for (const childId of childIds) {
    await waitForContainer(resolved, childId, { fetchImpl, sleepImpl });
  }

  const parent = await graphRequest(resolved, `${resolved.userId}/media`, {
    method: 'POST',
    params: {
      media_type: 'CAROUSEL',
      children: childIds.join(','),
      caption: cleanCaption,
    },
    fetchImpl,
  });
  if (!parent.id) throw new Error('Instagram did not return a carousel container ID.');
  await waitForContainer(resolved, String(parent.id), { fetchImpl, sleepImpl });

  const published = await graphRequest(resolved, `${resolved.userId}/media_publish`, {
    method: 'POST',
    params: { creation_id: String(parent.id) },
    fetchImpl,
  });
  if (!published.id) throw new Error('Instagram did not return a published media ID.');

  let permalink = '';
  try {
    const media = await graphRequest(resolved, String(published.id), {
      params: { fields: 'permalink' },
      fetchImpl,
    });
    permalink = media.permalink || '';
  } catch {
    // The post is already published; a permalink lookup failure is not fatal.
  }

  console.log(
    `Instagram carousel published successfully: ${published.id}` +
    (permalink ? ` ${permalink}` : '')
  );
  return { id: String(published.id), permalink, username: resolved.username || '' };
}
