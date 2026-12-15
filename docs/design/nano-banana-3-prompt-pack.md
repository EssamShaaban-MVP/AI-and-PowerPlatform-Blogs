# Nano Banana 3 prompt pack: site artwork

One visual system for the whole site, generated with Nano Banana 3 (Gemini app or Google AI Studio) and then optimised
and wired in. Every image is decorative illustration. Text stays in HTML, which keeps it readable, translatable and
searchable.

## How to use this pack

1. Open the Gemini app or Google AI Studio and choose Nano Banana 3.
2. For each slot below, paste the **Style block** first, then the slot's prompt.
3. Generate at **2K**. Where a slot says *transparent*, ask for a transparent background (Nano Banana 3 supports it) and
   download as **PNG**. Otherwise download PNG or JPG.
4. Save each file into `design/nano-banana/` (create the folder) using the **exact file name** given.
   Light/dark variants end in `-light` / `-dark`.
5. Tell Claude the files are there. Claude converts them to WebP in the sizes the site needs, adds alt text, wires
   them in for both themes, and screenshots every page for your review before anything is committed.

Regenerate freely until an image fits. Keep the best one only.

## Rules for every image

- **No text, letters or numbers** in the image, including fake UI labels. Headings come from the page.
- **No logos or trademarks**: no Microsoft, Power Platform, Copilot, Azure or Fabric logos, and no other brand marks.
  Use abstract shapes instead.
- **No people or faces.** Real photos of you, your talks and your awards stay as they are; never replace them with
  generated images.
- **No fake product screens.** Real tools are shown with real screenshots only.
- Keep the left or centre area calm wherever a slot says text sits over it.
- Generated images carry Google's SynthID watermark and C2PA credentials. Do not try to remove them.

## Style block (paste before every prompt)

```
Style: premium editorial 3D illustration for a Microsoft cloud and AI architect's portfolio. Soft isometric glass and
frosted-acrylic objects with gentle depth, rounded edges, subtle inner glow and fine light trails. Palette: deep
midnight navy (#080E1B, #0D1627), azure blue (#4CB8FF), bright cyan (#75ECFA) and soft violet (#A38AFF), with small
emerald accents (#2FBF71). Calm, precise, uncluttered, lots of negative space, studio lighting from the top left,
very soft shadows. No text, no letters, no numbers, no logos, no brand marks, no people, no faces, no hands, no
screens showing readable interfaces.
```

For **-light** variants, add: `Light theme version: soft off-white and pale blue-grey background (#F5F8FC), the same
objects in brighter frosted glass, deeper azure and violet accents for contrast.`

For **-dark** variants, add: `Dark theme version: deep midnight navy background with a faint radial azure glow.`

---

## 1. Page header artwork (wide banners)

Wide art shown beside or behind page titles. **16:9, 2K.** Make both `-light` and `-dark`. Keep the **left 45%**
nearly empty (soft background only), because the page title sits there.

| File name | Prompt |
| --- | --- |
| `header-tools-{light,dark}.png` | A workbench of floating glass tools on the right: a translucent wrench-and-node shape, a small gear made of connected circuit lines, a prism splitting light into three workflow paths, and modular cubes snapping together. Suggests developer tools and experimental AI labs. |
| `header-articles-{light,dark}.png` | On the right, a gentle stack of floating translucent pages and cards fanning outwards, with thin glowing lines connecting them like a knowledge graph, a few small abstract diagram shapes (flow arrows, nodes) etched faintly into the glass. Suggests technical writing and insights. |
| `header-credentials-{light,dark}.png` | On the right, abstract glass hexagonal badges and a ribbon-like light trail rising in steps, like a ladder of achievements, with soft sparkles. Purely abstract: no real award, trophy, certificate, emblem or logo. |
| `header-about-{light,dark}.png` | On the right, a calm constellation of connected glass nodes forming a loose network that flows from simple shapes into more complex structures, suggesting a career journey across apps, automation and AI. |

## 2. Tool card banners

Shown at the top of each card on the Tools page and the home page tools section. **16:9, 2K.** Make `-light` and `-dark`.

| File name | Prompt |
| --- | --- |
| `tool-pattern-explorer-{light,dark}.png` | Several small friendly abstract agent orbs (glass spheres with a soft inner light, no faces) arranged in a workflow: one line in sequence, one branching in parallel, one in a loop, linked by glowing paths with small arrowheads. Suggests multi-agent orchestration patterns. |
| `tool-ecosystem-explorer-{light,dark}.png` | An isometric architecture map: layered glass platforms stacked in tiers (data, platform, AI, apps), with small abstract service blocks on each tier and thin glowing connectors running between the layers. Suggests a cloud and AI technology ecosystem. |

## 3. "In the Lab" illustrations

Small square illustrations for the five planned areas on the Tools page. **1:1, 1K, transparent background.**
One version works for both themes: use mid-tone colours and a soft drop shadow, no background.

| File name | Prompt |
| --- | --- |
| `lab-architecture.png` | A small isometric blueprint tile with three connected glass blocks and a dotted connector to a fourth block that is only outlined, as if still being designed. |
| `lab-evaluation.png` | A glass gauge dial with a needle near the top, next to three small bars of increasing height and a checkmark-shaped light trail. |
| `lab-power-platform.png` | Three rounded glass tiles (an app frame, a flow of arrows, a small chart) linked by a curved glowing path. Abstract, no logos. |
| `lab-security-governance.png` | A frosted glass shield with a soft keyhole-shaped light in the centre, surrounded by a thin protective ring of small nodes. |
| `lab-cost-operations.png` | A short stack of glass coins beside a small upward-flattening curve and a tiny gear, suggesting optimised cost and operations. |

## 4. Article category covers

Fallback and listing art for each article category. **16:9, 2K.** Dark only is enough (`-dark`); cards already adapt.
Keep a calm area in the **lower left** for the category label.

| File name | Prompt |
| --- | --- |
| `cat-power-apps-dark.png` | Floating glass app panels and a phone-shaped frame assembled from building blocks, with a formula-like light ribbon curving between them. |
| `cat-power-automate-dark.png` | A chain of glass nodes connected by flowing arrows, with a branch that splits and rejoins, and a small lightning-like trigger spark at the start. |
| `cat-power-bi-dark.png` | Three-dimensional glass bar and line charts rising from a reflective grid, with a soft glowing data stream feeding into them. |
| `cat-power-platform-dark.png` | Four interlocking glass modules (app, flow, chart, agent) arranged as one platform on a shared base, connected by light. |
| `cat-copilot-studio-dark.png` | A friendly abstract assistant orb (no face) above a conversation of rounded speech-shaped glass cards, linked to small tool blocks below. |
| `cat-agentic-ai-dark.png` | A ring of several glass agent orbs passing light between each other around a central planning node, suggesting orchestration. |

## 5. Social preview backgrounds

Backgrounds for the images shown when pages are shared on LinkedIn, X or Teams. The title and your name are added by
the site's existing generator. **1200 × 630 (≈1.91:1).** Dark only. Keep the **left 60%** almost empty and dark.

| File name | Prompt |
| --- | --- |
| `og-bg-home.png` | On the far right, a soft cluster of connected glass nodes and layered platforms with a faint azure glow. The left is plain deep navy. |
| `og-bg-articles.png` | On the far right, a few floating translucent pages joined by thin glowing lines. The left is plain deep navy. |
| `og-bg-tools.png` | On the far right, floating glass tools and small agent orbs linked by light paths. The left is plain deep navy. |
| `og-bg-credentials.png` | On the far right, abstract glass hexagon badges rising in steps with a light trail. No real awards or emblems. The left is plain deep navy. |

## 6. Small finishing touches

| File name | Size | Prompt |
| --- | --- | --- |
| `newsletter.png` | 1:1, 1K, transparent | A glass envelope opening, with three small glowing cards rising out of it like new articles. |
| `not-found-{light,dark}.png` | 4:3, 2K | A single glass path of connected tiles that ends at a gap in mid-air, with one tile floating gently away and a small agent orb looking for the way back. Calm and friendly, not alarming. |

---

## Not changed by this pack

- Your portrait, the About stage photo, the speaking photos and the awards photo: these are real and stay.
- Tool screenshots: always captured from the real tools.
- Article images: they belong to each article.
- The Technology Ecosystem icons: official Microsoft product icons, used under their licence.
- The home stats strip and the footer: unchanged, as you prefer.
