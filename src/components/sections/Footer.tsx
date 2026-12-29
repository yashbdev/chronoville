import { ArrowUp } from 'lucide-react';
import { siteConfig } from '../../config/site';
import { scrollToId } from '../../sim/ui';
import Wordmark from '../Hero/Wordmark';
import ChronovilleLogo from '../Logo/ChronovilleLogo';

const LINKS = [
  ['Explore', 'citizens'],
  ['Time Travel', 'time-travel'],
  ['How It Works', 'how-it-works'],
  ['Features', 'features'],
  ['About', 'about'],
  ['FAQ', 'faq'],
] as const;

export default function Footer() {
  return (
    <footer className="footer">
      <ChronovilleLogo className="footer__logo" />
      <p className="sr-only">{siteConfig.name}</p>
      <Wordmark className="footer__wordmark" />
      <p className="footer__tag">{siteConfig.tagline.join(' ')}</p>
      <nav aria-label="Footer">
        {LINKS.map(([label, id]) => (
          <a key={id} href={`#${id}`}>
            {label}
          </a>
        ))}
        {siteConfig.githubUrl && (
          <a href={siteConfig.githubUrl} rel="noreferrer" target="_blank">
            GitHub
          </a>
        )}
        <a href={`${import.meta.env.BASE_URL}credits.txt`} rel="noreferrer" target="_blank">
          Credits
        </a>
      </nav>
      <div className="footer__base">
        <p>Designed &amp; Developed by {siteConfig.builtBy}</p>
        <p>
          © {new Date().getFullYear()} {siteConfig.name}. A fictional world.
        </p>
        <button type="button" className="pill pill--ghost" onClick={() => scrollToId('top')}>
          Back to top <ArrowUp aria-hidden="true" />
        </button>
      </div>
    </footer>
  );
}
