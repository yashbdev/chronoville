import ArtCity from '../art/ArtCity';
import Heading from '../common/Heading';
import Scene from '../common/Scene';
import { MODE } from '../../dashboard/ai/mode';
import ChronovilleLogo from '../Logo/ChronovilleLogo';

const TECH = [
  ['React', 'In use', 'Interface and interactions'],
  ['TypeScript', 'In use', 'Typed application code'],
  ['Simulation Engine', 'In use', 'Fixed rules, repeatable outcomes'],
  ['Timeline System', 'In use', 'Rewind, branch and compare'],
  MODE === 'local'
    ? ['Local AI', 'In use', 'Ollama on your computer, optional']
    : MODE === 'public'
      ? ['Hosted AI', 'In use', 'Answers visitors, within free limits']
      : ['Local AI', 'Optional', 'When run on your own computer'],
] as const;

export default function About() {
  return (
    <Scene id="about" className="about">
      <Heading id="about" title="Built Around One Question." />
      <p className="statement" data-reveal>
        What happens when everyone makes their own choices?
      </p>
      <div className="about__copy" data-reveal>
        <p>
          Chronoville is a free browser game and AI life simulation exploring how individual
          decisions, relationships and changing environments can shape the future of a fictional
          city.
        </p>
      </div>
      <div className="stage about__art" data-reveal>
        <ArtCity variant="evening" />
        <ChronovilleLogo className="about__logo amb" />
      </div>
      <h3 className="about__sub">Technology</h3>
      <ul className="tech" data-reveal>
        {TECH.map(([name, state, note]) => (
          <li key={name} data-state={state}>
            <b>{name}</b>
            <em>{state}</em>
            <span>{note}</span>
          </li>
        ))}
      </ul>
      <p className="about__purpose" data-reveal>
        A personal project to make cause and effect something you can see and play with.
      </p>
    </Scene>
  );
}
