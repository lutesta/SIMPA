"""Figures Plotly des cinq systèmes de coordonnées."""

from __future__ import annotations

import numpy as np
import plotly.graph_objects as go

from physics import (
    cylindrical_to_cartesian,
    frenet_frame,
    polar_basis,
    polar_to_cartesian,
    spherical_basis,
    spherical_to_cartesian,
)


EPFL_RED = "#FF0000"
TEAL = "#00A79F"
DARK_TEAL = "#007480"
INK = "#202024"
GRID = "#D8D8D4"


def _figure_3d(title: str, extent: float = 5.2) -> go.Figure:
    figure = go.Figure()
    axis = dict(
        range=[-extent, extent],
        showbackground=True,
        backgroundcolor="#FAFAF8",
        gridcolor=GRID,
        zerolinecolor="#A9A9A4",
        color=INK,
    )
    figure.update_layout(
        title=dict(text=title, x=0.02, xanchor="left", font=dict(size=16, color=INK)),
        height=610,
        margin=dict(l=0, r=0, t=48, b=0),
        paper_bgcolor="white",
        plot_bgcolor="white",
        showlegend=False,
        scene=dict(
            xaxis={**axis, "title": "x"},
            yaxis={**axis, "title": "y"},
            zaxis={**axis, "title": "z"},
            aspectmode="cube",
            dragmode="orbit",
            camera=dict(eye=dict(x=1.55, y=1.55, z=1.25), up=dict(x=0, y=0, z=1)),
        ),
    )
    return figure


def _line3d(
    figure: go.Figure,
    start: np.ndarray,
    end: np.ndarray,
    color: str,
    width: float = 4,
    dash: str = "solid",
    name: str | None = None,
) -> None:
    figure.add_trace(
        go.Scatter3d(
            x=[start[0], end[0]],
            y=[start[1], end[1]],
            z=[start[2], end[2]],
            mode="lines",
            line=dict(color=color, width=width, dash=dash),
            name=name,
            hoverinfo="skip",
            showlegend=False,
        )
    )


def _arrow3d(
    figure: go.Figure,
    start: np.ndarray,
    vector: np.ndarray,
    color: str,
    label: str,
    width: float = 6,
) -> None:
    end = start + vector
    _line3d(figure, start, end, color, width)
    norm = float(np.linalg.norm(vector))
    if norm > 1e-10:
        direction = vector / norm
        figure.add_trace(
            go.Cone(
                x=[end[0]],
                y=[end[1]],
                z=[end[2]],
                u=[direction[0]],
                v=[direction[1]],
                w=[direction[2]],
                anchor="tip",
                sizemode="absolute",
                sizeref=0.34,
                colorscale=[[0, color], [1, color]],
                showscale=False,
                hoverinfo="skip",
            )
        )
    figure.add_trace(
        go.Scatter3d(
            x=[end[0]],
            y=[end[1]],
            z=[end[2]],
            mode="text",
            text=[label],
            textfont=dict(size=15, color=color, family="Arial"),
            textposition="top center",
            hoverinfo="skip",
            showlegend=False,
        )
    )


def _axes3d(figure: go.Figure, extent: float = 5.0) -> None:
    origin = np.zeros(3)
    for vector, label in (
        (np.array([extent, 0.0, 0.0]), "x"),
        (np.array([0.0, extent, 0.0]), "y"),
        (np.array([0.0, 0.0, extent]), "z"),
    ):
        _arrow3d(figure, origin, vector, "#55555B", label, width=3)


def _point(figure: go.Figure, point: np.ndarray, label: str = "P") -> None:
    figure.add_trace(
        go.Scatter3d(
            x=[point[0]],
            y=[point[1]],
            z=[point[2]],
            mode="markers+text",
            marker=dict(size=7, color=INK, line=dict(color="white", width=2)),
            text=[label],
            textposition="top center",
            textfont=dict(size=15, color=INK),
            hovertemplate="x=%{x:.2f}<br>y=%{y:.2f}<br>z=%{z:.2f}<extra></extra>",
            showlegend=False,
        )
    )


def _basis(figure: go.Figure, point: np.ndarray, vectors: tuple[np.ndarray, ...], labels: tuple[str, ...]) -> None:
    for vector, label, color in zip(vectors, labels, (EPFL_RED, TEAL, DARK_TEAL), strict=False):
        _arrow3d(figure, point, 1.25 * vector, color, label)


def _cuboid(figure: go.Figure, point: np.ndarray) -> None:
    x, y, z = point
    vertices = np.array(
        [
            [0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0],
            [0, 0, z], [x, 0, z], [x, y, z], [0, y, z],
        ],
        dtype=float,
    )
    triangles = np.array(
        [
            [0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
            [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2],
            [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0],
        ]
    )
    figure.add_trace(
        go.Mesh3d(
            x=vertices[:, 0], y=vertices[:, 1], z=vertices[:, 2],
            i=triangles[:, 0], j=triangles[:, 1], k=triangles[:, 2],
            color=EPFL_RED, opacity=0.10, hoverinfo="skip", flatshading=True,
            showlegend=False,
        )
    )


def cartesian_figure(x: float, y: float, z: float) -> go.Figure:
    point = np.array([x, y, z], dtype=float)
    figure = _figure_3d("Repère cartésien direct : eₓ × eᵧ = e𝓏")
    _axes3d(figure)
    _cuboid(figure, point)
    _line3d(figure, np.zeros(3), point, INK, width=5)
    _point(figure, point)
    _basis(
        figure,
        point,
        (np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0])),
        ("êₓ", "êᵧ", "ê𝓏"),
    )
    return figure


def _arrow2d(figure: go.Figure, start: np.ndarray, vector: np.ndarray, color: str, label: str) -> None:
    end = start + vector
    figure.add_annotation(
        x=float(end[0]), y=float(end[1]), ax=float(start[0]), ay=float(start[1]),
        xref="x", yref="y", axref="x", ayref="y",
        text=label, showarrow=True, arrowhead=3, arrowsize=1.2, arrowwidth=3,
        arrowcolor=color, font=dict(size=16, color=color),
    )


def polar_figure(radius: float, theta_degrees: float) -> go.Figure:
    point = polar_to_cartesian(radius, theta_degrees)
    radial, angular, _ = polar_basis(theta_degrees)
    extent = 5.5
    figure = go.Figure()
    figure.add_shape(type="circle", x0=-radius, y0=-radius, x1=radius, y1=radius,
                     line=dict(color="rgba(255,0,0,0.22)", width=1.5), fillcolor="rgba(255,0,0,0.045)")
    figure.add_shape(type="line", x0=-extent, y0=0, x1=extent, y1=0, line=dict(color="#88888D", width=1))
    figure.add_shape(type="line", x0=0, y0=-extent, x1=0, y1=extent, line=dict(color="#88888D", width=1))
    figure.add_trace(go.Scatter(x=[0, point[0]], y=[0, point[1]], mode="lines", line=dict(color=INK, width=4), hoverinfo="skip"))
    theta = np.deg2rad(theta_degrees)
    arc_angles = np.linspace(0, theta, max(12, int(abs(theta_degrees) / 3) + 2))
    arc_radius = min(max(radius * 0.28, 0.55), 1.2)
    figure.add_trace(go.Scatter(
        x=arc_radius * np.cos(arc_angles), y=arc_radius * np.sin(arc_angles),
        mode="lines", line=dict(color=EPFL_RED, width=2), hoverinfo="skip",
    ))
    _arrow2d(figure, point[:2], 1.25 * radial[:2], EPFL_RED, "êᵣ")
    _arrow2d(figure, point[:2], 1.25 * angular[:2], TEAL, "êθ")
    figure.add_trace(go.Scatter(
        x=[point[0]], y=[point[1]], mode="markers+text", text=["P"], textposition="top center",
        marker=dict(size=11, color=INK, line=dict(color="white", width=2)),
        hovertemplate="x=%{x:.2f}<br>y=%{y:.2f}<extra></extra>",
    ))
    figure.add_annotation(x=arc_radius * np.cos(theta / 2), y=arc_radius * np.sin(theta / 2),
                          text="θ ↻" if theta_degrees < 0 else "θ ↺", showarrow=False,
                          font=dict(color=EPFL_RED, size=15))
    figure.update_layout(
        title=dict(text="Vue du haut — coordonnées polaires", x=0.02, xanchor="left", font=dict(size=16, color=INK)),
        height=610, margin=dict(l=10, r=10, t=48, b=10), showlegend=False,
        paper_bgcolor="white", plot_bgcolor="#FAFAF8",
        xaxis=dict(range=[-extent, extent], title="x", zeroline=False, gridcolor=GRID),
        yaxis=dict(range=[-extent, extent], title="y", zeroline=False, gridcolor=GRID, scaleanchor="x", scaleratio=1),
        dragmode="pan",
    )
    return figure


def _angle_arc3d(
    figure: go.Figure,
    points: np.ndarray,
    color: str,
    label: str,
) -> None:
    figure.add_trace(go.Scatter3d(
        x=points[:, 0], y=points[:, 1], z=points[:, 2], mode="lines",
        line=dict(color=color, width=4), hoverinfo="skip", showlegend=False,
    ))
    if len(points) > 1:
        _arrow3d(figure, points[-2], points[-1] - points[-2], color, label, width=3)


def cylindrical_figure(radius: float, phi_degrees: float, height: float) -> go.Figure:
    point = cylindrical_to_cartesian(radius, phi_degrees, height)
    radial, angular, vertical = polar_basis(phi_degrees)
    figure = _figure_3d("Coordonnées cylindriques")
    _axes3d(figure)
    phi_grid = np.linspace(0, 2 * np.pi, 56)
    z_grid = np.linspace(min(0.0, height), max(0.0, height), 16)
    phi_mesh, z_mesh = np.meshgrid(phi_grid, z_grid)
    figure.add_trace(go.Surface(
        x=radius * np.cos(phi_mesh), y=radius * np.sin(phi_mesh), z=z_mesh,
        surfacecolor=np.zeros_like(z_mesh), colorscale=[[0, EPFL_RED], [1, EPFL_RED]],
        opacity=0.10, showscale=False, hoverinfo="skip",
    ))
    circle = np.linspace(0, 2 * np.pi, 120)
    for level in (0.0, height):
        figure.add_trace(go.Scatter3d(
            x=radius * np.cos(circle), y=radius * np.sin(circle), z=np.full_like(circle, level),
            mode="lines", line=dict(color="rgba(255,0,0,0.30)", width=2), hoverinfo="skip",
        ))
    projection = point.copy(); projection[2] = 0
    _line3d(figure, np.zeros(3), projection, "#77777D", width=3, dash="dash")
    _line3d(figure, projection, point, "#77777D", width=3, dash="dash")
    _line3d(figure, np.zeros(3), point, INK, width=5)
    phi = np.deg2rad(phi_degrees)
    angles = np.linspace(0, phi, max(12, int(abs(phi_degrees) / 3) + 2))
    arc = np.column_stack((0.85 * np.cos(angles), 0.85 * np.sin(angles), np.zeros_like(angles)))
    _angle_arc3d(figure, arc, EPFL_RED, "φ")
    _point(figure, point)
    _basis(figure, point, (radial, angular, vertical), ("êρ", "êφ", "ê𝓏"))
    return figure


def spherical_figure(radius: float, theta_degrees: float, phi_degrees: float) -> go.Figure:
    point = spherical_to_cartesian(radius, theta_degrees, phi_degrees)
    radial, polar, azimuthal = spherical_basis(theta_degrees, phi_degrees)
    extent = max(5.2, radius * 1.22)
    figure = _figure_3d("Coordonnées sphériques", extent=extent)
    _axes3d(figure, min(5.0, extent * 0.92))
    u = np.linspace(0, 2 * np.pi, 54)
    v = np.linspace(0, np.pi, 32)
    u_mesh, v_mesh = np.meshgrid(u, v)
    figure.add_trace(go.Surface(
        x=radius * np.sin(v_mesh) * np.cos(u_mesh),
        y=radius * np.sin(v_mesh) * np.sin(u_mesh),
        z=radius * np.cos(v_mesh),
        surfacecolor=np.zeros_like(u_mesh), colorscale=[[0, EPFL_RED], [1, EPFL_RED]],
        opacity=0.085, showscale=False, hoverinfo="skip",
    ))
    # Cercles continus et discrets de latitude et longitude.
    theta = np.deg2rad(theta_degrees)
    phi = np.deg2rad(phi_degrees)
    circle = np.linspace(0, 2 * np.pi, 180)
    latitude = np.column_stack((
        radius * np.sin(theta) * np.cos(circle),
        radius * np.sin(theta) * np.sin(circle),
        np.full_like(circle, radius * np.cos(theta)),
    ))
    longitude = np.column_stack((
        radius * np.sin(circle) * np.cos(phi),
        radius * np.sin(circle) * np.sin(phi),
        radius * np.cos(circle),
    ))
    for curve, color in ((latitude, "rgba(0,167,159,0.38)"), (longitude, "rgba(255,0,0,0.32)")):
        figure.add_trace(go.Scatter3d(
            x=curve[:, 0], y=curve[:, 1], z=curve[:, 2], mode="lines",
            line=dict(color=color, width=3), hoverinfo="skip", showlegend=False,
        ))
    _line3d(figure, np.zeros(3), point, INK, width=5)
    projection = point.copy(); projection[2] = 0
    _line3d(figure, point, projection, "#77777D", width=2, dash="dash")
    # Angles orientés θ puis φ.
    theta_values = np.linspace(0, theta, max(12, int(theta_degrees / 3) + 2))
    theta_arc = 0.9 * np.column_stack((
        np.sin(theta_values) * np.cos(phi),
        np.sin(theta_values) * np.sin(phi),
        np.cos(theta_values),
    ))
    _angle_arc3d(figure, theta_arc, TEAL, "θ")
    phi_values = np.linspace(0, phi, max(12, int(abs(phi_degrees) / 3) + 2))
    phi_arc = 1.15 * np.column_stack((np.cos(phi_values), np.sin(phi_values), np.zeros_like(phi_values)))
    _angle_arc3d(figure, phi_arc, EPFL_RED, "φ")
    _point(figure, point)
    _basis(figure, point, (radial, polar, azimuthal), ("êᵣ", "êθ", "êφ"))
    return figure


def frenet_figure(arc_length: float) -> go.Figure:
    point, tangent, normal, _ = frenet_frame(arc_length)
    figure = _figure_3d("Repère de Frenet — tangent et normal", extent=4.4)
    _axes3d(figure, extent=4.0)
    samples = np.linspace(0, 13, 360)
    curve = np.array([frenet_frame(value)[0] for value in samples])
    figure.add_trace(go.Scatter3d(
        x=curve[:, 0], y=curve[:, 1], z=curve[:, 2], mode="lines",
        line=dict(color=INK, width=6), hovertemplate="Trajectoire<extra></extra>",
    ))
    start = curve[0]
    figure.add_trace(go.Scatter3d(
        x=[start[0]], y=[start[1]], z=[start[2]], mode="markers+text",
        marker=dict(size=7, color=EPFL_RED), text=["Début"], textposition="bottom center",
        textfont=dict(color=EPFL_RED, size=14), hoverinfo="skip",
    ))
    # Une courte fermeture verticale rend le point de départ impossible à confondre.
    _line3d(figure, start, np.array([start[0], start[1], -0.55]), EPFL_RED, width=3)
    _point(figure, point, "P(s)")
    _basis(figure, point, (tangent, normal), ("êₜ", "êₙ"))
    return figure
