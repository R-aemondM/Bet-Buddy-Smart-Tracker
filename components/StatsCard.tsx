import React from 'react';
import { LucideIcon } from 'lucide-react';
import { Currency, CURRENCY_SYMBOLS } from '../types';

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  color?: string;
  currency?: Currency;
  isMoney?: boolean;
  hideIcon?: boolean;
}

export const StatsCard: React.FC<StatsCardProps> = ({
  title,
  value,
  icon: Icon,
  color = "text-textMuted",
  currency = 'ZAR',
  isMoney = false,
  hideIcon = false
}) => {
  const displayValue = isMoney
    ? `${CURRENCY_SYMBOLS[currency]}${value}`
    : value;

  return (
    <div className="bg-surface rounded-lg px-4 py-3.5 sm:px-5 sm:py-4 border border-borderBase transition-colors">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <h3 className="text-textMuted text-xs font-medium">{title}</h3>
        {!hideIcon && (
          <Icon size={15} className={color} />
        )}
      </div>
      <div className="font-display text-2xl sm:text-3xl font-bold text-textMain tracking-tight tabular-nums leading-none">
        {displayValue}
      </div>
    </div>
  );
};