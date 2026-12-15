# ASC design system notes (v5.4)

How ASC applies the ACDHS design system, and the patterns it adds. Use these before inventing new ones.

## Tokens

The tokens live in `tokens/`, in the W3C Design Tokens format (2025.10). They can be imported into Figma as variables.

| File | What it holds |
| --- | --- |
| `asc.tokens.json` | Light mode, and all three layers |
| `asc.high-contrast.tokens.json` | Overrides used when the device asks for more contrast (`prefers-contrast: more`) |
| `asc.dark.tokens.json` | Dark mode overrides. **These are defined but not used by the app yet.** Some components still have light-only colors. |

The three layers:

1. **Primitive.** The raw ACDHS values: palette, Noto Sans, the type sizes (12, 13, 14, 15, 18, 22) and the space steps. In CSS they're `--c-blue`, `--font-size-sm`, `--space-4`.
2. **Semantic.** What a value is for: `--text-muted`, `--surface-sunken`, `--border-control`, `--action-default`, and the status tones `--status-{success|warn|danger|info|neutral}-{bg|border|dot|fg}`. **Components use these.**
3. **Component.** Control heights (`--ctl-default` 32px, `--ctl-small` 28px, 40px and 36px on touch screens), corners (`--radius-control` 6px, `--radius-card` 10px, pill for status only), shadows (`--shadow-raised`, `--shadow-pop`) and motion (`--motion-short` 140ms).

`node tools/build-tokens.mjs` writes `tokens.css` (`npm run build` runs it first). It does three things:
- converts OKLCH colors to hex
- turns aliases into `var(--…)` references, so the high-contrast overrides reach every component
- fails if any status tone's text is under 4.5:1 on its tint or on white (7:1 in high contrast), or if muted text or control borders fall short

`--check` tells you whether `tokens.css` is up to date. The tests run it.

The app's older variable names (`--white`, `--stone`, `--outline`…) are aliases of the semantic tokens. New code should use the semantic names.

### Status tones

Each tone has a tint background, a border, a dot and dark text.

| Tone | Used for |
| --- | --- |
| success | Enrolled (Active), Complete, Connected, done |
| warn | Pending Close-Out, Open tasks, Urgent, overdue tasks, missing consent |
| danger | Crisis, safety and risk flags, urgent needs open |
| info | Screening flags, in progress |
| neutral | Inactive, Discharged, Abandoned, tags |

Errors and destructive actions use `--red-text` (#B4382C), a clear red at 5.9:1 on white. Danger text is darker.

## Rules

- **Weights:** 400 for body text, 500 for controls, 600 for headings and emphasis. Never 700.
- **Buttons:** one filled primary button per area. Secondary buttons are quiet: a light border and blue text.
- **Selected states:** a raised white segment with a `--border-selected` ring, or a light tint with a dark border. Never a solid navy block.
- **IDs and numbers:** in the app's font with `tabular-nums`. No monospace.
- **Lists:** rows split by hairlines. Use a card for a section, not for each item in it.
- **Links:** in-app links get an arrow (→). The external icon is only for links that open a new tab or another site.
- **Targets:** at least 24px (WCAG 2.2 2.5.8). Controls are 32px; touch screens get 40px.

## Patterns

| Pattern | Where | Notes |
| --- | --- | --- |
| Page head | every main page | Title (and a line under it on Home) on the left. This page's tools, Search for Client and the start buttons on the right. Wraps below the title on narrow screens. |
| Today tiles | Home | Four counts, different by role. Each leads somewhere. A count above zero takes its tone. |
| Next steps | Home | Urgent needs, overdue, due today, close-outs to review (supervisors), referrals waiting, updates, coming up. Folds to the two most pressing with one Show All button (`aria-expanded`, remembered); `#asc/next`, Alt+U and the Home counts land here and open it all. |
| Row actions | Contacts, starred clients | Show on hover or keyboard focus, and always on touch screens. They sit in the row's last cell so Tab reaches them. Preview comes first. |
| Preview (peek) | row actions | A side sheet with what you'd look for first. Open goes to the full page. Escape returns focus to the row. |
| Folding section | need cards on Intake | Folds to one summary line once finished and you move on. Folds only after a click lands, or on Tab, so the page never shifts under the pointer. Edit or a jump to a field inside opens it. Contents stay mounted. |
| Toast with Undo | deletes, removing a need, Reset sample data | Use this instead of confirmation dialogs wherever an action can be reversed. |
| Placeholder loading | every list and dialog | Grey lines after a short pause, with the label read to screen readers. No shimmer with reduced motion. |
| Quiet save state | contact header | "Saving… / Saved ✓", not announced. Failures are announced. |
| Keyboard shortcuts | everywhere | Always Alt (⌥) plus a key (WCAG 2.1.4). Most press a visible button. Alt+/ lists them. Buttons carry `aria-keyshortcuts`. |
| Empty state | lists | Says what will show there, calmly ("You're all caught up"). |
| Earned moment | closing a contact | The check settles in over 360ms. None with reduced motion. |
