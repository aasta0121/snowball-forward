/**
 * Core calculation engine for asset estimation.
 *
 * Supports:
 *  - Holding valuation (shares × current price)
 *  - Lump-sum additional investment
 *  - Monthly DCA (Dollar Cost Averaging)
 *  - Dividend Reinvestment (DRIP)
 *  - Future projection using historical CAGR
 *  - Goal reverse calculation
 */

/**
 * Calculate annual CAGR and average dividend yield from historical data.
 * @param {number[]} timestamps  Unix seconds
 * @param {number[]} closes      Monthly close prices
 * @param {{ timestamp: number, amount: number }[]} dividends
 * @returns {{ cagr: number, avgDivYield: number, annualDivRate: number }}
 */
export function calcHistoricalMetrics(timestamps, closes, dividends) {
  if (!closes || closes.length < 2) return { cagr: 0, avgDivYield: 0, annualDivRate: 0 };

  const startPrice = closes.find(p => p != null && p > 0) || closes[0];
  const endPrice = closes[closes.length - 1] || startPrice;
  const years = (timestamps[timestamps.length - 1] - timestamps[0]) / (365.25 * 24 * 3600) || 1;

  const cagr = Math.pow(endPrice / startPrice, 1 / years) - 1;

  // Total dividends paid / average price ≈ annual yield
  const totalDiv = dividends.reduce((sum, d) => sum + d.amount, 0);
  const avgDiv = totalDiv / Math.max(years, 1);
  const avgPrice = closes.reduce((a, b) => a + (b || 0), 0) / closes.filter(Boolean).length;
  const avgDivYield = avgPrice > 0 ? avgDiv / avgPrice : 0;

  return { cagr, avgDivYield, annualDivRate: avgDiv };
}

/**
 * Project asset values year-by-year.
 *
 * @param {{
 *   initialValue: number,        // current portfolio value (TWD or USD)
 *   lumpSum: number,             // one-time extra investment at t=0
 *   monthlyDCA: number,          // monthly recurring investment
 *   cagr: number,                // annual price return (decimal)
 *   divYield: number,            // annual dividend yield (decimal)
 *   reinvestDiv: boolean,        // reinvest dividends?
 *   years: number,               // projection horizon
 *   currency: string,            // 'TWD' | 'USD'
 *   inflationRate?: number,      // optional, e.g. 0.02
 * }} params
 *
 * @returns {{
 *   labels: string[],
 *   totalValues: number[],
 *   priceGrowthValues: number[],
 *   dcaValues: number[],
 *   realValues: number[],        // inflation-adjusted
 *   totalDividendsAccum: number[],
 * }}
 */
export function projectAssets(params) {
  const {
    initialValue,
    lumpSum = 0,
    monthlyDCA = 0,
    cagr,
    divYield,
    reinvestDiv,
    years,
    inflationRate = 0.02,
  } = params;

  const labels = [];
  const totalValues = [];
  const priceGrowthValues = [];
  const dcaValues = [];
  const realValues = [];
  const totalDividendsAccum = [];

  const effectiveReturn = reinvestDiv ? cagr + divYield : cagr;
  const monthlyRate = Math.pow(1 + effectiveReturn, 1 / 12) - 1;
  const monthlyInflation = Math.pow(1 + inflationRate, 1 / 12) - 1;

  let principal = initialValue + lumpSum; // existing + lump
  let dcaCumulative = 0;
  let divAccum = 0;
  let realDeflator = 1;

  const currentYear = new Date().getFullYear();

  labels.push(String(currentYear));
  totalValues.push(Math.round(principal));
  priceGrowthValues.push(Math.round(principal));
  dcaValues.push(0);
  realValues.push(Math.round(principal));
  totalDividendsAccum.push(0);

  for (let yr = 1; yr <= years; yr++) {
    for (let mo = 0; mo < 12; mo++) {
      // Monthly dividend (not reinvested → cash)
      if (!reinvestDiv) {
        const monthlyDivIncome = principal * (divYield / 12);
        divAccum += monthlyDivIncome;
      }

      // Price growth (and reinvested div if toggled)
      principal = principal * (1 + monthlyRate);

      // DCA contribution
      if (monthlyDCA > 0) {
        principal += monthlyDCA;
        dcaCumulative += monthlyDCA;
      }

      realDeflator *= 1 + monthlyInflation;
    }

    labels.push(String(currentYear + yr));
    const yearTotal = Math.round(principal + divAccum);
    totalValues.push(yearTotal);
    priceGrowthValues.push(Math.round(principal));
    dcaValues.push(Math.round(dcaCumulative));
    realValues.push(Math.round(yearTotal / realDeflator));
    totalDividendsAccum.push(Math.round(divAccum));
  }

  return { labels, totalValues, priceGrowthValues, dcaValues, realValues, totalDividendsAccum };
}

/**
 * Reverse-calculate how many years to reach target, or required monthly DCA.
 * @param {{ target, initialValue, lumpSum, cagr, divYield, reinvestDiv, monthlyDCA, inflationRate }}
 * @returns {{ yearsToGoal: number | null, requiredMonthly: number | null }}
 */
export function reverseCalc({ target, initialValue, lumpSum = 0, cagr, divYield, reinvestDiv, monthlyDCA = 0, inflationRate = 0.02 }) {
  const effectiveReturn = reinvestDiv ? cagr + divYield : cagr;
  const monthlyRate = Math.pow(1 + effectiveReturn, 1 / 12) - 1;

  // Find years to goal with given monthly DCA
  let value = initialValue + lumpSum;
  let months = 0;
  while (value < target && months < 600) {
    value = value * (1 + monthlyRate) + monthlyDCA;
    months++;
  }
  const yearsToGoal = value >= target ? Math.ceil(months / 12) : null;

  // Find required monthly DCA to hit target in 10 years
  // Future Value of Annuity: FV = PMT * ((1+r)^n - 1) / r
  const n = 120; // 10 years in months
  const growthFactor = Math.pow(1 + monthlyRate, n);
  const existingGrowth = (initialValue + lumpSum) * growthFactor;
  const required = (monthlyRate > 0)
    ? ((target - existingGrowth) * monthlyRate) / (growthFactor - 1)
    : (target - existingGrowth) / n;

  return {
    yearsToGoal,
    requiredMonthly: required > 0 ? Math.ceil(required) : 0,
  };
}

/**
 * Format a number as currency string.
 * @param {number} val
 * @param {string} currency 'TWD' | 'USD'
 */
export function formatCurrency(val, currency = 'TWD') {
  if (typeof val !== 'number' || isNaN(val)) return '--';
  if (currency === 'USD') {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);
  }
  return new Intl.NumberFormat('zh-TW', { style: 'currency', currency: 'TWD', maximumFractionDigits: 0 }).format(val);
}

export function formatPercent(val) {
  if (typeof val !== 'number' || isNaN(val)) return '--';
  return `${(val * 100).toFixed(2)}%`;
}
