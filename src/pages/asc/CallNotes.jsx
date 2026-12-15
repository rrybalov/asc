// v5.9: notes taken while the call or visit goes on. They sit at the top of the right panel on every step, so a
// thought never waits for the right part of the form. They save with the contact as they're typed (the same field
// "What's going on" used, intake.story) and stay on the contact until it closes; then they go into the summary
// case note, under "Notes from the call". No AI: what's typed is what's kept.
import React, { useRef } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { clockTime } from '../../data/asc.js';
import { keyLabel, ariaKeys } from '../../ui/shortcuts.jsx';

export const notesTitle = (k) => (k.channel === 'person' ? 'Visit Notes' : 'Call Notes');
// Call notes are written while the contact is open, or while a closed one is being corrected.
export const takesNotes = (k) => !!k && (k.status === 'open' || !!k.correction);

export function CallNotes({ k, edit }) {
  const box = useRef(null);
  const text = k.intake.story || '';
  const set = (v) => edit({ intake: { story: v } });
  // A time stamp starts a new line, so the notes read as a rough timeline of the call.
  const stamp = () => {
    const t = clockTime(new Date().toISOString()) + ' — ';
    const next = text && !text.endsWith('\n') ? text + '\n' + t : text + t;
    edit({ intake: { story: next } }, { now: true });
    requestAnimationFrame(() => { const el = box.current; if (el) { el.focus(); el.setSelectionRange(next.length, next.length); el.scrollTop = el.scrollHeight; } });
  };
  const what = k.channel === 'person' ? 'visit' : 'call';
  return (
    <section className="panel-section asc-callnotes" aria-labelledby="asc-callnotes-h">
      <div className="panel-title-row">
        <h2 className="panel-title" id="asc-callnotes-h"><Icon name="edit" size={20} />{notesTitle(k)}</h2>
        <button type="button" className="btn-text is-small asc-stamp" onClick={stamp}><Icon name="clock" size={15} />Add Time</button>
      </div>
      <label className="sr-only" htmlFor="asc-story">{notesTitle(k)}</label>
      <textarea ref={box} className="input is-block asc-callnotes-box" id="asc-story" rows={7} value={text} aria-describedby="asc-callnotes-hint" aria-keyshortcuts={ariaKeys('J')}
        onChange={(e) => set(e.target.value)} placeholder="In their words, and anything you want to remember" />
      <p className="asc-hint" id="asc-callnotes-hint">Saved as you type. Goes into the summary case note when the {what} closes. <kbd>{keyLabel('J')}</kbd> comes back here.</p>
    </section>
  );
}

// On a phone-width screen the panel sits under the form, so a pinned button brings the notes back.
export function NotesJump({ k }) {
  const go = () => { const el = document.getElementById('asc-story'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } };
  return <button type="button" className="btn-primary asc-notes-jump" onClick={go}><Icon name="edit" size={16} />{notesTitle(k)}</button>;
}
