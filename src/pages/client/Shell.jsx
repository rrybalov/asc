// The client profile's frame: top bar, left rail, main column and the notes panel.
import { AscRail } from '../asc/Rail.jsx';
import { StartButtons } from '../asc/Start.jsx';
import React from 'react';
import { Icon, BrandMark } from '../../ui/icons.jsx';
import { useApi, usePref } from '../../state/store.jsx';
import { useSession } from '../../state/data.js';
import { Link } from '../../router.jsx';
import { copyText } from '../../ui/records.jsx';
import { useModalControls } from '../../state/modal.js';
import { fullName } from '../../lib.js';
import { tabRoute } from './routes.js';
import { Panel } from './Panel.jsx';

// panelKey: which saved open/closed state the notes panel uses. Detail pages and the Services and Benefits
// tabs start with it closed, because their tables need the width.
export function Shell({ client, clientId, panelKey, children }) {
  const { toast } = useApi();
  const { openModal } = useModalControls();
  const { user } = useSession();
  const defaultOpen = !!panelKey && panelKey !== 'services' && panelKey !== 'benefits' && panelKey !== 'detail';
  const [panelOpen, setPanelOpen] = usePref('panel.' + (panelKey || 'none'), defaultOpen);
  const hasPanel = !!(client && panelKey);
  return (
    <div className="app"><div className="shell">
      <header className="topbar">
        <Link className="brand" to="#home"><BrandMark />ASC</Link>
        <nav className="top-actions" aria-label="Profile actions">
          {client && <StartButtons compact clientId={client.id} label={'Start a contact with ' + fullName(client)} />}
          <button type="button" className="btn-ghost" onClick={() => openModal('issue')}><Icon name="bug" />Report Issue</button>
          {client && <button type="button" className="btn-ghost" onClick={() => copyText(toast, location.href, 'Profile link')}><Icon name="mail" />Share Profile</button>}
          {client && <div className="user-chip"><Icon name={client.household ? 'users' : 'user'} size={20} /><div><strong>{fullName(client)}</strong><span>MCI ID: {client.mci}</span></div></div>}
        </nav>
      </header>
      <div className="body">
        <AscRail user={user}>
          {clientId && <Link className="rail-btn" to={tabRoute(clientId, 'overview')} aria-label="Client profile" aria-current="page" data-tip="Client profile"><Icon name="user" size={20} /></Link>}
        </AscRail>
        <div className={'work' + (hasPanel && !panelOpen ? ' is-panel-closed' : '')}>
          <main className="main" id="main" tabIndex={-1}>{children}</main>
          {hasPanel && <Panel client={client} open={panelOpen} setOpen={setPanelOpen} />}
        </div>
      </div>
    </div></div>
  );
}
