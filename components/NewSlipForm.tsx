
import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Save, ClipboardPaste, X, Trophy, Calendar, Link2, AlertCircle } from 'lucide-react';
import { BetType, Leg, LegStatus, Slip, SlipStatus, Currency, CURRENCY_SYMBOLS } from '../types';
import { FixturePickerModal } from './FixturePickerModal';
import { PreloadedFixture } from '../services/scoresApiService';

interface NewSlipFormProps {
  initialData?: Slip;
  onSave: (slip: Slip) => void;
  onCancel: () => void;
  currency: Currency;
  availableFolders: string[];
  availableLeagues: string[];
}

const generateId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
};

export const NewSlipForm: React.FC<NewSlipFormProps> = ({ initialData, onSave, onCancel, currency, availableFolders, availableLeagues }) => {
  const [stake, setStake] = useState<string>(() => {
    if (initialData) return initialData.stake.toString();
    const saved = localStorage.getItem('smartbet_draft_stake');
    return saved || '10';
  });
  
  const [totalOdds, setTotalOdds] = useState<string>(() => {
    if (initialData) return initialData.odds.toString();
    const saved = localStorage.getItem('smartbet_draft_odds');
    return saved || '1.00';
  });

  const [folder, setFolder] = useState<string>(() => {
    if (initialData) return initialData.folder || '';
    return '';
  });

  const [legs, setLegs] = useState<Leg[]>(() => {
    if (initialData) return initialData.legs;
    const saved = localStorage.getItem('smartbet_draft_legs');
    if (saved) return JSON.parse(saved);
    return [{
      id: generateId(),
      matchName: '',
      league: '',
      date: new Date().toISOString().split('T')[0],
      type: BetType.MATCH_WINNER,
      selection: 'Home',
      status: LegStatus.PENDING,
    }];
  });

  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [pickerLegId, setPickerLegId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const symbol = CURRENCY_SYMBOLS[currency];
  const isEditing = !!initialData;

  useEffect(() => {
    if (!isEditing) {
      localStorage.setItem('smartbet_draft_stake', stake);
      localStorage.setItem('smartbet_draft_odds', totalOdds);
      localStorage.setItem('smartbet_draft_legs', JSON.stringify(legs));
    }
  }, [stake, totalOdds, legs, isEditing]);

  const clearDraft = () => {
    localStorage.removeItem('smartbet_draft_stake');
    localStorage.removeItem('smartbet_draft_odds');
    localStorage.removeItem('smartbet_draft_legs');
  };

  const addMatchLeg = () => {
    setLegs([
      ...legs,
      {
        id: generateId(),
        matchName: '',
        league: '',
        date: new Date().toISOString().split('T')[0],
        type: BetType.MATCH_WINNER,
        selection: 'Home',
        status: LegStatus.PENDING,
      }
    ]);
  };

  const addOutrightLeg = () => {
    setLegs([
      ...legs,
      {
        id: generateId(),
        matchName: '',
        league: '',
        date: new Date().toISOString().split('T')[0],
        type: BetType.OUTRIGHT,
        selection: 'Winner',
        status: LegStatus.PENDING,
      }
    ]);
  };

  const addLeg = addMatchLeg;

  const removeLeg = (id: string) => {
    if (legs.length > 1) {
      setLegs(legs.filter(l => l.id !== id));
    }
  };

  const handleSelectFixture = (fixture: PreloadedFixture) => {
    if (!pickerLegId) return;
    setLegs((prev) =>
      prev.map((l) =>
        l.id === pickerLegId
          ? {
              ...l,
              fixtureId: fixture.id,
              matchName: fixture.matchName,
              league: fixture.league || l.league || '',
              date: fixture.date,
            }
          : l
      )
    );
    setPickerLegId(null);
  };

  const updateLeg = (id: string, field: keyof Leg, value: any) => {
    setLegs(legs.map(l => {
      if (l.id === id) {
        const updated = { ...l, [field]: value };
        if (field === 'matchName' && l.fixtureId) {
          updated.fixtureId = undefined;
        }
        if (field === 'type') {
           if (value === BetType.MATCH_WINNER) updated.selection = 'Home';
           if (value === BetType.FIRST_TEAM_TO_SCORE) updated.selection = 'Home';
           if (value === BetType.HALF_TIME_WINNER) updated.selection = 'Home';
           if (value === BetType.HALF_TIME_1ST_CORNER) updated.selection = 'Home';
           if (value === BetType.BTTS) updated.selection = 'Yes';
           if (value === BetType.SENDING_OFF) updated.selection = 'Yes';
           if (value === BetType.OVER_UNDER) updated.selection = 'Over 2.5';
           if (value === BetType.DOUBLE_CHANCE) updated.selection = '1X';
           if (value === BetType.DRAW_NO_BET) updated.selection = 'Home';
           if (value === BetType.WIN_EITHER_HALF) updated.selection = 'Home - Yes/No';
           if (value === BetType.HANDICAP) updated.selection = 'Home (-0.5)';
           if (value === BetType.CORNER_HANDICAP) updated.selection = 'Home (-0.5)';
           if (value === BetType.TOTAL_CORNERS) updated.selection = 'Over 9.5';
           if (value === BetType.CORNER_1X2) updated.selection = 'Home';
           if (value === BetType.WINNING_MARGIN) updated.selection = 'Home By 1';
           if (value === BetType.HALVES_BTTS) updated.selection = 'No/No';
           if (value === BetType.TEAM_TOTAL) updated.selection = 'Home Over 0.5';
           if (value === BetType.TEN_MINS_1X2) updated.selection = 'Home (1-10\')';
           if (value === BetType.MATCH_RESULT_AND_BTTS) updated.selection = 'Home & Yes';
           if (value === BetType.ODD_EVEN) updated.selection = 'Odd';
           if (value === BetType.BOOKINGS) updated.selection = 'Over 3.5';
           if (value === BetType.BOOKINGS_1X2) updated.selection = 'Home';
           if (value === BetType.EXACT_GOALS) updated.selection = '2 Goals';
           if (value === BetType.GOAL_RANGE) updated.selection = '2-3 Goals';
           if (value === BetType.ONE_UP || value === BetType.TWO_UP || value === BetType.THREE_UP) updated.selection = 'Home';
           if (value === BetType.OUTRIGHT) updated.selection = 'Winner';
           if (value === BetType.CUSTOM) {
             updated.selection = '';
             updated.customMarket = updated.customMarket || '';
           }
        }
        return updated;
      }
      return l;
    }));
  };

  const parseTeams = (matchName: string) => {
    const parts = matchName.split(/\s+v\s+|\s+vs\.?\s+|\s+-\s+|\s+–\s+/i);
    return {
      home: parts[0]?.trim() || 'Home',
      away: parts[1]?.trim() || 'Away'
    };
  };

  const handleNumericChange = (value: string, setter: (v: string) => void) => {
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setter(value);
    }
  };

  const handleImport = () => {
    if (!importText.trim()) return;

    try {
      const lines = importText.split('\n').map(l => l.trim()).filter(l => l !== '');
      const newLegs: Leg[] = [];
      let calculatedOdds = 1;
      let i = 0;

      while (i < lines.length) {
        const selectionRaw = lines[i];
        const oddsRaw = lines[i+1];
        const marketRaw = lines[i+2];
        const matchRaw = lines[i+3];

        if (!selectionRaw || !oddsRaw || !marketRaw || !matchRaw) {
          i++; 
          continue;
        }

        const oddsVal = parseFloat(oddsRaw.replace(/[^0-9.]/g, ''));
        if (isNaN(oddsVal)) { i++; continue; }

        // Find the start of the next block dynamically
        let nextI = lines.length;
        for (let k = i + 4; k < lines.length - 3; k++) {
          const possibleOdds = parseFloat(lines[k+1].replace(/[^0-9.]/g, ''));
          const possibleMatch = lines[k+3];
          const hasSeparator = possibleMatch && /\s+v\s+|\s+vs\.?\s+|\s+-\s+|\s+–\s+/i.test(possibleMatch);
          if (!isNaN(possibleOdds) && hasSeparator) {
            nextI = k;
            break;
          }
        }

        let dateRaw = new Date().toISOString().split('T')[0];
        // Scan metadata lines between the current match raw and the start of the next block for dates
        for (let k = i + 4; k < nextI; k++) {
          const metaLine = lines[k];
          if (!metaLine) continue;
          const lowerDT = metaLine.toLowerCase();
          if (lowerDT.includes('today')) {
            dateRaw = new Date().toISOString().split('T')[0];
          } else if (lowerDT.includes('tomorrow')) {
            const d = new Date(); d.setDate(d.getDate() + 1); dateRaw = d.toISOString().split('T')[0];
          } else {
            const match = metaLine.match(/(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i);
            if (match) {
              const d = new Date(`${match[1]} ${match[2]} ${new Date().getFullYear()}`);
              if (!isNaN(d.getTime())) dateRaw = d.toISOString().split('T')[0];
            }
          }
        }

        calculatedOdds *= oddsVal;
        
        // Smart Selection Cleaning
        let selection = selectionRaw.trim();
        const overUnderMatch = selection.match(/(Over|Under)\s*\(?(\d+\.?\d*)\)?/i);
        if (overUnderMatch) {
          selection = `${overUnderMatch[1].charAt(0).toUpperCase() + overUnderMatch[1].slice(1).toLowerCase()} ${overUnderMatch[2]}`;
        } else {
          selection = selection.split(' (')[0].trim(); // Remove suffix comments
        }

        const mUpper = marketRaw.toUpperCase();
        const selUpper = selection.toUpperCase().trim();
        const { home, away } = parseTeams(matchRaw);
        let type = BetType.MATCH_WINNER;

        if (mUpper.includes('FIRST TEAM TO SCORE') || mUpper.includes('FIRST TO SCORE')) {
          type = BetType.FIRST_TEAM_TO_SCORE;
        } else if (mUpper.includes('BOTH TEAMS TO SCORE') || mUpper.includes('BTTS') || mUpper.includes('GG/NG')) {
          type = BetType.BTTS;
        } else if (
          mUpper.includes('ODD/EVEN') ||
          mUpper.includes('ODD / EVEN') ||
          mUpper.includes('ODD-EVEN') ||
          mUpper.includes('ODD OR EVEN') ||
          (mUpper.includes('ODD') && mUpper.includes('EVEN')) ||
          selUpper === 'ODD' ||
          selUpper === 'EVEN'
        ) {
          type = BetType.ODD_EVEN;
          if (selUpper.includes('EVEN')) selection = 'Even';
          else if (selUpper.includes('ODD')) selection = 'Odd';
        } else if (mUpper.includes('RED CARD') || mUpper.includes('SENDING OFF')) {
          type = BetType.SENDING_OFF;
        } else if (mUpper.includes('TOTAL') || mUpper.includes('OVER/UNDER') || mUpper.includes('GOALS')) {
          if (mUpper.includes('BOOKING') || mUpper.includes('CARD')) type = BetType.BOOKINGS;
          else if (mUpper.includes('CORNER')) type = BetType.TOTAL_CORNERS;
          else if (mUpper.includes(home.toUpperCase()) || mUpper.includes(away.toUpperCase())) {
            type = BetType.TEAM_TOTAL;
            const chosenTeam = mUpper.includes(home.toUpperCase()) ? 'Home' : 'Away';
            const cleanSel = selection.replace(/^(Over|Under)\s+/i, '');
            selection = `${chosenTeam} ${cleanSel.includes('Over') || cleanSel.includes('Under') ? cleanSel : 'Over ' + cleanSel}`;
          } else {
            type = BetType.OVER_UNDER;
          }
        } else if (mUpper.includes('BOOKING') || mUpper.includes('CARD')) {
          if (mUpper.includes('1X2') || mUpper.includes('RESULT')) type = BetType.BOOKINGS_1X2;
          else type = BetType.BOOKINGS;
        } else if (mUpper.includes('CORNER')) {
          if (mUpper.includes('1X2') || mUpper.includes('RESULT')) type = BetType.CORNER_1X2;
          else if (mUpper.includes('HANDICAP')) type = BetType.CORNER_HANDICAP;
          else type = BetType.TOTAL_CORNERS;
        } else if (mUpper.includes('DOUBLE CHANCE')) type = BetType.DOUBLE_CHANCE;
        else if (mUpper.includes('DRAW NO BET') || mUpper.includes('DNB')) type = BetType.DRAW_NO_BET;
        else if (mUpper.includes('EXACT GOAL') || mUpper.includes('NUMBER OF GOALS')) type = BetType.EXACT_GOALS;
        else if (mUpper.includes('GOAL RANGE') || mUpper.includes('GOALS RANGE') || mUpper.includes('GOAL INTERVAL')) type = BetType.GOAL_RANGE;
        else if (mUpper.includes('OUTRIGHT') || mUpper.includes('FUTURES') || mUpper.includes('TOURNAMENT') || mUpper.includes('CHAMPION')) type = BetType.OUTRIGHT;

        // Selection Matching for Team Names
        if ([BetType.MATCH_WINNER, BetType.DRAW_NO_BET, BetType.CORNER_1X2, BetType.BOOKINGS_1X2, BetType.FIRST_TEAM_TO_SCORE].includes(type)) {
          const cleanSel = selection.toLowerCase().trim();
          const cleanHome = home.toLowerCase().trim();
          const cleanAway = away.toLowerCase().trim();
          
          if (cleanSel === cleanHome || cleanSel.includes(cleanHome) || cleanHome.includes(cleanSel)) selection = 'Home';
          else if (cleanSel === cleanAway || cleanSel.includes(cleanAway) || cleanAway.includes(cleanSel)) selection = 'Away';
          else if (cleanSel.includes('draw') || cleanSel === 'x') selection = 'Draw';
          else if (cleanSel.includes('none') || cleanSel.includes('no goal') || cleanSel.includes('no score') || cleanSel.includes('neither')) selection = 'No Goal';
        }

        newLegs.push({ id: generateId(), matchName: matchRaw, date: dateRaw, type, selection, status: LegStatus.PENDING });
        i = nextI;
      }

      if (newLegs.length > 0) {
        setLegs(newLegs);
        setTotalOdds(calculatedOdds.toFixed(2));
        setShowImport(false);
        setImportText('');
        setFormError(null);
      } else {
        setFormError("Couldn't find valid bet selections in the pasted text.");
      }
    } catch (e) {
      setFormError('Error parsing bet slip text.');
    }
  };

  const calculateSlipStatus = (legs: Leg[]): SlipStatus => {
    if (legs.some(l => l.status === LegStatus.LOST)) return SlipStatus.LOST;
    if (legs.some(l => l.status === LegStatus.PENDING)) return SlipStatus.PENDING;
    if (legs.every(l => l.status === LegStatus.VOID)) return SlipStatus.VOID;
    return SlipStatus.WON;
  };

  const handleSave = () => {
    setFormError(null);
    if (legs.length === 0) {
      setFormError('Please add at least one match or outright selection.');
      return;
    }
    if (legs.some(l => !l.matchName.trim())) {
      setFormError('Please enter a match or tournament name for all selections.');
      return;
    }
    if (legs.some(l => l.type === BetType.CUSTOM && !l.selection.trim())) {
      setFormError('Please enter your custom pick for every custom bet.');
      return;
    }
    const numStake = parseFloat(stake) || 0;
    const numOdds = parseFloat(totalOdds) || 1;
    onSave({
      id: initialData ? initialData.id : generateId(),
      createdAt: initialData ? initialData.createdAt : Date.now(),
      legs: legs.map((l) => ({
        ...l,
        customMarket: l.type === BetType.CUSTOM ? (l.customMarket?.trim() || undefined) : undefined,
        odds: typeof l.odds === 'number' && l.odds >= 1 ? l.odds : undefined,
      })),
      stake: numStake,
      odds: numOdds,
      potentialReturn: numStake * numOdds,
      status: initialData ? calculateSlipStatus(legs) : SlipStatus.PENDING,
      folder: folder.trim() || undefined
    });
    clearDraft();
  };

  const legOddsList = legs.filter((l) => typeof l.odds === 'number' && l.odds >= 1);
  const computedTotalOdds =
    legOddsList.length > 0 ? legOddsList.reduce((acc, l) => acc * (l.odds || 1), 1) : null;

  const matchLegs = legs.filter(l => l.type !== BetType.OUTRIGHT);
  const outrightLegs = legs.filter(l => l.type === BetType.OUTRIGHT);

  return (
    <div className="bg-surface rounded-xl border border-borderBase overflow-hidden relative transition-colors">
      {/* Header */}
      <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-borderBase flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-textMain truncate">
            {isEditing ? 'Edit Bet Slip' : 'New Bet Slip'}
          </h2>
          <span className="text-xs text-textMuted font-mono tabular-nums whitespace-nowrap">
            · {legs.length} {legs.length === 1 ? 'leg' : 'legs'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowImport(true)}
          className="text-xs font-medium inline-flex items-center gap-1.5 bg-inputBg border border-borderBase hover:border-textMuted/50 text-textMain px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <ClipboardPaste size={13} /> Import
        </button>
      </div>

      {/* Inline Validation Error */}
      {formError && (
        <div className="mx-4 sm:mx-6 mt-4 px-3.5 py-2.5 rounded-lg border border-danger/30 bg-danger/10 text-danger text-xs sm:text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle size={15} className="shrink-0" />
            <span>{formError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFormError(null)}
            className="text-danger/80 hover:text-danger shrink-0"
            aria-label="Dismiss error"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Folder Row (lightweight, unboxed) */}
      <div className="px-4 py-3.5 sm:px-6 border-b border-borderBase flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
        <label className="text-xs font-medium text-textMuted whitespace-nowrap sm:w-28 shrink-0">
          Folder (optional)
        </label>
        <input
          type="text"
          list="folders-list"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          placeholder="e.g. Weekend Acca, EPL..."
          className="w-full sm:max-w-sm bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
        />
        <datalist id="folders-list">{availableFolders.map(f => <option key={f} value={f} />)}</datalist>
        <datalist id="leagues-list">{availableLeagues.map(l => <option key={l} value={l} />)}</datalist>
      </div>

      {/* Match Legs */}
      <div className="divide-y divide-borderBase">
        {matchLegs.map((leg, idx) => {
          const { home, away } = parseTeams(leg.matchName);
          return (
            <div key={leg.id} className="px-4 py-4 sm:px-6 sm:py-5 space-y-3.5">
              {/* Leg Header Bar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-textMain">
                    Leg {idx + 1}
                  </span>
                  {leg.fixtureId && (
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-success truncate"
                      title={`Linked official ID: ${leg.fixtureId}`}
                    >
                      <Link2 size={10} /> {leg.fixtureId}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPickerLegId(leg.id)}
                    className="text-xs font-medium text-primary hover:bg-primary/10 px-2.5 py-1 rounded-md inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <Calendar size={12} /> Pick fixture
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLeg(leg.id)}
                    disabled={legs.length === 1}
                    className="p-1.5 rounded-md text-textMuted hover:text-danger hover:bg-danger/10 transition-colors disabled:opacity-25 disabled:pointer-events-none"
                    title="Remove leg"
                    aria-label={`Remove leg ${idx + 1}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Row 1: Match, League, Date */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6 space-y-1">
                  <label className="text-xs font-medium text-textMuted">Match</label>
                  <input
                    type="text"
                    value={leg.matchName}
                    onChange={(e) => updateLeg(leg.id, 'matchName', e.target.value)}
                    placeholder="e.g. Man City vs Arsenal"
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label className="text-xs font-medium text-textMuted">League</label>
                  <input
                    type="text"
                    list="leagues-list"
                    value={leg.league || ''}
                    onChange={(e) => updateLeg(leg.id, 'league', e.target.value)}
                    placeholder="e.g. EPL"
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label className="text-xs font-medium text-textMuted">Date</label>
                  <input
                    type="date"
                    value={leg.date}
                    onChange={(e) => updateLeg(leg.id, 'date', e.target.value)}
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Row 2: Market, Selection, Odds */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5 space-y-1">
                  <label className="text-xs font-medium text-textMuted">Market</label>
                  <select
                    value={leg.type}
                    onChange={(e) => updateLeg(leg.id, 'type', e.target.value)}
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                  >
                      <optgroup label="Custom">
                        <option value={BetType.CUSTOM}>Custom Bet (Invent Your Own)</option>
                      </optgroup>
                      <optgroup label="Outrights">
                        <option value={BetType.OUTRIGHT}>Outrights</option>
                      </optgroup>
                      <optgroup label="Popular">
                        <option value={BetType.MATCH_WINNER}>1X2 (Full Time)</option>
                        <option value={BetType.FIRST_TEAM_TO_SCORE}>First Team To Score</option>
                        <option value={BetType.BTTS}>BTTS</option>
                        <option value={BetType.OVER_UNDER}>Over/Under Goals</option>
                      </optgroup>
                      <optgroup label="Goals">
                        <option value={BetType.TEAM_TOTAL}>Team Totals</option>
                        <option value={BetType.EXACT_GOALS}>Exact Goals</option>
                        <option value={BetType.GOAL_RANGE}>Goal Range</option>
                      </optgroup>
                      <optgroup label="Corners">
                        <option value={BetType.CORNER_1X2}>Corner 1X2</option>
                        <option value={BetType.CORNER_HANDICAP}>Corner Handicap</option>
                        <option value={BetType.TOTAL_CORNERS}>Total Corners (O/U)</option>
                      </optgroup>
                      <optgroup label="Cards & Events">
                        <option value={BetType.SENDING_OFF}>Sending Off (Red Card)</option>
                        <option value={BetType.BOOKINGS_1X2}>Bookings 1X2</option>
                        <option value={BetType.BOOKINGS}>Total Bookings (O/U)</option>
                      </optgroup>
                      <optgroup label="Early Payout">
                        <option value={BetType.ONE_UP}>1 Up Early Payout</option>
                        <option value={BetType.TWO_UP}>2 Up Early Payout</option>
                        <option value={BetType.THREE_UP}>3 Up Early Payout</option>
                      </optgroup>
                      <optgroup label="Halves">
                        <option value={BetType.HALF_TIME_WINNER}>1st Half - 1X2</option>
                        <option value={BetType.HALF_TIME_1ST_CORNER}>1st Half - 1st Corner</option>
                        <option value={BetType.WIN_EITHER_HALF}>Win Either Half</option>
                      </optgroup>
                      <optgroup label="Others">
                        <option value={BetType.ODD_EVEN}>Total Goals - Odd/Even</option>
                        <option value={BetType.MATCH_RESULT_AND_BTTS}>1X2 & Both Teams To Score</option>
                        <option value={BetType.TEN_MINS_1X2}>10 Minutes - 1X2 (1-10')</option>
                        <option value={BetType.HANDICAP}>Handicap (2-Way)</option>
                        <option value={BetType.DOUBLE_CHANCE}>Double Chance</option>
                        <option value={BetType.DRAW_NO_BET}>Draw No Bet</option>
                        <option value={BetType.WINNING_MARGIN}>Winning Margin</option>
                      </optgroup>
                  </select>
                </div>
                <div className="sm:col-span-5 space-y-1">
                  <label className="text-xs font-medium text-textMuted">Selection</label>
                    {leg.type === BetType.CUSTOM ? (
                      <input
                        type="text"
                        value={leg.selection}
                        maxLength={100}
                        onChange={(e) => updateLeg(leg.id, 'selection', e.target.value)}
                        placeholder="Invent your pick (e.g. Penalty awarded, Saka 2+ shots)..."
                        className="w-full bg-inputBg border border-borderBase rounded px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                      />
                    ) : leg.type === BetType.OUTRIGHT ? (
                      <div className="relative">
                        <input
                          type="text"
                          list={`outright-options-${leg.id}`}
                          value={leg.selection}
                          onChange={(e) => updateLeg(leg.id, 'selection', e.target.value)}
                          placeholder="e.g. Arsenal (Winner), Real Madrid, Top 4..."
                          className="w-full bg-inputBg border border-borderBase rounded px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                        />
                        <datalist id={`outright-options-${leg.id}`}>
                          {home && home !== 'Home' && <option value={`${home} (Winner)`} />}
                          {away && away !== 'Away' && <option value={`${away} (Winner)`} />}
                          <option value="Winner / Champion" />
                          <option value="Top 4 Finish" />
                          <option value="To Reach Final" />
                          <option value="To Qualify" />
                          <option value="Relegation" />
                        </datalist>
                      </div>
                    ) : (
                    <select value={leg.selection} onChange={(e) => updateLeg(leg.id, 'selection', e.target.value)} className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary">
                      {leg.type === BetType.MATCH_WINNER && (
                        <>
                          <option value="Home">Home Win (1)</option>
                          <option value="Draw">Draw (X)</option>
                          <option value="Away">Away Win (2)</option>
                        </>
                      )}
                      {leg.type === BetType.FIRST_TEAM_TO_SCORE && (
                        <>
                          <option value="Home">{home} (Home Team)</option>
                          <option value="Away">{away} (Away Team)</option>
                          <option value="No Goal">No Goal</option>
                        </>
                      )}
                      {leg.type === BetType.HALF_TIME_WINNER && (
                        <>
                          <option value="Home">1st Half Home Win (1)</option>
                          <option value="Draw">1st Half Draw (X)</option>
                          <option value="Away">1st Half Away Win (2)</option>
                        </>
                      )}
                      {leg.type === BetType.HALF_TIME_1ST_CORNER && (
                        <>
                          <option value="Home">{home} (1st Corner)</option>
                          <option value="Away">{away} (1st Corner)</option>
                          <option value="Neither">Neither / No Corners</option>
                        </>
                      )}
                      {([BetType.ONE_UP, BetType.TWO_UP, BetType.THREE_UP].includes(leg.type as BetType)) && (
                        <>
                          <option value="Home">{home} (Home)</option>
                          <option value="Away">{away} (Away)</option>
                        </>
                      )}
                      {leg.type === BetType.BTTS && (
                        <>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </>
                      )}
                      {leg.type === BetType.SENDING_OFF && (
                        <>
                          <option value="Yes">Yes (Red Card Shown)</option>
                          <option value="No">No (No Red Card)</option>
                        </>
                      )}
                      {leg.type === BetType.ODD_EVEN && (
                        <>
                          <option value="Odd">Odd</option>
                          <option value="Even">Even</option>
                        </>
                      )}
                      {leg.type === BetType.CORNER_1X2 && (
                        <>
                          <option value="Home">{home} (Most Corners)</option>
                          <option value="Draw">Draw (Same Corners)</option>
                          <option value="Away">{away} (Most Corners)</option>
                        </>
                      )}
                      {leg.type === BetType.BOOKINGS_1X2 && (
                        <>
                          <option value="Home">{home} (Most Cards)</option>
                          <option value="Draw">Draw (Same Cards)</option>
                          <option value="Away">{away} (Most Cards)</option>
                        </>
                      )}
                      {leg.type === BetType.BOOKINGS && (
                        <>
                          <optgroup label="Over Thresholds">
                            <option value="Over 1.5">Over 1.5</option>
                            <option value="Over 2.5">Over 2.5</option>
                            <option value="Over 3.5">Over 3.5</option>
                            <option value="Over 4.5">Over 4.5</option>
                            <option value="Over 5.5">Over 5.5</option>
                          </optgroup>
                          <optgroup label="Under Thresholds">
                            <option value="Under 1.5">Under 1.5</option>
                            <option value="Under 2.5">Under 2.5</option>
                            <option value="Under 3.5">Under 3.5</option>
                            <option value="Under 4.5">Under 4.5</option>
                            <option value="Under 5.5">Under 5.5</option>
                          </optgroup>
                        </>
                      )}
                      {leg.type === BetType.TOTAL_CORNERS && (
                        <>
                          <optgroup label="Over Thresholds">
                            <option value="Over 7.5">Over 7.5</option>
                            <option value="Over 8.5">Over 8.5</option>
                            <option value="Over 9.5">Over 9.5</option>
                            <option value="Over 10.5">Over 10.5</option>
                            <option value="Over 11.5">Over 11.5</option>
                          </optgroup>
                          <optgroup label="Under Thresholds">
                            <option value="Under 7.5">Under 7.5</option>
                            <option value="Under 8.5">Under 8.5</option>
                            <option value="Under 9.5">Under 9.5</option>
                            <option value="Under 10.5">Under 10.5</option>
                            <option value="Under 11.5">Under 11.5</option>
                          </optgroup>
                        </>
                      )}
                      {leg.type === BetType.MATCH_RESULT_AND_BTTS && (
                        <>
                          <optgroup label={home}>
                            <option value="Home & Yes">Home & Yes</option>
                            <option value="Home & No">Home & No</option>
                          </optgroup>
                          <optgroup label="Draw">
                            <option value="Draw & Yes">Draw & Yes</option>
                            <option value="Draw & No">Draw & No</option>
                          </optgroup>
                          <optgroup label={away}>
                            <option value="Away & Yes">Away & Yes</option>
                            <option value="Away & No">Away & No</option>
                          </optgroup>
                        </>
                      )}
                      {leg.type === BetType.TEN_MINS_1X2 && (
                        <>
                          <option value={`Home (1-10')`}>{home} (1-10')</option>
                          <option value={`Draw (1-10')`}>Draw (1-10')</option>
                          <option value={`Away (1-10')`}>{away} (1-10')</option>
                        </>
                      )}
                      {leg.type === BetType.HANDICAP && (
                        <>
                          <optgroup label={home}>
                            <option value="Home (-3.5)">Home (-3.5)</option>
                            <option value="Home (-2.5)">Home (-2.5)</option>
                            <option value="Home (-1.5)">Home (-1.5)</option>
                            <option value="Home (-0.5)">Home (-0.5)</option>
                            <option value="Home (+0.5)">Home (+0.5)</option>
                            <option value="Home (+1.5)">Home (+1.5)</option>
                            <option value="Home (+2.5)">Home (+2.5)</option>
                            <option value="Home (+3.5)">Home (+3.5)</option>
                          </optgroup>
                          <optgroup label={away}>
                            <option value="Away (-3.5)">Away (-3.5)</option>
                            <option value="Away (-2.5)">Away (-2.5)</option>
                            <option value="Away (-1.5)">Away (-1.5)</option>
                            <option value="Away (-0.5)">Away (-0.5)</option>
                            <option value="Away (+0.5)">Away (+0.5)</option>
                            <option value="Away (+1.5)">Away (+1.5)</option>
                            <option value="Away (+2.5)">Away (+2.5)</option>
                            <option value="Away (+3.5)">Away (+3.5)</option>
                          </optgroup>
                        </>
                      )}
                      {leg.type === BetType.CORNER_HANDICAP && (
                        <>
                          <optgroup label={`${home} Corners`}>
                            <option value="Home (-3.5)">Home (-3.5)</option>
                            <option value="Home (-2.5)">Home (-2.5)</option>
                            <option value="Home (-1.5)">Home (-1.5)</option>
                            <option value="Home (-0.5)">Home (-0.5)</option>
                            <option value="Home (+0.5)">Home (+0.5)</option>
                            <option value="Home (+1.5)">Home (+1.5)</option>
                            <option value="Home (+2.5)">Home (+2.5)</option>
                            <option value="Home (+3.5)">Home (+3.5)</option>
                          </optgroup>
                          <optgroup label={`${away} Corners`}>
                            <option value="Away (-3.5)">Away (-3.5)</option>
                            <option value="Away (-2.5)">Away (-2.5)</option>
                            <option value="Away (-1.5)">Away (-1.5)</option>
                            <option value="Away (-0.5)">Away (-0.5)</option>
                            <option value="Away (+0.5)">Away (+0.5)</option>
                            <option value="Away (+1.5)">Away (+1.5)</option>
                            <option value="Away (+2.5)">Away (+2.5)</option>
                            <option value="Away (+3.5)">Away (+3.5)</option>
                          </optgroup>
                        </>
                      )}
                      {leg.type === BetType.WIN_EITHER_HALF && (
                        <>
                          <optgroup label={home}>
                            <option value="Home - Yes/Yes">Yes/Yes (Win Both)</option>
                            <option value="Home - Yes/No">Yes/No (1st Only)</option>
                            <option value="Home - No/Yes">No/Yes (2nd Only)</option>
                            <option value="Home - No/No">No/No (Win Neither)</option>
                          </optgroup>
                          <optgroup label={away}>
                            <option value="Away - Yes/Yes">Yes/Yes (Win Both)</option>
                            <option value="Away - Yes/No">Yes/No (1st Only)</option>
                            <option value="Away - No/Yes">No/Yes (2nd Only)</option>
                            <option value="Away - No/No">No/No (Win Neither)</option>
                          </optgroup>
                        </>
                      )}
                      {leg.type === BetType.TEAM_TOTAL && (
                        <>
                          <optgroup label={home}>
                            <option value="Home Over 0.5">Over 0.5</option>
                            <option value="Home Under 0.5">Under 0.5</option>
                            <option value="Home Over 1.5">Over 1.5</option>
                            <option value="Home Under 1.5">Under 1.5</option>
                            <option value="Home Over 2.5">Over 2.5</option>
                            <option value="Home Under 2.5">Under 2.5</option>
                          </optgroup>
                          <optgroup label={away}>
                            <option value="Away Over 0.5">Over 0.5</option>
                            <option value="Away Under 0.5">Under 0.5</option>
                            <option value="Away Over 1.5">Over 1.5</option>
                            <option value="Away Under 1.5">Under 1.5</option>
                            <option value="Away Over 2.5">Over 2.5</option>
                            <option value="Away Under 2.5">Under 2.5</option>
                          </optgroup>
                        </>
                      )}
                      {leg.type === BetType.OVER_UNDER && (
                        <>
                          <optgroup label="Over Thresholds">
                            <option value="Over 0.5">Over 0.5</option>
                            <option value="Over 1.5">Over 1.5</option>
                            <option value="Over 2.5">Over 2.5</option>
                            <option value="Over 3.5">Over 3.5</option>
                          </optgroup>
                          <optgroup label="Under Thresholds">
                            <option value="Under 0.5">Under 0.5</option>
                            <option value="Under 1.5">Under 1.5</option>
                            <option value="Under 2.5">Under 2.5</option>
                            <option value="Under 3.5">Under 3.5</option>
                          </optgroup>
                        </>
                      )}
                      {leg.type === BetType.EXACT_GOALS && (
                        <>
                          <option value="0 Goals">0 Goals</option>
                          <option value="1 Goal">1 Goal</option>
                          <option value="2 Goals">2 Goals</option>
                          <option value="3 Goals">3 Goals</option>
                          <option value="4 Goals">4 Goals</option>
                          <option value="5 Goals">5 Goals</option>
                          <option value="6+ Goals">6+ Goals</option>
                        </>
                      )}
                      {leg.type === BetType.GOAL_RANGE && (
                        <>
                          <option value="0-1 Goals">0-1 Goals</option>
                          <option value="1-2 Goals">1-2 Goals</option>
                          <option value="2-3 Goals">2-3 Goals</option>
                          <option value="3-4 Goals">3-4 Goals</option>
                          <option value="4-5 Goals">4-5 Goals</option>
                          <option value="2-4 Goals">2-4 Goals</option>
                          <option value="3-5 Goals">3-5 Goals</option>
                          <option value="5+ Goals">5+ Goals</option>
                        </>
                      )}
                      {!([BetType.MATCH_WINNER, BetType.FIRST_TEAM_TO_SCORE, BetType.HALF_TIME_WINNER, BetType.HALF_TIME_1ST_CORNER, BetType.BTTS, BetType.SENDING_OFF, BetType.TEAM_TOTAL, BetType.OVER_UNDER, BetType.EXACT_GOALS, BetType.GOAL_RANGE, BetType.WIN_EITHER_HALF, BetType.HANDICAP, BetType.CORNER_HANDICAP, BetType.TEN_MINS_1X2, BetType.MATCH_RESULT_AND_BTTS, BetType.ODD_EVEN, BetType.BOOKINGS, BetType.BOOKINGS_1X2, BetType.CORNER_1X2, BetType.TOTAL_CORNERS, BetType.ONE_UP, BetType.TWO_UP, BetType.THREE_UP, BetType.OUTRIGHT].includes(leg.type as BetType)) && (
                        <option value={leg.selection}>{leg.selection}</option>
                      )}
                    </select>
                    )}
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-medium text-textMuted">Odds</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={typeof leg.odds === 'number' ? String(leg.odds) : ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        updateLeg(leg.id, 'odds', undefined);
                      } else if (/^\d*\.?\d*$/.test(raw)) {
                        const parsed = parseFloat(raw);
                        updateLeg(leg.id, 'odds', !isNaN(parsed) ? parsed : undefined);
                      }
                    }}
                    placeholder="2.50"
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm font-mono tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {leg.type === BetType.CUSTOM && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-textMuted">
                    Custom market name (optional)
                  </label>
                  <input
                    type="text"
                    value={leg.customMarket || ''}
                    maxLength={60}
                    onChange={(e) => updateLeg(leg.id, 'customMarket', e.target.value)}
                    placeholder="e.g. Player Prop, Penalty Awarded..."
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                  />
                </div>
              )}
            </div>
          );
        })}

        {/* Outrights (only shown when added) */}
        {outrightLegs.map((leg, idx) => (
          <div key={leg.id} className="px-4 py-4 sm:px-6 sm:py-5 space-y-3.5 bg-warning/[0.03]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                <Trophy size={13} />
                <span>Outright {idx + 1}</span>
              </div>
              <button
                type="button"
                onClick={() => removeLeg(leg.id)}
                disabled={legs.length === 1}
                className="p-1.5 rounded-md text-textMuted hover:text-danger hover:bg-danger/10 transition-colors disabled:opacity-25 disabled:pointer-events-none"
                title="Remove outright"
              >
                <Trash2 size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6 space-y-1">
                <label className="text-xs font-medium text-textMuted">Tournament / Competition</label>
                <input
                  type="text"
                  value={leg.matchName}
                  onChange={(e) => updateLeg(leg.id, 'matchName', e.target.value)}
                  placeholder="e.g. Premier League 2026/27"
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="text-xs font-medium text-textMuted">Category</label>
                <input
                  type="text"
                  list="leagues-list"
                  value={leg.league || ''}
                  onChange={(e) => updateLeg(leg.id, 'league', e.target.value)}
                  placeholder="e.g. Football"
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="text-xs font-medium text-textMuted">Settlement date</label>
                <input
                  type="date"
                  value={leg.date}
                  onChange={(e) => updateLeg(leg.id, 'date', e.target.value)}
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-10 space-y-1">
                <label className="text-xs font-medium text-textMuted">Backed outcome</label>
                <input
                  type="text"
                  list={`outright-options-${leg.id}`}
                  value={leg.selection}
                  onChange={(e) => updateLeg(leg.id, 'selection', e.target.value)}
                  placeholder="e.g. Arsenal (Winner), Top 4..."
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-primary"
                />
                <datalist id={`outright-options-${leg.id}`}>
                  <option value="Winner / Champion" />
                  <option value="Top 4 Finish" />
                  <option value="To Reach Final" />
                  <option value="To Qualify" />
                  <option value="Relegation" />
                </datalist>
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-textMuted">Odds</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={typeof leg.odds === 'number' ? String(leg.odds) : ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      updateLeg(leg.id, 'odds', undefined);
                    } else if (/^\d*\.?\d*$/.test(raw)) {
                      const parsed = parseFloat(raw);
                      updateLeg(leg.id, 'odds', !isNaN(parsed) ? parsed : undefined);
                    }
                  }}
                  placeholder="5.00"
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm font-mono tabular-nums focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Leg Action Strip */}
      <div className="px-4 py-3 sm:px-6 border-t border-borderBase flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={addMatchLeg}
          className="px-3.5 py-2 rounded-lg border border-dashed border-borderBase hover:border-primary/60 text-textMain hover:text-primary text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <Plus size={14} /> Add match
        </button>
        <button
          type="button"
          onClick={addOutrightLeg}
          className="px-3.5 py-2 rounded-lg text-textMuted hover:text-warning hover:bg-warning/10 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <Trophy size={13} /> Add outright
        </button>
      </div>

      {/* Unified Summary & Submit Footer */}
      <div className="px-4 py-4 sm:px-6 sm:py-5 border-t border-borderBase bg-inputBg/40 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 sm:gap-4 items-end">
          <div className="sm:col-span-4 space-y-1">
            <label className="text-xs font-medium text-textMuted">Stake ({symbol})</label>
            <input
              type="text"
              inputMode="decimal"
              value={stake}
              onChange={(e) => handleNumericChange(e.target.value, setStake)}
              className="w-full bg-surface border border-borderBase rounded-lg px-3 py-2.5 text-textMain font-mono font-semibold tabular-nums focus:outline-none focus:border-primary"
            />
          </div>

          <div className="sm:col-span-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-textMuted">Total odds</label>
              {computedTotalOdds !== null && (
                <button
                  type="button"
                  onClick={() => setTotalOdds(computedTotalOdds.toFixed(2))}
                  className="text-[11px] font-medium text-primary hover:underline font-mono tabular-nums whitespace-nowrap"
                  title="Multiply all leg odds into Total odds"
                >
                  Use {computedTotalOdds.toFixed(2)}
                </button>
              )}
            </div>
            <input
              type="text"
              inputMode="decimal"
              value={totalOdds}
              onChange={(e) => handleNumericChange(e.target.value, setTotalOdds)}
              className="w-full bg-surface border border-borderBase rounded-lg px-3 py-2.5 text-textMain font-mono font-semibold tabular-nums focus:outline-none focus:border-primary"
            />
          </div>

          <div className="col-span-2 sm:col-span-4 flex items-baseline justify-between sm:flex-col sm:items-end sm:justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-borderBase/70">
            <span className="text-xs font-medium text-textMuted">Potential return</span>
            <span className="font-display text-2xl sm:text-3xl font-bold text-primary tabular-nums leading-none mt-0.5">
              {symbol}{((parseFloat(stake) || 0) * (parseFloat(totalOdds) || 0)).toFixed(2)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-borderBase/60">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 text-sm font-medium text-textMuted hover:text-textMain transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 rounded-lg text-sm font-semibold bg-primary hover:bg-blue-700 text-white transition-colors inline-flex items-center gap-2"
          >
            <Save size={15} /> {isEditing ? 'Update slip' : 'Save slip'}
          </button>
        </div>
      </div>

      <FixturePickerModal
        isOpen={pickerLegId !== null}
        accent="blue"
        onSelect={handleSelectFixture}
        onClose={() => setPickerLegId(null)}
      />

      {showImport && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
           <div className="w-full max-w-lg bg-surface border border-borderBase rounded-xl p-6">
              <div className="flex justify-between items-center mb-4">
                 <h3 className="text-textMain font-semibold flex items-center gap-2"><ClipboardPaste size={17} className="text-primary" /> Import Selections</h3>
                 <button onClick={() => setShowImport(false)} className="text-textMuted hover:text-textMain"><X size={18} /></button>
              </div>
              <textarea 
                value={importText} 
                onChange={(e) => setImportText(e.target.value)} 
                placeholder={`Selection (e.g. Over (2.5))\nOdds (e.g. 1.34)\nMarket (e.g. Total (1.5))\nMatch (e.g. Team A - Team B)\nDate (e.g. Today 17:00)`} 
                className="w-full h-64 bg-inputBg border border-borderBase rounded-lg p-4 text-xs font-mono text-textMain focus:outline-none focus:border-primary resize-none" 
              />
              <div className="mt-4 flex justify-end gap-3">
                 <button onClick={() => { setShowImport(false); setImportText(''); }} className="px-4 py-2 text-sm text-textMuted font-medium">Cancel</button>
                 <button onClick={handleImport} className="px-5 py-2 bg-primary text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors">Import Selections</button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};
