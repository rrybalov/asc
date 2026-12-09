// The narrow left rail on full-screen pages (a contact, a client's profile): the same places as the sidebar.
import React from 'react';
import { Icon } from '../../ui/icons.jsx';
import { Link } from '../../router.jsx';

const ITEMS = [['home', '#home', 'home', 'Home'], ['next', '#asc/next', 'list', 'Next Up'], ['contacts', '#asc', 'headset', 'Contacts'], ['actions', '#my-action-items', 'inbox', 'Action Items'], ['starred', '#starred-clients', 'star', 'Starred Clients']];

export function AscRail({ current, user, children }) {
  return (
    <nav className="rail" aria-label="Main">
      {ITEMS.map(([id, to, icon, label]) => <Link key={id} className="rail-btn" to={to} aria-label={label} data-tip={label} aria-current={current === id ? 'page' : undefined}><Icon name={icon} size={20} /></Link>)}
      {children && <><div className="rail-divider" />{children}</>}
      <div className="rail-avatar" aria-label={'Signed in as ' + user.first + ' ' + user.last}>{user.initials}</div>
    </nav>
  );
}
