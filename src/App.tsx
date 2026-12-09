import { useState } from 'react';
import { OutfitEditor } from './OutfitEditor';
import { Profile } from './Profile';
import { StoreProvider, useStore } from './store';
import { Icon } from './ui';
import { Wardrobe } from './Wardrobe';

type Tab = 'armadio' | 'outfit' | 'profilo';

function Shell() {
  const { ready } = useStore();
  const [tab, setTab] = useState<Tab>('armadio');
  const [outfitId, setOutfitId] = useState<string | null>(null);

  if (!ready) return <div className="splash" aria-busy="true" />;

  return (
    <div className="app">
      <main>
        {tab === 'armadio' && <Wardrobe />}
        {tab === 'outfit' && <OutfitEditor outfitId={outfitId} onOpen={setOutfitId} onSaved={() => {}} />}
        {tab === 'profilo' && <Profile onOpenOutfit={(id) => { setOutfitId(id); setTab('outfit'); }} />}
      </main>
      <nav className="tabbar" aria-label="Sezioni">
        {([
          ['armadio', 'Armadio', 'hanger'],
          ['outfit', 'Outfit', 'outfit'],
          ['profilo', 'Profilo', 'user'],
        ] as const).map(([k, label, icon]) => (
          <button key={k} className={tab === k ? 'tab on' : 'tab'} aria-current={tab === k ? 'page' : undefined}
            onClick={() => { setTab(k); window.scrollTo(0, 0); }}>
            <Icon name={icon} size={24} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  return <StoreProvider><Shell /></StoreProvider>;
}
