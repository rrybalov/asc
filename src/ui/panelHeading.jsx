import React, { createContext, useContext } from 'react';

// v5.15: a panel's section titles are h2s on their own, and h3s when the panel sits under a column heading
// (the contact's "Notes & Actions"). Wrap the panel in <PanelLevel.Provider value={3}> to step them down.
export const PanelLevel = createContext(2);
export function PanelH({ id, children }) {
  const level = useContext(PanelLevel);
  const H = level === 3 ? 'h3' : 'h2';
  return <H className="panel-title" id={id}>{children}</H>;
}
