import glob, json, os
import numpy as np
import pandas as pd
import torch
import torch.nn as nn

torch.manual_seed(42)
np.random.seed(42)
SEQ, TEST, MIN_TRAIN, EPOCHS = 30, 60, 500, 15


def features(df):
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


def seqs(X, idx):
    return np.stack([X[t - SEQ + 1 : t + 1] for t in idx])


def run_symbol(path):
    df = pd.read_csv(path).sort_values("date").reset_index(drop=True)
    f = features(df)
    y = (df["close"].shift(-1) > df["close"]).astype(float)
    ok = f.notna().all(axis=1) & df["close"].shift(-1).notna()
    f, y, df = f[ok].reset_index(drop=True), y[ok].reset_index(drop=True), df[ok].reset_index(drop=True)
    X, Y, R1 = f.values.astype(np.float32), y.values.astype(np.float32), f["r1"].values
    n = len(X)
    folds = []
    start = MIN_TRAIN
    while start + TEST <= n:
        tr = np.arange(SEQ - 1, start - 1)        # last train label uses close[start-1]; no overlap with test
        te = np.arange(start, start + TEST)
        mu, sd = X[: start - 1].mean(0), X[: start - 1].std(0) + 1e-8   # scaler fitted on TRAIN only
        Xs = (X - mu) / sd
        xtr, ytr = torch.tensor(seqs(Xs, tr)), torch.tensor(Y[tr])
        xte = torch.tensor(seqs(Xs, te))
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
        with torch.no_grad():
            pred = (torch.sigmoid(model(xte)) > 0.5).numpy().astype(float)
        truth = Y[te]
        always_up = float(np.mean(truth == (1.0 if Y[tr].mean() >= 0.5 else 0.0)))
        persist = float(np.mean(truth == (R1[te] > 0).astype(float)))
        folds.append({"lstm": float(np.mean(pred == truth)), "always_majority": always_up, "persistence": persist})
        start += TEST
    return folds


results = {}
for p in sorted(glob.glob("data/*.csv")):
    sym = os.path.basename(p)[:-4]
    folds = run_symbol(p)
    m = {k: float(np.mean([f[k] for f in folds])) for k in folds[0]}
    results[sym] = {"folds": len(folds), **m}
    print(f"{sym:12s} folds={len(folds):2d}  LSTM={m['lstm']:.3f}  majority={m['always_majority']:.3f}  persistence={m['persistence']:.3f}")

avg = {k: float(np.mean([r[k] for r in results.values()])) for k in ("lstm", "always_majority", "persistence")}
print("\nAVERAGE", {k: round(v, 3) for k, v in avg.items()})
json.dump({"seq": SEQ, "test_days": TEST, "epochs": EPOCHS, "per_symbol": results, "average": avg}, open("lstm-results.json", "w"), indent=2)
print("Saved lstm-results.json")
