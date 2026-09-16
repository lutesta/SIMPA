# Simulations de mécanique — version Python

Cette version autonome reprend les deux simulations de l'application originale :

- cinématique 1D avec accélération constante ou fonction personnalisée ;
- coordonnées cartésiennes, polaires, cylindriques, sphériques et repère de Frenet.

L'interface utilise **Streamlit**, les figures interactives **Plotly**, et les calculs **NumPy/SymPy**.

## Installation

Depuis ce dossier :

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

## Lancement local

```bash
streamlit run app.py
```

L'application s'ouvre normalement à l'adresse <http://localhost:8501>.

## Tests

```bash
python -m pip install -r requirements-dev.txt
pytest
```

## Publication sur le web

Le dossier peut être placé sur GitHub puis publié avec **Streamlit Community Cloud**. Dans le formulaire de déploiement, indiquer `app.py` comme fichier principal. Les dépendances sont automatiquement lues depuis `requirements.txt`.
