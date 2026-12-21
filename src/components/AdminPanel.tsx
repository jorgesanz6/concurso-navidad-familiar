import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BankSummary,
  GamePhase,
  GameState,
  Lang,
  OptionKey,
  PasapalabraPlayerState,
  PasapalabraQuestion,
  QuestionBank,
  Team,
  TrivialQuestion,
  TvLangMode,
  VowelStatus,
} from '../types';
import { pushState } from '../utils/sync';
import { soundEngine } from '../utils/sound';
import { FlagIcon } from './FlagIcon';
import { YouTubeAmbientPlayer } from './YouTubeAmbientPlayer';

const DEFAULT_YT_URL = 'https://www.youtube.com/watch?v=ajPqWxOIjaI&t=230s';

interface AdminPanelProps {
  state: GameState;
  bankSummary: BankSummary;
  onLocalStateChange: (next: GameState) => void;
}

const CATEGORIES = ['Cultura', 'Deportes', 'Geografía', 'Historia', 'Ciencias'] as const;
const VOWELS = ['A', 'E', 'I', 'O', 'U'] as const;
const HALFTIME_SCORE = 50;
const WINNING_SCORE = 100;

const emptyStats = () => ({
  correct: 0,
  wrong: 0,
  reboundsWon: 0,
  currentStreak: 0,
  bestStreak: 0,
});

const formatMMSS = (secs: number) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const AdminPanel: React.FC<AdminPanelProps> = ({ state, bankSummary, onLocalStateChange }) => {
  const [bank, setBank] = useState<QuestionBank>({ trivial: [], pasapalabra: [] });
  const [catFilter, setCatFilter] = useState<string>('Todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [participantInputs, setParticipantInputs] = useState<Record<string, string>>({});
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Collapsible sections
  const [teamsOpen, setTeamsOpen] = useState<boolean>(state.phase === 'lobby');
  const [mobileBuzzOpen, setMobileBuzzOpen] = useState<boolean>(false);
  const [networkInfo, setNetworkInfo] = useState<{ buzzerUrl: string; qrSvg: string } | null>(null);
  const [copiedBuzzerUrl, setCopiedBuzzerUrl] = useState<boolean>(false);
  const [excelOpen, setExcelOpen] = useState<boolean>(false);
  const [musicOpen, setMusicOpen] = useState<boolean>(false);
  const [manualPickerOpen, setManualPickerOpen] = useState<boolean>(false);
  const [ytUrlDraft, setYtUrlDraft] = useState<string>(state.youtubeMusicUrl ?? DEFAULT_YT_URL);
  const [halftimeStingPlaying, setHalftimeStingPlaying] = useState<boolean>(false);

  const tensionTimerRef = useRef<number | null>(null);
  const wheelTimerRef = useRef<number | null>(null);
  const wheelRevealSoundRef = useRef<number | null>(null);
  const coinFlipTimerRef = useRef<number | null>(null);
  const coinFlipCloseRef = useRef<number | null>(null);
  const pasaCountdownRef = useRef<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stateRef = useRef<GameState>(state);
  stateRef.current = state;
  const bankRef = useRef<QuestionBank>(bank);
  bankRef.current = bank;

  // Auto-collapse teams when leaving lobby
  useEffect(() => {
    if (state.phase !== 'lobby') {
      setTeamsOpen(false);
    }
  }, [state.phase]);

  const fetchBank = async () => {
    try {
      const res = await fetch('/api/questions');
      if (res.ok) {
        const data = (await res.json()) as QuestionBank;
        setBank(data);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchBank();
  }, [bankSummary.totalTrivial, bankSummary.totalPasapalabra]);

  useEffect(() => {
    fetch('/api/network-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.buzzerUrl) setNetworkInfo({ buzzerUrl: d.buzzerUrl, qrSvg: d.qrSvg || '' });
      })
      .catch(() => {});
  }, []);

  const updateState = (updater: (prev: GameState) => GameState) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    onLocalStateChange(next);
    pushState(next);
  };

  // Authoritative Trivial timer tick loop (independent of button clicks)
  useEffect(() => {
    if (state.phase !== 'trivial' || !state.trivial.timerRunning) return;
    const interval = window.setInterval(() => {
      let playTimeout = false;
      let scheduleRebound = false;
      let triggerCoinAssign = false;
      updateState((prev) => {
        const t = prev.trivial;
        if (prev.phase !== 'trivial' || !t.timerRunning) return prev;
        if (t.timerRemaining <= 1) {
          playTimeout = true;
          const nextTimeUpTick = (prev.timeUpTick || 0) + 1;

          // If a team was answering and ran out of time: -5 pts & auto 10s rebound
          if (t.stage === 'team_answering' && t.activeTeamId) {
            const teamId = t.activeTeamId;
            const teamName = prev.teams.find((tm) => tm.id === teamId)?.name || '';
            const attempted = [...t.attemptedTeamIds, teamId];
            const remainingTeams = prev.teams.filter((tm) => !attempted.includes(tm.id));
            const updatedTeams = prev.teams.map((tm) => {
              if (tm.id !== teamId) return tm;
              const st = tm.stats || emptyStats();
              return {
                ...tm,
                score: tm.score - 5,
                stats: { ...st, wrong: st.wrong + 1, currentStreak: 0 },
              };
            });

            if (remainingTeams.length > 0) {
              scheduleRebound = true;
              const reboundTeam = remainingTeams[0];
              return {
                ...prev,
                timeUpTick: nextTimeUpTick,
                teams: updatedTeams,
                trivial: {
                  ...t,
                  stage: 'rebound_answering',
                  selectedOption: null,
                  attemptedTeamIds: attempted,
                  activeTeamId: reboundTeam.id,
                  timerTotal: 10,
                  timerRemaining: 10,
                  timerRunning: true,
                  timerUpdatedAt: Date.now(),
                  lastPointsDelta: -5,
                  lastMessage: `¡Tiempo agotado de ${teamName} (-5)! Rebote automático (10s) → ${reboundTeam.name}`,
                },
              };
            }

            return {
              ...prev,
              timeUpTick: nextTimeUpTick,
              teams: updatedTeams,
              trivial: {
                ...t,
                stage: 'revealed',
                attemptedTeamIds: attempted,
                timerRemaining: 0,
                timerRunning: false,
                timerUpdatedAt: Date.now(),
                lastPointsDelta: -5,
                lastMessage: `¡Tiempo agotado de ${teamName} (-5)! Correcta: ${t.activeQuestion?.correcta || ''}`,
              },
            };
          }

          // If nobody buzzed during the 30s open window, stop timer and launch the coin flip
          if (t.stage === 'buzzer_open' && prev.teams.length > 0) {
            triggerCoinAssign = true;
            return {
              ...prev,
              timeUpTick: nextTimeUpTick,
              trivial: {
                ...t,
                timerRemaining: 0,
                timerRunning: false,
                timerUpdatedAt: Date.now(),
                lastMessage: '⏱ ¡Nadie pulsó! Lanzando moneda...',
              },
            };
          }

          // If rebound or buzzer window expired, reveal answer
          return {
            ...prev,
            timeUpTick: nextTimeUpTick,
            trivial: {
              ...t,
              stage: 'revealed',
              timerRemaining: 0,
              timerRunning: false,
              timerUpdatedAt: Date.now(),
              lastMessage:
                t.stage === 'rebound_answering'
                  ? `¡Tiempo de rebote agotado! Correcta: ${t.activeQuestion?.correcta || ''}`
                  : `¡Tiempo agotado! Correcta: ${t.activeQuestion?.correcta || ''}`,
            },
          };
        }
        return {
          ...prev,
          trivial: {
            ...t,
            timerRemaining: t.timerRemaining - 1,
            timerUpdatedAt: Date.now(),
          },
        };
      });
      if (playTimeout) {
        soundEngine.playTimeUpBuzzer();
        if (scheduleRebound) {
          window.setTimeout(() => soundEngine.playRebound(), 850);
        }
        if (triggerCoinAssign) {
          window.setTimeout(() => flipCoinForAssignment(true), 650);
        }
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [state.phase, state.trivial.timerRunning]);

  // Pasapalabra timer tick loop (independent of button clicks)
  useEffect(() => {
    if (state.phase !== 'pasapalabra' || !state.pasapalabra.timerRunning) return;
    const interval = window.setInterval(() => {
      let playTimeout = false;
      updateState((prev) => {
        const p = prev.pasapalabra;
        if (prev.phase !== 'pasapalabra' || !p.timerRunning) return prev;
        const nextRem = Math.max(0, p.timerRemaining - 1);
        if (nextRem === 0) playTimeout = true;
        const players =
          p.stage === 'playing'
            ? p.players.map((pl, idx) =>
                idx === p.activePlayerIndex
                  ? { ...pl, timeUsed: (pl.timeUsed || 0) + 1 }
                  : pl
              )
            : p.players;
        return {
          ...prev,
          timeUpTick: nextRem === 0 ? (prev.timeUpTick || 0) + 1 : prev.timeUpTick,
          pasapalabra: {
            ...p,
            players,
            timerRemaining: nextRem,
            timerRunning: nextRem > 0,
            timerUpdatedAt: Date.now(),
          },
        };
      });
      if (playTimeout) soundEngine.playTimeUpBuzzer();
    }, 1000);
    return () => clearInterval(interval);
  }, [state.phase, state.pasapalabra.timerRunning]);

  const clearPasaCountdown = () => {
    pasaCountdownRef.current.forEach((id) => clearTimeout(id));
    pasaCountdownRef.current = [];
  };

  // Halftime break timer tick loop (independent of button clicks)
  useEffect(() => {
    if (!state.halftimeActive || !state.halftimeRunning) return;
    const interval = window.setInterval(() => {
      let breakFinished = false;
      updateState((prev) => {
        if (!prev.halftimeActive || !prev.halftimeRunning) return prev;
        if (prev.halftimeRemaining === 1) breakFinished = true;
        const nextRem = Math.max(0, prev.halftimeRemaining - 1);
        return {
          ...prev,
          halftimeRemaining: nextRem,
          halftimeRunning: nextRem > 0,
        };
      });
      if (breakFinished) {
        triggerHalftimeSting();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [state.halftimeActive, state.halftimeRunning]);

  // Stop halftime sting if halftime ends
  useEffect(() => {
    if (!state.halftimeActive) {
      soundEngine.stopHalftimeSting();
      setHalftimeStingPlaying(false);
    }
  }, [state.halftimeActive]);

  const triggerHalftimeSting = () => {
    setHalftimeStingPlaying(true);
    soundEngine.playHalftimeSting(() => {
      setHalftimeStingPlaying(false);
    });
  };

  // Clear tension, wheel, and pasapalabra timeouts on unmount
  useEffect(() => {
    return () => {
      if (tensionTimerRef.current !== null) clearTimeout(tensionTimerRef.current);
      if (wheelTimerRef.current !== null) clearTimeout(wheelTimerRef.current);
      if (wheelRevealSoundRef.current !== null) clearTimeout(wheelRevealSoundRef.current);
      clearPasaCountdown();
      soundEngine.stopAmbientChristmas();
    };
  }, []);

  // Soft Christmas ambient music during Lobby and Halftime break
  useEffect(() => {
    if ((state.phase === 'lobby' || state.halftimeActive) && !state.testMode) {
      soundEngine.startAmbientChristmas();
    } else {
      soundEngine.stopAmbientChristmas();
    }
  }, [state.phase, state.halftimeActive, state.testMode]);

  const filteredQuestions = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return bank.trivial.filter((q) => {
      if (catFilter !== 'Todas' && q.categoria !== catFilter) return false;
      if (!qLower) return true;
      return (
        q.pregunta_es.toLowerCase().includes(qLower) ||
        q.pregunta_en.toLowerCase().includes(qLower) ||
        q.pregunta_pt.toLowerCase().includes(qLower) ||
        String(q.id).includes(qLower)
      );
    });
  }, [bank.trivial, catFilter, searchTerm]);

  const handleUploadExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload-excel', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        setUploadMsg(`Error: ${data.error || 'Archivo inválido'}`);
      } else {
        setUploadMsg(`Excel cargado: ${data.summary.totalTrivial} Trivial y ${data.summary.totalPasapalabra} Pasapalabra.`);
        await fetchBank();
      }
    } catch {
      setUploadMsg('Error de red al subir el Excel.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Team management
  const addTeam = () => {
    const name = newTeamName.trim() || `Equipo ${String.fromCharCode(65 + state.teams.length)}`;
    const newTeam: Team = {
      id: `team-${Date.now()}`,
      name,
      participants: [],
      score: 0,
      stats: emptyStats(),
    };
    updateState((prev) => ({ ...prev, teams: [...prev.teams, newTeam] }));
    setNewTeamName('');
  };

  const updateTeamName = (teamId: string, name: string) => {
    updateState((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => (t.id === teamId ? { ...t, name } : t)),
    }));
  };

  const removeTeam = (teamId: string) => {
    if (state.teams.length <= 2) return;
    updateState((prev) => ({
      ...prev,
      teams: prev.teams.filter((t) => t.id !== teamId),
    }));
  };

  const addParticipant = (teamId: string) => {
    const val = (participantInputs[teamId] || '').trim();
    if (!val) return;
    updateState((prev) => ({
      ...prev,
      teams: prev.teams.map((t) =>
        t.id === teamId ? { ...t, participants: [...t.participants, val] } : t
      ),
    }));
    setParticipantInputs((prev) => ({ ...prev, [teamId]: '' }));
  };

  const removeParticipant = (teamId: string, idx: number) => {
    updateState((prev) => ({
      ...prev,
      teams: prev.teams.map((t) =>
        t.id === teamId
          ? { ...t, participants: t.participants.filter((_, i) => i !== idx) }
          : t
      ),
    }));
  };

  const adjustScore = (teamId: string, delta: number) => {
    let reachedWinner = false;
    let reachedHalftime = false;
    updateState((prev) => {
      const updatedTeams = prev.teams.map((t) =>
        t.id === teamId ? { ...t, score: t.score + delta } : t
      );
      const target = updatedTeams.find((t) => t.id === teamId);
      const won = prev.phase === 'trivial' && !prev.trivialWinnerTeamId && !!target && target.score >= WINNING_SCORE;
      const half = prev.phase === 'trivial' && !won && !prev.halftimeReached && !!target && target.score >= HALFTIME_SCORE;
      if (won) reachedWinner = true;
      if (half) reachedHalftime = true;
      return {
        ...prev,
        teams: updatedTeams,
        trivialWinnerTeamId: won ? teamId : prev.trivialWinnerTeamId,
        halftimeReached: half ? true : prev.halftimeReached,
        halftimeActive: half ? true : prev.halftimeActive,
        halftimeRemaining: half ? 300 : prev.halftimeRemaining,
        halftimeRunning: half ? true : prev.halftimeRunning,
        trivial: won || half ? { ...prev.trivial, timerRunning: false } : prev.trivial,
      };
    });
    if (reachedWinner) soundEngine.playVictory();
    else if (reachedHalftime) triggerHalftimeSting();
  };

  // Trivial flow
  const loadQuestion = (q: TrivialQuestion, autoOpenBuzzer = true) => {
    if (tensionTimerRef.current !== null) clearTimeout(tensionTimerRef.current);
    if (coinFlipTimerRef.current !== null) {
      clearTimeout(coinFlipTimerRef.current);
      coinFlipTimerRef.current = null;
    }
    if (coinFlipCloseRef.current !== null) {
      clearTimeout(coinFlipCloseRef.current);
      coinFlipCloseRef.current = null;
    }
    updateState((prev) => {
      const roundNum = prev.currentRound ?? 0;
      const nextPlayedTrivial =
        roundNum > 0
          ? { ...(prev.playedTrivialByRound || {}), [q.id]: roundNum }
          : prev.playedTrivialByRound || {};
      return {
        ...prev,
        phase: 'trivial',
        wheelSpinning: false,
        coinFlipActive: false,
        coinFlipFlipping: false,
        assignedTeamId: null,
        playedTrivialByRound: nextPlayedTrivial,
        usedQuestionIds: prev.usedQuestionIds.includes(q.id)
          ? prev.usedQuestionIds
          : [...prev.usedQuestionIds, q.id],
        trivial: {
          activeQuestion: q,
          stage: autoOpenBuzzer ? 'buzzer_open' : 'idle',
          activeTeamId: null,
          attemptedTeamIds: [],
          selectedOption: null,
          tensionUntil: null,
          timerTotal: 30,
          timerRemaining: 30,
          timerRunning: autoOpenBuzzer,
          timerUpdatedAt: Date.now(),
          lastPointsDelta: null,
          lastMessage: autoOpenBuzzer ? '¡Pulsador abierto! (30s)' : 'Pregunta cargada',
          buzzResults: [],
        },
      };
    });
  };

  const pickAndLaunchForCategory = (chosenCat: string) => {
    setCatFilter(chosenCat);
    const curr = stateRef.current;
    const allQ = bankRef.current.trivial;
    const playedMap = curr.playedTrivialByRound || {};
    const pool = allQ.filter(
      (q) =>
        q.categoria === chosenCat &&
        !curr.usedQuestionIds.includes(q.id) &&
        playedMap[q.id] === undefined
    );
    const finalPool = pool.length > 0 ? pool : allQ.filter((q) => q.categoria === chosenCat);
    if (finalPool.length > 0) {
      const qById = new Map(allQ.map((q) => [q.id, q]));
      let sinceLastImage = 0;
      for (let i = curr.usedQuestionIds.length - 1; i >= 0; i--) {
        const prevQ = qById.get(curr.usedQuestionIds[i]);
        if (prevQ?.imagen) break;
        sinceLastImage++;
      }

      const imagePool = finalPool.filter((q) => Boolean(q.imagen));
      const textPool = finalPool.filter((q) => !q.imagen);

      let chosenQ: TrivialQuestion;
      if (imagePool.length > 0 && textPool.length > 0) {
        const chances = [0.05, 0.15, 0.25, 0.4, 1.0];
        const imgChance = chances[Math.min(sinceLastImage, chances.length - 1)];
        const pickFrom = Math.random() < imgChance ? imagePool : textPool;
        chosenQ = pickFrom[Math.floor(Math.random() * pickFrom.length)];
      } else {
        chosenQ = finalPool[Math.floor(Math.random() * finalPool.length)];
      }

      loadQuestion(chosenQ, true);
    } else if (allQ.length > 0) {
      const chosenQ = allQ[Math.floor(Math.random() * allQ.length)];
      loadQuestion(chosenQ, true);
    } else {
      updateState((prev) => ({ ...prev, wheelSpinning: false }));
    }
  };

  // Recovery effect if wheelSpinning is true without an active local timer
  useEffect(() => {
    if (!state.wheelSpinning || wheelTimerRef.current !== null || bank.trivial.length === 0) return;
    const cat = state.wheelTargetCategory || CATEGORIES[0];
    wheelTimerRef.current = window.setTimeout(() => {
      wheelTimerRef.current = null;
      pickAndLaunchForCategory(cat);
    }, 4600);
  }, [state.wheelSpinning, state.wheelTargetCategory, bank.trivial.length]);

  const flipCoinForAssignment = (autoAssignAnswer = false) => {
    const curr = stateRef.current;
    if (curr.teams.length === 0) return;
    if (coinFlipTimerRef.current !== null) clearTimeout(coinFlipTimerRef.current);
    if (coinFlipCloseRef.current !== null) clearTimeout(coinFlipCloseRef.current);
    const winner = curr.teams[Math.floor(Math.random() * curr.teams.length)];
    soundEngine.playWheelSpin(2200);
    updateState((prev) => ({
      ...prev,
      phase: 'trivial',
      wheelSpinning: false,
      coinFlipActive: true,
      coinFlipFlipping: true,
      coinFlipWinnerTeamId: winner.id,
      coinFlipTick: (prev.coinFlipTick || 0) + 1,
      assignedTeamId: winner.id,
      trivial: {
        ...prev.trivial,
        timerRunning: false,
      },
    }));
    coinFlipTimerRef.current = window.setTimeout(() => {
      coinFlipTimerRef.current = null;
      soundEngine.playCategoryReveal();
      updateState((prev) => ({
        ...prev,
        coinFlipFlipping: false,
      }));
      coinFlipCloseRef.current = window.setTimeout(() => {
        coinFlipCloseRef.current = null;
        updateState((prev) => ({
          ...prev,
          coinFlipActive: false,
          trivial: autoAssignAnswer
            ? {
                ...prev.trivial,
                stage: 'team_answering',
                activeTeamId: winner.id,
                selectedOption: null,
                timerTotal: 30,
                timerRemaining: 30,
                timerRunning: true,
                timerUpdatedAt: Date.now(),
                lastMessage: `🪙 ¡Nadie pulsó! La moneda asigna a ${winner.name} (30s)`,
              }
            : prev.trivial,
        }));
      }, 1800);
    }, 2400);
  };

  const spinWheelAndPick = () => {
    if (wheelTimerRef.current !== null) clearTimeout(wheelTimerRef.current);
    if (wheelRevealSoundRef.current !== null) clearTimeout(wheelRevealSoundRef.current);
    if (coinFlipTimerRef.current !== null) {
      clearTimeout(coinFlipTimerRef.current);
      coinFlipTimerRef.current = null;
    }
    if (coinFlipCloseRef.current !== null) {
      clearTimeout(coinFlipCloseRef.current);
      coinFlipCloseRef.current = null;
    }
    const chosenCat = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
    soundEngine.playWheelSpin(3000);
    wheelRevealSoundRef.current = window.setTimeout(() => {
      wheelRevealSoundRef.current = null;
      soundEngine.playCategoryReveal();
    }, 3050);
    updateState((prev) => ({
      ...prev,
      phase: 'trivial',
      wheelSpinning: true,
      coinFlipActive: false,
      coinFlipFlipping: false,
      wheelTargetCategory: chosenCat,
      trivial: {
        ...prev.trivial,
        timerRunning: false,
      },
    }));
    wheelTimerRef.current = window.setTimeout(() => {
      wheelTimerRef.current = null;
      pickAndLaunchForCategory(chosenCat);
    }, 4600);
  };

  const handleTeamBuzz = (teamId: string) => {
    soundEngine.playBuzzer();
    updateState((prev) => ({
      ...prev,
      trivial: {
        ...prev.trivial,
        stage: 'team_answering',
        activeTeamId: teamId,
        selectedOption: null,
        timerTotal: 30,
        timerRemaining: 30,
        timerRunning: true,
        timerUpdatedAt: Date.now(),
        lastMessage: `Responde ${prev.teams.find((t) => t.id === teamId)?.name || ''} (30s)`,
      },
    }));
  };

  const switchAnsweringTeam = (teamId: string) => {
    soundEngine.playBuzzer();
    updateState((prev) => ({
      ...prev,
      trivial: {
        ...prev.trivial,
        activeTeamId: teamId,
        lastMessage: `Responde ${prev.teams.find((t) => t.id === teamId)?.name || ''}`,
      },
    }));
  };

  // Moderator keyboard shortcuts:
  // ArrowLeft / ArrowRight -> select team 1 / team 2 (can correct if wrong team chosen)
  // Space -> launch next question with wheel
  // 1/A, 2/B, 3/C, 4/D -> confirm option A, B, C, D
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const curr = stateRef.current;
      if (curr.phase !== 'trivial' || curr.halftimeActive || curr.testMode) return;

      const t = curr.trivial;

      if (e.key === 'ArrowLeft' && curr.teams[0]) {
        if (t.stage === 'buzzer_open' || t.stage === 'idle') {
          e.preventDefault();
          handleTeamBuzz(curr.teams[0].id);
        } else if (t.stage === 'team_answering' && t.activeTeamId !== curr.teams[0].id) {
          e.preventDefault();
          switchAnsweringTeam(curr.teams[0].id);
        }
        return;
      }

      if (e.key === 'ArrowRight' && curr.teams[1]) {
        if (t.stage === 'buzzer_open' || t.stage === 'idle') {
          e.preventDefault();
          handleTeamBuzz(curr.teams[1].id);
        } else if (t.stage === 'team_answering' && t.activeTeamId !== curr.teams[1].id) {
          e.preventDefault();
          switchAnsweringTeam(curr.teams[1].id);
        }
        return;
      }

      if (e.code === 'Space') {
        if ((t.stage === 'idle' || t.stage === 'revealed') && !curr.wheelSpinning && !curr.trivialWinnerTeamId) {
          e.preventDefault();
          spinWheelAndPick();
        }
        return;
      }

      if (t.stage === 'team_answering' || t.stage === 'rebound_answering') {
        const k = e.key.toUpperCase();
        const map: Record<string, OptionKey> = {
          '1': 'A', A: 'A',
          '2': 'B', B: 'B',
          '3': 'C', C: 'C',
          '4': 'D', D: 'D',
        };
        if (map[k]) {
          e.preventDefault();
          handleSelectOptionWithTension(map[k]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bank]);

  const resolveOption = (opt: OptionKey, currentState: GameState) => {
    const q = currentState.trivial.activeQuestion;
    const teamId = currentState.trivial.activeTeamId;
    if (!q || !teamId) return;

    const isCorrect = opt === q.correcta;
    const wasRebound = currentState.trivial.attemptedTeamIds.length > 0;
    const teamName = currentState.teams.find((t) => t.id === teamId)?.name || '';

    if (isCorrect) {
      const pts = wasRebound ? 5 : 10;
      const currTeam = currentState.teams.find((t) => t.id === teamId);
      const newScore = (currTeam?.score ?? 0) + pts;
      const willWin = newScore >= WINNING_SCORE;
      const willHalftime = !willWin && !currentState.halftimeReached && newScore >= HALFTIME_SCORE;
      if (willWin) {
        soundEngine.playVictory();
      } else if (willHalftime) {
        triggerHalftimeSting();
      } else {
        soundEngine.playCorrect();
      }
      updateState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => {
          if (t.id !== teamId) return t;
          const st = t.stats || emptyStats();
          const nextStreak = st.currentStreak + 1;
          return {
            ...t,
            score: t.score + pts,
            stats: {
              ...st,
              correct: st.correct + 1,
              reboundsWon: st.reboundsWon + (wasRebound ? 1 : 0),
              currentStreak: nextStreak,
              bestStreak: Math.max(st.bestStreak, nextStreak),
            },
          };
        }),
        trivialWinnerTeamId: willWin ? teamId : prev.trivialWinnerTeamId,
        halftimeReached: willHalftime ? true : prev.halftimeReached,
        halftimeActive: willHalftime ? true : prev.halftimeActive,
        halftimeRemaining: willHalftime ? 300 : prev.halftimeRemaining,
        halftimeRunning: willHalftime ? true : prev.halftimeRunning,
        trivial: {
          ...prev.trivial,
          stage: 'revealed',
          selectedOption: opt,
          tensionUntil: null,
          timerRunning: false,
          lastPointsDelta: pts,
          lastMessage: `¡CORRECTO! ${teamName} suma +${pts} puntos`,
        },
      }));
    } else {
      soundEngine.playWrong();
      const attempted = [...currentState.trivial.attemptedTeamIds, teamId];
      const remainingTeams = currentState.teams.filter((t) => !attempted.includes(t.id));
      const canRebound = !wasRebound && remainingTeams.length > 0;
      const updateWrongTeam = (t: Team): Team => {
        if (t.id !== teamId) return t;
        const st = t.stats || emptyStats();
        return {
          ...t,
          score: t.score - 5,
          stats: { ...st, wrong: st.wrong + 1, currentStreak: 0 },
        };
      };
      if (canRebound) {
        const reboundTeam = remainingTeams[0];
        window.setTimeout(() => soundEngine.playRebound(), 550);
        updateState((prev) => ({
          ...prev,
          teams: prev.teams.map(updateWrongTeam),
          trivial: {
            ...prev.trivial,
            stage: 'rebound_answering',
            selectedOption: null,
            tensionUntil: null,
            attemptedTeamIds: attempted,
            activeTeamId: reboundTeam.id,
            timerTotal: 10,
            timerRemaining: 10,
            timerRunning: true,
            timerUpdatedAt: Date.now(),
            lastPointsDelta: -5,
            lastMessage: `¡FALLO de ${teamName} (-5)! ¡REBOTE AUTOMÁTICO (10s) → ${reboundTeam.name}!`,
          },
        }));
      } else {
        updateState((prev) => ({
          ...prev,
          teams: prev.teams.map(updateWrongTeam),
          trivial: {
            ...prev.trivial,
            stage: 'revealed',
            selectedOption: opt,
            tensionUntil: null,
            attemptedTeamIds: attempted,
            activeTeamId: teamId,
            timerRunning: false,
            lastPointsDelta: -5,
            lastMessage: `¡FALLO de ${teamName} (-5 pts)! Respuesta correcta: ${q.correcta}`,
          },
        }));
      }
    }
  };

  const handleSelectOptionWithTension = (opt: OptionKey) => {
    if (tensionTimerRef.current !== null) clearTimeout(tensionTimerRef.current);
    const curr = stateRef.current;
    const tensionEnd = Date.now() + 5000;
    soundEngine.playTension(5000);

    const tensionState: GameState = {
      ...curr,
      trivial: {
        ...curr.trivial,
        stage: 'tension',
        selectedOption: opt,
        tensionUntil: tensionEnd,
        timerRunning: false,
        lastMessage: `Opción ${opt} marcada... ¡Tensión!`,
      },
    };
    stateRef.current = tensionState;
    onLocalStateChange(tensionState);
    pushState(tensionState);

    tensionTimerRef.current = window.setTimeout(() => {
      resolveOption(opt, stateRef.current);
    }, 5000);
  };

  const handleTimeoutOrFail = () => {
    const curr = stateRef.current;
    const teamId = curr.trivial.activeTeamId;
    const q = curr.trivial.activeQuestion;
    if (!teamId || !q) return;
    soundEngine.playWrong();
    const wasRebound = curr.trivial.attemptedTeamIds.length > 0;
    const teamName = curr.teams.find((t) => t.id === teamId)?.name || '';
    const attempted = [...curr.trivial.attemptedTeamIds, teamId];
    const remainingTeams = curr.teams.filter((t) => !attempted.includes(t.id));
    const canRebound = !wasRebound && remainingTeams.length > 0;

    const updateWrongTeam = (t: Team): Team => {
      if (t.id !== teamId) return t;
      const st = t.stats || emptyStats();
      return {
        ...t,
        score: t.score - 5,
        stats: { ...st, wrong: st.wrong + 1, currentStreak: 0 },
      };
    };

    if (canRebound) {
      const reboundTeam = remainingTeams[0];
      window.setTimeout(() => soundEngine.playRebound(), 550);
      updateState((prev) => ({
        ...prev,
        teams: prev.teams.map(updateWrongTeam),
        trivial: {
          ...prev.trivial,
          stage: 'rebound_answering',
          selectedOption: null,
          attemptedTeamIds: attempted,
          activeTeamId: reboundTeam.id,
          timerTotal: 10,
          timerRemaining: 10,
          timerRunning: true,
          timerUpdatedAt: Date.now(),
          lastPointsDelta: -5,
          lastMessage: `¡Tiempo/Fallo de ${teamName} (-5)! ¡REBOTE AUTOMÁTICO (10s) → ${reboundTeam.name}!`,
        },
      }));
    } else {
      updateState((prev) => ({
        ...prev,
        teams: prev.teams.map(updateWrongTeam),
        trivial: {
          ...prev.trivial,
          stage: 'revealed',
          attemptedTeamIds: attempted,
          activeTeamId: teamId,
          timerRunning: false,
          lastPointsDelta: -5,
          lastMessage: `¡Tiempo/Fallo de ${teamName} (-5 pts)! Respuesta correcta: ${q.correcta}`,
        },
      }));
    }
  };

  const startReboundForTeam = (teamId: string) => {
    soundEngine.playRebound();
    const teamName = stateRef.current.teams.find((t) => t.id === teamId)?.name || '';
    updateState((prev) => ({
      ...prev,
      trivial: {
        ...prev.trivial,
        stage: 'rebound_answering',
        activeTeamId: teamId,
        selectedOption: null,
        timerTotal: 10,
        timerRemaining: 10,
        timerRunning: true,
        timerUpdatedAt: Date.now(),
        lastMessage: `¡REBOTE! Responde ${teamName} (10s)`,
      },
    }));
  };

  const revealWithoutRebound = () => {
    const q = stateRef.current.trivial.activeQuestion;
    if (!q) return;
    updateState((prev) => ({
      ...prev,
      trivial: {
        ...prev.trivial,
        stage: 'revealed',
        timerRunning: false,
        lastMessage: `Respuesta correcta: ${q.correcta}`,
      },
    }));
  };

  // Pasapalabra setup & controls
  const initPasapalabra = (teamId?: string) => {
    const sorted = [...state.teams].sort((a, b) => b.score - a.score);
    const chosenTeam = state.teams.find((t) => t.id === teamId) || sorted[0];
    if (!chosenTeam) return;

    const names =
      chosenTeam.participants.length > 0
        ? chosenTeam.participants
        : ['Jugador 1', 'Jugador 2', 'Jugador 3'];

    const allSets = Array.from(
      new Set(bankRef.current.pasapalabra.map((q) => q.ronda_jugador))
    );
    const availableSets = allSets.length > 0 ? allSets : [1, 2, 3];
    const playedSets = stateRef.current.playedPasaSetsByRound || {};
    const prevUsedSets = new Set(stateRef.current.pasapalabra.players.map((p) => p.setNumber));
    const shuffle = (arr: number[]) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };
    const unplayedFresh = shuffle(
      availableSets.filter((s) => playedSets[s] === undefined && !prevUsedSets.has(s))
    );
    const unplayedPrev = shuffle(
      availableSets.filter((s) => playedSets[s] === undefined && prevUsedSets.has(s))
    );
    const alreadyPlayed = shuffle(availableSets.filter((s) => playedSets[s] !== undefined));
    const orderedSets = [...unplayedFresh, ...unplayedPrev, ...alreadyPlayed];

    const players: PasapalabraPlayerState[] = names.map((name, idx) => ({
      name,
      lang: 'ES',
      setNumber: orderedSets[idx % orderedSets.length],
      statuses: Object.fromEntries(VOWELS.map((v) => [v, 'pending' as VowelStatus])),
      score: 0,
      timeUsed: 0,
    }));

    updateState((prev) => ({
      ...prev,
      phase: 'pasapalabra',
      trivialWinnerTeamId: null,
      pasapalabra: {
        stage: 'cover',
        countdownValue: 3,
        winningTeamId: chosenTeam.id,
        players,
        activePlayerIndex: 0,
        activeVowelIndex: 0,
        timerRemaining: 60,
        timerRunning: false,
        timerUpdatedAt: Date.now(),
      },
    }));
  };

  const startPasapalabraWithCountdown = () => {
    clearPasaCountdown();
    soundEngine.playTick(true);
    updateState((prev) => {
      const roundNum = prev.currentRound ?? 0;
      const activeP = prev.pasapalabra.players[prev.pasapalabra.activePlayerIndex];
      const nextPlayedPasa =
        roundNum > 0 && activeP
          ? { ...(prev.playedPasaSetsByRound || {}), [activeP.setNumber]: roundNum }
          : prev.playedPasaSetsByRound || {};
      return {
        ...prev,
        playedPasaSetsByRound: nextPlayedPasa,
        pasapalabra: {
          ...prev.pasapalabra,
          stage: 'countdown',
          countdownValue: 3,
          timerRemaining: 60,
          timerRunning: false,
        },
      };
    });

    const t1 = window.setTimeout(() => {
      soundEngine.playTick(true);
      updateState((prev) => ({
        ...prev,
        pasapalabra: { ...prev.pasapalabra, countdownValue: 2 },
      }));
    }, 1000);

    const t2 = window.setTimeout(() => {
      soundEngine.playTick(true);
      updateState((prev) => ({
        ...prev,
        pasapalabra: { ...prev.pasapalabra, countdownValue: 1 },
      }));
    }, 2000);

    const t3 = window.setTimeout(() => {
      soundEngine.playCategoryReveal();
      updateState((prev) => ({
        ...prev,
        pasapalabra: {
          ...prev.pasapalabra,
          stage: 'playing',
          timerRemaining: 60,
          timerRunning: true,
          timerUpdatedAt: Date.now(),
        },
      }));
    }, 3000);

    pasaCountdownRef.current = [t1, t2, t3];
  };

  const setPhase = (phase: GamePhase) => {
    if (phase === 'pasapalabra' && state.pasapalabra.players.length === 0) {
      initPasapalabra();
      return;
    }
    if (phase === 'podium') {
      soundEngine.playVictory();
    }
    updateState((prev) => ({ ...prev, phase }));
  };

  const activePasaPlayer = state.pasapalabra.players[state.pasapalabra.activePlayerIndex];
  const activePasaSet: PasapalabraQuestion[] = useMemo(() => {
    if (!activePasaPlayer) return [];
    return bank.pasapalabra.filter((q) => q.ronda_jugador === activePasaPlayer.setNumber);
  }, [bank.pasapalabra, activePasaPlayer]);

  const setPlayerLang = (idx: number, lang: Lang) => {
    updateState((prev) => ({
      ...prev,
      pasapalabra: {
        ...prev.pasapalabra,
        players: prev.pasapalabra.players.map((p, i) => (i === idx ? { ...p, lang } : p)),
      },
    }));
  };

  const markPasapalabraVowel = (status: VowelStatus) => {
    if (!activePasaPlayer) return;
    const vowel = VOWELS[state.pasapalabra.activeVowelIndex];
    if (status === 'correct') soundEngine.playCorrect();
    if (status === 'wrong') soundEngine.playWrong();

    updateState((prev) => {
      const players = prev.pasapalabra.players.map((p, idx) => {
        if (idx !== prev.pasapalabra.activePlayerIndex) return p;
        const newStatuses = { ...p.statuses, [vowel]: status };
        const score = Object.values(newStatuses).filter((s) => s === 'correct').length;
        return { ...p, statuses: newStatuses, score };
      });
      const updatedStatuses = players[prev.pasapalabra.activePlayerIndex].statuses;
      const allDone = VOWELS.every(
        (v) => updatedStatuses[v] === 'correct' || updatedStatuses[v] === 'wrong'
      );
      let nextIdx = prev.pasapalabra.activeVowelIndex;
      for (let step = 1; step <= 5; step++) {
        const candidate = (prev.pasapalabra.activeVowelIndex + step) % 5;
        const st = updatedStatuses[VOWELS[candidate]];
        if (st === 'pending' || st === 'passed') {
          nextIdx = candidate;
          break;
        }
      }
      return {
        ...prev,
        pasapalabra: {
          ...prev.pasapalabra,
          players,
          activeVowelIndex: nextIdx,
          timerRunning: allDone ? false : prev.pasapalabra.timerRunning,
        },
      };
    });
  };

  const resetGame = () => {
    if (!window.confirm('¿Reiniciar marcadores y empezar una nueva ronda? (Las preguntas ya jugadas en rondas anteriores seguirán bloqueadas para no repetirse)')) return;
    soundEngine.stopHalftimeSting();
    setHalftimeStingPlaying(false);
    setTeamsOpen(true);
    updateState((prev) => ({
      ...prev,
      phase: 'lobby',
      usedQuestionIds: [],
      trivialWinnerTeamId: null,
      halftimeReached: false,
      halftimeActive: false,
      halftimeRemaining: 300,
      halftimeRunning: false,
      testMode: false,
      rulesOpen: false,
      assignedTeamId: null,
      coinFlipActive: false,
      coinFlipFlipping: false,
      coinFlipWinnerTeamId: null,
      teams: prev.teams.map((t) => ({ ...t, score: 0, stats: emptyStats() })),
      trivial: {
        activeQuestion: null,
        stage: 'idle',
        activeTeamId: null,
        attemptedTeamIds: [],
        selectedOption: null,
        tensionUntil: null,
        timerTotal: 30,
        timerRemaining: 30,
        timerRunning: false,
        timerUpdatedAt: Date.now(),
        lastPointsDelta: null,
        lastMessage: null,
        buzzResults: [],
      },
      pasapalabra: {
        stage: 'cover',
        countdownValue: 3,
        winningTeamId: null,
        players: [],
        activePlayerIndex: 0,
        activeVowelIndex: 0,
        timerRemaining: 60,
        timerRunning: false,
        timerUpdatedAt: Date.now(),
      },
    }));
  };

  const hardResetAll = () => {
    if (
      !window.confirm(
        '⚠️ RESET TOTAL: Esto borrará el historial de TODAS las rondas jugadas y marcará todas las preguntas (Trivial y Pasapalabra) como nuevas. ¿Continuar?'
      )
    ) {
      return;
    }
    soundEngine.stopHalftimeSting();
    setHalftimeStingPlaying(false);
    setTeamsOpen(true);
    updateState((prev) => ({
      ...prev,
      phase: 'lobby',
      currentRound: 0,
      playedTrivialByRound: {},
      playedPasaSetsByRound: {},
      usedQuestionIds: [],
      trivialWinnerTeamId: null,
      halftimeReached: false,
      halftimeActive: false,
      halftimeRemaining: 300,
      halftimeRunning: false,
      testMode: false,
      rulesOpen: false,
      assignedTeamId: null,
      coinFlipActive: false,
      coinFlipFlipping: false,
      coinFlipWinnerTeamId: null,
      teams: prev.teams.map((t) => ({ ...t, score: 0, stats: emptyStats() })),
      trivial: {
        activeQuestion: null,
        stage: 'idle',
        activeTeamId: null,
        attemptedTeamIds: [],
        selectedOption: null,
        tensionUntil: null,
        timerTotal: 30,
        timerRemaining: 30,
        timerRunning: false,
        timerUpdatedAt: Date.now(),
        lastPointsDelta: null,
        lastMessage: null,
        buzzResults: [],
      },
      pasapalabra: {
        stage: 'cover',
        countdownValue: 3,
        winningTeamId: null,
        players: [],
        activePlayerIndex: 0,
        activeVowelIndex: 0,
        timerRemaining: 60,
        timerRunning: false,
        timerUpdatedAt: Date.now(),
      },
    }));
  };

  const activeQ = state.trivial.activeQuestion;
  const familyName = state.familyName?.trim() || 'Familia Blanco';
  const activeYtUrl = state.youtubeMusicUrl !== undefined ? state.youtubeMusicUrl : DEFAULT_YT_URL;
  const activeYtVolume = state.youtubeMusicVolume ?? 35;
  const shouldPlayAmbient =
    (state.phase === 'lobby' || (state.halftimeActive && !halftimeStingPlaying) || state.phase === 'podium') &&
    !state.testMode;

  return (
    <div style={{ padding: '20px 20px 60px', maxWidth: 980, margin: '0 auto', position: 'relative', zIndex: 10 }}>
      <YouTubeAmbientPlayer url={activeYtUrl} shouldPlay={shouldPlayAmbient} volume={activeYtVolume} />
      {/* TOP BAR */}
      <header
        className="festive-card"
        style={{
          padding: '12px 18px',
          marginBottom: 14,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <h1 className="font-festive gold-title" style={{ margin: 0, fontSize: '1.55rem' }}>
          Control de Emisión · {familyName}
        </h1>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button
            className={`btn ${state.rulesOpen ? 'btn-gold' : 'btn-slate'}`}
            style={{ padding: '7px 12px', fontSize: '0.85rem' }}
            onClick={() => updateState((p) => ({ ...p, rulesOpen: !p.rulesOpen, testMode: false }))}
            title="Muestra u oculta el reglamento del concurso en la TV"
          >
            {state.rulesOpen ? 'Cerrar Reglamento' : 'Reglamento TV'}
          </button>

          <button
            className="btn btn-slate"
            style={{
              padding: '7px 12px',
              fontSize: '0.85rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              borderColor: state.rulesOpen ? 'rgba(212, 175, 55, 0.55)' : undefined,
            }}
            onClick={() =>
              updateState((p) => {
                const order: Lang[] = ['PT', 'ES', 'EN'];
                const cur = p.rulesLang || 'PT';
                const next = order[(order.indexOf(cur) + 1) % order.length];
                return { ...p, rulesLang: next };
              })
            }
            title="Cambia el idioma del reglamento en la TV (PT / ES / EN)"
          >
            <FlagIcon lang={state.rulesLang || 'PT'} size={16} />
            <span>Idioma: {state.rulesLang || 'PT'}</span>
          </button>

          <button className="btn btn-crimson" style={{ padding: '7px 12px', fontSize: '0.85rem' }} onClick={() => window.open('/tv', '_blank')}>
            Abrir Visor TV
          </button>

          <button
            className={`btn ${state.testMode ? 'btn-gold' : 'btn-slate'}`}
            style={{ padding: '7px 12px', fontSize: '0.85rem' }}
            onClick={() => updateState((p) => ({ ...p, testMode: !p.testMode, rulesOpen: false }))}
          >
            {state.testMode ? 'Cerrar Prueba TV' : 'Prueba TV'}
          </button>

          <select
            className="input-dark"
            style={{ padding: '6px 10px', fontSize: '0.85rem' }}
            value={state.tvLangMode}
            onChange={(e) => updateState((p) => ({ ...p, tvLangMode: e.target.value as TvLangMode }))}
          >
            <option value="ES">TV: ES</option>
            <option value="EN">TV: EN</option>
            <option value="PT">TV: PT</option>
            <option value="ALL">TV: 3 Idiomas</option>
          </select>

          <select
            className="input-dark"
            style={{
              padding: '6px 10px',
              fontSize: '0.85rem',
              borderColor: (state.currentRound ?? 0) > 0 ? 'rgba(212, 175, 55, 0.65)' : undefined,
              color: (state.currentRound ?? 0) > 0 ? '#fde68a' : undefined,
              fontWeight: 700,
            }}
            value={state.currentRound ?? 0}
            onChange={(e) => updateState((p) => ({ ...p, currentRound: Number(e.target.value) }))}
            title="En Modo Test no se marcan las preguntas como jugadas. En Ronda 1..10 quedan registradas para no repetirse en rondas siguientes."
          >
            <option value={0}>🧪 Modo Test (no guarda)</option>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((r) => (
              <option key={r} value={r}>
                Ronda {r}
              </option>
            ))}
          </select>

          <button className="btn btn-slate" style={{ padding: '7px 12px', fontSize: '0.85rem' }} onClick={resetGame} title="Reinicia marcadores para la siguiente ronda conservando el historial de preguntas ya salidas">
            Reiniciar ronda
          </button>
        </div>
      </header>

      {/* PHASE TABS */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {(
          [
            ['lobby', 'Equipos / Inicio'],
            ['trivial', 'Trivial'],
            ['pasapalabra', 'Pasapalabra'],
            ['podium', 'Podio'],
          ] as [GamePhase, string][]
        ).map(([ph, label]) => (
          <button
            key={ph}
            className={`btn ${state.phase === ph ? 'btn-gold' : 'btn-slate'}`}
            style={{ flex: '1 1 140px' }}
            onClick={() => setPhase(ph)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* COLLAPSIBLE CONFIG DRAWERS */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
        {/* Teams Drawer */}
        <section className="festive-card" style={{ padding: '10px 16px' }}>
          <button
            onClick={() => setTeamsOpen((o) => !o)}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              color: '#fbbf24',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              padding: '4px 0',
              fontSize: '1rem',
              fontWeight: 700,
            }}
          >
            <span>
              Equipos y Participantes{' '}
              <span style={{ color: '#9cb0a8', fontWeight: 500, fontSize: '0.86rem', marginLeft: 8 }}>
                ({state.teams.map((t) => `${t.name}: ${t.score} pts`).join(' · ')})
              </span>
            </span>
            <span>{teamsOpen ? '▲ Ocultar' : '▼ Editar'}</span>
          </button>

          {teamsOpen && (
            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 10, background: 'rgba(0,0,0,0.28)', border: '1px solid rgba(212, 175, 55, 0.25)' }}>
                <label style={{ fontSize: '0.88rem', fontWeight: 700, color: '#ecd06f' }}>
                  Nombre de la familia / concurso:
                </label>
                <input
                  className="input-dark"
                  style={{ flex: 1, minWidth: 200, fontWeight: 700 }}
                  placeholder="Ej. Familia Blanco"
                  value={state.familyName ?? 'Familia Blanco'}
                  onChange={(e) => updateState((p) => ({ ...p, familyName: e.target.value }))}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                {state.teams.map((team) => (
                  <div
                    key={team.id}
                    style={{
                      background: 'rgba(0,0,0,0.28)',
                      border: '1px solid rgba(251,191,36,0.25)',
                      borderRadius: 12,
                      padding: 12,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                      <input
                        className="input-dark"
                        style={{ flex: 1, fontWeight: 700 }}
                        value={team.name}
                        onChange={(e) => updateTeamName(team.id, e.target.value)}
                      />
                      <span style={{ fontWeight: 800, color: '#fbbf24', minWidth: 50, textAlign: 'right' }}>
                        {team.score} pts
                      </span>
                      {state.teams.length > 2 && (
                        <button className="btn btn-slate" style={{ padding: '4px 8px' }} onClick={() => removeTeam(team.id)}>
                          ✕
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                      {[-10, -5, +5, +10].map((d) => (
                        <button
                          key={d}
                          className="btn btn-slate"
                          style={{ padding: '3px 6px', fontSize: '0.78rem', flex: 1 }}
                          onClick={() => adjustScore(team.id, d)}
                        >
                          {d > 0 ? `+${d}` : d}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                      {team.participants.map((p, idx) => (
                        <span
                          key={idx}
                          style={{
                            background: 'rgba(251,191,36,0.18)',
                            border: '1px solid rgba(251,191,36,0.4)',
                            borderRadius: 999,
                            padding: '2px 9px',
                            fontSize: '0.82rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          {p}
                          <button
                            onClick={() => removeParticipant(team.id, idx)}
                            style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', padding: 0, fontWeight: 800 }}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input-dark"
                        style={{ flex: 1, fontSize: '0.85rem' }}
                        placeholder="Añadir participante..."
                        value={participantInputs[team.id] || ''}
                        onChange={(e) => setParticipantInputs((prev) => ({ ...prev, [team.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') addParticipant(team.id);
                        }}
                      />
                      <button className="btn btn-emerald" style={{ padding: '6px 12px' }} onClick={() => addParticipant(team.id)}>
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input-dark"
                  style={{ flex: 1 }}
                  placeholder="Nombre nuevo equipo (ej. Equipo C)..."
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addTeam();
                  }}
                />
                <button className="btn btn-gold" onClick={addTeam}>
                  + Añadir Equipo
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Mobile Buzzers Drawer */}
        <section className="festive-card" style={{ padding: '10px 16px' }}>
          <button
            onClick={() => setMobileBuzzOpen((o) => !o)}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              color: '#fbbf24',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              padding: '4px 0',
              fontSize: '0.95rem',
              fontWeight: 700,
            }}
          >
            <span>
              📱 Pulsadores en Móvil (Wi-Fi){' '}
              {networkInfo && (
                <span style={{ color: '#9cb0a8', fontWeight: 500, fontSize: '0.84rem', marginLeft: 8 }}>
                  ({networkInfo.buzzerUrl})
                </span>
              )}
            </span>
            <span>{mobileBuzzOpen ? '▲ Ocultar' : '▼ Conectar móviles'}</span>
          </button>

          {mobileBuzzOpen && (
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
              {networkInfo?.qrSvg && (
                <div
                  style={{
                    background: '#ffffff',
                    padding: 8,
                    borderRadius: 10,
                    lineHeight: 0,
                    flexShrink: 0,
                  }}
                  dangerouslySetInnerHTML={{ __html: networkInfo.qrSvg }}
                />
              )}
              <div style={{ flex: 1, minWidth: 230, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p style={{ margin: 0, fontSize: '0.9rem', color: '#e2e8f0', lineHeight: 1.45 }}>
                  Conecta los dos móviles al <strong>mismo Wi-Fi</strong> que este portátil y escanea el código QR (o abre el enlace en el navegador del móvil):
                </p>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <code style={{ padding: '6px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(212,175,55,0.35)', color: '#fde68a', fontSize: '0.9rem' }}>
                    {networkInfo?.buzzerUrl || 'http://localhost:3000/pulsador'}
                  </code>
                  {networkInfo && (
                    <button
                      type="button"
                      className="btn btn-slate"
                      style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                      onClick={() => {
                        navigator.clipboard?.writeText(networkInfo.buzzerUrl).catch(() => {});
                        setCopiedBuzzerUrl(true);
                        window.setTimeout(() => setCopiedBuzzerUrl(false), 1800);
                      }}
                    >
                      {copiedBuzzerUrl ? '✓ Copiado' : 'Copiar enlace'}
                    </button>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#9cb0a8' }}>
                  Si Windows pide permiso de Firewall al iniciar el servidor, marca <strong>Redes privadas</strong> y pulsa <strong>Permitir acceso</strong>.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Excel Drawer */}
        <section className="festive-card" style={{ padding: '10px 16px' }}>
          <button
            onClick={() => setExcelOpen((o) => !o)}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              color: '#fbbf24',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              padding: '4px 0',
              fontSize: '0.95rem',
              fontWeight: 700,
            }}
          >
            <span>
              Banco de Preguntas (Excel){' '}
              <span style={{ color: '#9cb0a8', fontWeight: 500, fontSize: '0.85rem', marginLeft: 8 }}>
                ({bankSummary.totalTrivial} Trivial{bankSummary.totalWithImages ? ` · ${bankSummary.totalWithImages} con imagen` : ''} · {bankSummary.totalPasapalabra} Pasapalabra)
              </span>
            </span>
            <span>{excelOpen ? '▲ Ocultar' : '▼ Gestionar'}</span>
          </button>

          {excelOpen && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {CATEGORIES.map((c) => (
                  <span key={c} className={`cat-${c}`} style={{ fontSize: '0.78rem', padding: '3px 8px', borderRadius: 6, fontWeight: 700 }}>
                    {c}: {bankSummary.byCategory[c] || 0}
                  </span>
                ))}
              </div>
              <input ref={fileInputRef} type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleUploadExcel} />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-blue" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
                  {uploading ? 'Subiendo...' : '📤 Cargar otro Excel (.xlsx)'}
                </button>
                <a className="btn btn-slate" href="/api/template" style={{ textDecoration: 'none' }}>
                  📥 Descargar Plantilla
                </a>
              </div>
              {uploadMsg && <p style={{ margin: 0, fontSize: '0.85rem', color: '#fde68a' }}>{uploadMsg}</p>}
            </div>
          )}
        </section>

        {/* YouTube Ambient Music Drawer */}
        <section className="festive-card" style={{ padding: '10px 16px' }}>
          <button
            onClick={() => setMusicOpen((o) => !o)}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              color: '#fbbf24',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              padding: '4px 0',
              fontSize: '0.95rem',
              fontWeight: 700,
            }}
          >
            <span>
              Música de Fondo (YouTube){' '}
              <span style={{ color: '#9cb0a8', fontWeight: 500, fontSize: '0.85rem', marginLeft: 8 }}>
                ({activeYtUrl ? (shouldPlayAmbient ? 'Reproduciendo' : 'En pausa automática') : 'Desactivada'} · Vol {activeYtVolume}%)
              </span>
            </span>
            <span>{musicOpen ? '▲ Ocultar' : '▼ Configurar'}</span>
          </button>

          {musicOpen && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: '0.82rem', color: '#9cb0a8' }}>Bienvenida, Descanso y Podio (Navidad):</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="input-dark"
                  style={{ flex: 1, minWidth: 240 }}
                  placeholder="Pega enlace de YouTube..."
                  value={ytUrlDraft}
                  onChange={(e) => setYtUrlDraft(e.target.value)}
                />
                <button
                  className="btn btn-gold"
                  onClick={() => updateState((p) => ({ ...p, youtubeMusicUrl: ytUrlDraft.trim() }))}
                >
                  Aplicar enlace
                </button>
                <button
                  className="btn btn-slate"
                  onClick={() => {
                    setYtUrlDraft('');
                    updateState((p) => ({ ...p, youtubeMusicUrl: '' }));
                  }}
                >
                  Quitar música
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: '0.88rem', color: '#9cb0a8' }}>
                <span>Volumen ambiental:</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activeYtVolume}
                  onChange={(e) => updateState((p) => ({ ...p, youtubeMusicVolume: Number(e.target.value) }))}
                  style={{ flex: 1, maxWidth: 240 }}
                />
                <strong style={{ color: '#ecd06f', minWidth: 40 }}>{activeYtVolume}%</strong>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* MAIN PHASE PANEL */}
      <main style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {state.testMode && (
          <section
            className="festive-card"
            style={{
              padding: '14px 18px',
              border: '1.5px solid #d4af37',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#ecd06f' }}>
                Modo Prueba HDMI y Audio activo en TV
              </div>
              <div style={{ fontSize: '0.92rem', color: '#9cb0a8' }}>
                Comprueba que la TV muestra las 3 banderas y reproduce el sonido por los altavoces de la televisión.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn btn-emerald"
                onClick={() => {
                  soundEngine.playCategoryReveal();
                  updateState((p) => ({ ...p, audioTestTick: (p.audioTestTick || 0) + 1 }));
                }}
              >
                Probar Sonido en TV
              </button>
              <button className="btn btn-slate" onClick={() => updateState((p) => ({ ...p, testMode: false }))}>
                Cerrar Prueba
              </button>
            </div>
          </section>
        )}

        {state.halftimeActive && (
          <section
            className="festive-card"
            style={{
              padding: '16px 20px',
              border: '1.5px solid #d4af37',
              background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.16), rgba(14, 29, 24, 0.96))',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#ecd06f' }}>
                Descanso · 50 puntos alcanzados
              </div>
              <div className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f8f5ee', marginTop: 2 }}>
                Pausa de mitad de partida · {formatMMSS(state.halftimeRemaining ?? 300)}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn btn-slate"
                onClick={() => updateState((p) => ({ ...p, halftimeRunning: !p.halftimeRunning }))}
              >
                {state.halftimeRunning ? 'Pausar' : 'Reanudar reloj'}
              </button>
              <button
                className="btn btn-slate"
                onClick={() => updateState((p) => ({ ...p, halftimeRemaining: 300, halftimeRunning: true }))}
              >
                Reiniciar 5:00
              </button>
              <button
                className="btn btn-gold"
                onClick={() => updateState((p) => ({ ...p, halftimeActive: false, halftimeRunning: false }))}
              >
                Reanudar Concurso →
              </button>
            </div>
          </section>
        )}

        {state.phase === 'lobby' && (
          <section className="festive-card" style={{ padding: 28, textAlign: 'center' }}>
            <h2 style={{ margin: '0 0 10px', color: '#fbbf24' }}>🏠 Pantalla de Bienvenida en TV</h2>
            <p style={{ color: '#cbd5e1', maxWidth: 560, margin: '0 auto 20px' }}>
              Configura arriba los equipos y participantes. Al pulsar el botón se contraerán automáticamente para darte una vista limpia.
            </p>
            <button className="btn btn-gold" style={{ padding: '14px 28px', fontSize: '1.1rem' }} onClick={() => setPhase('trivial')}>
              🎯 Comenzar Trivial →
            </button>
          </section>
        )}

        {state.phase === 'trivial' && (
          <>
            {state.trivialWinnerTeamId && (() => {
              const winTeam = state.teams.find((t) => t.id === state.trivialWinnerTeamId);
              if (!winTeam) return null;
              return (
                <section
                  className="festive-card"
                  style={{
                    padding: '18px 22px',
                    border: '2px solid #d4af37',
                    background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.22), rgba(14, 29, 24, 0.96))',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#ecd06f' }}>
                      Objetivo alcanzado · {WINNING_SCORE} puntos
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f8f5ee', marginTop: 2 }}>
                      {winTeam.name} ha ganado el Trivial ({winTeam.score} pts)
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button className="btn btn-gold" onClick={() => initPasapalabra(winTeam.id)}>
                      Pasar al Pasapalabra Final →
                    </button>
                    <button
                      className="btn btn-slate"
                      onClick={() => updateState((p) => ({ ...p, trivialWinnerTeamId: null }))}
                    >
                      Seguir jugando
                    </button>
                  </div>
                </section>
              );
            })()}

            <section className="festive-card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <h2 style={{ margin: 0, color: '#ecd06f', fontSize: '1.15rem' }}>Pregunta en Vivo</h2>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-slate"
                    onClick={() =>
                      flipCoinForAssignment(
                        state.trivial.stage === 'buzzer_open' || state.trivial.stage === 'idle'
                      )
                    }
                    disabled={state.wheelSpinning || state.coinFlipFlipping}
                    title="Lanza la moneda cuando ningún equipo quiera responder"
                  >
                    🪙 {state.coinFlipFlipping ? 'Lanzando...' : 'Lanzar Moneda'}
                  </button>
                  <button className="btn btn-crimson" onClick={spinWheelAndPick} disabled={state.wheelSpinning}>
                    {state.wheelSpinning ? 'Girando ruleta...' : 'Siguiente Pregunta (Ruleta)'}
                  </button>
                  {state.wheelSpinning && (
                    <button
                      className="btn btn-slate"
                      style={{ padding: '7px 12px', fontSize: '0.82rem' }}
                      onClick={() => {
                        if (wheelTimerRef.current !== null) {
                          clearTimeout(wheelTimerRef.current);
                          wheelTimerRef.current = null;
                        }
                        if (wheelRevealSoundRef.current !== null) {
                          clearTimeout(wheelRevealSoundRef.current);
                          wheelRevealSoundRef.current = null;
                        }
                        pickAndLaunchForCategory(state.wheelTargetCategory || CATEGORIES[0]);
                      }}
                    >
                      Lanzar ya →
                    </button>
                  )}
                </div>
              </div>

              {activeQ ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Status + Corner Timer */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: 'rgba(0,0,0,0.35)',
                      padding: '8px 12px',
                      borderRadius: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span className={`cat-${activeQ.categoria}`} style={{ padding: '4px 10px', borderRadius: 6, fontWeight: 800 }}>
                        #{activeQ.id} · {activeQ.categoria}
                      </span>
                      <span style={{ fontWeight: 700, color: '#fde68a' }}>
                        {state.trivial.lastMessage || state.trivial.stage}
                      </span>
                      {state.trivial.buzzResults && state.trivial.buzzResults.length > 0 && (
                        <span className="tabular-nums" style={{ fontSize: '0.82rem', color: '#9cb0a8' }}>
                          ({state.trivial.buzzResults
                            .map((r, i) =>
                              `${i + 1}º ${r.teamName} ${(r.reactionMs / 1000).toFixed(2)}s${!r.isWinner && r.deltaMs > 0 ? ` +${(r.deltaMs / 1000).toFixed(2)}s` : ''}`
                            )
                            .join(' · ')})
                        </span>
                      )}
                    </div>

                    {/* Unobtrusive corner timer */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, opacity: 0.88 }}>
                      <span
                        style={{
                          fontSize: '1.1rem',
                          fontWeight: 800,
                          color: state.trivial.timerRemaining <= 5 ? '#f87171' : '#fbbf24',
                        }}
                      >
                        ⏱ {state.trivial.timerRemaining}s
                      </span>
                      <button
                        className="btn btn-slate"
                        style={{ padding: '3px 7px', fontSize: '0.75rem' }}
                        title="Pausar / Reanudar"
                        onClick={() =>
                          updateState((p) => ({
                            ...p,
                            trivial: { ...p.trivial, timerRunning: !p.trivial.timerRunning },
                          }))
                        }
                      >
                        {state.trivial.timerRunning ? '⏸' : '▶'}
                      </button>
                      <button
                        className="btn btn-slate"
                        style={{ padding: '3px 6px', fontSize: '0.72rem', opacity: 0.7 }}
                        title="Añadir 5 segundos"
                        onClick={() =>
                          updateState((p) => ({
                            ...p,
                            trivial: { ...p.trivial, timerRemaining: p.trivial.timerRemaining + 5 },
                          }))
                        }
                      >
                        +5s
                      </button>
                    </div>
                  </div>

                  {/* Question text + optional thumbnail */}
                  <div style={{ background: 'rgba(255,255,255,0.05)', padding: 14, borderRadius: 10, display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.05rem', fontWeight: 700, color: '#fefce8' }}>
                        <FlagIcon lang="PT" size={22} />
                        <span>{activeQ.pregunta_pt}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.05rem', fontWeight: 700, color: '#fefce8' }}>
                        <FlagIcon lang="ES" size={22} />
                        <span>{activeQ.pregunta_es}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.05rem', fontWeight: 700, color: '#fefce8' }}>
                        <FlagIcon lang="EN" size={22} />
                        <span>{activeQ.pregunta_en}</span>
                      </div>
                    </div>
                    {activeQ.imagen && (
                      <img
                        src={/^https?:\/\//i.test(activeQ.imagen) ? activeQ.imagen : `/api/images/${encodeURIComponent(activeQ.imagen)}`}
                        alt=""
                        style={{ maxHeight: 96, maxWidth: 140, borderRadius: 8, objectFit: 'contain', border: '1px solid rgba(212,175,55,0.4)', background: 'rgba(0,0,0,0.4)', padding: 4 }}
                      />
                    )}
                  </div>

                  {/* Step 1: Buzzer */}
                  {(state.trivial.stage === 'idle' || state.trivial.stage === 'buzzer_open') && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      {state.teams.map((t) => (
                        <button
                          key={t.id}
                          className="btn btn-gold"
                          style={{ padding: '14px 20px', fontSize: '1.05rem', flex: '1 1 180px' }}
                          onClick={() => handleTeamBuzz(t.id)}
                        >
                          🔔 ¡Pulsó {t.name}!
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Step 2: 4 Options + Team correction */}
                  {(state.trivial.stage === 'team_answering' || state.trivial.stage === 'rebound_answering') && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {state.trivial.stage === 'team_answering' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: '0.84rem', color: '#9cb0a8' }}>
                          <span>Cambiar equipo (si hubo equivocación):</span>
                          {state.teams.map((t) => (
                            <button
                              key={t.id}
                              className={`btn ${state.trivial.activeTeamId === t.id ? 'btn-gold' : 'btn-slate'}`}
                              style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                              onClick={() => switchAnsweringTeam(t.id)}
                            >
                              {t.name}
                            </button>
                          ))}
                        </div>
                      )}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                        {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => {
                          const field = `opcion_${key.toLowerCase()}_es` as keyof TrivialQuestion;
                          const isCorrect = activeQ.correcta === key;
                          return (
                            <button
                              key={key}
                              className="btn btn-slate"
                              style={{
                                justifyContent: 'flex-start',
                                textAlign: 'left',
                                padding: '12px 14px',
                                border: isCorrect ? '2px solid #10b981' : '1px solid rgba(255,255,255,0.2)',
                              }}
                              onClick={() => handleSelectOptionWithTension(key)}
                            >
                              <span style={{ fontWeight: 800, color: '#fbbf24' }}>{key})</span>
                              <span style={{ flex: 1 }}>{String(activeQ[field])}</span>
                              {isCorrect && (
                                <span style={{ fontSize: '0.72rem', background: '#10b981', padding: '2px 6px', borderRadius: 4 }}>
                                  OK
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button className="btn btn-crimson" onClick={handleTimeoutOrFail}>
                          ⏱ Tiempo / Fallo (-5 pts)
                        </button>
                        {state.trivial.stage === 'rebound_answering' && (
                          <button className="btn btn-slate" onClick={revealWithoutRebound}>
                            👁 Sin respuesta (Revelar {activeQ.correcta})
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tension */}
                  {state.trivial.stage === 'tension' && (
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 10,
                        background: 'rgba(249, 115, 22, 0.25)',
                        border: '2px solid #f97316',
                        textAlign: 'center',
                        fontWeight: 800,
                      }}
                    >
                      🟠 Tensión en curso (5s)... Opción {state.trivial.selectedOption}
                    </div>
                  )}

                  {/* Step 3: Rebound */}
                  {state.trivial.stage === 'rebound_open' && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      {state.teams
                        .filter((t) => !state.trivial.attemptedTeamIds.includes(t.id))
                        .map((t) => (
                          <button
                            key={t.id}
                            className="btn btn-orange"
                            style={{ padding: '12px 20px', flex: '1 1 180px' }}
                            onClick={() => startReboundForTeam(t.id)}
                          >
                            ⚡ Rebote 5s → {t.name}
                          </button>
                        ))}
                      <button className="btn btn-slate" onClick={revealWithoutRebound}>
                        👁 Sin rebote (Revelar {activeQ.correcta})
                      </button>
                    </div>
                  )}

                  {/* Revealed */}
                  {state.trivial.stage === 'revealed' && (
                    <div
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: 'rgba(16, 185, 129, 0.18)',
                        border: '1px solid #10b981',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <span>
                        ✅ Correcta: <strong>{activeQ.correcta}</strong>
                      </span>
                      <button className="btn btn-crimson" onClick={spinWheelAndPick} disabled={state.wheelSpinning}>
                        Siguiente Pregunta (Ruleta) →
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p style={{ color: '#cbd5e1', margin: 0 }}>
                  Pulsa <strong>Siguiente Pregunta (Ruleta)</strong> o la <strong>barra espaciadora</strong> para girar la ruleta en la TV y lanzar la pregunta.
                </p>
              )}
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(212, 175, 55, 0.16)', fontSize: '0.78rem', color: '#9cb0a8' }}>
                Atajos: <strong>← / →</strong> Elegir equipo · <strong>1/A, 2/B, 3/C, 4/D</strong> Confirmar opción · <strong>Espacio</strong> Siguiente ruleta
              </div>
            </section>

            {/* Collapsible Manual Question Picker */}
            <section className="festive-card" style={{ padding: '10px 16px' }}>
              <button
                onClick={() => setManualPickerOpen((o) => !o)}
                style={{
                  width: '100%',
                  background: 'none',
                  border: 'none',
                  color: '#cbd5e1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  padding: '4px 0',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                <span>📚 Selector manual de preguntas ({filteredQuestions.length})</span>
                <span>{manualPickerOpen ? '▲ Ocultar' : '▼ Abrir'}</span>
              </button>

              {manualPickerOpen && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                    <select className="input-dark" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
                      <option value="Todas">Todas las categorías</option>
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input-dark"
                      style={{ flex: 1 }}
                      placeholder="Buscar por texto o #ID..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {filteredQuestions.slice(0, 60).map((q) => {
                      const playedRound = state.playedTrivialByRound?.[q.id];
                      const used = state.usedQuestionIds.includes(q.id) || playedRound !== undefined;
                      return (
                        <div
                          key={q.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '6px 10px',
                            borderRadius: 8,
                            background: used ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.06)',
                            opacity: used ? 0.55 : 1,
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0, fontSize: '0.86rem' }}>
                            <span className={`cat-${q.categoria}`} style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: 4, marginRight: 6, fontWeight: 700 }}>
                              {q.categoria}
                            </span>
                            {playedRound !== undefined && (
                              <span style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: 4, marginRight: 6, fontWeight: 700, background: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}>
                                Ronda {playedRound}
                              </span>
                            )}
                            {q.imagen && (
                              <span style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: 4, marginRight: 6, fontWeight: 700, background: 'rgba(212, 175, 55, 0.22)', color: '#ecd06f', border: '1px solid rgba(212, 175, 55, 0.45)' }}>
                                Imagen
                              </span>
                            )}
                            #{q.id} {q.pregunta_es}
                          </div>
                          <button className="btn btn-gold" style={{ padding: '4px 10px', fontSize: '0.78rem' }} onClick={() => loadQuestion(q, true)}>
                            {used ? 'Repetir' : 'Lanzar'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {state.phase === 'pasapalabra' && (
          <section className="festive-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, color: '#fbbf24' }}>⭕ Pasapalabra Final</h2>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-slate"
                  style={{ padding: '7px 12px', fontSize: '0.85rem' }}
                  onClick={() => initPasapalabra(state.pasapalabra.winningTeamId || undefined)}
                  title="Sortea un nuevo lote aleatorio de palabras para cada jugador"
                >
                  🎲 Nuevas palabras
                </button>
                <select
                  className="input-dark"
                  value={state.pasapalabra.winningTeamId || ''}
                  onChange={(e) => initPasapalabra(e.target.value)}
                >
                  {state.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      Ganador: {t.name} ({t.score} pts)
                    </option>
                  ))}
                </select>
                <button className="btn btn-gold" onClick={() => setPhase('podium')}>
                  🏆 Podio
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 16 }}>
              {state.pasapalabra.players.map((pl, idx) => {
                const isActive = idx === state.pasapalabra.activePlayerIndex;
                return (
                  <div
                    key={idx}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      background: isActive ? 'rgba(251, 191, 36, 0.2)' : 'rgba(0,0,0,0.3)',
                      border: isActive ? '2px solid #fbbf24' : '1px solid rgba(255,255,255,0.15)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{pl.name}</strong>
                      <span style={{ color: '#fbbf24', fontWeight: 800 }}>{pl.score}/5</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <select
                        className="input-dark"
                        style={{ flex: 1, fontSize: '0.8rem', padding: '4px 6px' }}
                        value={pl.lang}
                        onChange={(e) => setPlayerLang(idx, e.target.value as Lang)}
                      >
                        <option value="ES">🇪🇸 ES</option>
                        <option value="EN">🇬🇧 EN</option>
                        <option value="PT">🇧🇷 PT</option>
                      </select>
                      <button
                        className={`btn ${isActive ? 'btn-gold' : 'btn-slate'}`}
                        style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                        onClick={() => {
                          clearPasaCountdown();
                          updateState((p) => ({
                            ...p,
                            pasapalabra: {
                              ...p.pasapalabra,
                              stage: 'cover',
                              countdownValue: 3,
                              activePlayerIndex: idx,
                              activeVowelIndex: 0,
                              timerRemaining: 60,
                              timerRunning: false,
                            },
                          }));
                        }}
                      >
                        {isActive ? 'En turno' : 'Activar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {activePasaPlayer && (state.pasapalabra.stage === 'cover' || !state.pasapalabra.stage) && (
              <div style={{ background: 'rgba(0,0,0,0.3)', padding: 24, borderRadius: 12, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#fde68a' }}>
                  Portada en TV — Turno de <strong>{activePasaPlayer.name}</strong> ({activePasaPlayer.lang})
                </div>
                <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.92rem' }}>
                  Elige el idioma del jugador arriba y pulsa el botón cuando esté listo. Sonará la cuenta atrás 3, 2, 1 y arrancará el reloj.
                </p>
                <button className="btn btn-emerald" style={{ padding: '14px 28px', fontSize: '1.1rem' }} onClick={startPasapalabraWithCountdown}>
                  ▶ ¡Empezar Rosco! (3, 2, 1...)
                </button>
              </div>
            )}

            {activePasaPlayer && state.pasapalabra.stage === 'countdown' && (
              <div style={{ background: 'rgba(251, 191, 36, 0.16)', border: '2px solid #fbbf24', padding: 24, borderRadius: 12, textAlign: 'center', fontSize: '1.3rem', fontWeight: 800, color: '#fde68a' }}>
                ⏱ El tiempo comienza en {state.pasapalabra.countdownValue}...
              </div>
            )}

            {activePasaPlayer && state.pasapalabra.stage === 'playing' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {VOWELS.map((v, vIdx) => {
                      const st = activePasaPlayer.statuses[v];
                      const isCurr = vIdx === state.pasapalabra.activeVowelIndex;
                      return (
                        <button
                          key={v}
                          className="btn"
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: '50%',
                            background:
                              st === 'correct'
                                ? '#10b981'
                                : st === 'wrong'
                                ? '#ef4444'
                                : st === 'passed'
                                ? '#f59e0b'
                                : '#1e293b',
                            border: isCurr ? '3px solid #fbbf24' : '1px solid rgba(255,255,255,0.2)',
                          }}
                          onClick={() =>
                            updateState((p) => ({
                              ...p,
                              pasapalabra: { ...p.pasapalabra, activeVowelIndex: vIdx },
                            }))
                          }
                        >
                          {v}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', opacity: 0.9 }}>
                    <span style={{ fontWeight: 800, color: '#fbbf24' }}>⏱ {state.pasapalabra.timerRemaining}s</span>
                    <button
                      className="btn btn-slate"
                      style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                      onClick={() =>
                        updateState((p) => ({
                          ...p,
                          pasapalabra: { ...p.pasapalabra, timerRunning: !p.pasapalabra.timerRunning },
                        }))
                      }
                    >
                      {state.pasapalabra.timerRunning ? '⏸' : '▶'}
                    </button>
                    <button
                      className="btn btn-slate"
                      style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                      onClick={() =>
                        updateState((p) => ({
                          ...p,
                          pasapalabra: {
                            ...p.pasapalabra,
                            players: p.pasapalabra.players.map((pl, idx) =>
                              idx === p.pasapalabra.activePlayerIndex ? { ...pl, timeUsed: 0 } : pl
                            ),
                            timerRemaining: 60,
                            timerRunning: false,
                          },
                        }))
                      }
                    >
                      ↺ 60s
                    </button>
                    <button
                      className="btn btn-slate"
                      style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                      onClick={() =>
                        updateState((p) => ({
                          ...p,
                          pasapalabra: { ...p.pasapalabra, stage: 'cover', timerRunning: false },
                        }))
                      }
                    >
                      ↩ Portada
                    </button>
                  </div>
                </div>

                {(() => {
                  const playerFinished = VOWELS.every(
                    (v) =>
                      activePasaPlayer.statuses[v] === 'correct' ||
                      activePasaPlayer.statuses[v] === 'wrong'
                  );
                  if (playerFinished) {
                    const nextPlayerIdx = state.pasapalabra.players.findIndex(
                      (pl, idx) =>
                        idx !== state.pasapalabra.activePlayerIndex &&
                        VOWELS.some(
                          (v) => pl.statuses[v] === 'pending' || pl.statuses[v] === 'passed'
                        )
                    );
                    return (
                      <div
                        style={{
                          background: 'rgba(16, 185, 129, 0.16)',
                          border: '1.5px solid #10b981',
                          padding: 18,
                          borderRadius: 12,
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#34d399' }}>
                            ✅ ¡Rosco completado por {activePasaPlayer.name}!
                          </div>
                          <div style={{ fontSize: '0.92rem', color: '#e2e8f0', marginTop: 4 }}>
                            Puntuación: <strong>{activePasaPlayer.score}/5</strong> · Tiempo usado:{' '}
                            <strong>{activePasaPlayer.timeUsed ?? (60 - state.pasapalabra.timerRemaining)}s</strong>
                          </div>
                        </div>
                        {nextPlayerIdx >= 0 ? (
                          <button
                            className="btn btn-gold"
                            onClick={() => {
                              clearPasaCountdown();
                              updateState((p) => ({
                                ...p,
                                pasapalabra: {
                                  ...p.pasapalabra,
                                  stage: 'cover',
                                  countdownValue: 3,
                                  activePlayerIndex: nextPlayerIdx,
                                  activeVowelIndex: 0,
                                  timerRemaining: 60,
                                  timerRunning: false,
                                },
                              }));
                            }}
                          >
                            Siguiente Jugador: {state.pasapalabra.players[nextPlayerIdx].name} →
                          </button>
                        ) : (
                          <button className="btn btn-gold" onClick={() => setPhase('podium')}>
                            🏆 Ir al Podio Final →
                          </button>
                        )}
                      </div>
                    );
                  }

                  const vowel = VOWELS[state.pasapalabra.activeVowelIndex];
                  const item = activePasaSet.find((q) => q.letra === vowel);
                  const langKey = activePasaPlayer.lang.toLowerCase() as 'es' | 'en' | 'pt';
                  if (!item) return null;
                  return (
                    <div style={{ background: 'rgba(0,0,0,0.35)', padding: 16, borderRadius: 12 }}>
                      <div style={{ marginBottom: 6 }}>
                        <span className={`cat-${item.categoria}`} style={{ padding: '3px 10px', borderRadius: 6, fontWeight: 700, marginRight: 8 }}>
                          {item.categoria}
                        </span>
                        <span style={{ color: '#fbbf24', fontWeight: 800 }}>Letra {vowel}</span>
                      </div>
                      <p style={{ fontSize: '1.1rem', margin: '6px 0' }}>{item[`pista_${langKey}`]}</p>
                      <p style={{ fontSize: '1.05rem', color: '#34d399', fontWeight: 800, margin: '6px 0 14px' }}>
                        Respuesta: {item[`respuesta_${langKey}`]}
                      </p>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button className="btn btn-emerald" onClick={() => markPasapalabraVowel('correct')}>
                          ✅ Correcto
                        </button>
                        <button className="btn btn-crimson" onClick={() => markPasapalabraVowel('wrong')}>
                          ❌ Incorrecto
                        </button>
                        <button className="btn btn-gold" onClick={() => markPasapalabraVowel('passed')}>
                          ⏭ Pasapalabra
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </section>
        )}

        {state.phase === 'podium' && (
          <section className="festive-card" style={{ padding: 28, textAlign: 'center' }}>
            <h2 style={{ margin: '0 0 10px', color: '#fbbf24' }}>🏆 Podio Final en TV</h2>
            <p style={{ color: '#cbd5e1', margin: '0 0 16px' }}>
              La televisión está mostrando la celebración final de la familia Blanco.
            </p>
            <button className="btn btn-slate" onClick={() => setPhase('lobby')}>
              Volver al Inicio
            </button>
          </section>
        )}

        {/* Discreet Global History & Hard Reset Footer */}
        <footer
          style={{
            marginTop: 28,
            paddingTop: 14,
            borderTop: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            opacity: 0.72,
            fontSize: '0.78rem',
            color: '#9cb0a8',
          }}
        >
          <span>
            Historial entre rondas: {Object.keys(state.playedTrivialByRound || {}).length}/{bankSummary.totalTrivial} Trivial ·{' '}
            {Object.keys(state.playedPasaSetsByRound || {}).length} bloques Pasapalabra marcados como jugados
          </span>
          <button
            type="button"
            className="btn btn-slate"
            style={{
              padding: '4px 10px',
              fontSize: '0.74rem',
              opacity: 0.8,
              borderColor: 'rgba(248, 113, 113, 0.35)',
              color: '#fca5a5',
            }}
            onClick={hardResetAll}
          >
            Reset Total (borrar historial)
          </button>
        </footer>
      </main>
    </div>
  );
};
