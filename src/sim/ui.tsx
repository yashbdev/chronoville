/** Page-level UI actions: opening a resident's profile and moving about the page. */
import { createContext, useContext } from 'react';
import type { ResidentId } from '../data/residents';

export const scrollToId = (id: string) =>
  document.getElementById(id)?.scrollIntoView({ block: 'start' });

export const ProfileContext = createContext<(id: ResidentId) => void>(() => {});
export const useOpenProfile = () => useContext(ProfileContext);
