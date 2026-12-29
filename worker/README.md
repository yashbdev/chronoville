# Optional: answers from a hosted model

**Not needed for the site to work.** Without it, a published Chronoville runs completely on its written
rules. This Worker is a prepared option for letting a hosted language model answer visitors, on
Cloudflare Workers AI.

## What it would cost

The model is `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. Read on Cloudflare's own pages on 29 December 2026
([pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/),
[JSON mode](https://developers.cloudflare.com/workers-ai/features/json-mode/),
[model](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/)):

- The **Workers Free** plan includes 10,000 neurons a day, starting again at 00:00 UTC.
- When they are used up, further requests **fail with an error**. The free plan has no price for more,
  so it cannot run up a bill. The **Workers Paid** plan does charge for more, so never upgrade the
  account that runs this.
- The model is in the JSON mode list and not in the list of models that need a paid plan. JSON mode
  cannot stream, and may fail to meet a schema; the page then uses its rules.
- 26,668 neurons per million tokens in, 204,805 per million out.
- Whether signing up asks for a payment card is **not stated** on the pages read. If the sign-up form
  asks for one, stop there: the site is complete without this.

### The daily limits

The aim is to use at most 8,000 of the 10,000 neurons, which leaves a fifth spare.

| One answer                                    | Tokens in, out | Neurons |
| --------------------------------------------- | -------------- | ------- |
| A first chat message (about 1,400 bytes sent) | 400, 40        | 19      |
| The page's largest English question           | 1,200, 320     | 98      |
| The largest a script could send (8,000 bytes) | 8,000, 320     | 279     |

Token counts are estimates from the size of real requests built by the app (up to 3,400 bytes in
English), not measurements on Cloudflare. **80 answers a day** of 98 neurons are 7,840; 10 to a visitor,
4 a minute. Someone forging the largest requests could use up the day's allowance early. Cloudflare
then refuses, nothing is billed, and the page goes back to its rules. After switching on, compare the
dashboard's neuron count with this table.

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

1. Decide, and accept Cloudflare's terms yourself. What visitors type, and the facts from the simulated
   city that a request needs, go to Cloudflare for processing. Cloudflare
   [says](https://developers.cloudflare.com/workers-ai/platform/data-usage/) it does not keep them or
   train on them. The page tells visitors what is sent.
2. Read the model's [licence](https://www.llama.com/llama3_3/license/) and
   [use policy](https://www.llama.com/llama3_3/use-policy/). **Built with Llama** and the licence link are
   already in `public/CREDITS.md` and the chat.
3. In `wrangler.jsonc`, set `ENABLED` to `on`. `ALLOWED_ORIGIN` and `MODEL` are already set.
4. `npx wrangler deploy` in this folder, on the **free** plan.
5. Add the Worker's address as the repository variable `VITE_AI_ENDPOINT` and publish the site again.
6. Ask a few real questions. The model has never been tried with Chronoville's prompts.

**To switch it off at once:** set `ENABLED` to `off`, or delete the Worker. The page notices and uses its rules.

The tests in `tests/worker.test.mjs` run it with a pretended model and storage. On Cloudflare, `ENABLED` is set at deployment:
`npx wrangler deploy --var ENABLED:on` switches it on. The file keeps it `off`, so a plain `npx wrangler deploy` switches it off.
