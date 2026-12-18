// Small pieces the ASC screens share: option buttons, sections, the screening summary and contact labels.
import React, { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../ui/icons.jsx';
import { SCREENING, isConcern, CHANNELS, clockTime, usDate, shown, ASC_STATUS, ASC_STATUS_TONE, EVENT_STATUS, EVENT_STATUS_TONE } from '../../data/asc.js';

// One answer out of several, as toggle buttons. Pressing the chosen answer again clears it, unless `required`.
export function Options({ label, labelId, value, options, onChange, concern, required, small }) {
  return (
    <div className={'opts' + (small ? ' is-small' : '')} role="group" aria-label={labelId ? undefined : label} aria-labelledby={labelId}>
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value, text = typeof o === 'string' ? o : o.label;
        const on = value === v;
        const warn = on && concern && concern.indexOf(v) >= 0;
        return (
          <button key={v} type="button" className={'opt' + (warn ? ' is-concern' : '') + (o.danger ? ' is-danger' : '')} aria-pressed={on}
            onClick={() => onChange(on && !required ? null : v)}>
            {on && <Icon name="checkSmall" size={14} />}{shown(text)}
          </button>
        );
      })}
    </div>
  );
}

// Three-column trial: an info button beside a heading. Click shows the explanation under the heading; click again,
// Escape or a click elsewhere hides it. The text stays out of the way until someone wants it.
export function InfoTip({ label, children }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = useRef(null), pop = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!(pop.current && pop.current.contains(e.target)) && !(btn.current && btn.current.contains(e.target))) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); if (btn.current) btn.current.focus(); } };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true); };
  }, [open]);
  return (
    <>
      <button type="button" ref={btn} className="infotip-btn" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><Icon name="info" size={16} /></button>
      <div className="infotip-pop" id={id} ref={pop} hidden={!open}>{children}</div>
    </>
  );
}

export function Section({ id, title, hint, icon, children, aside, info, className = '' }) {
  return (
    <section className={'asc-section ' + (info ? 'has-info ' : '') + className} aria-labelledby={id}>
      <div className="asc-section-head">
        <div>
          {info ? (
            <div className="asc-head-row">
              <h3 className="section-label" id={id} tabIndex={-1}>{icon && <Icon name={icon} size={18} />}{title}</h3>
              {info}
            </div>
          ) : <h3 className="section-label" id={id} tabIndex={-1}>{icon && <Icon name={icon} size={18} />}{title}</h3>}
          {hint && <p className="asc-hint">{hint}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

// Each step's heading, for screen readers: the step tabs already show it on screen.
export function StepHeading({ children }) {
  return <h2 className="sr-only">{children}</h2>;
}

export function ScreeningSummary({ screening }) {
  return (
    <dl className="asc-screen-grid">
      {SCREENING.map((q) => {
        const a = screening[q.key];
        const concern = isConcern(q, a);
        return (
          <div className={'asc-screen-item' + (concern ? ' is-concern' : '') + (a ? '' : ' is-empty')} key={q.key}>
            <dt>{q.label}</dt><dd>{concern && <Icon name="alert" size={13} label="Concern" />}{a || 'Not asked'}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export const channelIcon = (channel) => (channel === 'person' ? 'door' : 'phone');
export const channelLabel = (channel) => CHANNELS[channel] || CHANNELS.phone;
export const whenText = (iso) => (iso ? usDate(iso) + ' · ' + clockTime(iso) : '');
export function personLabel(k) {
  if (k.clientName) return k.clientName;
  if (k.identity === 'unverified') return 'Unverified';
  return 'Anonymous' + (k.anonName ? ': ' + k.anonName : '');
}

// An event's status: In progress, Open tasks, Complete or Abandoned.
export function StatusPill({ k }) {
  const s = k.eventStatus || (k.status === 'open' ? 'progress' : 'complete');
  return <span className={'status ' + EVENT_STATUS_TONE[s]}>{EVENT_STATUS[s]}{k.closedKind === 'urgent' && s !== 'progress' ? ' · crisis' : ''}</span>;
}
// A client's ASC status. Nothing for someone who's never been in ASC.
export function AscStatus({ asc, plain }) {
  if (!asc) return plain ? <span className="asc-muted">Not in ASC</span> : null;
  return <span className={'status ' + ASC_STATUS_TONE[asc.status]}>{ASC_STATUS[asc.status]}</span>;
}
// v5.18: "+N more" is a button that shows the rest, and "Show less" folds them back.
export function FlagChips({ flags, max = 4, label }) {
  const [all, setAll] = useState(false);
  if (!flags || !flags.length) return <span className="asc-muted">None</span>;
  const shownFlags = all ? flags : flags.slice(0, max);
  return (
    <ul className={'asc-flag-chips' + (all ? ' is-all' : '')} aria-label={label || 'Flags'}>
      {shownFlags.map((f) => <li key={f.key} className={'is-' + f.tone}>{f.tone === 'danger' && <Icon name="alert" size={12} />}{f.label}</li>)}
      {flags.length > max && <li className="is-more"><button type="button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : '+' + (flags.length - max) + ' more'}</button></li>}
    </ul>
  );
}

export function Badge({ urg }) {
  return <span className={'asc-urg is-' + String(urg || 'Routine').toLowerCase()}>{urg}</span>;
}

// When a screen swaps one block for another, focus would fall back to the page. This puts it on the new
// block's heading instead, but only if focus was lost, so it never pulls focus away from where someone is.
// Takes focus when the element first appears (pass `ready` when it waits on data), unless focus is already somewhere.
export function useMountFocus(ready = true) {
  const ref = useRef(null);
  useEffect(() => {
    const a = document.activeElement;
    if (ready && ref.current && (!a || a === document.body || !document.contains(a))) ref.current.focus({ preventScroll: false });
  }, [ready]);
  return ref;
}
// Removing something offers Undo in the CoLab toast, so a slip during a call costs nothing.
export function removeWithUndo(toast, edit, k, key, item, label) {
  const before = k[key];
  edit({ [key]: before.filter((x) => x.id !== item.id) }, { now: true });
  toast(label + ' removed', { undo: () => edit({ [key]: before }, { now: true, undo: false }) });
}
export function focusLater(id) { setTimeout(() => { const el = document.getElementById(id); if (el) el.focus(); }, 30); }

export const initials = (c) => ((c.first || '')[0] || '') + ((c.last || '')[0] || '');

// v5.3: a row's quick actions. They show when the row is hovered or anything in it has keyboard focus, and always
// on touch screens. They're in the row's last cell, so tabbing through the row reaches them.
export function RowActions({ label, children }) {
  return <span className="row-acts" role="group" aria-label={label}>{children}</span>;
}
