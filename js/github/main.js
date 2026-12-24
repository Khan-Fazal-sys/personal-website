/**
 * GitHub section controller: decides when to load, then passes data to the UI.
 *
 *   api.js       requests, cache, pagination
 *   insights.js  totals, rankings, wording
 *   ui.js        DOM
 *
 * Without this script (no JS, or opened from file://) the section still shows
 * the static profile card and link that are in index.html.
 */

import { loadGitHubData } from './api.js';
import { activityFeed, featuredRepos, languageShare, recentRepos, summarise } from './insights.js';
import { renderData, renderLoading } from './ui.js';

const section = document.getElementById('github');
if (section) init(section);

function init(root) {
  const username = root.dataset.username;
  const slots = {};
  for (const node of root.querySelectorAll('[data-gh]')) slots[node.dataset.gh] = node;
  const ui = {
    slots,
    live: root.querySelector('.gh-live'),
    status: root.querySelector('.gh-status'),
    retry: root.querySelector('.gh-retry'),
  };

  async function load() {
    renderLoading(ui);
    try {
      renderData(ui, toView(await loadGitHubData(username), username));
    } catch (error) { /* unexpected data or an old browser: show the fallback, not endless placeholders */
      console.error(error);
      renderData(ui, { savedAt: null, error });
    }
  }

  ui.retry.addEventListener('click', () => {
    ui.status.focus(); /* the button is about to be hidden; don't drop keyboard focus */
    load();
  });

  /* Reserve the space now, but spend API requests only when the visitor gets close */
  renderLoading(ui);
  if (!('IntersectionObserver' in window)) {
    load();
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    load();
  }, { rootMargin: '600px 0px' });
  observer.observe(root);
}

function toView(parts, username) {
  const all = Object.values(parts);
  const saved = all.map((part) => part.savedAt).filter(Boolean);
  const { profile, repos, events, followers, following } = parts;

  return {
    profile: profile.data,
    profileUrl: `https://github.com/${username}`,
    followers: followers.data,
    following: following.data,
    stats: summarise(profile.data, repos.data),
    featured: repos.data && featuredRepos(repos.data, username),
    languages: repos.data && languageShare(repos.data),
    recent: repos.data && recentRepos(repos.data, username),
    activity: events.data && activityFeed(events.data, username),
    /* The oldest part sets the "updated" time, so the page never claims to be fresher than it is */
    savedAt: saved.length ? Math.min(...saved) : null,
    error: all.find((part) => part.error)?.error ?? null,
    isStale: all.some((part) => part.error && part.data),
  };
}
