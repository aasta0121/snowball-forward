import React from 'react';

export default function PlanPanel({ plan, onPlanChange }) {
  const update = (field, value) => onPlanChange({ ...plan, [field]: value });

  return (
    <section className="card panel">
      <div className="panel-header">
        <h2 className="panel-title">⚙️ 投資計劃設定</h2>
      </div>

      <div className="plan-grid">
        {/* 預測年份 */}
        <div className="form-group">
          <label className="form-label">📅 預測年份</label>
          <div className="range-wrapper">
            <input
              type="range"
              min={1} max={40} step={1}
              value={plan.years}
              onChange={e => update('years', Number(e.target.value))}
              className="range-input"
            />
            <span className="range-value">{plan.years} 年</span>
          </div>
        </div>

        {/* 歷史年份（CAGR 計算基礎） */}
        <div className="form-group">
          <label className="form-label">📊 歷史回測年份</label>
          <div className="range-wrapper">
            <input
              type="range"
              min={1} max={20} step={1}
              value={plan.histYears}
              onChange={e => update('histYears', Number(e.target.value))}
              className="range-input"
            />
            <span className="range-value">{plan.histYears} 年</span>
          </div>
        </div>

        {/* 通貨膨脹率 */}
        <div className="form-group">
          <label className="form-label">📉 通膨率</label>
          <div className="range-wrapper">
            <input
              type="range"
              min={0} max={0.08} step={0.005}
              value={plan.inflationRate}
              onChange={e => update('inflationRate', Number(e.target.value))}
              className="range-input"
            />
            <span className="range-value">{(plan.inflationRate * 100).toFixed(1)}%</span>
          </div>
        </div>


        {/* 股息再投入 */}
        <div className="form-group toggle-group">
          <label className="form-label">🪙 股息再投入 (DRIP)</label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={plan.reinvestDiv}
              onChange={e => update('reinvestDiv', e.target.checked)}
            />
            <span className="toggle-track">
              <span className="toggle-thumb"></span>
            </span>
            <span className="toggle-text">{plan.reinvestDiv ? '開啟' : '關閉'}</span>
          </label>
        </div>

        {/* 顯示實質購買力 */}
        <div className="form-group toggle-group">
          <label className="form-label">💱 顯示通膨調整後</label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={plan.showInflation}
              onChange={e => update('showInflation', e.target.checked)}
            />
            <span className="toggle-track">
              <span className="toggle-thumb"></span>
            </span>
            <span className="toggle-text">{plan.showInflation ? '開啟' : '關閉'}</span>
          </label>
        </div>

        {/* 比較基準 */}
        <div className="form-group">
          <label className="form-label">📊 比較基準</label>
          <select
            value={plan.benchmark}
            onChange={e => update('benchmark', e.target.value)}
            className="select-input full-width"
          >
            <option value="">不比較</option>
            <option value="0050.TW">台灣50 (0050.TW)</option>
            <option value="SPY">S&amp;P 500 (SPY)</option>
            <option value="QQQ">Nasdaq 100 (QQQ)</option>
            <option value="VT">全球市場 (VT)</option>
          </select>
        </div>
      </div>
    </section>
  );
}
