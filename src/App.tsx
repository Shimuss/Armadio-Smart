import { useState } from 'react';
import { onboarded, Onboarding } from './Onboarding';
import { OutfitEditor } from './OutfitEditor';
import { Profile } from './Profile';
import { StoreProvider, useStore } from './store';
import { FeedbackProvider, haptic, Icon } from './ui';
import { Wardrobe } from './Wardrobe';

type Tab = 'armadio' | 'outfit' | 'profilo';
const TABS = [
  ['armadio', 'Armadio', 'hanger'],
  ['outfit', 'Outfit', 'outfit'],
  ['profilo', 'Profilo', 'user'],
] as const;

function Shell() {
  const { ready } = useStore();
  const [tab, setTab] = useState<Tab>('armadio');
  const [outfitId, setOutfitId] = useState<string | null>(null);
  const [intro, setIntro] = useState(() => !onboarded());

  if (!ready) return <div className="splash" aria-busy="true"><Icon name="hanger" size={48} /></div>;
  if (intro) return <Onboarding onDone={() => setIntro(false)} />;

  const go = (k: Tab) => { if (k !== tab) haptic(5); setTab(k); window.scrollTo(0, 0); };
  const idx = TABS.findIndex(([k]) => k === tab);

  return (
    <div className="app">
      <main key={tab} className="tab-enter">
        {tab === 'armadio' && <Wardrobe />}
        {tab === 'outfit' && <OutfitEditor outfitId={outfitId} onOpen={setOutfitId} onSaved={() => {}} />}
        {tab === 'profilo' && <Profile onOpenOutfit={(id) => { setOutfitId(id); go('outfit'); }} onNewOutfit={() => { setOutfitId(null); go('outfit'); }} />}
      </main>
      <nav className="tabbar" aria-label="Sezioni">
        <div className="tabbar-inner" style={{ ['--i' as string]: idx }}>
          <span className="tab-pill" aria-hidden="true" />
          {TABS.map(([k, label, icon]) => (
            <button key={k} className={tab === k ? 'tab on' : 'tab'} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
              <Icon name={icon} size={22} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return <FeedbackProvider><StoreProvider><Shell /></StoreProvider></FeedbackProvider>;
}
