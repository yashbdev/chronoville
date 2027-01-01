import { siteConfig } from '../../config/site';

/**
 * A quiet way to give, off until there is somewhere approved to give to: with no address in
 * `siteConfig.supportUrl` nothing at all is shown. It is a plain link, with no script of anyone's.
 * Before one is set, the privacy page and the terms have to say who takes the payment.
 */
export default function Support() {
  if (!siteConfig.supportUrl.startsWith('https://')) return null;
  return (
    <a href={siteConfig.supportUrl} rel="noreferrer" target="_blank">
      Support CHRONOVILLE
    </a>
  );
}
