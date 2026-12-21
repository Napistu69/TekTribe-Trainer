import { create } from 'zustand';

interface TrainingResultState {
  score: number;
  statGains: Record<string, number>;
  imprintGained: number;
  dustEarned: number;
}

interface TrainingState {
  selectedGame: string | null;
  lastScore: number | null;
  lastResult: TrainingResultState | null;
  isPlaying: boolean;
  
  selectGame: (gameId: string) => void;
  startGame: () => void;
  completeGame: (result: TrainingResultState) => void;
  resetGame: () => void;
}

export const useTrainingStore = create<TrainingState>()((set) => ({
  selectedGame: null,
  lastScore: null,
  lastResult: null,
  isPlaying: false,
  
  selectGame: (gameId) => set({ selectedGame: gameId }),
  startGame: () => set({ isPlaying: true }),
  completeGame: (result) =>
    set({
      isPlaying: false,
      lastScore: result.score,
      lastResult: result,
    }),
  resetGame: () =>
    set({
      selectedGame: null,
      lastScore: null,
      lastResult: null,
      isPlaying: false,
    }),
}));
