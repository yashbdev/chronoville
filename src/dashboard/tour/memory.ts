/** Whether the tour has been offered and answered on this device. Kept apart from saved cities. */
const KEY = 'chronoville:tour';

export type TourEnd = 'done' | 'skipped' | 'dismissed';

export function tourAnswered() {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function answerTour(end: TourEnd) {
  try {
    localStorage.setItem(KEY, end);
  } catch {
    // Private browsing: the answer lasts for this visit.
  }
}
