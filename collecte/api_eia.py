"""
API REST : production annuelle de pétrole brut par pays, API v2 de l'EIA
(agence américaine d'information sur l'énergie). Une clé gratuite est obligatoire.
"""

import json
import time
from datetime import datetime

import requests

import config
import db

LIGNES_PAR_PAGE = 5000   # maximum accepté par l'API


def telecharger_production(pays):
    """Télécharge toutes les pages de la production annuelle pour la liste de pays."""
    observations = []
    total = 1
    while len(observations) < total:
        reponse = config.telecharger(
            config.URL_EIA,
            params={
                "frequency": "annual",
                "data[0]": "value",
                "facets[productId][]": "57",      # pétrole brut et condensats
                "facets[activityId][]": "1",      # production
                "facets[unit][]": "TBPD",         # milliers de barils par jour
                "facets[countryRegionId][]": sorted(pays),
                "sort[0][column]": "period",
                "sort[0][direction]": "asc",
                "sort[1][column]": "countryRegionId",
                "sort[1][direction]": "asc",
                "offset": len(observations),
                "length": LIGNES_PAR_PAGE,
            },
            # La clé passe dans un en-tête et pas dans l'adresse : elle ne peut donc pas
            # apparaître dans un message d'erreur ni dans le journal.
            # Le pare-feu de l'EIA refuse notre User-Agent personnalisé (erreur 403) : nous
            # gardons donc ici celui de la bibliothèque, "python-requests/version".
            en_tetes={"X-Api-Key": config.EIA_API_KEY,
                      "User-Agent": requests.utils.default_user_agent()},
        ).json()["response"]
        total = int(reponse["total"])
        if not reponse["data"]:
            raise RuntimeError(f"{len(observations)} lignes reçues sur {total}")
        observations += reponse["data"]
        time.sleep(config.PAUSE)
    return observations


def collecter(conn):
    if not config.EIA_API_KEY:
        raise RuntimeError("EIA_API_KEY est vide dans .env"
                           " (clé gratuite : https://www.eia.gov/opendata/register.php)")

    # 1. Télécharger
    pays = db.codes_pays(conn)
    observations = telecharger_production(pays)
    config.garder_brut("eia_production.json", json.dumps(observations).encode("utf-8"))

    # 2. Nettoyer : convertir les milliers de barils par jour en barils par jour
    maintenant = datetime.now()
    lignes = []
    sans_valeur = 0
    for obs in observations:
        try:
            milliers = float(obs["value"])
        except (TypeError, ValueError):   # valeur absente, ou un code comme "NA"
            sans_valeur += 1
            continue
        lignes.append((obs["countryRegionId"], int(obs["period"]), round(milliers * 1000),
                       "EIA (API v2)", maintenant))
    if not lignes:
        raise RuntimeError("aucune production reçue")

    # 3. Enregistrer
    with conn.cursor() as curseur:
        curseur.executemany(
            "INSERT INTO production (code_iso3, annee, barils_jour, source, date_collecte)"
            " VALUES (%s, %s, %s, %s, %s)"
            " ON DUPLICATE KEY UPDATE barils_jour = VALUES(barils_jour),"
            " date_collecte = VALUES(date_collecte)",
            lignes)

    annees = [ligne[1] for ligne in lignes]
    nb_pays = len({ligne[0] for ligne in lignes})
    return len(lignes), (f"{nb_pays} pays, {min(annees)}-{max(annees)},"
                         f" {sans_valeur} lignes sans valeur ignorées")


if __name__ == "__main__":
    db.lancer("api_eia", collecter)
