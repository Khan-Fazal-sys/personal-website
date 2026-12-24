/**
 * Rendering for the GitHub section. Receives data, writes DOM, makes no requests.
 *
 * XSS: API text only ever reaches the page as text nodes or attributes set
 * through the DOM (never innerHTML), and every URL goes through safeUrl().
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2 2 9.3l6.9-1z',
  fork: 'M6 8.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM18 8.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM12 21a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM6 8.5V10a2.5 2.5 0 002.5 2.5h7A2.5 2.5 0 0018 10V8.5M12 12.5V16',
};

/* ---------- DOM helpers ---------- */

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value != null) node.setAttribute(name === 'className' ? 'class' : name, value);
  }
  node.append(...children.filter((child) => child != null));
  return node;
}

function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const attributes = {
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  };
  for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, value);
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/** Allow only https URLs on GitHub's own hosts; anything else becomes null. */
function safeUrl(value) {
  try {
    const url = new URL(value);
    const trusted = url.hostname === 'github.com' || url.hostname === 'avatars.githubusercontent.com';
    return url.protocol === 'https:' && trusted ? url : null;
  } catch {
    return null;
  }
}

/** External link, or plain text when the URL is not trusted. */
function link(href, props, ...children) {
  const url = safeUrl(href);
  if (!url) return el('span', props, ...children);
  return el('a', { ...props, href: url.href, target: '_blank', rel: 'noopener noreferrer' }, ...children);
}

function avatar(src, size, alt) {
  const url = safeUrl(src);
  if (!url) return null;
  url.searchParams.set('s', String(size * 2)); /* 2x for sharp screens */
  return el('img', { src: url.href, width: size, height: size, alt, loading: 'lazy', decoding: 'async' });
}

/* ---------- Formatting ---------- */

const number = new Intl.NumberFormat('en');
const percent = new Intl.NumberFormat('en', { style: 'percent' });
const longDate = new Intl.DateTimeFormat('en', { dateStyle: 'long' });
const monthYear = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const plural = (count, one, many = `${one}s`) => `${number.format(count)} ${count === 1 ? one : many}`;

function clock(ms) {
  const isToday = new Date(ms).toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat('en', isToday
    ? { timeStyle: 'short' }
    : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(ms);
}

function timeAgo(iso) {
  const date = new Date(iso);
  const minutes = (date - Date.now()) / 60000;
  const steps = [['minute', 1], ['hour', 60], ['day', 1440], ['month', 43800], ['year', 525600]];
  const [unit, size] = steps.findLast(([, length]) => Math.abs(minutes) >= length) ?? steps[0];
  return el('time', { datetime: iso, title: longDate.format(date) },
    relative.format(Math.trunc(minutes / size), unit));
}

/* ---------- Panels ---------- */

const message = (text) => el('p', { className: 'gh-empty' }, text);
const unavailable = () => message('This part of GitHub isn\u2019t available right now.');

function renderProfile(slots, profile) {
  if (!profile) return;
  const image = avatar(profile.avatar, 88, '');
  if (image) slots.avatar.replaceChildren(image);
  slots.name.textContent = profile.name;
  if (profile.bio) slots.bio.textContent = profile.bio;
  slots.since.textContent = ` \u00b7 on GitHub since ${monthYear.format(new Date(profile.createdAt))}`;
}

function renderPeople(slot, followers, following, profileUrl) {
  const group = (title, tab, people) => people?.length ? el('div', { className: 'gh-people' },
    el('h4', {}, title),
    el('ul', {}, ...people.map((person) =>
      el('li', {}, link(person.url, { title: person.login },
        avatar(person.avatar, 36, person.login) ?? person.login)))),
    link(`${profileUrl}?tab=${tab}`, { className: 'gh-more' },
      'See all', el('span', { className: 'sr-only' }, ` ${title.toLowerCase()} on GitHub`))) : null;

  slot.replaceChildren(...[
    group('Followers', 'followers', followers),
    group('Following', 'following', following),
  ].filter(Boolean));
}

function renderStats(slot, stats) {
  const tile = (label, value, note) => el('div', { className: 'gh-stat' },
    el('dt', {}, label),
    el('dd', { className: 'gh-stat-value' }, value == null ? 'Unavailable' : number.format(value)),
    note ? el('dd', { className: 'gh-stat-note' }, note) : null);

  slot.replaceChildren(el('dl', { className: 'gh-stats' },
    tile('Public repositories', stats.publicRepos,
      stats.original == null ? null : `${stats.original} original, ${stats.forked} forked`),
    tile('Stars received', stats.stars),
    tile('Forks received', stats.forks),
    tile('Followers', stats.followers),
    tile('Following', stats.following)));
}

function renderFeatured(slot, repos) {
  if (!repos) return slot.replaceChildren(unavailable());
  if (!repos.length) return slot.replaceChildren(message('No featured repositories yet.'));

  const count = (name, value, noun) => el('span', { className: 'gh-count' },
    icon(name), number.format(value), el('span', { className: 'sr-only' }, ` ${value === 1 ? noun : `${noun}s`}`));

  slot.replaceChildren(el('div', { className: 'project-grid' }, ...repos.map((repo) =>
    el('article', { className: 'project-card gh-repo' },
      el('h4', {}, link(repo.url, {}, repo.name)),
      el('p', {}, repo.description),
      el('div', { className: 'project-tech' }, ...repo.topics.slice(0, 3).map((topic) => el('span', {}, topic))),
      el('div', { className: 'gh-meta' },
        repo.language ? el('span', { className: 'gh-language' }, repo.language) : null,
        count('star', repo.stars, 'star'),
        count('fork', repo.forks, 'fork'),
        timeAgo(repo.pushedAt))))));
}

function renderLanguages(slot, languages) {
  if (!languages) return slot.replaceChildren(unavailable());
  if (!languages.total) return slot.replaceChildren(message('No languages reported yet.'));

  const longest = languages.items.reduce((max, item) => Math.max(max, item.share), 0);
  const note = `Primary language of ${plural(languages.total, 'original repository', 'original repositories')}.`
    + (languages.unlabelled ? ` ${languages.unlabelled} more have no language reported by GitHub.` : '');

  slot.replaceChildren(
    el('ul', { className: 'gh-bars' }, ...languages.items.map((item) => {
      const bar = el('span', { className: 'gh-bar', 'aria-hidden': 'true' });
      bar.style.setProperty('--size', `${(item.share / longest) * 100}%`);
      return el('li', {},
        el('span', { className: 'gh-bar-name' }, item.name),
        el('span', { className: 'gh-bar-track' }, bar),
        el('span', { className: 'gh-bar-value' },
          el('strong', {}, percent.format(item.share)), ` ${plural(item.count, 'repo')}`));
    })),
    el('p', { className: 'gh-note' }, note));
}

function renderRecent(slot, repos) {
  if (!repos) return slot.replaceChildren(unavailable());
  if (!repos.length) return slot.replaceChildren(message('No repositories yet.'));

  slot.replaceChildren(el('ul', { className: 'gh-rows' }, ...repos.map((repo) =>
    el('li', {},
      link(repo.url, { className: 'gh-row-name' }, repo.name),
      el('span', { className: 'gh-row-meta' }, repo.language ? `${repo.language} · ` : null, timeAgo(repo.pushedAt))))));
}

function renderActivity(slot, feed) {
  if (!feed) return slot.replaceChildren(unavailable());
  if (!feed.length) return slot.replaceChildren(message('No public activity in the last 30 days.'));

  slot.replaceChildren(el('ol', { className: 'gh-feed' }, ...feed.map((item) =>
    el('li', {},
      el('p', {}, `${item.label} `, link(`https://github.com/${item.repo}`, {}, item.repoLabel),
        item.count > 1 ? `, ${item.count} times` : null),
      timeAgo(item.createdAt)))));
}

/* ---------- Section states ---------- */

/** Grey placeholders shaped like the finished panels, so content doesn't jump on arrival. */
export function renderLoading({ live, slots, status, retry }) {
  const blocks = (count, className) =>
    Array.from({ length: count }, () => el('div', { className: `gh-skeleton ${className}` }));
  const fill = (slot, wrapper, count, className) =>
    slot.replaceChildren(el('div', { className: wrapper, 'aria-hidden': 'true' }, ...blocks(count, className)));

  live.hidden = false;
  live.setAttribute('aria-busy', 'true');
  retry.hidden = true;
  status.textContent = 'Loading live data from GitHub\u2026';
  fill(slots.people, 'gh-skeleton-people', 2, 'is-people');
  fill(slots.stats, 'gh-stats', 5, 'is-stat');
  fill(slots.featured, 'project-grid', 4, 'is-card');
  fill(slots.languages, 'gh-skeleton-list', 7, 'is-row');
  fill(slots.recent, 'gh-skeleton-list', 6, 'is-repo');
  fill(slots.activity, 'gh-skeleton-list', 9, 'is-entry');
}

function explain(error) {
  if (error.kind === 'rate-limit') return `GitHub\u2019s hourly request limit was reached. Live data returns after ${clock(error.resetAt)}.`;
  if (error.kind === 'network') return 'Couldn\u2019t reach GitHub.';
  return 'GitHub returned an error.';
}

/** `view` holds derived data; `null` parts are unavailable. `error` is the first failure, if any. */
export function renderData({ live, slots, status, retry }, view) {
  const { profile, error, savedAt } = view;
  live.removeAttribute('aria-busy');
  /* Retrying is pointless until a rate limit resets, so only offer it for other failures */
  retry.hidden = !error || error.kind === 'rate-limit';

  if (!savedAt) {
    live.hidden = true;
    slots.people.replaceChildren();
    status.textContent = `${explain(error)} You can still browse my work on GitHub.`;
    return;
  }

  if (!error) status.textContent = `Live from the GitHub API. Updated ${clock(savedAt)}.`;
  else if (view.isStale) status.textContent = `${explain(error)} Showing data saved at ${clock(savedAt)}.`;
  else status.textContent = `${explain(error)} Some details are missing.`;

  renderProfile(slots, profile);
  renderPeople(slots.people, view.followers, view.following, view.profileUrl);
  renderStats(slots.stats, view.stats);
  renderFeatured(slots.featured, view.featured);
  renderLanguages(slots.languages, view.languages);
  renderRecent(slots.recent, view.recent);
  renderActivity(slots.activity, view.activity);
}
