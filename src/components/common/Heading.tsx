type Props = { id: string; title: string; sub?: string; children?: string };

/** Section heading with a masked word-by-word reveal. */
export default function Heading({ id, title, sub, children }: Props) {
  return (
    <header className="heading">
      <h2 id={`${id}-title`} data-mask>
        {title.split(' ').map((word, i) => (
          <span key={i}>
            <span className="mask">
              <span>{word}</span>
            </span>{' '}
          </span>
        ))}
      </h2>
      {sub && (
        <p className="heading__sub" data-reveal>
          {sub}
        </p>
      )}
      {children && (
        <p className="heading__text" data-reveal>
          {children}
        </p>
      )}
    </header>
  );
}
