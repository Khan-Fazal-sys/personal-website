# Fazal Khan · Personal Website

Portfolio site for Fazal Khan, Senior Software Engineer & AI Architect: backend systems, AI/ML pipelines, DevOps, and security.

**Live:** https://personal-website-one-mu-65.vercel.app/

## Stack

A static `index.html` with inline CSS and vanilla JavaScript, plus a few ES modules in `js/github/`. There are no frameworks, dependencies, or build step.

- Animated hero with an interactive canvas particle network
- Sections: About, Skills, Experience, Projects, GitHub Intelligence, Security, Contact
- Contact form submits in place via [Formspree](https://formspree.io)
- Accessible: skip link, keyboard focus styles, `prefers-reduced-motion` support
- SEO: Open Graph / Twitter cards, JSON-LD, `sitemap.xml`, `robots.txt`
- Print stylesheet that formats the page as a one-page resume

## GitHub Intelligence section

Shows live profile, repository, language and activity data from the public GitHub REST API.

| File | Job |
|---|---|
| `js/github/api.js` | Requests, caching, pagination, rate-limit handling |
| `js/github/insights.js` | Totals, rankings and wording (pure functions) |
| `js/github/ui.js` | Rendering |
| `js/github/main.js` | Loads the data when the section is near the viewport |

- **Username:** set by `data-username` on `<section id="github">`; the profile card's fallback text and link are in the same place.
- **Featured repositories:** any original repo with both a description and topics on GitHub, most stars first, then most recently pushed. Edit the repo on GitHub to change what appears.
- **Forks** count towards the repository, star and fork totals, but are left out of the featured, recent and language lists.
- **Limits:** requests are unauthenticated (60 per hour per visitor IP), so responses are cached in `localStorage` for 30 minutes. Never add a token here; it would be public.

## Run locally

Serve the folder (browsers block ES modules on `file://`, so opening `index.html` directly shows only the static GitHub card):

```bash
python -m http.server 8000
```

## Deploy

Hosted on Vercel. Every push to `main` deploys automatically. Code quality is checked by Qodana on each push and pull request.
