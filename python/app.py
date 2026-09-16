"""Application Streamlit — simulations interactives de mécanique."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import plotly.graph_objects as go
import streamlit as st
import sympy as sp
from plotly.subplots import make_subplots

from coordinate_figures import (
    DARK_TEAL,
    EPFL_RED,
    INK,
    TEAL,
    cartesian_figure,
    cylindrical_figure,
    frenet_figure,
    polar_figure,
    spherical_figure,
)
from physics import (
    KinematicsParameters,
    cylindrical_to_cartesian,
    frenet_frame,
    interpolate_state,
    polar_to_cartesian,
    sample_constant,
    sample_function,
    spherical_to_cartesian,
    symbolic_equations,
)


ROOT = Path(__file__).parent
PLOT_CONFIG = {"displaylogo": False, "scrollZoom": True, "responsive": True}

st.set_page_config(
    page_title="PH · Simulations de mécanique",
    page_icon="🔴",
    layout="wide",
    initial_sidebar_state="expanded",
)
st.markdown(f"<style>{(ROOT / 'styles.css').read_text(encoding='utf-8')}</style>", unsafe_allow_html=True)


def page_header(eyebrow: str, title: str, intro: str) -> None:
    st.markdown(
        f"""
        <header class="course-header">
          <div class="course-mark"><span></span>MÉCANIQUE · 1RE ANNÉE</div>
          <div class="course-heading">
            <div><p>{eyebrow}</p><h1>{title}</h1></div>
            <div class="course-intro">{intro}</div>
          </div>
        </header>
        """,
        unsafe_allow_html=True,
    )


def panel_title(number: str, title: str) -> None:
    st.markdown(
        f'<div class="panel-title"><span>{number}</span><h2>{title}</h2></div>',
        unsafe_allow_html=True,
    )


def _format(value: float) -> str:
    return f"{value:.2f}".replace("-0.00", "0.00")


def _motion_figure(trajectory, time: float, position: float, velocity: float) -> go.Figure:
    minimum = float(np.min(trajectory.position))
    maximum = float(np.max(trajectory.position))
    span = max(maximum - minimum, 4.0)
    padding = span * 0.10
    figure = go.Figure()
    figure.add_trace(go.Scatter(
        x=[minimum - padding, maximum + padding], y=[0, 0], mode="lines",
        line=dict(color="#96969B", width=3), hoverinfo="skip",
    ))
    figure.add_trace(go.Scatter(
        x=[position], y=[0], mode="markers+text", text=["mobile"], textposition="top center",
        marker=dict(size=22, color=EPFL_RED, line=dict(color="white", width=3)),
        hovertemplate="x=%{x:.2f} m<extra></extra>",
    ))
    arrow_length = np.clip(abs(velocity) * 0.18, 0.35, span * 0.18)
    arrow_length *= 1 if velocity >= 0 else -1
    figure.add_annotation(
        x=position + arrow_length, y=0.18, ax=position, ay=0.18,
        xref="x", yref="y", axref="x", ayref="y",
        text=f"v = {_format(velocity)} m/s", showarrow=True, arrowhead=3,
        arrowcolor=TEAL, arrowwidth=3, font=dict(color=TEAL),
    )
    figure.update_layout(
        height=220, margin=dict(l=10, r=10, t=20, b=35), showlegend=False,
        paper_bgcolor="white", plot_bgcolor="white",
        xaxis=dict(title="x (m)", range=[minimum - padding, maximum + padding], gridcolor="#E4E4E1"),
        yaxis=dict(visible=False, range=[-0.45, 0.55]),
        title=dict(text=f"t = {time:.2f} s", x=0.02, font=dict(size=15, color=INK)),
    )
    return figure


def _trajectory_figure(trajectory, current_time: float) -> go.Figure:
    figure = make_subplots(rows=3, cols=1, shared_xaxes=True, vertical_spacing=0.075)
    series = (
        (trajectory.position, EPFL_RED, "x (m)"),
        (trajectory.velocity, TEAL, "v (m/s)"),
        (trajectory.acceleration, DARK_TEAL, "a (m/s²)"),
    )
    for row, (values, color, label) in enumerate(series, start=1):
        figure.add_trace(
            go.Scatter(x=trajectory.time, y=values, mode="lines", line=dict(color=color, width=3), hovertemplate="t=%{x:.2f}<br>%{y:.2f}<extra></extra>"),
            row=row, col=1,
        )
        figure.add_vline(x=current_time, line_width=2, line_dash="dash", line_color="#55555B", row=row, col=1)
        figure.update_yaxes(title_text=label, gridcolor="#E4E4E1", row=row, col=1)
    figure.update_xaxes(title_text="t (s)", gridcolor="#E4E4E1", row=3, col=1)
    figure.update_layout(
        height=600, margin=dict(l=15, r=15, t=15, b=40), showlegend=False,
        paper_bgcolor="white", plot_bgcolor="white", hovermode="x unified",
    )
    return figure


def render_kinematics() -> None:
    page_header(
        "CINÉMATIQUE RECTILIGNE",
        "Cinématique 1D interactive",
        "Choisissez une accélération constante ou écrivez votre propre fonction a(t), puis observez le mouvement, les graphes et les équations.",
    )

    controls, workspace = st.columns([0.29, 0.71], gap="large")
    with controls:
        panel_title("01", "Régler")
        mode = st.radio("Loi d'accélération", ["Constante", "Fonction de t"], horizontal=True)
        x0 = st.slider("Position initiale x₀ (m)", -10.0, 10.0, -4.0, 0.5)
        v0 = st.slider("Vitesse initiale v₀ (m/s)", -10.0, 10.0, 3.0, 0.5)
        if mode == "Constante":
            acceleration = st.slider("Accélération a (m/s²)", -5.0, 5.0, 0.8, 0.1)
            expression = None
        else:
            acceleration = 0.0
            example = st.selectbox(
                "Exemple",
                ["0.8 + 0.6*sin(t)", "2*sin(t)", "1 - 0.3*t", "0.15*t^2"],
            )
            expression = st.text_input("Expression a(t)", value=example)
            st.caption("Variables : t, pi, e · Fonctions : sin, cos, tan, sqrt, abs, exp, ln")
        duration = st.slider("Durée T (s)", 2.0, 30.0, 8.0, 1.0)

    parameters = KinematicsParameters(x0=x0, v0=v0, acceleration=acceleration, duration=duration)
    try:
        trajectory = sample_constant(parameters) if expression is None else sample_function(parameters, expression)
    except ValueError as error:
        with controls:
            st.error(str(error))
        st.stop()

    with controls:
        time = st.slider("Temps observé t (s)", 0.0, duration, 0.0, duration / 200)
        st.caption("Déplacez le temps pour parcourir la simulation.")

    position, velocity, current_acceleration = interpolate_state(trajectory, time)
    with workspace:
        panel_title("02", "Observer le mouvement")
        st.plotly_chart(_motion_figure(trajectory, time, position, velocity), width="stretch", config=PLOT_CONFIG)
        metric_x, metric_v, metric_a = st.columns(3)
        metric_x.metric("Position x(t)", f"{_format(position)} m")
        metric_v.metric("Vitesse v(t)", f"{_format(velocity)} m/s")
        metric_a.metric("Accélération a(t)", f"{_format(current_acceleration)} m/s²")

        graph_column, equation_column = st.columns([0.61, 0.39], gap="large")
        with graph_column:
            panel_title("03", "Lire les graphes")
            st.plotly_chart(_trajectory_figure(trajectory, time), width="stretch", config=PLOT_CONFIG)
        with equation_column:
            panel_title("04", "Relier aux équations")
            if expression is None:
                st.latex(r"a(t)=a=" + sp.latex(sp.Float(acceleration, 3)))
                st.latex(r"v(t)=v_0+at=" + sp.latex(sp.Float(v0, 3)) + "+" + sp.latex(sp.Float(acceleration, 3)) + "t")
                st.latex(
                    r"x(t)=x_0+v_0t+\frac12at^2="
                    + sp.latex(sp.Float(x0, 3)) + "+" + sp.latex(sp.Float(v0, 3)) + "t+"
                    + sp.latex(sp.Float(0.5 * acceleration, 3)) + "t^2"
                )
            else:
                try:
                    a_expr, v_expr, x_expr = symbolic_equations(expression, x0, v0)
                    st.latex("a(t)=" + sp.latex(a_expr))
                    st.latex("v(t)=" + sp.latex(v_expr))
                    st.latex("x(t)=" + sp.latex(x_expr))
                except Exception:
                    st.latex(r"a(t)=" + expression.replace("*", r"\,"))
                    st.markdown("La position et la vitesse sont intégrées numériquement.")
            st.info("La pente de x(t) donne v(t), et la pente de v(t) donne a(t).")


FORMULAS = {
    "Cartésiennes": (
        r"\vec r=x\,\hat e_x+y\,\hat e_y+z\,\hat e_z",
        r"\vec v=\dot x\,\hat e_x+\dot y\,\hat e_y+\dot z\,\hat e_z",
        r"\vec a=\ddot x\,\hat e_x+\ddot y\,\hat e_y+\ddot z\,\hat e_z",
    ),
    "Polaires": (
        r"\vec r=r\,\hat e_r",
        r"\vec v=\dot r\,\hat e_r+r\dot\theta\,\hat e_\theta",
        r"\vec a=(\ddot r-r\dot\theta^2)\hat e_r+(r\ddot\theta+2\dot r\dot\theta)\hat e_\theta",
    ),
    "Cylindriques": (
        r"\vec r=\rho\,\hat e_\rho+z\,\hat e_z",
        r"\vec v=\dot\rho\,\hat e_\rho+\rho\dot\varphi\,\hat e_\varphi+\dot z\,\hat e_z",
        r"\vec a=(\ddot\rho-\rho\dot\varphi^2)\hat e_\rho+(\rho\ddot\varphi+2\dot\rho\dot\varphi)\hat e_\varphi+\ddot z\,\hat e_z",
    ),
    "Sphériques": (
        r"\vec r=r\,\hat e_r",
        r"\vec v=\dot r\,\hat e_r+r\dot\theta\,\hat e_\theta+r\sin\theta\dot\varphi\,\hat e_\varphi",
        r"\vec a=(\ddot r-r\dot\theta^2-r\sin^2\theta\dot\varphi^2)\hat e_r"
        r"+(r\ddot\theta+2\dot r\dot\theta-r\sin\theta\cos\theta\dot\varphi^2)\hat e_\theta"
        r"+(r\sin\theta\ddot\varphi+2\dot r\sin\theta\dot\varphi+2r\cos\theta\dot\theta\dot\varphi)\hat e_\varphi",
    ),
    "Frenet": (
        r"\vec r=\vec r_0(s)",
        r"\vec v=v\,\hat e_t",
        r"\vec a=\dot v\,\hat e_t+\frac{v^2}{R}\,\hat e_n",
    ),
}


BASIS = {
    "Cartésiennes": (r"\hat e_x", r"\hat e_y", r"\hat e_z"),
    "Polaires": (r"\hat e_r", r"\hat e_\theta"),
    "Cylindriques": (r"\hat e_\rho", r"\hat e_\varphi", r"\hat e_z"),
    "Sphériques": (r"\hat e_r", r"\hat e_\theta", r"\hat e_\varphi"),
    "Frenet": (r"\hat e_t", r"\hat e_n"),
}


def _coordinate_analysis(name: str) -> None:
    formula_column, basis_column = st.columns([0.66, 0.34], gap="large")
    with formula_column:
        panel_title("03", "Position, vitesse et accélération")
        for label, formula in zip(("Position", "Vitesse", "Accélération"), FORMULAS[name], strict=True):
            st.markdown(f"<small class='formula-label'>{label}</small>", unsafe_allow_html=True)
            st.latex(formula)
    with basis_column:
        panel_title("04", "Lire la base locale")
        colors = (EPFL_RED, TEAL, DARK_TEAL)
        for formula, color in zip(BASIS[name], colors, strict=False):
            st.markdown(f"<div class='basis-accent' style='background:{color}'></div>", unsafe_allow_html=True)
            st.latex(formula)
        if name == "Frenet":
            st.info("Le repère ne contient ici que le vecteur tangent et le vecteur normal principal.")
        else:
            st.info("Les couleurs des vecteurs de base sont conservées dans toute la figure.")


def _coordinate_card(name: str, description: str, controls, figure, point: np.ndarray, tuple_text: str) -> None:
    left, right = st.columns([0.28, 0.72], gap="large")
    with left:
        panel_title("01", "Positionner")
        st.markdown(f"### {name}")
        st.caption(description)
        controls()
        st.markdown(f"**Coordonnées actives**  \n{tuple_text}")
        st.markdown(
            f"**Point cartésien correspondant**  \n"
            f"P = ({_format(point[0])}, {_format(point[1])}, {_format(point[2])}) m"
        )
    with right:
        panel_title("02", "Observer la géométrie")
        st.plotly_chart(figure(), width="stretch", config=PLOT_CONFIG)
        st.caption("Clic-glissé pour tourner · molette pour zoomer · double-clic pour réinitialiser la vue.")
    _coordinate_analysis(name)


def render_cartesian() -> None:
    values = {}

    def controls():
        values["x"] = st.slider("Abscisse x (m)", -4.0, 4.0, 2.6, 0.1, key="cart-x")
        values["y"] = st.slider("Ordonnée y (m)", -4.0, 4.0, 1.8, 0.1, key="cart-y")
        values["z"] = st.slider("Hauteur z (m)", -4.0, 4.0, 2.2, 0.1, key="cart-z")

    # Les valeurs initiales permettent de construire le premier rendu; Streamlit les synchronise au rerun.
    point = np.array([
        st.session_state.get("cart-x", 2.6), st.session_state.get("cart-y", 1.8), st.session_state.get("cart-z", 2.2)
    ])
    _coordinate_card(
        "Cartésiennes", "Trois distances signées sur des axes fixes.", controls,
        lambda: cartesian_figure(
            st.session_state.get("cart-x", 2.6), st.session_state.get("cart-y", 1.8), st.session_state.get("cart-z", 2.2)
        ), point, f"(x, y, z) = ({point[0]:.1f}, {point[1]:.1f}, {point[2]:.1f}) m",
    )


def render_polar() -> None:
    point = polar_to_cartesian(st.session_state.get("polar-r", 3.4), st.session_state.get("polar-theta", 42))

    def controls():
        st.slider("Rayon r (m)", 0.0, 5.0, 3.4, 0.1, key="polar-r")
        st.slider("Angle orienté θ (°)", -180, 180, 42, 1, key="polar-theta")

    _coordinate_card(
        "Polaires", "Une distance et un angle orienté dans le plan xy.", controls,
        lambda: polar_figure(st.session_state.get("polar-r", 3.4), st.session_state.get("polar-theta", 42)),
        point, f"(r, θ) = ({st.session_state.get('polar-r', 3.4):.1f} m, {st.session_state.get('polar-theta', 42)}°)",
    )


def render_cylindrical() -> None:
    radius = st.session_state.get("cyl-rho", 3.0)
    phi = st.session_state.get("cyl-phi", 48)
    height = st.session_state.get("cyl-z", 2.4)
    point = cylindrical_to_cartesian(radius, phi, height)

    def controls():
        st.slider("Rayon ρ (m)", 0.0, 4.0, 3.0, 0.1, key="cyl-rho")
        st.slider("Azimut orienté φ (°)", -180, 180, 48, 1, key="cyl-phi")
        st.slider("Hauteur z (m)", -4.0, 4.0, 2.4, 0.1, key="cyl-z")

    _coordinate_card(
        "Cylindriques", "Des coordonnées polaires complétées par une hauteur.", controls,
        lambda: cylindrical_figure(
            st.session_state.get("cyl-rho", 3.0), st.session_state.get("cyl-phi", 48), st.session_state.get("cyl-z", 2.4)
        ), point, f"(ρ, φ, z) = ({radius:.1f} m, {phi}°, {height:.1f} m)",
    )


def render_spherical() -> None:
    radius = st.session_state.get("sph-r", 4.0)
    theta = st.session_state.get("sph-theta", 58)
    phi = st.session_state.get("sph-phi", 38)
    point = spherical_to_cartesian(radius, theta, phi)

    def controls():
        st.slider("Rayon r (m)", 0.0, 5.0, 4.0, 0.1, key="sph-r")
        st.slider("Angle polaire θ (°)", 0, 180, 58, 1, key="sph-theta")
        st.slider("Azimut orienté φ (°)", -180, 180, 38, 1, key="sph-phi")

    _coordinate_card(
        "Sphériques", "θ est mesuré depuis z; φ est mesuré dans xy depuis x.", controls,
        lambda: spherical_figure(
            st.session_state.get("sph-r", 4.0), st.session_state.get("sph-theta", 58), st.session_state.get("sph-phi", 38)
        ), point, f"(r, θ, φ) = ({radius:.1f} m, {theta}°, {phi}°)",
    )


def render_frenet() -> None:
    arc_length = st.session_state.get("frenet-s", 5.2)
    point, _, _, _ = frenet_frame(arc_length)

    def controls():
        st.slider("Abscisse curviligne s (m)", 0.0, 13.0, 5.2, 0.1, key="frenet-s")

    _coordinate_card(
        "Frenet", "Le repère tangent–normal se déplace avec le point de la courbe.", controls,
        lambda: frenet_figure(st.session_state.get("frenet-s", 5.2)), point, f"s = {arc_length:.1f} m",
    )


def render_coordinates() -> None:
    page_header(
        "GÉOMÉTRIE INTERACTIVE",
        "Systèmes de coordonnées",
        "Manipulez un point et observez comment les coordonnées, les vecteurs de base et la géométrie associée changent.",
    )
    tabs = st.tabs(["01  Cartésiennes", "02  Polaires", "03  Cylindriques", "04  Sphériques", "05  Frenet"])
    renderers = (render_cartesian, render_polar, render_cylindrical, render_spherical, render_frenet)
    for tab, renderer in zip(tabs, renderers, strict=True):
        with tab:
            renderer()


with st.sidebar:
    st.markdown('<div class="sidebar-brand"><span></span><strong>PH · MÉCANIQUE</strong></div>', unsafe_allow_html=True)
    simulation = st.radio(
        "Simulation",
        ["Cinématique 1D", "Systèmes de coordonnées"],
        label_visibility="collapsed",
    )
    st.divider()
    st.caption("Version Python · Streamlit + Plotly")

if simulation == "Cinématique 1D":
    render_kinematics()
else:
    render_coordinates()
