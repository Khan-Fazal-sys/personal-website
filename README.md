# Fazal Khan · Personal Website

Portfolio site for Fazal Khan, Senior Software Engineer & AI Architect: backend systems, AI/ML pipelines, DevOps, and security.

**Live:** https://personal-website-one-mu-65.vercel.app/

## Stack

A single static `index.html` with inline CSS and vanilla JavaScript. There are no frameworks, dependencies, or build step.

- Animated hero with an interactive canvas particle network
- Sections: About, Skills, Experience, Projects, Security, Contact
- Contact form submits in place via [Formspree](https://formspree.io)
- Accessible: skip link, keyboard focus styles, `prefers-reduced-motion` support
- SEO: Open Graph / Twitter cards, JSON-LD, `sitemap.xml`, `robots.txt`
- Print stylesheet that formats the page as a one-page resume

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000
```

## Deploy

Hosted on Vercel. Every push to `main` deploys automatically. Code quality is checked by Qodana on each push and pull request.
