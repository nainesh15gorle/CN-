import React, { useState, useEffect, useCallback } from 'react';
import { api } from './services/api.js';
import { initSocketConnection, subscribeToGameEvents, disconnectSocket } from './services/socket.js';
import { RoomState, Player, GridCell, CluePublic, Direction, AnalyticsReport, SubmissionResult } from './types.js';
import { Navbar } from './components/Navbar.js';
import { DashboardHUD } from './components/DashboardHUD.js';
import { CrosswordGrid } from './components/CrosswordGrid.js';
import { ClueList } from './components/ClueList.js';
import { LiveLeaderboard } from './components/LiveLeaderboard.js';
import { Lobby } from './components/Lobby.js';
import { TeacherDashboard } from './components/TeacherDashboard.js';
import { StudentJoin } from './components/StudentJoin.js';
import { AnalyticsModal } from './components/AnalyticsModal.js';
import { QRCodeModal } from './components/QRCodeModal.js';
import { ProjectorView } from './components/ProjectorView.js';
import { CreateRoomModal } from './components/CreateRoomModal.js';
import { MobileKeypad } from './components/MobileKeypad.js';
import { sound } from './utils/sound.js';
import confetti from 'canvas-confetti';

export const App: React.FC = () => {
  // App Navigation State
  const [role, setRole] = useState<'teacher' | 'student'>('student');
  const [room, setRoom] = useState<RoomState | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string | undefined>(undefined);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Crossword Data
  const [gridCells, setGridCells] = useState<GridCell[][]>([]);
  const [clues, setClues] = useState<CluePublic[]>([]);
  const [userLetters, setUserLetters] = useState<Record<string, string>>({});

  // Student State
  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [activeCell, setActiveCell] = useState<{ row: number; col: number } | null>(null);
  const [activeDirection, setActiveDirection] = useState<Direction>('across');
  const [shakeClueId, setShakeClueId] = useState<number | null>(null);
  const [floatingPoints, setFloatingPoints] = useState<Array<{ id: string; text: string; row: number; col: number; isBonus?: boolean }>>([]);

  // Modals & Views
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const [isProjectorMode, setIsProjectorMode] = useState(false);
  const [analyticsReport, setAnalyticsReport] = useState<AnalyticsReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Parse Initial URL (e.g., /join/NET42 or ?room=NET42 or ?role=teacher)
  useEffect(() => {
    const path = window.location.pathname;
    const urlParams = new URLSearchParams(window.location.search);

    const joinMatch = path.match(/\/join\/([A-Za-z0-9]+)/);
    const roomFromUrl = joinMatch ? joinMatch[1] : urlParams.get('room');
    const roleFromUrl = urlParams.get('role');

    if (roleFromUrl === 'teacher') {
      setRole('teacher');
    }

    if (roomFromUrl) {
      loadRoomData(roomFromUrl.toUpperCase());
    } else if (roleFromUrl === 'teacher') {
      // Auto open create modal if teacher arrived fresh
      setIsCreateModalOpen(true);
    }
  }, []);

  // Fetch Room & Grid Data
  const loadRoomData = async (code: string) => {
    setIsLoading(true);
    try {
      const data = await api.getRoom(code);
      setRoom(data.room);
      setQrCodeUrl(data.qrCode);
      setGridCells(data.grid.cells);
      setClues(data.grid.clues);

      // Connect real-time socket
      initSocketConnection(code, currentPlayer?.id, role === 'teacher');
    } catch (err: any) {
      console.error('Error loading room:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Socket event subscriptions
  useEffect(() => {
    if (!room?.code) return;

    const unsubscribe = subscribeToGameEvents({
      onRoomState: (updatedState) => {
        setRoom(updatedState);
        if (currentPlayer && updatedState.players[currentPlayer.id]) {
          setCurrentPlayer(updatedState.players[currentPlayer.id]);
        }
      },
      onTimerTick: ({ timeRemaining }) => {
        setRoom((prev) => (prev ? { ...prev, timeRemaining } : null));
      },
      onLeaderboardUpdate: (leaderboard) => {
        setRoom((prev) => {
          if (!prev) return null;
          const playerMap: Record<string, Player> = {};
          leaderboard.forEach((p) => (playerMap[p.id] = p));
          return { ...prev, players: playerMap };
        });
      },
      onGameStarted: () => {
        sound.playSpeedBonus();
      },
      onGameOver: ({ report }) => {
        setAnalyticsReport(report);
        setIsAnalyticsOpen(true);
      },
      onKicked: ({ message }) => {
        alert(message);
        setCurrentPlayer(null);
        setRoom(null);
        disconnectSocket();
      },
    });

    return () => unsubscribe();
  }, [room?.code, currentPlayer?.id]);

  // Set default initial active cell when grid is loaded
  useEffect(() => {
    if (gridCells.length > 0 && !activeCell) {
      // Find first playable cell
      for (let r = 0; r < gridCells.length; r++) {
        for (let c = 0; c < gridCells[r].length; c++) {
          if (gridCells[r][c].isPlayable) {
            setActiveCell({ row: r, col: c });
            return;
          }
        }
      }
    }
  }, [gridCells, activeCell]);

  // Handle Create Room as Teacher
  const handleCreateRoom = async (settings: any) => {
    setIsLoading(true);
    try {
      const res = await api.createRoom(settings);
      setRole('teacher');
      await loadRoomData(res.code);
      setIsCreateModalOpen(false);
    } catch (err: any) {
      alert(err.message || 'Failed to create room');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Student Join
  const handleStudentJoin = async (roomCode: string, name: string, avatar: string) => {
    setIsLoading(true);
    try {
      const res = await api.joinRoom(roomCode, name, avatar);
      setCurrentPlayer(res.player);
      setRole('student');
      await loadRoomData(roomCode);
    } catch (err: any) {
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Cell Selection
  const handleSelectCell = (row: number, col: number) => {
    sound.playClick();
    const cell = gridCells[row]?.[col];
    if (!cell || !cell.isPlayable) return;

    setActiveCell({ row, col });

    // Choose appropriate direction if cell only belongs to one clue
    if (cell.acrossClueId && !cell.downClueId) {
      setActiveDirection('across');
    } else if (cell.downClueId && !cell.acrossClueId) {
      setActiveDirection('down');
    }
  };

  // Direction toggle
  const handleToggleDirection = useCallback(() => {
    if (!activeCell) return;
    const cell = gridCells[activeCell.row]?.[activeCell.col];
    if (cell?.acrossClueId && cell?.downClueId) {
      setActiveDirection((prev) => (prev === 'across' ? 'down' : 'across'));
      sound.playClick();
    }
  }, [activeCell, gridCells]);

  // Letter input
  const handleLetterChange = (row: number, col: number, letter: string) => {
    setUserLetters((prev) => ({
      ...prev,
      [`${row}_${col}`]: letter.toUpperCase(),
    }));
  };

  // Clue select from panel
  const handleSelectClue = (clue: CluePublic) => {
    sound.playClick();
    setActiveDirection(clue.direction);
    setActiveCell({ row: clue.row, col: clue.col });
  };

  // Next word jump
  const handleNextWord = () => {
    if (!activeCell || clues.length === 0) return;
    const cell = gridCells[activeCell.row]?.[activeCell.col];
    const currentClueId = activeDirection === 'across' ? cell?.acrossClueId : cell?.downClueId;
    const currentIndex = clues.findIndex((c) => c.id === currentClueId);
    const nextClue = clues[(currentIndex + 1) % clues.length];
    if (nextClue) {
      handleSelectClue(nextClue);
    }
  };

  // Submit Answer
  const handleSubmitWord = async (clueId: number, word: string) => {
    if (!room || !currentPlayer || !word) return;

    try {
      const res: SubmissionResult = await api.submitAnswer(room.code, currentPlayer.id, clueId, word);

      if (res.correct) {
        if (res.isSpeedBonus) {
          sound.playSpeedBonus();
        } else {
          sound.playCorrect();
        }

        // Float score banner
        const clue = clues.find((c) => c.id === clueId);
        if (clue) {
          const ptId = String(Date.now());
          setFloatingPoints((prev) => [
            ...prev,
            {
              id: ptId,
              text: `+${res.pointsEarned} PTS ${res.isSpeedBonus ? '⚡ SPEED!' : ''}`,
              row: clue.row,
              col: clue.col,
              isBonus: res.isSpeedBonus,
            },
          ]);
          setTimeout(() => {
            setFloatingPoints((prev) => prev.filter((p) => p.id !== ptId));
          }, 1200);

          // Lock answer letters on grid
          if (res.word) {
            const updates: Record<string, string> = {};
            for (let i = 0; i < clue.length; i++) {
              const cr = clue.row + (clue.direction === 'down' ? i : 0);
              const cc = clue.col + (clue.direction === 'across' ? i : 0);
              updates[`${cr}_${cc}`] = res.word[i];
            }
            setUserLetters((prev) => ({ ...prev, ...updates }));
          }
        }

        // All solved victory!
        if (res.allSolved) {
          sound.playVictory();
          confetti({
            particleCount: 100,
            spread: 80,
            origin: { y: 0.6 },
          });
        }

        // Advance to next unsolved clue
        handleNextWord();
      } else {
        // Incorrect attempt
        sound.playIncorrect();
        setShakeClueId(clueId);
        setTimeout(() => setShakeClueId(null), 500);
      }
    } catch (err: any) {
      console.error('Submission error:', err);
    }
  };

  // Teacher Controls
  const handleTeacherStart = async () => {
    if (!room) return;
    await api.startGame(room.code);
  };

  const handleTeacherPause = async () => {
    if (!room) return;
    await api.pauseGame(room.code);
  };

  const handleTeacherResume = async () => {
    if (!room) return;
    await api.resumeGame(room.code);
  };

  const handleTeacherEnd = async () => {
    if (!room) return;
    const res = await api.endGame(room.code);
    if (res.report) {
      setAnalyticsReport(res.report);
      setIsAnalyticsOpen(true);
    }
  };

  const handleKickPlayer = async (playerId: string) => {
    if (!room) return;
    await api.kickPlayer(room.code, playerId);
  };

  const handleExportCSV = () => {
    if (!room) return;
    window.location.href = api.getExportCSVUrl(room.code);
  };

  // Fullscreen Projector Mode
  if (isProjectorMode && room) {
    return (
      <ProjectorView
        room={room}
        qrCodeUrl={qrCodeUrl}
        onExitProjector={() => setIsProjectorMode(false)}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans">
      {/* Top Navbar */}
      <Navbar
        room={room || undefined}
        role={role}
        isOnline={isOnline}
        isProjectorMode={isProjectorMode}
        onToggleProjector={() => setIsProjectorMode(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* State 1: No room joined -> Student Join & Teacher Entry Screen */}
        {!room && (
          <StudentJoin
            onJoin={handleStudentJoin}
            onCreateRoomAsTeacher={() => setIsCreateModalOpen(true)}
            isLoading={isLoading}
          />
        )}

        {/* State 2: Room exists & is in Lobby */}
        {room && room.status === 'lobby' && (
          <Lobby
            room={room}
            qrCode={qrCodeUrl}
            isTeacher={role === 'teacher'}
            onStartGame={handleTeacherStart}
            onShowQRModal={() => setIsQRModalOpen(true)}
          />
        )}

        {/* State 3: Teacher View during active game or ended game */}
        {room && role === 'teacher' && room.status !== 'lobby' && (
          <TeacherDashboard
            room={room}
            onStartGame={handleTeacherStart}
            onPauseGame={handleTeacherPause}
            onResumeGame={handleTeacherResume}
            onEndGame={handleTeacherEnd}
            onKickPlayer={handleKickPlayer}
            onShowQRModal={() => setIsQRModalOpen(true)}
            onShowAnalytics={() => setIsAnalyticsOpen(true)}
            onExportCSV={handleExportCSV}
            onToggleProjector={() => setIsProjectorMode(true)}
          />
        )}

        {/* State 4: Student View during Game Play */}
        {room && role === 'student' && room.status !== 'lobby' && (
          <div className="space-y-6 animate-pop-in">
            {/* Driving Dashboard Telemetry HUD */}
            <DashboardHUD
              timeRemaining={room.timeRemaining}
              totalDuration={room.settings.durationMinutes * 60}
              player={currentPlayer || undefined}
              totalWords={clues.length}
              rank={currentPlayer?.rank}
              totalPlayers={Object.keys(room.players).length}
              gameStatus={room.status}
            />

            {/* Crossword & Sidebar Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left / Center: Interactive Crossword Grid */}
              <div className="lg:col-span-8 flex flex-col items-center">
                <CrosswordGrid
                  gridCells={gridCells}
                  clues={clues}
                  userLetters={userLetters}
                  solvedClues={currentPlayer?.solvedClues || []}
                  activeCell={activeCell}
                  activeDirection={activeDirection}
                  onSelectCell={handleSelectCell}
                  onLetterChange={handleLetterChange}
                  onToggleDirection={handleToggleDirection}
                  onSubmitWord={handleSubmitWord}
                  shakeClueId={shakeClueId}
                  floatingPoints={floatingPoints}
                />

                {/* Mobile Touch Keypad */}
                <div className="w-full lg:hidden">
                  <MobileKeypad
                    onKeyPress={(ch) => {
                      if (activeCell) {
                        handleLetterChange(activeCell.row, activeCell.col, ch);
                      }
                    }}
                    onBackspace={() => {
                      if (activeCell) {
                        handleLetterChange(activeCell.row, activeCell.col, '');
                      }
                    }}
                    onSubmit={() => {
                      if (activeCell) {
                        const cell = gridCells[activeCell.row]?.[activeCell.col];
                        const clueId = activeDirection === 'across' ? cell?.acrossClueId : cell?.downClueId;
                        const clue = clues.find((c) => c.id === clueId);
                        if (clue) {
                          let str = '';
                          for (let i = 0; i < clue.length; i++) {
                            const cr = clue.row + (clue.direction === 'down' ? i : 0);
                            const cc = clue.col + (clue.direction === 'across' ? i : 0);
                            str += userLetters[`${cr}_${cc}`] || '';
                          }
                          handleSubmitWord(clue.id, str);
                        }
                      }
                    }}
                    onToggleDirection={handleToggleDirection}
                    onNextWord={handleNextWord}
                    activeDirection={activeDirection}
                  />
                </div>
              </div>

              {/* Right: Tabbed Clues & Live Leaderboard */}
              <div className="lg:col-span-4 space-y-6">
                <ClueList
                  clues={clues}
                  solvedClues={currentPlayer?.solvedClues || []}
                  activeClueId={
                    activeCell
                      ? activeDirection === 'across'
                        ? gridCells[activeCell.row]?.[activeCell.col]?.acrossClueId || null
                        : gridCells[activeCell.row]?.[activeCell.col]?.downClueId || null
                      : null
                  }
                  onSelectClue={handleSelectClue}
                />

                <LiveLeaderboard
                  players={Object.values(room.players)}
                  currentPlayerId={currentPlayer?.id}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modals */}
      <CreateRoomModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreate={handleCreateRoom}
        isLoading={isLoading}
      />

      <QRCodeModal
        isOpen={isQRModalOpen}
        onClose={() => setIsQRModalOpen(false)}
        roomCode={room?.code || ''}
        qrCodeUrl={qrCodeUrl}
      />

      {analyticsReport && (
        <AnalyticsModal
          isOpen={isAnalyticsOpen}
          onClose={() => setIsAnalyticsOpen(false)}
          report={analyticsReport}
          onDownloadCSV={handleExportCSV}
        />
      )}
    </div>
  );
};
