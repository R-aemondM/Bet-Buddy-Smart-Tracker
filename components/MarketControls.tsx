import React from 'react';
import { BetType } from '../types';

export const parseFixtureTeams = (matchName: string) => {
  const parts = matchName.split(/\s+v\s+|\s+vs\.?\s+|\s+-\s+|\s+–\s+/i);
  return {
    home: parts[0]?.trim() || 'Home',
    away: parts[1]?.trim() || 'Away',
  };
};

export const getDefaultSelectionForMarket = (market: BetType): string => {
  switch (market) {
    case BetType.MATCH_WINNER:
    case BetType.FIRST_TEAM_TO_SCORE:
    case BetType.HALF_TIME_WINNER:
    case BetType.HALF_TIME_1ST_CORNER:
    case BetType.DRAW_NO_BET:
    case BetType.CORNER_1X2:
    case BetType.BOOKINGS_1X2:
    case BetType.ONE_UP:
    case BetType.TWO_UP:
    case BetType.THREE_UP:
      return 'Home';
    case BetType.BTTS:
    case BetType.SENDING_OFF:
      return 'Yes';
    case BetType.OVER_UNDER:
      return 'Over 2.5';
    case BetType.DOUBLE_CHANCE:
      return '1X';
    case BetType.WIN_EITHER_HALF:
      return 'Home - Yes/No';
    case BetType.HANDICAP:
    case BetType.CORNER_HANDICAP:
      return 'Home (-0.5)';
    case BetType.TOTAL_CORNERS:
      return 'Over 9.5';
    case BetType.WINNING_MARGIN:
      return 'Home By 1';
    case BetType.HALVES_BTTS:
      return 'Yes/Yes';
    case BetType.TEAM_TOTAL:
      return 'Home Over 0.5';
    case BetType.TEN_MINS_1X2:
      return "Home (1-10')";
    case BetType.MATCH_RESULT_AND_BTTS:
      return 'Home & Yes';
    case BetType.ODD_EVEN:
      return 'Odd';
    case BetType.BOOKINGS:
      return 'Over 3.5';
    case BetType.EXACT_GOALS:
      return '2 Goals';
    case BetType.GOAL_RANGE:
      return '2-3 Goals';
    case BetType.OUTRIGHT:
      return 'Winner';
    case BetType.CUSTOM:
      return '';
    default:
      return 'Home';
  }
};

export const getSuggestedOppositeSelection = (market: BetType, selection: string): string => {
  switch (market) {
    case BetType.MATCH_WINNER:
    case BetType.FIRST_TEAM_TO_SCORE:
    case BetType.HALF_TIME_WINNER:
    case BetType.HALF_TIME_1ST_CORNER:
    case BetType.DRAW_NO_BET:
    case BetType.CORNER_1X2:
    case BetType.BOOKINGS_1X2:
    case BetType.ONE_UP:
    case BetType.TWO_UP:
    case BetType.THREE_UP:
      if (selection === 'Home') return 'Away';
      if (selection === 'Away') return 'Home';
      return 'Home';
    case BetType.BTTS:
    case BetType.SENDING_OFF:
      return selection === 'Yes' ? 'No' : 'Yes';
    case BetType.ODD_EVEN:
      return selection === 'Odd' ? 'Even' : 'Odd';
    case BetType.DOUBLE_CHANCE:
      if (selection === '1X') return 'X2';
      if (selection === 'X2') return '1X';
      return '12';
    case BetType.OVER_UNDER:
    case BetType.TOTAL_CORNERS:
    case BetType.BOOKINGS:
      if (selection.startsWith('Over ')) return selection.replace('Over ', 'Under ');
      if (selection.startsWith('Under ')) return selection.replace('Under ', 'Over ');
      return selection;
    case BetType.TEAM_TOTAL:
      if (selection.includes('Over ')) return selection.replace('Over ', 'Under ');
      if (selection.includes('Under ')) return selection.replace('Under ', 'Over ');
      return selection;
    case BetType.HANDICAP:
    case BetType.CORNER_HANDICAP: {
      if (selection.startsWith('Home ')) {
        const flippedSign = selection.includes('(-') ? selection.replace('(-', '(+') : selection.replace('(+', '(-');
        return flippedSign.replace('Home ', 'Away ');
      }
      if (selection.startsWith('Away ')) {
        const flippedSign = selection.includes('(-') ? selection.replace('(-', '(+') : selection.replace('(+', '(-');
        return flippedSign.replace('Away ', 'Home ');
      }
      return selection;
    }
    case BetType.TEN_MINS_1X2:
      if (selection.startsWith('Home')) return "Away (1-10')";
      if (selection.startsWith('Away')) return "Home (1-10')";
      return "Home (1-10')";
    case BetType.MATCH_RESULT_AND_BTTS:
      if (selection.startsWith('Home')) return selection.replace('Home', 'Away');
      if (selection.startsWith('Away')) return selection.replace('Away', 'Home');
      return 'Home & Yes';
    case BetType.EXACT_GOALS:
      return selection === '2 Goals' ? '3 Goals' : '2 Goals';
    case BetType.GOAL_RANGE:
      return selection === '2-3 Goals' ? '0-1 Goals' : '2-3 Goals';
    case BetType.WINNING_MARGIN:
      return selection.startsWith('Home') ? selection.replace('Home', 'Away') : selection.replace('Away', 'Home');
    case BetType.OUTRIGHT:
    case BetType.CUSTOM:
      return '';
    default:
      return selection;
  }
};

export const MarketOptionsList: React.FC = () => (
  <>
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
      <option value={BetType.DOUBLE_CHANCE}>Double Chance</option>
      <option value={BetType.DRAW_NO_BET}>Draw No Bet</option>
    </optgroup>
    <optgroup label="Goals">
      <option value={BetType.TEAM_TOTAL}>Team Totals</option>
      <option value={BetType.EXACT_GOALS}>Exact Goals</option>
      <option value={BetType.GOAL_RANGE}>Goal Range</option>
      <option value={BetType.WINNING_MARGIN}>Winning Margin</option>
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
      <option value={BetType.HALVES_BTTS}>1st & 2nd Half BTTS</option>
    </optgroup>
    <optgroup label="Others">
      <option value={BetType.ODD_EVEN}>Total Goals - Odd/Even</option>
      <option value={BetType.MATCH_RESULT_AND_BTTS}>1X2 & Both Teams To Score</option>
      <option value={BetType.TEN_MINS_1X2}>10 Minutes - 1X2 (1-10&apos;)</option>
      <option value={BetType.HANDICAP}>Handicap (2-Way)</option>
    </optgroup>
  </>
);

interface SelectionControlProps {
  id: string;
  market: BetType;
  selection: string;
  matchName: string;
  onChange: (value: string) => void;
}

export const SelectionControl: React.FC<SelectionControlProps> = ({
  id,
  market,
  selection,
  matchName,
  onChange,
}) => {
  const { home, away } = parseFixtureTeams(matchName);

  if (market === BetType.CUSTOM) {
    return (
      <input
        type="text"
        value={selection}
        maxLength={100}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Invent your pick (e.g. Saka scores a bicycle kick)..."
        className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
      />
    );
  }

  if (market === BetType.OUTRIGHT) {
    return (
      <div className="relative">
        <input
          type="text"
          list={`versus-outright-${id}`}
          value={selection}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. Arsenal (Winner), Real Madrid, Top 4..."
          className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
        />
        <datalist id={`versus-outright-${id}`}>
          {home && home !== 'Home' && <option value={`${home} (Winner)`} />}
          {away && away !== 'Away' && <option value={`${away} (Winner)`} />}
          <option value="Winner / Champion" />
          <option value="Top 4 Finish" />
          <option value="To Reach Final" />
          <option value="To Qualify" />
          <option value="Relegation" />
        </datalist>
      </div>
    );
  }

  return (
    <select
      value={selection}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
    >
      {market === BetType.MATCH_WINNER && (
        <>
          <option value="Home">{home} Win (1)</option>
          <option value="Draw">Draw (X)</option>
          <option value="Away">{away} Win (2)</option>
        </>
      )}
      {market === BetType.DOUBLE_CHANCE && (
        <>
          <option value="1X">{home} or Draw (1X)</option>
          <option value="X2">Draw or {away} (X2)</option>
          <option value="12">{home} or {away} (12)</option>
        </>
      )}
      {market === BetType.DRAW_NO_BET && (
        <>
          <option value="Home">{home} (Draw No Bet)</option>
          <option value="Away">{away} (Draw No Bet)</option>
        </>
      )}
      {market === BetType.FIRST_TEAM_TO_SCORE && (
        <>
          <option value="Home">{home} (Home Team)</option>
          <option value="Away">{away} (Away Team)</option>
          <option value="No Goal">No Goal</option>
        </>
      )}
      {market === BetType.HALF_TIME_WINNER && (
        <>
          <option value="Home">1st Half {home} (1)</option>
          <option value="Draw">1st Half Draw (X)</option>
          <option value="Away">1st Half {away} (2)</option>
        </>
      )}
      {market === BetType.HALF_TIME_1ST_CORNER && (
        <>
          <option value="Home">{home} (1st Corner)</option>
          <option value="Away">{away} (1st Corner)</option>
          <option value="Neither">Neither / No Corners</option>
        </>
      )}
      {[BetType.ONE_UP, BetType.TWO_UP, BetType.THREE_UP].includes(market) && (
        <>
          <option value="Home">{home} (Home)</option>
          <option value="Away">{away} (Away)</option>
        </>
      )}
      {market === BetType.BTTS && (
        <>
          <option value="Yes">Yes</option>
          <option value="No">No</option>
        </>
      )}
      {market === BetType.HALVES_BTTS && (
        <>
          <option value="Yes/Yes">Yes / Yes (Both Halves)</option>
          <option value="Yes/No">Yes / No (1st Only)</option>
          <option value="No/Yes">No / Yes (2nd Only)</option>
          <option value="No/No">No / No (Neither)</option>
        </>
      )}
      {market === BetType.SENDING_OFF && (
        <>
          <option value="Yes">Yes (Red Card Shown)</option>
          <option value="No">No (No Red Card)</option>
        </>
      )}
      {market === BetType.ODD_EVEN && (
        <>
          <option value="Odd">Odd</option>
          <option value="Even">Even</option>
        </>
      )}
      {market === BetType.CORNER_1X2 && (
        <>
          <option value="Home">{home} (Most Corners)</option>
          <option value="Draw">Draw (Same Corners)</option>
          <option value="Away">{away} (Most Corners)</option>
        </>
      )}
      {market === BetType.BOOKINGS_1X2 && (
        <>
          <option value="Home">{home} (Most Cards)</option>
          <option value="Draw">Draw (Same Cards)</option>
          <option value="Away">{away} (Most Cards)</option>
        </>
      )}
      {market === BetType.BOOKINGS && (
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
      {market === BetType.TOTAL_CORNERS && (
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
      {market === BetType.MATCH_RESULT_AND_BTTS && (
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
      {market === BetType.TEN_MINS_1X2 && (
        <>
          <option value="Home (1-10')">{home} (1-10&apos;)</option>
          <option value="Draw (1-10')">Draw (1-10&apos;)</option>
          <option value="Away (1-10')">{away} (1-10&apos;)</option>
        </>
      )}
      {market === BetType.HANDICAP && (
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
      {market === BetType.CORNER_HANDICAP && (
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
      {market === BetType.WIN_EITHER_HALF && (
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
      {market === BetType.TEAM_TOTAL && (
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
      {market === BetType.OVER_UNDER && (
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
      {market === BetType.EXACT_GOALS && (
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
      {market === BetType.GOAL_RANGE && (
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
      {market === BetType.WINNING_MARGIN && (
        <>
          <optgroup label={home}>
            <option value="Home By 1">Home By 1</option>
            <option value="Home By 2">Home By 2</option>
            <option value="Home By 3+">Home By 3+</option>
          </optgroup>
          <optgroup label="Draw">
            <option value="Draw">Draw</option>
          </optgroup>
          <optgroup label={away}>
            <option value="Away By 1">Away By 1</option>
            <option value="Away By 2">Away By 2</option>
            <option value="Away By 3+">Away By 3+</option>
          </optgroup>
        </>
      )}
    </select>
  );
};
