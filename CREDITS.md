# Credits and asset provenance

Audited and updated 29 December 2026. This is the record of where everything that is published came from, and on
what terms. The third-party licence texts are in [public/CREDITS.md](public/CREDITS.md), which is
published with the site. The build also writes `credits.txt`, linked from the footer, which adds the
typeface licence and the notice of every software package in the build.

This is a record of what the project's files and the owner say. It is not legal advice or clearance.

## Third-party assets, licence confirmed

Upstream licence pages were read on 29 December 2026.

| Files                                                                                     | Source                                                                            | Author                    | Licence | Condition              |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------- | ------- | ---------------------- |
| `src/assets/models/` except `jacaranda.glb`; `src/assets/{portraits,stands,walks,waves}/` | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), modified | Microsoft                 | MIT     | Keep the notice (done) |
| `src/assets/models/jacaranda.glb` (geometry only)                                         | [jacaranda_tree](https://polyhaven.com/a/jacaranda_tree)                          | Rico Cilliers, Rob Tuytel | CC0 1.0 | None                   |
| `src/assets/stone/paving*`                                                                | [rectangular_paving](https://polyhaven.com/a/rectangular_paving)                  | Dimitrios Savva           | CC0 1.0 | None                   |
| `src/assets/stone/setts*`                                                                 | [patterned_cobblestone](https://polyhaven.com/a/patterned_cobblestone)            | Rob Tuytel                | CC0 1.0 | None                   |
| `src/assets/stone/ashlar*`                                                                | [sandstone_blocks_08](https://polyhaven.com/a/sandstone_blocks_08)                | Rob Tuytel                | CC0 1.0 | None                   |
| `src/assets/stone/cliff*`                                                                 | [marble_cliff_05](https://polyhaven.com/a/marble_cliff_05)                        | Amal Kumar                | CC0 1.0 | None                   |

## Font

One font file is shipped: `public/fonts/manrope-latin-var.woff2` (Latin subset), Manrope, Copyright 2018
The Manrope Project Authors, [SIL Open Font License 1.1](public/fonts/manrope-OFL.txt), no Reserved Font
Name. It may be used and embedded; it may not be sold by itself. The file came with the design and
holds no readable name records, so it is identified by its file name and the project's notes. Signs in
the 3D city use it too. The `CHRONOVILLE` wordmark is not a font: it is drawn as vector shapes.

## Software in the build

| Package                                                                    | Licence                                                                                                                                                                            |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React, React DOM, three.js, React Three Fiber, drei and their dependencies | MIT (notices in `credits.txt`)                                                                                                                                                     |
| Lucide icons (part derived from Feather)                                   | ISC, with Feather's MIT notice                                                                                                                                                     |
| GSAP, Copyright GreenSock                                                  | [GSAP standard no-charge licence](https://gsap.com/standard-license), not open source. Not allowed in no-code animation builders that compete with Webflow's; this site is not one |
| Tailwind CSS (generated styles)                                            | MIT                                                                                                                                                                                |

Not included in the site: Qwen3 4B Instruct (Apache 2.0), run through Ollama if the visitor installs it.

Built with Llama: the optional hosted answers, not switched on yet, use Meta's Llama 3.3 70B on
Cloudflare Workers AI, under the [Llama 3.3 Community License](https://www.llama.com/llama3_3/license/)
and its [use policy](https://www.llama.com/llama3_3/use-policy/).

## Made for this project

The 3D city, plaza, buildings, metro, fountain, furniture, birds, foliage, interface, faces' movement,
and what was added to the residents are built in code. The project has no licence of its own yet.

## Artwork made with AI: provenance

As stated by the owner on 29 December 2026:

1. The first concept of the landing page's design was generated with ChatGPT image generation.
2. The website was built with Figma Make, which generated the environment artwork and recreated the
   typography from that reference design.
3. The logo was adapted, using ChatGPT, from a design reference by Logo Glamour.

**Later the same day the owner confirmed that the original logo design is their own work**, and chose
to keep the logo, favicon and loading animation. Account 3 above is kept for the record; how it
relates to this confirmation is not recorded.

No record in the project holds the prompts, dates, accounts or plans, the pictures given to the tools,
or a link to the Logo Glamour design. The image files carry no C2PA or generator tag. No reverse-image
or trade mark search has been made. **AI generation does not by itself clear anyone else's rights, and
may give the owner no copyright in the result.**

| Asset                                                                         | Where it is                                                                                                          | Provenance                                                           | Status                                                                          |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Design concept                                                                | Not identified among the project's files                                                                             | ChatGPT                                                              | Not shipped as a file. References given to ChatGPT: **unverified**              |
| Painted city                                                                  | `src/assets/environment/city.*`                                                                                      | Figma Make; cut out and repainted in places here                     | Vendor terms checked. Third-party rights: **unverified**                        |
| Sky, clouds, hills                                                            | `src/assets/environment/{plate,foreground,clouds-*}.*`                                                               | Figma Make; some layers derived from its painting here               | Vendor terms checked. Third-party rights: **unverified**                        |
| Wordmark                                                                      | `src/components/Hero/Wordmark.tsx`                                                                                   | Figma Make's recreation of the concept's lettering, as vector shapes | No font identified. Resemblance to an existing typeface or mark: **unverified** |
| Logo (six-lobed badge with a robot head), also shown by the loading animation | `src/components/Logo/ChronovilleLogo.tsx`                                                                            | Owner's own design; ChatGPT used; redrawn as code                    | **Owner-confirmed**, not independently verified                                 |
| Favicon and app icons                                                         | `public/favicon.svg`, `favicon.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Drawn from that logo                                                 | Follows the logo                                                                |
| Link preview picture                                                          | `public/social-preview.jpg`                                                                                          | Picture of the landing page: logo, wordmark, painting, Manrope text  | Follows the logo and the painting                                               |

Working copies in `artwork/` and the original design in `Figma code/` are not published. Its
`favicon.png` is the design tool's default icon and is not used by the site.

## Usage terms

Read on 29 December 2026. These are the current versions, which may differ from those in force when
the artwork was made.

| Source                                                                                                                                                                   | What the terms say                                                                                                                                                                                                         | What they do not do                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [OpenAI Terms of Use](https://openai.com/policies/row-terms-of-use/) (outside Europe; effective 1 January 2026)                                                          | The user owns the output, and OpenAI assigns any right it has in it. Whoever provides input must hold the rights to it. Using the service to infringe anyone's rights is prohibited, as is presenting output as human-made | Do not promise the output is unique or free of others' rights                                                           |
| [Figma AI Terms](https://www.figma.com/legal/ai-terms/) (effective 30 October 2026) and [Terms of Service](https://www.figma.com/legal/tos/) (effective 7 December 2026) | The customer keeps all right in input and output, and is responsible for any clearances. No publishing limit or attribution rule was found                                                                                 | Do not promise the output is unique; no rule specific to Figma Make was found                                           |
| Logo Glamour: [Dribbble profile](https://dribbble.com/Logoglamour65/about) (named in the earlier account)                                                                | A logo design team in Paris that takes commissions. That this is the profile meant is **unverified**                                                                                                                       | States no licence. [Dribbble's terms](https://dribbble.com/terms) give viewers no right to copy or modify members' work |

## To do before the site is published

1. **AI artwork:** save the ChatGPT and Figma Make conversations or project history, with dates and
   any pictures supplied to them. For the logo, keep your own drafts or sketches as evidence of
   authorship.
2. **Name and likeness:** search for CHRONOVILLE as a product name and trade mark, and run a
   reverse-image search on the logo, wordmark and painting.
