"""Predictive coding on the intermediate arrays of a JAX function."""

import equinox as eqx
from jax import core, numpy, tree
from jax.extend.core import Literal, Var


def _trace(fn, args):
    return eqx.filter_make_jaxpr(lambda: fn(*args))()


def _run(graph, z=None):
    env = dict(zip(graph.constvars, graph.consts, strict=True))
    used = {v for eq in graph.eqns for v in eq.invars if isinstance(v, Var)}
    predictions = []

    def read(v):
        return v.val if isinstance(v, Literal) else env[v]

    def bind(eq):
        op = eq.primitive
        out = op.bind(*map(read, eq.invars), **op.get_bind_params(eq.params))
        return out if op.multiple_results else [out]

    for eq in graph.eqns:
        for v, x in zip(eq.outvars, bind(eq), strict=True):
            a = v.aval
            array = isinstance(a, core.ShapedArray) and a.ndim
            if v in used and array and numpy.issubdtype(a.dtype, numpy.floating):
                predictions.append(x)
                if z is not None:
                    x = z[len(predictions) - 1]
            env[v] = x

    return tuple(predictions), map(read, graph.outvars)


def init(fn, *args):
    """Collect floating-point arrays consumed by later operations."""
    graph, _, _ = _trace(fn, args)
    return _run(graph)[0]


def energy(z, fn, *args):
    """Predict from z and return half the squared error and the model output."""
    graph, shape, static = _trace(fn, args)
    pred, out = _run(graph, z)
    error = sum(numpy.sum((a - b) ** 2) for a, b in zip(z, pred, strict=True))
    output = eqx.combine(tree.structure(shape).unflatten(out), static)
    return error / 2, output
