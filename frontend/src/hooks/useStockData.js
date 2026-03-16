import axios from 'axios';

const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');
const LOCAL_CACHE_TTL = 10 * 60 * 1000; // 10 min localStorage cache

function localGet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const { data, timestamp } = JSON.parse(raw);
    if (Date.now() - timestamp > LOCAL_CACHE_TTL) {
      localStorage.removeItem(key);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function localSet(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ data, timestamp: Date.now() }));
  } catch {}
}

export async function fetchQuote(symbol) {
  const key = `quote_${symbol}`;
  const cached = localGet(key);
  if (cached) return cached;

  const { data } = await axios.get(`${API_BASE}/quote/${symbol}`);
  localSet(key, data);
  return data;
}

export async function fetchFxRate(pair = 'USDTWD=X') {
  const key = `fx_${pair}`;
  const cached = localGet(key);
  if (cached) return cached;

  const { data } = await axios.get(`${API_BASE}/fx/${pair}`);
  localSet(key, data);
  return data;
}

/**
 * Returns { timestamps, closes, dividends }
 * timestamps: array of Unix seconds
 * closes: array of close prices
 * dividends: array of { timestamp, amount }
 */
export async function fetchHistory(symbol, histYears = 10) {
  const key = `history_${symbol}_${histYears}y`;
  const cached = localGet(key);
  if (cached) return cached;

  const { data } = await axios.get(`${API_BASE}/dividends/${symbol}?years=${histYears}`);
  const result0 = data?.chart?.result?.[0];
  if (!result0) throw new Error(`No data for ${symbol}`);

  const timestamps = result0.timestamp || [];
  const closes = result0.indicators?.adjclose?.[0]?.adjclose
    || result0.indicators?.quote?.[0]?.close
    || [];

  const rawDivs = result0.events?.dividends || {};
  const dividends = Object.values(rawDivs).map(d => ({
    timestamp: d.date,
    amount: d.amount,
  })).sort((a, b) => a.timestamp - b.timestamp);

  const result = { timestamps, closes, dividends };
  localSet(key, result);
  return result;
}

/**
 * Parse user-entered Taiwan stock symbol → Yahoo format
 * TSE (上市): 4-digit pure numbers → .TW (e.g. 0050 → 0050.TW)
 * OTC (上櫃): 5-6 char codes ending in letter(s) → .TWO (e.g. 00687B → 00687B.TWO)
 * US stocks (e.g. AAPL) stay unchanged.
 */
export function normalizeSymbol(raw) {
  const s = raw.trim().toUpperCase();
  // Already has exchange suffix
  if (s.includes('.')) return s;
  // Pure digits (4-5 chars) → TSE
  if (/^\d{4,5}$/.test(s)) return `${s}.TW`;
  // Digits + trailing letter(s) → OTC (上櫃 ETF / 債券 ETF)
  // e.g. 00687B, 00751B, 00878B, 006205F
  if (/^\d{4,5}[A-Z]+$/.test(s)) return `${s}.TWO`;
  // 6+ pure digit codes (uncommon but treat as TW)
  if (/^\d{6,}$/.test(s)) return `${s}.TW`;
  // Otherwise assume US stock
  return s;
}
