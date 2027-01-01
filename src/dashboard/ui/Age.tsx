/** The one question asked before the hosted model may be used, and the link to the privacy page. */
import type { MouseEvent } from 'react';
import { setAge, type Age } from '../ai/age';
import { useAge } from '../ai/useAge';

export const PrivacyLink = () => (
  <a
    className="cs-privacy"
    href={`${import.meta.env.BASE_URL}privacy.html`}
    target="_blank"
    rel="noreferrer"
  >
    Privacy
  </a>
);

/** Shown until it has been answered. Rules answer meanwhile, so nothing has to be pressed. */
export function AgeAsk() {
  const answered = useAge();
  if (answered) return null;
  // The button goes away with the question, so the keyboard is handed on to the message box.
  const answer = (age: Age) => (e: MouseEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.closest('.cs-chat')?.querySelector<HTMLElement>('form input');
    setAge(age);
    box?.focus({ preventScroll: true });
  };
  return (
    <div className="cs-age" role="group" aria-labelledby="cs-age-question">
      <p>
        <b id="cs-age-question">Are you 18 or older?</b> AI replies are for adults. Until then,
        written rules answer.
      </p>
      <div>
        <button type="button" className="cs-btn" onClick={answer('adult')}>
          Yes, I’m 18 or older
        </button>
        <button type="button" className="cs-btn" onClick={answer('under')}>
          No
        </button>
      </div>
    </div>
  );
}
