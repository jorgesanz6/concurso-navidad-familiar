import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GameState, Lang, OptionKey, PasapalabraQuestion, Team, TrivialQuestion } from '../types';
import { TrivialWheel } from './TrivialWheel';
import { FlagIcon } from './FlagIcon';
import { soundEngine } from '../utils/sound';

interface TvDisplayProps {
  state: GameState;
}

const VOWELS = ['A', 'E', 'I', 'O', 'U'] as const;
const LANG_LABELS: Record<string, string> = {
  ES: 'Español',
  EN: 'English',
  PT: 'Português',
};

const resolveImageUrl = (img?: string) => {
  if (!img) return null;
  if (/^https?:\/\//i.test(img)) return img;
  return `/api/images/${encodeURIComponent(img)}`;
};

const CircularClock: React.FC<{ remaining: number; total: number }> = ({ remaining, total }) => {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const offset = circumference * (1 - ratio);
  const urgent = remaining <= 5 && remaining > 0;

  return (
    <div style={{ position: 'relative', width: 76, height: 76, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width="76" height="76" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="38" cy="38" r={radius} fill="rgba(0,0,0,0.45)" stroke="rgba(255,255,255,0.14)" strokeWidth="6" />
        <circle
          cx="38"
          cy="38"
          r={radius}
          fill="none"
          stroke={urgent ? '#ef4444' : '#fbbf24'}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.35s linear, stroke 0.25s ease' }}
        />
      </svg>
      <span
        style={{
          position: 'absolute',
          fontSize: '1.55rem',
          fontWeight: 900,
          color: urgent ? '#f87171' : '#fefce8',
        }}
      >
        {remaining}
      </span>
    </div>
  );
};

export const TvDisplay: React.FC<TvDisplayProps> = ({ state }) => {
  const [pasaBank, setPasaBank] = useState<PasapalabraQuestion[]>([]);
  const [prevAudioTestTick, setPrevAudioTestTick] = useState<number>(state.audioTestTick || 0);
  const [scorePopups, setScorePopups] = useState<{ id: number; teamId: string; delta: number }[]>([]);
  const prevScoresRef = useRef<Record<string, number>>({});
  const prevBuzzTickRef = useRef<number>(state.trivial.buzzTick || 0);

  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => {
        const colors = ['#ecd06f', '#d4af37', '#f8f5ee', '#9f1239'];
        return {
          id: i,
          left: `${(i * 29) % 100}%`,
          duration: `${4.2 + ((i * 7) % 5)}s`,
          delay: `${-((i * 3) % 6)}s`,
          color: colors[i % colors.length],
        };
      }),
    []
  );

  // Auto-unlock TV audio on load and on any click/keypress (e.g. F11); sound is always active
  useEffect(() => {
    soundEngine.setMuted(false);
    const tryUnlock = async () => {
      await soundEngine.unlock();
    };
    tryUnlock();
    window.addEventListener('pointerdown', tryUnlock, { passive: true });
    window.addEventListener('keydown', tryUnlock, { passive: true });
    window.addEventListener('click', tryUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', tryUnlock);
      window.removeEventListener('keydown', tryUnlock);
      window.removeEventListener('click', tryUnlock);
    };
  }, []);

  useEffect(() => {
    fetch('/api/questions')
      .then((r) => r.json())
      .then((d) => {
        if (d.pasapalabra) setPasaBank(d.pasapalabra);
      })
      .catch(() => {});
  }, [state.phase]);

  useEffect(() => {
    soundEngine.setMuted(false);
  }, []);

  useEffect(() => {
    const tick = state.trivial.buzzTick || 0;
    if (tick > prevBuzzTickRef.current) {
      soundEngine.playBuzzer();
    }
    prevBuzzTickRef.current = tick;
  }, [state.trivial.buzzTick]);

  // Floating score delta popups when team scores change
  useEffect(() => {
    const prevMap = prevScoresRef.current;
    const newPopups: { id: number; teamId: string; delta: number }[] = [];
    for (const tm of state.teams) {
      if (prevMap[tm.id] !== undefined && prevMap[tm.id] !== tm.score) {
        newPopups.push({ id: Date.now() + Math.random(), teamId: tm.id, delta: tm.score - prevMap[tm.id] });
      }
      prevMap[tm.id] = tm.score;
    }
    if (newPopups.length > 0) {
      setScorePopups((curr) => [...curr, ...newPopups]);
      window.setTimeout(() => {
        const ids = new Set(newPopups.map((p) => p.id));
        setScorePopups((curr) => curr.filter((p) => !ids.has(p.id)));
      }, 1500);
    }
  }, [state.teams]);

  // Audio test chime on TV when moderator clicks "Probar Sonido en TV"
  useEffect(() => {
    const currTick = state.audioTestTick || 0;
    if (currTick > prevAudioTestTick) {
      soundEngine.playCategoryReveal();
      setPrevAudioTestTick(currTick);
    }
  }, [state.audioTestTick, prevAudioTestTick]);

  // Urgent tick in last 5 seconds
  useEffect(() => {
    if (
      state.phase === 'trivial' &&
      state.trivial.timerRunning &&
      state.trivial.timerRemaining > 0 &&
      state.trivial.timerRemaining <= 5
    ) {
      soundEngine.playTick(true);
    }
  }, [state.trivial.timerRemaining, state.trivial.timerRunning, state.phase]);

  const renderQuestionText = (q: TrivialQuestion, compact = false) => {
    if (state.tvLangMode === 'ALL') {
      const langs: { code: Lang; text: string }[] = [
        { code: 'PT', text: q.pregunta_pt },
        { code: 'ES', text: q.pregunta_es },
        { code: 'EN', text: q.pregunta_en },
      ];
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 5 : 11 }}>
          {langs.map((item) => (
            <div
              key={item.code}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                fontSize: compact ? 'clamp(1.02rem, 1.45vw, 1.32rem)' : 'clamp(1.2rem, 1.85vw, 1.58rem)',
                fontWeight: 700,
                lineHeight: compact ? 1.24 : 1.32,
                color: '#f8f5ee',
              }}
            >
              <FlagIcon lang={item.code} size={compact ? 24 : 28} />
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      );
    }
    const key = `pregunta_${state.tvLangMode.toLowerCase()}` as keyof TrivialQuestion;
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          fontSize: compact ? 'clamp(1.35rem, 2.2vw, 1.95rem)' : 'clamp(1.7rem, 2.8vw, 2.4rem)',
          fontWeight: 700,
          lineHeight: 1.28,
          color: '#f8f5ee',
        }}
      >
        <FlagIcon lang={state.tvLangMode as Lang} size={34} />
        <span>{String(q[key])}</span>
      </div>
    );
  };

  const renderOptionText = (q: TrivialQuestion, opt: OptionKey) => {
    const l = opt.toLowerCase();
    if (state.tvLangMode === 'ALL') {
      const langs: { code: Lang; text: string }[] = [
        { code: 'PT', text: String(q[`opcion_${l}_pt` as keyof TrivialQuestion]) },
        { code: 'ES', text: String(q[`opcion_${l}_es` as keyof TrivialQuestion]) },
        { code: 'EN', text: String(q[`opcion_${l}_en` as keyof TrivialQuestion]) },
      ];
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {langs.map((item) => (
            <div
              key={item.code}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 'clamp(0.98rem, 1.35vw, 1.16rem)',
                fontWeight: 600,
                lineHeight: 1.25,
                color: '#f8f5ee',
              }}
            >
              <FlagIcon lang={item.code} size={22} />
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      );
    }
    const field = `opcion_${l}_${state.tvLangMode.toLowerCase()}` as keyof TrivialQuestion;
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          fontSize: 'clamp(1.2rem, 1.9vw, 1.55rem)',
          fontWeight: 600,
          lineHeight: 1.25,
          color: '#f8f5ee',
        }}
      >
        <FlagIcon lang={state.tvLangMode as Lang} size={24} />
        <span>{String(q[field])}</span>
      </div>
    );
  };

  const renderTeamPodium = (team: Team, idx: number, alignRight = false) => {
    const hasActive = state.phase === 'trivial' && state.trivial.activeTeamId !== null;
    const isThisActive = state.phase === 'trivial' && state.trivial.activeTeamId === team.id;
    const isReboundStage = state.trivial.stage === 'rebound_answering';
    const isAssigned = state.phase === 'trivial' && state.assignedTeamId === team.id;

    let cls = `tv-podium podium-${idx % 4}`;
    if (isThisActive) cls += isReboundStage ? ' active-rebound' : ' active-turn';
    else if (hasActive) cls += ' inactive-turn';
    if (isAssigned) cls += ' assigned-turn';

    const infoBlock = (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          minWidth: 0,
          alignItems: alignRight ? 'flex-end' : 'flex-start',
          textAlign: alignRight ? 'right' : 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: alignRight ? 'flex-end' : 'flex-start' }}>
          <span style={{ fontSize: 'clamp(1.3rem, 2.1vw, 1.75rem)', fontWeight: 800, color: '#f8f5ee' }}>
            {team.name}
          </span>
          {isThisActive && (
            <span
              style={{
                fontSize: '0.74rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                padding: '4px 11px',
                borderRadius: 999,
                background: isReboundStage ? '#c2410c' : '#d4af37',
                color: isReboundStage ? '#ffffff' : '#111815',
              }}
            >
              {isReboundStage ? 'Rebote · 10s' : 'En turno'}
            </span>
          )}
          {isAssigned && !isThisActive && (
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                padding: '3px 9px',
                borderRadius: 999,
                border: '1px solid rgba(236, 208, 111, 0.7)',
                background: 'rgba(212, 175, 55, 0.16)',
                color: '#ecd06f',
              }}
            >
              Asignación
            </span>
          )}
        </div>
        {team.participants.length > 0 && (
          <div style={{ fontSize: '0.92rem', color: '#9cb0a8', fontWeight: 500 }}>
            {team.participants.join(' · ')}
          </div>
        )}
      </div>
    );

    const teamPopups = scorePopups.filter((p) => p.teamId === team.id);
    const scoreBlock = (
      <div style={{ position: 'relative' }}>
        {teamPopups.map((p) => (
          <div key={p.id} className={`score-float-delta ${p.delta >= 0 ? 'positive' : 'negative'}`}>
            {p.delta > 0 ? `+${p.delta}` : p.delta}
          </div>
        ))}
        <div className="tv-score-pill">{team.score}</div>
      </div>
    );

    return (
      <div key={team.id} className={cls}>
        {alignRight ? (
          <>
            {scoreBlock}
            {infoBlock}
          </>
        ) : (
          <>
            {infoBlock}
            {scoreBlock}
          </>
        )}
      </div>
    );
  };

  const activeTeam = state.teams.find((t) => t.id === state.trivial.activeTeamId);
  const activeTeamIndex = state.teams.findIndex((t) => t.id === state.trivial.activeTeamId);
  const t = state.trivial;
  const isReboundStage = t.stage === 'rebound_answering';
  const familyName = state.familyName?.trim() || 'Familia Blanco';

  // Soft stage spotlight position (no hard edges!)
  const spotlightX =
    activeTeamIndex >= 0 && state.teams.length > 1
      ? state.teams.length === 2
        ? activeTeamIndex === 0
          ? '18%'
          : '82%'
        : `${((activeTeamIndex + 0.5) / state.teams.length) * 100}%`
      : '50%';

  const showConfetti = Boolean(state.trivialWinnerTeamId) || state.phase === 'podium';

  return (
    <div className="tv-viewport-shell">
      {showConfetti && (
        <div className="tv-confetti-layer" aria-hidden="true">
          {confettiPieces.map((c) => (
            <span
              key={c.id}
              className="confetti-piece"
              style={{
                left: c.left,
                backgroundColor: c.color,
                animationDuration: c.duration,
                animationDelay: c.delay,
              }}
            />
          ))}
        </div>
      )}
      {/* Soft Studio Spotlight */}
      {state.phase === 'trivial' && activeTeamIndex >= 0 && (
        <div
          className="tv-stage-spotlight"
          aria-hidden="true"
          style={{
            background: isReboundStage
              ? `radial-gradient(circle at ${spotlightX} 16%, rgba(249, 115, 22, 0.34) 0%, rgba(249, 115, 22, 0.1) 34%, transparent 64%)`
              : `radial-gradient(circle at ${spotlightX} 16%, rgba(251, 191, 36, 0.28) 0%, rgba(251, 191, 36, 0.08) 34%, transparent 64%)`,
          }}
        />
      )}

      {/* BROADCAST HEADER */}
      {(state.phase === 'trivial' || state.phase === 'pasapalabra') && state.teams.length === 2 ? (
        <header className="tv-broadcast-header">
          {renderTeamPodium(state.teams[0], 0, false)}
          <div className="tv-crest">
            <div style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#9cb0a8', marginBottom: 2 }}>
              Navidad
            </div>
            <div className="font-festive gold-title" style={{ fontSize: '1.55rem', fontWeight: 700, lineHeight: 1.1 }}>
              {familyName}
            </div>
            {state.phase === 'trivial' && t.activeQuestion && !state.wheelSpinning && (
              <div style={{ marginTop: 8 }}>
                <CircularClock remaining={t.timerRemaining} total={t.timerTotal} />
              </div>
            )}
          </div>
          {renderTeamPodium(state.teams[1], 1, true)}
        </header>
      ) : (
        <header style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
          <div className="tv-crest" style={{ width: 'fit-content', padding: '12px 36px' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#9cb0a8', marginBottom: 2 }}>
              Edición Especial
            </div>
            <div className="font-festive gold-title" style={{ fontSize: '2rem', fontWeight: 700 }}>
              La Navidad de la {familyName}
            </div>
          </div>
          {(state.phase === 'trivial' || state.phase === 'pasapalabra') && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, width: '100%' }}>
              {state.teams.map((team, idx) => renderTeamPodium(team, idx, false))}
            </div>
          )}
        </header>
      )}

      {/* TV HDMI & AUDIO TEST OVERLAY */}
      {state.testMode ? (
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
          <div className="tv-question-stage" style={{ maxWidth: 880, width: '100%', padding: '38px 44px', textAlign: 'center', alignItems: 'center', gap: 22 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#d4af37' }}>
              Calibración de Plató · HDMI y Audio
            </div>
            <h1 className="font-festive gold-title" style={{ fontSize: 'clamp(2.4rem, 4.5vw, 3.6rem)', margin: 0 }}>
              Prueba de Emisión en Televisión
            </h1>

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
              <div style={{ padding: '12px 22px', borderRadius: 12, background: 'rgba(4, 120, 87, 0.2)', border: '1px solid #059669', fontWeight: 700 }}>
                Sincronización: Conectada
              </div>
              <div
                style={{
                  padding: '12px 22px',
                  borderRadius: 12,
                  background: 'rgba(4, 120, 87, 0.2)',
                  border: '1px solid #059669',
                  fontWeight: 700,
                }}
              >
                Audio en TV: Siempre activo
              </div>
            </div>

            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', justifyContent: 'center', padding: '10px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.15rem', fontWeight: 600 }}>
                <FlagIcon lang="PT" size={30} /> Português
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.15rem', fontWeight: 600 }}>
                <FlagIcon lang="ES" size={30} /> Castellano
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.15rem', fontWeight: 600 }}>
                <FlagIcon lang="EN" size={30} /> English
              </div>
            </div>

            <p style={{ margin: 0, color: '#9cb0a8', fontSize: '1rem', maxWidth: 640, lineHeight: 1.55 }}>
              Pulsa <strong>F11</strong> para pantalla completa en la TV. Asegúrate de que el portátil está en modo{' '}
              <strong>Extender pantalla</strong> (no Duplicar) para que los participantes no vean las respuestas.
            </p>
          </div>
        </main>
      ) : state.rulesOpen ? (() => {
        const rulesLang: Lang = state.rulesLang || 'PT';
        const copy = {
          PT: {
            kicker: 'Regras Oficiais · Dinâmica do Jogo',
            title: 'Regulamento do Concurso',
            langLabel: 'Português',
            points: [
              { val: '+10 pts', title: 'Acerto direto', sub: 'Quem apertou ou moeda', color: '#34d399' },
              { val: '−5 pts', title: 'Erro ou tempo', sub: 'Passa ao rebote', color: '#f87171' },
              { val: '+5 / 0', title: 'Rebote (10s)', sub: '+5 se acertar · 0 se errar', color: '#fbbf24' },
              { val: '50 pts', title: 'Intervalo', sub: 'Pausa de 5 minutos', color: '#ecd06f' },
              { val: '100 pts', title: 'Vitória', sub: 'Classifica para a final', color: '#ecd06f' },
            ],
            phase1Title: 'Fase 1 · Trivial com Roleta',
            phase1Items: [
              '5 categorias sorteadas na roleta: Cultura, Esportes, Geografia, História e Ciências.',
              'Perguntas e opções aparecem juntas nos 3 idiomas (PT, ES e EN). ~1 em cada 4 traz uma foto.',
              'Cada equipe usa um celular como botão via Wi-Fi (QR): o mais rápido vence e a TV mostra os tempos em segundos.',
              'Botão aberto (30s) → Resposta (30s) → Tensão laranja (5s) → Rebote automático (10s).',
              'Moeda na TV: só é lançada se ninguém apertar em 30s; o time sorteado responde obrigatoriamente em 30s.',
            ],
            phase2Title: 'Fase 2 · Pasapalabra Final & Pódio',
            phase2Items: [
              'Os integrantes do time campeão competem individualmente no Rosco de 5 vogais (A · E · I · O · U).',
              'Cada jogador escolhe o idioma (PT, ES ou EN) e tem 60 segundos após a contagem 3, 2, 1.',
              'Pode dizer "Pasapalabra" para pular e voltar depois se sobrar tempo.',
              'Pódio Final: vence quem tiver mais acertos (/5). Em caso de empate, ganha quem usar menos segundos.',
            ],
          },
          ES: {
            kicker: 'Reglamento Oficial · Dinámica del Juego',
            title: 'Normas del Concurso',
            langLabel: 'Castellano',
            points: [
              { val: '+10 pts', title: 'Acierto directo', sub: 'Pulsador o moneda', color: '#34d399' },
              { val: '−5 pts', title: 'Fallo o tiempo', sub: 'Pasa a rebote', color: '#f87171' },
              { val: '+5 / 0', title: 'Rebote (10s)', sub: '+5 si acierta · 0 si falla', color: '#fbbf24' },
              { val: '50 pts', title: 'Descanso', sub: 'Pausa de 5 minutos', color: '#ecd06f' },
              { val: '100 pts', title: 'Victoria', sub: 'Pasa al Pasapalabra', color: '#ecd06f' },
            ],
            phase1Title: 'Fase 1 · Trivial con Ruleta',
            phase1Items: [
              '5 categorías en la ruleta: Cultura, Deportes, Geografía, Historia y Ciencias.',
              'Preguntas y opciones salen a la vez en 3 idiomas (PT, ES y EN). ~1 de cada 4 incluye foto.',
              'Cada equipo usa su móvil como pulsador por Wi-Fi (QR): el más rápido gana y la TV muestra los tiempos en segundos.',
              'Pulsador abierto (30s) → Respuesta (30s) → Tensión naranja (5s) → Rebote automático (10s).',
              'Moneda en TV: solo se lanza si nadie pulsa en 30s; el equipo elegido responde obligatoriamente en 30s.',
            ],
            phase2Title: 'Fase 2 · Pasapalabra Final y Podio',
            phase2Items: [
              'Los integrantes del equipo ganador compiten de forma individual en el Rosco de 5 vocales (A · E · I · O · U).',
              'Cada jugador elige su idioma (PT, ES o EN) y tiene 60 segundos tras la cuenta atrás 3, 2, 1.',
              'Puede decir "Pasapalabra" para saltar y volver después si le sobra tiempo.',
              'Podio Final: gana quien logre más aciertos (/5). En caso de empate, gana quien tarde menos segundos.',
            ],
          },
          EN: {
            kicker: 'Official Rules · How to Play',
            title: 'Quiz Show Rules',
            langLabel: 'English',
            points: [
              { val: '+10 pts', title: 'Direct Hit', sub: 'Buzzer or coin flip', color: '#34d399' },
              { val: '−5 pts', title: 'Miss / Timeout', sub: 'Triggers rebound', color: '#f87171' },
              { val: '+5 / 0', title: 'Rebound (10s)', sub: '+5 if right · 0 if wrong', color: '#fbbf24' },
              { val: '50 pts', title: 'Halftime', sub: '5-minute break', color: '#ecd06f' },
              { val: '100 pts', title: 'Victory', sub: 'Advances to Finale', color: '#ecd06f' },
            ],
            phase1Title: 'Phase 1 · Wheel Trivial',
            phase1Items: [
              '5 wheel categories: Culture, Sports, Geography, History, and Science.',
              'Questions and options appear in all 3 languages (PT, ES, EN) at once. ~1 in 4 includes a photo.',
              'Each team uses a phone as a Wi-Fi buzzer (QR): the fastest tap wins and the TV shows reaction times in seconds.',
              'Open buzzer (30s) → Answer (30s) → Orange tension (5s) → Automatic rebound (10s).',
              'Coin Flip: only triggered if neither team buzzes within 30s; the selected team must answer in 30s.',
            ],
            phase2Title: 'Phase 2 · Final Rosco & Podium',
            phase2Items: [
              'Members of the winning team compete individually in a 5-vowel Rosco (A · E · I · O · U).',
              'Each player chooses their language (PT, ES, or EN) and gets 60 seconds after a 3-2-1 countdown.',
              'Say "Pasapalabra" to skip a letter and return to it if time remains.',
              'Final Podium: most correct answers (/5) wins. Tie-breaker goes to the fewest seconds used.',
            ],
          },
        }[rulesLang];

        return (
          <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
            <div className="tv-question-stage" style={{ maxWidth: 1120, width: '100%', padding: '26px 34px', gap: 18 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#d4af37', marginBottom: 4 }}>
                    {copy.kicker}
                  </div>
                  <h1 className="font-festive gold-title" style={{ fontSize: 'clamp(2rem, 3.6vw, 2.9rem)', margin: 0, lineHeight: 1.1 }}>
                    {copy.title}
                  </h1>
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, padding: '8px 16px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(212, 175, 55, 0.45)', fontWeight: 700, fontSize: '1rem', color: '#f8f5ee' }}>
                  <FlagIcon lang={rulesLang} size={24} />
                  <span>{copy.langLabel}</span>
                </div>
              </div>

              {/* Points Strip */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 12 }}>
                {copy.points.map((pt, i) => (
                  <div
                    key={i}
                    style={{
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(212, 175, 55, 0.25)',
                      borderRadius: 12,
                      padding: '12px 10px',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                    }}
                  >
                    <div className="tabular-nums" style={{ fontSize: 'clamp(1.25rem, 2vw, 1.65rem)', fontWeight: 800, color: pt.color }}>
                      {pt.val}
                    </div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#f8f5ee' }}>{pt.title}</div>
                    <div style={{ fontSize: '0.78rem', color: '#9cb0a8' }}>{pt.sub}</div>
                  </div>
                ))}
              </div>

              {/* Phase 1 & Phase 2 Columns */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: '16px 20px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '1.1rem', color: '#ecd06f', fontWeight: 800 }}>
                    {copy.phase1Title}
                  </h3>
                  <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8, color: '#e5ece8', fontSize: '0.98rem', lineHeight: 1.42 }}>
                    {copy.phase1Items.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: '16px 20px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '1.1rem', color: '#ecd06f', fontWeight: 800 }}>
                    {copy.phase2Title}
                  </h3>
                  <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8, color: '#e5ece8', fontSize: '0.98rem', lineHeight: 1.42 }}>
                    {copy.phase2Items.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </main>
        );
      })() : state.halftimeActive ? (
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
          <div className="tv-question-stage" style={{ maxWidth: 920, width: '100%', padding: '44px 48px', textAlign: 'center', alignItems: 'center', gap: 18 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#d4af37' }}>
              Descanso · 50 Puntos Alcanzados
            </div>
            <h1 className="font-festive gold-title" style={{ fontSize: 'clamp(2.6rem, 5vw, 4rem)', margin: 0 }}>
              Pausa de Mitad de Partida
            </h1>
            <div className="tabular-nums" style={{ fontSize: 'clamp(4rem, 8vw, 6.2rem)', fontWeight: 800, color: '#ecd06f', lineHeight: 1 }}>
              {`${String(Math.floor((state.halftimeRemaining ?? 300) / 60)).padStart(2, '0')}:${String((state.halftimeRemaining ?? 300) % 60).padStart(2, '0')}`}
            </div>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
              {state.teams.map((tm) => (
                <div key={tm.id} style={{ padding: '10px 22px', borderRadius: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(212, 175, 55, 0.28)', fontSize: '1.2rem', fontWeight: 700 }}>
                  {tm.name}: <span style={{ color: '#ecd06f' }}>{tm.score} pts</span>
                </div>
              ))}
            </div>
          </div>
        </main>
      ) : (
        <>
      {/* LOBBY VIEW */}
      {state.phase === 'lobby' && (
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 30 }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#d4af37', marginBottom: 8 }}>
              Gran Concurso Familiar
            </div>
            <h1 className="font-festive gold-title" style={{ fontSize: 'clamp(2.8rem, 5.5vw, 4.4rem)', margin: '0 0 10px' }}>
              Bienvenidos al Concurso
            </h1>
            <p style={{ fontSize: '1.15rem', color: '#9cb0a8', margin: 0 }}>
              Acierto <strong style={{ color: '#f8f5ee' }}>+10 pts</strong> · Fallo <strong style={{ color: '#f8f5ee' }}>-5 pts</strong> · Rebote automático (10s) <strong style={{ color: '#f8f5ee' }}>+5 pts</strong> · Objetivo <strong style={{ color: '#ecd06f' }}>100 pts</strong>
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 22,
              width: '100%',
              maxWidth: 1060,
            }}
          >
            {state.teams.map((team, idx) => (
              <div key={team.id} className={`tv-podium podium-${idx % 4}`} style={{ flexDirection: 'column', padding: 28, textAlign: 'center' }}>
                <h2 className="font-festive" style={{ margin: '0 0 12px', fontSize: '1.9rem', color: '#ecd06f' }}>{team.name}</h2>
                {team.participants.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
                    {team.participants.map((p, i) => (
                      <div
                        key={i}
                        style={{
                          padding: '9px 14px',
                          borderRadius: 10,
                          background: 'rgba(255,255,255,0.05)',
                          border: '1px solid rgba(255,255,255,0.08)',
                          fontSize: '1.2rem',
                          fontWeight: 600,
                        }}
                      >
                        {p}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: '#748981', fontSize: '1rem' }}>Esperando participantes...</p>
                )}
              </div>
            ))}
          </div>
        </main>
      )}

      {/* TRIVIAL VIEW */}
      {state.phase === 'trivial' && (
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {state.trivialWinnerTeamId ? (() => {
            const winTeam = state.teams.find((tm) => tm.id === state.trivialWinnerTeamId);
            if (!winTeam) return null;
            return (
              <div className="tv-question-stage" style={{ padding: '52px 44px', textAlign: 'center', alignItems: 'center', gap: 16 }}>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, letterSpacing: '0.22em', textTransform: 'uppercase', color: '#d4af37' }}>
                  Objetivo Alcanzado · 100 Puntos
                </div>
                <h1 className="font-festive gold-title" style={{ fontSize: 'clamp(2.8rem, 5.5vw, 4.5rem)', margin: 0 }}>
                  Equipo Ganador del Trivial
                </h1>
                <div className="font-festive" style={{ fontSize: 'clamp(2.2rem, 4vw, 3.4rem)', fontWeight: 700, color: '#f8f5ee', marginTop: 6 }}>
                  {winTeam.name} · {winTeam.score} pts
                </div>
                {winTeam.participants.length > 0 && (
                  <div style={{ fontSize: '1.35rem', color: '#ecd06f', fontWeight: 600 }}>
                    {winTeam.participants.join(' · ')}
                  </div>
                )}
                <div style={{ marginTop: 12, padding: '10px 26px', borderRadius: 999, border: '1px solid rgba(212, 175, 55, 0.45)', background: 'rgba(212, 175, 55, 0.12)', fontSize: '1.05rem', color: '#f8f5ee', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                  Clasificados para el Gran Pasapalabra Final
                </div>
              </div>
            );
          })() : state.coinFlipActive ? (() => {
            const frontTeam = state.teams[0];
            const backTeam = state.teams[1] || state.teams[0];
            const winnerTeam = state.teams.find((tm) => tm.id === state.coinFlipWinnerTeamId) || frontTeam;
            const landOnFront = state.coinFlipWinnerTeamId === frontTeam?.id;
            return (
              <div className="tv-question-stage" style={{ padding: '48px 40px', textAlign: 'center', alignItems: 'center', gap: 24 }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#d4af37' }}>
                  Sorteo de Turno Inicial
                </div>
                <div className="coin-stage">
                  <div
                    key={state.coinFlipTick || 0}
                    className={`coin-3d ${landOnFront ? 'coin-spin-front' : 'coin-spin-back'}`}
                  >
                    <div className="coin-face coin-face-front">
                      <span style={{ fontSize: '0.75rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: '#fde68a', opacity: 0.85 }}>
                        Cara
                      </span>
                      <span className="font-festive" style={{ fontSize: '1.75rem', fontWeight: 800, color: '#f8f5ee', lineHeight: 1.15 }}>
                        {frontTeam?.name || 'Equipo A'}
                      </span>
                    </div>
                    <div className="coin-face coin-face-back">
                      <span style={{ fontSize: '0.75rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: '#bae6fd', opacity: 0.85 }}>
                        Cruz
                      </span>
                      <span className="font-festive" style={{ fontSize: '1.75rem', fontWeight: 800, color: '#f8f5ee', lineHeight: 1.15 }}>
                        {backTeam?.name || 'Equipo B'}
                      </span>
                    </div>
                  </div>
                </div>
                <div>
                  <h2 className="font-festive gold-title" style={{ fontSize: 'clamp(2rem, 4vw, 3.1rem)', margin: '0 0 8px' }}>
                    {state.coinFlipFlipping
                      ? 'Nadie pulsó · Lanzando moneda...'
                      : `Responde por moneda: ${winnerTeam?.name || ''}`}
                  </h2>
                  <p style={{ margin: 0, color: '#9cb0a8', fontSize: '1.08rem' }}>
                    La moneda decide qué equipo debe responder esta pregunta (30s).
                  </p>
                </div>
              </div>
            );
          })() : state.wheelSpinning ? (
            <div className="tv-question-stage" style={{ padding: 40, alignItems: 'center' }}>
              <TrivialWheel spinning={state.wheelSpinning} targetCategory={state.wheelTargetCategory} />
            </div>
          ) : t.activeQuestion ? (
            <div className={`tv-question-stage${t.activeQuestion.imagen ? ' has-image' : ''}`}>
              {/* Category + Status Banner */}
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                <span
                  className={`cat-${t.activeQuestion.categoria}`}
                  style={{
                    padding: '7px 20px',
                    borderRadius: 999,
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}
                >
                  {t.activeQuestion.categoria}
                </span>

                <div
                  style={{
                    fontSize: '0.98rem',
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                    padding: '8px 22px',
                    borderRadius: 999,
                    background:
                      t.stage === 'tension'
                        ? '#b45309'
                        : t.stage === 'rebound_answering'
                        ? '#991b1b'
                        : t.stage === 'revealed'
                        ? 'rgba(4, 120, 87, 0.35)'
                        : 'rgba(212, 175, 55, 0.12)',
                    border: '1px solid rgba(212, 175, 55, 0.42)',
                    color: '#f8f5ee',
                  }}
                >
                  {t.stage === 'buzzer_open' && 'Pulsador abierto'}
                  {t.stage === 'team_answering' && `Responde: ${activeTeam?.name || ''}`}
                  {t.stage === 'tension' && 'Tensión...'}
                  {t.stage === 'rebound_open' && 'Rebote disponible'}
                  {t.stage === 'rebound_answering' && `Rebote (10s): ${activeTeam?.name || ''}`}
                  {t.stage === 'revealed' && (t.lastMessage || 'Respuesta revelada')}
                  {t.stage === 'idle' && 'Preparados'}
                </div>

                {state.teams.length !== 2 && (
                  <CircularClock remaining={t.timerRemaining} total={t.timerTotal} />
                )}
              </div>

              {/* Reaction Time Comparison Bar (Mobile Buzzers) */}
              {t.buzzResults && t.buzzResults.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  {t.buzzResults.map((r, idx) => (
                    <div
                      key={r.teamId}
                      className="tabular-nums"
                      style={{
                        padding: '5px 12px',
                        borderRadius: 999,
                        fontSize: '0.88rem',
                        fontWeight: r.isWinner ? 800 : 600,
                        background: r.isWinner ? 'rgba(212, 175, 55, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                        border: `1px solid ${r.isWinner ? '#ecd06f' : 'rgba(255, 255, 255, 0.16)'}`,
                        color: r.isWinner ? '#fde68a' : '#cbd5e1',
                      }}
                    >
                      {idx + 1}º {r.teamName} · {(r.reactionMs / 1000).toFixed(2)} s
                      {!r.isWinner && r.deltaMs > 0 ? ` (+${(r.deltaMs / 1000).toFixed(2)} s)` : ''}
                    </div>
                  ))}
                </div>
              )}

              {/* Question Text + Optional Image */}
              {(() => {
                const imgUrl = resolveImageUrl(t.activeQuestion.imagen);
                if (!imgUrl) {
                  return <div style={{ padding: '6px 4px' }}>{renderQuestionText(t.activeQuestion, false)}</div>;
                }
                return (
                  <div className="tv-question-with-image">
                    <div className="tv-question-image-frame">
                      <img src={imgUrl} alt="" />
                    </div>
                    <div style={{ width: '100%', padding: '2px 0' }}>{renderQuestionText(t.activeQuestion, true)}</div>
                  </div>
                );
              })()}

              {/* 2x2 Options Grid */}
              <div className="tv-options-grid">
                {(['A', 'B', 'C', 'D'] as OptionKey[]).map((opt) => {
                  const isSelected = t.selectedOption === opt;
                  const isCorrect = t.activeQuestion?.correcta === opt;
                  let cls = 'tv-option';
                  if (t.stage === 'tension' && isSelected) {
                    cls += ' tension';
                  } else if (t.stage === 'revealed') {
                    if (isCorrect) cls += ' correct';
                    else if (isSelected && !isCorrect) cls += ' wrong';
                    else cls += ' dimmed';
                  } else if (t.stage === 'rebound_open' && isSelected) {
                    cls += ' wrong';
                  }

                  return (
                    <div key={opt} className={cls}>
                      <div className="tv-letter-badge">{opt}</div>
                      <div style={{ flex: 1 }}>{renderOptionText(t.activeQuestion!, opt)}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="tv-question-stage" style={{ padding: 64, textAlign: 'center', alignItems: 'center' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#d4af37' }}>
                Siguiente Ronda
              </div>
              <h2 className="font-festive gold-title" style={{ fontSize: '2.4rem', margin: '4px 0' }}>
                Preparados para la siguiente pregunta
              </h2>
              <p style={{ fontSize: '1.15rem', color: '#9cb0a8', margin: 0 }}>
                El moderador girará la ruleta de categorías en breve
              </p>
            </div>
          )}
        </main>
      )}

      {/* PASAPALABRA VIEW */}
      {state.phase === 'pasapalabra' && (
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {(() => {
            const pState = state.pasapalabra;
            const pStage = pState.stage || 'cover';
            const player = pState.players[pState.activePlayerIndex];
            if (!player) {
              return (
                <div className="tv-question-stage" style={{ padding: 48, textAlign: 'center' }}>
                  <h2>Preparando el Pasapalabra Final...</h2>
                </div>
              );
            }
            const setQuestions = pasaBank.filter((q) => q.ronda_jugador === player.setNumber);
            const activeVowel = VOWELS[pState.activeVowelIndex];
            const activeItem = setQuestions.find((q) => q.letra === activeVowel);
            const langKey = player.lang.toLowerCase() as 'es' | 'en' | 'pt';
            const winTeamName = state.teams.find((tm) => tm.id === pState.winningTeamId)?.name || '';

            if (pStage === 'cover') {
              return (
                <div className="tv-question-stage" style={{ alignItems: 'center', textAlign: 'center', padding: '48px 36px' }}>
                  <div style={{ fontSize: '0.88rem', color: '#d4af37', fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase' }}>
                    Gran Final · {winTeamName}
                  </div>
                  <h1 className="font-festive gold-title" style={{ fontSize: 'clamp(2.8rem, 5vw, 4.2rem)', margin: '0 0 8px' }}>
                    El Pasapalabra Final
                  </h1>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: '1.75rem', fontWeight: 700, color: '#f8f5ee' }}>
                    <span>Turno de <strong style={{ color: '#ecd06f' }}>{player.name}</strong></span>
                    <FlagIcon lang={player.lang} size={32} />
                    <span style={{ fontSize: '1.15rem', color: '#9cb0a8' }}>({LANG_LABELS[player.lang]})</span>
                  </div>

                  <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', justifyContent: 'center', padding: '14px 0' }}>
                    {VOWELS.map((v) => {
                      const st = player.statuses[v];
                      const item = setQuestions.find((q) => q.letra === v);
                      return (
                        <div key={v} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                          <div className={`rosco-letter ${st !== 'pending' ? st : ''}`}>
                            <span style={{ fontSize: '2.3rem' }}>{v}</span>
                          </div>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#9cb0a8' }}>
                            {item?.categoria || ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ fontSize: '1.05rem', color: '#9cb0a8', letterSpacing: '0.04em' }}>
                    5 vocales · 60 segundos
                  </div>
                </div>
              );
            }

            if (pStage === 'countdown') {
              return (
                <div className="tv-question-stage" style={{ alignItems: 'center', textAlign: 'center', padding: '56px 36px', gap: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: '1.5rem', fontWeight: 700, color: '#ecd06f' }}>
                    <span>{player.name}</span>
                    <FlagIcon lang={player.lang} size={30} />
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 600, color: '#f8f5ee', letterSpacing: '0.02em' }}>
                    El tiempo comienza en
                  </div>
                  <div
                    className="gold-title tabular-nums"
                    style={{
                      fontSize: '8.5rem',
                      fontWeight: 800,
                      lineHeight: 1,
                    }}
                  >
                    {pState.countdownValue}
                  </div>
                </div>
              );
            }

            return (
              <div className="tv-question-stage" style={{ alignItems: 'center' }}>
                <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.78rem', color: '#d4af37', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
                      El Pasapalabra Final
                    </div>
                    <h2 style={{ margin: '4px 0 0', fontSize: '2rem', color: '#f8f5ee', display: 'flex', alignItems: 'center', gap: 12 }}>
                      {player.name} · <FlagIcon lang={player.lang} size={28} /> {LANG_LABELS[player.lang]}
                    </h2>
                  </div>
                  <CircularClock remaining={pState.timerRemaining} total={60} />
                </div>

                <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', justifyContent: 'center', padding: '10px 0' }}>
                  {VOWELS.map((v, idx) => {
                    const st = player.statuses[v];
                    const item = setQuestions.find((q) => q.letra === v);
                    const isActive = idx === pState.activeVowelIndex;
                    const cls = `rosco-letter ${st !== 'pending' ? st : ''} ${isActive ? 'active' : ''}`;
                    return (
                      <div key={v} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                        <div className={cls}>
                          <span style={{ fontSize: '2.3rem' }}>{v}</span>
                        </div>
                        <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#9cb0a8' }}>
                          {item?.categoria || ''}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {(() => {
                  const playerFinished = VOWELS.every(
                    (v) => player.statuses[v] === 'correct' || player.statuses[v] === 'wrong'
                  );
                  if (playerFinished) {
                    return (
                      <div
                        style={{
                          width: '100%',
                          maxWidth: 960,
                          background: 'rgba(4, 120, 87, 0.16)',
                          border: '1.5px solid #059669',
                          borderRadius: 16,
                          padding: '22px 28px',
                          textAlign: 'center',
                        }}
                      >
                        <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#6ee7b7' }}>
                          Rosco completado · {player.name}: {player.score} / 5 · {player.timeUsed ?? 0}s
                        </div>
                      </div>
                    );
                  }
                  if (!activeItem) return null;
                  return (
                    <div
                      style={{
                        width: '100%',
                        maxWidth: 960,
                        background: 'rgba(0,0,0,0.42)',
                        border: '2px solid rgba(251, 191, 36, 0.5)',
                        borderRadius: 18,
                        padding: '22px 28px',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ marginBottom: 8 }}>
                        <span className={`cat-${activeItem.categoria}`} style={{ padding: '4px 14px', borderRadius: 999, fontWeight: 800 }}>
                          {activeItem.categoria}
                        </span>
                      </div>
                      <div style={{ fontSize: 'clamp(1.4rem, 2.5vw, 2.1rem)', fontWeight: 700, lineHeight: 1.35 }}>
                        {activeItem[`pista_${langKey}`]}
                      </div>
                    </div>
                  );
                })()}

                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {pState.players.map((pl, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '8px 18px',
                        borderRadius: 12,
                        background: idx === pState.activePlayerIndex ? 'rgba(251,191,36,0.22)' : 'rgba(255,255,255,0.06)',
                        border: idx === pState.activePlayerIndex ? '2px solid #fbbf24' : '1px solid rgba(255,255,255,0.12)',
                        fontWeight: 700,
                      }}
                    >
                      {pl.name} ({pl.lang}): <span style={{ color: '#fbbf24' }}>{pl.score}/5</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </main>
      )}

      {/* PODIUM VIEW */}
      {state.phase === 'podium' && (
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
          {(() => {
            const sortedTeams = [...state.teams].sort((a, b) => b.score - a.score);
            const winner = sortedTeams[0];
            return (
              <div className="tv-question-stage" style={{ padding: '44px 52px', textAlign: 'center', maxWidth: 900, width: '100%', alignItems: 'center' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, letterSpacing: '0.22em', textTransform: 'uppercase', color: '#d4af37' }}>
                  Clasificación Final
                </div>
                <h1 className="font-festive gold-title" style={{ fontSize: 'clamp(2.8rem, 5vw, 4.2rem)', margin: '0 0 12px' }}>
                  Felices Fiestas, {familyName}
                </h1>
                {winner && (
                  <div style={{ marginBottom: 18 }}>
                    <div style={{ fontSize: '0.9rem', color: '#9cb0a8', letterSpacing: '0.16em', textTransform: 'uppercase', marginBottom: 4 }}>
                      Equipo Campeón
                    </div>
                    <div className="font-festive" style={{ fontSize: '2.9rem', fontWeight: 700, color: '#ecd06f' }}>
                      {winner.name} · {winner.score} pts
                    </div>
                    {winner.participants.length > 0 && (
                      <div style={{ fontSize: '1.2rem', color: '#f8f5ee', marginTop: 6 }}>
                        {winner.participants.join(' · ')}
                      </div>
                    )}
                  </div>
                )}

                {state.pasapalabra.players.length > 0 && (() => {
                  const rankedPlayers = [...state.pasapalabra.players].sort((a, b) => {
                    if (b.score !== a.score) return b.score - a.score;
                    return (a.timeUsed ?? 60) - (b.timeUsed ?? 60);
                  });
                  return (
                    <div style={{ borderTop: '1px solid rgba(212, 175, 55, 0.25)', paddingTop: 20, width: '100%' }}>
                      <h3 style={{ margin: '0 0 14px', color: '#d4af37', fontSize: '0.95rem', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                        Clasificación del Pasapalabra Final
                      </h3>
                      <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
                        {rankedPlayers.map((pl, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: '10px 20px',
                              borderRadius: 12,
                              background: idx === 0 ? 'rgba(212, 175, 55, 0.16)' : 'rgba(255,255,255,0.05)',
                              border: idx === 0 ? '1.5px solid #d4af37' : '1px solid rgba(212, 175, 55, 0.25)',
                              fontSize: '1.1rem',
                              fontWeight: 600,
                            }}
                          >
                            <span style={{ color: '#ecd06f', fontWeight: 800, marginRight: 8 }}>{idx + 1}º</span>
                            {pl.name}: <span style={{ color: '#6ee7b7', fontWeight: 800 }}>{pl.score}/5</span>{' '}
                            <span className="tabular-nums" style={{ color: '#ecd06f', fontWeight: 700 }}>· {pl.timeUsed ?? 0}s</span>{' '}
                            <span style={{ color: '#9cb0a8', fontSize: '0.95rem' }}>({pl.lang})</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div style={{ borderTop: '1px solid rgba(212, 175, 55, 0.25)', paddingTop: 20, width: '100%' }}>
                  <h3 style={{ margin: '0 0 14px', color: '#d4af37', fontSize: '0.95rem', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                    Estadísticas de la Gala
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, textAlign: 'left' }}>
                    {state.teams.map((tm) => {
                      const st = tm.stats || { correct: 0, wrong: 0, reboundsWon: 0, currentStreak: 0, bestStreak: 0 };
                      return (
                        <div
                          key={tm.id}
                          style={{
                            padding: '14px 18px',
                            borderRadius: 14,
                            background: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(212, 175, 55, 0.22)',
                          }}
                        >
                          <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#ecd06f', marginBottom: 8 }}>
                            {tm.name} · {tm.score} pts
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: '0.92rem', color: '#cbd5e1' }}>
                            <span>Aciertos: <strong style={{ color: '#6ee7b7' }}>{st.correct}</strong></span>
                            <span>Fallos: <strong style={{ color: '#fca5a5' }}>{st.wrong}</strong></span>
                            <span>Rebotes robados: <strong style={{ color: '#ecd06f' }}>{st.reboundsWon}</strong></span>
                            <span>Mejor racha: <strong style={{ color: '#f8f5ee' }}>{st.bestStreak}</strong></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}
        </main>
      )}
        </>
      )}
    </div>
  );
};
