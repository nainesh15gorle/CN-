import React, { useEffect, useRef } from 'react';
import { GridCell, CluePublic, Direction } from '../types.js';
import { sound } from '../utils/sound.js';
import { Lock } from 'lucide-react';

interface CrosswordGridProps {
  gridCells: GridCell[][];
  clues: CluePublic[];
  userLetters: Record<string, string>; // "r_c" -> letter
  solvedClues: number[];
  activeCell: { row: number; col: number } | null;
  activeDirection: Direction;
  onSelectCell: (row: number, col: number) => void;
  onLetterChange: (row: number, col: number, letter: string) => void;
  onToggleDirection: () => void;
  onSubmitWord: (clueId: number, word: string) => void;
  shakeClueId: number | null;
  floatingPoints: Array<{ id: string; text: string; row: number; col: number; isBonus?: boolean }>;
}

export const CrosswordGrid: React.FC<CrosswordGridProps> = ({
  gridCells,
  clues,
  userLetters,
  solvedClues,
  activeCell,
  activeDirection,
  onSelectCell,
  onLetterChange,
  onToggleDirection,
  onSubmitWord,
  shakeClueId,
  floatingPoints,
}) => {
  const gridContainerRef = useRef<HTMLDivElement>(null);

  // Find active clue based on activeCell & activeDirection
  const activeClue = React.useMemo(() => {
    if (!activeCell) return null;
    const cell = gridCells[activeCell.row]?.[activeCell.col];
    if (!cell || !cell.isPlayable) return null;

    const clueId = activeDirection === 'across' ? cell.acrossClueId : cell.downClueId;
    return clues.find((c) => c.id === clueId) || null;
  }, [activeCell, activeDirection, clues, gridCells]);

  // Cells belonging to active clue
  const activeWordCells = React.useMemo(() => {
    if (!activeClue) return new Set<string>();
    const set = new Set<string>();
    for (let i = 0; i < activeClue.length; i++) {
      const r = activeClue.row + (activeClue.direction === 'down' ? i : 0);
      const c = activeClue.col + (activeClue.direction === 'across' ? i : 0);
      set.add(`${r}_${c}`);
    }
    return set;
  }, [activeClue]);

  // Is clue solved?
  const isClueSolved = (clueId?: number) => {
    return clueId ? solvedClues.includes(clueId) : false;
  };

  // Keyboard navigation & typing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!activeCell) return;
      // Don't intercept if user is typing in a search bar or input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

      const { row, col } = activeCell;
      const cell = gridCells[row]?.[col];
      if (!cell || !cell.isPlayable) return;

      // Letters A-Z
      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        sound.playClick();
        const upper = e.key.toUpperCase();
        onLetterChange(row, col, upper);

        // Advance to next cell in current word
        if (activeClue) {
          const isDown = activeDirection === 'down';
          const nextR = row + (isDown ? 1 : 0);
          const nextC = col + (isDown ? 0 : 1);

          // Verify next cell is still in word bounds
          const maxR = activeClue.row + (isDown ? activeClue.length : 1);
          const maxC = activeClue.col + (isDown ? 1 : activeClue.length);

          if (nextR < maxR && nextC < maxC && gridCells[nextR]?.[nextC]?.isPlayable) {
            onSelectCell(nextR, nextC);
          }
        }
        return;
      }

      // Backspace
      if (e.key === 'Backspace') {
        e.preventDefault();
        sound.playClick();
        if (userLetters[`${row}_${col}`]) {
          onLetterChange(row, col, '');
        } else if (activeClue) {
          // Move backwards and clear
          const isDown = activeDirection === 'down';
          const prevR = row - (isDown ? 1 : 0);
          const prevC = col - (isDown ? 0 : 1);
          if (prevR >= activeClue.row && prevC >= activeClue.col && gridCells[prevR]?.[prevC]?.isPlayable) {
            onSelectCell(prevR, prevC);
            onLetterChange(prevR, prevC, '');
          }
        }
        return;
      }

      // Spacebar: toggle direction
      if (e.key === ' ') {
        e.preventDefault();
        onToggleDirection();
        return;
      }

      // Enter: submit current word
      if (e.key === 'Enter') {
        e.preventDefault();
        if (activeClue) {
          let wordStr = '';
          for (let i = 0; i < activeClue.length; i++) {
            const cr = activeClue.row + (activeClue.direction === 'down' ? i : 0);
            const cc = activeClue.col + (activeClue.direction === 'across' ? i : 0);
            wordStr += userLetters[`${cr}_${cc}`] || ' ';
          }
          onSubmitWord(activeClue.id, wordStr.trim());
        }
        return;
      }

      // Arrow keys navigation
      let nextR = row;
      let nextC = col;

      if (e.key === 'ArrowUp') nextR -= 1;
      else if (e.key === 'ArrowDown') nextR += 1;
      else if (e.key === 'ArrowLeft') nextC -= 1;
      else if (e.key === 'ArrowRight') nextC += 1;
      else return;

      e.preventDefault();
      // Ensure target cell exists and is playable
      if (gridCells[nextR]?.[nextC]?.isPlayable) {
        onSelectCell(nextR, nextC);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCell, activeDirection, activeClue, gridCells, userLetters, onLetterChange, onSelectCell, onToggleDirection, onSubmitWord]);

  return (
    <div
      ref={gridContainerRef}
      className="relative w-full max-w-full overflow-x-auto p-2 sm:p-4 rounded-2xl glass-panel border border-white/10 flex flex-col items-center justify-center select-none"
    >
      {/* Floating score / bonus popups */}
      {floatingPoints.map((fp) => (
        <div
          key={fp.id}
          className={`absolute z-30 pointer-events-none font-mono font-black text-sm sm:text-base animate-float-up px-2.5 py-1 rounded-full shadow-lg ${
            fp.isBonus
              ? 'bg-amber-400 text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.8)]'
              : 'bg-emerald-400 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.8)]'
          }`}
          style={{
            top: `${(fp.row / gridCells.length) * 100}%`,
            left: `${(fp.col / (gridCells[0]?.length || 1)) * 100}%`,
          }}
        >
          {fp.text}
        </div>
      ))}

      {/* Crossword Grid Matrix */}
      <div
        className="grid gap-[2px] sm:gap-[3px] bg-slate-950/80 p-2 sm:p-3 rounded-xl border border-white/10 shadow-2xl backdrop-blur-md"
        style={{
          gridTemplateColumns: `repeat(${gridCells[0]?.length || 18}, minmax(0, 1fr))`,
        }}
      >
        {gridCells.map((rowCells, r) =>
          rowCells.map((cell, c) => {
            const key = `${r}_${c}`;
            const isPlayable = cell.isPlayable;
            const letter = userLetters[key] || '';
            const isFocused = activeCell?.row === r && activeCell?.col === c;
            const isWordActive = activeWordCells.has(key);

            const isAcrossSolved = isClueSolved(cell.acrossClueId);
            const isDownSolved = isClueSolved(cell.downClueId);
            const isSolved = isAcrossSolved || isDownSolved;

            const isShaking = shakeClueId && (cell.acrossClueId === shakeClueId || cell.downClueId === shakeClueId);

            if (!isPlayable) {
              return (
                <div
                  key={key}
                  className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 bg-slate-950/60 rounded-md border border-white/[0.02]"
                />
              );
            }

            return (
              <div
                key={key}
                onClick={() => {
                  if (isFocused) {
                    onToggleDirection();
                  } else {
                    onSelectCell(r, c);
                  }
                }}
                className={`relative w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 flex items-center justify-center rounded-md font-mono font-extrabold text-sm sm:text-base cursor-pointer transition-all duration-150 ${
                  isShaking ? 'animate-shake' : ''
                } ${
                  isFocused
                    ? 'bg-cyan-500/30 text-white border-2 border-cyan-400 hud-glow-cyan z-20 scale-105 shadow-lg'
                    : isSolved
                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/50 hud-glow-emerald font-black'
                    : isWordActive
                    ? 'bg-sky-950/70 text-sky-200 border border-sky-400/40'
                    : 'bg-slate-900/90 text-slate-100 hover:bg-slate-800/90 border border-white/10'
                }`}
              >
                {/* Clue Number Marker */}
                {cell.clueNumber && (
                  <span
                    className={`absolute top-0.5 left-1 text-[8px] sm:text-[9px] font-sans font-bold leading-none ${
                      isSolved ? 'text-emerald-400' : isFocused ? 'text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    {cell.clueNumber}
                  </span>
                )}

                {/* Lock icon for solved cells */}
                {isSolved && !letter && (
                  <Lock className="w-2.5 h-2.5 text-emerald-400/70 absolute bottom-0.5 right-0.5" />
                )}

                {/* Letter Content */}
                <span className="select-none leading-none transform translate-y-0.5">{letter}</span>

                {/* Active cell pulsing focus caret */}
                {isFocused && !letter && (
                  <span className="w-1.5 h-4 bg-cyan-400 rounded-sm animate-pulse" />
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Clue Bar helper under grid */}
      {activeClue && (
        <div className="w-full mt-3 p-3 rounded-xl bg-slate-900/80 border border-cyan-500/30 flex items-center justify-between gap-3 text-xs sm:text-sm font-mono text-cyan-300">
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold uppercase tracking-wider flex-shrink-0 text-xs">
              {activeClue.number} {activeClue.direction}
            </span>
            <span className="truncate text-slate-200">{activeClue.clue}</span>
            <span className="text-slate-400 text-xs flex-shrink-0">({activeClue.length} letters)</span>
          </div>

          <button
            onClick={() => {
              let wordStr = '';
              for (let i = 0; i < activeClue.length; i++) {
                const cr = activeClue.row + (activeClue.direction === 'down' ? i : 0);
                const cc = activeClue.col + (activeClue.direction === 'across' ? i : 0);
                wordStr += userLetters[`${cr}_${cc}`] || '';
              }
              onSubmitWord(activeClue.id, wordStr.trim());
            }}
            className="px-3 py-1 rounded-lg bg-gradient-to-r from-cyan-500 to-sky-600 hover:from-cyan-400 hover:to-sky-500 text-slate-950 font-bold uppercase tracking-wider text-xs shadow-md transition-all active:scale-95 flex-shrink-0"
          >
            Submit
          </button>
        </div>
      )}
    </div>
  );
};
