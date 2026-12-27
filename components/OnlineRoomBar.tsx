import React, { useState } from 'react';
import {
  Users,
  Copy,
  Check,
  Plus,
  LogIn,
  Globe,
  HardDrive,
  RefreshCw,
  X,
  ClipboardCheck,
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
  onSyncResults: () => Promise<void>;
  isSyncingResults: boolean;
  isAdmin: boolean;
  onOpenAdminScores: () => void;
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
  onSyncResults,
  isSyncingResults,
  isAdmin,
  onOpenAdminScores,
}) => {
  const [panel, setPanel] = useState<'none' | 'create' | 'join'>('none');
  const [roomName, setRoomName] = useState('');
  const [startBal, setStartBal] = useState(String(defaultStartingBalance));
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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
      setPanel('none');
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
      setPanel('none');
    } catch (e: any) {
      setError(e?.message || 'Failed to join room.');
    } finally {
      setBusy(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="mb-6 p-4 rounded-xl bg-surface border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-red-500/10 text-red-500 shrink-0">
            <Globe size={18} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-textMain">Take Versus Mode Online</h3>
            <p className="text-xs text-textMuted mt-0.5">
              Sign in with Google to create or join a friend room with a shared invite code, live balances, and admin-settled scores.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="px-4 py-2 rounded-lg bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-red-600/20 whitespace-nowrap self-start sm:self-center"
        >
          <LogIn size={14} /> Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6 p-4 rounded-xl bg-surface border border-red-500/25 space-y-3">
      <div className="flex flex-col gap-3">
        <div className="flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2 rounded-lg shrink-0 ${activeRoom ? 'bg-red-500/15 text-red-500' : 'bg-inputBg text-textMuted'}`}>
              {activeRoom ? <Globe size={18} /> : <HardDrive size={18} />}
            </div>

            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-textMain">
                  {activeRoom ? activeRoom.name : 'Local Versus (This Device Only)'}
                </span>
                {activeRoom && (
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-mono font-bold hover:bg-red-500/20 transition-colors"
                    title="Copy room invite code to share with friends"
                  >
                    Code: {activeRoom.code}
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                )}
              </div>
              <div className="text-xs text-textMuted flex items-center gap-2 flex-wrap">
                {activeRoom ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <Users size={12} /> {memberCount} player{memberCount === 1 ? '' : 's'} synced live
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Share code to invite friends</span>
                  </>
                ) : (
                  <span>Create or join an online room to duel friends across devices.</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setPanel(panel === 'create' ? 'none' : 'create');
            }}
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus size={13} /> New Room
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {roomLinks.length > 0 && (
            <select
              value={activeRoom?.id || ''}
              onChange={(e) => onSelectRoom(e.target.value || null)}
              className="bg-inputBg border border-borderBase rounded-lg px-2.5 py-1.5 text-xs font-semibold text-textMain focus:outline-none focus:border-red-500"
            >
              <option value="">Local Only</option>
              {roomLinks.map((rl) => (
                <option key={rl.roomId} value={rl.roomId}>
                  {rl.roomName} ({rl.roomId})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              setError(null);
              setPanel(panel === 'join' ? 'none' : 'join');
            }}
            className="px-3 py-1.5 rounded-lg bg-inputBg border border-borderBase hover:border-red-500/40 text-textMain text-xs font-bold flex items-center gap-1 transition-colors"
          >
            <LogIn size={13} /> Join Code
          </button>

          <button
            type="button"
            onClick={onSyncResults}
            disabled={isSyncingResults}
            className="px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/20 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            title="Apply published official match scores using pure math (no AI)"
          >
            <RefreshCw size={12} className={isSyncingResults ? 'animate-spin' : ''} />
            Sync Scores
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminScores}
              className="px-3 py-1.5 rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-600 dark:text-orange-400 hover:bg-orange-500/25 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <ClipboardCheck size={13} /> Admin Scores
            </button>
          )}
        </div>
      </div>

      {panel === 'create' && (
        <div className="pt-3 border-t border-borderBase/60 flex flex-col sm:flex-row gap-2 items-stretch sm:items-end animate-fade-in">
          <div className="flex-1 space-y-1">
            <label className="text-[11px] font-bold uppercase text-textMuted">Room Name</label>
            <input
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="e.g. Weekend EPL Crew"
              className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-red-500"
            />
          </div>
          <div className="sm:w-40 space-y-1">
            <label className="text-[11px] font-bold uppercase text-textMuted">
              Starting Balance ({CURRENCY_SYMBOLS[currency]})
            </label>
            <input
              type="number"
              value={startBal}
              onChange={(e) => setStartBal(e.target.value)}
              className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm font-mono font-bold text-textMain focus:outline-none focus:border-red-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={submitCreate}
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create'}
            </button>
            <button
              type="button"
              onClick={() => setPanel('none')}
              className="p-2 rounded-lg bg-inputBg border border-borderBase text-textMuted hover:text-textMain"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {panel === 'join' && (
        <div className="pt-3 border-t border-borderBase/60 flex flex-col sm:flex-row gap-2 items-stretch sm:items-end animate-fade-in">
          <div className="flex-1 space-y-1">
            <label className="text-[11px] font-bold uppercase text-textMuted">Room Invite Code</label>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && submitJoin()}
              placeholder="e.g. FIRE24"
              maxLength={12}
              className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm font-mono font-bold uppercase tracking-widest text-textMain focus:outline-none focus:border-red-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={submitJoin}
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-50"
            >
              {busy ? 'Joining...' : 'Join Room'}
            </button>
            <button
              type="button"
              onClick={() => setPanel('none')}
              className="p-2 rounded-lg bg-inputBg border border-borderBase text-textMuted hover:text-textMain"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="text-xs text-danger font-medium pt-1">{error}</div>
      )}
    </div>
  );
};
