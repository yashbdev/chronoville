import { useCallback, useEffect, useState } from 'react';
import FloatingNav from './components/nav/FloatingNav';
import Hero from './components/Hero/Hero';
import About from './components/sections/About';
import Citizens from './components/sections/Citizens';
import Compare from './components/sections/Compare';
import Decisions from './components/sections/Decisions';
import Faq from './components/sections/Faq';
import Features from './components/sections/Features';
import FinalCta from './components/sections/FinalCta';
import Footer from './components/sections/Footer';
import HowItWorks from './components/sections/HowItWorks';
import ProfilePanel from './components/sections/ProfilePanel';
import TimeTravel from './components/sections/TimeTravel';
import type { ResidentId } from './data/residents';
import { MotionProvider } from './hooks/MotionProvider';
import { SimProvider } from './sim/SimProvider';
import { ProfileContext } from './sim/ui';
import './styles/sections.css';
import './styles/controls.css';
import './styles/scenes3d.css';

export default function App() {
  const [profile, setProfile] = useState<ResidentId | null>(null);
  const [lastProfile, setLastProfile] = useState<ResidentId | null>(null);
  const openProfile = useCallback((id: ResidentId) => {
    setProfile(id);
    setLastProfile(id);
  }, []);

  // A link straight to a section should still land there after the app renders.
  useEffect(() => {
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <MotionProvider>
      <SimProvider>
        <ProfileContext.Provider value={openProfile}>
          <FloatingNav />
          <main>
            <div className="page-frame">
              <Hero />
            </div>
            <Citizens selected={lastProfile} active={profile} />
            <Decisions />
            <TimeTravel />
            <Compare />
            <HowItWorks />
            <Features />
            <About />
            <Faq />
            <FinalCta />
          </main>
          <Footer />
          {profile && (
            <ProfilePanel id={profile} onSelect={openProfile} onClose={() => setProfile(null)} />
          )}
        </ProfileContext.Provider>
      </SimProvider>
    </MotionProvider>
  );
}
