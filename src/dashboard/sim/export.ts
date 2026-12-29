/**
 * Simulation history as a file: everything needed to read it without this program. Events are
 * listed once, under the timeline in which they happened, so a branch never repeats its past.
 */
import { personById } from '../../data/people';
import { inherited, lineage, refOf, timelineOf, titleOf } from './branches';
import { DAY, START, dayAndTime, longDate } from './calendar';
import { payslips, uniqueTo, type Comparison, type GroupId, type Rec } from './compare';
import { KINDS, explain } from './explain';
import { rupees } from './money';
import { careerOf, type CityState } from './engine';
import { taxRate } from './policies';
import { RULES, copyOf, glimpse, type Timeline, type TimelineId, type World } from './simulation';

export const EXPORT_FORMAT = 'chronoville-history';
/** Raise this when the shape of the file changes. */
export const EXPORT_VERSION = 1;

const when = (minute: number) => ({
  minute,
  time: dayAndTime(minute),
  date: longDate(minute),
});

/**
 * The figures a reader is most likely to look up, without having to know the state's layout. The
 * city keeps payslips only once it has a tax, so they are worked out the way Compare does.
 */
const figures = (state: CityState, slips?: ReturnType<typeof payslips>) => ({
  residents: state.agents.map((a) => {
    const slip = slips?.get(a.id);
    const { title, employer } = careerOf(state, a.id);
    return {
      id: a.id,
      name: personById(a.id).name,
      job: title,
      employer,
      monthlyPay: a.income,
      savings: a.savings,
      ...(slip && {
        latestPayslip: {
          ...when(slip.minute),
          monthlyPay: slip.salary,
          gross: slip.gross,
          taxPercent: slip.rate,
          tax: slip.tax,
          takeHome: slip.net,
        },
      }),
    };
  }),
  shop: state.shop && {
    price: state.shop.price,
    stock: state.shop.stock,
    sold: state.shop.sold,
    sales: state.shop.sales,
    costOfSales: state.shop.costOfSales,
    cash: state.shop.cash,
    pricing: state.shop.manual ? 'by hand' : 'automatic',
  },
  incomeTaxPercent: taxRate(state),
  treasury: state.city?.cash ?? 0,
});

function branchOf(world: World, t: Timeline, until: number) {
  const first = inherited(world, t);
  const started = t.fork?.commands ?? 0;
  const own = <T extends { minute: number }>(list: ReadonlyArray<T> = []) =>
    list.filter((x) => x.minute <= until && (!t.parent || x.minute >= t.from));
  const parent = t.parent ? timelineOf(world, t.parent) : null;
  const end = glimpse(t, until);
  return {
    id: t.id,
    name: t.name ?? null,
    title: titleOf(t),
    parent: t.parent,
    ancestry: lineage(world, t.id).map((x) => x.id),
    fork: parent && {
      from: parent.id,
      ...when(t.from),
      inheritedEvents: first,
      lastInheritedEvent: first ? refOf(world, t.id, first - 1) : null,
    },
    livedUntil: when(t.head),
    includedUntil: when(until),
    decisions: t.commands
      .slice(started)
      .filter((c) => c.minute <= until && (t.fork || !t.parent || c.minute > t.from))
      .map((c) => ({ ...c, time: dayAndTime(c.minute) })),
    events: t.log
      .slice(first)
      .map((e, i) => ({ ref: refOf(world, t.id, first + i), time: dayAndTime(e.minute), ...e }))
      .filter((e) => e.minute <= until),
    snapshots: own(t.snapshots).map(({ minute, label, state }) => ({
      ...when(minute),
      label: label ?? null,
      automatic: !label,
      figures: figures(state, label ? payslips(t, state, minute) : undefined),
      // The complete state for moments someone named; the others can be worked out from these.
      ...(label && { state: copyOf(state) }),
    })),
    chats: own(t.chats),
    newspaperWording: Object.fromEntries(
      Object.entries(t.papers ?? {}).filter(([day]) => {
        const over = Number(day) * DAY;
        return over <= until && (!t.parent || over > t.from);
      })
    ),
    end: { ...when(until), figures: figures(end, payslips(t, end, until)), state: end },
  };
}

/** What a file would hold: whole branches, and for a single one its ancestors up to each fork. */
export function scopeOf(world: World, only?: TimelineId) {
  if (!only) return world.timelines.map((t) => ({ t, until: t.head }));
  const line = lineage(world, only);
  return line.map((t, i) => ({ t, until: line[i + 1]?.from ?? t.head }));
}

export function historyOf(world: World, only?: TimelineId, now = new Date()) {
  const scope = scopeOf(world, only);
  return {
    format: EXPORT_FORMAT,
    schemaVersion: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    about: {
      time: 'Minutes count from midnight on Day 1. A day has 1440.',
      money: 'Whole rupees.',
      events:
        'Each event is listed once, in the timeline where it happened. A reference such as B#805 is timeline B, event 805 of its log. A branch has every event of its parent up to and including lastInheritedEvent.',
    },
    city: {
      id: world.id,
      name: world.city,
      seed: world.seed,
      rules: world.rules ?? RULES,
      begins: when(START),
    },
    shown: { timeline: world.active, ...when(world.minute) },
    scope: {
      kind: only ? 'branch' : 'tree',
      timeline: only ?? null,
      timelines: scope.map(({ t, until }) => ({ id: t.id, title: titleOf(t), until: when(until) })),
    },
    timelines: scope.map(({ t, until }) => branchOf(world, t, until)),
    explanations: only ? [] : (world.explained ?? []),
  };
}

export const fileName = (world: World, what: string, kind: string) =>
  `${world.city} ${what}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') + `.${kind}`;

/* ---------------------------- A summary to read ---------------------------- */

const GROUPS: Record<GroupId, string> = {
  work: 'Jobs, pay and savings',
  people: 'Relationships, memories and decisions',
  shop: 'Green Basket Grocery',
  city: 'City, buildings and policies',
};
export const GROUP_IDS = Object.keys(GROUPS) as GroupId[];
export const groupName = (id: GroupId) => GROUPS[id];

const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const line = (r: Rec) =>
  `<li>${r.ref ? `<code>${safe(r.ref)}</code> ` : ''}${r.minute === undefined ? '' : `<time>${dayAndTime(r.minute)}</time> `}${safe(r.text)}</li>`;

/** The comparison as one page that opens in any browser, without this program or a network. */
export function summaryOf(world: World, c: Comparison) {
  const [a, b] = c.sides;
  const { common } = c;
  const [x, y] = [titleOf(a.t), titleOf(b.t)].map(safe);
  const shared = titleOf(timelineOf(world, common.id));
  const net = c.diffs.filter((d) => d.id.startsWith('net:'));
  const rows = GROUP_IDS.map((group) => {
    const list = c.diffs.filter((d) => d.group === group);
    if (!list.length) return '';
    return `<h2>${GROUPS[group]}</h2><table><thead><tr><th scope="col">What</th><th scope="col">${x}</th><th scope="col">${y}</th><th scope="col">Difference</th></tr></thead><tbody>${list
      .map(
        (d) =>
          `<tr><th scope="row">${safe(d.who && group === 'work' ? `${personById(d.who).name}: ${d.label}` : d.label)}</th><td>${safe(d.a)}</td><td>${safe(d.b)}</td><td>${safe(String(d.gap ?? ''))}</td></tr>`
      )
      .join('')}</tbody></table>`;
  }).join('');
  const why = net[0]
    ? `<h2>Worked example: ${safe(personById(net[0].who!).name)}’s take-home pay</h2><ul>${explain(
        world,
        c,
        net[0]
      )
        .map(
          (s) =>
            `<li><b>${KINDS[s.kind]}.</b> ${safe(s.text)}${s.refs.length ? ` <code>${safe(s.refs.join(', '))}</code>` : ''}</li>`
        )
        .join('')}</ul>`
    : '';
  const unique = c.sides
    .map((side) => {
      const { notable, others } = uniqueTo(side);
      const last = notable.slice(-20);
      return `<h2>Only in ${safe(titleOf(side.t))}</h2>${
        last.length
          ? `<ul>${last.map((o) => line({ text: o.event.text, minute: o.event.minute, ref: o.ref })).join('')}</ul>`
          : '<p>No notable events of its own.</p>'
      }<p>${notable.length > last.length ? `${notable.length - last.length} earlier notable events and ` : ''}${others} small events, such as walks and arrivals, are in the JSON export.</p>`;
    })
    .join('');
  const total = (side: typeof a) => rupees(side.state.agents.reduce((n, p) => n + p.savings, 0));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safe(world.city)}: ${x} and ${y}</title><style>
body{font:16px/1.5 system-ui,sans-serif;color:#0a1240;background:#f6f7ff;max-width:60rem;margin:0 auto;padding:2rem 1rem}
h1{font-size:1.8rem;line-height:1.2;margin:0}h2{font-size:1.15rem;margin:2rem 0 .5rem}
table{width:100%;border-collapse:collapse;background:#fff}th,td{text-align:left;vertical-align:top;padding:.45rem .6rem;border-bottom:1px solid #d9dcf0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
thead th{background:#0a1240;color:#fff}tbody th{font-weight:600}td:last-child{white-space:nowrap}
li{margin:.25rem 0}time,code{color:#3b4272}dl{display:grid;grid-template-columns:auto 1fr;gap:.2rem 1rem}dd{margin:0}
@media print{body{background:#fff;padding:0}}</style></head><body>
<h1>${safe(world.city)}: ${x} and ${y}</h1>
<dl><dt>Compared at</dt><dd>${dayAndTime(c.minute)}, ${longDate(c.minute)}</dd>
<dt>Shared history</dt><dd>${common.events} events in ${safe(shared)}, until ${dayAndTime(common.minute)}. Not repeated below.</dd>
${common.forks
  .map((t) =>
    t ? `<dt>${safe(titleOf(t))}</dt><dd>left ${safe(t.parent!)} on ${dayAndTime(t.from)}</dd>` : ''
  )
  .join('')}
<dt>Savings of all residents</dt><dd>${total(a)} and ${total(b)}</dd></dl>
${rows || '<p>Nothing differs at this moment.</p>'}
${c.same.length ? `<h2>The same in both</h2><ul>${c.same.map((s) => `<li>${safe(s)}</li>`).join('')}</ul>` : ''}
${why}${unique}
<p><small>Made by CHRONOVILLE from its recorded events. No figure in it was written by an AI model.</small></p>
</body></html>`;
}
