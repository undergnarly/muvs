"""Fit a small per-hit vocal percussion classifier on AVP. No production Python dependency."""
import json
import sys
from pathlib import Path
import numpy as np

classes = ["kd", "sd", "hhc", "hho", None]
data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
assert len(data) == 280
train = [row for row in data if row["person"] <= 22]
test = [row for row in data if row["person"] > 22 and "Improvisation" in row["name"]]
assert len(train) == 220 and len(test) == 12


def matrix(rows):
    matched = [(f, classes.index(label)) for r in rows for label, f in r["pairs"] if label in classes]
    return np.array([f for f, _ in matched]), np.array([label for _, label in matched])


x, y = matrix(train)
mean, scale = x.mean(0), x.std(0).clip(.01)
x = (x - mean) / scale
rng = np.random.default_rng(1021)
w = rng.normal(0, .1, (x.shape[1], 20))
b = np.zeros(20)
out = rng.normal(0, .1, (20, 5))
bias = np.zeros(5)
params = [w, b, out, bias]
m = [np.zeros_like(p) for p in params]
v = [np.zeros_like(p) for p in params]
step = 0
for epoch in range(40):
    for ix in np.array_split(rng.permutation(len(x)), 70):
        step += 1
        hidden = np.tanh(x[ix] @ w + b)
        scores = hidden @ out + bias
        exp = np.exp(scores - scores.max(1, keepdims=True))
        delta = (exp / exp.sum(1, keepdims=True) - np.eye(5)[y[ix]]) / len(ix)
        dh = (delta @ out.T) * (1 - hidden ** 2)
        gradients = [x[ix].T @ dh, dh.sum(0), hidden.T @ delta, delta.sum(0)]
        for i, grad in enumerate(gradients):
            m[i] = .9 * m[i] + .1 * grad
            v[i] = .999 * v[i] + .001 * grad ** 2
            params[i] -= .002 * (m[i] / (1 - .9 ** step) / (np.sqrt(v[i] / (1 - .999 ** step)) + 1e-8)
                                  + .002 * params[i])

model = {k: a.round(6).tolist() for k, a in zip(["mean", "scale", "w", "b", "out", "bias"], [mean, scale, *params])}
Path(sys.argv[2]).write_text(json.dumps(model, separators=(",", ":")) + "\n")
xx, yy = matrix(test)
logits = np.tanh((xx - mean) / scale @ w + b) @ out + bias
pred = logits[:, :4].argmax(1)
pred[np.exp(logits[:, 4]) / np.exp(logits).sum(1) >= .62] = 4
real = yy != 4
kept = pred != 4
print("Training hits", len(y), "Test performers", sorted({r["person"] for r in test}))
print("Improvisation true, detected, matched within 50ms, correct label", sum(r["total"] for r in test),
      int(kept.sum()), int((real & kept).sum()), int(((pred == yy) & real).sum()))
print(np.eye(5, dtype=int)[yy].T @ np.eye(5, dtype=int)[pred])
