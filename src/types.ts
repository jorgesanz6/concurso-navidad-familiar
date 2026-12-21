export type Category = 'Cultura' | 'Deportes' | 'Geografía' | 'Historia' | 'Ciencias';
export type Lang = 'ES' | 'EN' | 'PT';
export type TvLangMode = 'ES' | 'EN' | 'PT' | 'ALL';
export type OptionKey = 'A' | 'B' | 'C' | 'D';
export type GamePhase = 'lobby' | 'trivial' | 'pasapalabra' | 'podium';

export interface TeamStats {
  correct: number;
  wrong: number;
  reboundsWon: number;
  currentStreak: number;
  bestStreak: number;
}

export interface Team {
  id: string;
  name: string;
  participants: string[];
  score: number;
  stats?: TeamStats;
}

export interface TrivialQuestion {
  id: number;
  categoria: Category | string;
  pregunta_es: string;
  opcion_a_es: string;
  opcion_b_es: string;
  opcion_c_es: string;
  opcion_d_es: string;
  pregunta_en: string;
  opcion_a_en: string;
  opcion_b_en: string;
  opcion_c_en: string;
  opcion_d_en: string;
  pregunta_pt: string;
  opcion_a_pt: string;
  opcion_b_pt: string;
  opcion_c_pt: string;
  opcion_d_pt: string;
  correcta: OptionKey;
  imagen?: string;
}

export interface PasapalabraQuestion {
  id: number;
  ronda_jugador: number;
  letra: 'A' | 'E' | 'I' | 'O' | 'U' | string;
  categoria: Category | string;
  pista_es: string;
  respuesta_es: string;
  pista_en: string;
  respuesta_en: string;
  pista_pt: string;
  respuesta_pt: string;
}

export type QuestionStage =
  | 'idle'
  | 'buzzer_open'
  | 'team_answering'
  | 'tension'
  | 'rebound_open'
  | 'rebound_answering'
  | 'revealed';

export interface BuzzResult {
  teamId: string;
  teamName: string;
  reactionMs: number;
  deltaMs: number;
  isWinner: boolean;
}

export interface TrivialState {
  activeQuestion: TrivialQuestion | null;
  stage: QuestionStage;
  activeTeamId: string | null;
  attemptedTeamIds: string[];
  selectedOption: OptionKey | null;
  tensionUntil: number | null;
  timerTotal: number;
  timerRemaining: number;
  timerRunning: boolean;
  timerUpdatedAt: number;
  lastPointsDelta: number | null;
  lastMessage: string | null;
  buzzResults?: BuzzResult[];
  buzzTick?: number;
}

export type VowelStatus = 'pending' | 'correct' | 'wrong' | 'passed';
export type PasapalabraStage = 'cover' | 'countdown' | 'playing';

export interface PasapalabraPlayerState {
  name: string;
  lang: Lang;
  setNumber: number;
  statuses: Record<string, VowelStatus>;
  score: number;
  timeUsed?: number;
}

export interface PasapalabraState {
  stage: PasapalabraStage;
  countdownValue: number;
  winningTeamId: string | null;
  players: PasapalabraPlayerState[];
  activePlayerIndex: number;
  activeVowelIndex: number;
  timerRemaining: number;
  timerRunning: boolean;
  timerUpdatedAt: number;
}

export interface GameState {
  phase: GamePhase;
  familyName?: string;
  tvLangMode: TvLangMode;
  muted: boolean;
  teams: Team[];
  usedQuestionIds: number[];
  wheelSpinning: boolean;
  wheelTargetCategory: Category | string | null;
  trivialWinnerTeamId: string | null;
  halftimeReached: boolean;
  halftimeActive: boolean;
  halftimeRemaining: number;
  halftimeRunning: boolean;
  testMode: boolean;
  rulesOpen?: boolean;
  rulesLang?: Lang;
  currentRound?: number;
  playedTrivialByRound?: Record<number, number>;
  playedPasaSetsByRound?: Record<number, number>;
  audioTestTick: number;
  timeUpTick?: number;
  youtubeMusicUrl?: string;
  youtubeHalftimeUrl?: string;
  youtubeMusicVolume?: number;
  assignedTeamId?: string | null;
  coinFlipActive?: boolean;
  coinFlipFlipping?: boolean;
  coinFlipWinnerTeamId?: string | null;
  coinFlipTick?: number;
  trivial: TrivialState;
  pasapalabra: PasapalabraState;
}

export interface BankSummary {
  totalTrivial: number;
  byCategory: Record<string, number>;
  totalPasapalabra: number;
  totalWithImages?: number;
}

export interface QuestionBank {
  trivial: TrivialQuestion[];
  pasapalabra: PasapalabraQuestion[];
}
