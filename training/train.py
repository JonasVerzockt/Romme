"""Expert level, step 2: trains the value network on recorded games (selfplay.ts).

The network rates a round that is not over yet from the view of one seat: how it will probably
end (average points of the others minus own points). It is a small multilayer perceptron with
ReLU; packages/core/src/play/valuenet.ts computes it in the app and on the server.

Two things against learning the data by heart (rows of one round all share one outcome):
- every row counts the same, as the bot asks the network once per imagined table (--round-weights:
  every round counts the same instead; measured 2026-12-08: weaker, -8.6 % instead of -16.9 % vs hard);
- suits are swapped at random while training: which suit a run is in does not change how good a
  hand is, so each row is seen in up to 24 forms.

Usage: python train.py <weights.json> <data.bin> [<data.bin> …] [--epochs N] [--hidden 32,32]
Needs PyTorch and NumPy (see requirements.txt). Runs on the CPU.
"""

import argparse
import itertools
import json
import sys

import numpy as np
import torch
from torch import nn

# Must match valuenet.ts
FEATURE_VERSION = 2
FACES = 53
OWN_FACES = 22 + 8 * 10
SEEN_FACES = OWN_FACES + FACES
FEATURE_COUNT = SEEN_FACES + FACES
ROW = FEATURE_COUNT + 2
Y_SCALE = 100.0


def load(paths):
    parts = []
    for p in paths:
        part = np.fromfile(p, dtype="<f4")
        ids = part.reshape(-1, ROW)[:, -1] if part.size % ROW == 0 else None
        # Data recorded with other features does not fit (row length or round numbers go wrong).
        if ids is None or not np.all((ids >= 0) & (ids == np.floor(ids))):
            sys.exit(f"{p}: not recorded with feature version {FEATURE_VERSION}")
        parts.append(part)
    data = np.concatenate(parts).reshape(-1, ROW)
    return data[:, :FEATURE_COUNT], data[:, FEATURE_COUNT] / Y_SCALE, data[:, FEATURE_COUNT + 1]


def suit_swaps():
    """Column orders for all 24 ways to swap the four suits (faces are suit × 13 + rank)."""
    orders = []
    for perm in itertools.permutations(range(4)):
        order = np.arange(FEATURE_COUNT)
        for block in (OWN_FACES, SEEN_FACES):
            for suit in range(4):
                for rank in range(13):
                    order[block + perm[suit] * 13 + rank] = block + suit * 13 + rank
        orders.append(order)
    return torch.from_numpy(np.stack(orders))


def round_weights(rounds):
    """1 / rows of the round, scaled to a mean of 1: every round counts the same."""
    _, inverse, counts = np.unique(rounds, return_inverse=True, return_counts=True)
    w = 1.0 / counts[inverse]
    return (w / w.mean()).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("data", nargs="+")
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--hidden", default="32,32", help="hidden layer sizes; larger only with much data (overfits otherwise)")
    ap.add_argument("--threads", type=int, default=0, help="CPU threads (0: PyTorch default)")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--round-weights", action="store_true", help="every round counts the same instead of every row (measured weaker)")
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
    row_w = round_weights(rounds) if args.round_weights else np.ones(len(rounds), dtype=np.float32)
    xt, yt = torch.from_numpy(x[~is_val]), torch.from_numpy(y[~is_val]).unsqueeze(1)
    xv, yv = torch.from_numpy(x[is_val]), torch.from_numpy(y[is_val]).unsqueeze(1)
    wt, wv = torch.from_numpy(row_w[~is_val]).unsqueeze(1), torch.from_numpy(row_w[is_val]).unsqueeze(1)
    swaps = suit_swaps()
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
    smooth = nn.SmoothL1Loss(beta=0.2, reduction="none")

    def loss_fn(pred, target, w):
        return (smooth(pred, target) * w).sum() / w.sum()

    # Baseline: always predicting the (weighted) mean.
    base = loss_fn(torch.full_like(yv, float((yt * wt).sum() / wt.sum())), yv, wv).item()
    best, best_state = float("inf"), None
    for epoch in range(args.epochs):
        net.train()
        perm = torch.randperm(len(xt))
        for i in range(0, len(xt), 512):
            b = perm[i : i + 512]
            xb = xt[b].gather(1, swaps[torch.randint(len(swaps), (len(b),))])
            opt.zero_grad()
            loss = loss_fn(net(xb), yt[b], wt[b])
            loss.backward()
            opt.step()
        sched.step()
        net.eval()
        with torch.no_grad():
            v = loss_fn(net(xv), yv, wv).item()
            mae = ((net(xv) - yv).abs() * wv).sum().item() / wv.sum().item() * Y_SCALE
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
