import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Search, RefreshCw, X, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  PreloadedFixture,
  SUPPORTED_LEAGUES,
  getCachedPreloadedFixtures,
  loadUpcomingFixtures,
} from '../services/scoresApiService';

interface FixturePickerModalProps {
  isOpen: boolean;
  accent?: 'blue' | 'red';
  onSelect: (fixture: PreloadedFixture) => void;
  onClose: () => void;
}

const formatKickoffTime = (iso: string): string => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatDateHeading = (dateStr: string): string => {
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400 * 1000).toISOString().split('T')[0];
  if (dateStr === today) return `Today · ${dateStr}`;
  if (dateStr === tomorrow) return `Tomorrow · ${dateStr}`;
  const dt = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
};

export const FixturePickerModal: React.FC<FixturePickerModalProps> = ({
  isOpen,
  accent = 'blue',
  onSelect,
  onClose,
}) => {
  const [fixtures, setFixtures] = useState<PreloadedFixture[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [lastUpdated, setLastUpdated] = useState<number>(0);

  const isRed = accent === 'red';
  const accentBtn = isRed
    ? 'bg-red-600 hover:bg-red-500 text-white'
    : 'bg-primary hover:bg-blue-600 text-white';
  const accentBorder = isRed ? 'focus:border-red-500' : 'focus:border-primary';
  const accentActiveTab = isRed
    ? 'bg-red-600 text-white border-red-600'
    : 'bg-primary text-white border-primary';
  const accentHoverRow = isRed
    ? 'hover:border-red-500/50 hover:bg-red-500/5'
    : 'hover:border-primary/50 hover:bg-primary/5';
  const accentText = isRed ? 'text-red-500' : 'text-primary';

  const fetchFixtures = async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await loadUpcomingFixtures(force);
      setFixtures(res.fixtures);
      setLastUpdated(res.fetchedAt);
    } catch (err: any) {
      setError(
        err?.message ||
          'Could not load upcoming fixtures. Make sure you are on your live Cloudflare Pages site with FOOTBALL_DATA_API_KEY configured.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const cached = getCachedPreloadedFixtures();
    if (cached.fixtures.length > 0) {
      setFixtures(cached.fixtures);
      setLastUpdated(cached.fetchedAt);
    }
    if (cached.isStale || cached.fixtures.length === 0) {
      fetchFixtures(false);
    }
  }, [isOpen]);

  const availableLeagues = useMemo(() => {
    const present = new Set<string>();
    fixtures.forEach((f) => {
      if (f.compCode) present.add(f.compCode);
    });
    if (present.size === 0) return SUPPORTED_LEAGUES;
    return SUPPORTED_LEAGUES.filter((l) => present.has(l.code));
  }, [fixtures]);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = fixtures.filter((f) => {
      if (leagueFilter !== 'ALL' && f.compCode !== leagueFilter) return false;
      if (!q) return true;
      return (
        f.matchName.toLowerCase().includes(q) ||
        (f.league || '').toLowerCase().includes(q) ||
        f.date.includes(q)
      );
    });

    const map = new Map<string, PreloadedFixture[]>();
    filtered.forEach((f) => {
      const list = map.get(f.date) || [];
      list.push(f);
      map.set(f.date, list);
    });

    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [fixtures, search, leagueFilter]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-background/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-surface border border-borderBase rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-borderBase bg-inputBg flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-textMain text-base sm:text-lg flex items-center gap-2">
              <Calendar size={18} className={accentText} />
              Pick Official Fixture
            </h3>
            <p className="text-xs text-textMuted mt-0.5">
              Preloaded from 12 top leagues (football-data.org). Links exact match ID for automatic score checking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-textMuted hover:text-textMain hover:bg-surface transition-colors"
            aria-label="Close fixture picker"
          >
            <X size={20} />
          </button>
        </div>

        {/* Search & Refresh */}
        <div className="p-4 border-b border-borderBase space-y-3 bg-surface">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search team or league (e.g. Arsenal, Real Madrid)..."
                className={`w-full bg-inputBg border border-borderBase rounded-lg pl-9 pr-3 py-2 text-sm text-textMain focus:outline-none ${accentBorder}`}
              />
            </div>
            <button
              type="button"
              onClick={() => fetchFixtures(true)}
              disabled={loading}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0 ${accentBtn}`}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Loading...' : 'Refresh'}
            </button>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setLeagueFilter('ALL')}
              className={`px-2.5 py-1 rounded-md border text-[11px] font-bold whitespace-nowrap transition-colors ${
                leagueFilter === 'ALL'
                  ? accentActiveTab
                  : 'bg-inputBg border-borderBase text-textMuted hover:text-textMain'
              }`}
            >
              All ({fixtures.length})
            </button>
            {availableLeagues.map((lg) => (
              <button
                key={lg.code}
                type="button"
                onClick={() => setLeagueFilter(lg.code)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-bold whitespace-nowrap transition-colors ${
                  leagueFilter === lg.code
                    ? accentActiveTab
                    : 'bg-inputBg border-borderBase text-textMuted hover:text-textMain'
                }`}
              >
                {lg.name}
              </button>
            ))}
          </div>
        </div>

        {/* Fixture List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-danger/10 border border-danger/30 text-danger text-xs font-medium flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loading && fixtures.length === 0 ? (
            <div className="py-12 text-center text-sm text-textMuted">
              Loading upcoming fixtures from top leagues...
            </div>
          ) : grouped.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <p className="text-sm font-medium text-textMain">No matching fixtures found</p>
              <p className="text-xs text-textMuted">
                Try another search, clear the league filter, or type the fixture manually on the slip.
              </p>
            </div>
          ) : (
            grouped.map(([dateKey, items]) => (
              <div key={dateKey} className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-textMuted sticky top-0 bg-surface py-1">
                  {formatDateHeading(dateKey)}
                </div>
                <div className="space-y-1.5">
                  {items.map((fx) => {
                    const isLive = fx.status === 'IN_PLAY' || fx.status === 'PAUSED';
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => {
                          onSelect(fx);
                          onClose();
                        }}
                        className={`w-full text-left px-3.5 py-2.5 rounded-lg bg-background border border-borderBase transition-colors flex items-center justify-between gap-3 ${accentHoverRow}`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-textMain truncate">
                            {fx.matchName}
                          </div>
                          <div className="text-[11px] text-textMuted flex items-center gap-2 mt-0.5">
                            <span>{fx.league || fx.compCode || 'Football'}</span>
                            <span className="font-mono opacity-70">{fx.id}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          {isLive ? (
                            <span className="text-xs font-mono font-bold text-warning">
                              LIVE {fx.homeGoals ?? 0}-{fx.awayGoals ?? 0}
                            </span>
                          ) : (
                            <span className="text-xs font-mono font-semibold text-textMuted">
                              {formatKickoffTime(fx.kickoffIso) || fx.date}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-borderBase bg-inputBg flex items-center justify-between text-[11px] text-textMuted">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 size={13} className="text-success" />
            Zero AI · Cached 30 min on Netlify
          </span>
          {lastUpdated > 0 && (
            <span className="font-mono">
              Updated {new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
