/** The ways into the city's money from the Stats panel. */
import { rupees } from '../sim/money';
import type { PlaceId } from '../sim/places';
import type { Simulation } from '../sim/simulation';

export function EconomyLinks({ sim, onOpen }: { sim: Simulation; onOpen: (id: PlaceId) => void }) {
  const { shop, bank, homes } = sim.state;
  const rows: [PlaceId, string, string][] = [
    [
      'grocery',
      'Green Basket Grocery',
      shop ? `${rupees(shop.cash)} cash, ${shop.stock} in stock` : 'Books not begun',
    ],
    ['office', 'City Bank and loans', bank ? `${rupees(bank.cash)} to lend` : 'Not open yet'],
    ...(['home1', 'home2', 'home3', 'home4'] as const).map((id): [PlaceId, string, string] => {
      const free = homes?.flats.filter((f) => f.place === id && !f.occupant).length;
      return [
        id,
        `Homes, Lantern Row ${id[4]}`,
        !homes ? 'No accounts yet' : free ? `${free} empty` : 'All lived in',
      ];
    }),
    ...Object.values(sim.state.built ?? {})
      .filter((b) => b.model === 'residence' && b.opened)
      .map((b): [PlaceId, string, string] => {
        const free = homes!.flats.filter((f) => f.place === b.plot && !f.occupant).length;
        return [b.plot, `Homes, ${b.name}`, free ? `${free} empty` : 'All lived in'];
      }),
  ];
  return (
    <section className="cs-economy">
      <h3>City economy</h3>
      {rows.map(([id, title, note]) => (
        <button key={id} type="button" className="cs-btn" onClick={() => onOpen(id)}>
          <span>{title}</span>
          <small>{note}</small>
        </button>
      ))}
    </section>
  );
}
