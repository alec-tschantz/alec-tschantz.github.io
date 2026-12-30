"""Predictive coding and backpropagation on MNIST."""

from pathlib import Path
from urllib.request import urlretrieve

import equinox as eqx
import jax
import numpy as np
import optax
from jax import random as jr

import pc

optimizer = optax.adam(1e-3)
loss = optax.softmax_cross_entropy_with_integer_labels


def mnist():
    """Reserve the last 10,000 training images for validation."""
    path = Path.home() / ".keras/datasets/mnist.npz"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        urlretrieve("https://storage.googleapis.com/tensorflow/tf-keras-datasets/mnist.npz", path)
    with np.load(path) as data:
        x = np.asarray(data["x_train"], np.float32).reshape(-1, 784) / 255
        y = np.asarray(data["y_train"])
    return jax.device_put(((x[:50000], y[:50000]), (x[50000:], y[50000:])))


def energy(z, model, x, y):
    """Add the task loss to the prediction errors."""
    error, output = pc.energy(z, model, x)
    return error + loss(output, y)


def predictive(model, x, y):
    """Infer activations before taking the weight gradient."""

    def update(_, z):
        grad = eqx.filter_grad(energy)(z, model, x, y)
        return jax.tree.map(lambda a, g: a - 0.1 * g, z, grad)

    z = jax.lax.fori_loop(0, 16, update, pc.init(model, x))
    return energy(jax.lax.stop_gradient(z), model, x, y)


@eqx.filter_jit
def epoch(model, state, objective, data, batches):
    """Run one epoch of minibatch updates."""
    x, y = data
    params, static = eqx.partition(model, eqx.is_inexact_array)
    batched = jax.vmap(objective, (None, 0, 0))

    @eqx.filter_grad
    def gradient(p, idx):
        return batched(eqx.combine(p, static), x[idx], y[idx]).mean()

    def step(carry, idx):
        p, s = carry
        updates, s = optimizer.update(gradient(p, idx), s)
        return (eqx.apply_updates(p, updates), s), None

    (params, state), _ = jax.lax.scan(step, (params, state), batches)
    return eqx.combine(params, static), state


def main():
    """Compare both methods from the same initialisation and minibatches."""
    train, (x, y) = mnist()
    initial = eqx.nn.MLP(784, 10, 128, 2, use_bias=False, use_final_bias=False, key=jr.key(0))
    for name, objective in [("pc", predictive), ("bp", lambda m, x, y: loss(m(x), y))]:
        model = initial
        state = optimizer.init(eqx.filter(model, eqx.is_inexact_array))
        rng = np.random.default_rng(0)
        for i in range(10):
            batches = rng.permutation(len(train[0])).reshape(-1, 200)
            model, state = epoch(model, state, objective, train, batches)
            accuracy = (jax.vmap(model)(x).argmax(-1) == y).mean()
            print(name, i + 1, f"{accuracy:.2%}")


if __name__ == "__main__":
    main()
