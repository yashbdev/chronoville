/**
 * Where the residents' answers may come from.
 *
 * local:  Ollama on this computer, through the dev or preview server. Only ever used when the page
 *         itself was opened from this computer, so a published site never looks for it.
 * public: a hosted model behind the project's own Worker (see worker/). Needs VITE_AI_ENDPOINT.
 * rules:  no model at all. What a published site uses unless it was built with an endpoint.
 */
export type AiMode = 'local' | 'public' | 'rules';

const THIS_COMPUTER = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/** `wanted` is VITE_AI_MODE, `endpoint` VITE_AI_ENDPOINT, and `host` the page's host name. */
export function chooseMode(wanted = '', endpoint = '', host = 'localhost'): AiMode {
  const here = THIS_COMPUTER.test(host);
  if (wanted === 'rules') return 'rules';
  if (here && wanted !== 'public') return 'local';
  return safeEndpoint(endpoint) ? 'public' : 'rules';
}

/** Only an encrypted address will do, except for trying a Worker out on this computer. */
export function safeEndpoint(address: string) {
  try {
    const url = new URL(address);
    const fine = url.protocol === 'https:' || THIS_COMPUTER.test(url.hostname);
    return fine ? url.href.replace(/\/$/, '') : '';
  } catch {
    return '';
  }
}

const { VITE_AI_MODE, VITE_AI_ENDPOINT } = import.meta.env;

export const MODE = chooseMode(
  VITE_AI_MODE,
  VITE_AI_ENDPOINT,
  typeof location === 'undefined' ? undefined : location.hostname
);
/** Where questions go. There is no address at all when there is no model. */
export const ENDPOINT =
  MODE === 'public' ? safeEndpoint(VITE_AI_ENDPOINT ?? '') : MODE === 'local' ? '/api/ai' : null;

/** What the model is called in the interface. */
export const MODEL_NAME = { local: 'local AI', public: 'public AI', rules: 'AI' }[MODE];
/** The same at the start of a sentence. */
export const NAMED = MODEL_NAME[0].toUpperCase() + MODEL_NAME.slice(1);
