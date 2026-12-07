"""Expert level, step 2: trains the value network on recorded games (selfplay.ts).

The network rates a round that is not over yet from the view of one seat: how it will probably
end (average points of the others minus own points). It is a small multilayer perceptron with
ReLU; packages/core/src/play/valuenet.ts computes it in the app and on the server.

Usage: python train.py <weights.json> <data.bin> [<data.bin> …] [--epochs N] [--hidden 32,32]
Needs PyTorch and NumPy (see requirements.txt). Runs on the CPU.
"""

import argparse
import json
import sys

import numpy as np
import torch
from torch import nn

FEATURE_VERSION = 1
FEATURE_COUNT = 22 + 8 * 10 + 53  # must match valuenet.ts
ROW = FEATURE_COUNT + 2
Y_SCALE = 100.0


def load(paths):
    parts = [np.fromfile(p, dtype="<f4") for p in paths]
    data = np.concatenate(parts).reshape(-1, ROW)
    return data[:, :FEATURE_COUNT], data[:, FEATURE_COUNT] / Y_SCALE, data[:, FEATURE_COUNT + 1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("data", nargs="+")
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--hidden", default="32,32", help="hidden layer sizes; larger only with much data (overfits otherwise)")
    ap.add_argument("--threads", type=int, default=0, help="CPU threads (0: PyTorch default)")
    ap.add_argument("--seed", type=int, default=1)
    args = ap.parse_args()
    torch.manual_seed(args.seed)
    rng = np.random.default_rng(args.seed)
    if args.threads:
        torch.set_num_threads(args.threads)

    x, y, rounds = load(args.data)
    # Whole rounds go to either training or validation: rows of one round are alike.
    ids = np.unique(rounds)
    val_ids = set(rng.choice(ids, size=max(1, len(ids) // 10), replace=False).tolist())
    is_val = np.array([r in val_ids for r in rounds])
    xt, yt = torch.from_numpy(x[~is_val]), torch.from_numpy(y[~is_val]).unsqueeze(1)
    xv, yv = torch.from_numpy(x[is_val]), torch.from_numpy(y[is_val]).unsqueeze(1)
    print(f"rows: {len(x)} (training {len(xt)}, validation {len(xv)}), rounds: {len(ids)}", file=sys.stderr)

    sizes = [FEATURE_COUNT] + [int(h) for h in args.hidden.split(",")] + [1]
    layers = []
    for i in range(len(sizes) - 1):
        layers.append(nn.Linear(sizes[i], sizes[i + 1]))
        if i < len(sizes) - 2:
            layers.append(nn.ReLU())
    net = nn.Sequential(*layers)
    opt = torch.optim.AdamW(net.parameters(), lr=1e-3, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, args.epochs)
    loss_fn = nn.SmoothL1Loss(beta=0.2)

    # Baseline: always predicting the mean.
    base = loss_fn(torch.full_like(yv, float(yt.mean())), yv).item()
    best, best_state = float("inf"), None
    for epoch in range(args.epochs):
        net.train()
        perm = torch.randperm(len(xt))
        for i in range(0, len(xt), 512):
            b = perm[i : i + 512]
            opt.zero_grad()
            loss = loss_fn(net(xt[b]), yt[b])
            loss.backward()
            opt.step()
        sched.step()
        net.eval()
        with torch.no_grad():
            v = loss_fn(net(xv), yv).item()
            mae = (net(xv) - yv).abs().mean().item() * Y_SCALE
        print(f"epoch {epoch + 1}: validation loss {v:.4f} (mean only: {base:.4f}), mean error {mae:.1f} points", file=sys.stderr)
        if v < best:
            best, best_state = v, {k: t.clone() for k, t in net.state_dict().items()}

    net.load_state_dict(best_state)
    linears = [m for m in net if isinstance(m, nn.Linear)]
    weights = {
        "featureVersion": FEATURE_VERSION,
        "yScale": Y_SCALE,
        "layers": [
            {"w": [[round(float(v), 5) for v in row] for row in m.weight.detach()], "b": [round(float(v), 5) for v in m.bias.detach()]}
            for m in linears
        ],
    }
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(weights, f, separators=(",", ":"))
    print(f"written {args.out}, best validation loss {best:.4f}", file=sys.stderr)


if __name__ == "__main__":
    main()
