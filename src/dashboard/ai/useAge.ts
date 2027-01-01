import { useSyncExternalStore } from 'react';
import { onAge, readAge } from './age';

/** The visitor's answer to the age question, kept up to date. */
export const useAge = () => useSyncExternalStore(onAge, readAge, () => null);
