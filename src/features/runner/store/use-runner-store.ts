import { create } from "zustand";

import type { CodeRunResult } from "../lib/runtime-profiles";

interface RunnerState {
  stdin: string;
  isRunning: boolean;
  activeTab: "output" | "stdin" | "history";
  lastResult: CodeRunResult | null;
  history: CodeRunResult[];
  setStdin: (stdin: string) => void;
  setActiveTab: (tab: "output" | "stdin" | "history") => void;
  setIsRunning: (running: boolean) => void;
  recordResult: (result: CodeRunResult) => void;
  clearOutput: () => void;
}

export const useRunnerStore = create<RunnerState>((set) => ({
  stdin: "",
  isRunning: false,
  activeTab: "output",
  lastResult: null,
  history: [],
  setStdin: (stdin) => set({ stdin }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setIsRunning: (isRunning) => set({ isRunning }),
  recordResult: (result) =>
    set((state) => ({
      lastResult: result,
      activeTab: "output",
      history: [result, ...state.history].slice(0, 12),
    })),
  clearOutput: () => set({ lastResult: null }),
}));
