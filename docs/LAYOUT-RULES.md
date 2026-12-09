# Layout rules: one set of widths for every screen

Agreed with Simon, 2026-12-09. Binding on every page, so that moving between screens never changes how much of the window the content uses. The shared code is `src/ui/styles/layout.module.css`; use it, do not write a new cap or grid.

## 1. Three kinds of page

| Kind | Width | Used for | How |
| --- | --- | --- | --- |
| **Standard** | Centred, never wider than 1200px (75rem) | Every list, detail page, start form, settings and reading page | `layoutStyles.page` on the page's `<main>` (the header and breadcrumb sit inside it, so they line up with the content) |
| **Canvas** | The full width available beside the navigation | A screen whose job is a picture or a wide table: capability map, landscape, roadmap, portfolio, value streams, the elements table | The page's own `.main` (`--page-max-wide`). A page is a canvas only if it is on this list; adding one is a decision for Simon |
| **Reading text** | 70 to 80 characters a line | Paragraphs and explanations inside any page | Paragraphs are capped at 80ch; never stretch prose across a card |

A standard page is centred, never stuck to the left with a blank band on the right. Below 1200px it simply fills the width.

## 2. Inside a page

- **Cards, not stretched rows.** A collection is a card grid: cards never narrower than 17.5rem, at most 4 across (`.cardGrid`, `.card`). Cards in the same row are the same height and the last line (counts, status) sits at the bottom. A plain row is fine only when it carries enough information on one line.
- **No single box stretched across the page.** A text box, select or date field is not wider than about 36rem on its own. Pair fields side by side (the need beside the outcome; architect, manager and dates in one row) rather than stacking each at full width.
- **Buttons look like buttons.** Their own width, never stretched, placed under the thing they act on.
- **One column down the page.** A detail page is one column of sections (no side column that leaves one side short and the other squeezed). Cards spread across inside a section.
- **Long lists are folded.** A list that can grow without limit (for example 20 open items) shows a one-line summary with the full list a press away, so it never pushes the next section down.
- **Pictures** (diagrams, maps) take their own full-width row and scroll sideways if they grow; the facts sit below, never squeezed beside them.

## 3. Breakpoints

Content-driven, in three steps. Use these and no others in new CSS:

- under 600px: phone, one column, cards full width
- 600 to 899px: tablet, two columns where a card grid allows
- 900px and over: desktop, the full card grid and paired form fields

(They follow the compact, medium and expanded window-size classes that Android and Material use, 600 and 840, rounded to 900 for the way our pages reflow. Existing CSS still has older steps of 560, 640, 768 and 1100px; move them to these when a page is next touched.)

## 4. Checking a page

Before reporting a page done, render it from real data at 1950, 1280, 900 and 390 wide and look for: a blank band at one side, text squeezed into a narrow strip with empty space beside it, cards of unequal height in a row, and any long list or picture pushing other sections away. Say plainly what was not seen (real devices, tablet landscape, touch targets and users have not been tested).

## Where the rules apply today

Standard and done: Projects, Project, Decisions, Decision, Changes, Change. Standard, still to do: the single element page, Ask Atlas, Goals, Principles, Import. Canvas: as listed above. All other pages have not been reviewed against these rules.
