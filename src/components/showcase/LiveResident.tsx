/** A resident up close for the profile panel, photographed from the simulation's own model. */
import { residentById, type ResidentId } from '../../data/residents';
import Portrait from '../art/Portrait';

export default function LiveResident({ id }: { id: ResidentId }) {
  const { look, name } = residentById(id);
  return (
    <div className="live-resident" role="img" aria-label={`Portrait of ${name}`}>
      <Portrait look={look} large />
    </div>
  );
}
