# Automatic behavior: rules, not AI

ASC uses no AI. It calls no AI service, and no trained model runs anywhere in it. Everything that happens on its own is a fixed rule in plain JavaScript. The rules can be ported as they are, and they should run on the server so they can be audited.

| What people see | Rule | Where |
|---|---|---|
| Summary case note at close ("ASC phone call summary, …") | A template that lists the form's answers in a fixed order. Free text (call notes, help notes) is copied word for word, never rewritten. | `summaryNote` in `src/data/asc.js` |
| Outcome filled in from the help given | A lookup table, with the reason shown. Warm transfer or walked over → Connected. Transferred → Handed off. A name or number → Info given. An open reminder → Still open. Crisis routing → Sent to crisis. A coordinator's own choice is never overwritten. | `suggestOutcome` in `src/data/asc.js`, `useAutoOutcomes` in `src/pages/asc/Flow.jsx` |
| Needs added from screening | A concern answer adds the matching need. Age decides child or adult mental health. A toast offers Undo. | `needForScreen` and `isConcern` in `src/data/asc.js` |
| Action items for open needs | At close, each open need gets a follow-up. It's due in 1 business day if urgent or crisis, otherwise 7 days, and it's assigned to the person who ran the contact. | `needItems` in `src/data/backend-asc.js` |
| 7-day and 90-day follow-ups | Date math from the contact date, moved off weekends. | `followUpPlan` in `src/data/asc.js` |
| Next steps order on Home | Fixed groups: crisis needs, then overdue, due today, close-outs, referrals, updates, coming up. Within a group, by date. | `nextUp` in `src/data/backend-asc.js` |
| Client flags | The latest screening answer in each area, across the person's contacts. | `clientFlags` in `src/data/asc.js` |
| Possible matches in MCI | Field matching on name, date of birth, SSN last 4, ZIP, street and Call Log ID. No guessing about likely spellings. | `searchClients` in `src/data/backend.js` |
| Earlier anonymous contacts | Linked only when the coordinator picks the earlier reference number. | `possibleLinks` in `src/data/backend-asc.js` |
| Provider search order | Filters (need, age, coverage), then distance from the ZIP's center point. | `src/pages/asc/ProviderSearch.jsx` |
| Time units | Minutes are logged once for each service string, combined across needs, then rounded up to whole 15-minute units. | `timeTotals` and `unitsFor` in `src/data/asc.js` |
| Time rows in Wrap Up | One row for each service string the help uses, plus any the coordinator adds. Place of service starts from the contact's Type: Telephone for Phone, Office for In-person. | `timeRows` and `defaultPlace` in `src/data/asc.js` |
| Screening skipped | Screened in the last 90 days, or an outreach call. | `needsScreening` in `src/data/asc.js` |

## Notes instead of summaries

There's no transcription or AI summary. Coordinators take **Call Notes** (Visit Notes in person) at the top of the right panel, on every step:
- Notes save with the contact as they're typed (`intake.story`).
- **Add Time** starts a line with the time, which gives a rough timeline of the call.
- Alt+J goes back to the notes.
- At close they go into the summary case note, as typed, under "Notes from the call".

## To decide

The suggested outcome counts as answered, so a contact can close without anyone looking at it. If every outcome must be confirmed by a person, show it as a suggestion with a "Use this" button instead.
