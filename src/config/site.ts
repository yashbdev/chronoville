/** Site-wide links and labels. */
export const siteConfig = {
  name: 'CHRONOVILLE',
  tagline: ['One World.', 'Infinite Futures.'] as const,
  nav: [
    { label: 'Explore', href: '#citizens' },
    { label: 'About', href: '#about' },
  ],
  /** The navigation's highlighted link. */
  navCta: { label: 'How It Works', href: '#how-it-works' },
  /** The repository's https address, for the footer. Without one there is no link. */
  githubUrl: import.meta.env.VITE_REPO_URL ?? '',
  builtBy: 'Yash',
  /** Empty until a payment link has been approved: see components/common/Support.tsx. */
  supportUrl: '',
};
