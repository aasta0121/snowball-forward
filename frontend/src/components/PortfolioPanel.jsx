import React, { useState, useCallback, useEffect, useRef } from 'react';
import { fetchQuote, normalizeSymbol } from '../hooks/useStockData';

const MARKET_OPTIONS = [
  { value: 'TW', label: '🇹🇼 台股' },
  { value: 'US', label: '🇺🇸 美股' },
];

function StockRow({ stock, onUpdate, onRemove, fxRate }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const debounceRef = useRef(null);

  // Auto-fetch on mount if rawSymbol is pre-filled
  useEffect(() => {
    if (stock.rawSymbol && stock.price == null && !loading) {
      doFetch(stock.rawSymbol);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doFetch = useCallback(async (val) => {
    if (!val.trim()) return;
    setLoading(true);
    setError('');
    try {
      const symbol = normalizeSymbol(val);
      const data = await fetchQuote(symbol);
      const market = data.currency === 'TWD' ? 'TW' : 'US';
      onUpdate({
        ...stock,
        rawSymbol: val,
        symbol,
        market,
        name: data.name,
        price: data.price,
        currency: data.currency,
      });
      setError('');
    } catch {
      setError('找不到此股票');
    } finally {
      setLoading(false);
    }
  }, [stock, onUpdate]);

  const handleSymbolChange = useCallback((val) => {
    const s = val.trim().toUpperCase();
    const likelyTW = /^\d/.test(s);
    const detectedMarket = likelyTW ? 'TW' : (s.length > 0 ? 'US' : stock.market);
    onUpdate({ ...stock, rawSymbol: val, market: detectedMarket, name: '', price: null });
    setError('');
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!val.trim()) return;
    debounceRef.current = setTimeout(() => doFetch(val), 700);
  }, [stock, onUpdate, doFetch]);

  const isUS = stock.market === 'US' || stock.currency === 'USD';
  const lot = isUS ? 1 : 1000;
  const usdToTwd = fxRate || 32;

  // Price display
  const priceUSD = stock.price != null ? stock.price : null;
  const priceTWD = priceUSD != null && isUS ? priceUSD * usdToTwd : priceUSD;

  // Market value
  const valueInOriginalCurrency = priceUSD != null && stock.shares > 0
    ? priceUSD * stock.shares * lot
    : null;
  const valueTWD = valueInOriginalCurrency != null && isUS
    ? valueInOriginalCurrency * usdToTwd
    : valueInOriginalCurrency;

  const currencySymbol = isUS ? '$' : 'NT$';

  // CAGR display: show computedCagr if available, allow override via customCagr
  const displayCagr = stock.customCagr != null
    ? stock.customCagr
    : (stock.computedCagr != null ? stock.computedCagr * 100 : null);

  const dcaMode = stock.dcaMode || 'amount'; // 'amount' | 'shares'

  return (
    <div className="stock-row">
      {/* Row 1: Market + Symbol + Remove */}
      <div className="stock-row-top">
        <select
          value={stock.market}
          onChange={e => onUpdate({ ...stock, market: e.target.value })}
          className="select-input market-select"
        >
          {MARKET_OPTIONS.map(m => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>

        <div className="symbol-field">
          <input
            type="text"
            placeholder={stock.market === 'TW' ? '台股代碼，例如 0050' : 'US symbol, e.g. AAPL'}
            value={stock.rawSymbol || ''}
            onChange={e => handleSymbolChange(e.target.value)}
            className="text-input symbol-input"
          />
          <div className="symbol-hint-row">
            {loading && <span className="hint loading">⌛ 查詢中...</span>}
            {error && !loading && <span className="hint error">⚠ {error}</span>}
            {stock.name && !loading && <span className="hint name">✓ {stock.name}</span>}
          </div>
        </div>

        <button className="btn-remove" onClick={onRemove} title="移除">✕</button>
      </div>

      {/* Row 2: Shares + Price + Value */}
      <div className="stock-row-bottom">
        <div className="stock-field">
          <label className="field-label">{isUS ? '股數' : '張數'}</label>
          <input
            type="number"
            placeholder="0"
            min="0"
            value={stock.shares || ''}
            onChange={e => onUpdate({ ...stock, shares: Number(e.target.value) })}
            className="text-input shares-input"
          />
        </div>

        <div className="stock-field">
          <label className="field-label">現價</label>
          <span className={`price-display ${priceUSD == null ? 'muted' : ''}`}>
            {priceUSD != null ? (
              isUS ? (
                <span className="dual-price">
                  <span>{currencySymbol}{priceUSD.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                  <span className="price-twd">≈ NT${(priceTWD).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                </span>
              ) : `NT$${priceUSD.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
            ) : '--'}
          </span>
        </div>

        <div className="stock-field">
          <label className="field-label">市值</label>
          <span className={`value-display ${valueTWD == null ? 'muted' : 'highlight'}`}>
            {valueTWD != null ? (
              isUS ? (
                <span className="dual-price">
                  <span>{currencySymbol}{valueInOriginalCurrency >= 1e4
                    ? (valueInOriginalCurrency / 1e3).toFixed(1) + 'K'
                    : valueInOriginalCurrency.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                  <span className="price-twd">≈ NT${valueTWD >= 1e6
                    ? (valueTWD / 1e4).toFixed(0) + '萬'
                    : valueTWD.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                </span>
              ) : `NT$${valueTWD >= 1e6
                ? (valueTWD / 1e4).toFixed(0) + '萬'
                : valueTWD.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
            ) : '--'}
          </span>
        </div>
      </div>

      {/* Row 3: CAGR (年化報酬率) */}
      <div className="stock-row-cagr">
        <div className="stock-field cagr-field">
          <label className="field-label">📈 年化報酬率 (CAGR)</label>
          <div className="cagr-input-row">
            <div className="input-prefix-wrap cagr-wrap">
              <input
                type="number"
                min="-50"
                max="100"
                step="0.1"
                placeholder={displayCagr != null ? displayCagr.toFixed(1) : '試算後顯示'}
                value={stock.customCagr != null ? stock.customCagr : ''}
                onChange={e => {
                  const v = e.target.value;
                  onUpdate({ ...stock, customCagr: v === '' ? null : Number(v) });
                }}
                className="text-input cagr-input"
              />
              <span className="input-suffix">%</span>
            </div>
            {stock.computedCagr != null && stock.customCagr == null && (
              <span className="cagr-auto-tag">歷史自動 {(stock.computedCagr * 100).toFixed(1)}%</span>
            )}
            {stock.customCagr != null && (
              <button
                className="btn-cagr-reset"
                title="恢復歷史數值"
                onClick={() => onUpdate({ ...stock, customCagr: null })}
              >↺ 重設</button>
            )}
          </div>
        </div>
      </div>

      {/* Row 4: DCA Mode + Amount/Shares Input */}
      <div className="stock-row-dca">
        <div className="stock-field">
          <label className="field-label">💰 一次性投入</label>
          <div className="input-prefix-wrap">
            <span className="input-prefix">{currencySymbol}</span>
            <input
              type="number"
              min="0"
              step="10000"
              placeholder="0"
              value={stock.lumpSum || ''}
              onChange={e => onUpdate({ ...stock, lumpSum: Number(e.target.value) })}
              className="text-input with-prefix dca-input"
            />
          </div>
        </div>

        <div className="stock-field">
          <label className="field-label dca-mode-label">
            🔄&nbsp;
            <button
              className={`dca-mode-btn ${dcaMode === 'amount' ? 'dca-mode-active' : ''}`}
              onClick={() => onUpdate({ ...stock, dcaMode: 'amount' })}
            >定期定額</button>
            &nbsp;/&nbsp;
            <button
              className={`dca-mode-btn ${dcaMode === 'shares' ? 'dca-mode-active' : ''}`}
              onClick={() => onUpdate({ ...stock, dcaMode: 'shares' })}
            >定期定股</button>
          </label>

          {dcaMode === 'amount' ? (
            <div className="input-prefix-wrap">
              <span className="input-prefix">{currencySymbol}</span>
              <input
                type="number"
                min="0"
                step="1000"
                placeholder="0"
                value={stock.monthlyDCA || ''}
                onChange={e => onUpdate({ ...stock, monthlyDCA: Number(e.target.value) })}
                className="text-input with-prefix dca-input"
              />
            </div>
          ) : (
            <div className="input-prefix-wrap">
              <input
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={stock.monthlyShares || ''}
                onChange={e => onUpdate({ ...stock, monthlyShares: Number(e.target.value) })}
                className="text-input dca-input"
              />
              <span className="input-suffix">{isUS ? '股/月' : '張/月'}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PortfolioPanel({ stocks, onStocksChange, fxRate }) {
  const [collapsed, setCollapsed] = useState(false);

  const addStock = () => {
    onStocksChange([
      ...stocks,
      {
        id: Date.now(),
        market: 'TW',
        rawSymbol: '',
        symbol: '',
        name: '',
        shares: 0,
        price: null,
        currency: 'TWD',
        lumpSum: 0,
        monthlyDCA: 0,
        monthlyShares: 0,
        dcaMode: 'amount',
        customCagr: null,
        computedCagr: null,
      },
    ]);
  };

  const updateStock = (id, updated) => {
    onStocksChange(stocks.map(s => s.id === id ? { ...updated, id } : s));
  };

  const removeStock = (id) => {
    onStocksChange(stocks.filter(s => s.id !== id));
  };

  // Total market value in TWD
  const totalValueTWD = stocks.reduce((sum, s) => {
    if (s.price == null || !s.shares) return sum;
    const isUS = s.market === 'US' || s.currency === 'USD';
    const lot = isUS ? 1 : 1000;
    const rate = isUS ? (fxRate || 32) : 1;
    return sum + s.price * s.shares * lot * rate;
  }, 0);

  return (
    <section className="card panel">
      <div className="panel-header">
        <h2 className="panel-title">📊 持股管理</h2>
        <div className="panel-header-right">
          {totalValueTWD > 0 && (
            <span className="total-badge">
              總市值 NT${totalValueTWD >= 1e8
                ? `${(totalValueTWD / 1e8).toFixed(2)} 億`
                : `${(totalValueTWD / 1e4).toFixed(1)} 萬`}
            </span>
          )}
          <button
            className={`btn-collapse ${collapsed ? 'collapsed' : ''}`}
            onClick={() => setCollapsed(c => !c)}
            title={collapsed ? '展開' : '收合'}
            aria-label={collapsed ? '展開持股管理' : '收合持股管理'}
          >
            {collapsed ? '▼' : '▲'}
          </button>
        </div>
      </div>

      <div className={`stocks-collapsible ${collapsed ? 'collapsed' : ''}`}>
        <div className="stocks-list">
          {stocks.map(s => (
            <StockRow
              key={s.id}
              stock={s}
              onUpdate={updated => updateStock(s.id, updated)}
              onRemove={() => removeStock(s.id)}
              fxRate={fxRate}
            />
          ))}
        </div>

        {stocks.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">📈</div>
            <p>尚未新增任何股票<br/>點選下方按鈕開始</p>
          </div>
        )}

        <button className="btn-add" onClick={addStock}>
          ＋ 新增股票
        </button>
      </div>
    </section>
  );
}
