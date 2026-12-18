// The open dialog, if any. Which one is open is a saved preference (see useModalControls).
import React, { useEffect, useRef } from 'react';
import { useRoute, href } from '../router.jsx';
import { usePref } from '../state/store.jsx';
import { useModalControls } from '../state/modal.js';
import { SearchModal } from './Search.jsx';
import { MissingModal, IssueModal } from './Reports.jsx';
import { AddressModal } from '../pages/client/address/AddressModal.jsx';
import { HistoryModal, UrgentModal } from '../pages/asc/History.jsx';
import { CloseoutModal } from '../pages/asc/Closeout.jsx';
import { CallModal } from '../pages/asc/Outreach.jsx';
import { DroppedModal } from '../pages/asc/Dropped.jsx';
import { CancelModal } from '../pages/asc/Cancel.jsx';
import { ShortcutsModal } from '../ui/shortcuts.jsx';
import { PeekModal } from '../pages/asc/Peek.jsx';

const DIALOGS = { search: SearchModal, missing: MissingModal, issue: IssueModal, address: AddressModal, ascHistory: HistoryModal, ascUrgent: UrgentModal, ascCloseout: CloseoutModal, ascCall: CallModal, ascDropped: DroppedModal, ascCancel: CancelModal, shortcuts: ShortcutsModal, peek: PeekModal };

export function Modals() {
  const [modal] = usePref('modal', null);
  const { openModal, closeModal } = useModalControls();
  // Going to another page (a link, Back, a typed address) dismisses the open dialog; a reload keeps it.
  const at = href(useRoute());
  const was = useRef(at);
  useEffect(() => { if (was.current !== at) { was.current = at; if (modal) closeModal(); } }, [at]);
  const Dialog = modal && DIALOGS[modal.id];
  return Dialog ? <Dialog key={modal.id} {...modal} onClose={closeModal} openModal={openModal} /> : null;
}
