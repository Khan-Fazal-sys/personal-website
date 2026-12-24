/**
 * Pure functions that turn GitHub data into what the page shows.
 * No requests, no DOM. Every figure is counted from API data; nothing is estimated.
 */

const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);
const newestFirst = (key) => (a, b) => b[key].localeCompare(a[key]);
const isOriginal = (repo) => !repo.isFork;

/** Headline numbers. A value is null when the endpoint behind it is unavailable. */
export function summarise(profile, repos) {
  const original = repos ? repos.filter(isOriginal).length : null;
  return {
    publicRepos: profile?.publicRepos ?? repos?.length ?? null,
    original,
    forked: repos ? repos.length - original : null,
    stars: repos ? sum(repos, 'stars') : null,
    forks: repos ? sum(repos, 'forks') : null,
    followers: profile?.followers ?? null,
    following: profile?.following ?? null,
  };
}

/**
 * Share of original repositories by primary language. Forks are left out because
 * they describe other people's code. GitHub reports no language for some repos
 * (empty or docs only); those are counted in `unlabelled`, not guessed.
 */
export function languageShare(repos, limit = 7) {
  const original = repos.filter(isOriginal);
  const counts = new Map();
  for (const { language } of original) {
    if (language) counts.set(language, (counts.get(language) ?? 0) + 1);
  }

  let items = [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  if (items.length > limit) {
    const rest = items.slice(limit - 1);
    items = [...items.slice(0, limit - 1), { name: 'Other', count: sum(rest, 'count') }];
  }

  const total = sum(items, 'count');
  return {
    total,
    unlabelled: original.length - total,
    items: items.map((item) => ({ ...item, share: item.count / total })),
  };
}

/** Original, active work: no forks, archives, empty repos or the profile README repo. */
const showcase = (repos, username) =>
  repos.filter((repo) => isOriginal(repo) && !repo.isArchived && !repo.isEmpty
    && repo.name.toLowerCase() !== username.toLowerCase());

export function recentRepos(repos, username, limit = 6) {
  return showcase(repos, username).sort(newestFirst('pushedAt')).slice(0, limit);
}

/**
 * Featured = has both a description and topics on GitHub, most stars first, then
 * most recently pushed. To feature a repo, add those two things to it on GitHub.
 */
export function featuredRepos(repos, username, limit = 4) {
  return showcase(repos, username)
    .filter((repo) => repo.description && repo.topics.length)
    .sort((a, b) => b.stars - a.stars || newestFirst('pushedAt')(a, b))
    .slice(0, limit);
}

/* ---------- Activity ---------- */

const capitalise = (word) => word.charAt(0).toUpperCase() + word.slice(1);
const numbered = (noun, number) => (number ? `${noun} #${number}` : `a ${noun}`);

/** Wording that reads straight into the repo name: "Pushed to main in <repo>". */
function describe(event) {
  const { type, action, ref, refType, number, tag } = event;
  const did = capitalise(action || 'updated').replaceAll('_', ' ');

  switch (type) {
    case 'PushEvent': return `Pushed to ${ref.replace('refs/heads/', '') || 'a branch'} in`;
    case 'WatchEvent': return 'Starred';
    case 'ForkEvent': return 'Forked';
    case 'PublicEvent': return 'Open-sourced';
    case 'CreateEvent': return ref ? `Created ${refType} ${ref} in` : 'Created repository';
    case 'DeleteEvent': return `Deleted ${refType} ${ref} in`;
    case 'PullRequestEvent': return `${event.isMerged ? 'Merged' : did} ${numbered('pull request', number)} in`;
    case 'PullRequestReviewEvent': return `Reviewed ${numbered('pull request', number)} in`;
    case 'PullRequestReviewCommentEvent': return `Commented on ${numbered('pull request', number)} in`;
    case 'IssuesEvent': return `${did} ${number ? `issue #${number}` : 'an issue'} in`;
    case 'IssueCommentEvent': return `Commented on ${number ? `#${number}` : 'an issue'} in`;
    case 'CommitCommentEvent': return 'Commented on a commit in';
    case 'ReleaseEvent': return `Published ${tag ? `release ${tag}` : 'a release'} in`;
    case 'GollumEvent': return 'Updated the wiki in';
    case 'MemberEvent': return 'Added a collaborator to';
    default: return 'Was active in';
  }
}

/**
 * Newest first (GitHub's order is only approximate), with identical back-to-back
 * entries from the same day merged into one with a count.
 */
export function activityFeed(events, username) {
  const feed = [];
  for (const event of [...events].sort(newestFirst('createdAt'))) {
    const label = describe(event);
    const day = new Date(event.createdAt).toDateString();
    const last = feed.at(-1);
    if (last && last.label === label && last.repo === event.repo && last.day === day) {
      last.count += 1;
      continue;
    }
    const [owner, name] = event.repo.split('/');
    const isOwn = owner.toLowerCase() === username.toLowerCase();
    feed.push({
      label,
      day,
      repo: event.repo,
      repoLabel: isOwn && name ? name : event.repo,
      createdAt: event.createdAt,
      count: 1,
    });
  }
  return feed;
}
