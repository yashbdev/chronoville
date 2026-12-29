import { artBoxStyle, type ArtBox } from '../../data/environment';

type Props = {
  avif: string;
  webp: string;
  box: ArtBox;
  /** Intrinsic pixel size of the asset, to reserve space and avoid shifts. */
  size: { w: number; h: number };
  critical?: boolean;
  className?: string;
  imgClassName?: string;
};

/** An environment layer image positioned in art space (AVIF with WebP fallback). */
export default function ArtImage({
  avif,
  webp,
  box,
  size,
  critical,
  className = '',
  imgClassName = '',
}: Props) {
  return (
    <picture className={className}>
      <source srcSet={avif} type="image/avif" />
      <img
        src={webp}
        alt=""
        width={size.w}
        height={size.h}
        decoding="async"
        loading="eager"
        fetchPriority={critical ? 'high' : 'auto'}
        draggable={false}
        data-critical={critical ? '' : undefined}
        className={`art-img ${imgClassName}`}
        style={artBoxStyle(box)}
      />
    </picture>
  );
}
