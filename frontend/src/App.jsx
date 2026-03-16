import React, { useState, useCallback, useEffect, useRef } from 'react';
import logoImg from './assets/logo.png';
import ThemeSwitcher from './components/ThemeSwitcher';
import PortfolioPanel from './components/PortfolioPanel';
import PlanPanel from './components/PlanPanel';
import ResultChart from './components/ResultChart';
import SummaryCards from './components/SummaryCards';
import GoalCalculator from './components/GoalCalculator';
import { fetchHistory, normalizeSymbol, fetchFxRate } from './hooks/useStockData';
import { calcHistoricalMetrics, projectAssets } from './hooks/useCalculation';

const STORAGE_KEY = 'stockgrowup_state';

const DEFAULT_PLAN = {
  years: 10,
  histYears: 10,
  reinvestDiv: true,
  showInflation: false,
  inflationRate: 0.02,
  benchmark: '',
};

const DEFAULT_STOCKS = [
  { id: 1, market: 'TW', rawSymbol: '0050', symbol: '0050.TW', name: '元大台灣50', shares: 1, price: null, currency: 'TWD', lumpSum: 0, monthlyDCA: 0, monthlyShares: 0, dcaMode: 'amount', customCagr: null, computedCagr: null },
];

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

function saveState(theme, stocks, plan) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme, stocks, plan }));
  } catch {}
}

export default function App() {
  const saved = loadState();
  const [theme, setTheme] = useState(saved?.theme || 'professional');
  const [stocks, setStocks] = useState(() => {
    const s = saved?.stocks;
    return (Array.isArray(s) && s.length > 0) ? s : DEFAULT_STOCKS;
  });
  const [plan, setPlan] = useState(() => saved?.plan ? { ...DEFAULT_PLAN, ...saved.plan } : DEFAULT_PLAN);
  const [projectionData, setProjectionData] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fxRate, setFxRate] = useState(32); // USD→TWD fallback
  const autoCalcDone = useRef(false);

  // Persist state on every change
  useEffect(() => {
    saveState(theme, stocks, plan);
  }, [theme, stocks, plan]);

  // Fetch live USD/TWD rate on mount
  useEffect(() => {
    fetchFxRate('USDTWD=X')
      .then(d => { if (d?.rate) setFxRate(d.rate); })
      .catch(() => {}); // silently keep default
  }, []);

  // currentValue: always in TWD
  const currentValue = stocks.reduce((sum, s) => {
    if (s.price == null || !s.shares) return sum;
    const lot = s.market === 'TW' ? 1000 : 1;
    const usdToTwd = s.currency !== 'TWD' ? fxRate : 1;
    return sum + s.price * s.shares * lot * usdToTwd;
  }, 0);

  const handleCalculate = useCallback(async () => {
    const validStocks = stocks.filter(s => s.symbol && s.shares > 0 && s.price != null);
    if (validStocks.length === 0) {
      setError('請至少新增一筆有效持股（需有股票代碼、股數、且已成功取得股價）');
      return;
    }
    setLoading(true);
    setError('');

    try {
      // Fetch historical data for all stocks
      const histories = await Promise.all(
        validStocks.map(async s => {
          const sym = normalizeSymbol(s.rawSymbol);
          return fetchHistory(sym, plan.histYears);
        })
      );

      // Weight-average metrics by current market value (all in TWD)
      const totalVal = validStocks.reduce((sum, s) => {
        const lot = s.market === 'TW' ? 1000 : 1;
        const usdToTwd = s.currency !== 'TWD' ? fxRate : 1;
        return sum + s.price * s.shares * lot * usdToTwd;
      }, 0);

      let weightedCagr = 0;
      let weightedDivYield = 0;

      // Compute per-stock metrics and back-fill computedCagr
      const updatedStocks = [...stocks];
      histories.forEach((hist, i) => {
        const s = validStocks[i];
        const lot = s.market === 'TW' ? 1000 : 1;
        const usdToTwd = s.currency !== 'TWD' ? fxRate : 1;
        const weight = (s.price * s.shares * lot * usdToTwd) / (totalVal || 1);
        const m = calcHistoricalMetrics(hist.timestamps, hist.closes, hist.dividends);

        // Back-fill computedCagr into the stock array
        const globalIdx = updatedStocks.findIndex(gs => gs.id === s.id);
        if (globalIdx >= 0) {
          updatedStocks[globalIdx] = { ...updatedStocks[globalIdx], computedCagr: m.cagr };
        }

        // Use customCagr if user has set one (stored as %, convert to decimal)
        const effectiveCagr = s.customCagr != null ? s.customCagr / 100 : m.cagr;
        weightedCagr += effectiveCagr * weight;
        weightedDivYield += m.avgDivYield * weight;
      });

      // Update stocks to include computedCagr without triggering a re-fetch loop
      setStocks(updatedStocks);

      const combinedMetrics = { cagr: weightedCagr, avgDivYield: weightedDivYield };
      setMetrics(combinedMetrics);

      // Compute total monthly DCA (in TWD):
      // - 定期定額: use monthlyDCA value as-is (assumed TWD; for US stocks user enters USD, convert)
      // - 定期定股: monthlyShares × price × lot × fxRate
      const totalLumpSum = validStocks.reduce((sum, s) => {
        const usdToTwd = s.currency !== 'TWD' ? fxRate : 1;
        return sum + (s.lumpSum || 0) * usdToTwd;
      }, 0);

      const totalMonthlyDCA = validStocks.reduce((sum, s) => {
        const usdToTwd = s.currency !== 'TWD' ? fxRate : 1;
        if ((s.dcaMode || 'amount') === 'shares') {
          // 定期定股: shares × price × lot → TWD
          const lot = s.market === 'TW' ? 1000 : 1;
          return sum + (s.monthlyShares || 0) * (s.price || 0) * lot * usdToTwd;
        }
        return sum + (s.monthlyDCA || 0) * usdToTwd;
      }, 0);

      const projection = projectAssets({
        initialValue: currentValue,
        lumpSum: totalLumpSum,
        monthlyDCA: totalMonthlyDCA,
        cagr: weightedCagr,
        divYield: weightedDivYield,
        reinvestDiv: plan.reinvestDiv,
        years: plan.years,
        inflationRate: plan.inflationRate,
      });

      // Fetch and calculate benchmark projection
      let benchmarkValues = null;
      if (plan.benchmark) {
        try {
          const benchHist = await fetchHistory(plan.benchmark, plan.histYears);
          const benchMetrics = calcHistoricalMetrics(benchHist.timestamps, benchHist.closes, benchHist.dividends);
          const benchProjection = projectAssets({
            initialValue: currentValue,
            lumpSum: totalLumpSum,
            monthlyDCA: totalMonthlyDCA,
            cagr: benchMetrics.cagr,
            divYield: benchMetrics.avgDivYield,
            reinvestDiv: plan.reinvestDiv,
            years: plan.years,
            inflationRate: plan.inflationRate,
          });
          benchmarkValues = benchProjection.totalValues;
        } catch {
          // benchmark fetch failed silently
        }
      }

      setProjectionData({
        ...projection,
        initialValue: currentValue,
        totalMonthlyDCA,
        benchmarkValues,
        benchmarkLabel: plan.benchmark,
      });
    } catch (err) {
      setError(`試算失敗：${err.message}。請確認後端伺服器已啟動 (node server.js)`);
    } finally {
      setLoading(false);
    }
  }, [stocks, plan, currentValue, fxRate]);

  // Auto-calculate on first load if we have persisted stocks with prices
  useEffect(() => {
    if (autoCalcDone.current) return;
    autoCalcDone.current = true;
    const hasPricedStocks = stocks.some(s => s.price != null && s.shares > 0);
    if (hasPricedStocks) {
      handleCalculate();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div data-theme={theme} className="app-root">
      {/* Star background for professional theme */}
      {theme === 'professional' && (
        <div className="bg-stars" aria-hidden="true">
          {[...Array(30)].map((_, i) => (
            <div key={i} className="star" style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 3}s`,
              width: `${Math.random() * 2 + 1}px`,
              height: `${Math.random() * 2 + 1}px`,
            }} />
          ))}
        </div>
      )}

      {/* Floating blobs for kawaii theme */}
      {theme === 'kawaii' && (
        <div className="bg-blobs" aria-hidden="true">
          <div className="blob blob-1" />
          <div className="blob blob-2" />
          <div className="blob blob-3" />
        </div>
      )}

      <header className="app-header">
        <div className="header-inner">
          <div className="header-brand">
            <span className="brand-icon">
              <img src={logoImg} alt="Snowball Icon" className="icon-img" />
            </span>
            <div>
              <h1 className="brand-title">複利時光機</h1>
              <p className="brand-sub">Snowball Forward - 智慧股票資產預估系統</p>
            </div>
          </div>
          <ThemeSwitcher currentTheme={theme} onThemeChange={setTheme} />
        </div>
      </header>

      <main className="app-main">
        <div className="main-layout">
          {/* Left Column */}
          <div className="left-col">
            <PortfolioPanel stocks={stocks} onStocksChange={setStocks} fxRate={fxRate} />
            <PlanPanel plan={plan} onPlanChange={setPlan} />

            {error && (
              <div className="error-banner">⚠ {error}</div>
            )}

            <button
              className="btn-primary btn-calculate"
              onClick={handleCalculate}
              disabled={loading}
            >
              {loading ? (
                <><span className="btn-spinner" />正在試算...</>
              ) : (
                <>🚀 開始試算</>
              )}
            </button>
          </div>

          {/* Right Column */}
          <div className="right-col">
            {(projectionData || metrics || currentValue > 0) && (
              <SummaryCards
                stocks={stocks}
                projectionData={projectionData}
                plan={plan}
                metrics={metrics}
                fxRate={fxRate}
              />
            )}
            <ResultChart
              projectionData={projectionData}
              plan={plan}
              theme={theme}
            />
            <GoalCalculator
              metrics={metrics}
              plan={plan}
              currentValue={currentValue}
            />
          </div>
        </div>
      </main>

      <footer className="app-footer">
        <p>⚠ 本工具僅供學習參考，不構成投資建議。歷史報酬不代表未來績效。</p>
      </footer>
    </div>
  );
}
