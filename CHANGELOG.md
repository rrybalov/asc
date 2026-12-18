# Changelog

Each version is kept on an `archive/` branch. See "Versions and rolling back" in the README. v5 and later live in this repository; v1.0 to v4.7 are in `rrybalov/dhs-asc`.


## v5.19.1
- Home, starred clients: flags wrap to a second line (and a long flag wraps inside its chip) instead of running under Preview; the columns' minimum widths are smaller so the table fits a smaller screen, with dates and events wrapping.
- Urgent Routing: dialog buttons keep their words on one line ("Continue to Wrap Up" no longer wraps).
- Wrap Up: the Crisis transfer box keeps its top border and padding when it's the first thing on the step.

## v5.19
- Preview is back on starred client rows (Home and the Starred Clients page), as its own column that's always showing.
- Wrong Person? beside the client on an open contact. It asks first and says what changes, then takes them off: the contact's own notes and action items come back to it, its scheduled follow-up and the contact info it saved leave their record, consent and opt-in given on it are cleared, and if this contact is what enrolled them in ASC (and they have no other contact) the enrollment is undone. Case notes and action items added to their record during the call stay. The section offers Find them and Or stay anonymous again, so another client can be added. Undo in the toast puts them back. Logged on the contact.
- Saves in its own storage (asc519).

## v5.18
- Starred clients (Home and the Starred page): no Preview, Call or In Person buttons on the row; the name opens the client's record. Flags stay visible on hover, and "+N more" is a button that shows the rest (and "Show less").
- Home: "Your next steps" is "Your Action Items", and its button is "Show All N Action Items". A closed contact's "Back to Next Steps" is "Back to Action Items".
- Action items everywhere (Home, the Action Items page, the client's panel, an anonymous contact's panel): only the checkbox marks one done. The words beside it are plain text and name the checkbox.
- Undo in the toast at the bottom for every choice on a contact (answers, options, switches, checkboxes), saying what changed. Typing has no toast; the field's own undo covers it. Adding and editing action items and case notes have Undo too. Automatic changes (an outcome filled in from the help given) don't show a toast.
- The toast moves between the bottom and just below the top bar so it never covers what has keyboard focus, including the top bar's buttons.
- Saves in its own storage (asc518).

## v5.17
- Cancel Contact keeps a record. The contact is marked Cancelled and logged (who, when), kept apart from every working list, report and count, and shown only in the Contacts list (All Contacts, My Clients, and the Cancelled status), read-only. No "No Call Log ID" warning on a cancelled contact.
- Urgent Routing no longer closes anything. Continue to Wrap Up records the transfer on the open contact (where, how, what happened, the Call Log ID) and opens Wrap Up, which starts with a Crisis transfer section to check and change. Close as Transfer closes it there; Not a Transfer takes it off. The Call Log ID is optional in the dialog; Wrap Up lists it if it's missing. Contact Content shows a banner while a transfer is waiting.
- Saves in its own storage (asc517).

## v5.16
- Cancel Contact, in the top bar of an open contact, for the coordinator on it or a supervisor. It asks first and says what goes: the contact and everything on it are deleted; consent or opt-in given on it and its scheduled follow-up are undone; case notes and action items already saved to the client's record stay. It points to Call Dropped when a real call ended, since that keeps a record. A next step it was started from goes back to open.
- Urgent Routing: no "Which need" question. The Call Log ID takes its place, filled in when it's already on the contact. Needs stay open, each with a follow-up.
- Saves in its own storage (asc516).

## v5.15
- Who the client is: Save Name Only and Register New Client show under the matches too ("Not them?"), not only when nothing matches. No "Notes about the caller" field; anything worth keeping goes in the call notes.
- Quality of Life Assessment: "Skip" is now "Unknown" (saved answers are renamed). Healthcare coverage is its last question, "Do they have healthcare coverage?", with the same answers and the on-file check.
- Each column has an h2: Client Information, Client Needs, Notes & Actions. The needs list under Client Needs is headed "Needs". The right column's sections are h3s under it, and its heading lines up with the Safety line.
- How they found us is the last section of the left column.
- Wrap Up: no summary note preview. Closing still saves the summary as a case note.
- Client record: an event's overview has no step-by-step log (it's still kept with the contact), and open items have no "View EV-…" button.
- Service strings, subtypes, record ids, billing codes and places for Time by service live in data/service-strings.json. Edit it and rebuild to change them.
- Saves in its own storage (asc515).

## v5.14.2
- Or stay anonymous: "No name needed. The Event ID is their reference." moves behind an info button by the heading, like Consent and enrollment.

## v5.14.1 — more room
- Wider gutters between the three columns (40px), more space between sections (32px plus the rule) and between questions (the Quality of Life questions, Caller and Age, form rows), and between Call Notes, Case Notes and Action Items.
- The Or stay anonymous box is a little narrower, with a shorter line and no icon, so the date of birth still fits at 1280px wide.

## v5.14 — the three-column contact (from the exp/three-column trial)
- Contact Content is three columns inside the card. Left: who's calling, who the client is (Find them and Or stay anonymous side by side), consent and enrollment, contact info and demographics. Center: Quality of Life Assessment, Client Needs, healthcare coverage, how they found us. Right: call notes, case notes and action items, always open and pinned while the form scrolls, on both steps.
- The step tabs and the progress chips share one bar, pinned flush under the header. The "3 left · Wrap Up" tag is gone.
- Safety is one line.
- Consent and enrollment is slim: the explanations sit behind an info button by the heading (Escape or a click elsewhere closes it).
- No client summary at the top of the right column. No Add Time on call notes. The anonymous box no longer repeats the reference number (it's the Event ID in the header).
- The need "Rides to care (MATP)" is now "Rides to care"; saved contacts are renamed. MATP stays on the help it points to.
- Wraps by the card's width: three columns from about 1080px of card, left and center stacked beside the notes under that, one column under 760px with the pinned Call Notes button.
- Fixes: the --shadow-pop token pointed at itself, so pop-ups drew no shadow; a client's case-note previews could push the notes column wide.
- Saves in its own storage (asc514), apart from every earlier version.

## v5.13: Simpler next steps, Contact Content, services by hand, a simple follow-up (the live version)

v5.13 is the live version at the site's root. v5.12 stays on `archive/v5.12` and at `/v5.12/`. Sample data is kept as `asc513.db` and `asc513.prefs`.

### Home
**Next steps read like action items.**
- Each action item has a box to mark it done. It leaves the list at once, with Undo in the toast.
- Gone: the status menu, Call, Contact and Open Contact.
- Notes, unfinished contacts and close-outs keep their one link or button: Read, Open, Review/Decline.

**Starred clients:** when a row's actions show (on hover or focus), they take the place of its flags, so "+3 more" no longer sits under the buttons.

### Undo
- Every change to an action item has Undo, including on anonymous contacts. Checking one off, and changing its status there, had none.

### Contact Content (was Intake)
**Renamed:**
- The first step is **Contact Content**. Its address stays `/intake`.
- **Screening** is **Quality of Life Assessment**.
- **Needs and the help given** is **Client Needs**.

**Type** in the header is a two-way switch: Phone | In-person.

**Removed:**
- The crisis numbers line under Safety.
- "Anything to note about them" when the client is calling for themselves.

**Urgency** is Routine or Urgent; Crisis is gone. Crisis goes through Urgent Routing from the Safety question. Older needs marked Crisis become Urgent.

**Need cards** are back to need and urgency, then what you did, then the outcome.

**Pieces of help** no longer show a service line (service, subtype, how).

**Provider Directory** replaces Find a Provider by the Client Needs heading.
- It's the same search, with Refer Here and the unlisted-name form.
- Refer Here asks which need it's for. If that need isn't there yet, it's added, with the referral as what you did. Undo takes both back.

### Wrap Up
**Time by service is entered by hand:** Add a Service, then for each row:
- service string
- subtype, where it has them (required)
- time
- place of service

Rows under one service string are combined for reporting: minutes added up, then rounded to units. Nothing is taken from the help any more.

**Follow-up is one switch: Schedule a follow-up.**
- Turning it on picks a date a week of business days out. The date can be changed, and a note is optional.
- It makes one action item for you on that date, and works for anonymous contacts too (the item stays on the contact).
- There's no permission question, and no 7-day and 90-day items. Items made under the old rule are left as they are.
- Not scheduling one isn't flagged.

## v5.12: The real service strings and subtypes

v5.12 is kept on `archive/v5.12` and at `/v5.12/`. Its sample data is `asc512.db` and `asc512.prefs`.

**The five placeholder service types are replaced by the list from `interaction_type_subtypes`:** six service strings, and subtypes for two of them.

| Service string | Subtypes |
| --- | --- |
| Intake | none |
| Administrative Management Services | none |
| Benefit Assistance | SSI, SSD, MA |
| Liability | none |
| Casefinding | none |
| Referral to BH Services | 21 subtypes |

- Each entry keeps its record id (`SERVICE_LIST` in `src/data/asc.js`).

**A piece of help names its service string and, where there are any, a subtype.**
- The subtype is required. Until one's picked, the line stays open and says "Pick a subtype".
- Help you type in starts as Intake.

**Time is still logged once for each service string in Wrap Up.**
- Subtypes under one string are combined, and the row names the subtypes it covers.
- The state report takes its code from `SERVICE_CODES`. Only Benefit Assistance's (T1016BA) is known; the others report "Service code not set" until they're added.

**Common resources now carry a service string and subtype.** These are a best guess to confirm:

| Resource | Service string | Subtype |
| --- | --- | --- |
| IBHS evaluation info | Referral to BH Services | Children Psychosocial Rehabilitation |
| CCBH Member Services | Benefit Assistance | MA |
| MATP | Benefit Assistance | MA |
| Allegheny Link | Referral to BH Services | Housing Support Services |
| 211 | Referral to BH Services | Concrete Goods |

**Older contacts are moved over once (`LEGACY_SERVICE`).** Their old help has no subtype.

| Old placeholder | New service string |
| --- | --- |
| Information and resources | Intake (a guess) |
| Service Planning and Coordination | Administrative Management Services (a guess) |
| Benefit Assistance | Benefit Assistance |
| Casefinding | Casefinding |
| Liability determination | Liability |

## v5.11: Time by service string, one contact flow, everyone's action items

v5.11 is kept on `archive/v5.11` and at `/v5.11/`. Its sample data is `asc511.db` and `asc511.prefs`.

### Time is logged in Wrap Up, once for each service string

The 15-minute time choice is no longer on each piece of help. A coordinator can spend time on several needs under the same service string, and the state should get one combined count.

**Wrap Up has a new section, "Time by service":**
- There's one row for each service string the help uses, with the needs it covered ("For Housing, Food or other benefits · 2 pieces of help").
- Each row has time spent (a range, or Custom), its units, and place of service.
- **Add Time for a Service** adds a service no help uses. Those rows can be removed.
- Units come from the combined minutes: 50 minutes is 4 units, not 2 + 2.

**Each piece of help on Intake now shows only "Service · How", with Change.** There's no time or place of service on it, and the Intake progress bar no longer tracks time.

**Reporting follows the new rows:**
- The state report and "Show What’s Sent" have one row for each service string.
- The summary note has a line for each, for example "Time: Benefit Assistance (T1016BA), 30 min, 2 units, telephone."
- History and the full record show "Time by service".

**Older contacts are upgraded once:** the minutes on their help are added up for each service string.

**The service strings are still the five placeholders.** They swap in from the state's list when it's in (`SERVICES` in `src/data/asc.js`).

### One contact flow: Type is Phone or In-person

- **One start button, New Contact.** New In-Person and Alt+P are gone.
- **Type in the contact header is now a select: Phone or In-person.**
  - In person, the Call Log ID goes away, and no Visit ID is made.
  - A **Provider** field appears instead. You type where the conversation took place, with names from the provider directory to pick from.
  - It's on the progress bar, and Wrap Up lists it if it's missing. Closing without it marks the contact incomplete. Like a missing Call Log ID, it can be added after closing.
- **Hidden for the MVP:** the in-person desk steps on Intake (site, where you're talking, ID check, signature, scans). They're kept in the code behind `SHOW_DESK`, and older visits that have them still show them on the record.
- Switching Type moves logged time between Telephone and Office.

### Everyone's action items

- **Action Items has Mine and Everyone’s.**
  - Everyone’s is a shared feed of every ASC action item, filtered by who it's assigned to. A coordinator can cover a colleague who's out.
  - Personal items and other CoLabs' items stay with their owner.
- **Take It** makes an item yours.
  - A toast says whose it was, with Undo to hand it back.
  - The move is stamped `reassigned { by, at, from }`.
  - You can also just mark it done where it is.

## v5.10: Who the client is lines up

v5.10 is kept on `archive/v5.10` and at `/v5.10/`. Its sample data is `asc510.db` and `asc510.prefs`.

- **Find them and Or stay anonymous are the same height.** Widths are unchanged.
  - Once search results show, Find them grows on its own. The anonymous card doesn't stretch empty.
- **More Fields and Search share one line** at the bottom of Find them.
  - The extra fields open above that line, and focus goes to the first one (MCI ID).
- **Two hint lines removed:**
  - "Optional. Kept with this contact, and moves to their record if they’re identified." (Contact info and demographics). When something's on file, the "On file from …" line still shows.
  - "Each need is finished on its card: …" (Needs and the help given).

## v5.9: Call Notes in the panel

v5.9 is kept on `archive/v5.9` and at `/v5.9/`. Its sample data is `asc59.db` and `asc59.prefs`.

**"What's going on" is now Call Notes, at the top of the right panel** (Visit Notes for in-person contacts).
- It's on screen on every step, Intake and Wrap Up. The Intake form loses the section.
- It saves with the contact as you type. It's the same field as before (`intake.story`), so nothing needs moving.
- **Add Time** starts a new line with the time ("12:38 PM — "), for a rough timeline of the call.
- **Alt+J** goes to the notes. On a folded panel it opens the panel first. The folded panel also has a Call notes button.
- At phone width, a pinned Call Notes button brings the notes back.
- Notes are taken while the contact is open, or while a closed one is being corrected. On a closed contact they're in its summary case note.
- **The summary case note** now has "Notes from the call:" (or "visit") followed by the notes as typed. This replaces "In their words:". The record, the preview and the change log use the new name.

**No AI.** `docs/automation-rules.md` lists everything the tool does on its own and the rule behind each. None of it uses AI.

## v5.8: A need card reads need, outcome, what you did

v5.8 is kept on `archive/v5.8` and at `/v5.8/`. Its sample data is `asc58.db` and `asc58.prefs`.

- **Each need card on Intake is now in this order:** the need and its urgency, then the outcome, then what you did ("+ Add What You Did" and the help list).
  - The hairline sits under the outcome, before the help.
  - Tab order follows the same order.
- An outcome suggested from the help given still fills in. It now shows above the help it came from.
- The section's line reads: "Each need is finished on its card: how it ended, what you did, and the time it took."

## v5.7: Next steps fold to two, and Find a Provider to look

v5.7 is kept on `archive/v5.7` and at `/v5.7/`. Its sample data is `asc57.db` and `asc57.prefs`.

**Next steps on Home fold to the two most pressing.**
- One button opens them all: "Show All N Next Steps". "Show Fewer" folds them back.
  - The button has `aria-expanded` and `aria-controls`.
  - Group labels stay with the items they head.
- Opening them is remembered, per person, on this device.
- Arriving at next steps on purpose opens them all: `#asc/next`, Alt+U, or a count on Home ("Urgent or overdue", "Due today").
- The old "Show N more coming up" fold inside Coming up is gone. There's one fold now.

**Find a Provider by the Needs heading on Intake** opens the provider directory just to look.
- The search starts near where the person lives, for their needs.
- There's nothing to refer from it: no Refer buttons, and no "isn't listed" name form. Its intro line says how to refer instead: use Find a Provider on what you did for a need.
- Find a Provider on a need's card still refers, as before.

## v5.6: Pending Close-Out as a grid, and Closed is back

v5.6 is kept on `archive/v5.6` and at `/v5.6/`. Its sample data is `asc56.db` and `asc56.prefs`.

**Contacts views:** In Progress, My Clients, Pending Close-Out, Closed, All Contacts.
- **Pending Close-Out is a grid** like the other views. Its sortable columns are Client, Requested, Asked by, Reason (with the note) and Last contact, plus Still open and the actions.
  - Supervisors: Decline and Discharge.
  - Coordinators: Withdraw, on their own requests.
- **No status inside it.** If it's there, it's pending. The Waiting / Decided switch and the "Waiting for a supervisor" label are gone. A decided or withdrawn request leaves the view.
- **Closed is back.** It lists closed contacts, which includes the contacts of a client who has been discharged.
- **The client's ASC tab** shows only their status, Pending Close-Out. The second "Close-out requested" pill is gone.

**A declined close-out tells the coordinator.** There's no Decided list anymore, so declining creates an action item for the coordinator who asked: "Close-out for … declined by …: <reason>", due today. It shows in their Next steps.

**Fix:** the rows-per-page menu's arrow no longer covers its number.

**Tests:** 597 checks on the sample data and 589 against the mock API, all passing. The accessibility audit (`tools/a11y-audit.cjs`) is clean.

## v5.5: Next steps made of action items, and an accessibility pass (branch `archive/v5.5`, at `/v5.5/`)

v5.5 is the live version at the site's root. It includes everything from the v5.3 and v5.4 previews. v5.2 stays on `archive/v5.2` and at `/v5.2/`. Sample data is kept as `asc55.db` and `asc55.prefs`.

**Next steps is built only from things that already exist.**
- **Open needs become action items.** Every need left Still open when a contact closes becomes an action item ("Follow up on open need: Housing") for the coordinator who handled it. It's due the next business day if urgent or crisis, and in 7 business days otherwise. Resolving the need marks it done. Existing open needs got their items once, on upgrade.
- **What's in Next steps:**
  - your action items: reminders, follow-ups, open needs, call-backs
  - referrals waiting for intake (the Referrals page itself stays hidden)
  - updates from the last 7 days: work reassigned to you ("reassigned to you by Priya"), and new case notes others wrote on your starred clients
  - supervisors also see close-outs to review
- **Seeing everything.** **View All Action Items** in Next steps opens the Action Items page, which has every action item, including the open-need follow-ups.
- **Home:** the line under Next steps is gone, and so is Recent Action Items, since it repeated Next steps.

**Contacts.** The Event ID has room for its column. Contacts in the list show "1 interaction" with no minutes.

**No call lengths.** Durations are gone from the contact list, the closed screen, the preview, folded needs, the full record, History and the summary note. Nothing measures a call's length yet. The time ranges a coordinator picks for each piece of help stay, because the state's units come from them.

**Screening asks the concern first, every time.**
- Physical health asks like mental health: "Any physical health concerns?" Yes / No / Skip. Old answers convert: "Yes, OK" becomes No, and "Concern" becomes Yes.
- Housing: No housing / At risk of losing it / Yes, stable / Skip.
- Food: No / Sometimes / Yes / Skip.

**Intake.**
- Contact info and demographics sit right under who the client is.
- Removed three lines: "Use any of these; more narrows it.", "Give information and resources. Nothing identifies them." and "Fills in once you add what you did, or choose one."

**Advanced search.**
- **Search for Client** has **Advanced Search**: date of birth, street address, city, ZIP, and ASC event ID or Call Log ID. The Call Log ID finds every client a Call Log ID was typed on.
- **Find them** on Intake has **More Fields**: MCI ID, SSN last 4, ZIP and street.

**Accessibility (WCAG 2.2 AA).** The audit is in `docs/accessibility-audit.md`; the scripts that ran it are `tools/a11y-audit.cjs` and `tools/a11y-manual.cjs`. All 11 findings are fixed:
- Windows contrast themes: selected and current states, buttons and cards keep visible edges.
- Field borders are 3:1 or more on every surface, and the token build checks it.
- Status menus and the empty Call Log ID field have 3:1 edges.
- Toasts wait while hovered or focused. Undo lasts 10 seconds, and **Alt+Z** presses it.
- A preview that's still loading takes focus.
- Date fields show focus.
- Checkboxes have 24px targets.
- Tags are cased in the text, so "ASC" stays ASC.
- Truncated dates wrap.
- "More Fields" no longer points at a missing section.

**Tests:** 594 checks on the sample data and 588 against the mock API, all passing.

## v5.4: a design system, and Home as the day's start (preview at `/v5.4/`)

v5.4 keeps its sample data apart from v5.3 and v5.2 (`asc54.db`, `asc54.prefs`).

**Home is where the day starts, and it differs by role.**
- **Greeting:** "Good afternoon, Logan" (no emoji), with the date and what's due.
- **Four counts.** Each one leads somewhere and takes its tone when above zero.
  - Coordinators: urgent or overdue, due today, your contacts in progress, your close-outs pending.
  - Supervisors: close-outs to review, team contacts in progress, team items overdue, your own urgent and due.
- **Next steps** come next. This was the Next Up page: urgent needs, overdue, due today, close-outs to review, then what's coming up (the first three, with Show more). Supervisors can still view any coordinator's next steps.
- **Next Up is no longer in the sidebar or the left rail.** `#asc/next`, Alt+U and Back to Next Steps all open Home at next steps.

**A design system in code.** `tokens/` holds the ACDHS tokens in the W3C format, in three layers: primitive, semantic and component.
- **Colors and checks:** status colors are defined in OKLCH. `tools/build-tokens.mjs` turns the tokens into `tokens.css` and fails the build if a status tone misses contrast.
- **Status tones:** five (success, warn, danger, info, neutral), each a tint, a border, a dot and dark text. Every status pill, flag, urgency badge, notice, progress chip and count uses them.
- **Corners and shadows:** 6px for controls, 10px for cards, pills for status only; one hairline, one soft shadow.
- **High contrast:** the app follows the device when it asks for more contrast.
- **Dark mode:** defined in the tokens for Figma and later use. The app doesn't switch to it yet.
- **Patterns:** `docs/design-system.md` documents the tokens, rules and patterns.

**Dated details fixed.**
- **Event IDs:** Noto Sans with even-width digits, not a typewriter font.
- **CoLab tags:** quiet and in sentence case ("Personal", not a solid PERSONAL block).
- **Names in lists:** no longer underlined.
- **"View All" links:** in-app links get an arrow (→), not the "opens elsewhere" icon.
- **Selects:** the same look in every browser, with our own chevron.
- **Item status:** a tinted pill instead of a select with a colored edge.
- **Next steps:** rows split by lines, not a box per item.
- **Success color:** a deep green on a pale tint instead of the bright mint.

**Preview before you open.** Row actions in Contacts and on starred clients start with **Preview**: a side sheet you can open without leaving the list.
- **A client:** status and why, flags, what's still open, recent contacts. With Call, In Person and Open Profile.
- **A contact:** status, who and when, needs with outcomes and the help given, and their own words. With Open Contact and Client Profile.

**Small moments.**
- **Closing a contact:** the check settles in (none with reduced motion).
- **Next steps empty state:** says "You're all caught up".

**Tests:** 577 checks on the sample data and 571 against the mock API, all passing. They include a token check: `tokens.css` is up to date and every tone passes contrast. The test that loads old saved data now opens Home first, since Home's reads save the data.

## v5.3: lighter and quicker (preview at `/v5.3/`)

Same content and flow as v5.2, with less on the screen around it. v5.3 keeps its sample data apart from v5.2 (`asc53.db`, `asc53.prefs`).

**Lighter, with more air.** The text was already small (13–14px); what made it feel zoomed in was the chrome around it.
- **Font:** Noto Sans, the design system's font, instead of Roboto.
- **Controls:** buttons, inputs, selects and sidebar links are 32px tall instead of 40px. Touch screens keep 40px.
- **Weight:** medium and semibold instead of bold everywhere.
- **Headings:** page titles are 22px, card titles 15px.
- **Buttons:** secondary buttons are quiet: a light border, not a blue one. There is one filled button per area.
- **Selected states:** a selected tab, toggle or answer is a raised white segment, or a light tint with a dark border, instead of a solid navy block.
- **Status pills:** a pale tint with dark text and a dot.
- **Sidebar and frame:** the sidebar sits on the page instead of a tinted block. The contact and client pages lose their tinted frame too.
- **Spacing:** more space between sections, a little less inside cards and table rows. Need cards are rows split by lines, not boxes inside a box.
- Click targets stay at least 24px (WCAG 2.2), and muted text keeps 4.5:1 contrast.

**Need cards fold when they're done.** A need with an outcome, and time on every piece of help, folds to one line once you move on: its name, urgency, outcome, what was done and the minutes. **Edit** opens it. It stays open while you work in it. Wrap Up's **Change** opens the need it names. A card folds only after your click lands, so the page never shifts under the pointer.

**Row actions on hover and focus.**
- **Contacts:** Open (or Continue) and Call.
- **Starred clients**, on Home and on Starred Clients: Call and In Person.
- They appear when you hover a row or tab into it, and always show on touch screens.

**Keyboard shortcuts.** All use Alt (Option on a Mac), so typing never sets one off.

| Shortcut | What it does |
| --- | --- |
| Alt+N | New Phone Call |
| Alt+P | New In-Person |
| Alt+K | Search for a client |
| Alt+U | Next Up |
| Alt+C | Contacts |
| Alt+1 / Alt+2 | Intake / Wrap Up on a contact |
| Alt+L | The Call Log ID |
| Alt+/ | The list of shortcuts |

The search box shows its shortcut. The buttons name theirs on hover and to screen readers (`aria-keyshortcuts`).

**Smaller touches.**
- **Loading:** grey placeholder lines instead of "Loading…".
- **Saving:** a quiet "Saving… / Saved ✓" under the contact's name.
- **Reset sample data:** resets at once, with Undo, instead of asking first. Deletes already had Undo.
- **Motion:** short (140ms) transitions on hover and selection, and none for anyone who has asked their device for reduced motion.

**Tests:** 566 checks on the sample data and 560 against the mock API. A timing flake in the reminder test (an action made in the same millisecond a contact started) is fixed.

## v5.2: one header, close-outs in Contacts, close anyway (branch `archive/v5.2`, at `/v5.2/`)

**One header row on every main page.** The title is on the left. Search for Client, New In-Person and New Phone Call sit together on the right, in line with it. On a narrow window they drop under the title. The Provider Directory's Add Provider moved into its list's header.

**Contacts has four views: In Progress, My Clients, Pending Close-Out and All Contacts.**
- Mine is now **My Clients**.
- **Close-Outs is no longer its own page.** It's the Pending Close-Out view, with its count on the view and on Contacts in the sidebar. Old links (`#asc/closeouts`, `#asc/mine`, `#asc/closed`) still work.
- Closed isn't a view any more. A new **Status** filter finds closed contacts, and **Closed incomplete** ones.
- **Pending Close-Out is a client status.** From the moment a coordinator asks for a close-out until a supervisor decides or it's withdrawn, the client shows as Pending Close-Out everywhere their status shows.

**Close Contact is never blocked.** Wrap Up still lists what's missing: the Call Log ID, needs, outcomes. A line above Close Contact says it can close anyway. A contact closed that way:
- has needs with no outcome kept open
- shows **Closed incomplete** and what's missing, on its closed screen and in Contacts
- loses each item from that list as it's fixed, for example a Call Log ID added after closing

The Call Dropped and Urgent Routing dialogs still ask for the Call Log ID.

**Intake:** adding a need is a shaded area of its own, set apart from the need cards above it.

**Supervisors:**
- **State Reporting is hidden.** The page and its data are kept; `STATE_REPORTING` in `src/router.jsx` brings it back.
- Close-out requests are in **Contacts → Pending Close-Out**, with Discharge and Decline.
- They're also tasks in **Next Up**, under "Close-outs to review", after what's due today. Review and Decline open the decision.

**Tests:** 546 checks on the sample data and 541 against the mock API, all passing. State Reporting's screen checks run again with `STATE_REPORTING=1` once it's back.

## v5.1: one smooth pass (branch `archive/v5.1`)

From a review of every scenario in v5.0: too much to remember, and too much jumping between sections and tabs. v5.1 keeps its sample data apart from v5.0 (`asc51.db`, `asc51.prefs`).

**A need is finished where it's worked on.** Each need card on Intake now holds:
- what you gave or did
- who they were referred to
- notes and reminders
- the time it took: a range to tap
- type, how and place, filled in from what was given and folded into one line with Change
- the outcome, filled in from the help

Wrap Up no longer asks for anything per need.

**Wrap Up is a review.** It has:
- permission to follow up, first, above the review
- each need with its outcome and help
- Change, which goes back to that need
- the checks
- what's sent to the state
- a preview of the summary note
- Close

The closed screen adds **Back to Next Up**.

**A pinned progress bar** replaces the section links at the top of Intake.
- It shows what's done and what's left: Call Log ID, safety, caller, client, needs, time, outcomes, consent.
- Each item jumps to its place, and the bar ends with Wrap Up.
- The "don't share client information" reminder is pinned with it, so it stays in view.
- Intake is marked done once every need has its help, time and outcome.

**It asks only what's missing.**
- **Consent to share** is kept on the client's record. It's asked once, shown as "On file since…", and can be withdrawn.
- **Screening** is one line ("Screened 11/06 on EV-…: Housing insecurity") when they were screened in the last 90 days. It's also one line on an outreach call. **Screen Again** brings the questions back.
- **How they found us** is only asked on a client's first contact.
- **Contact info on file** is one line with **Update**. Preferred language and interpreter stay visible.

**The client goes in the panel beside the form.** Once the client is found, Intake shows them in one line: name (opens their profile in a new tab), status and flags. Their full summary moves to the top of the right-hand panel, above case notes and action items. That summary has their status and why, flags, earlier events and what's still open. Nothing is shown twice.

**Needs still open from earlier** are offered where needs are added: **Add to This Call** for each, or **Continue Where We Left Off** for all.

**Fewer interruptions.**
- The Call Log ID is typed in the contact's header, not a form section.
- Tying an earlier call no longer pops its history open; it's in the panel and under History.
- Find a Provider opens as a sheet beside the form.
- In person, the at-the-desk steps come first: where, ID check, consent signature, documents.

**No stray events.** A contact left untouched (nothing entered) is removed when you leave it, instead of sitting "In progress".

**Callbacks join the call that dropped.** Calling back from a dropped call's reminder ties the new contact to the dropped one.

**Less on the screen.**
- The "On call / Started" timer in the contact's top bar is gone. Its type (Phone call, Outreach call, In person) and **Change** moved into the contact's header.
- Home's starred clients are a compact table, 4 to a page with Previous and Next in its header, so Starred Clients, Recent Action Items and Recent Case Notes all show without scrolling on a laptop screen.

**Tests:** 537 checks on the sample data and 532 against the mock API, all passing.

## v5.0: ASC on its own

The first version in its own repository (`rrybalov/asc`). v4.7 stays as it was at rrybalov.github.io/dhs-asc/, on the branch `freeze/v4.7-final`. v5 keeps its sample data in the browser under its own name (`asc.db`, `asc.prefs`), so the two demos never overwrite each other.

**One app, ASC.**
- The brand is ASC. Home is the default page. The other CoLabs (IPV and the rest) are hidden: no CoLab picker, their pages go Home, and items filed under them aren't listed. Their data is kept, and `OTHER_COLABS` in `src/router.jsx` brings them back.
- One sidebar: Home, Next Up, Contacts, Action Items, Case Notes, Starred Clients, then Close-Outs. Supervisors also get Team, State Reporting and Provider Directory.
- Referrals from other programs are hidden for the MVP (`REFERRALS` in `src/router.jsx`). Their link opens Next Up, and Next Up leaves them out.
- **New In-Person** and **New Phone Call** are at the top of every page. On a client's profile they start with that client, whether or not they're in ASC yet. If you have a contact in progress, a link back to it sits beside them. The full-screen pages' left rail matches the sidebar.

**Statuses.**
- A client's ASC status:
  - **Unconfirmed** until they opt in to ASC enrollment.
  - **Enrolled (Active)** with a contact in the last 90 days or anything still open (open action items, needs left open, a contact in progress).
  - **Enrolled (Inactive)** otherwise, or when a coordinator sets them Inactive by hand with a reason. Open items then don't keep them Active. A new contact puts the status back on its own rules.
  - **Discharged**, set by a supervisor (Close-Outs).
- Each status says why. It shows on their profile header, their ASC tab (with Record Opt-In, Set Inactive, Back to Automatic and Record Opt-Out), search results, the client summary and Home.
- An event's status: **In progress**; **Open tasks** (closed with an action item from it or a need left open); **Complete**; **Abandoned** (ended early). It moves from Open tasks to Complete on its own. It shows on Contacts, the contact's header, the client summary and Home.

**Home.** Starred clients are a table: client, ASC status, last contacted (date, how long ago, by whom), last event ID (opens it) with its status, and flags. Flags are:
- an urgent need open
- a safety concern
- overdue tasks
- open needs
- no consent on file
- risk flags on their record
- screening concerns

The sample data stars Zoe Tran, Rosa Graham, Amara Hayes and Kevin Coleman so the statuses show side by side. Kevin is Unconfirmed.

**The contact: two tabs, Intake and Wrap Up** (were four). Old links to Identify or Interactions open Intake.
- **Intake**, with links to each section at the top. In order:
  - Call Log ID
  - safety
  - who's calling
  - who the client is
  - what's going on
  - screening
  - needs and the help given
  - coverage
  - how they found us
  - contact info and demographics
  - consent and enrollment
- **Call Log ID.** Every phone call, in or out, carries the ID from the phone system. It starts blank, is typed in, and is needed to close, including a dropped call or an urgent transfer. A closed call that has none can still get one. A visit's ID is still made automatically; switching a contact between phone and in person switches the ID too.
- **One search finds them.** First name, last name, date of birth, and a phone number or event ID. It searches MCI and earlier calls that never got a record (by the name or callback number they gave), so picking up where you left off is one search. Results show each person's ASC status.
  - Someone already in ASC goes straight on the contact.
  - Someone new to ASC gets a look at their details first (**Yes, It's Them**).
  - An earlier call can be tied to this one (**Tie to This Call**), which opens their history.
  - Stay anonymous, save a name only and register a new client are all here.
  - Returning Caller and the Identify step are gone.
- **Client summary**, once they're on the contact:
  - their name opens their profile in a new tab
  - their status and why
  - flags
  - their last three events, each ID opening in a new tab, with its status, outcomes and referrals
  - what's still open, with statuses
  - **Continue Where We Left Off** brings needs still open from earlier events into this call in one click
- **"Don't share client information with this caller."** A standing reminder when someone other than the client is calling. It sits with Who's calling, then beside the client summary once the client is found. Confirming the guardian on file lifts it.
- **Needs and the help given.** Each need is a card. Under it go what you gave or did, who they were referred to (Find a Provider), notes and reminders. No state fields here.
- **Preferred language and interpreter** are always shown with contact info. The rest of the demographics stay behind the toggle. More languages are listed.
- **Consent and enrollment**: consent to share information, as before, and whether the client opted in to ASC. Opting in on this call can be unchecked during it.
- **Wrap Up**:
  - **Log it for the state**: type, how, place and time for each piece of help, with type and how filled in from what was given
  - outcomes
  - follow-up
  - on-site steps, in person
  - before you close, each check with a way to it
- **No timer.** The top bar shows when the contact started; the closed screen shows start, end and length. The check of documented time against call length is gone.
- **Call Dropped** (Ended Early, in person) is in the top bar the whole time.
  - It asks how it ended, takes a note, and needs the Call Log ID.
  - When there's a number, it offers a callback reminder for today, checked by default.
  - It closes the contact as Abandoned. Needs without an outcome stay open.
  - The summary note says how it ended.

**Provider Directory** (supervisors). The directory coordinators search, now editable in ASC:
- Search and filter providers.
- Edit a provider's details, phones, how to refer, limitations, ages and funding.
- Add, change and remove sites. Add and remove services, with the sites and ages for each.
- Add new providers.
- Mark a provider inactive, which hides it from Find a Provider; it's never deleted.
- Every save is a version with who, when and why. The published version is kept as version 0. Any version can be compared with the one before it and restored; restoring saves a new version.
- Edits show in Find a Provider right away. Past referrals keep the snapshot taken at the time.

**Tests:** 520 checks on the sample data and 515 against the mock API, all passing (IPV's checks are skipped while it's hidden).

## v4.7: Outreach, statuses, referrals, minute ranges and consent

From the team's review of v4.6.

**Calls we make, not just calls we get.**
- Contacts have a direction: *They reached us* or *We reached out*.
- An action item, a referral or an open need can be called from wherever it shows: Next Up, Referrals, the client's ASC tab, and the history list. The client's ASC tab also has an **Outreach Call** button for a check-in.
- The call dialog shows the number and earlier attempts. Then:
  - **They Answered: Start Contact** opens an outreach contact about the item. Intake says what the call is about, asks "Who you're talking to" and skips "How they found us". The client is already linked, so Identify is skipped (a referral's person who isn't enrolled still goes through Identify).
  - **No Answer: Log Attempt** logs the call on the item: no answer, voicemail, message with someone, wrong number, disconnected, text or email, with a note. No contact or event ID is created. An unanswered check-in becomes an action item due today, so the retry shows in Next Up.
- Closing an outreach contact about an action item marks the item done.
- Unable to reach is the coordinator's call: it's a status they set, not a count of attempts.

**Next Up** (first in the ASC sidebar). One list per coordinator, most pressing first:
1. urgent or crisis needs still open
2. overdue items
3. due today
4. new referrals (theirs or unassigned)
5. the rest by due date

Within each group, people with more missed calls come later. Each row says why it's there and has Call and, for action items, a status. Supervisors can pick another coordinator.

**Statuses on action items:** Open, In progress, Waiting on them, Done, Unable to reach, Can't complete. The last three close the item, so it counts as done everywhere else in CoLab.
- In each interaction's reminders (the interaction panel), statuses change right there.
- Also on Next Up, the Intake history summary, and the client's open items, which replace Mark Done.

**Needs left open can be resolved later.** A need closed as *Still open* has **Mark Resolved** on the client's ASC tab and in the history. The resolution is recorded beside the need, and the outcome the contact closed with stays as it was.

**Referrals from other programs** (ASC → Referrals).
- Seven fictional referrals from CYF, HMIS, the jail and a hospital. **Simulate a Referral** shows one arriving, as an import from another system would.
- Views: New, Contacted, Enrolled, Declined or Unreachable, All. Each row has the person, the reason, who referred them, attempts, a coordinator and a status.
- Statuses: New → Contacted (once a call connects) → Enrolled (once the person is on an ASC record), or Declined or Unable to reach, set by hand. Each change is logged on the referral.

**Intake.**
- **Caller:** a caller who isn't the client gets first name, last name, relationship or agency, and callback number as separate fields, so they copy into another record cleanly. A notes line stays.
- **Name-only and anonymous contacts** have first and last name fields too.
- **Consent to share information:** a checkbox for the caller's or client's consent to share the client's information with the providers ASC refers them to, with who gave it and when. Without it:
  - Find a Provider says not to share their details.
  - Wrap Up flags it, more strongly if a referral was made.
- **Earlier with ASC:** once the client is on the contact, Intake shows their enrollment, their last three contacts (needs, outcomes, where they were referred) and what's still open, with statuses and Mark Resolved.

**Interaction time as a range:** Under 15 min, 15–30 min or 30–45 min, or Custom for exact minutes. Units are 15-minute increments, so the ranges are 1, 2 and 3 units, and custom minutes round up (50 minutes is 4 units). This replaces the earlier rounding to the nearest unit. A range counts at its low end when checking documented time against the length of the call.

**Accessibility.**
- Radio buttons sit in full-width label rows, which are the click target.
- View tabs wrap at phone width.

**Data.** Contacts gain `direction`, `purpose`, intake caller fields and consent, `anon.last`, `unverifiedFirst`/`unverifiedLast`, and `range` on interactions. Needs gain resolution fields. Action items gain `status` and `attempts`. New: ASC referrals, Next Up, attempts, resolving a need. Stored data is upgraded once (`ascModel` 6). See docs/API.md.

## v4.6: Intake asks who the client is; interactions start ready to fill in

**Intake.**
- **Caller details:** a text box appears under whichever caller answer is chosen, labeled for it. For example, "Their name, agency and callback number" for a provider. It replaces "Other: who is calling?" and the separate caller's name.
- **Who the client is:** instead of the caller's name, intake asks for the client's first name, last name and date of birth, as the caller gives them. Search MCI runs from there.
  - Picking a match puts the contact on their record and enrolls them in ASC straight away.
  - The old "Look Up Caller" button is now "Returning Caller", for reference numbers only.
- **How to reach them:** street, city, state, ZIP, phone and email.
  - For a known client, the fields start with what's on file (the latest ASC-reported info, else their address, phone and email).
  - Changing anything saves a new address record on their record, sourced to OBH / DCS - Administrative Service Coordination (code ASC). Earlier ASC-reported records are ended. "Use What's on File" undoes the change.
  - For someone anonymous, the fields start blank and stay with the contact. If they're found later, the info goes on their record.
- **Demographics:** date of birth, gender, legal sex, race, ethnicity, language, marital status and living arrangement, behind Show Demographics. They're kept with the contact and don't change MCI.
- **Ages:** a separate group for transition-age youth, 18–25. The groups don't overlap: 0–17, 18–25, 26–59, 60+.
  - A date of birth (typed in, or on file) picks the group.
  - Stored "Adult, 18–59" answers are upgraded by date of birth, else to 26–59.
  - Find a Provider searches for transition-age youth.
- **How they found us:** a text box appears under whichever answer is chosen. For example, "Which school?".

**No Identify step when the person is already known.** A contact started from a client's record, or one where the client was found during intake, goes Intake → Interactions → Wrap Up. Earlier anonymous contacts that may be theirs are offered on Intake instead. Old links to Identify go to Interactions.

**Interactions.**
- **No empty state:** the step opens with a blank interaction to fill in. A blank card isn't saved until something is typed or picked.
- **Add Interaction:** the button sits by the Service interactions heading and opens another blank card. It replaces the "Add an interaction" box.
- **Common resources:** they're picked from the Resource field and fill in their type and how, as before.
- **Order:** service interactions now come before Follow-up and the on-site steps.

**Find a Provider sorts by distance.**
- A ZIP, town or Pittsburgh neighborhood sorts every match by distance from it, instead of filtering. Each site shows "About N mi".
- The search starts from the person's ZIP when intake has one.
- Distances are straight-line, from ZIP centroids in `data/zip-centroids.json`. That's 2,213 Pennsylvania ZIPs plus every directory ZIP, from the BSD-licensed `zipcodes` package data.
- Other text still filters by address.

**Wrap Up fills in outcomes.**
- Each need's outcome is filled in from its interactions, with the reason shown:
  - Warm transfer or walked over: Connected.
  - Transferred: Handed off.
  - A referral or number given: Info given.
  - A reminder still open on one of its interactions: Still open.
- It follows the interactions until the coordinator picks an outcome themselves. A cleared choice stays cleared.
- The log marks outcomes filled in this way.

**Data.** Contacts gain `reach`, `demo`, `known` (read-only) and `identifiedIn`. Intake swaps `callerOther`, `callerName` and `foundOther` for `callerDetail`, `clientFirst`, `clientLast` and `foundDetail`. Needs gain `outcomeAuto`. Stored data is upgraded once (`ascModel` 5). See docs/API.md.

## v4.5: Find a Provider

**Find a Provider.** The Interactions step can now search the behavioral health provider directory (`data/bh-providers.json`), so coordinators refer people to a specific program instead of searching the web.
- **Two ways in:** the Find a Provider button above "Add an interaction", or the button on any interaction card.
- **Starting filters:** the search starts from the need and the age given at intake. For example, "Substance use treatment" for an adult starts on drug and alcohol assessments for adults.
- **Filters:** type of care (grouped: crisis, mental health, drug and alcohol, recovery support, family support, housing), age, who the program serves (pregnant people, LGBTQ+, veterans and others), town or ZIP, name or keyword, and "Only sites in Allegheny County".
- **Results:** each provider shows its matching sites with address, phone (with a copy button), the matching services and their ages.
  - Limits such as "Veterans only" or "Referral only" are listed.
  - Each provider is marked as checked with the provider or taken from the county's February 2025 booklet.
  - Services with no confirmed site are grouped under "Site not confirmed".
- **Help on screen:** crisis lines are always at the top. If the person has Medical Assistance, a note says to check Community Care's network. Needs the directory doesn't cover (food, rides, coverage) say where to go instead.
- **Refer Here:** from the top button, this starts a new interaction with the referral filled in. From a card, it sets that interaction's referral. Someone not in the directory can be named instead.

**Referred to.** Every interaction has an optional "Referred to" field.
- It holds a snapshot from the directory (provider, site, phone and address), or any name typed in.
- It's in the contact log ("Referred to …"), the automatic summary case note, and the History table.

**Data.** Interactions gain `referral` (see docs/API.md). The directory is a static file next to the app; the API serves it at `GET /asc/provider-directory`.

## v4.4: IPV High Risk Team Review, and CoLab tool sidebars

**IPV High Risk Team Review.** Choosing IPV CoLab in the menu opens IPV's own tool, built from the live IPV design:
- A status bar across the top: All Referrals, Intake (the default), For Review, Reviewed. Each view has its own address (`#ipv/intake`, `#ipv/review`, …), with a count.
- One grid per view: client and date of birth, OTN and SID, arrest date and agency, filing and effective dates (Intake and For Review) or effective date and last activity (All and Reviewed), risk type and status.
- Search by name, OTN, SID or MCI ID. Filter by Pittsburgh Police or other police departments. Sort by name or date.
- Each row's status is a menu: move a referral between Intake, For Review and Reviewed. Undo is offered.
- Select rows to move them together or download them. The download icon exports the selected rows, or the whole view, as CSV.
- At laptop widths the middle columns scroll while the client and status stay in view.

**Referral profile** (`#ipv/referral/<id>`): breadcrumb back to the view you came from, the status menu, MCI ID, SID and DOC #, then four collapsible sections:
- Referral Overview: Personal Information, or Client Activity (every status change, with who and when).
- Action Items and Case Notes, filed under IPV.
- Case Information: the arrest behind the referral and their other cases.

**Sidebar.** Choosing a CoLab switches the sidebar to that CoLab's own pages, as IPV does in the live tool. The CoLab menu moved to the top.
- IPV: Referrals (with its four views) and Reports. On a referral, Referral Profile lists the sections and follows the scroll.
- ASC: Contacts (In Progress, Mine, Closed, All Contacts), Close-Outs with a waiting count, and for supervisors Team and State Reporting. These replace the tabs on the ASC pages.
- All CoLabs and the other CoLabs keep CoLab Home, Action Items, Case Notes and Starred Clients.

**ASC Contacts.** The views are a status bar like IPV's, each with an address (`#asc/in-progress`, `#asc/all`, …). New In-Person Contact and New Phone Contact moved into the page header.

**Sample data.** One IPV referral for each IPV CoLab client, from their most recent domestic violence arrest when they have one; the rest were entered by DHS. All fictional.

## v4.3: Supervisor tools and close-outs

**ASC pages.** The ASC home has tabs: Contacts, Close-Outs, and, for supervisors, Team and State Reporting (`#asc/closeouts`, `#asc/team`, `#asc/reporting`). Close-Outs shows how many requests are waiting.

**Close-outs (coordinators).** Request Close-Out on a client's ASC tab asks a supervisor to discharge them:
- It needs a reason (needs met, connected to ongoing services, declined, unable to reach, moved, other) and takes a note.
- The dialog lists what's still open for the client first.
- The request waits; nothing changes until a supervisor decides. The person who asked can withdraw it.

**Discharge (supervisors).** From the Close-Outs queue, a supervisor discharges or declines (declining needs a note for the coordinator). Supervisors can also discharge directly from a client's ASC tab. Discharge:
- Ends the ASC enrollment and removes ASC from the client's CoLabs.
- Removes 7-day and 90-day follow-ups that haven't happened. Other action items stay.
- Writes an ASC case note and ends the ASC row on the Services tab.
- Can't happen while a contact is in progress.

The ASC tab stays on a discharged client's profile with the discharge details, and a new contact started there re-enrolls them.

**Reassignment (supervisors).** Team lists each person's contacts in progress and open ASC action items (overdue ones marked). Select some or all and reassign them to someone else. Each moved contact logs "Reassigned from … to …".

**State reporting (supervisors).** Pick a month to see every service line that would go to the state: one line per interaction on a closed contact with a verified client, with MCI ID, date, procedure code, units, place and coordinator.
- Lines that would be rejected are flagged: no interactions, missing minutes or place, no state service code, or the client's date of birth or gender missing.
- Contacts in progress, anonymous and name-only contacts are counted but not sent.
- Download CSV, then Mark as Submitted, which is blocked while any line has a problem.
- If a submitted month's contacts are corrected later, the page says which ones and asks for a resubmission.
- The prototype doesn't send anything to the state itself.

**Sample data.** One close-out request waits for a supervisor, and one October contact uses an interaction type with no state code yet, so the report has a problem to review.

**Fixed.** Overview lists both ASC enrollments when someone has been discharged and re-enrolled.

## v4.2: CoLab navigation, contact records, flags and follow-through

**Navigation.** The CoLab menu in the sidebar now takes you to that CoLab's home page instead of filtering every page:
- ASC opens ASC Contacts.
- The other CoLabs open their own home: starred clients, action items and case notes for that CoLab only.
- All CoLabs opens CoLab Home.

The "Showing … only" banner and the separate ASC Contacts link are gone. Action Items and Case Notes (no longer "My …") filter by CoLab on the page, like Starred Clients.

**ASC Contacts:**
- Contact type and coordinator are their own columns, and both can be sorted and filtered, alongside a search.
- New Phone Contact is the top-right button.

**Contact record.** Each contact in History has **Show Full Record**: every answer the coordinator filled in, the screening, needs and outcomes, follow-up, on-site steps, urgent routing, and a step-by-step log of what happened with times.
- The server writes the log as changes are saved.
- Typing in one field is one line.
- Corrections are marked.
- Older contacts get a log built from their answers.

The screening that sat at the top of the ASC tab now lives here.

**Flags.** A new Flags card sits left of Enrollment on the ASC tab: housing insecurity, food access, substance use, mental and physical health, and safety, from the person's latest self-reported answers. Earlier concerns are listed separately.

**Services tab.** Enrollment in ASC adds Administrative Service Coordination to the client's Services tab, with one instance per contact.

**Follow-through:**
- A contact that closes with open action items gives the coordinator a reminder, due in 3 business days.
- "Still open from earlier contacts" can now be acted on:
  - **Add to This Contact** for an open need, during a contact.
  - **Mark Done** for an action item.
  - **View EV-…** to open the contact it came from.

**Tests:** 711 checks across both data sources. The WCAG 2.2 AA audit script finds nothing, now including the new pages and states.

## v4.1: Simpler ASC, and supervisor corrections

**Simpler.** Every screen lost what it didn't need:
- **Header:** Event ID, Call Log ID and MCI ID only, and one tag. Saving is silent; only a failure shows. Each step's title is in the tab only. Most gray hint text is gone. Placeholders like "[code TBD]" stay in the data but aren't shown. **History** shows only when there's history.
- **Intake:**
  - One **Look Up Caller** button takes a reference number or a name and date of birth.
  - Phone or in person is set when the contact starts; **Change** on the timer fixes a mistake.
  - Safety is **No / Yes**.
  - Reason for calling is gone.
  - Screening answers are Yes / No / **Skip**, and a concern adds its need straight away, with Undo.
  - A chosen client shows as one line.
  - The "Still to ask" footer is gone.
- **Identify:**
  - The script box is gone.
  - Search is one form, with ZIP and SSN as optional fields.
  - No match offers **Search Last Name Only**, **Save Name Only** or **Register New Client**.
  - **Stay Anonymous**.
  - "Not the right person" is on Identify only.
- **Interactions:**
  - The needs row and screening grid are gone.
  - Add an interaction from one box, which suggests common resources.
  - Units show beside Minutes, and "Type" is the label.
  - A card only flags what's missing.
  - The minutes warning waits for Wrap Up.
- **Wrap Up:**
  - "Pick an outcome for each need."
  - Shorter outcomes: Still open, Info given, Connected, Handed off, Sent to crisis, Couldn't help, Declined.
  - One **Before you close** list with **Go to Step**.
  - **Show What's Sent** for the state table.
  - The closed screen is two lines and **Start Next Contact**.
- **Elsewhere:**
  - ASC Contacts dropped its intro.
  - The client ASC tab dropped the duplicate Open needs card.
  - The side panel dropped its labels.
  - Shorter buttons: Attach and View, Enroll, Close as Transfer, Cancel, Search Again, Get Signature, View History.

**Supervisor corrections.** An ASC supervisor can choose **Edit Closed Contact**, give a reason, and change any step's answers. Who the contact is can't change. **Save Corrections** checks every need still has an outcome. It then logs who changed what and why on the contact, and adds a correction note with the updated summary to the record. Coordinators see the contact locked. Prototype only: **Demo: sign in as** in the sidebar switches between Logan Bialik (coordinator) and Priya Natarajan (supervisor).

**Data:** saved v4.0 contacts upgrade in place: old outcome names, safety and screening answers, and staff roles.

**Tests:** 673 checks across both data sources, including corrections, the upgrade, and the new screens. The WCAG 2.2 AA audit script finds nothing.

## v4.0.2: Automatic contact summary

- **Closing a contact saves a summary as a case note.** It covers who called, the reason, their words, screening, each need and its outcome, each interaction, follow-up dates, on-site steps and the IDs. It goes on the client's record (tagged ASC), or stays on the contact while the person is anonymous and moves to their record when they identify. Urgent transfers get one too. It's a normal note, so it can be edited.
- Wrap Up's first section is now **Finish documenting today's conversation**.
- Tests: 607 checks across both data sources.

## v4.0.1: ASC QA fixes

A full QA pass on v4.0: a walk-through of the live site in Chrome at laptop size, failure and edge cases in the test browser, and a code review. Fixes:

- **Nothing typed is lost when a save fails.** If the connection drops or the server errors, the text stays on screen, the header says "Not saved yet. Your changes are still here." with **Try Again**, and the next save sends it. A change the server refuses is rolled back and says so.
- **Closed contacts are read-only.** Intake, Identify and Interactions show their answers locked, with a note; case notes and action items can still be added. The server refuses changes to a closed contact's answers too.
- **Minutes check.** Interactions and Wrap Up warn when more minutes are documented than the contact lasted (a 300 for 30), without blocking. The server caps one interaction at 600 minutes and trims text fields.
- **Focus:** Returning Caller and They Gave Their Name focus their first field when opened and give focus back to their button on Cancel; choosing a match moves focus to the match card; Add to This Contact no longer pulls focus out from behind the history dialog.
- **The app no longer jumps when focus moves** (all of CoLab). Screen-reader-only text inside a scrolling area was measured against the page, so focusing some controls scrolled the whole app shell out of view. Each scrolling area now contains its own.
- **Laptop widths:** the ASC Contacts list fits without scrolling sideways (contact type and coordinator now sit under the person), and every client profile tab, ASC included, fits beside the panel.
- **Tests:** 597 browser checks across both data sources, up from 573, with a check for each fix.

## v4.0: ASC, inside CoLab

Version 2 of the ASC intake design, built into CoLab with its components, type and frame. Version 1, the clickable prototype, is saved on the ASC design canvas.

- **ASC is a CoLab.** Choose ASC under All CoLabs: Home gets an ASC card with New Phone Contact and New In-Person Contact, and the sidebar links to **ASC Contacts** (`#asc`), a list of every contact with In progress, Mine, Closed and All filters.
- **A contact** (`#asc/contact/<id>/<step>`) uses the client profile's frame: top bar with the running call or visit, Previous Interactions, Urgent Routing and Report Issue; the four steps as tabs that tick off when done; case notes and action items on the right. Everything saves as people type, with a saved indicator.
- **Intake** for every call and visit: phone or in person (site, privacy check), Safety first, who's calling, situation and reason, five screening questions (mental health, physical health, housing, food, substance use; a concern offers to add the need), needs with urgency, coverage, how they found us. **Returning Caller** by reference number. **They Gave Their Name** pins the MCI match on the intake, which keeps going; answers on file become one-tap confirmations.
- **Identify:** stay anonymous with a reference number, or search MCI (simple or advanced) and confirm and enroll, register a new client, or keep a name unverified. Earlier anonymous contacts can be linked. Enrolling moves the contact's notes and action items to the client, tagged ASC.
- **Interactions:** one card per resource or hand-off, the main in-call task, with need, service interaction type, how, minutes, calculated units, place of service and notes. Reminders from any card become action items. Follow-up permission and the best way to reach them; a yes schedules a 7-business-day follow-up and a 90-day check-in, on weekdays. In person: ID check, consent on the tablet, document scans.
- **Wrap Up:** an outcome for every need, a reporting check with the rows that go to the state, Close Contact.
- **Previous Interactions:** open items first, then every earlier contact with who handled it and what was given. **Urgent Routing** logs a transfer and closes the contact.
- **ASC tab** on enrolled clients' profiles: enrollment, open needs, latest screening and follow-up answers, contact history.
- **Data:** contacts in the data layer, the API contract (`/asc/…` endpoints) and the mock API; the server schedules follow-ups and moves records on enrollment. Search gains date of birth and ZIP. Jayden Ruiz joins the sample data; six clients are enrolled in ASC with past contacts. Saved data from v3.1 and earlier upgrades in place.
- **Accessibility:** WCAG 2.2 AA audit of every ASC screen and state, all issues fixed (see `docs/ASC-QA.md`). Also fixes two things across CoLab: dialogs pull focus back in if it escapes, and the rows-per-page menu's edge now meets 3:1.
- **Tests:** 573 browser checks across both data sources, up from 440, including the whole ASC flow, follow-up dates, keyboard use and ASC screens in the contrast, name and target-size audit.

## v3.1: Address History

From the Address History prototype (timelinedisplay.replit.app), built in our design system.

- **Client Overview.** The address block shows the most recent address, an **N Concurrent** badge (with a tooltip) when other addresses are open at the same time, and two links: **View Address Details** and **View Full Address History**. With no open address it says "No current address on file".
- **Address Details dialog.** The most recent verified address with its dates, facility, ward, school district, program tags and as-of date; then every concurrent address as a card that expands to the full details. One card opens at a time. The footer opens the full history.
- **Address History page** (`#client/<id>/address-history`). Timeline: years newest first, each concurrent period outlined with how many addresses and the months it spans, each address with its icon (residence, shelter, transitional, custody), dates, length of stay and up to three program tags. Table: search by street or city, sort by address or start date, report counts, "concurrent" and "Active" chips. A program filter (multi-select, Clear all) and a concurrent-period count apply to both views.
- **Address details** in both places: program tags, last reported date, township, county, school district, start and end dates, length in years, months and days, email, phones with valid-since dates, and the matched provider with facility ID, residential flag and property use. Each program tag's tooltip lists the systems behind it, or the dates it was reported.
- **Data.** Every client has an address history (470 records across 64 clients). Jimothy's 47 are the prototype's own records. The API contract gains `addresses` and the AddressRecord shape.
- **Remembered:** view, program filter, table search and sort, and the open card. Leaving a page now closes any open dialog.
- **Tests:** 440 browser checks across both data sources, up from 215, including the prototype's figures for Jimothy and every client's badge, dialog, timeline and dates.

Differences from the prototype, on purpose:

- **Dates are the real calendar day.** The prototype reads `2025-06-01` as midnight UTC, so in US time zones it shows May 31, 2025 and "May 2025". CoLab shows June 1 and "Jun 2025". The same shift moves two of the prototype's labels (Unit 500 starts Apr 2025, not Mar; one concurrent period starts Nov 2015, not Oct).
- The history opens as its own page, with a breadcrumb and a back link, like the service and provider details pages, instead of inside the tab.
- Program tag colors are the prototype's, darkened where needed for contrast. The green for "Present" is our `--green-text`.
- Within a year, addresses are ordered by start date, newest first.

## v3.0: ready for a real API

- **Data layer.** Every read and write goes through one interface with two plug-ins: sample data in the browser, or a CoLab API over HTTP. `config.js` picks one without a rebuild. `docs/API.md` is the backend contract.
- **Loads what each screen needs.** Clients, notes, action items, starred clients and search results load per screen and are cached. Search runs on the data source. Nothing assumes every client is in memory.
- **Loading, error and Try again states** on every page, and for the whole app if the session can't load.
- **Optimistic saves.** Changes show at once and are undone, with an error message, if the server refuses them. Undo is the opposite request, sent after the original.
- **No hard-coded data on screen.** The signed-in user, staff, CoLabs, provider contacts, contact-detail sources and dates, and custody facilities, agencies, and admission and release reasons now come from the data. The full SSN is fetched only when someone asks for it, instead of being faked.
- **Code.** The 860-line client page is now one file per tab or feature. Table definitions are in one place, dead code is removed, summaries are memoized, and state is split so a filter change doesn't re-render record views.
- **Mock API** (`npm run mock-api`) serving the sample data over the real contract.
- **Tests in the repo** (`npm test`): 215 browser checks across both data sources, including every data point for all 64 clients.
- **Saved data upgrades.** Notes, stars and changes saved by v2.x carry over.
- On Home, "Show more" no longer appears on a note that fits on its line.

## v2.1: review fixes

- Every button and link is at least 24px (WCAG 2.2 target size).
- "Show more" appears only when a note is cut off.
- The notes panel's action filters fit on one line; edit and delete sit in their own column.
- Wider table columns so sort headers don't wrap.
- Fixed "Who is the client you are trying to access?"

## v2.0: React rebuild

- Rebuilt in React. Every change and every filter, sort, page, tab and draft is saved across reloads.
- 64 sample clients, 8 staff, and notes and action items to match.
- Service and provider details pages, empty states, action items assigned to staff.

## v1.1: the hub

- Home, My Action Items, My Case Notes, Starred Clients, client search, Report Missing Client and Report an Issue, in plain JavaScript.

## v1.0: client profile

- The client profile from Figma: tabs, filters, sorting, and the notes and action items panel.
