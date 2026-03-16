const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ─── In-memory Cache (TTL: 10 minutes) ───────────────────────────────────────
const cache = new Map();
const CACHE_TTL = 10 * 60 * 1000;

function getCached(key) {
  const entry = cache.get(key);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) return entry.data;
  return null;
}

function setCache(key, data) {
  cache.set(key, { data, timestamp: Date.now() });
}

const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'application/json',
};

// Helper: map years to Yahoo Finance range string
function yearsToRange(years) {
  const y = Number(years) || 10;
  if (y <= 1)  return '1y';
  if (y <= 2)  return '2y';
  if (y <= 5)  return '5y';
  if (y <= 10) return '10y';
  return 'max';
}

// ─── 1. 月K歷史資料 ─────────────────────────────────────────────────────────
app.get('/api/history/:symbol', async (req, res) => {
  const symbol = req.params.symbol;
  const range = yearsToRange(req.query.years);
  const cacheKey = `history_${symbol}_${range}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1mo&range=${range}`;
    const response = await fetch(url, { headers: YAHOO_HEADERS });
    if (!response.ok) throw new Error(`Yahoo API status: ${response.status}`);
    const data = await response.json();
    setCache(cacheKey, data);
    res.json(data);
  } catch (error) {
    console.error(`[Error] history/${symbol}:`, error.message);
    res.status(500).json({ error: 'Failed to fetch history data', message: error.message });
  }
});

// ─── 2. 股息歷史資料 ────────────────────────────────────────────────────────
app.get('/api/dividends/:symbol', async (req, res) => {
  const symbol = req.params.symbol;
  const range = yearsToRange(req.query.years);
  const cacheKey = `dividends_${symbol}_${range}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1mo&range=${range}&events=dividends`;
    const response = await fetch(url, { headers: YAHOO_HEADERS });
    if (!response.ok) throw new Error(`Yahoo API status: ${response.status}`);
    const data = await response.json();
    setCache(cacheKey, data);
    res.json(data);
  } catch (error) {
    console.error(`[Error] dividends/${symbol}:`, error.message);
    res.status(500).json({ error: 'Failed to fetch dividend data', message: error.message });
  }
});

// ─── 3. 股票基本資訊（目前股價、公司名稱）──────────────────────────────────
app.get('/api/quote/:symbol', async (req, res) => {
  const symbol = req.params.symbol;
  const cacheKey = `quote_${symbol}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=5d`;
    const response = await fetch(url, { headers: YAHOO_HEADERS });
    if (!response.ok) throw new Error(`Yahoo API status: ${response.status}`);
    const data = await response.json();

    const meta = data?.chart?.result?.[0]?.meta;
    const result = {
      symbol: meta?.symbol || symbol,
      name: meta?.longName || meta?.shortName || symbol,
      price: meta?.regularMarketPrice || meta?.chartPreviousClose || 0,
      currency: meta?.currency || 'USD',
      exchangeName: meta?.exchangeName || '',
    };
    setCache(cacheKey, result);
    res.json(result);
  } catch (error) {
    console.error(`[Error] quote/${symbol}:`, error.message);
    res.status(500).json({ error: 'Failed to fetch quote', message: error.message });
  }
});

// ─── 4. 即時匯率 (e.g. USDTWD=X) ───────────────────────────────────────────
app.get('/api/fx/:pair', async (req, res) => {
  const pair = req.params.pair;
  const cacheKey = `fx_${pair}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${pair}?interval=1d&range=5d`;
    const response = await fetch(url, { headers: YAHOO_HEADERS });
    if (!response.ok) throw new Error(`Yahoo API status: ${response.status}`);
    const data = await response.json();
    const meta = data?.chart?.result?.[0]?.meta;
    const rate = meta?.regularMarketPrice || meta?.chartPreviousClose || null;
    const result = { pair, rate };
    setCache(cacheKey, result);
    res.json(result);
  } catch (error) {
    console.error(`[Error] fx/${pair}:`, error.message);
    res.status(500).json({ error: 'Failed to fetch FX rate', message: error.message });
  }
});

// ─── 4. 台股上市（TWSE）日收盤 ──────────────────────────────────────────────
app.get('/api/twse', async (req, res) => {
  const cacheKey = 'twse';
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const url = 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL';
    const response = await fetch(url);
    const data = await response.json();
    setCache(cacheKey, data);
    res.json(data);
  } catch (error) {
    console.error('[Error] TWSE:', error.message);
    res.status(500).json({ error: 'Failed to fetch TWSE data' });
  }
});

// ─── 5. 台股上櫃（TPEx）日收盤 ──────────────────────────────────────────────
app.get('/api/tpex', async (req, res) => {
  const cacheKey = 'tpex';
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const url = 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes';
    const response = await fetch(url);
    const data = await response.json();
    setCache(cacheKey, data);
    res.json(data);
  } catch (error) {
    console.error('[Error] TPEx:', error.message);
    res.status(500).json({ error: 'Failed to fetch TPEx data' });
  }
});

// ─── Serve React Frontend (production) ─────────────────────────────────────
app.use(express.static(path.join(__dirname, 'frontend', 'dist')));
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'frontend', 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`✅ 後端伺服器已啟動！`);
  console.log(`👉 http://localhost:${PORT}`);
});