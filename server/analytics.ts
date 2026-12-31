/**
 * Cloudflare Web Analytics, for the published site and nowhere else. The page gets a few lines that
 * ask for the beacon only when it is served from the site's own address, so that a development
 * server, a preview on this computer and a copy of the project elsewhere are never counted.
 *
 * `spa: false`: the beacon cannot tell `#` routes apart (it drops everything after the `#`), and
 * would otherwise count a move within the page as another view of it. One load is one view.
 */
import type { Plugin } from 'vite';

export const HOST = 'yashbdev.github.io';
export const FOLDER = '/chronoville/';
export const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
/** Public by design: it is in every visitor's page, and only says which site a view belongs to. */
const TOKEN = '9b3b824f8a0f4f01a6d67509d9ccbf80';

/** Asked for once the page has loaded, so that it takes nothing from the start of the city. */
export const loader = `(function () {
  if (location.hostname !== '${HOST}' || location.pathname.indexOf('${FOLDER}') !== 0) return;
  function add() {
    if (document.querySelector('script[data-cf-beacon]')) return;
    var s = document.createElement('script');
    s.type = 'module';
    s.src = '${BEACON}';
    s.setAttribute('data-cf-beacon', '{"token":"${TOKEN}","spa":false}');
    document.head.appendChild(s);
  }
  if (document.readyState === 'complete') add();
  else addEventListener('load', add, { once: true });
})();`;

export function analytics(): Plugin {
  return {
    name: 'chronoville-analytics',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'script', children: loader, injectTo: 'body' }],
  };
}
