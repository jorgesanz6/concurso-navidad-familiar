import React, { useEffect, useState } from 'react';
import { BankSummary, GameState } from './types';
import { subscribeState } from './utils/sync';
import { Snowfall } from './components/Snowfall';
import { HomeLanding } from './components/HomeLanding';
import { AdminPanel } from './components/AdminPanel';
import { TvDisplay } from './components/TvDisplay';
import { MobileBuzzer } from './components/MobileBuzzer';

const INITIAL_SUMMARY: BankSummary = {
  totalTrivial: 0,
  byCategory: {},
  totalPasapalabra: 0,
};

export function App() {
  const [route, setRoute] = useState<string>(() => window.location.pathname);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [bankSummary, setBankSummary] = useState<BankSummary>(INITIAL_SUMMARY);

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const unsub = subscribeState(
      (s) => setGameState(s),
      (sum) => setBankSummary(sum)
    );
    fetch('/api/questions/summary')
      .then((r) => r.json())
      .then((d) => setBankSummary(d))
      .catch(() => {});
    return unsub;
  }, []);

  const navigate = (path: '/admin' | '/tv') => {
    window.history.pushState({}, '', path);
    setRoute(path);
  };

  return (
    <>
      <Snowfall />
      {route === '/admin' ? (
        gameState ? (
          <AdminPanel
            state={gameState}
            bankSummary={bankSummary}
            onLocalStateChange={setGameState}
          />
        ) : (
          <div style={{ padding: 40, textAlign: 'center', position: 'relative', zIndex: 10 }}>
            Cargando panel de moderador...
          </div>
        )
      ) : route === '/tv' ? (
        gameState ? (
          <TvDisplay state={gameState} />
        ) : (
          <div style={{ padding: 40, textAlign: 'center', position: 'relative', zIndex: 10 }}>
            Conectando con el concurso...
          </div>
        )
      ) : route === '/pulsador' ? (
        gameState ? (
          <MobileBuzzer state={gameState} />
        ) : (
          <div style={{ padding: 40, textAlign: 'center', position: 'relative', zIndex: 10 }}>
            Conectando pulsador...
          </div>
        )
      ) : (
        <HomeLanding
          onNavigate={navigate}
          familyName={gameState?.familyName?.trim() || 'Familia Blanco'}
        />
      )}
    </>
  );
}

export default App;
