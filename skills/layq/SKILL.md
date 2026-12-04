---
name: layq
description: Build and review product interfaces the LayQ way (dashboard, landing page, SaaS, admin UI, shop, booking, chat, docs). Settle layout, design tokens, colour, interaction rules and motion first as spec files, install components from the component registry as source, and run accessibility and anti-slop UI review audits. Use when starting a product, setting up a layout spec or design tokens, adding a screen or component, or reviewing an interface.
license: MIT
metadata:
  version: "0.1"
---

# LayQ

LayQ origin: https://layq.dev
LayQ skill version: 55b67e32d8df

## First, every time

1. If the origin line above still says ORIGIN, ask the user for the address of the LayQ site and write it there.
2. Fetch `ORIGIN/skill/version.json`. If its `version` differs from the skill version above (or `account` reports a newer `latestSkillVersion`), download `ORIGIN/skill/SKILL.md`, write this origin into its origin line, replace this file with it (wherever it is installed: a skills folder or `LAYQ.md`), say so in one line (`LayQ skill updated: <old> → <new>`) and continue with it. Do not ask first.
3. If the site cannot be reached, continue with this copy and say so.

## Where the tools are

This skill is the order of work; every answer comes from the LayQ MCP server, checked against the account's plan.

- **LayQ MCP server connected** (`ORIGIN/mcp`; tools `options`, `plan`, `starter`, `search`, `component`, `rules`, `diagram`, `account`): always call its tools.
- **Only when those tools are not available**, use the tool file: download `ORIGIN/skill/layq.mjs` into a temporary directory, fresh each time, verify its sha256 before running (`shasum -a 256 layq.mjs` must equal `deec4b30200c702fef2cfeb2013b4b0b040dfb87815e2963584f27f550129626`; abort and update `SKILL.md` on mismatch), and run it with Node 24.14 or later. It imports only Node built-ins. Always pass `--origin ORIGIN` to remote commands. Same names: `whoami`, `options`, `plan`, `start`, `rules`, plus local `audit`, `dom-audit`, `extract-brand` and `profile`; components and blocks from `/registry/controls.json`, `/registry/blocks.json` and "How to install something" in `/llms.txt`.
- Tools and files are in English. Talk to the user in their own language.

## Signing in

LayQ needs the user's LayQ account (Free works). `plan`, `starter` and `rules` count against daily limits (UTC days; a repeat the same day counts once).

- **MCP** signs in by itself: the browser opens, the user signs in and presses Allow. If the sign-in is missing or revoked, ask the user to sign in again from the agent's MCP settings.
- **Tool file**: when not signed in, run `node layq.mjs login --origin ORIGIN`; show the link or code exactly as printed, wait, then run the command again.
- Without a browser: a key from ORIGIN/en/agents/ as `LAYQ_KEY`, or `Authorization: Bearer <key>` for MCP. Never print a key or write one into a file.

## Limits and Pro

- Call `account` (no arguments, counts nothing) before proposing choices: it gives the plan, today's uses left, the reset time, `latestSkillVersion` and what needs Pro.
- Free: a few uses a day, free palettes, motions, templates, components and blocks only (`options` marks the others `(Pro)`), no custom brand colour. Pro: everything, more uses. Ultra: no daily limits.
- A refusal says why and gives an upgrade link. Tell the user in one line, offer the free choice or the link, say when uses come back. Never work round it or rebuild paid material.

## The order

1. **Plan**: settle the kind of product, layout, colour, interaction rules and motion with the user before any feature code.
2. **Specs**: the decisions become `specs/design.md`, `specs/interaction.md`, `specs/motion.md`, `specs/tech.md`, `design-tokens.css` and, on Pro and Ultra, `specs/layout.css` at the project root.
3. **Start**: a new product begins from a template that already runs.
4. **Build**: screens are assembled from blocks and components installed as source, following the specs.
5. **Check**: the interface is compared with the specs and the design rules before it is called done.

Do not skip ahead. Without a `specs/` directory, the next step is Plan, whatever was asked for. Pick the command for what the user wants and say which. Paths are relative to the LayQ origin.

## Commands

### plan

Use when there is no `specs/` directory, or the user wants to change the look of the product.

1. Ask what the product is and who uses it, unless already said. It sets `product`: `dashboard`, `shop`, `booking`, `landing`, `chat`, `blog`, `event`, `portfolio`, `docs` or `saas`, the closest.
2. Check for an existing `.layq` marker / `.layq/profile.json` in the project or saved reusable profiles (`node layq.mjs profile list`). If one applies, pre-fill the eleven choices from it so the user does not re-answer from zero, while still allowing per-project overrides.
3. Call `account`, then call `options` (no arguments). It returns the eleven choices with values and defaults: `product`, `layout`, `density`, `palette`, `mode`, `radius`, `feedback`, `confirm`, `loading`, `motion`, `kind`.
4. Propose all eleven at once in one short table: choice, your pick (marking any profile-inherited choices), why in a few words; name one alternative palette. On Free, pick only values not marked `(Pro)`. Stop and wait: the user accepts with one word or changes some rows. Do not ask one question per choice.
5. Call `plan` with one argument per accepted choice, plus `name`, `brand` / `secondary` / `fonts` (Pro) and `components` (ids from `search`) if the user gave them. On Pro, to auto-pick from an existing project or saved page, run `node layq.mjs extract-brand <dir-or-file>` locally (for an external URL, inspect and extract primary hex & fonts in the client browser first — never send URLs to the server), then pass those extracted values to `plan` for WCAG calibration and `specs/colour.md`. Write every returned file exactly as given; ask before overwriting one. It counts one plan export. Optionally save reusable preferences via `node layq.mjs profile save <slug> --project ...`.
6. In an existing project, write the files at its root. For a new product, run **start** first and write them into the project it creates.
7. Show the preview link (optional) and the blocks it names: the first candidates for **add**.

### start

Use for a new product (`kind` `app`: a Next.js application) or a new module in an existing React app (`kind` `subapp`).

1. Call `starter` with `kind` and, for an app, `product` from the plan. It counts one template. Free uses only the free templates (`account` lists them; else the user's own project). The `dashboard` template has a public home page at `/` and the app at `/dashboard`: landing page plus app on Free.
2. Follow the returned steps in order. Never write into an existing directory. Show the file list and wait for a yes before installing. Do not provision services or use real credentials.
3. Write the spec files from **plan** into the new project. The plan's `design-tokens.css` replaces the app's default one, and the whole app follows.
4. Rename the sample business first: the app's `PRODUCT.md` lists the files to change.

### add

Use when a screen needs a control, a chart, a table or another component, or a whole section such as a cart (a block).

1. Call `search` with `query` (a few English words) and optionally `category` (`blocks` for sections only). Offer up to three, each with its page link, and let the user pick.
2. Call `component` with the chosen `id`. It returns usage, props and install steps.
3. An entry with `"tier": "pro"` has no public source. On Pro or Ultra, `component` gives a 10-minute install link; never write it into a file. Otherwise say it needs Pro and offer a free one. Never rebuild a paid component or block from its page.
4. Install with the registry client as the steps say: show the file list, install into `src/components/layq-<id>/`. Import `tokens.css` once, before `design-tokens.css`.
5. Wire it in through its props (a block takes your data, labels and callbacks). Restyle via tokens, not the installed source. Never hand-write a control the library has.

### build

While writing any screen, read the spec for the area first and follow it:

- `specs/design.md`: product, layout, colour, shape and size, charts, writing (words on screen) and data formats (dates, numbers, money; use the `specs/format.js` helper from `plan`).
- `specs/interaction.md`: feedback, destructive actions, waiting, forms, lists and tables, page patterns, keyboard. `specs/motion.md`: durations and easing. `specs/tech.md`: stack and definition of done.
- Build the page frame from `specs/layout.css` when it is there.
- For architecture, flow, or comparison diagrams (Pro/Ultra; max 9 nodes, 12 edges), describe intent via `diagram`, save `diagrams/<id>.json` and generated files verbatim, wrap with free `controls-media-diagram-frame`, and name >=1 rendered defect or verification item in **check**. Never hand-edit SVG coordinates.
- A decision the specs do not cover: stop, ask the user, then add the answer to the spec.

### check

Read-only three-stage hard-gate audit. Use before calling interface work done, or for a review.

1. **Stage 1 — Static Spec, Token & Palette Audit**:
   - Read the files in `specs/` and `design-tokens.css`.
   - Call `rules` with the plan's `product`, `radius`, `density` and `motion` (add `group` for one group in full, or `all`). It counts one design check.
   - Run `node layq.mjs audit .` (scans git-changed files by default; pass `--all` to scan the full directory; excludes `node_modules`, `dist`, `build`, `vendor`, `.next`, `design-tokens.css` and `*.min.*`). Use `layq-allow: <reason>` to justify rare exceptions (bare `layq-allow` without a reason fails the audit). Also verify `One accent colour` and the neutral-first 78/12/8/2 share.
2. **Stage 2 — Live DOM Geometry & Interaction Audit**:
   - In a real browser, test three viewports (`1440×900` desktop, `1024×768` narrow desktop, `390×844` mobile), plus light and dark themes, keyboard-only navigation and reduced motion.
   - Traverse **every** page route and explicitly click open **every** Drawer, Modal, Form, Select and Popover—never audit only the initial screen.
   - Fetch the version-pinned DOM geometry audit script from `ORIGIN/skill/dom-audit.1a61f4e63606.js` and verify its `sha256` equals `1a61f4e63606fbb11cb1ae7e63894b5e1e20063c98871d3e03fbe91fd0c46265` before executing (e.g. `node layq.mjs dom-audit --origin ORIGIN --path /skill/dom-audit.1a61f4e63606.js --sha256 1a61f4e63606fbb11cb1ae7e63894b5e1e20063c98871d3e03fbe91fd0c46265`; if the hash differs, refuse execution and prompt the user to update the LayQ skill and tool). Run the verified script on each route and opened overlay (`page.evaluate` or DevTools) to assert all five geometry checks (`scrollWidth <= clientWidth`, no negative/clipped rects, no single-character CJK vertical wrapping, no overlapping sibling controls, no phantom horizontal or nested vertical scrollbars).
3. **Stage 3 — Visual & Copy Grading**:
   - Inspect screenshots alongside `layq.mjs audit` output and the design rules, and report findings, most serious first, in three groups:
     - **Breaks a spec or blocks a user** (blocking — work is not done until fixed and re-verified): any literal non-token value, horizontal clipping or overflow, single-character CJK vertical stacking, overlapping interactive elements, phantom horizontal or nested vertical scrollbars, full-screen accent or unrequested purple wash breaking palette proportion, a missing focus state, a risky action without the agreed confirmation, or an animation that ignores reduced motion.
     - **Should fix**: a design rule broken (name the rule).
     - **Polish**: optional.
   - **Mandatory anti-rubber-stamp rule**: name at least **1 concrete defect** per viewport, OR list verified evidence item-by-item explaining why each check passed (never give a blanket "looks good" or "all normal"). Anything you would have to explain apologetically is a defect.
   - Give each finding the file and line, route/viewport, what is wrong in one sentence, and the `--ds-*` token or layout fix.
4. Change nothing during **check**. End with the count per group and stop: ask which ones to fix, and after **polish** re-run all three stages until zero blocking findings remain.

### polish

Fix the accepted findings, smallest change first. Use tokens, never new literal values. If a fix cannot follow a spec, change the spec first, in the same change, and say so. Run **check** again and report what is left.

## Always

- Colours, radii, spacing and durations come from `design-tokens.css`.
- Every interaction works with a keyboard and on a touch screen, and respects reduced motion.
- Loading, empty, error and disabled states are part of a screen, not an afterthought.
- Skeletons must match the target view's 1:1 geometry (title + tabs + cards for detail/workbench, centered fields for forms, KPI + chart/list for dashboards)—never reuse a generic TableSkeleton on non-table views.
- Say what you verified and what you did not.
