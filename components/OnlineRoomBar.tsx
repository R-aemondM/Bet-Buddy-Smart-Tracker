import React, { useState } from 'react';
import {
  Copy,
  Check,
  Plus,
  LogIn,
  Globe,
  HardDrive,
  X,
  ChevronDown,
} from 'lucide-react';
import { RoomLink, VersusRoomMeta } from '../services/cloudSyncService';
import { Currency, CURRENCY_SYMBOLS } from '../types';

interface OnlineRoomBarProps {
  isSignedIn: boolean;
  onSignIn: () => void;
  activeRoom: VersusRoomMeta | null;
  roomLinks: RoomLink[];
  memberCount: number;
  currency: Currency;
  defaultStartingBalance: number;
  onCreateRoom: (roomName: string, startingBalance: number) => Promise<void>;
  onJoinRoom: (roomCode: string) => Promise<void>;
  onSelectRoom: (roomId: string | null) => void;
}

export const OnlineRoomBar: React.FC<OnlineRoomBarProps> = ({
  isSignedIn,
  onSignIn,
  activeRoom,
  roomLinks,
  memberCount,
  currency,
  defaultStartingBalance,
  onCreateRoom,
  onJoinRoom,
  onSelectRoom,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [tab, setTab] = useState<'rooms' | 'create' | 'join'>('rooms');
  const [roomName, setRoomName] = useState('');
  const [startBal, setStartBal] = useState(String(defaultStartingBalance));
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const openModal = (initialTab: 'rooms' | 'create' | 'join') => {
    setError(null);
    setTab(initialTab);
    setModalOpen(true);
  };

  const handleCopyCode = () => {
    if (!activeRoom) return;
    navigator.clipboard?.writeText(activeRoom.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const submitCreate = async () => {
    setError(null);
    if (roomName.trim().length < 2) {
      setError('Enter a room name (at least 2 characters).');
      return;
    }
    const bal = parseFloat(startBal);
    if (isNaN(bal) || bal < 1) {
      setError('Starting balance must be at least 1.');
      return;
    }
    setBusy(true);
    try {
      await onCreateRoom(roomName.trim(), bal);
      setRoomName('');
      setModalOpen(false);
    } catch (e: any) {
      setError(e?.message || 'Failed to create room.');
    } finally {
      setBusy(false);
    }
  };

  const submitJoin = async () => {
    setError(null);
    if (joinCode.trim().length < 4) {
      setError('Enter the 6-character invite code.');
      return;
    }
    setBusy(true);
    try {
      await onJoinRoom(joinCode.trim().toUpperCase());
      setJoinCode('');
      setModalOpen(false);
    } catch (e: any) {
      setError(e?.message || 'Failed to join room.');
    } finally {
      setBusy(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="mb-4 sm:mb-6 px-4 py-3.5 rounded-lg bg-surface border border-borderBase flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-textMain">Play Versus online</h3>
          <p className="text-xs text-textMuted mt-0.5">
            Sign in with Google to share an invite code and keep live balances synced with friends.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <LogIn size={14} /> Sign in
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4 sm:mb-6 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-lg bg-surface border border-borderBase">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeRoom ? (
              <Globe size={16} className="text-red-500 shrink-0" />
            ) : (
              <HardDrive size={16} className="text-textMuted shrink-0" />
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-textMain truncate">
                  {activeRoom ? activeRoom.name : 'Local Versus'}
                </span>
                {activeRoom && (
                  <>
                    <span className="text-textMuted text-xs" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 text-xs font-mono font-medium text-textMuted hover:text-textMain transition-colors"
                      title="Copy room invite code"
                    >
                      <span>{activeRoom.code}</span>
                      {copied ? <Check size={12} className="text-success" /> : <Copy size={12} />}
                    </button>
                  </>
                )}
              </div>
              <div className="text-[11px] text-textMuted">
                {activeRoom ? (
                  <span>
                    {memberCount} player{memberCount === 1 ? '' : 's'}
                    <span className="hidden sm:inline"> · Synced live</span>
                  </span>
                ) : (
                  <span>Saved on this device only</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openModal(roomLinks.length > 0 ? 'rooms' : 'create')}
            className="px-3 py-1.5 rounded-lg bg-inputBg border border-borderBase hover:border-textMuted/50 text-textMain text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Rooms</span>
            <ChevronDown size={13} className="text-textMuted" />
          </button>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-surface border border-borderBase rounded-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-borderBase flex items-center justify-between">
              <h3 className="text-sm font-semibold text-textMain">Versus Rooms</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-textMuted hover:text-textMain p-1 rounded-md"
                aria-label="Close rooms modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 border-b border-borderBase">
                <button
                  type="button"
                  onClick={() => { setError(null); setTab('rooms'); }}
                  className={`pb-2.5 text-xs font-medium border-b-2 transition-colors ${
                    tab === 'rooms' ? 'border-red-500 text-textMain' : 'border-transparent text-textMuted hover:text-textMain'
                  }`}
                >
                  Switch
                </button>
                <button
                  type="button"
                  onClick={() => { setError(null); setTab('create'); }}
                  className={`pb-2.5 text-xs font-medium border-b-2 flex items-center justify-center gap-1 transition-colors ${
                    tab === 'create' ? 'border-red-500 text-textMain' : 'border-transparent text-textMuted hover:text-textMain'
                  }`}
                >
                  <Plus size={12} /> New Room
                </button>
                <button
                  type="button"
                  onClick={() => { setError(null); setTab('join'); }}
                  className={`pb-2.5 text-xs font-medium border-b-2 flex items-center justify-center gap-1 transition-colors ${
                    tab === 'join' ? 'border-red-500 text-textMain' : 'border-transparent text-textMuted hover:text-textMain'
                  }`}
                >
                  <LogIn size={12} /> Join Code
                </button>
              </div>

              {tab === 'rooms' && (
                <div className="divide-y divide-borderBase max-h-64 overflow-y-auto -mx-1 px-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoom(null);
                      setModalOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:opacity-90 transition-opacity"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HardDrive size={15} className={!activeRoom ? 'text-red-500 shrink-0' : 'text-textMuted shrink-0'} />
                      <div className="min-w-0">
                        <div className={`text-sm font-medium truncate ${!activeRoom ? 'text-textMain' : 'text-textMuted'}`}>Local Versus</div>
                        <div className="text-[11px] text-textMuted">This device only</div>
                      </div>
                    </div>
                    {!activeRoom && <Check size={14} className="text-red-500 shrink-0" />}
                  </button>

                  {roomLinks.map((rl) => {
                    const isActive = activeRoom?.id === rl.roomId;
                    return (
                      <button
                        key={rl.roomId}
                        type="button"
                        onClick={() => {
                          onSelectRoom(rl.roomId);
                          setModalOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:opacity-90 transition-opacity"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Globe size={15} className={isActive ? 'text-red-500 shrink-0' : 'text-textMuted shrink-0'} />
                          <div className="min-w-0">
                            <div className={`text-sm font-medium truncate ${isActive ? 'text-textMain' : 'text-textMuted'}`}>{rl.roomName}</div>
                            <div className="text-[11px] font-mono text-textMuted">{rl.roomId}</div>
                          </div>
                        </div>
                        {isActive && <Check size={14} className="text-red-500 shrink-0" />}
                      </button>
                    );
                  })}

                  {roomLinks.length === 0 && (
                    <p className="text-xs text-textMuted text-center py-4">
                      No online rooms yet. Create one or enter a friend&apos;s code.
                    </p>
                  )}
                </div>
              )}

              {tab === 'create' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-textMuted">Room name</label>
                    <input
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && submitCreate()}
                      placeholder="e.g. Weekend EPL Crew"
                      autoFocus
                      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-textMuted">
                      Starting balance ({CURRENCY_SYMBOLS[currency]})
                    </label>
                    <input
                      type="number"
                      value={startBal}
                      onChange={(e) => setStartBal(e.target.value)}
                      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm font-mono tabular-nums font-medium text-textMain focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={submitCreate}
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Plus size={14} />
                    {busy ? 'Creating...' : 'Create Room'}
                  </button>
                </div>
              )}

              {tab === 'join' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-textMuted">Invite code</label>
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => e.key === 'Enter' && submitJoin()}
                      placeholder="e.g. FIRE24"
                      maxLength={12}
                      autoFocus
                      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm font-mono font-semibold uppercase tracking-widest text-textMain focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={submitJoin}
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <LogIn size={14} />
                    {busy ? 'Joining...' : 'Join Room'}
                  </button>
                </div>
              )}

              {error && (
                <div className="text-xs text-danger font-medium">{error}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
