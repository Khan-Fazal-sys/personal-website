# Fazal Khan · Personal Website

Portfolio site for Fazal Khan, Senior Software Engineer & AI Architect: backend systems, AI/ML pipelines, DevOps, and security.

**Live:** https://personal-website-one-mu-65.vercel.app/

## Stack

A single static `index.html` with inline CSS and vanilla JavaScript. There are no frameworks, dependencies, or build step.

- Animated hero with an interactive canvas particle network
- Sections: About, Skills, Experience, Projects, GitHub, Security, Contact
- Contact form submits in place via [Formspree](https://formspree.io)
- Accessible: skip link, keyboard focus styles, `prefers-reduced-motion` support
- SEO: Open Graph / Twitter cards, JSON-LD, `sitemap.xml`, `robots.txt`
- Print stylesheet that formats the page as a one-page resume

## GitHub section

A profile card with three facts read from the public GitHub REST API: number of public repositories, main language, and last update.

- **Username:** set by `data-username` on `<section id="github">`. The photo, handle and profile link are in the same section.
- **Forks** count towards the number of repositories, but not towards the main language or last update.
- **If GitHub is unavailable**, the card shows the last saved facts, or hides them.
- **Limits:** the one request is unauthenticated (60 per hour per visitor IP), so the facts are kept in `localStorage` for 30 minutes. Never add a token here; it would be public.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000
```

## Deploy

Hosted on Vercel. Every push to `main` deploys automatically. Code quality is checked by Qodana on each push and pull request.
