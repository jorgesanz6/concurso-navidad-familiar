import React, { useEffect, useState } from 'react';
import { GameState } from '../types';

interface MobileBuzzerProps {
  state: GameState;
}

const STORAGE_KEY = 'navidad_buzzer_team_id';

export const MobileBuzzer: React.FC<MobileBuzzerProps> = ({ state }) => {
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [submitting, setSubmitting] = useState(false);

  const selectedTeam = state.teams.find((t) => t.id === selectedTeamId) || null;

  useEffect(() => {
    if (selectedTeamId && !selectedTeam && state.teams.length > 0) {
      // Wait if teams haven't synced; otherwise keep until user changes
    }
  }, [selectedTeamId, selectedTeam, state.teams.length]);

  const chooseTeam = (teamId: string) => {
    setSelectedTeamId(teamId);
    try {
      localStorage.setItem(STORAGE_KEY, teamId);
    } catch {
      // ignore
    }
  };

  const clearTeam = () => {
    setSelectedTeamId('');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const t = state.trivial;
  const buzzResults = t.buzzResults || [];
  const myBuzz = selectedTeam ? buzzResults.find((r) => r.teamId === selectedTeam.id) : undefined;
  const winnerBuzz = buzzResults.find((r) => r.isWinner);

  const isTrivial = state.phase === 'trivial' && !state.halftimeActive && !state.wheelSpinning && !state.coinFlipActive;
  const isBuzzerOpen = isTrivial && t.stage === 'buzzer_open' && !t.activeTeamId;
  const isGraceWindow =
    isTrivial &&
    t.stage === 'team_answering' &&
    Boolean(t.activeTeamId) &&
    t.activeTeamId !== selectedTeam?.id &&
    !myBuzz &&
    t.timerRemaining >= 27;

  const canPress = Boolean(selectedTeam) && !submitting && (isBuzzerOpen || isGraceWindow);
  const isMyTurn = Boolean(selectedTeam) && isTrivial && t.activeTeamId === selectedTeam?.id;
  const isReboundForMe = isMyTurn && t.stage === 'rebound_answering';

  const handleBuzz = async () => {
    if (!selectedTeam || !canPress) return;
    setSubmitting(true);
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(90);
      }
      await fetch('/api/buzz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId: selectedTeam.id }),
      });
    } catch {
      // ignore network hiccup
    } finally {
      window.setTimeout(() => setSubmitting(false), 250);
    }
  };

  const familyName = state.familyName?.trim() || 'Familia Blanco';

  if (!selectedTeam) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          padding: '24px 18px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 18,
          position: 'relative',
          zIndex: 10,
          touchAction: 'manipulation',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#d4af37', marginBottom: 6 }}>
            Pulsador Móvil · {familyName}
          </div>
          <h1 className="font-festive gold-title" style={{ margin: 0, fontSize: '2.1rem' }}>
            Elige tu Equipo
          </h1>
          <p style={{ margin: '6px 0 0', color: '#9cb0a8', fontSize: '0.95rem' }}>
            Este móvil funcionará como pulsador oficial del equipo seleccionado.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 420 }}>
          {state.teams.map((team, idx) => (
            <button
              key={team.id}
              onClick={() => chooseTeam(team.id)}
              className="festive-card"
              style={{
                padding: '18px 20px',
                textAlign: 'left',
                cursor: 'pointer',
                border: '1.5px solid rgba(212, 175, 55, 0.45)',
                borderLeft: `6px solid ${idx % 2 === 0 ? '#be123c' : '#0284c7'}`,
                color: '#f8f5ee',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div>
                <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>{team.name}</div>
                {team.participants.length > 0 && (
                  <div style={{ fontSize: '0.88rem', color: '#9cb0a8', marginTop: 3 }}>
                    {team.participants.join(' · ')}
                  </div>
                )}
              </div>
              <span style={{ fontSize: '1.2rem', color: '#ecd06f', fontWeight: 800 }}>→</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Visual states for the giant button
  let buttonBg = 'radial-gradient(circle at 35% 30%, #1e3a2f, #0d2019 75%)';
  let buttonBorder = '4px solid rgba(212, 175, 55, 0.35)';
  let buttonShadow = '0 14px 36px rgba(0, 0, 0, 0.45)';
  let mainText = 'ESPERANDO';
  let subText = state.wheelSpinning
    ? 'Girando ruleta...'
    : state.coinFlipActive
      ? 'Lanzando moneda...'
      : state.halftimeActive
        ? 'Descanso de mitad de partida'
        : state.phase !== 'trivial'
          ? 'Atento a la TV'
          : 'Espera a la siguiente pregunta';

  if (canPress) {
    buttonBg = 'radial-gradient(circle at 35% 28%, #e11d48, #9f1239 65%, #4c0519)';
    buttonBorder = '5px solid #ecd06f';
    buttonShadow = '0 0 42px rgba(225, 29, 72, 0.65), 0 18px 40px rgba(0,0,0,0.55)';
    mainText = '¡PULSAR!';
    subText = isBuzzerOpen
      ? `Pulsa rápido · ${t.timerRemaining}s`
      : '¡Pulsa para registrar tu tiempo!';
  } else if (isReboundForMe) {
    buttonBg = 'radial-gradient(circle at 35% 28%, #ea580c, #9a3412 70%, #431407)';
    buttonBorder = '5px solid #fdba74';
    buttonShadow = '0 0 38px rgba(234, 88, 12, 0.6)';
    mainText = '¡REBOTE!';
    subText = `Vuestro turno de rebote · ${t.timerRemaining}s`;
  } else if (isMyTurn) {
    buttonBg = 'radial-gradient(circle at 35% 28%, #d97706, #92400e 70%, #451a03)';
    buttonBorder = '5px solid #fde68a';
    buttonShadow = '0 0 38px rgba(251, 191, 36, 0.55)';
    mainText = '¡VUESTRO TURNO!';
    subText = myBuzz
      ? `Pulsasteis en ${(myBuzz.reactionMs / 1000).toFixed(2)}s · ${t.timerRemaining}s`
      : `Responded en voz alta · ${t.timerRemaining}s`;
  } else if (isTrivial && t.activeTeamId && t.activeTeamId !== selectedTeam.id) {
    const rivalName = state.teams.find((tm) => tm.id === t.activeTeamId)?.name || 'Equipo rival';
    mainText = 'TURNO RIVAL';
    if (myBuzz && !myBuzz.isWinner) {
      subText = `Llegasteis a +${(myBuzz.deltaMs / 1000).toFixed(2)}s de ${rivalName}`;
    } else if (winnerBuzz) {
      subText = `${rivalName} pulsó en ${(winnerBuzz.reactionMs / 1000).toFixed(2)}s`;
    } else {
      subText = `Responde ${rivalName}`;
    }
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        padding: '16px 16px 26px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 16,
        position: 'relative',
        zIndex: 10,
        touchAction: 'manipulation',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      {/* Top Team Header */}
      <header
        className="festive-card"
        style={{
          width: '100%',
          maxWidth: 460,
          padding: '12px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#d4af37' }}>
            {familyName}
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f8f5ee' }}>{selectedTeam.name}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            className="tabular-nums"
            style={{
              padding: '6px 12px',
              borderRadius: 10,
              background: 'rgba(212, 175, 55, 0.16)',
              border: '1px solid rgba(212, 175, 55, 0.45)',
              fontWeight: 800,
              fontSize: '1.15rem',
              color: '#ecd06f',
            }}
          >
            {selectedTeam.score} pts
          </div>
          <button
            className="btn btn-slate"
            style={{ padding: '6px 10px', fontSize: '0.78rem' }}
            onClick={clearTeam}
          >
            Cambiar
          </button>
        </div>
      </header>

      {/* Giant Tactile Buzzer */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, width: '100%' }}>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            handleBuzz();
          }}
          disabled={!canPress}
          style={{
            width: 'min(74vw, 290px)',
            height: 'min(74vw, 290px)',
            borderRadius: '50%',
            background: buttonBg,
            border: buttonBorder,
            boxShadow: buttonShadow,
            color: '#ffffff',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            cursor: canPress ? 'pointer' : 'default',
            opacity: canPress || isMyTurn ? 1 : 0.72,
            transition: 'transform 0.08s ease, box-shadow 0.2s ease',
            transform: submitting ? 'scale(0.95)' : 'scale(1)',
            WebkitTapHighlightColor: 'transparent',
            padding: 20,
            textAlign: 'center',
          }}
        >
          <span style={{ fontSize: 'clamp(1.6rem, 6.5vw, 2.25rem)', fontWeight: 900, letterSpacing: '0.04em', lineHeight: 1.1 }}>
            {mainText}
          </span>
        </button>

        <div style={{ textAlign: 'center', maxWidth: 340 }}>
          <div style={{ fontSize: '1.08rem', fontWeight: 700, color: '#f8f5ee' }}>{subText}</div>
        </div>
      </main>

      {/* Live Buzz Comparison */}
      <footer style={{ width: '100%', maxWidth: 460, minHeight: 46 }}>
        {buzzResults.length > 0 && (
          <div
            className="festive-card"
            style={{
              padding: '10px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#9cb0a8' }}>
              Tiempos de pulsación
            </div>
            {buzzResults.map((r, idx) => (
              <div
                key={r.teamId}
                className="tabular-nums"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.94rem',
                  fontWeight: r.isWinner ? 800 : 600,
                  color: r.isWinner ? '#ecd06f' : '#cbd5e1',
                }}
              >
                <span>
                  {idx + 1}º {r.teamName}
                </span>
                <span>
                  {(r.reactionMs / 1000).toFixed(2)} s
                  {!r.isWinner && r.deltaMs > 0 ? ` (+${(r.deltaMs / 1000).toFixed(2)} s)` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </footer>
    </div>
  );
};
