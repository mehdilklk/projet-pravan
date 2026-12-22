"""
Réglages communs à tous les scripts de collecte : clé, adresses et téléchargement.
"""

import os
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

RACINE = Path(__file__).resolve().parent.parent
DOSSIER_BRUT = RACINE / "data" / "raw"   # données brutes, ignorées par git

# Les secrets sont lus dans le fichier .env, jamais écrits dans le code.
load_dotenv(RACINE / ".env")
EIA_API_KEY = os.getenv("EIA_API_KEY", "").strip()

# L'Algérie dans les différentes sources
CODE_ISO3 = "DZA"   # Banque mondiale, FMI, EIA et PNUD
CODE_ONU = 12       # comptes nationaux de l'ONU

# Adresses des sources (vérifiées dans docs/sources_et_hypotheses.md)
URL_BANQUE_MONDIALE = "https://api.worldbank.org/v2/country"
URL_DATA360 = "https://data360api.worldbank.org/data360/data"   # secours si la v2 est en panne
URL_FMI = "https://www.imf.org/external/datamapper/api/v1"
URL_ONU = "https://unstats.un.org/unsd/amaapi/api/Data/basic"
URL_EIA = "https://api.eia.gov/v2/international/data/"
URL_BRENT = "https://raw.githubusercontent.com/datasets/oil-prices/main/data/brent-daily.csv"
URL_PRIX_PETROLE = "https://ourworldindata.org/grapher/crude-oil-prices.csv"
URL_IDH = ("https://hdr.undp.org/sites/default/files/2026_HDR/"
           "HDR26_Composite_indices_complete_time_series.csv")

# Nous nous présentons clairement aux sites que nous interrogeons.
USER_AGENT = "MiniProjetUniversitaire/1.0 (collecte pedagogique ; python-requests)"
# Exception : l'EIA et le FMI refusent un nom personnalisé (erreur 403). Nous gardons
# pour eux celui de la bibliothèque, "python-requests/version".
USER_AGENT_STANDARD = requests.utils.default_user_agent()

PAUSE = 1        # secondes d'attente entre deux requêtes, pour ne pas surcharger les serveurs
NB_ESSAIS = 4    # nombre d'essais si le réseau ou le serveur a un problème


def telecharger(url, params=None, en_tetes=None, corps=None):
    """
    Télécharge une adresse et renvoie la réponse. Réessaie si le réseau échoue.
    Si corps est donné, il est envoyé en JSON avec une requête POST (API de l'ONU).
    """
    en_tetes = {"User-Agent": USER_AGENT, **(en_tetes or {})}
    methode = "POST" if corps else "GET"
    for essai in range(1, NB_ESSAIS + 1):
        try:
            reponse = requests.request(methode, url, params=params, json=corps,
                                       headers=en_tetes, timeout=60)
            # Erreur 4xx : la demande est mauvaise (page absente, clé refusée), réessayer ne
            # sert à rien. Sauf 429, "trop de requêtes" : il suffit d'attendre un peu.
            if 400 <= reponse.status_code < 500 and reponse.status_code != 429:
                raise RuntimeError(f"{url[:120]} a répondu {reponse.status_code}")
            reponse.raise_for_status()   # 429 ou erreur 5xx du serveur : on réessaie
            return reponse
        except requests.RequestException as erreur:
            print(f"  essai {essai}/{NB_ESSAIS} raté : {type(erreur).__name__}")
            if essai == NB_ESSAIS:
                raise RuntimeError(f"{url[:120]} ne répond pas ({type(erreur).__name__})") from erreur
            time.sleep(5 * essai)        # on attend un peu plus longtemps à chaque fois


def garder_brut(nom_fichier, contenu):
    """Garde une copie des données brutes (octets) dans data/raw/."""
    DOSSIER_BRUT.mkdir(parents=True, exist_ok=True)
    (DOSSIER_BRUT / nom_fichier).write_bytes(contenu)
