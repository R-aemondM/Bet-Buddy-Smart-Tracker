import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Currency, LegStatus, Slip, VersusBet, VersusBetSide, VersusPlayer } from '../types';
import { MatchResult } from './matchGrader';

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  startingBalance: number;
  currency: Currency;
  customLeagues: string[];
  activeRoomId?: string;
}

export interface RoomLink {
  roomId: string;
  roomName: string;
  ownerId: string;
}

export interface VersusRoomMeta {
  id: string;
  code: string;
  name: string;
  ownerId: string;
  startingBalance: number;
}

const DEFAULT_COLORS = ['#dc2626', '#f97316', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];

const sanitizeStr = (val: string | undefined, max: number): string =>
  (val || '').trim().slice(0, max);

const sanitizeId = (val: string): string =>
  val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

export const generateRoomCode = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
};

// ==========================================
// User Profile (Private)
// ==========================================
export async function fetchUserProfile(uid: string): Promise<UserProfileDoc | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      displayName: String(d.displayName || 'Player'),
      startingBalance: Number(d.startingBalance ?? 1000),
      currency: (d.currency as Currency) || 'ZAR',
      customLeagues: Array.isArray(d.customLeagues) ? d.customLeagues : [],
      activeRoomId: typeof d.activeRoomId === 'string' ? d.activeRoomId : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(profile: UserProfileDoc): Promise<void> {
  const path = `users/${profile.uid}`;
  const payload: Record<string, any> = {
    uid: sanitizeId(profile.uid),
    displayName: sanitizeStr(profile.displayName || 'Player', 60) || 'Player',
    startingBalance: Number(profile.startingBalance) || 0,
    currency: ['USD', 'GBP', 'ZAR', 'EUR'].includes(profile.currency) ? profile.currency : 'ZAR',
    customLeagues: (profile.customLeagues || []).slice(0, 30).map((l) => sanitizeStr(l, 60)).filter(Boolean),
    updatedAt: serverTimestamp(),
  };
  if (profile.activeRoomId) {
    payload.activeRoomId = sanitizeStr(profile.activeRoomId.toUpperCase(), 16);
  }
  try {
    await setDoc(doc(db, 'users', profile.uid), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==========================================
// Solo Slips (Private to user)
// ==========================================
const serializeSlip = (uid: string, slip: Slip, isCreate: boolean) => {
  const payload: Record<string, any> = {
    id: sanitizeId(slip.id),
    ownerId: sanitizeId(uid),
    createdAtMs: Number(slip.createdAt) || Date.now(),
    legs: (slip.legs || []).slice(0, 20).map((leg) => {
      const cleaned: Record<string, any> = {
        id: sanitizeId(leg.id),
        matchName: sanitizeStr(leg.matchName, 100),
        date: sanitizeStr(leg.date, 20),
        type: leg.type,
        selection: sanitizeStr(leg.selection, 100),
        status: leg.status,
      };
      if (leg.fixtureId) cleaned.fixtureId = sanitizeStr(leg.fixtureId, 64);
      if (leg.customMarket) cleaned.customMarket = sanitizeStr(leg.customMarket, 60);
      if (typeof leg.odds === 'number' && Number.isFinite(leg.odds) && leg.odds >= 1) {
        cleaned.odds = Math.min(1000000, leg.odds);
      }
      if (leg.league) cleaned.league = sanitizeStr(leg.league, 60);
      if (leg.resultScore) cleaned.resultScore = sanitizeStr(leg.resultScore, 40);
      if (leg.notes) cleaned.notes = sanitizeStr(leg.notes, 300);
      return cleaned;
    }),
    stake: Math.max(0.01, Number(slip.stake) || 1),
    odds: Math.max(1, Number(slip.odds) || 1),
    potentialReturn: Math.max(0, Number(slip.potentialReturn) || 0),
    status: slip.status,
    updatedAt: serverTimestamp(),
  };
  if (slip.folder) payload.folder = sanitizeStr(slip.folder, 60);
  if (Array.isArray(slip.groundingUrls) && slip.groundingUrls.length > 0) {
    payload.groundingUrls = slip.groundingUrls.slice(0, 10).map((u) => sanitizeStr(u, 500));
  }
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
};

export async function saveSoloSlipToCloud(uid: string, slip: Slip, isUpdate = false): Promise<void> {
  const safeId = sanitizeId(slip.id);
  const path = `users/${uid}/slips/${safeId}`;
  const ref = doc(db, 'users', uid, 'slips', safeId);
  try {
    if (isUpdate) {
      const updatePayload = serializeSlip(uid, slip, false);
      delete updatePayload.id;
      delete updatePayload.ownerId;
      delete updatePayload.createdAtMs;
      try {
        await updateDoc(ref, updatePayload);
      } catch (updateErr: any) {
        if (updateErr?.code === 'not-found') {
          await setDoc(ref, serializeSlip(uid, slip, true));
        } else {
          throw updateErr;
        }
      }
    } else {
      await setDoc(ref, serializeSlip(uid, slip, true));
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSoloSlipFromCloud(uid: string, slipId: string): Promise<void> {
  const safeId = sanitizeId(slipId);
  const path = `users/${uid}/slips/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'slips', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// Online Versus Rooms
// ==========================================
export async function fetchUserRoomLinks(uid: string): Promise<RoomLink[]> {
  const path = `users/${uid}/roomLinks`;
  try {
    const q = query(collection(db, 'users', uid, 'roomLinks'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        roomId: String(d.roomId),
        roomName: String(d.roomName),
        ownerId: String(d.ownerId),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createVersusRoom(params: {
  ownerUid: string;
  ownerDisplayName: string;
  roomName: string;
  startingBalance: number;
}): Promise<VersusRoomMeta> {
  const code = generateRoomCode();
  const safeName = sanitizeStr(params.roomName, 60);
  if (safeName.length < 2) {
    throw new Error('Room name must be at least 2 characters.');
  }
  const safeStartBal = Math.max(1, Number(params.startingBalance) || 1000);
  const safeMemberName = sanitizeStr(params.ownerDisplayName || 'Player', 40) || 'Player';

  const roomRef = doc(db, 'rooms', code);
  const memberRef = doc(db, 'rooms', code, 'members', params.ownerUid);
  const linkRef = doc(db, 'users', params.ownerUid, 'roomLinks', code);

  try {
    const batch = writeBatch(db);
    batch.set(roomRef, {
      id: code,
      code,
      name: safeName,
      ownerId: params.ownerUid,
      startingBalance: safeStartBal,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid: params.ownerUid,
      roomId: code,
      displayName: safeMemberName,
      color: DEFAULT_COLORS[0],
      startingBalance: safeStartBal,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(linkRef, {
      roomId: code,
      roomName: safeName,
      ownerId: params.ownerUid,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: code,
      code,
      name: safeName,
      ownerId: params.ownerUid,
      startingBalance: safeStartBal,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${code}`);
  }
}

export async function joinVersusRoomByCode(params: {
  uid: string;
  displayName: string;
  roomCode: string;
}): Promise<VersusRoomMeta> {
  const code = params.roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 12) {
    throw new Error('Enter a valid 4–12 character room invite code.');
  }

  const roomPath = `rooms/${code}`;
  let roomSnap;
  try {
    roomSnap = await getDoc(doc(db, 'rooms', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, roomPath);
  }

  if (!roomSnap.exists()) {
    throw new Error(`No room found with code "${code}". Check the code and try again.`);
  }

  const roomData = roomSnap.data();
  const roomMeta: VersusRoomMeta = {
    id: code,
    code,
    name: String(roomData.name || code),
    ownerId: String(roomData.ownerId),
    startingBalance: Number(roomData.startingBalance ?? 1000),
  };

  // Pick a distinct color based on existing members if possible
  const existingMemberSnap = await getDoc(doc(db, 'rooms', code, 'members', params.uid));
  const safeName = sanitizeStr(params.displayName || 'Player', 40) || 'Player';

  if (existingMemberSnap.exists()) {
    // Just ensure roomLink exists without overwriting immutable joinedAt
    const linkRef = doc(db, 'users', params.uid, 'roomLinks', code);
    try {
      const linkSnap = await getDoc(linkRef);
      if (!linkSnap.exists()) {
        await setDoc(linkRef, {
          roomId: code,
          roomName: roomMeta.name,
          ownerId: roomMeta.ownerId,
          joinedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal if link already exists or cannot be read
    }
    return roomMeta;
  }

  const color = DEFAULT_COLORS[Math.floor(Math.random() * (DEFAULT_COLORS.length - 1)) + 1];

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', code, 'members', params.uid), {
      uid: params.uid,
      roomId: code,
      displayName: safeName,
      color,
      startingBalance: roomMeta.startingBalance,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', params.uid, 'roomLinks', code), {
      roomId: code,
      roomName: roomMeta.name,
      ownerId: roomMeta.ownerId,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return roomMeta;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${roomPath}/members/${params.uid}`);
  }
}

export async function updateRoomMemberInCloud(
  roomId: string,
  member: VersusPlayer,
  canEditStartingBalance: boolean
): Promise<void> {
  const path = `rooms/${roomId}/members/${member.id}`;
  const updates: Record<string, any> = {
    displayName: sanitizeStr(member.name || 'Player', 40) || 'Player',
    color: /^#[0-9a-fA-F]{6}$/.test(member.color) ? member.color : '#dc2626',
    updatedAt: serverTimestamp(),
  };
  if (canEditStartingBalance) {
    updates.startingBalance = Number(member.startingBalance) || 0;
  }
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', member.id), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const serializeVersusSide = (side: VersusBetSide) => {
  const out: Record<string, any> = {
    playerId: sanitizeId(side.playerId),
    market: sanitizeStr(String(side.market), 50),
    selection: sanitizeStr(side.selection, 100),
    stake: Math.max(0.01, Number(side.stake) || 1),
    status: side.status || LegStatus.PENDING,
  };
  if (side.customMarket) out.customMarket = sanitizeStr(side.customMarket, 60);
  if (typeof side.odds === 'number' && Number.isFinite(side.odds) && side.odds >= 1) {
    out.odds = Math.min(1000000, side.odds);
  }
  if (side.resultScore) out.resultScore = sanitizeStr(side.resultScore, 40);
  if (side.notes) out.notes = sanitizeStr(side.notes, 300);
  return out;
};

export async function saveOnlineVersusBet(
  roomId: string,
  creatorUid: string,
  bet: VersusBet,
  isUpdate = false
): Promise<void> {
  const safeId = sanitizeId(bet.id);
  const path = `rooms/${roomId}/bets/${safeId}`;

  const commonFields: Record<string, any> = {
    matchName: sanitizeStr(bet.matchName, 100),
    date: sanitizeStr(bet.date, 10),
    sideA: serializeVersusSide(bet.sideA),
    sideB: serializeVersusSide(bet.sideB),
    status: bet.status,
    updatedAt: serverTimestamp(),
  };
  if (bet.fixtureId) commonFields.fixtureId = sanitizeStr(bet.fixtureId, 64);
  if (bet.league) commonFields.league = sanitizeStr(bet.league, 60);
  if (typeof bet.settledAt === 'number') commonFields.settledAtMs = bet.settledAt;
  if (Array.isArray(bet.groundingUrls) && bet.groundingUrls.length > 0) {
    commonFields.groundingUrls = bet.groundingUrls.slice(0, 10).map((u) => sanitizeStr(u, 500));
  }

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'rooms', roomId, 'bets', safeId), commonFields);
    } else {
      await setDoc(doc(db, 'rooms', roomId, 'bets', safeId), {
        id: safeId,
        roomId: roomId.toUpperCase(),
        createdBy: sanitizeId(creatorUid),
        createdAtMs: Number(bet.createdAt) || Date.now(),
        createdAt: serverTimestamp(),
        ...commonFields,
      });
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteOnlineVersusBet(roomId: string, betId: string): Promise<void> {
  const safeId = sanitizeId(betId);
  const path = `rooms/${roomId}/bets/${safeId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'bets', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// Official Match Results (Admin Score Entry)
// ==========================================
const mapMatchResultDoc = (docSnap: { id: string; data: () => Record<string, any> }): MatchResult => {
  const d = docSnap.data();
  const updatedTs = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : undefined;
  return {
    id: String(d.id || docSnap.id),
    fixtureId:
      typeof d.fixtureId === 'string'
        ? d.fixtureId
        : String(d.id || docSnap.id).startsWith('fd_')
          ? String(d.id || docSnap.id)
          : undefined,
    matchName: String(d.matchName),
    homeTeam: String(d.homeTeam),
    awayTeam: String(d.awayTeam),
    league: typeof d.league === 'string' ? d.league : undefined,
    date: String(d.date),
    status: d.status === 'VOID' ? 'VOID' : 'FT',
    homeGoals: Number(d.homeGoals ?? 0),
    awayGoals: Number(d.awayGoals ?? 0),
    htHomeGoals: typeof d.htHomeGoals === 'number' ? d.htHomeGoals : undefined,
    htAwayGoals: typeof d.htAwayGoals === 'number' ? d.htAwayGoals : undefined,
    homeCorners: typeof d.homeCorners === 'number' ? d.homeCorners : undefined,
    awayCorners: typeof d.awayCorners === 'number' ? d.awayCorners : undefined,
    homeCards: typeof d.homeCards === 'number' ? d.homeCards : undefined,
    awayCards: typeof d.awayCards === 'number' ? d.awayCards : undefined,
    redCard: typeof d.redCard === 'boolean' ? d.redCard : undefined,
    firstTeamToScore:
      d.firstTeamToScore === 'HOME' || d.firstTeamToScore === 'AWAY' || d.firstTeamToScore === 'NONE'
        ? d.firstTeamToScore
        : undefined,
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    published: Boolean(d.published),
    enteredBy: String(d.enteredBy || ''),
    updatedAtMs: updatedTs,
  };
};

const sortMatchResults = (items: MatchResult[]): MatchResult[] =>
  [...items].sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0) || b.date.localeCompare(a.date));

export async function fetchPublishedMatchResults(): Promise<MatchResult[]> {
  const path = 'matchResults';
  try {
    const q = query(
      collection(db, path),
      where('published', '==', true),
      limit(300)
    );
    const snap = await getDocs(q);
    return sortMatchResults(snap.docs.map(mapMatchResultDoc));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribePublishedMatchResults(
  onResults: (results: MatchResult[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'matchResults'),
    where('published', '==', true),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      onResults(sortMatchResults(snap.docs.map(mapMatchResultDoc)));
    },
    (error) => {
      if (onError) onError(error);
      else console.error('matchResults live sync error:', error);
    }
  );
}

export async function publishMatchResult(
  result: Omit<MatchResult, 'enteredBy' | 'updatedAtMs'>,
  adminUid: string,
  existsAlready: boolean
): Promise<MatchResult> {
  const safeId = sanitizeId(result.id);
  const path = `matchResults/${safeId}`;
  const payload: Record<string, any> = {
    matchName: sanitizeStr(result.matchName, 100),
    homeTeam: sanitizeStr(result.homeTeam, 60),
    awayTeam: sanitizeStr(result.awayTeam, 60),
    date: sanitizeStr(result.date, 10),
    status: result.status === 'VOID' ? 'VOID' : 'FT',
    homeGoals: Math.max(0, Math.min(50, Math.floor(Number(result.homeGoals) || 0))),
    awayGoals: Math.max(0, Math.min(50, Math.floor(Number(result.awayGoals) || 0))),
    published: true,
    updatedAt: serverTimestamp(),
  };

  if (result.fixtureId) payload.fixtureId = sanitizeStr(result.fixtureId, 64);
  if (result.league) payload.league = sanitizeStr(result.league, 60);
  if (typeof result.htHomeGoals === 'number') payload.htHomeGoals = Math.max(0, Math.min(50, Math.floor(result.htHomeGoals)));
  if (typeof result.htAwayGoals === 'number') payload.htAwayGoals = Math.max(0, Math.min(50, Math.floor(result.htAwayGoals)));
  if (typeof result.homeCorners === 'number') payload.homeCorners = Math.max(0, Math.min(40, Math.floor(result.homeCorners)));
  if (typeof result.awayCorners === 'number') payload.awayCorners = Math.max(0, Math.min(40, Math.floor(result.awayCorners)));
  if (typeof result.homeCards === 'number') payload.homeCards = Math.max(0, Math.min(30, Math.floor(result.homeCards)));
  if (typeof result.awayCards === 'number') payload.awayCards = Math.max(0, Math.min(30, Math.floor(result.awayCards)));
  if (typeof result.redCard === 'boolean') payload.redCard = result.redCard;
  if (result.firstTeamToScore) payload.firstTeamToScore = result.firstTeamToScore;
  if (result.notes) payload.notes = sanitizeStr(result.notes, 300);

  const ref = doc(db, 'matchResults', safeId);
  let docExists = existsAlready;
  try {
    const existingSnap = await getDoc(ref);
    docExists = existingSnap.exists();
    if (docExists) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        id: safeId,
        enteredBy: sanitizeId(adminUid),
        createdAt: serverTimestamp(),
        ...payload,
      });
    }
    return { ...result, id: safeId, enteredBy: adminUid, published: true, updatedAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, docExists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMatchResult(matchId: string): Promise<void> {
  const safeId = sanitizeId(matchId);
  const path = `matchResults/${safeId}`;
  try {
    await deleteDoc(doc(db, 'matchResults', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
