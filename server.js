const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

app.use(cors());
app.use(express.json());
app.get('/api/admin', (req, res) => { res.send('Admin Dashboard'); });
app.use(express.static(path.join(__dirname, 'src/public')));

app.get('*', (req, res) => { res.sendFile(path.join(__dirname, 'src/public', 'index.html')); });
const BINANCE_REST = 'https://data-api.binance.vision/api/v3';
const BINANCE_WS = 'wss://data-stream.binance.vision:443/ws/!miniTicker@arr';
const PKR_RATE = 278;
const withdrawConfig = {
  mode: 'auto',
  autoLimit: 10
};
const pendingWithdrawals = [];

// In-memory account store (replace with PostgreSQL/MongoDB in production)
const accounts = {
  demo: {
    phase: 'NONE', // 'NONE' | 'DISPLAY' | 'FUNDED'
    usdtBalance: 0,
    realPrincipal: 0,
    directDepositUsd: 0,
    holdings: {},
    trades: [],
    payments: []
  }
};

function getAccount(userId = 'demo') {
  if (!accounts[userId]) {
    accounts[userId] = JSON.parse(JSON.stringify(accounts.demo));
  }
  return accounts[userId];
}

// Live Market Data Proxy Endpoints
app.get('/api/market/tickers', async (req, res) => {
  try {
    const symbols = req.query.symbols || '["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","NEARUSDT","ZECUSDT"]';
    const r = await fetch(`${BINANCE_REST}/ticker/24hr?symbols=${encodeURIComponent(symbols)}`);
    const data = await r.json();
    res.json({ ok: true, data });
  } catch (err) {
    res.status(502).json({ ok: false, error: 'Market feed unavailable' });
  }
});

app.get('/api/market/klines', async (req, res) => {
  try {
    const { symbol = 'BTCUSDT', interval = '15m', limit = 48 } = req.query;
    const r = await fetch(`${BINANCE_REST}/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
    const data = await r.json();
    res.json({ ok: true, data });
  } catch (err) {
    res.status(502).json({ ok: false, error: 'Klines unavailable' });
  }if (withdrawConfig.mode !== 'auto' || Number(amount) > withdrawConfig.autoLimit) {
  pendingWithdrawals.push({
    userId, gateway, phone, amount: Number(amount),
    at: new Date().toISOString()
  });
  return res.json({ ok: true, message: 'Withdrawal request submitted for approval' });
  }
  
});

app.get('/api/market/depth', async (req, res) => {
  try {
    const { symbol = 'BTCUSDT', limit = 10 } = req.query;
    const r = await fetch(`${BINANCE_REST}/depth?symbol=${symbol}&limit=${limit}`);
    const data = await r.json();
    res.json({ ok: true, data });
  } catch (err) {
    res.status(502).json({ ok: false, error: 'Depth unavailable' });
  }
});

// Account & Funded Challenge Endpoints
app.get('/api/account', (req, res) => {
  const acc = getAccount(req.query.userId);
  res.json({ ok: true, account: acc });
});

// JazzCash / EasyPaisa Deposit & $5 Challenge Activation
app.post('/api/deposit', (req, res) => {
  const { userId = 'demo', gateway, usdAmount, phone, tid, type = 'PACK5' } = req.body;
  if (!['JazzCash', 'EasyPaisa'].includes(gateway)) {
    return res.status(400).json({ ok: false, error: 'Unsupported gateway. Use JazzCash or EasyPaisa.' });
  }
  if (!phone || !tid || !usdAmount || usdAmount < 2) {
    return res.status(400).json({ ok: false, error: 'Valid phone, TID, and amount (>= $2) required.' });
  }

  const acc = getAccount(userId);
  const pkrAmount = Math.round(usdAmount * PKR_RATE);

  if (type === 'PACK5' || Number(usdAmount) === 5) {
    acc.phase = 'DISPLAY';
    acc.usdtBalance = 2000;
    acc.realPrincipal = 0;
    acc.holdings = {};
    acc.payments.unshift({ type: '$5 PACK', gateway, usd: 5, pkr: pkrAmount, phone, tid, at: new Date().toISOString() });
    return res.json({ ok: true, message: '$5 Package activated with $2,000 Display Balance.', account: acc });
  }

  acc.usdtBalance += Number(usdAmount);
  acc.directDepositUsd += Number(usdAmount);
  acc.payments.unshift({ type: 'DEPOSIT', gateway, usd: Number(usdAmount), pkr: pkrAmount, phone, tid, at: new Date().toISOString() });
  res.json({ ok: true, message: `Deposited $${usdAmount} (${pkrAmount} PKR) via ${gateway}.`, account: acc });
});

// Spot Order Execution + $5,000 Challenge Unlock Check
app.post('/api/orders', (req, res) => {
  const { userId = 'demo', symbol, side, price, amount } = req.body;
  const acc = getAccount(userId);
  const total = Number(price) * Number(amount);
  const fee = total * 0.001;
  const base = symbol.replace('USDT', '');

  if (side === 'BUY') {
    if (acc.usdtBalance < total + fee) {
      return res.status(400).json({ ok: false, error: 'Insufficient USDT balance.' });
    }
    acc.usdtBalance -= (total + fee);
    const prev = acc.holdings[base] || { amount: 0, avgPrice: 0 };
    const newAmt = prev.amount + Number(amount);
    acc.holdings[base] = {
      amount: newAmt,
      avgPrice: ((prev.amount * prev.avgPrice) + total) / newAmt
    };
  } else {
    const prev = acc.holdings[base] || { amount: 0, avgPrice: 0 };
    if (prev.amount < Number(amount)) {
      return res.status(400).json({ ok: false, error: `Insufficient ${base} balance.` });
    }
    prev.amount -= Number(amount);
    acc.usdtBalance += (total - fee);
  }

  acc.trades.unshift({ id: `TRD-${Date.now()}`, symbol, side, price, amount, total, at: new Date().toISOString() });

  // Check $5,000 unlock milestone
  if (acc.phase === 'DISPLAY' && acc.usdtBalance >= 5000) {
    acc.phase = 'FUNDED';
    acc.usdtBalance = 2000;
    acc.realPrincipal = 2000;
    acc.holdings = {};
  }

  res.json({ ok: true, account: acc });
});

// Withdrawal Endpoint (Non-withdrawable Principal, 50/50 Split, $500 Min)
app.post('/api/withdraw', (req, res) => {
  const { userId = 'demo', gateway, phone, amount } = req.body;
  const acc = getAccount(userId);

  if (acc.phase === 'DISPLAY') {
    return res.status(400).json({ ok: false, error: 'Display balance is non-withdrawable. Reach $5,000 first.' });
  }
  if (!amount || Number(amount) < 500) {
    return res.status(400).json({ ok: false, error: 'Minimum withdrawal limit is $500.' });
  }

  const grossProfit = Math.max(0, acc.usdtBalance - acc.realPrincipal);
  const customerShare = grossProfit * 0.5 + acc.directDepositUsd;

  if (Number(amount) > customerShare) {
    return res.status(400).json({
      ok: false,
      error: `Requested amount exceeds your 50% withdrawable profit share ($${customerShare.toFixed(2)}). Original principal is non-withdrawable.`
    });
  }

  acc.usdtBalance -= Number(amount);
  acc.payments.unshift({
    type: 'WITHDRAW',
    gateway,
    usd: Number(amount),
    pkr: Math.round(Number(amount) * PKR_RATE),
    phone,
    at: new Date().toISOString()
  });

  res.json({ ok: true, message: `Withdrawal of $${amount} queued for ${gateway} (${phone}).`, account: acc });
});
app.post('/api/pending-withdrawals', (req, res) => {
  res.json({ pending: pendingWithdrawals });
});
const http = require('http');
const { MongoClient } = require('mongodb');
const jwt = require('jsonwebtoken');

const client = new MongoClient('mongodb://localhost:27017');
const JWT_SECRET = 'your_secret_key';

const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/login') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const { email, password } = JSON.parse(body);
        await client.connect();
        const db = client.db('paktrade');
        const user = await db.collection('users').findOne({ email });

        if (user && user.password === password) {
          const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: '1h' });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ token }));
        } else {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid credentials' }));
        }
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Server error' }));
      }
    });
  }
});
app.post('/register', async (req, res) => {
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', async () => {
    try {
      const { email, password } = JSON.parse(body);
      await client.connect();
      const db = client.db('paktrade');
      const usersCollection = db.collection('users');

      const existingUser = await usersCollection.findOne({ email });
      if (existingUser) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'User already exists' }));
      }

      await usersCollection.insertOne({ email, password, createdAt: new Date() });

      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'User registered successfully' }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Server error' }));
    }
  });
});

server.listen(3000, () => console.log('Server running on port 3000'));

// Relay live Binance WebSocket mini-tickers to connected clients
let upstreamWs = null;
function connectUpstreamWs() {
  upstreamWs = new WebSocket(BINANCE_WS);
  upstreamWs.on('message', (raw) => {
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw.toString());
      }
    });
  });
  upstreamWs.on('close', () => setTimeout(connectUpstreamWs, 5000));
  upstreamWs.on('error', () => {});
}
connectUpstreamWs();

                       
        
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`PakTrade Pro server running on http://localhost:${PORT}`));
app.get('/api/admin', (req, res) => {
  res.json({
    activeUsers: wss.clients.size,
    accounts,
    holdings,
    trades,
    pendingWithdrawals
  });
});

