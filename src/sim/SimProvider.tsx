import { useMemo, useState, type ReactNode } from 'react';
import { INITIAL, SimContext, createActions } from './store';

export function SimProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(INITIAL);
  const actions = useMemo(() => createActions(setState), []);
  const value = useMemo(() => ({ ...state, ...actions }), [state, actions]);
  return <SimContext.Provider value={value}>{children}</SimContext.Provider>;
}
