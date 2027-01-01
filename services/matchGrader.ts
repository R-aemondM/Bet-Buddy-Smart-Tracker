import { BetType, Leg, LegStatus, Slip, SlipStatus, VersusBet, VersusBetStatus, calculateVersusStatus } from '../types';

export interface MatchResult {
  id: string;
  fixtureId?: string; // Exact official ID e.g. "fd_521942"
  matchName: string;
  homeTeam: string;
  awayTeam: string;
  league?: string;
  date: string; // YYYY-MM-DD
  status: 'FT' | 'VOID';
  homeGoals: number;
  awayGoals: number;
  htHomeGoals?: number;
  htAwayGoals?: number;
  homeCorners?: number;
  awayCorners?: number;
  homeCards?: number;
  awayCards?: number;
  redCard?: boolean;
  firstTeamToScore?: 'HOME' | 'AWAY' | 'NONE';
  notes?: string;
  published: boolean;
  enteredBy: string;
  updatedAtMs?: number;
}

export interface GradeOutcome {
  status: LegStatus;
  score: string;
  reason: string;
}

const TEAM_ALIASES: Record<string, string> = {
  mancity: 'manchestercity',
  manutd: 'manchesterunited',
  manunited: 'manchesterunited',
  spurs: 'tottenham',
  tottenhamhotspur: 'tottenham',
  wolves: 'wolverhampton',
  wolverhamptonwanderers: 'wolverhampton',
  barca: 'barcelona',
  psg: 'parissaintgermain',
  parissg: 'parissaintgermain',
  bayern: 'bayernmunchen',
  bayernmunich: 'bayernmunchen',
  inter: 'internazionale',
  intermilan: 'internazionale',
  acmilan: 'milan',
  atleti: 'atleticomadrid',
  atletico: 'atleticomadrid',
  dortmund: 'borussiadortmund',
  bvb: 'borussiadortmund',
  gladbach: 'borussiamonchengladbach',
  mgladbach: 'borussiamonchengladbach',
  leverkusen: 'bayerleverkusen',
  bayer04leverkusen: 'bayerleverkusen',
  nottmforest: 'nottinghamforest',
  nottingham: 'nottinghamforest',
  forest: 'nottinghamforest',
  brightonhovealbion: 'brighton',
  brightonhove: 'brighton',
  westhamunited: 'westham',
  newcastleunited: 'newcastle',
  sheffieldutd: 'sheffieldunited',
  sheffutd: 'sheffieldunited',
  crystalpalace: 'palace',
  leicestercity: 'leicester',
  ipswichtown: 'ipswich',
  sportingcp: 'sportinglisbon',
  asroma: 'roma',
  sslazio: 'lazio',
  sscnapoli: 'napoli',
  rbleipzig: 'leipzig',
  juve: 'juventus',
  ol: 'lyon',
  olympiquelyonnais: 'lyon',
  om: 'marseille',
  olympiquedemarseille: 'marseille',
  athletic: 'athleticbilbao',
  athleticclub: 'athleticbilbao',
  realbetisbalompie: 'realbetis',
  betis: 'realbetis',
  sociedad: 'realsociedad',
  celta: 'celtavigo',
  bremen: 'werderbremen',
  frankfurt: 'eintrachtfrankfurt',
  mainz: 'mainz05',
  monchengladbach: 'borussiamonchengladbach',
  manchesterutd: 'manchesterunited',
};

const stripAccents = (value: string): string =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const normalizeTeam = (name: string): string => {
  const cleaned = stripAccents(name)
    .toLowerCase()
    .replace(
      /\b(fc|afc|cf|sc|ac|as|ss|sv|bv|vfl|vfb|tsg|fsv|sl|cd|ud|rc|rcd|ssc|fk|sk|de|la|el|the)\b/g,
      ' '
    )
    .replace(/[^a-z0-9]/g, '')
    .trim();
  return TEAM_ALIASES[cleaned] || cleaned;
};

const normalizeSimple = (name: string): string =>
  stripAccents(name).toLowerCase().replace(/[^a-z0-9]/g, '').trim();

export const parseFixtureName = (matchName: string): { home: string; away: string } => {
  const parts = matchName.split(/\s+(?:vs\.?|v\.?|-|–|—)\s+/i);
  return {
    home: (parts[0] || '').trim(),
    away: (parts[1] || '').trim(),
  };
};

export const buildMatchResultId = (matchName: string, date: string): string => {
  const safeName = stripAccents(matchName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const safeDate = (date || '').replace(/[^0-9-]/g, '').slice(0, 12);
  return `${safeDate}_${safeName || 'match'}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
};

const teamsMatch = (rawA: string, rawB: string): boolean => {
  const a = normalizeTeam(rawA);
  const b = normalizeTeam(rawB);
  if (!a || !b) return false;
  if (a === b) return true;
  // Prevent Man City vs Man United or Real Madrid vs Real Sociedad false matches
  const distinctPairs: [string, string][] = [
    ['manchestercity', 'manchesterunited'],
    ['milan', 'internazionale'],
    ['realmadrid', 'realsociedad'],
    ['realmadrid', 'realbetis'],
    ['atleticomadrid', 'realmadrid'],
    ['astonvilla', 'westham'],
  ];
  for (const [x, y] of distinctPairs) {
    if ((a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x))) return false;
  }
  return (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b));
};

export const doesFixtureMatchResult = (
  fixtureName: string,
  fixtureDate: string,
  result: MatchResult
): boolean => {
  if (!fixtureName || !result.matchName) return false;

  // Date check: allow exact match or within +/- 2 days for timezone differences
  if (fixtureDate && result.date) {
    const t1 = Date.parse(fixtureDate);
    const t2 = Date.parse(result.date);
    if (!isNaN(t1) && !isNaN(t2) && Math.abs(t1 - t2) > 86400 * 1000 * 2) {
      return false;
    }
  }

  // Exact normalized string match
  if (normalizeSimple(fixtureName) === normalizeSimple(result.matchName)) {
    return true;
  }

  // Compare home vs away pair
  const parsed = parseFixtureName(fixtureName);
  const resHome = result.homeTeam || parseFixtureName(result.matchName).home;
  const resAway = result.awayTeam || parseFixtureName(result.matchName).away;

  if (!parsed.home || !parsed.away || !resHome || !resAway) {
    return false;
  }

  return teamsMatch(parsed.home, resHome) && teamsMatch(parsed.away, resAway);
};

const extractNumber = (text: string): number | null => {
  const m = text.match(/[-+]?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
};

const extractSelectionTeam = (sel: string): string =>
  sel
    .split(/\s+(?:by|over|under|win|to\s+win|or\s+draw|&|and|-)(?:\s+|$)|\s*\(/i)[0]
    .trim();

const isHomeSelection = (sel: string, homeTeam: string): boolean => {
  const s = sel.trim().toLowerCase();
  if (s === 'home' || s === '1' || s.startsWith('home ') || s.startsWith('home-') || s.startsWith('home(')) {
    return true;
  }
  const h = normalizeSimple(homeTeam);
  if (h.length >= 3 && normalizeSimple(sel).startsWith(h)) return true;
  const selTeam = extractSelectionTeam(sel);
  return Boolean(selTeam && teamsMatch(selTeam, homeTeam));
};

const isAwaySelection = (sel: string, awayTeam: string): boolean => {
  const s = sel.trim().toLowerCase();
  if (s === 'away' || s === '2' || s.startsWith('away ') || s.startsWith('away-') || s.startsWith('away(')) {
    return true;
  }
  const a = normalizeSimple(awayTeam);
  if (a.length >= 3 && normalizeSimple(sel).startsWith(a)) return true;
  const selTeam = extractSelectionTeam(sel);
  return Boolean(selTeam && teamsMatch(selTeam, awayTeam));
};

const isDrawSelection = (sel: string): boolean => {
  const s = sel.trim().toLowerCase();
  return s === 'draw' || s === 'x' || s === 'tie' || s === 'same' || s === 'equal' || s.startsWith('draw ') || s.startsWith('draw(');
};

export const formatScoreLabel = (result: MatchResult): string => {
  if (result.status === 'VOID') return 'VOID';
  const base = `${result.homeGoals}-${result.awayGoals} FT`;
  if (typeof result.htHomeGoals === 'number' && typeof result.htAwayGoals === 'number') {
    return `${base} (HT ${result.htHomeGoals}-${result.htAwayGoals})`;
  }
  return base;
};

/**
 * Pure deterministic, zero-AI grading engine.
 * Returns null if the market needs stats that weren't entered on the MatchResult
 * (so the leg safely stays PENDING for admin/manual settlement).
 */
export const gradeMarketSelection = (
  market: BetType,
  selection: string,
  result: MatchResult
): GradeOutcome | null => {
  const score = formatScoreLabel(result);

  if (result.status === 'VOID') {
    return {
      status: LegStatus.VOID,
      score: 'VOID',
      reason: result.notes || 'Match marked void/postponed by admin.',
    };
  }

  const h = result.homeGoals;
  const a = result.awayGoals;
  const totalGoals = h + a;
  const sel = selection.trim();
  const selLower = sel.toLowerCase();
  const homeName = result.homeTeam;
  const awayName = result.awayTeam;

  const hasHT = typeof result.htHomeGoals === 'number' && typeof result.htAwayGoals === 'number';
  const htH = result.htHomeGoals ?? 0;
  const htA = result.htAwayGoals ?? 0;
  const shH = h - htH;
  const shA = a - htA;

  const hasCorners = typeof result.homeCorners === 'number' && typeof result.awayCorners === 'number';
  const hc = result.homeCorners ?? 0;
  const ac = result.awayCorners ?? 0;
  const totalCorners = hc + ac;

  const hasCards = typeof result.homeCards === 'number' && typeof result.awayCards === 'number';
  const hCards = result.homeCards ?? 0;
  const aCards = result.awayCards ?? 0;
  const totalCards = hCards + aCards;

  const outcome = (won: boolean, reason: string): GradeOutcome => ({
    status: won ? LegStatus.WON : LegStatus.LOST,
    score,
    reason,
  });

  switch (market) {
    case BetType.MATCH_WINNER: {
      if (isHomeSelection(sel, homeName)) return outcome(h > a, `Final score ${h}-${a}.`);
      if (isAwaySelection(sel, awayName)) return outcome(a > h, `Final score ${h}-${a}.`);
      if (isDrawSelection(sel)) return outcome(h === a, `Final score ${h}-${a}.`);
      return null;
    }

    case BetType.DOUBLE_CHANCE: {
      if (selLower.includes('1x') || (selLower.includes('home') && selLower.includes('draw'))) {
        return outcome(h >= a, `Final score ${h}-${a}.`);
      }
      if (selLower.includes('x2') || (selLower.includes('draw') && selLower.includes('away'))) {
        return outcome(a >= h, `Final score ${h}-${a}.`);
      }
      if (selLower.includes('12') || (selLower.includes('home') && selLower.includes('away'))) {
        return outcome(h !== a, `Final score ${h}-${a}.`);
      }
      return null;
    }

    case BetType.DRAW_NO_BET: {
      if (h === a) return { status: LegStatus.VOID, score, reason: `Draw (${h}-${a}) — Draw No Bet refunded.` };
      if (isHomeSelection(sel, homeName)) return outcome(h > a, `Final score ${h}-${a}.`);
      if (isAwaySelection(sel, awayName)) return outcome(a > h, `Final score ${h}-${a}.`);
      return null;
    }

    case BetType.BTTS: {
      const bothScored = h > 0 && a > 0;
      if (selLower === 'yes' || selLower.startsWith('yes')) return outcome(bothScored, `Final score ${h}-${a}.`);
      if (selLower === 'no' || selLower.startsWith('no')) return outcome(!bothScored, `Final score ${h}-${a}.`);
      return null;
    }

    case BetType.OVER_UNDER: {
      const line = extractNumber(sel);
      if (line === null) return null;
      if (selLower.includes('over')) {
        if (totalGoals === line) return { status: LegStatus.VOID, score, reason: `Exact ${totalGoals} goals on line ${line} (push).` };
        return outcome(totalGoals > line, `${totalGoals} total goals (${h}-${a}).`);
      }
      if (selLower.includes('under')) {
        if (totalGoals === line) return { status: LegStatus.VOID, score, reason: `Exact ${totalGoals} goals on line ${line} (push).` };
        return outcome(totalGoals < line, `${totalGoals} total goals (${h}-${a}).`);
      }
      return null;
    }

    case BetType.TEAM_TOTAL: {
      const line = extractNumber(sel);
      if (line === null) return null;
      const isHome = isHomeSelection(sel, homeName);
      const isAway = isAwaySelection(sel, awayName);
      if (!isHome && !isAway) return null;
      const goals = isHome ? h : a;
      if (selLower.includes('over')) {
        if (goals === line) return { status: LegStatus.VOID, score, reason: `${goals} goals on line ${line} (push).` };
        return outcome(goals > line, `${isHome ? homeName : awayName} scored ${goals}.`);
      }
      if (selLower.includes('under')) {
        if (goals === line) return { status: LegStatus.VOID, score, reason: `${goals} goals on line ${line} (push).` };
        return outcome(goals < line, `${isHome ? homeName : awayName} scored ${goals}.`);
      }
      return null;
    }

    case BetType.HANDICAP: {
      const line = extractNumber(sel);
      if (line === null) return null;
      if (isHomeSelection(sel, homeName)) {
        const adj = h + line - a;
        if (adj === 0) return { status: LegStatus.VOID, score, reason: `Adjusted score level (${h}${line >= 0 ? `+${line}` : line} vs ${a}).` };
        return outcome(adj > 0, `Final ${h}-${a} with handicap ${line >= 0 ? `+${line}` : line}.`);
      }
      if (isAwaySelection(sel, awayName)) {
        const adj = a + line - h;
        if (adj === 0) return { status: LegStatus.VOID, score, reason: `Adjusted score level (${a}${line >= 0 ? `+${line}` : line} vs ${h}).` };
        return outcome(adj > 0, `Final ${h}-${a} with handicap ${line >= 0 ? `+${line}` : line}.`);
      }
      return null;
    }

    case BetType.ODD_EVEN: {
      const isOdd = totalGoals % 2 === 1;
      if (selLower.includes('odd')) return outcome(isOdd, `${totalGoals} total goals.`);
      if (selLower.includes('even')) return outcome(!isOdd, `${totalGoals} total goals.`);
      return null;
    }

    case BetType.EXACT_GOALS: {
      if (selLower.includes('6+')) return outcome(totalGoals >= 6, `${totalGoals} total goals.`);
      const n = extractNumber(sel);
      if (n === null) return null;
      return outcome(totalGoals === n, `${totalGoals} total goals.`);
    }

    case BetType.GOAL_RANGE: {
      const plusMatch = selLower.match(/(\d+)\+/);
      if (plusMatch) {
        return outcome(totalGoals >= parseInt(plusMatch[1], 10), `${totalGoals} total goals.`);
      }
      const rangeMatch = selLower.match(/(\d+)\s*-\s*(\d+)/);
      if (rangeMatch) {
        const min = parseInt(rangeMatch[1], 10);
        const max = parseInt(rangeMatch[2], 10);
        return outcome(totalGoals >= min && totalGoals <= max, `${totalGoals} total goals.`);
      }
      return null;
    }

    case BetType.WINNING_MARGIN: {
      if (isDrawSelection(sel)) return outcome(h === a, `Final score ${h}-${a}.`);
      const margin = h - a;
      if (isHomeSelection(sel, homeName)) {
        if (selLower.includes('3+')) return outcome(margin >= 3, `Final score ${h}-${a}.`);
        const n = extractNumber(sel);
        if (n !== null) return outcome(margin === n, `Final score ${h}-${a}.`);
      }
      if (isAwaySelection(sel, awayName)) {
        const awayMargin = a - h;
        if (selLower.includes('3+')) return outcome(awayMargin >= 3, `Final score ${h}-${a}.`);
        const n = extractNumber(sel);
        if (n !== null) return outcome(awayMargin === n, `Final score ${h}-${a}.`);
      }
      return null;
    }

    case BetType.MATCH_RESULT_AND_BTTS: {
      const bothScored = h > 0 && a > 0;
      const wantsYes = selLower.includes('yes');
      const wantsNo = selLower.includes('no');
      if (!wantsYes && !wantsNo) return null;
      const bttsOk = wantsYes ? bothScored : !bothScored;
      let resultOk = false;
      if (isHomeSelection(sel, homeName)) resultOk = h > a;
      else if (isAwaySelection(sel, awayName)) resultOk = a > h;
      else if (isDrawSelection(sel)) resultOk = h === a;
      else return null;
      return outcome(resultOk && bttsOk, `Final score ${h}-${a}.`);
    }

    case BetType.FIRST_TEAM_TO_SCORE: {
      if (totalGoals === 0) {
        const won = selLower.includes('no goal') || selLower.includes('none');
        return outcome(won, `Final score 0-0 (no goal).`);
      }
      if (!result.firstTeamToScore) return null;
      if (selLower.includes('no goal') || selLower.includes('none')) {
        return outcome(result.firstTeamToScore === 'NONE', `First goal: ${result.firstTeamToScore}.`);
      }
      if (isHomeSelection(sel, homeName)) return outcome(result.firstTeamToScore === 'HOME', `First goal: ${result.firstTeamToScore}.`);
      if (isAwaySelection(sel, awayName)) return outcome(result.firstTeamToScore === 'AWAY', `First goal: ${result.firstTeamToScore}.`);
      return null;
    }

    case BetType.HALF_TIME_WINNER: {
      if (!hasHT) return null;
      if (isHomeSelection(sel, homeName)) return outcome(htH > htA, `Half-time score ${htH}-${htA}.`);
      if (isAwaySelection(sel, awayName)) return outcome(htA > htH, `Half-time score ${htH}-${htA}.`);
      if (isDrawSelection(sel)) return outcome(htH === htA, `Half-time score ${htH}-${htA}.`);
      return null;
    }

    case BetType.HALF_TIME_DOUBLE_CHANCE: {
      if (!hasHT) return null;
      if (selLower.includes('1x')) return outcome(htH >= htA, `HT ${htH}-${htA}.`);
      if (selLower.includes('x2')) return outcome(htA >= htH, `HT ${htH}-${htA}.`);
      if (selLower.includes('12')) return outcome(htH !== htA, `HT ${htH}-${htA}.`);
      return null;
    }

    case BetType.HALF_TIME_BTTS: {
      if (!hasHT) return null;
      const htBoth = htH > 0 && htA > 0;
      return outcome(selLower.includes('yes') ? htBoth : !htBoth, `HT ${htH}-${htA}.`);
    }

    case BetType.HALVES_BTTS: {
      if (!hasHT) return null;
      const parts = selLower.split('/');
      if (parts.length !== 2) return null;
      const want1 = parts[0].trim() === 'yes';
      const want2 = parts[1].trim() === 'yes';
      const hit1 = htH > 0 && htA > 0;
      const hit2 = shH > 0 && shA > 0;
      return outcome(hit1 === want1 && hit2 === want2, `HT ${htH}-${htA}, 2H ${shH}-${shA}.`);
    }

    case BetType.WIN_EITHER_HALF: {
      if (!hasHT) return null;
      const isHome = isHomeSelection(sel, homeName);
      const isAway = isAwaySelection(sel, awayName);
      if (!isHome && !isAway) return null;
      const won1 = isHome ? htH > htA : htA > htH;
      const won2 = isHome ? shH > shA : shA > shH;
      if (selLower.includes('yes/yes')) return outcome(won1 && won2, `HT ${htH}-${htA}, 2H ${shH}-${shA}.`);
      if (selLower.includes('yes/no')) return outcome(won1 && !won2, `HT ${htH}-${htA}, 2H ${shH}-${shA}.`);
      if (selLower.includes('no/yes')) return outcome(!won1 && won2, `HT ${htH}-${htA}, 2H ${shH}-${shA}.`);
      if (selLower.includes('no/no')) return outcome(!won1 && !won2, `HT ${htH}-${htA}, 2H ${shH}-${shA}.`);
      return outcome(won1 || won2, `HT ${htH}-${htA}, 2H ${shH}-${shA}.`);
    }

    case BetType.TOTAL_CORNERS: {
      if (!hasCorners) return null;
      const line = extractNumber(sel);
      if (line === null) return null;
      if (selLower.includes('over')) {
        if (totalCorners === line) return { status: LegStatus.VOID, score, reason: `${totalCorners} corners on line ${line} (push).` };
        return outcome(totalCorners > line, `Corners: ${hc}-${ac} (${totalCorners} total).`);
      }
      if (selLower.includes('under')) {
        if (totalCorners === line) return { status: LegStatus.VOID, score, reason: `${totalCorners} corners on line ${line} (push).` };
        return outcome(totalCorners < line, `Corners: ${hc}-${ac} (${totalCorners} total).`);
      }
      return null;
    }

    case BetType.CORNER_1X2: {
      if (!hasCorners) return null;
      if (isHomeSelection(sel, homeName)) return outcome(hc > ac, `Corners: ${hc}-${ac}.`);
      if (isAwaySelection(sel, awayName)) return outcome(ac > hc, `Corners: ${hc}-${ac}.`);
      if (isDrawSelection(sel)) return outcome(hc === ac, `Corners: ${hc}-${ac}.`);
      return null;
    }

    case BetType.CORNER_HANDICAP: {
      if (!hasCorners) return null;
      const line = extractNumber(sel);
      if (line === null) return null;
      if (isHomeSelection(sel, homeName)) {
        const adj = hc + line - ac;
        if (adj === 0) return { status: LegStatus.VOID, score, reason: `Corners level after handicap.` };
        return outcome(adj > 0, `Corners: ${hc}-${ac} (handicap ${line}).`);
      }
      if (isAwaySelection(sel, awayName)) {
        const adj = ac + line - hc;
        if (adj === 0) return { status: LegStatus.VOID, score, reason: `Corners level after handicap.` };
        return outcome(adj > 0, `Corners: ${hc}-${ac} (handicap ${line}).`);
      }
      return null;
    }

    case BetType.BOOKINGS: {
      // Handle legacy imported "Red Card" bets mistakenly tagged as BOOKINGS with Yes/No selection
      if (extractNumber(sel) === null && (selLower.startsWith('yes') || selLower.startsWith('no'))) {
        if (typeof result.redCard !== 'boolean') return null;
        if (selLower.startsWith('yes')) return outcome(result.redCard, result.redCard ? 'Red card shown.' : 'No red card.');
        return outcome(!result.redCard, result.redCard ? 'Red card shown.' : 'No red card.');
      }
      if (!hasCards) return null;
      const line = extractNumber(sel);
      if (line === null) return null;
      if (selLower.includes('over')) {
        if (totalCards === line) return { status: LegStatus.VOID, score, reason: `${totalCards} cards on line ${line} (push).` };
        return outcome(totalCards > line, `Cards: ${hCards}-${aCards} (${totalCards} total).`);
      }
      if (selLower.includes('under')) {
        if (totalCards === line) return { status: LegStatus.VOID, score, reason: `${totalCards} cards on line ${line} (push).` };
        return outcome(totalCards < line, `Cards: ${hCards}-${aCards} (${totalCards} total).`);
      }
      return null;
    }

    case BetType.BOOKINGS_1X2: {
      if (!hasCards) return null;
      if (isHomeSelection(sel, homeName)) return outcome(hCards > aCards, `Cards: ${hCards}-${aCards}.`);
      if (isAwaySelection(sel, awayName)) return outcome(aCards > hCards, `Cards: ${hCards}-${aCards}.`);
      if (isDrawSelection(sel)) return outcome(hCards === aCards, `Cards: ${hCards}-${aCards}.`);
      return null;
    }

    case BetType.SENDING_OFF: {
      if (typeof result.redCard !== 'boolean') return null;
      if (selLower.startsWith('yes')) return outcome(result.redCard, result.redCard ? 'Red card shown.' : 'No red card.');
      if (selLower.startsWith('no')) return outcome(!result.redCard, result.redCard ? 'Red card shown.' : 'No red card.');
      return null;
    }

    default:
      // Markets like 10_MIN_1X2, 1UP/2UP/3UP, OUTRIGHT need manual settlement
      return null;
  }
};

export const calculateSlipStatusFromLegs = (legs: Leg[]): SlipStatus => {
  if (legs.some((l) => l.status === LegStatus.LOST)) return SlipStatus.LOST;
  if (legs.some((l) => l.status === LegStatus.PENDING)) return SlipStatus.PENDING;
  if (legs.every((l) => l.status === LegStatus.VOID)) return SlipStatus.VOID;
  return SlipStatus.WON;
};

export const findAllMatchingResults = (
  fixtureId: string | undefined,
  matchName: string,
  date: string,
  results: MatchResult[]
): MatchResult[] => {
  const matches = results.filter((r) => {
    if (!r.published) return false;
    if (fixtureId && (r.id === fixtureId || r.fixtureId === fixtureId)) {
      return true;
    }
    return doesFixtureMatchResult(matchName, date, r);
  });
  // Prefer most recently updated results first so admin updates win over older snapshots
  return matches.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
};

const gradeWithMatchingResults = (
  market: BetType,
  selection: string,
  matches: MatchResult[]
): { graded: GradeOutcome; source: MatchResult } | null => {
  if (matches.length === 0) return null;

  // First try each matching result directly (most recent first)
  for (const m of matches) {
    const graded = gradeMarketSelection(market, selection, m);
    if (graded) return { graded, source: m };
  }

  // If no single doc had all stats (e.g. API doc has goals while manual admin doc has cards/corners),
  // build a merged view taking the newest defined value for each stat field.
  if (matches.length > 1) {
    const base = matches[0];
    const merged: MatchResult = { ...base };
    for (const m of matches) {
      if (merged.htHomeGoals === undefined && typeof m.htHomeGoals === 'number') merged.htHomeGoals = m.htHomeGoals;
      if (merged.htAwayGoals === undefined && typeof m.htAwayGoals === 'number') merged.htAwayGoals = m.htAwayGoals;
      if (merged.homeCorners === undefined && typeof m.homeCorners === 'number') merged.homeCorners = m.homeCorners;
      if (merged.awayCorners === undefined && typeof m.awayCorners === 'number') merged.awayCorners = m.awayCorners;
      if (merged.homeCards === undefined && typeof m.homeCards === 'number') merged.homeCards = m.homeCards;
      if (merged.awayCards === undefined && typeof m.awayCards === 'number') merged.awayCards = m.awayCards;
      if (merged.redCard === undefined && typeof m.redCard === 'boolean') merged.redCard = m.redCard;
      if (!merged.firstTeamToScore && m.firstTeamToScore) merged.firstTeamToScore = m.firstTeamToScore;
    }
    const graded = gradeMarketSelection(market, selection, merged);
    if (graded) {
      const adminMatch = matches.find((m) => !m.id.startsWith('fd_'));
      return { graded, source: adminMatch || base };
    }
  }

  return null;
};

export const applyMatchResultsToSlips = (
  slips: Slip[],
  results: MatchResult[]
): { updatedSlips: Slip[]; changedIds: string[]; gradedLegCount: number } => {
  const changedIds: string[] = [];
  let gradedLegCount = 0;

  const updatedSlips = slips.map((slip) => {
    // Still grade remaining PENDING legs (e.g. Bookings/Cards) even if another leg in the slip already LOST
    if (!slip.legs.some((l) => l.status === LegStatus.PENDING)) return slip;

    let slipChanged = false;
    const newLegs = slip.legs.map((leg) => {
      if (leg.status !== LegStatus.PENDING) return leg;
      const matches = findAllMatchingResults(leg.fixtureId, leg.matchName, leg.date, results);
      const outcome = gradeWithMatchingResults(leg.type, leg.selection, matches);
      if (!outcome) return leg;

      const { graded, source } = outcome;
      slipChanged = true;
      gradedLegCount += 1;
      const sourceLabel = source.id.startsWith('fd_') ? 'Official API' : 'Admin result';
      return {
        ...leg,
        status: graded.status,
        resultScore: graded.score,
        notes: `${graded.reason} (${sourceLabel})`,
      };
    });

    if (!slipChanged) return slip;
    changedIds.push(slip.id);
    return {
      ...slip,
      legs: newLegs,
      status: calculateSlipStatusFromLegs(newLegs),
    };
  });

  return { updatedSlips, changedIds, gradedLegCount };
};

export const applyMatchResultsToVersusBets = (
  bets: VersusBet[],
  results: MatchResult[]
): { updatedBets: VersusBet[]; changedIds: string[]; gradedSideCount: number } => {
  const changedIds: string[] = [];
  let gradedSideCount = 0;

  const updatedBets = bets.map((bet) => {
    if (bet.sideA.status !== LegStatus.PENDING && bet.sideB.status !== LegStatus.PENDING) return bet;
    const matches = findAllMatchingResults(bet.fixtureId, bet.matchName, bet.date, results);
    if (matches.length === 0) return bet;

    let sideA = bet.sideA;
    let sideB = bet.sideB;
    let changed = false;

    if (sideA.status === LegStatus.PENDING) {
      const outcomeA = gradeWithMatchingResults(sideA.market, sideA.selection, matches);
      if (outcomeA) {
        const sourceLabel = outcomeA.source.id.startsWith('fd_') ? 'Official API' : 'Admin result';
        sideA = {
          ...sideA,
          status: outcomeA.graded.status,
          resultScore: outcomeA.graded.score,
          notes: `${outcomeA.graded.reason} (${sourceLabel})`,
        };
        changed = true;
        gradedSideCount += 1;
      }
    }
    if (sideB.status === LegStatus.PENDING) {
      const outcomeB = gradeWithMatchingResults(sideB.market, sideB.selection, matches);
      if (outcomeB) {
        const sourceLabel = outcomeB.source.id.startsWith('fd_') ? 'Official API' : 'Admin result';
        sideB = {
          ...sideB,
          status: outcomeB.graded.status,
          resultScore: outcomeB.graded.score,
          notes: `${outcomeB.graded.reason} (${sourceLabel})`,
        };
        changed = true;
        gradedSideCount += 1;
      }
    }

    if (!changed) return bet;
    const nextStatus = calculateVersusStatus(sideA.status, sideB.status);
    changedIds.push(bet.id);
    return {
      ...bet,
      sideA,
      sideB,
      status: nextStatus,
      settledAt: nextStatus !== VersusBetStatus.PENDING ? Date.now() : undefined,
    };
  });

  return { updatedBets, changedIds, gradedSideCount };
};
