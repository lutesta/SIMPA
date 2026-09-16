"""Modèles physiques indépendants de l'interface Streamlit."""

from __future__ import annotations

import ast
from dataclasses import dataclass
from typing import Callable

import numpy as np
import sympy as sp


Array = np.ndarray
AccelerationFunction = Callable[[Array], Array]


@dataclass(frozen=True)
class KinematicsParameters:
    x0: float = -4.0
    v0: float = 3.0
    acceleration: float = 0.8
    duration: float = 8.0


@dataclass(frozen=True)
class Trajectory:
    time: Array
    position: Array
    velocity: Array
    acceleration: Array


_NUMPY_FUNCTIONS: dict[str, Callable[[Array], Array]] = {
    "abs": np.abs,
    "acos": np.arccos,
    "asin": np.arcsin,
    "atan": np.arctan,
    "cos": np.cos,
    "exp": np.exp,
    "ln": np.log,
    "log": np.log,
    "sin": np.sin,
    "sqrt": np.sqrt,
    "tan": np.tan,
}

_SYMPY_FUNCTIONS = {
    "abs": sp.Abs,
    "acos": sp.acos,
    "asin": sp.asin,
    "atan": sp.atan,
    "cos": sp.cos,
    "exp": sp.exp,
    "ln": sp.log,
    "log": sp.log,
    "sin": sp.sin,
    "sqrt": sp.sqrt,
    "tan": sp.tan,
}

_BINARY_NUMPY = {
    ast.Add: np.add,
    ast.Sub: np.subtract,
    ast.Mult: np.multiply,
    ast.Div: np.divide,
    ast.Pow: np.power,
}

_BINARY_SYMPY = {
    ast.Add: lambda left, right: left + right,
    ast.Sub: lambda left, right: left - right,
    ast.Mult: lambda left, right: left * right,
    ast.Div: lambda left, right: left / right,
    ast.Pow: lambda left, right: left**right,
}


def _parse(source: str) -> ast.Expression:
    normalized = source.strip().lower().replace("^", "**").replace("π", "pi")
    normalized = normalized.replace("−", "-").replace("×", "*")
    if not normalized:
        raise ValueError("Saisissez une expression pour a(t).")
    try:
        tree = ast.parse(normalized, mode="eval")
    except SyntaxError as exc:
        raise ValueError("Expression incomplète ou mal formée.") from exc
    return tree


def _evaluate_numpy(node: ast.AST, time: Array) -> Array | float:
    if isinstance(node, ast.Expression):
        return _evaluate_numpy(node.body, time)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return float(node.value)
    if isinstance(node, ast.Name):
        if node.id == "t":
            return time
        if node.id == "pi":
            return np.pi
        if node.id == "e":
            return np.e
        raise ValueError(f"Nom inconnu « {node.id} ».")
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        value = _evaluate_numpy(node.operand, time)
        return value if isinstance(node.op, ast.UAdd) else -value
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY_NUMPY:
        left = _evaluate_numpy(node.left, time)
        right = _evaluate_numpy(node.right, time)
        with np.errstate(all="ignore"):
            return _BINARY_NUMPY[type(node.op)](left, right)
    if (
        isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id in _NUMPY_FUNCTIONS
        and len(node.args) == 1
        and not node.keywords
    ):
        return _NUMPY_FUNCTIONS[node.func.id](_evaluate_numpy(node.args[0], time))
    raise ValueError("L'expression contient un élément non autorisé.")


def _evaluate_sympy(node: ast.AST, time: sp.Symbol) -> sp.Expr:
    if isinstance(node, ast.Expression):
        return _evaluate_sympy(node.body, time)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return sp.Float(node.value) if isinstance(node.value, float) else sp.Integer(node.value)
    if isinstance(node, ast.Name):
        if node.id == "t":
            return time
        if node.id == "pi":
            return sp.pi
        if node.id == "e":
            return sp.E
        raise ValueError(f"Nom inconnu « {node.id} ».")
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        value = _evaluate_sympy(node.operand, time)
        return value if isinstance(node.op, ast.UAdd) else -value
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY_SYMPY:
        return _BINARY_SYMPY[type(node.op)](
            _evaluate_sympy(node.left, time),
            _evaluate_sympy(node.right, time),
        )
    if (
        isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id in _SYMPY_FUNCTIONS
        and len(node.args) == 1
        and not node.keywords
    ):
        return _SYMPY_FUNCTIONS[node.func.id](_evaluate_sympy(node.args[0], time))
    raise ValueError("L'expression contient un élément non autorisé.")


def compile_acceleration(source: str) -> AccelerationFunction:
    """Compile une petite expression mathématique sûre en fonction vectorisée."""

    tree = _parse(source)

    def acceleration(time: Array) -> Array:
        time_array = np.asarray(time, dtype=float)
        result = _evaluate_numpy(tree, time_array)
        values = np.broadcast_to(np.asarray(result, dtype=float), time_array.shape).copy()
        if not np.all(np.isfinite(values)):
            raise ValueError("La fonction produit des valeurs non finies sur l'intervalle choisi.")
        return values

    acceleration(np.asarray([0.0, 0.5, 1.0]))
    return acceleration


def symbolic_equations(
    source: str,
    x0: float,
    v0: float,
) -> tuple[sp.Expr, sp.Expr, sp.Expr]:
    """Retourne a(t), v(t) et x(t), conditions initiales incluses."""

    t = sp.symbols("t", real=True)
    tau = sp.symbols("tau", real=True)
    acceleration = sp.simplify(_evaluate_sympy(_parse(source), t))
    acceleration_tau = acceleration.subs(t, tau)
    velocity = sp.simplify(sp.Float(v0) + sp.integrate(acceleration_tau, (tau, 0, t)))
    velocity_tau = velocity.subs(t, tau)
    position = sp.simplify(sp.Float(x0) + sp.integrate(velocity_tau, (tau, 0, t)))
    return acceleration, velocity, position


def sample_constant(parameters: KinematicsParameters, count: int = 401) -> Trajectory:
    time = np.linspace(0.0, parameters.duration, count)
    acceleration = np.full_like(time, parameters.acceleration)
    velocity = parameters.v0 + parameters.acceleration * time
    position = parameters.x0 + parameters.v0 * time + 0.5 * parameters.acceleration * time**2
    return Trajectory(time, position, velocity, acceleration)


def _cumulative_trapezoid(values: Array, time: Array) -> Array:
    increments = 0.5 * (values[1:] + values[:-1]) * np.diff(time)
    return np.concatenate(([0.0], np.cumsum(increments)))


def sample_function(
    parameters: KinematicsParameters,
    source: str,
    count: int = 1201,
) -> Trajectory:
    time = np.linspace(0.0, parameters.duration, count)
    acceleration = compile_acceleration(source)(time)
    velocity = parameters.v0 + _cumulative_trapezoid(acceleration, time)
    position = parameters.x0 + _cumulative_trapezoid(velocity, time)
    return Trajectory(time, position, velocity, acceleration)


def interpolate_state(trajectory: Trajectory, time: float) -> tuple[float, float, float]:
    bounded = float(np.clip(time, trajectory.time[0], trajectory.time[-1]))
    return (
        float(np.interp(bounded, trajectory.time, trajectory.position)),
        float(np.interp(bounded, trajectory.time, trajectory.velocity)),
        float(np.interp(bounded, trajectory.time, trajectory.acceleration)),
    )


def polar_to_cartesian(radius: float, theta_degrees: float) -> Array:
    theta = np.deg2rad(theta_degrees)
    return np.array([radius * np.cos(theta), radius * np.sin(theta), 0.0])


def cylindrical_to_cartesian(radius: float, phi_degrees: float, height: float) -> Array:
    point = polar_to_cartesian(radius, phi_degrees)
    point[2] = height
    return point


def spherical_to_cartesian(radius: float, theta_degrees: float, phi_degrees: float) -> Array:
    theta = np.deg2rad(theta_degrees)
    phi = np.deg2rad(phi_degrees)
    return np.array(
        [
            radius * np.sin(theta) * np.cos(phi),
            radius * np.sin(theta) * np.sin(phi),
            radius * np.cos(theta),
        ]
    )


def polar_basis(theta_degrees: float) -> tuple[Array, Array, Array]:
    theta = np.deg2rad(theta_degrees)
    return (
        np.array([np.cos(theta), np.sin(theta), 0.0]),
        np.array([-np.sin(theta), np.cos(theta), 0.0]),
        np.array([0.0, 0.0, 1.0]),
    )


def spherical_basis(theta_degrees: float, phi_degrees: float) -> tuple[Array, Array, Array]:
    theta = np.deg2rad(theta_degrees)
    phi = np.deg2rad(phi_degrees)
    return (
        np.array([np.sin(theta) * np.cos(phi), np.sin(theta) * np.sin(phi), np.cos(theta)]),
        np.array([np.cos(theta) * np.cos(phi), np.cos(theta) * np.sin(phi), -np.sin(theta)]),
        np.array([-np.sin(phi), np.cos(phi), 0.0]),
    )


def frenet_frame(arc_length: float) -> tuple[Array, Array, Array, float]:
    radius = 2.0
    rise = 0.6
    metric = np.hypot(radius, rise)
    parameter = arc_length / metric
    point = np.array([radius * np.cos(parameter), radius * np.sin(parameter), rise * parameter])
    tangent = np.array(
        [-radius * np.sin(parameter) / metric, radius * np.cos(parameter) / metric, rise / metric]
    )
    normal = np.array([-np.cos(parameter), -np.sin(parameter), 0.0])
    curvature = radius / (radius**2 + rise**2)
    return point, tangent, normal, curvature
