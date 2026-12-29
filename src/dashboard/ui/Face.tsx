/** A resident's face, photographed from the model that walks the city. */
import { SIZES, pictureOf } from '../../data/faces';
import type { PersonId } from '../../data/people';

export default function Face({ id, large = false }: { id: PersonId; large?: boolean }) {
  const kind = large ? 'hero' : 'face';
  const [width, height] = SIZES[kind];
  return (
    <span className={large ? 'cs-hero' : 'portrait'} aria-hidden="true">
      <img src={pictureOf(id, kind)} alt="" width={width} height={height} decoding="async" />
    </span>
  );
}
