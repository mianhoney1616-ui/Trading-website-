# PakTrade Pro — Full-Stack Trading Platform

## Features
- **Binance-Style UI**: Dark trading terminal with live price charts, EMA(20), order book, and spot order ticket.
- **Live Market Data**: Real-time REST & WebSocket integration with `data-api.binance.vision` / `data-stream.binance.vision`.
- **JazzCash & EasyPaisa Deposits/Withdrawals**: PKR conversion (`1 USD = 278 PKR`), mobile account & TID verification.
- **$5 Funded Challenge Package**:
  - Pay **$5** to get **$2,000 Display Balance**.
  - Reach **$5,000** in trading to unlock **$2,000 Original Real Balance**.
  - Original funded principal is **non-withdrawable**; only profit margin is withdrawable.
  - **50/50 Revenue Share** on profits (50% Customer / 50% Platform).
  - **$500 Minimum Withdrawal** enforced on both front-end and back-end.

## Setup & Run
```bash
npm install
npm start
```
Then open `http://localhost:3000`.
> Note: For production deployment, replace the in-memory `accounts` object with a database (PostgreSQL/MongoDB) and integrate official JazzCash/EasyPaisa merchant APIs.
