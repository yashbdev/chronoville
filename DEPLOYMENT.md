# Publishing CHRONOVILLE

**State on 28 December 2026: prepared, not published.** There is no repository, no account was created and no
service was switched on. Everything below is for the project's owner to decide and do.

Cost: ₹0. GitHub Pages is free for public repositories, and no payment card is part of these steps. Its
[limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) are 1 GB for a site and
about 100 GB of traffic a month. The build is about 23 MB. A visitor who enters the city loads about 11 MB, so that is
roughly 9,000 such visits a month.

## Before the launch

These need a person, not code. None has been checked by a lawyer, and nothing here is a legal clearance.

| To settle                                                                                               | Why                                                             | Kind           |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | -------------- |
| **Rights to the painted hero and the wordmark**                                                         | Made with ChatGPT and Figma Make; third-party rights unverified | Launch blocker |
| The picture for link previews (`public/social-preview.jpg`) shows the painting and wordmark             | The same questions                                              | Launch blocker |
| Is the name CHRONOVILLE free? Search the web, app stores, and trade mark registers (in India: IP India) | The name was never searched                                     | Before launch  |
| The address: `yashbdev.github.io/chronoville/`, or a domain (which costs money)                         | Links and previews contain it                                   | Before launch  |
| A licence for your own code, or none                                                                    | Without one, others may look but not reuse                      | Before launch  |
| Read what will be public, including your name                                                           | A public repository shows its whole history                     | Before launch  |

Licences of everything else are listed in [CREDITS.md](CREDITS.md). GSAP is free to use under its
[own licence](https://gsap.com/standard-license), which is not an open-source one.

## Check it here first

```bash
npm ci
npm run check                     # lint, format, tests, build, contents of dist/
npm run preview                   # http://localhost:4173
```

On `localhost` the page uses Ollama if it runs. To see exactly what visitors will see:

```bash
VITE_AI_MODE=rules npm run dev    # the top bar says "Rule-based"
```

## Publish

1. The repository is `https://github.com/yashbdev/chronoville` (public). The local folder is already a
   Git repository on `main` with that remote; nothing is committed yet.
2. In this folder:
   ```bash
   git config user.name "Yash"
   git config user.email "237198489+yashbdev@users.noreply.github.com"   # keeps your own address private
   git add .
   git status                     # read the list: see "What must not be in it" below
   git commit -m "CHRONOVILLE 1.0.0"
   git push -u origin main
   ```
3. In the repository: **Settings**, **Pages**, **Source**: _GitHub Actions_.
4. **Actions**, **Publish**, **Run workflow**. It runs every check first and publishes only if all pass.
5. Open `https://yashbdev.github.io/chronoville/`, and also `<address>#/simulation` directly. The top bar should say **Rule-based**.

The workflow passes the address to the build, which fills in the canonical link, the sitemap and the link preview. It
runs only when started by hand; the file says how to change that.

### What must not be in it

`.gitignore` leaves out `v420/` (backups, tests, screenshots), `Figma code/`, `artwork/`, development screenshots,
`node_modules/`, `dist/`, `.env` files and exported cities. It also keeps three private documents on this computer: the progress notes, the interview demo and the
case study. `npm run check:dist` refuses a build with unknown files, keys, or
names from this computer.

## Go back to an earlier version

- **Quickest:** Actions, **Publish**, open the last good run, **Re-run all jobs**. It builds and publishes that version again. GitHub offers this for 30 days.
- **In the code:** `git revert <commit>`, push, run **Publish**.
- **Offline at once:** Settings, Pages, **Unpublish site**.

Visitors' saved cities are in their browsers and are not touched by any of this. Version 1.0.0 opens saves of every earlier
version, but a version older than a save's rules may not open it, so go back only as far as you must.

## Good to know

- Addresses with `#` need nothing from the host, so a direct link to `#/simulation` works.
- Search engines read `robots.txt` only at the root of a domain. Under `yashbdev.github.io/chronoville/` it has no effect; submit
  `sitemap.xml` by hand, or use a domain of your own.
- Link previews need the full address, so they work only on a build made with `VITE_SITE_URL`, as the workflow does.
- Saves belong to one address. Moving to a domain later means visitors start with an empty list.
- A hosted language model is prepared but optional: [worker/README.md](worker/README.md).

## Visit statistics

The published site uses [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/about/). The snippet
is added by [server/analytics.ts](server/analytics.ts) to built pages only, and asks for Cloudflare's beacon only at
`yashbdev.github.io/chronoville/`. A fork has to put its own address and token there.

**Reported:** page views, visits, page load time, and Core Web Vitals (LCP, INP, CLS), by country, host, path,
referrer, device type, browser and operating system.
([Metrics](https://developers.cloudflare.com/web-analytics/data-metrics/high-level-metrics/),
[filters](https://developers.cloudflare.com/web-analytics/data-metrics/dimensions/).)

**Not reported:**

- The simulation as a page of its own. `#` routes are not supported and the part after `#` is not sent, so the home
  page and the simulation are one path. `"spa": false` keeps moves within the page from counting again.
- Custom events: nothing about chats, commands or buttons pressed.

**Sent by a visitor's browser:** the address without its query or `#` part, the referring address likewise, timings,
browser and operating system, and for the speed measures the tag, id and class names of the slow element. Cloudflare
sees the visitor's internet address, as any server does.

**Limits** ([FAQ](https://developers.cloudflare.com/web-analytics/faq/)): the previous six months can be read; data is
kept unsampled for 7 days; ad blockers stop the beacon, so counts are lower than real visits.
