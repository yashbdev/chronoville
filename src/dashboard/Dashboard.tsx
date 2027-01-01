/** The simulation at `/#/simulation`: a glass interface over the living 3D city. */
import {
  Building2,
  ChartColumn,
  Earth,
  History,
  Minus,
  Phone,
  Plus,
  UsersRound,
} from 'lucide-react';
import {
  Component,
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import cityImage from '@/assets/environment/city.avif';
import plateImage from '@/assets/environment/plate.avif';
import { DECISIONS, type DecisionId } from '../data/decisions';
import { useMedia } from '../hooks/useMedia';
import { MotionProvider } from '../hooks/MotionProvider';
import { hasWebGL } from '../render3d/support';
import { clearGate, quietGate, raiseGate } from '../utils/enterSimulation';
import { note } from '../utils/report';
import type { CityApi } from './city/CityView';
import type { Pick } from './city/scene';
import { peekDemo, prepareDemo } from './demo';
import { LoadError, loadCity } from './prepare';
import { dayAndTime, isNight } from './sim/calendar';
import { SITES } from './sim/places';
import { builtAt } from './sim/growth';
import type { CityEvent } from './sim/engine';
import { Calls, SideChat } from './ui/Calls';
import { dial } from './ui/dial';
import { PhonePanel } from './ui/PhonePanel';
import { loadSettings, storeSettings, type Settings } from './settings';
import { Simulation, createWorld, describe, type TimelineId, type World } from './sim/simulation';
import { saveWorld, whyNotSaved } from './sim/storage';
import Glass from './ui/Glass';
import { SettingsDialog, StartDialog } from './ui/Modals';
import { ControlsPanel } from './ui/Controls';
import { PaperPanel } from './ui/Paper';
import { AgentsPanel, BuildPanel, StatsPanel, TimePanel, type View } from './ui/Panels';
import { BranchDialog, PastBanner } from './ui/Branching';
import { NoCity, SlowCity } from './ui/Trouble';
import { BranchContext, type BranchOffer } from './ui/useBranching';
import Timelines from './ui/Timelines';
import { titleOf } from './sim/branches';
import { EventFeed, ProfilePanel } from './ui/SidePanels';
import TimeBar from './ui/TimeBar';
import TopBar from './ui/TopBar';
import { AiService } from './ai/service';
import { ConversationDialog, NetworkDialog, Talking, type Opened } from './ui/Social';
import type { PersonId } from '../data/people';
import { usePeople, useSim } from './ui/useSim';
import { answerTour, tourAnswered, type TourEnd } from './tour/memory';
import { STEPS } from './tour/steps';
import './dashboard.css';

// Fetched by itself, so that the welcome choices never wait for the 3D city.
const CityView = lazy(loadCity);
// Only a visitor who is offered the tour, or asks for it, has any use for it.
const Tour = lazy(() => import('./tour/Tour'));

/** World Controls and the newspaper open from Stats. */
type PanelId = 'agents' | 'build' | 'stats' | 'time' | 'controls' | 'paper' | 'phone';
const TOOLS = [
  ['world', 'World', Earth, 'The whole city'],
  ['agents', 'Agents', UsersRound, 'Residents and places'],
  ['build', 'Build', Building2, 'New buildings and projects'],
  ['stats', 'Stats', ChartColumn, 'City figures, rules and newspaper'],
  ['time', 'Time', History, 'Timelines, snapshots and comparing'],
  ['phone', 'Phone', Phone, 'Calls and messages'],
] as const;

const AUTOSAVE_EVERY = 30_000;

/** Goes on without 3D if it cannot be drawn. */
class Boundary extends Component<
  { onError: (error: unknown) => void; children: ReactNode },
  { error: unknown }
> {
  override state: { error: unknown } = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  override render() {
    const { error } = this.state;
    // A failed download is another matter, and the page around this one offers to try again.
    if (error instanceof LoadError) throw error;
    return error ? null : this.props.children;
  }
}

/** Switches the glass between dark ink by day and light ink after dusk. */
function Root({
  sim,
  children,
  ...rest
}: {
  sim: Simulation;
  children: ReactNode;
  quality: string;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  useSim(sim);
  return (
    <main
      className="cs"
      data-night={isNight(sim.state.minute)}
      data-quality={rest.quality}
      onKeyDown={rest.onKeyDown}
    >
      {children}
    </main>
  );
}

export default function Dashboard() {
  const [sim] = useState(() => new Simulation(createWorld('Chronoville')));
  const [ai] = useState(() => new AiService(sim));
  /** The resident being talked to. */
  const [chatting, setChatting] = useState<PersonId | null>(null);
  const [talking, setTalking] = useState<Opened | null>(null);
  const [network, setNetwork] = useState(false);
  /** The large view of time, and a branch being offered. */
  const [view, setView] = useState<View | null>(null);
  const [offer, setOffer] = useState<(BranchOffer & { from: TimelineId; minute: number }) | null>(
    null
  );
  const openTalk = (id: string) => {
    const t = sim.conversations().find((x) => x.id === id);
    if (t) setTalking({ pair: t.with, talk: id });
  };
  const [settings, setSettings] = useState(loadSettings);
  const [started, setStarted] = useState(false);
  const [webgl, setWebgl] = useState(hasWebGL);
  /** The city had been possible here, and then was not: it may be worth another try. */
  const [lost, setLost] = useState(false);
  /** Whether the city and its panels are being put up. The welcome choices go first. */
  const [dressed, setDressed] = useState(false);
  const [drawn, setDrawn] = useState(false);
  /** There is a city to be seen, painted or in 3D. */
  const ready = drawn || !webgl;
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [chosen, setPicked] = useState<Pick>(null);
  const lives = usePeople(sim);
  /** Nobody can be looked at in a time or a timeline before they moved in. */
  const picked = chosen?.kind === 'resident' && !lives(chosen.id) ? null : chosen;
  const [following, setFollowing] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState({ profile: true, feed: false });
  const small = useMedia('(max-width: 800px), (max-height: 560px)');
  /** The step of the tour on show, if it is running. */
  const [touring, setTouring] = useState<number | null>(null);
  const [toured, setToured] = useState(tourAnswered);
  const [draft, setDraft] = useState<string>();
  const drafted = useCallback(() => setDraft(undefined), []);
  const city = useRef<CityApi>(null);
  const labels = useRef<HTMLDivElement>(null);
  const lens = !small && (settings.quality === 'auto' || settings.quality === 'high');

  useEffect(() => {
    note('simulation page');
    const title = document.title;
    document.title = 'Simulation — CHRONOVILLE';
    window.scrollTo(0, 0);
    return () => {
      document.title = title;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  // Once the choices are on the screen, everything around them follows without getting in the way.
  useEffect(() => {
    quietGate();
    const next = requestAnimationFrame(() => startTransition(() => setDressed(true)));
    return () => cancelAnimationFrame(next);
  }, []);

  // A gently running city to look at behind the welcome choices, until the visitor has their own.
  const own = useRef(false);
  useEffect(() => {
    void prepareDemo().then(() => {
      if (own.current) return;
      sim.load(peekDemo());
      sim.setPlaying(true);
    });
  }, [sim]);

  useEffect(() => ai.setEnabled(settings.ai === 'local'), [ai, settings.ai]);
  // The city behind the welcome choices never asks the model anything, and a city that is still
  // being drawn needs the computer for itself.
  useEffect(() => {
    if (!started || !ready) return;
    ai.start();
    return () => ai.stop();
  }, [ai, started, ready]);

  // Without 3D the clock still needs someone to wind it.
  useEffect(() => {
    if (webgl) return;
    clearGate();
    const t = setInterval(() => sim.tick(0.1, performance.now()), 100);
    return () => clearInterval(t);
  }, [webgl, sim]);

  const save = useCallback(
    async (quiet = false) => {
      setSaving(true);
      try {
        await saveWorld(sim.world);
        sim.markSaved();
        if (!quiet) setNotice(`Saved ${describe(sim.world)} on this device.`);
      } catch (error) {
        note('not saved', error);
        setNotice(whyNotSaved(error));
      }
      setSaving(false);
    },
    [sim]
  );

  useEffect(() => {
    if (!started || !settings.autosave) return;
    const keep = () => {
      if (sim.dirty) void save(true);
    };
    const onHide = () => document.hidden && keep();
    const t = setInterval(keep, AUTOSAVE_EVERY);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [started, settings.autosave, sim, save]);

  // Leaving by the back button, or by closing the page, keeps the story too.
  const leaving = useRef(() => {});
  useEffect(() => {
    leaving.current = () => {
      if (started && settings.autosave && sim.dirty) void saveWorld(sim.world).catch(() => {});
    };
  }, [started, settings.autosave, sim]);
  useEffect(() => () => leaving.current(), []);

  const onReady = useCallback(() => {
    note('city in view');
    clearGate();
    setDrawn(true);
  }, []);
  const onLost = useCallback((why?: unknown) => {
    note('no 3D city', why);
    setDrawn(false);
    setLost(true);
    setWebgl(false);
  }, []);
  /** Puts the 3D city up again after it was lost. */
  const retry = () => {
    note('3D city, again');
    setLost(false);
    setWebgl(true);
  };

  const pick = useCallback(
    (next: Pick) => {
      setPicked(next);
      setFollowing(false);
      // Choosing something opens its card, which on a phone takes the other panel's place.
      if (next) setOpen((o) => ({ profile: true, feed: small ? false : o.feed }));
    },
    [small]
  );
  /** Phones show one information panel at a time. */
  const toggle = (which: 'profile' | 'feed') => {
    setOpen((o) => {
      const next = !o[which];
      if (small && next) return { profile: which === 'profile', feed: which === 'feed' };
      return { ...o, [which]: next };
    });
    if (small) setPanel(null);
  };

  const enter = (world: World, say?: string) => {
    note('starting', describe(world));
    own.current = true;
    // Chosen before the city was finished: say so again until it is.
    if (!ready) raiseGate();
    sim.load(world);
    pick(null);
    setChatting(null);
    setTalking(null);
    setNetwork(false);
    setView(null);
    setOffer(null);
    setOpen({ profile: !small, feed: false });
    setPanel(null);
    setConfiguring(false);
    setTouring(null);
    setStarted(true);
    sim.setPlaying(true);
    setNotice(say ?? `${describe(world)}. Tap a resident or building to look closer.`);
    note('started');
    // Last, because the city can be lived in even if its camera cannot be reached.
    city.current?.home();
  };
  const goHome = async () => {
    if (started && sim.dirty && settings.autosave) await save(true);
    if (document.fullscreenElement) await document.exitFullscreen();
    location.hash = '#top';
  };
  const change = (next: Settings) => {
    setSettings(next);
    storeSettings(next);
  };

  const seek = (minute: number) => sim.seek(minute);
  /** The moment is taken down now, so that a running clock does not carry it off. */
  const branch = useCallback(
    (o: BranchOffer = {}) =>
      setOffer({
        ...o,
        from: o.from ?? sim.world.active,
        minute: o.snapshot?.minute ?? o.minute ?? sim.state.minute,
      }),
    [sim]
  );
  const visit = (id: TimelineId, minute: number) => {
    sim.visit(id, minute);
    setNotice(
      sim.atPresent
        ? `${titleOf(sim.timeline)}, at its latest moment. The clock is paused.`
        : `Looking at ${dayAndTime(sim.state.minute)} in ${titleOf(sim.timeline)}. The clock is paused.`
    );
  };
  const switchTo = (id: TimelineId) => {
    const { minute } = sim.state;
    sim.switchTo(id);
    setNotice(
      sim.state.minute < minute
        ? `${titleOf(sim.timeline)} has been lived up to ${dayAndTime(sim.state.minute)}. This is its latest moment.`
        : `Now showing ${titleOf(sim.timeline)}.`
    );
  };
  const build = (id: DecisionId) => {
    const { building } = DECISIONS[id];
    const taken = builtAt(sim.state, SITES[id]);
    if (taken) return setNotice(`${taken.name} stands on the plot for ${building}.`);
    // What is already lived or planned here is never rewritten.
    if (sim.wouldRewrite) return branch({ then: () => build(id) });
    if (!sim.build(id).ok) return;
    setNotice(`${building} is under construction. It opens in one day.`);
    pick({ kind: 'place', id: SITES[id] });
    if (small) setPanel(null);
  };

  const tool = (id: (typeof TOOLS)[number][0]) => {
    setNotice('');
    if (id !== 'world') {
      if (small) setOpen({ profile: false, feed: false });
      return setPanel((p) => (p === id ? null : id));
    }
    setPanel(null);
    pick(null);
    city.current?.home();
  };

  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (
      e.key === 'Escape' &&
      !configuring &&
      !chatting &&
      !talking &&
      !network &&
      !view &&
      !offer
    ) {
      if (picked) pick(null);
      else setPanel(null);
    }
    if (!el.classList.contains('cs-stage')) return;
    if (e.key === ' ') {
      e.preventDefault();
      sim.setPlaying(!sim.playing);
    } else if (e.key === 'ArrowLeft') city.current?.rotate(-0.35);
    else if (e.key === 'ArrowRight') city.current?.rotate(0.35);
    else if (e.key === '+' || e.key === '=') city.current?.zoom(0.8);
    else if (e.key === '-') city.current?.zoom(1.25);
  };

  /** Each step starts from an open view, so that what it speaks of can be seen. */
  const goStep = (next: number) => {
    setTouring(next);
    setPanel(null);
    setTalking(null);
    setNetwork(false);
    setView(null);
    setDraft(undefined);
    if (!STEPS[next].chat) setChatting(null);
  };
  const endTour = (how: TourEnd) => {
    answerTour(how);
    setToured(true);
    setTouring(null);
    setDraft(undefined);
  };
  /** Who the tour's examples are said to: whoever is being talked to or looked at. */
  const listener =
    chatting ?? (picked?.kind === 'resident' ? picked.id : ('aarav' satisfies PersonId));
  const offering =
    !toured &&
    ready &&
    !chatting &&
    !talking &&
    !network &&
    !view &&
    !offer &&
    !configuring &&
    !(small && panel);

  const close = () => setPanel(null);
  const closeOverlays = useCallback(() => {
    setChatting(null);
    setTalking(null);
    setNetwork(false);
  }, []);
  /** Shows whom or what an event is about. */
  const locate = (e: CityEvent) => {
    if (e.talk) openTalk(e.talk);
    pick(e.who ? { kind: 'resident', id: e.who } : e.place ? { kind: 'place', id: e.place } : null);
  };
  const show = (p: Pick) => {
    pick(p);
    if (small) close();
  };

  return (
    <MotionProvider>
      <BranchContext.Provider value={branch}>
        <Root sim={sim} quality={settings.quality} onKeyDown={onKey}>
          <h1 className="sr-only">Chronoville simulation</h1>
          {dressed && (
            <>
              {webgl ? (
                <div
                  className="cs-stage"
                  tabIndex={0}
                  role="application"
                  aria-label="3D city. Drag to orbit, right-drag to pan, scroll to zoom. Arrow keys turn, plus and minus zoom, space plays or pauses."
                >
                  <Boundary onError={onLost}>
                    <Suspense fallback={null}>
                      <CityView
                        ref={city}
                        sim={sim}
                        picked={picked}
                        following={following}
                        arriving={!started}
                        settings={settings}
                        labels={labels}
                        onPick={pick}
                        onTalk={openTalk}
                        onSteer={() => ai.rest(4000)}
                        onReady={onReady}
                        onLost={onLost}
                      />
                    </Suspense>
                  </Boundary>
                </div>
              ) : (
                <div className="cs-flat">
                  <img src={plateImage} alt="" />
                  <img src={cityImage} alt="A painting of the floating city of Chronoville" />
                  <NoCity onRetry={lost ? retry : undefined} />
                </div>
              )}
              <div className="cs-labels" ref={labels} aria-hidden="true" />

              <TopBar
                sim={sim}
                ai={ai}
                lens={lens}
                saving={saving}
                onHome={() => void goHome()}
                onSave={() => void save()}
                onSettings={() => setConfiguring(true)}
                onSwitch={switchTo}
              />

              <Glass as="nav" className="cs-bar-left" lens={lens} aria-label="City tools">
                {TOOLS.map(([id, label, Icon, hint]) => {
                  const on = id === 'world' ? !panel && !picked : panel === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="cs-tool"
                      aria-pressed={on}
                      data-tip={hint}
                      onClick={() => tool(id)}
                    >
                      <Icon aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </Glass>

              {panel === 'agents' && (
                <AgentsPanel
                  sim={sim}
                  picked={picked}
                  onPick={(p) => {
                    pick(p);
                    if (small) close();
                  }}
                  onClose={close}
                />
              )}
              {panel === 'build' && (
                <BuildPanel
                  sim={sim}
                  onBuild={build}
                  onClose={close}
                  onOffers={() => {
                    pick({ kind: 'place', id: 'northstar' });
                    setPanel(null);
                  }}
                  onShow={show}
                />
              )}
              {panel === 'stats' && (
                <StatsPanel
                  sim={sim}
                  onClose={close}
                  onOpen={(id) => {
                    pick({ kind: 'place', id });
                    if (small) close();
                  }}
                  onControls={() => setPanel('controls')}
                  onPaper={() => setPanel('paper')}
                />
              )}
              {panel === 'controls' && (
                <ControlsPanel
                  sim={sim}
                  onClose={close}
                  onOpen={(e) => {
                    locate(e);
                    if (small) close();
                  }}
                />
              )}
              {panel === 'phone' && <PhonePanel sim={sim} onClose={close} onChat={setChatting} />}
              {panel === 'paper' && (
                <PaperPanel
                  sim={sim}
                  ai={ai}
                  onClose={close}
                  onSeek={(minute) => visit(sim.world.active, minute)}
                  onLocate={(e) => {
                    locate(e);
                    if (small) close();
                  }}
                />
              )}
              {panel === 'time' && (
                <TimePanel
                  sim={sim}
                  onSwitch={switchTo}
                  onSnapshot={(name) => {
                    sim.snapshot(name);
                    setNotice('Snapshot saved in this timeline.');
                  }}
                  onVisit={visit}
                  onOpen={setView}
                  onClose={close}
                />
              )}

              <div className="cs-right" data-tool={small && !!panel}>
                <ProfilePanel
                  open={open.profile}
                  onToggle={() => toggle('profile')}
                  sim={sim}
                  picked={picked}
                  following={following}
                  onFollow={setFollowing}
                  onPick={pick}
                  ai={ai}
                  onChat={setChatting}
                  onConversation={setTalking}
                  onNetwork={() => setNetwork(true)}
                />
                <EventFeed
                  key={sim.world.id}
                  sim={sim}
                  open={open.feed}
                  onToggle={() => toggle('feed')}
                  onLocate={locate}
                />
              </div>

              {webgl && (
                <Glass className="cs-zoom" lens={lens} role="group" aria-label="Zoom">
                  <button
                    type="button"
                    className="cs-icon"
                    onClick={() => city.current?.zoom(0.75)}
                    aria-label="Zoom in"
                    data-tip="Zoom in (+)"
                  >
                    <Plus aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="cs-icon"
                    onClick={() => city.current?.zoom(1.33)}
                    aria-label="Zoom out"
                    data-tip="Zoom out (−)"
                  >
                    <Minus aria-hidden="true" />
                  </button>
                </Glass>
              )}
              <TimeBar
                sim={sim}
                lens={lens}
                onSeek={seek}
                onVisit={(minute) => visit(sim.world.active, minute)}
                onBranch={() => branch()}
              />
              {started && (
                <PastBanner sim={sim} onReturn={() => visit(sim.world.active, sim.timeline.head)} />
              )}

              <p className="cs-notice glass" role="status" hidden={!notice}>
                {notice}
              </p>

              {started && webgl && !drawn && (
                <SlowCity
                  onReload={() => {
                    const again = () => location.reload();
                    void (sim.dirty ? save(true) : Promise.resolve()).then(again);
                  }}
                  onWithout={() => onLost('too slow, by choice')}
                />
              )}
              {started && <Talking sim={sim} onOpen={openTalk} />}
            </>
          )}
          {network && !talking && (
            <NetworkDialog sim={sim} onOpen={setTalking} onClose={() => setNetwork(false)} />
          )}
          {talking?.pair.every(lives) && (
            <ConversationDialog
              key={`${talking.pair.join()}${talking.talk}`}
              sim={sim}
              opened={talking}
              onClose={() => setTalking(null)}
            />
          )}
          {chatting && lives(chatting) && (
            <SideChat
              key={chatting}
              sim={sim}
              ai={ai}
              id={chatting}
              onClose={() => setChatting(null)}
              draft={draft}
              onDrafted={drafted}
              onCall={() => {
                setChatting(null);
                setNotice(dial(sim, chatting));
              }}
              onFollow={(who) => {
                setChatting(null);
                pick({ kind: 'resident', id: who });
                setFollowing(true);
                if (sim.atPresent) sim.setPlaying(true);
              }}
            />
          )}
          {started && (
            <Calls
              key={sim.world.id}
              sim={sim}
              ai={ai}
              allowed={settings.calls}
              onTake={closeOverlays}
              onNotice={setNotice}
              onFollow={(who) => {
                pick({ kind: 'resident', id: who });
                setFollowing(true);
                if (sim.atPresent) sim.setPlaying(true);
              }}
            />
          )}
          {view && (
            <Timelines
              sim={sim}
              ai={ai}
              small={small}
              view={view}
              onView={setView}
              onSwitch={switchTo}
              onVisit={visit}
              onClose={() => setView(null)}
            />
          )}
          {offer && (
            <BranchDialog
              sim={sim}
              offer={offer}
              onClose={() => setOffer(null)}
              onCreated={(id, from) =>
                setNotice(
                  `${titleOf(sim.timelineById(id)!)} begins here. ${titleOf(from)} is kept as it was.`
                )
              }
            />
          )}
          {!started && <StartDialog onStart={enter} onHome={() => void goHome()} />}
          {configuring && (
            <SettingsDialog
              current={sim.world}
              settings={settings}
              onChange={change}
              onSave={() => save(true)}
              onLoad={(w, say) =>
                void (sim.dirty ? save(true) : Promise.resolve()).then(() => enter(w, say))
              }
              onNew={() => {
                void (sim.dirty ? save(true) : Promise.resolve()).then(() => {
                  setConfiguring(false);
                  setTouring(null);
                  sim.setPlaying(false);
                  setStarted(false);
                });
              }}
              onReset={() => {
                sim.reset();
                pick(null);
                setConfiguring(false);
                setNotice(`${sim.world.city} is back at Day 1. Press play to begin.`);
              }}
              onHome={() => void goHome()}
              onClose={() => setConfiguring(false)}
              onTour={() => {
                setConfiguring(false);
                goStep(0);
              }}
            />
          )}
          {started && (touring !== null || offering) && (
            <Suspense fallback={null}>
              <Tour
                sim={sim}
                step={touring}
                to={listener}
                watching={following || picked?.kind === 'resident'}
                still={settings.motion === 'reduced'}
                onStep={goStep}
                onEnd={endTour}
                onExample={(text) => {
                  setDraft(text);
                  setChatting(listener);
                }}
              />
            </Suspense>
          )}
        </Root>
      </BranchContext.Provider>
    </MotionProvider>
  );
}
