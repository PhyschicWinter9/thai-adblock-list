# Thai Adblock List website

The landing page at <https://physchicwinter9.github.io/thai-adblock-list/>, in English and Thai. Built with React, TypeScript, Vite and Tailwind CSS.

## Commands

You need Node.js 22.18 or newer. Run `npm ci` in this folder first.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the site on your computer |
| `npm run lint` | Checks the code style |
| `npm test` | Checks the subscription addresses, list reading and translations |
| `npm run build` | Checks types and builds the site into `dist/` |
| `npm run preview` | Shows the built site at the same `/thai-adblock-list/` path as GitHub Pages |

## Where things are

- `src/data/filterLists.ts`: the public list addresses. Subscribers depend on them, so never change them.
- `src/i18n/locales/`: every text on the page. Change `en.json` and `th.json` together. `npm test` fails when their keys differ.
- `index.html`: the title, description and link preview for search engines and social media.
- `public/social.png`: the 1200×630 link preview image.

The page reads the rule count, date and version from the published lists while it loads. When GitHub cannot be reached, the subscribe buttons and links still work.

## Publishing

A push to `main` that changes `web/` builds the site and publishes it to GitHub Pages.
