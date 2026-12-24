/**
 * GitHub API service: requests, caching, pagination and response trimming.
 * Knows nothing about the DOM.
 *
 * Requests are unauthenticated on purpose. Anything shipped to the browser is
 * public, so a token here would be a leaked token. That means GitHub's limit
 * of 60 requests per hour per visitor IP applies; caching keeps us well below it.
 */

const API_ROOT = 'https://api.github.com';
const CACHE_PREFIX = 'gh-portfolio:v1:';
const CACHE_TTL = 30 * 60 * 1000;
const REQUEST_TIMEOUT = 10 * 1000;
const MAX_PAGES = 10;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export class GitHubError extends Error {
  /**
   * @param {'rate-limit'|'network'|'http'} kind
   * @param {{ status?: number, resetAt?: number }} [details] resetAt is epoch ms
   */
  constructor(kind, { status, resetAt } = {}) {
    super(`GitHub request failed: ${kind}${status ? ` (${status})` : ''}`);
    this.name = 'GitHubError';
    this.kind = kind;
    this.status = status;
    this.resetAt = resetAt;
  }
}

/* ---------- Cache: localStorage, or memory when storage is blocked or full ---------- */

const memory = new Map();

function readCache(key) {
  if (memory.has(key)) return memory.get(key);
  try {
    return JSON.parse(localStorage.getItem(CACHE_PREFIX + key));
  } catch {
    return null; /* blocked storage or corrupt entry */
  }
}

function writeCache(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch { /* blocked storage or quota exceeded: memory copy still works */ }
}

/** Serve fresh cache, else load; if loading fails, fall back to the expired copy. */
async function cached(key, load) {
  const hit = readCache(key);
  const age = hit ? Date.now() - hit.savedAt : Infinity;
  if (age >= 0 && age < CACHE_TTL) return { data: hit.data, savedAt: hit.savedAt, error: null };

  try {
    const entry = { data: await load(), savedAt: Date.now() };
    writeCache(key, entry);
    return { ...entry, error: null };
  } catch (error) {
    if (hit) return { data: hit.data, savedAt: hit.savedAt, error };
    throw error;
  }
}

/* ---------- Requests ---------- */

/** When GitHub says to stop, remember until when so reloads don't keep asking. */
function rememberRateLimit(headers) {
  const now = Date.now();
  const retryAfter = Number(headers.get('retry-after')) * 1000;
  const reset = Number(headers.get('x-ratelimit-reset')) * 1000;
  const exhausted = headers.get('x-ratelimit-remaining') === '0';
  const wanted = retryAfter ? now + retryAfter : exhausted ? reset : 0;
  /* Clamped to 1 min – 1 hour so a wrong device clock can't block us for days */
  const until = Math.min(Math.max(wanted, now + MINUTE), now + HOUR);
  writeCache('limited-until', until);
  return until;
}

async function request(url) {
  const limitedUntil = readCache('limited-until');
  if (limitedUntil > Date.now()) throw new GitHubError('rate-limit', { resetAt: limitedUntil });

  let response;
  try {
    /* Accept is a CORS-safelisted header, so this avoids a preflight per request */
    response = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    });
  } catch {
    throw new GitHubError('network');
  }

  if (response.status === 403 || response.status === 429) {
    throw new GitHubError('rate-limit', {
      status: response.status,
      resetAt: rememberRateLimit(response.headers),
    });
  }
  if (!response.ok) throw new GitHubError('http', { status: response.status });

  try {
    return { body: await response.json(), next: nextPage(response.headers.get('link')) };
  } catch {
    throw new GitHubError('network');
  }
}

/** Read rel="next" from a Link header, accepting only GitHub API URLs. */
function nextPage(link) {
  const url = link?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
  return url?.startsWith(`${API_ROOT}/`) ? url : null;
}

async function getList(path) {
  const { body } = await request(API_ROOT + path);
  if (!Array.isArray(body)) throw new GitHubError('http');
  return body;
}

async function getAllPages(path) {
  const items = [];
  let url = API_ROOT + path;
  for (let page = 0; url && page < MAX_PAGES; page += 1) {
    const { body, next } = await request(url);
    if (!Array.isArray(body)) throw new GitHubError('http');
    items.push(...body);
    url = next;
  }
  return items;
}

/* ---------- Trim responses to the fields the page uses (the repo list alone is ~350 KB) ---------- */

const toProfile = (u) => ({
  login: u.login,
  name: u.name || u.login,
  bio: u.bio || '',
  avatar: u.avatar_url,
  url: u.html_url,
  publicRepos: u.public_repos,
  followers: u.followers,
  following: u.following,
  createdAt: u.created_at,
});

const toRepo = (r) => ({
  name: r.name,
  url: r.html_url,
  description: r.description || '',
  language: r.language || '',
  stars: r.stargazers_count,
  forks: r.forks_count,
  topics: r.topics || [],
  isFork: r.fork,
  isArchived: r.archived,
  isEmpty: r.size === 0,
  pushedAt: r.pushed_at || r.created_at,
});

const toEvent = (e) => ({
  type: e.type,
  repo: e.repo?.name || '',
  createdAt: e.created_at,
  action: e.payload?.action || '',
  ref: e.payload?.ref || '',
  refType: e.payload?.ref_type || '',
  tag: e.payload?.release?.tag_name || '',
  number: e.payload?.pull_request?.number ?? e.payload?.issue?.number ?? null,
  isMerged: Boolean(e.payload?.pull_request?.merged),
});

const toPerson = (p) => ({ login: p.login, avatar: p.avatar_url, url: p.html_url });

/* ---------- Public API ---------- */

/** Turn a rejection into a value, so one failed endpoint can't sink the rest. */
const settle = (promise) => promise.catch((error) => ({ data: null, savedAt: null, error }));

/**
 * Load everything the GitHub section needs, in parallel.
 * Each part is { data, savedAt, error }. Data and error together mean the data
 * is an expired cached copy, used because the refresh failed.
 */
export async function loadGitHubData(username, { people = 6 } = {}) {
  const user = `/users/${encodeURIComponent(username)}`;
  const list = (key, path, map) =>
    cached(key, async () => (await getList(path)).map(map));

  const [profile, repos, events, followers, following] = await Promise.all([
    cached('profile', async () => toProfile((await request(API_ROOT + user)).body)),
    cached('repos', async () => (await getAllPages(`${user}/repos?per_page=100`)).map(toRepo)),
    list('events', `${user}/events/public?per_page=10`, toEvent),
    /* Totals come from the profile; these only supply a few avatars, so one small page is enough */
    list('followers', `${user}/followers?per_page=${people}`, toPerson),
    list('following', `${user}/following?per_page=${people}`, toPerson),
  ].map(settle));

  return { profile, repos, events, followers, following };
}
