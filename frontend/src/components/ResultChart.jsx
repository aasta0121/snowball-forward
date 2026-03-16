import React, { useMemo } from 'react';
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, PointElement, LineElement,
  Title, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

function formatVal(n) {
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)} 億`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(0)} 萬`;
  return n.toLocaleString();
}

const THEME_COLORS = {
  professional: {
    c1: '#38bdf8', c2: '#818cf8', c3: '#34d399', c4: '#fbbf24', c5: '#f87171',
    fill: 'rgba(56,189,248,0.12)',
  },
  kawaii: {
    c1: '#f472b6', c2: '#a78bfa', c3: '#34d399', c4: '#fbbf24', c5: '#fb923c',
    fill: 'rgba(244,114,182,0.12)',
  },
  minimal: {
    c1: '#18181b', c2: '#6366f1', c3: '#16a34a', c4: '#d97706', c5: '#dc2626',
    fill: 'rgba(24,24,27,0.08)',
  },
};

export default function ResultChart({ projectionData, plan, theme }) {
  const isDark = theme === 'professional';
  const C = THEME_COLORS[theme] || THEME_COLORS.professional;

  const textColor = isDark ? '#94a3b8' : (theme === 'kawaii' ? '#9d4e8c' : '#52525b');
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : (theme === 'kawaii' ? 'rgba(244,114,182,0.12)' : 'rgba(0,0,0,0.06)');
  const tooltipBg = isDark ? '#0d1528' : (theme === 'kawaii' ? '#fff0f7' : '#ffffff');

  const datasets = useMemo(() => {
    if (!projectionData) return [];
    const { totalValues, dcaValues, realValues, totalDividendsAccum, totalMonthlyDCA, benchmarkValues, benchmarkLabel } = projectionData;

    const ds = [
      {
        label: '📈 總資產',
        data: totalValues,
        borderColor: C.c1,
        backgroundColor: C.fill,
        pointBackgroundColor: C.c1,
        pointStyle: 'circle',
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 7,
        borderWidth: 2.5,
      },
    ];

    if (totalMonthlyDCA > 0 && dcaValues) {
      ds.push({
        label: '💳 累積投入',
        data: dcaValues.map((v) => v + (projectionData.initialValue || 0)),
        borderColor: C.c2,
        backgroundColor: 'transparent',
        pointBackgroundColor: C.c2,
        pointStyle: 'circle',
        fill: false,
        tension: 0.3,
        pointRadius: 2,
        borderWidth: 1.5,
        borderDash: [5, 5],
      });
    }

    if (plan.showInflation && realValues) {
      ds.push({
        label: '💱 通膨調整後',
        data: realValues,
        borderColor: C.c3,
        backgroundColor: 'transparent',
        pointBackgroundColor: C.c3,
        pointStyle: 'circle',
        fill: false,
        tension: 0.4,
        pointRadius: 2,
        borderWidth: 1.5,
        borderDash: [8, 4],
      });
    }

    if (!plan.reinvestDiv && totalDividendsAccum) {
      ds.push({
        label: '🪙 累積股息',
        data: totalDividendsAccum,
        borderColor: C.c4,
        backgroundColor: 'transparent',
        pointBackgroundColor: C.c4,
        pointStyle: 'circle',
        fill: false,
        tension: 0.3,
        pointRadius: 2,
        borderWidth: 1.5,
      });
    }

    if (benchmarkValues && benchmarkValues.length > 0) {
      ds.push({
        label: `📊 比較：${benchmarkLabel}`,
        data: benchmarkValues,
        borderColor: C.c5,
        backgroundColor: 'transparent',
        pointBackgroundColor: C.c5,
        pointStyle: 'circle',
        fill: false,
        tension: 0.4,
        pointRadius: 3,
        pointHoverRadius: 6,
        borderWidth: 2,
        borderDash: [6, 3],
      });
    }

    return ds;
  }, [projectionData, plan, isDark, theme, C]);

  if (!projectionData) {
    return (
      <section className="card panel chart-empty">
        <div className="empty-icon">📊</div>
        <p>輸入持股後點選「開始試算」查看資產預估圖表</p>
      </section>
    );
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        labels: {
          color: textColor,
          font: { family: 'var(--font-display)', size: 12 },
          usePointStyle: true,
          pointStyle: 'circle',
          pointStyleWidth: 12,
          boxHeight: 10,
        },
      },
      tooltip: {
        backgroundColor: tooltipBg,
        titleColor: isDark ? '#e2e8f0' : '#18181b',
        bodyColor: textColor,
        borderColor: gridColor,
        borderWidth: 1,
        padding: 14,
        callbacks: {
          label: ctx => ` ${ctx.dataset.label}: NT$ ${formatVal(ctx.parsed.y)}`,
        },
      },
    },
    scales: {
      x: {
        ticks: { color: textColor, font: { size: 11 } },
        grid: { color: gridColor },
      },
      y: {
        ticks: {
          color: textColor,
          font: { size: 11 },
          callback: v => `${formatVal(v)}`,
        },
        grid: { color: gridColor },
      },
    },
  };

  return (
    <section className="card panel">
      <div className="panel-header">
        <h2 className="panel-title">📈 資產成長預測圖</h2>
        <span className="chart-subtitle">未來 {plan.years} 年資產走勢</span>
      </div>
      <div className="chart-container">
        <Line data={{ labels: projectionData.labels, datasets }} options={options} />
      </div>
    </section>
  );
}
