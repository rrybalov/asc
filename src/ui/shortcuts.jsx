// v5.3: keyboard shortcuts. Every one uses Alt (Option on a Mac), so typing never sets one off (WCAG 2.1.4).
// Most press a button that's on the screen, so a shortcut does exactly what that button does, where it is (New
// Phone Call on a client's profile starts with that client). Alt+/ lists them.
import React, { useEffect } from 'react';
import { Modal } from './controls.jsx';
import { navigate } from '../router.jsx';
import { useModalControls } from '../state/modal.js';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const keyLabel = (k) => (isMac ? '⌥' : 'Alt+') + k;
export const ariaKeys = (k) => 'Alt+' + k;

export const SHORTCUTS = [
  { code: 'KeyN', key: 'N', label: 'New phone call', press: '[data-shortcut="new-phone"]' },
  { code: 'KeyP', key: 'P', label: 'New in-person contact', press: '[data-shortcut="new-person"]' },
  { code: 'KeyK', key: 'K', label: 'Search for a client', press: '[data-shortcut="search"]' },
  { code: 'KeyU', key: 'U', label: 'Your next steps, on Home', go: '#asc/next' },
  { code: 'KeyC', key: 'C', label: 'Contacts', go: '#asc' },
  { code: 'Digit1', key: '1', label: 'Intake, on a contact', press: '.asc-step[href$="/intake"]' },
  { code: 'Digit2', key: '2', label: 'Wrap Up, on a contact', press: '.asc-step[href$="/wrap-up"]' },
  { code: 'KeyL', key: 'L', label: 'Call Log ID, on a call', focus: '#asc-logid' },
  { code: 'KeyJ', key: 'J', label: 'Call notes, on a contact', focus: '#asc-story', press: '[data-shortcut="notes"]' },
  { code: 'KeyZ', key: 'Z', label: 'Undo, while its message shows', press: '[data-shortcut="undo"]', always: true },
  { code: 'Slash', key: '/', label: 'Show these shortcuts', modal: 'shortcuts' }
];

const visible = (sel) => [...document.querySelectorAll(sel)].find((el) => el.offsetParent !== null && !el.disabled);

export function useShortcuts() {
  const { openModal } = useModalControls();
  useEffect(() => {
    const onKey = (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      const s = SHORTCUTS.find((x) => x.code === e.code);
      if (!s) return;
      // An open dialog keeps the keyboard, except for the list itself.
      if (document.querySelector('.modal') && !s.modal && !s.always) return;
      e.preventDefault();
      if (s.go) navigate(s.go);
      else if (s.modal) openModal(s.modal);
      else if (s.focus && visible(s.focus)) { const el = visible(s.focus); el.scrollIntoView({ block: 'center' }); el.focus(); }
      else if (s.focus && !s.press) return;
      else { const el = visible(s.press); if (el) el.click(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openModal]);
}

export function ShortcutsModal({ onClose }) {
  return (
    <Modal id="shortcuts" title="Keyboard shortcuts" icon="list" narrow onClose={onClose}>
      <dl className="kbd-list">
        {SHORTCUTS.map((s) => <div key={s.code}><dt><kbd>{keyLabel(s.key)}</kbd></dt><dd>{s.label}</dd></div>)}
      </dl>
      <p className="asc-hint">{isMac ? 'Option' : 'Alt'} plus a key, so typing in a field never sets one off.</p>
    </Modal>
  );
}
