# Accessibility Audit: ASC v5.5

**Standard:** WCAG 2.2 AA, the target for new builds in the county's draft digital accessibility policy. **Date:** 12/14/2026.

**How it was tested:**
- `tools/a11y-audit.cjs`: automated DOM checks across 33 states. These cover:
  - every main page, as a coordinator and as a supervisor
  - the contact flow: Intake (new, with needs, folded needs, More Fields, demographics), Wrap Up, closed
  - every dialog: search with advanced fields, shortcuts, client and contact previews, close-out review, Call Dropped, Urgent Routing
  - reflow at 320px and 640px (200% zoom)
- A keyboard focus walk on each state: 60 Tabs, checking focus is visible and not covered.
- `tools/a11y-manual.cjs`: hands-on checks of the keyboard paths, dialogs, folding needs, what a screen reader is given, text spacing and toast timing.
- Screenshots with Windows contrast themes on (forced colors).
- The test suite's own contrast and name checks run on every build (`tests/e2e.mjs`, part "Accessibility").

No real screen reader (NVDA, JAWS, VoiceOver) was used, and no one with a disability tested it. Both should happen before go-live, and the draft policy requires assistive-technology testing for high-impact services.

### Summary

**Issues found:** 11 | **Critical:** 1 | **Major:** 6 | **Minor:** 4 | **Fixed in v5.5:** all 11

### Findings

#### Perceivable

| # | Issue | WCAG | Severity | Fix (done) |
|---|---|---|---|---|
| 1 | With Windows contrast themes on, the selected tab or view, the current page in the sidebar and rail, selected answers, and the primary button lost all visible edges. They relied on box-shadows, which contrast themes remove. | 1.4.11, 1.4.1 | 🔴 Critical | `@media (forced-colors: active)`: a Highlight outline on selected and current items, and ButtonText or CanvasText borders on buttons, tiles, cards, pills and chips. |
| 2 | Form field borders were 2.95:1 against the page's light background (they passed on white only). | 1.4.11 | 🟡 Major | New `--border-control` (#7A7D93): 4.0:1 on white and 3.7:1 on the page. The token build now fails if it drops below 3:1 on either. |
| 3 | Item status menus (Open, Waiting…) had a tinted edge of about 1.5:1. | 1.4.11 | 🟡 Major | Their edge uses the tone's dot color, 3:1 or more. |
| 4 | The empty Call Log ID box had an amber edge below 3:1. | 1.4.11 | 🟢 Minor | It uses the warn tone's dot color and tint. |
| 5 | CoLab tags were made sentence case with CSS. "ASC" showed as "Asc", and screen readers still got "PERSONAL". | 1.3.1 | 🟢 Minor | The case is set in the page text. Acronyms stay as they are. |
| 6 | The last-contacted date on starred clients could be cut off with "…" at narrow widths. | 1.4.10 | 🟢 Minor | It wraps instead. |

#### Operable

| # | Issue | WCAG | Severity | Fix (done) |
|---|---|---|---|---|
| 7 | Toasts with Undo closed after 6 seconds, even while hovered or focused. Undo was hard to reach in time with a keyboard. | 2.2.1 | 🟡 Major | A toast waits while it's hovered or focused. Undo toasts stay 10 seconds, and **Alt+Z** presses Undo from anywhere. |
| 8 | Opening a preview before its data loaded left focus behind the dialog. | 2.4.3 | 🟡 Major | The dialog takes focus while loading, then its main action. Escape returns focus to the row's Preview button. |
| 9 | Date fields (date of birth in Find them, demographics, search) showed no focus ring. | 2.4.7 | 🟡 Major | Date fields get the same 2px focus outline as other fields. |
| 10 | Checkboxes were 16–18px (action items, provider editor, filters). | 2.5.8 | 🟢 Minor | 20px with 2px spacing, so each has a clear 24px target, and their labels are clickable. |

#### Understandable

No issues found. Errors are named in text, tied to their field and announced. Labels are visible. Help (Report an Issue) is in the same place on every page. Nothing changes on focus.

#### Robust

| # | Issue | WCAG | Severity | Fix (done) |
|---|---|---|---|---|
| 11 | "More Fields" pointed `aria-controls` at a section that didn't exist yet while closed. | 4.1.2 | 🟡 Major | `aria-controls` is set only while it's open. The same applies to Advanced Search. |

Every state was also checked for duplicate IDs, unnamed buttons, links and fields, unlabeled icons, broken label and description references, heading order, and a main landmark. None were found.

### Color Contrast Check

| Element | Foreground | Background | Ratio | Required | Pass? |
|---|---|---|---|---|---|
| Body text | #121221 | #FFFFFF | 18.5:1 | 4.5:1 | ✅ |
| Muted text | #6C7084 | #F5F5FF (page) | 4.5:1 | 4.5:1 | ✅ |
| Status text, each tone | e.g. #005639 | e.g. #E2FAEE (its tint) | 4.5:1 or more, checked by the token build | 4.5:1 | ✅ |
| Errors and destructive actions | #B4382C | #FFFFFF | 5.9:1 | 4.5:1 | ✅ |
| Form field border | #7A7D93 | #F5F5FF | 3.7:1 | 3:1 | ✅ |
| Selected segment ring | #6C7084 | #DBDBF0 (track) | 3.6:1 | 3:1 | ✅ |
| High contrast (device asks for more) | status text | its tint | 7:1 or more | — | ✅ |

### Keyboard Navigation

| Element | Tab Order | Enter/Space | Escape | Arrow Keys |
|---|---|---|---|---|
| Skip link | First | Moves focus to the page content | — | — |
| Row actions (Preview, Open, Call) | In the row's last cell; they appear on focus | Run the action | — | — |
| Preview, and every dialog | Focus moves in and stays in | — | Closes; focus goes back to the opener | — |
| Folded need | Edit is one stop | Edit opens it, with focus on the first control | — | — |
| Need card | Tab out of a finished card folds it; focus moves on normally | — | — | — |
| Segmented answers | One stop per answer | Selects | — | — |
| Shortcuts | Alt (⌥) plus a key, never a single key (2.1.4); listed with Alt+/ | — | — | — |

Focus is visible on every element in every state. No element under the pinned progress bar, the top bar or a toast is ever covered (2.4.11; a toast moves to the top of the screen if keyboard focus lands under it).

### Screen Reader

From the accessibility tree; not yet tried with a real screen reader.

| Element | Announced As | Issue |
|---|---|---|
| Today's counts | "2 Urgent or overdue", button (or link when it goes to a page) | — |
| Next steps | Region "Your next steps (7)", group headings at level 3, each item's status menu named "Status of …" | — |
| Search for Client | "Search for Client", with `aria-keyshortcuts` Alt+K; the visible hint is hidden from screen readers | — |
| Saving | "Saving… / Saved" is in the page but not announced (it changes on every keystroke). Failures are announced. | By design |
| Folded need | "Edit Mental health, adult", collapsed | — |
| Loading | Placeholder lines hidden; "Loading …" announced as status | — |

### Also checked, no issues

- Reflow at 320px and at 200% zoom: no sideways scrolling on any page.
- Text spacing (1.4.12): nothing clips.
- Reduced motion: no transitions or animations.
- `prefers-contrast: more`: stronger text and borders from the tokens.
- No information is shown by color alone: statuses, flags and progress all carry text.

### Priority Fixes (remaining)

1. **Test with NVDA and JAWS on Windows, and VoiceOver on Mac.** Coordinators use Windows. This catches announcement order and verbosity that the tree can't show.
2. **Usability testing with coordinators who use assistive technology,** as the draft policy asks for high-impact services.
3. **Turn the audit script into a CI gate,** so a change that brings a finding back fails the build, like the token contrast check does now.
