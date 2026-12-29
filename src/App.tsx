import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Monitor, RefreshCw, Smartphone } from 'lucide-react';
import { CardNumber, GameSettings, GameState } from './game/types';
import { sanitizeStateForViewer } from './game/engine';
import {
  clearGuestSession,
  clearHostSession,
  generateRoomCode,
  getOrCreateLocalPlayerId,
  loadGuestSession,
  loadHostSession,
  saveGuestSession,
  saveHostSession,
} from './network/protocol';
import { FirestoreHostController } from './network/firestoreHost';
import { ClientConnectionStatus, FirestoreClientController } from './network/firestoreClient';
import { soundEngine } from './audio/soundEngine';
import { voiceEngine } from './audio/voiceEngine';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { BoardView } from './components/BoardView';
import { PlayerView } from './components/PlayerView';
import { PostGameLog } from './components/PostGameLog';

type SessionRole = 'none' | 'host' | 'guest';

function getRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().slice(0, 6);
  } catch {
    return '';
  }
}

function getSavedPlayerName(): string {
  try {
    return localStorage.getItem('remove_one_player_name') || '';
  } catch {
    return '';
  }
}

export default function App() {
  const [role, setRole] = useState<SessionRole>('none');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [hostJoinedAsPlayer, setHostJoinedAsPlayer] = useState<boolean>(false);
  const [hostViewTab, setHostViewTab] = useState<'board' | 'player'>('board');
  const [hostReady, setHostReady] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  const localPlayerIdRef = useRef<string>(getOrCreateLocalPlayerId());
  const hostRef = useRef<FirestoreHostController | null>(null);
  const clientRef = useRef<FirestoreClientController | null>(null);
  const hostJoinedRef = useRef<boolean>(false);
  const hostViewTabRef = useRef<'board' | 'player'>('board');

  hostJoinedRef.current = hostJoinedAsPlayer;
  hostViewTabRef.current = hostViewTab;

  const lastGuestTargetRef = useRef<{ roomCode: string; playerName: string } | null>(null);

  const initialRoomCode = getRoomCodeFromUrl();
  const initialPlayerName = getSavedPlayerName();

  // Unlock Web Audio API on the very first user interaction so sound effects play from round 1
  useEffect(() => {
    const unlockAudio = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Keep screen awake during active host/guest sessions (prevents mobile/TV sleep disconnects)
  useEffect(() => {
    if (role === 'none') return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && !cancelled && document.visibilityState === 'visible') {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake Lock not supported or rejected (safe to ignore)
      }
    };

    const onVis = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      }
    };

    acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      wakeLock?.release().catch(() => {});
    };
  }, [role]);

  // Warn host before accidentally closing/reloading tab during an active game
  useEffect(() => {
    if (role !== 'host' || !gameState || gameState.phase === 'lobby' || gameState.phase === 'finished') {
      return;
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [role, gameState?.phase]);

  // Auto-restore host or guest session if the browser was accidentally reloaded
  useEffect(() => {
    const savedHost = !initialRoomCode ? loadHostSession() : null;
    if (savedHost) {
      const host = new FirestoreHostController(
        savedHost.state.roomCode,
        {
          onStateChange: (next) => {
            setGameState(next);
            saveHostSession({
              state: next,
              hostJoinedAsPlayer: hostJoinedRef.current,
              hostViewTab: hostViewTabRef.current,
            });
          },
          onStatusChange: (status, err) => {
            if (status === 'connecting') {
              setHostReady(false);
              setStatusMessage('リロードからルームを復帰中...');
            } else if (status === 'open') {
              setHostReady(true);
              setStatusMessage('');
              setErrorMessage('');
            } else if (status === 'error') {
              setHostReady(false);
              setErrorMessage(err || 'ルームの復帰に失敗しました。');
            }
          },
        },
        savedHost.state.settings,
        savedHost.state,
      );

      hostRef.current = host;
      setRole('host');
      setHostJoinedAsPlayer(savedHost.hostJoinedAsPlayer);
      setHostViewTab(savedHost.hostViewTab);
      setGameState(host.getState());
      host.start();
      return;
    }

    // If not hosting, check if a guest session was saved for this room (or general reload)
    const savedGuest = loadGuestSession();
    if (savedGuest && (!initialRoomCode || savedGuest.roomCode === initialRoomCode)) {
      handleJoinRoom(savedGuest.roomCode, savedGuest.playerName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRoomCode]);

  // Persist host UI tab changes too
  useEffect(() => {
    if (role === 'host' && gameState) {
      saveHostSession({
        state: gameState,
        hostJoinedAsPlayer,
        hostViewTab,
      });
    }
  }, [role, gameState, hostJoinedAsPlayer, hostViewTab]);

  // Clean up PeerJS connections on unmount
  useEffect(() => {
    return () => {
      hostRef.current?.destroy();
      clientRef.current?.destroy();
    };
  }, []);

  const handleToggleMute = () => {
    soundEngine.unlock();
    const next = soundEngine.toggleMute();
    voiceEngine.setMuted(next);
    setMuted(next);
  };

  const cleanupSession = (clearSaved = true) => {
    if (clearSaved) {
      clearHostSession();
      clearGuestSession();
    }
    voiceEngine.stop();
    hostRef.current?.destroy();
    hostRef.current = null;
    clientRef.current?.destroy();
    clientRef.current = null;
    setRole('none');
    setGameState(null);
    setHostJoinedAsPlayer(false);
    setHostViewTab('board');
    setHostReady(false);
    setStatusMessage('');
    setErrorMessage('');
  };

  const handleCreateRoom = (asHostPlayer: boolean, hostName: string) => {
    soundEngine.unlock();
    cleanupSession(true);
    const roomCode = generateRoomCode();
    if (hostName) {
      try {
        localStorage.setItem('remove_one_player_name', hostName);
      } catch {
        // ignore
      }
    }

    const host = new FirestoreHostController(roomCode, {
      onStateChange: (next) => {
        setGameState(next);
        saveHostSession({
          state: next,
          hostJoinedAsPlayer: hostJoinedRef.current,
          hostViewTab: hostViewTabRef.current,
        });
      },
      onStatusChange: (status, err) => {
        if (status === 'connecting') {
          setHostReady(false);
          setStatusMessage('ルームを開設中...');
        } else if (status === 'open') {
          setHostReady(true);
          setStatusMessage('');
          setErrorMessage('');
        } else if (status === 'error') {
          setHostReady(false);
          setErrorMessage(err || 'ルームの作成に失敗しました。');
        }
      },
    });

    hostRef.current = host;
    setRole('host');
    setHostJoinedAsPlayer(asHostPlayer);
    setHostViewTab(asHostPlayer ? 'player' : 'board');

    if (asHostPlayer) {
      host.joinAsHostPlayer(localPlayerIdRef.current, hostName || 'ホスト');
    }
    const initialState = host.getState();
    setGameState(initialState);
    saveHostSession({
      state: initialState,
      hostJoinedAsPlayer: asHostPlayer,
      hostViewTab: asHostPlayer ? 'player' : 'board',
    });
    host.start();
  };

  const handleJoinRoom = (roomCode: string, playerName: string) => {
    soundEngine.unlock();
    cleanupSession(true);
    lastGuestTargetRef.current = { roomCode, playerName };
    try {
      localStorage.setItem('remove_one_player_name', playerName);
    } catch {
      // ignore
    }

    const client = new FirestoreClientController(
      roomCode,
      localPlayerIdRef.current,
      playerName,
      {
        onStateChange: (next) => {
          saveGuestSession(roomCode, playerName);
          setGameState(next);
          setStatusMessage('');
          setErrorMessage('');
        },
        onStatusChange: (status: ClientConnectionStatus, msg?: string) => {
          if (status === 'connecting') {
            setStatusMessage(msg || `ルーム ${roomCode} に接続中...`);
            setErrorMessage('');
          } else if (status === 'connected') {
            setStatusMessage('');
            setErrorMessage('');
          } else if (status === 'reconnecting') {
            setStatusMessage(msg || '再接続中...');
          } else if (status === 'error' || status === 'kicked') {
            if (status === 'kicked') {
              clearGuestSession();
            }
            setStatusMessage('');
            setErrorMessage(msg || '接続エラーが発生しました。');
          }
        },
      },
    );

    clientRef.current = client;
    setRole('guest');
    client.connect();
  };

  const handleToggleHostPlayer = (join: boolean, name?: string) => {
    soundEngine.unlock();
    if (!hostRef.current) return;
    if (join) {
      const finalName = (name || 'ホスト').trim();
      try {
        localStorage.setItem('remove_one_player_name', finalName);
      } catch {
        // ignore
      }
      hostRef.current.joinAsHostPlayer(localPlayerIdRef.current, finalName);
      setHostJoinedAsPlayer(true);
    } else {
      hostRef.current.leaveAsHostPlayer(localPlayerIdRef.current);
      setHostJoinedAsPlayer(false);
      setHostViewTab('board');
    }
  };

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    hostRef.current?.updateSettings(partial);
  };

  const handleDraftPhase1 = (cards: CardNumber[]) => {
    if (role === 'host') {
      hostRef.current?.localDraftPhase1(localPlayerIdRef.current, cards);
    } else if (role === 'guest') {
      clientRef.current?.draftPhase1(cards);
    }
  };

  const handleSelectPhase1 = (cards: [CardNumber, CardNumber]) => {
    if (role === 'host') {
      hostRef.current?.localSelectPhase1(localPlayerIdRef.current, cards);
    } else if (role === 'guest') {
      clientRef.current?.selectPhase1(cards);
    }
  };

  const handleDraftPhase2 = (chosenCard: CardNumber | null) => {
    if (role === 'host') {
      hostRef.current?.localDraftPhase2(localPlayerIdRef.current, chosenCard);
    } else if (role === 'guest') {
      clientRef.current?.draftPhase2(chosenCard);
    }
  };

  const handleSelectPhase2 = (chosenCard: CardNumber) => {
    if (role === 'host') {
      hostRef.current?.localSelectPhase2(localPlayerIdRef.current, chosenCard);
    } else if (role === 'guest') {
      clientRef.current?.selectPhase2(chosenCard);
    }
  };

  // Home Screen
  if (role === 'none') {
    return (
      <HomeView
        initialRoomCode={initialRoomCode}
        initialPlayerName={initialPlayerName}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
      />
    );
  }

  // Error or Initial Loading Screen (before state arrives)
  if (!gameState) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <div className="panel" style={{ maxWidth: 420, width: '100%', padding: 28, textAlign: 'center' }}>
          {errorMessage ? (
            <>
              <AlertTriangle size={36} color="#ef4444" style={{ marginBottom: 12 }} />
              <div style={{ fontWeight: 700, marginBottom: 18, lineHeight: 1.5 }}>{errorMessage}</div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                {role === 'guest' && lastGuestTargetRef.current && (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      const target = lastGuestTargetRef.current;
                      if (target) handleJoinRoom(target.roomCode, target.playerName);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <RefreshCw size={16} />
                    再接続する
                  </button>
                )}
                <button type="button" className="btn-secondary" onClick={() => cleanupSession(true)}>
                  トップへ戻る
                </button>
              </div>
            </>
          ) : (
            <>
              <Loader2 size={36} color="var(--gold)" style={{ marginBottom: 12, animation: 'spin 1s linear infinite' }} />
              <div style={{ fontWeight: 700, marginBottom: 16 }}>{statusMessage || '接続中...'}</div>
              <button type="button" className="btn-ghost" onClick={() => cleanupSession(true)}>
                キャンセル
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const isHost = role === 'host';

  return (
    <div style={{ minHeight: '100dvh' }}>
      {/* Reconnecting / Error Banner */}
      {(statusMessage || errorMessage) && (
        <div
          style={{
            padding: '8px 16px',
            background: errorMessage ? 'rgba(239, 68, 68, 0.25)' : 'rgba(230, 184, 76, 0.18)',
            borderBottom: '1px solid var(--border-subtle)',
            textAlign: 'center',
            fontSize: '0.84rem',
            fontWeight: 700,
            color: errorMessage ? '#fecaca' : 'var(--gold-bright)',
          }}
        >
          {errorMessage || statusMessage}
        </div>
      )}

      {/* Host-Player View Switcher (when host also plays) */}
      {isHost && hostJoinedAsPlayer && gameState.phase !== 'lobby' && gameState.phase !== 'finished' && (
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 30,
            background: 'rgba(9, 9, 15, 0.92)',
            backdropFilter: 'blur(8px)',
            borderBottom: '1px solid var(--border-subtle)',
            padding: '6px 14px',
            display: 'flex',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={() => setHostViewTab('player')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 999,
              fontWeight: 700,
              fontSize: '0.82rem',
              background: hostViewTab === 'player' ? 'var(--gold)' : 'var(--bg-elevated)',
              color: hostViewTab === 'player' ? '#09090f' : 'var(--text-secondary)',
            }}
          >
            <Smartphone size={14} />
            自分の手札
          </button>
          <button
            type="button"
            onClick={() => setHostViewTab('board')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 999,
              fontWeight: 700,
              fontSize: '0.82rem',
              background: hostViewTab === 'board' ? 'var(--gold)' : 'var(--bg-elevated)',
              color: hostViewTab === 'board' ? '#09090f' : 'var(--text-secondary)',
            }}
          >
            <Monitor size={14} />
            電光掲示板・進行管理
          </button>
        </div>
      )}

      {/* Phase Views */}
      {gameState.phase === 'lobby' ? (
        <LobbyView
          state={gameState}
          isHost={isHost}
          hostReady={hostReady}
          localPlayerId={isHost && !hostJoinedAsPlayer ? null : localPlayerIdRef.current}
          hostJoinedAsPlayer={hostJoinedAsPlayer}
          onUpdateSettings={handleUpdateSettings}
          onStartGame={() => {
            soundEngine.unlock();
            hostRef.current?.startGame();
          }}
          onKickPlayer={(id) => hostRef.current?.kickPlayer(id)}
          onToggleHostPlayer={handleToggleHostPlayer}
          onLeaveRoom={() => cleanupSession(true)}
        />
      ) : gameState.phase === 'finished' ? (
        <PostGameLog
          state={gameState}
          isHost={isHost}
          onPlayAgain={() => hostRef.current?.resetToLobby()}
          onLeaveRoom={() => cleanupSession(true)}
        />
      ) : isHost && (!hostJoinedAsPlayer || hostViewTab === 'board') ? (
        <BoardView
          state={sanitizeStateForViewer(gameState, null)}
          isHost
          muted={muted}
          onToggleMute={handleToggleMute}
          onHostAdvance={() => {
            soundEngine.unlock();
            hostRef.current?.hostAdvance();
          }}
          onForceSubmit={() => {
            soundEngine.unlock();
            hostRef.current?.forceSubmitRemaining();
          }}
          onResetToLobby={() => hostRef.current?.resetToLobby()}
        />
      ) : (
        <PlayerView
          state={sanitizeStateForViewer(gameState, localPlayerIdRef.current)}
          playerId={localPlayerIdRef.current}
          onDraftPhase1={handleDraftPhase1}
          onSelectPhase1={handleSelectPhase1}
          onDraftPhase2={handleDraftPhase2}
          onSelectPhase2={handleSelectPhase2}
        />
      )}
    </div>
  );
}
