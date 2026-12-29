# Assets: sources and licences

The imported files below are stored in the project and served locally. Nothing is fetched
from these sites while CHRONOVILLE runs, and none of it was paid for.

| Files                                                                                                                                                         | Made from                                                                           | Source                                           | Licence                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------- |
| `src/assets/models/` (the fourteen residents, their `detail/` pictures and `women.glb`) and, in `src/assets/`, `portraits/`, `stands/`, `walks/` and `waves/` | Avatars and animation clips of the Microsoft Rocketbox Avatar Library, listed below | https://github.com/microsoft/Microsoft-Rocketbox | MIT (full text below)   |
| `src/assets/models/jacaranda.glb`                                                                                                                             | `jacaranda_tree`                                                                    | https://polyhaven.com/a/jacaranda_tree           | CC0 1.0 (public domain) |
| `src/assets/stone/paving*.webp`                                                                                                                               | `rectangular_paving`                                                                | https://polyhaven.com/a/rectangular_paving       | CC0 1.0                 |
| `src/assets/stone/setts*.webp`                                                                                                                                | `patterned_cobblestone`                                                             | https://polyhaven.com/a/patterned_cobblestone    | CC0 1.0                 |
| `src/assets/stone/ashlar*.webp`                                                                                                                               | `sandstone_blocks_08`                                                               | https://polyhaven.com/a/sandstone_blocks_08      | CC0 1.0                 |
| `src/assets/stone/cliff*.webp`                                                                                                                                | `marble_cliff_05`                                                                   | https://polyhaven.com/a/marble_cliff_05          | CC0 1.0                 |

CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/

## The residents

All the men share one skeleton and all the women another. The men's movements come with
`aarav.glb`, the women's are in `women.glb`.

| Resident | Rocketbox avatar                                                         | Built in code                           |
| -------- | ------------------------------------------------------------------------ | --------------------------------------- |
| Aarav    | `Male_Adult_04`                                                          | curls, backpack                         |
| Meera    | `Medical_Female_02`                                                      | bun with its tie, clipboard             |
| Kabir    | `Male_Adult_09`, head of `Male_Adult_05`                                 | apron, basket of fruit                  |
| Anaya    | `Female_Adult_08`, shoes of `Female_Adult_17`                            | glasses, backpack, book                 |
| Arjun    | `Male_Adult_07`, head of `Male_Adult_02`                                 | curls, drawing tube, rolled plans       |
| Riya     | `Female_Adult_17`, head of `Female_Adult_05`                             | beret, dungaree bib and straps, palette |
| Vikram   | `Business_Male_05`                                                       | glasses, briefcase, pocket square       |
| Ishaan   | `Male_Adult_02`, head of `Medical_Male_01`, collar of `Business_Male_06` | textbooks                               |
| Tara     | `Female_Adult_07`, head of `Female_Adult_15`                             | camera and strap, press badge           |
| Dev      | `Business_Male_06`                                                       | chef's hat, neckerchief, apron, ladle   |
| Noor     | `Medical_Female_01`                                                      | name badge, pen and pocket              |
| Leo      | `Male_Adult_08`                                                          | site helmet, lanyard and badge          |
| Zoya     | `Female_Adult_01`                                                        | striped apron and its straps            |
| Omar     | `Male_Adult_13`                                                          | glasses, books; the beard is painted on |

## What was changed

- **Aarav.** The clothes were recoloured (navy jacket, white T-shirt, charcoal
  trousers, pale hood and shoes) and the skin tone warmed and lightened. The
  short hair was trimmed and replaced with curls built in code; a backpack and
  its straps were added, also built in code. The face shape is the original.
  The walk was made to stay in place so that the simulation moves him.
- **Everyone else.** Clothes, hair and shoes were recoloured to each resident's
  own outfit, skin tones adjusted, hair trimmed or extended, and the pieces in the
  table above modelled in code. Heads and bodies of different avatars were joined at
  the neck. The library's own faces were kept. Unused bones and materials were
  removed, pictures reduced to 512 px (1024 px in `detail/`, loaded for close views)
  and saved as WebP.
- **Faces.** The joints for the jaw, mouth corners, eyelids, eyes and brows, with their weights, were
  put back from the same Rocketbox originals. The shapes of the faces were not changed. How the faces
  move while talking is written in code (`src/dashboard/city/face.ts`).
- **Pictures.** `portraits/`, `stands/`, `walks/` and `waves/` are pictures of these same models, taken
  with the app's own code.
- **Jacaranda.** Only the trunk and limbs are used, at two levels of detail,
  with a list of the points where leaves grew. The blossom and leaves on every
  tree are original artwork painted in code (`src/dashboard/city/foliage.ts`).
- **Stone.** Resized to 1024 px, evened out in tone and saturation, and saved as WebP.

All other trees, shrubs, buildings, the metro, the fountain, the furniture and the birds
are original and built in code.

## Painted artwork and logo

The landing page's design concept was generated with ChatGPT. The website was built with Figma Make,
which generated the painting (city, sky, clouds and hills) and recreated the lettering. The logo is
the project owner's own design, made with the help of ChatGPT; the icons are drawn from it. These are not
covered by the licences on this page, and third-party rights in the painting and lettering have not been
verified.

## Language model

Built with Llama. A published site that has the hosted answers switched on uses Meta's Llama 3.3 on
Cloudflare Workers AI, under the
[Llama 3.3 Community License](https://www.llama.com/llama3_3/license/). The model itself is not part of
these files.

## Typeface

Manrope (`public/fonts/manrope-latin-var.woff2`, the Latin letters), Copyright 2018 The Manrope Project Authors,
SIL Open Font License 1.1. The licence is beside it: `fonts/manrope-OFL.txt`.

## Microsoft Rocketbox licence

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
