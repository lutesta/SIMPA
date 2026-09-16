import numpy as np

from physics import (
    KinematicsParameters,
    compile_acceleration,
    frenet_frame,
    polar_basis,
    sample_constant,
    spherical_basis,
    spherical_to_cartesian,
    symbolic_equations,
)


def test_constant_trajectory_matches_closed_form():
    parameters = KinematicsParameters(x0=-4, v0=3, acceleration=0.8, duration=8)
    trajectory = sample_constant(parameters)
    assert np.isclose(trajectory.position[-1], 45.6)
    assert np.isclose(trajectory.velocity[-1], 9.4)


def test_custom_expression_is_vectorized_and_safe():
    acceleration = compile_acceleration("0.8 + 0.6*sin(t)")
    values = acceleration(np.array([0.0, np.pi / 2]))
    assert np.allclose(values, [0.8, 1.4])


def test_symbolic_equations_include_initial_conditions():
    acceleration, velocity, position = symbolic_equations("2*t", -4, 3)
    assert str(acceleration) == "2*t"
    time = next(iter(acceleration.free_symbols))
    assert float(velocity.subs(time, 0)) == 3
    assert float(position.subs(time, 0)) == -4


def test_coordinate_bases_are_right_handed():
    radial, angular, vertical = polar_basis(37)
    assert np.allclose(np.cross(radial, angular), vertical)
    radial, polar, azimuthal = spherical_basis(58, 38)
    assert np.allclose(np.cross(radial, polar), azimuthal)


def test_spherical_radius_and_frenet_frame():
    point = spherical_to_cartesian(4, 58, 38)
    assert np.isclose(np.linalg.norm(point), 4)
    _, tangent, normal, _ = frenet_frame(5.2)
    assert np.isclose(np.linalg.norm(tangent), 1)
    assert np.isclose(np.linalg.norm(normal), 1)
    assert np.isclose(np.dot(tangent, normal), 0)
