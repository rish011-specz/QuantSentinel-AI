import json
import os

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/lstm", tags=["lstm"])
HERE = os.path.dirname(os.path.abspath(__file__))
SEQ, EPOCHS = 30, 15
_cache = {}


def _features(df):
    c, v = df["close"], df["volume"].replace(0, np.nan)
    f = pd.DataFrame(index=df.index)
    f["r1"] = c.pct_change()
    f["r5"] = c.pct_change(5)
    f["vol10"] = f["r1"].rolling(10).std()
    f["sma20"] = c / c.rolling(20).mean() - 1
    f["dv"] = np.log(v / v.shift(1)).replace([np.inf, -np.inf], np.nan)
    return f


class Net(nn.Module):
    def __init__(self, n):
        super().__init__()
        self.lstm = nn.LSTM(n, 32, batch_first=True)
        self.out = nn.Linear(32, 1)

    def forward(self, x):
        o, _ = self.lstm(x)
        return self.out(o[:, -1]).squeeze(-1)


def _walk_forward(symbol):
    path = os.path.join(HERE, "lstm-results.json")
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    return data.get("per_symbol", {}).get(symbol)


def _predict(symbol):
    path = os.path.join(HERE, "data", f"{symbol}.csv")
    if not os.path.exists(path):
        raise HTTPException(404, f"No candle file for {symbol}. Run: node server/features/backtest/exportCandles.js")
    df = pd.read_csv(path).sort_values("date").reset_index(drop=True)
    f = _features(df)
    nxt = df["close"].shift(-1)
    y = (nxt > df["close"]).astype(float)
    ok = f.notna().all(axis=1)
    f = f[ok].reset_index(drop=True)
    y = y[ok].reset_index(drop=True)
    nxt = nxt[ok].reset_index(drop=True)
    dates = df["date"][ok].reset_index(drop=True)
    X, Y = f.values.astype(np.float32), y.values.astype(np.float32)
    n = len(X)
    if n < 300:
        raise HTTPException(422, "Not enough candles to train.")
    has_label = nxt.notna().values
    last = n - 1
    train_idx = np.array([t for t in range(SEQ - 1, n) if has_label[t]])
    key = (symbol, str(dates[last]))
    if key in _cache:
        return _cache[key]

    torch.manual_seed(42)
    np.random.seed(42)
    mu, sd = X[train_idx].mean(0), X[train_idx].std(0) + 1e-8   # scaler uses training rows only
    Xs = (X - mu) / sd
    xtr = torch.tensor(np.stack([Xs[t - SEQ + 1 : t + 1] for t in train_idx]))
    ytr = torch.tensor(Y[train_idx])
    model = Net(X.shape[1])
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    loss_fn = nn.BCEWithLogitsLoss()
    for _ in range(EPOCHS):
        perm = torch.randperm(len(xtr))
        for i in range(0, len(xtr), 64):
            b = perm[i : i + 64]
            opt.zero_grad()
            loss_fn(model(xtr[b]), ytr[b]).backward()
            opt.step()
    model.eval()
    with torch.no_grad():
        xlast = torch.tensor(Xs[last - SEQ + 1 : last + 1][None, :, :])
        prob_up = float(torch.sigmoid(model(xlast))[0])

    out = {
        "symbol": symbol,
        "asOf": str(dates[last]),
        "probUp": round(prob_up, 4),
        "direction": "up" if prob_up >= 0.5 else "down",
        "trainedOn": int(len(train_idx)),
        "walkForward": _walk_forward(symbol),
    }
    _cache[key] = out
    return out


@router.get("/predict")
def predict(symbol: str):
    symbol = symbol.upper().strip()
    if not symbol.isalnum():
        raise HTTPException(400, "Bad symbol.")
    return _predict(symbol)


@router.get("/results")
def results():
    path = os.path.join(HERE, "lstm-results.json")
    if not os.path.exists(path):
        raise HTTPException(404, "Run: python lstm_eval.py (inside ml-service)")
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)