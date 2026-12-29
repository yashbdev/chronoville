# Optional: answers from a hosted model

**Not deployed, and not needed.** Without it, a published Chronoville runs completely on its written
rules. This Worker is a prepared option for letting a hosted language model answer visitors, on
Cloudflare Workers AI.

## What it would cost

Read on Cloudflare's own pages on 28 December 2026
([pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/),
[errors](https://developers.cloudflare.com/workers-ai/platform/errors/)):

- The **Workers Free** plan includes 10,000 neurons a day, starting again at 00:00 UTC.
- When they are used up, further requests **fail with an error** (code 3036). The free plan has no price
  for more, so it cannot run up a bill. The **Workers Paid** plan does charge for more, so never upgrade the
  account that runs this.
- Whether signing up asks for a payment card is **not stated** on the pages read. If the sign-up form
  asks for one, stop there: the site is complete without this.

With the prepared limits (120 answers a day in all, 15 to a visitor, 4 a minute), a typical question
of 1,500 tokens in and 150 out costs about 50 neurons with `@cf/meta/llama-3.1-8b-instruct`, so about 6,000
of the 10,000 a day. If very long questions use up the allowance earlier, Cloudflare refuses, and the page
goes back to its rules.

## What it does

- Answers only the site named in `ALLOWED_ORIGIN`. A script can pretend to be that site; the daily limits
  hold for it all the same.
- Chooses the model, the length and the number of answers itself. Refuses malformed or long questions
  before they cost anything.
- Counts in one Durable Object, so requests at the same moment cannot pass the limit together. Visitors
  are counted by a fingerprint of their address with a salt that changes daily. Addresses and messages
  are neither stored nor logged.
- Holds no key: Cloudflare binds the model to the Worker.
- In the page, only chats, job offers and rewording asked for by the visitor use it. Daily decisions and
  residents' own talks keep to the rules. Every answer is still checked, and only the simulation's rules
  can change money, time or the city.

## Before switching it on

1. Decide, and accept Cloudflare's terms yourself. Messages visitors type go to Cloudflare for processing.
   Cloudflare [says](https://developers.cloudflare.com/workers-ai/platform/data-usage/) it does not keep
   them or train on them. The page already tells visitors.
2. Check in the dashboard that the model in `wrangler.jsonc` still exists and supports JSON mode. It was in
   the price list on 28 December 2026, but its own page could not be read, and it was never tried with
   Chronoville's prompts.
3. Set `ALLOWED_ORIGIN` (`https://<user>.github.io`, without a path) and `ENABLED` (`on`).
4. `npx wrangler deploy` in this folder, on the **free** plan.
5. Add the Worker's address as the repository variable `VITE_AI_ENDPOINT` and publish the site again.

**To switch it off at once:** set `ENABLED` to `off`, or delete the Worker. The page notices and uses its rules.

The tests in `tests/worker.test.mjs` run it with a pretended model and storage. It has never run on Cloudflare.
