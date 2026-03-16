import React, { useState } from 'react';
import { reverseCalc } from '../hooks/useCalculation';

export default function GoalCalculator({ metrics, plan, currentValue }) {
  const [targetM, setTargetM] = useState('');
  const [result, setResult] = useState(null);

  const handleCalc = () => {
    if (!targetM || !metrics?.cagr) return;
    const target = Number(targetM) * 1e4; // 萬 → 元
    const res = reverseCalc({
      target,
      initialValue: currentValue,
      lumpSum: plan.lumpSum || 0,
      cagr: metrics.cagr,
      divYield: metrics.avgDivYield,
      reinvestDiv: plan.reinvestDiv,
      monthlyDCA: plan.monthlyDCA || 0,
      inflationRate: plan.inflationRate,
    });
    setResult(res);
  };

  return (
    <section className="card panel">
      <div className="panel-header">
        <h2 className="panel-title">🎯 目標試算反推</h2>
      </div>
      <div className="goal-body">
        <div className="goal-input-row">
          <div className="input-prefix-wrap">
            <span className="input-prefix">NT$</span>
            <input
              type="number"
              className="text-input with-prefix"
              placeholder="目標金額（萬）"
              min={0}
              value={targetM}
              onChange={e => { setTargetM(e.target.value); setResult(null); }}
            />
            <span className="input-suffix">萬</span>
          </div>
          <button className="btn-primary goal-btn" onClick={handleCalc}>
            計算
          </button>
        </div>

        {result && (
          <div className="goal-results">
            <div className="goal-result-item">
              <span className="goal-result-icon">⏳</span>
              <div>
                <div className="goal-result-label">需要時間</div>
                <div className="goal-result-value">
                  {result.yearsToGoal != null
                    ? `約 ${result.yearsToGoal} 年`
                    : `超過 50 年（建議增加每月投入）`}
                </div>
              </div>
            </div>

            <div className="goal-result-item">
              <span className="goal-result-icon">💳</span>
              <div>
                <div className="goal-result-label">10 年達標需每月投入</div>
                <div className="goal-result-value">
                  {result.requiredMonthly > 0
                    ? `NT$ ${result.requiredMonthly.toLocaleString()}`
                    : '現有資產 10 年內可達標 🎉'}
                </div>
              </div>
            </div>
          </div>
        )}

        {!metrics?.cagr && (
          <p className="goal-hint">⚠ 請先新增持股並試算，以取得歷史報酬率資料</p>
        )}
      </div>
    </section>
  );
}
