import React from 'react';
import { formatCurrency, formatPercent } from '../hooks/useCalculation';

function StatCard({ icon, label, value, sub, accent }) {
  return (
    <div className={`stat-card ${accent ? 'stat-card--accent' : ''}`}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-body">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    </div>
  );
}

export default function SummaryCards({ stocks, projectionData, plan, metrics, fxRate }) {
  const rate = fxRate || 32;

  // Total current value always in TWD
  const currentValue = stocks.reduce((sum, s) => {
    if (s.price == null || !s.shares) return sum;
    const lot = s.market === 'TW' ? 1000 : 1;
    const usdToTwd = (s.currency !== 'TWD') ? rate : 1;
    return sum + s.price * s.shares * lot * usdToTwd;
  }, 0);

  const finalValue = projectionData?.totalValues?.at(-1) ?? 0;
  const totalMonthlyDCA = projectionData?.totalMonthlyDCA ?? 0;
  const totalGain = finalValue - currentValue - (projectionData?.initialValue ? 0 : 0);
  const totalInvested = currentValue + totalMonthlyDCA * plan.years * 12;
  const totalReturn = totalInvested > 0 ? (finalValue - totalInvested) / totalInvested : 0;

  const cagr = metrics?.cagr ?? 0;
  const divYield = metrics?.avgDivYield ?? 0;

  function fmtTWD(n) {
    if (n <= 0) return '--';
    if (n >= 1e8) return `NT$${(n / 1e8).toFixed(2)} 億`;
    if (n >= 1e4) return `NT$${(n / 1e4).toFixed(1)} 萬`;
    return `NT$${n.toLocaleString()}`;
  }

  return (
    <div className="summary-cards">
      <StatCard
        icon="💼"
        label="目前持股總市值"
        value={currentValue > 0 ? fmtTWD(currentValue) : '--'}
        sub={stocks.filter(s => s.symbol).map(s => s.name || s.symbol).join(' · ')}
      />
      <StatCard
        icon="🎯"
        label={`${plan.years} 年後預估資產`}
        value={finalValue > 0 ? fmtTWD(finalValue) : '--'}
        sub={finalValue > 0 ? `較現在 ${totalReturn >= 0 ? '↑' : '↓'} ${formatPercent(Math.abs(totalReturn))}` : ''}
        accent={true}
      />
      <StatCard
        icon="📊"
        label="加權年化報酬 (CAGR)"
        value={cagr !== 0 ? formatPercent(cagr) : '--'}
        sub="依各股市值加權平均"
      />
      <StatCard
        icon="🪙"
        label="平均股息殖利率"
        value={divYield !== 0 ? formatPercent(divYield) : '--'}
        sub={plan.reinvestDiv ? '✅ 已設定股息再投入' : '💸 股息以現金計算'}
      />
      {totalMonthlyDCA > 0 && (
        <StatCard
          icon="🔄"
          label="每月定期投入"
          value={fmtTWD(totalMonthlyDCA)}
          sub={`${plan.years} 年累積投入 ${fmtTWD(totalMonthlyDCA * plan.years * 12)}`}
        />
      )}
    </div>
  );
}
