"""
API REST : production, consommation et exportations de pétrole et de gaz de l'Algérie,
API v2 de l'EIA (agence américaine d'information sur l'énergie). Clé gratuite obligatoire.
"""

import json
import time
from datetime import datetime

import config
import db

PETROLE, GAZ = "milliers de barils par jour", "milliards de m3"

# Produit, flux, code du produit, code de l'activité et unité demandés à l'EIA, unité en base.
# Pour la production de pétrole, nous prenons tous les liquides (53) et pas le brut seul (57) :
# la série du brut oublie les condensats en 1984 et de 1992 à 2002, d'où de fausses chutes.
SERIES = [
    ("petrole", "production", "53", "1", "TBPD", PETROLE),
    ("petrole", "consommation", "5", "2", "TBPD", PETROLE),
    ("gaz", "production", "26", "1", "BCM", GAZ),
    ("gaz", "consommation", "26", "2", "BCM", GAZ),
    ("gaz", "exportations", "26", "4", "BCM", GAZ),
]


def telecharger_serie(code_produit, code_activite, unite):
    """Télécharge une série annuelle. Elle a moins de 100 lignes, donc une seule page."""
    return config.telecharger(
        config.URL_EIA,
        params={
            "frequency": "annual",
            "data[0]": "value",
            "facets[countryRegionId][]": config.CODE_ISO3,
            "facets[productId][]": code_produit,
            "facets[activityId][]": code_activite,
            "facets[unit][]": unite,
            "sort[0][column]": "period",
            "sort[0][direction]": "asc",
        },
        # La clé passe dans un en-tête et pas dans l'adresse : elle ne peut donc pas
        # apparaître dans un message d'erreur ni dans le journal.
        en_tetes={"X-Api-Key": config.EIA_API_KEY, "User-Agent": config.USER_AGENT_STANDARD},
    ).json()["response"]["data"]


def collecter(conn):
    if not config.EIA_API_KEY:
        raise RuntimeError("EIA_API_KEY est vide dans .env"
                           " (clé gratuite : https://www.eia.gov/opendata/register.php)")

    maintenant = datetime.now()
    lignes, brut = [], []
    for produit, flux, code_produit, code_activite, unite_eia, unite in SERIES:
        # 1. Télécharger
        observations = telecharger_serie(code_produit, code_activite, unite_eia)
        brut += observations

        # 2. Nettoyer : on ignore les années sans valeur (vide, ou un code comme "NA")
        serie = []
        for obs in observations:
            try:
                valeur = float(obs["value"])
            except (TypeError, ValueError):
                continue
            serie.append((int(obs["period"]), produit, flux, valeur, unite, "EIA (API v2)", maintenant))
        if not serie:
            raise RuntimeError(f"{produit}, {flux} : aucune valeur reçue")
        print(f"  {produit}, {flux} : {len(serie)} valeurs, {serie[0][0]}-{serie[-1][0]}")
        lignes += serie
        time.sleep(config.PAUSE)
    config.garder_brut("eia_energie.json", json.dumps(brut).encode("utf-8"))

    # 3. Enregistrer
    with conn.cursor() as curseur:
        curseur.executemany(
            "INSERT INTO energie (annee, produit, flux, valeur, unite, source, date_collecte)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s)"
            " ON DUPLICATE KEY UPDATE valeur = VALUES(valeur), unite = VALUES(unite),"
            " source = VALUES(source), date_collecte = VALUES(date_collecte)",
            lignes)

    return len(lignes), f"{len(SERIES)} séries de pétrole et de gaz"


if __name__ == "__main__":
    db.lancer("api_eia", collecter)
