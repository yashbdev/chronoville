# Changelog

The most important changes for people who use CHRONOVILLE.

## 1 January 2027

### Added

- Privacy Policy, Terms and Conditions and Contact pages, linked from the footer, with a Privacy link in the chat and
  in Settings.
- The hosted AI now asks whether you are 18 or older. Until you say yes, or if you say no, written rules answer and
  nothing is sent to it. The answer stays in your browser and can be changed in Settings.
- An optional 2-minute guided tour, offered on a first visit and replayable from **Settings**, **Take the tour**.

### Changed

- The page title, description, link preview and structured data describe the site better to search engines.

### Fixed

- Asking a resident to meet someone at a later time could drop the time or place and send them off at once. The
  meeting is now asked for by message, booked if the other agrees and walked to when it is due. With no place named,
  it is Corner Coffee. Residents may still decline.

## 1.1.1 (31 December 2026)

### Changed

- The published site counts visits and page speed with Cloudflare Web Analytics, without cookies. Nothing you type
  or save is included, and the site works the same if a blocker stops it.

## 1.1.0 (31 December 2026)

### Added

- Residents lead their own days: they make and keep plans, form friendships and romances, and show how they feel.
- Ask a resident in English, Hindi or Hinglish to go somewhere, meet, ask or tell someone something, now or later.
- Residents remember what you tell them, on this device. The memory button shows it, and lets you correct or erase it.
- Smartphones: residents ring and message each other, the Phone panel keeps the record, and each contact has a
  **Message** button.

### Changed

- Voice calls between you and a resident show **Coming Soon**. A resident who would ring you writes instead.
- Cities saved earlier keep their past as it was.

## 29 and 30 December 2026

### Added

- The hosted model (Llama, on Cloudflare's free plan) was switched on for the published site, with daily limits.
  Written rules answer when it cannot. This replaces the two lines under 1.0.0 that say otherwise.

### Fixed

- The tab could freeze when speech bubbles stacked above the top of the view.

## 1.0.0 (29 December 2026)

### Added

- A published site runs completely on written rules and never looks for Ollama on a visitor's computer. The top bar, the
  settings and the homepage say which of the two is at work.
- Without a model, residents answer from their own records: work, money, friends, plans, memories. Before, every answer was
  the same sentence. Their small talk varies.
- A damaged save is rebuilt from its recorded decisions, and the damaged copy is kept.
- **Load again** and **Go on without 3D** when the city takes too long; **Try 3D again** when it was lost.
- Page title, link preview, icons, web app manifest, `robots.txt`, sitemap and a **Credits** link.
- Tests that need no browser (`npm test`), a check of the finished build, and a workflow for GitHub Pages, started by hand.
- An optional Worker for a hosted model. Not deployed.

### Fixed

- A start that failed left the welcome choices open without a word. It now says so and can be tried again, and a second press
  while one is at work does nothing.
- If the 3D city never arrived, the clock did not run and nothing said why.
- **Load** in Settings did nothing visible when a save could not be opened.
- A full disk and blocked storage are told apart.
- The Tab key reaches every section of the home page.
- The city downloads about 3 MB less, with the same models.
- White text over the sky is easier to read, and feet slide less at 5x and 10x.
- The resident card shows on small phones held sideways.
- Teal labels on the glass are easier to read.
- The browser tab showed the default icon of a design tool instead of Chronoville's own.

### Removed

- The first entry dialog, which nothing used any more, and the unused package `lenis`.
- The early city prototype (`#/city-preview`) from published builds. The dev server still shows it.

## Before 1.0

| Phase | What it brought                                                                                                 |
| ----- | --------------------------------------------------------------------------------------------------------------- |
| 11    | Livelier birds, walking and conversations; pictures of the real residents on the homepage; steadier frame rates |
| 10    | Up to 26 named timelines, a tree, comparison down to payslips, explanations, exports                            |
| 9     | World Controls, buildings of your own, new residents, the newspaper; doors that open                            |
| 8     | Job offers, promotions, the grocery, bank, homes and prices; the plaza; new residents' models                   |
| 7     | Conversations between residents, relationships and memories                                                     |
| 6     | Decisions and chats by a local language model, with rules as fallback                                           |
| 1–5   | The homepage, the first 3D city and the simulation dashboard                                                    |
