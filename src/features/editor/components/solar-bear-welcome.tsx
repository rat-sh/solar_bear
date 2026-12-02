"use client";

import {
  ClockIcon,
  CommandIcon,
  FilePlusIcon,
  SearchIcon,
  TerminalSquareIcon,
  TextSearchIcon,
} from "lucide-react";

import { useEditorPreferences } from "@/features/editor/store/use-editor-preferences";

const SOLAR_BEAR_ASCII = [
  " ____   ___  _        _    ____    ____  _____    _    ____  ",
  "/ ___| / _ \\| |      / \\  |  _ \\  | __ )| ____|  / \\  |  _ \\ ",
  "\\___ \\| | | | |     / _ \\ | |_) | |  _ \\|  _|   / _ \\ | |_) |",
  " ___) | |_| | |___ / ___ \\|  _ <  | |_) | |___ / ___ \\|  _ < ",
  "|____/ \\___/|_____/_/   \\_\\_| \\_\\ |____/|_____/_/   \\_\\_| \\_\\",
].join("\n");

export const SolarBearWelcome = () => {
  const openPaletteWithMode = useEditorPreferences(
    (s) => s.openPaletteWithMode,
  );
  const setTerminalOpen = useEditorPreferences((s) => s.setTerminalOpen);

  const actions = [
    {
      label: "New File",
      shortcut: "Ctrl+N",
      icon: FilePlusIcon,
      onClick: () => window.dispatchEvent(new CustomEvent("solar-bear:new-file")),
    },
    {
      label: "Find File",
      shortcut: "Ctrl+P",
      icon: SearchIcon,
      onClick: () => openPaletteWithMode("files"),
    },
    {
      label: "Open Buffers",
      shortcut: "Ctrl+E",
      icon: ClockIcon,
      onClick: () => openPaletteWithMode("recent"),
    },
    {
      label: "Find Word",
      shortcut: "Ctrl+Shift+F",
      icon: TextSearchIcon,
      onClick: () => openPaletteWithMode("search"),
    },
    {
      label: "Command Palette",
      shortcut: "Ctrl+Shift+P",
      icon: CommandIcon,
      onClick: () => openPaletteWithMode("commands"),
    },
    {
      label: "Run Console & Stdin",
      shortcut: "Ctrl+`",
      icon: TerminalSquareIcon,
      onClick: () => setTerminalOpen(true),
    },
  ];

  return (
    <div className="size-full flex flex-col items-center justify-center p-6 bg-background select-none overflow-auto">
      <div className="w-full max-w-lg flex flex-col items-center gap-7">
        <div className="flex flex-col items-center gap-2">
          <pre
            aria-label="Solar Bear"
            className="font-mono text-[10px] sm:text-xs leading-[1.15] text-[#50b4c8] tracking-tight"
          >
            {SOLAR_BEAR_ASCII}
          </pre>
          <p className="text-xs text-muted-foreground font-mono">
            AstroDark UX · VS Code Keys · C / C++ / Java / Python / SQL Ready
          </p>
        </div>

        <div className="w-full max-w-sm space-y-1">
          {actions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-xs hover:bg-accent/70 transition-colors cursor-pointer group"
              >
                <span className="flex items-center gap-2.5 text-[#7aa2f7] group-hover:text-[#9eceff]">
                  <Icon className="size-3.5 text-[#50b4c8]" />
                  <span className="font-medium">{item.label}</span>
                </span>
                <kbd className="font-mono text-[11px] text-[#e0af68] tracking-wide">
                  {item.shortcut}
                </kbd>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
