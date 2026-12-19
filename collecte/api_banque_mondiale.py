"""
API REST : indicateurs économiques de la Banque mondiale.

Source principale : l'API v2. Elle a été en panne pendant le projet, donc le script
passe à Data360, l'autre API officielle, si la v2 ne répond pas. Data360 donne les mêmes
indicateurs, mais dans une version moins récente : ses valeurs complètent la base, sans
jamais remplacer celles de la v2.
"""

import json
import time
from datetime import datetime

import config
import db

INDICATEURS = [
    "NY.GDP.PETR.RT.ZS",   # rente pétrolière (% du PIB)
    "NY.GDP.MKTP.KD.ZG",   # croissance du PIB (% par an)
    "NY.GDP.PCAP.CD",      # PIB par habitant (dollars courants)
    "NY.GDP.PCAP.PP.KD",   # PIB par habitant en parité de pouvoir d'achat
]

SOURCE_V2 = "Banque mondiale (API v2)"
SOURCE_DATA360 = "Banque mondiale (API Data360)"

INSERTION = ("INSERT INTO mesure (code_iso3, code_indicateur, annee, valeur, source, date_collecte)"
             " VALUES (%s, %s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE ")
# v2 : une ligne déjà présente est mise à jour.
SQL_V2 = INSERTION + ("valeur = VALUES(valeur), source = VALUES(source),"
                      " date_collecte = VALUES(date_collecte)")
# Data360 : une ligne déjà présente est gardée telle quelle (id = id ne change rien).
SQL_DATA360 = INSERTION + "id = id"


def lire_v2(code, pays):
    """Lit un indicateur avec l'API v2. Renvoie une liste (code ISO3, année, valeur)."""
    url = f"{config.URL_BANQUE_MONDIALE}/{';'.join(sorted(pays))}/indicator/{code}"
    resultat = []
    page, nb_pages = 1, 1
    # Pagination : la réponse est [infos, observations], et infos donne le nombre de pages.
    while page <= nb_pages:
        reponse = config.telecharger(url, {"format": "json", "per_page": 1000, "page": page})
        config.garder_brut(f"banque_mondiale_{code}_page{page}.json", reponse.content)
        donnees = reponse.json()
        if len(donnees) < 2 or not donnees[1]:
            raise RuntimeError(f"{code} : réponse inattendue de l'API v2")
        infos, observations = donnees
        nb_pages = infos["pages"]
        for obs in observations:
            resultat.append((obs["countryiso3code"], int(obs["date"]), obs["value"]))
        page += 1
        time.sleep(config.PAUSE)
    return resultat


def lire_data360(code, pays):
    """Même chose avec l'API Data360, utilisée en secours."""
    observations = []
    total = 1
    # Pagination : "count" est le nombre total de lignes, "skip" le nombre à sauter.
    while len(observations) < total:
        donnees = config.telecharger(config.URL_DATA360, {
            "DATABASE_ID": "WB_WDI",
            "INDICATOR": "WB_WDI_" + code.replace(".", "_"),
            "REF_AREA": ",".join(sorted(pays)),
            "skip": len(observations),
        }).json()
        total = donnees["count"]
        if not donnees["value"]:
            raise RuntimeError(f"{code} : {len(observations)} lignes reçues sur {total}")
        observations += donnees["value"]
        time.sleep(config.PAUSE)
    config.garder_brut(f"data360_{code}.json", json.dumps(observations).encode("utf-8"))
    return [(obs["REF_AREA"], int(obs["TIME_PERIOD"]), obs["OBS_VALUE"]) for obs in observations]


def collecter(conn):
    pays = db.codes_pays(conn)

    # 1. Télécharger les quatre indicateurs, tous avec la même API pour ne pas
    #    mélanger deux versions des données.
    try:
        source, sql = SOURCE_V2, SQL_V2
        donnees = {code: lire_v2(code, pays) for code in INDICATEURS}
    except (RuntimeError, ValueError) as erreur:   # panne, ou réponse illisible
        print(f"  API v2 indisponible ({erreur}), passage à Data360")
        source, sql = SOURCE_DATA360, SQL_DATA360
        donnees = {code: lire_data360(code, pays) for code in INDICATEURS}

    total, details = 0, []
    maintenant = datetime.now()
    for code, observations in donnees.items():
        # 2. Nettoyer : on ignore les années sans valeur
        lignes = [(iso3, code, annee, float(valeur), source, maintenant)
                  for iso3, annee, valeur in observations
                  if iso3 in pays and valeur is not None]
        if not lignes:
            raise RuntimeError(f"{code} : aucune valeur reçue")

        # 3. Enregistrer. Avec Data360, seules les lignes absentes de la base sont ajoutées.
        with conn.cursor() as curseur:
            nb_ajoutees = curseur.executemany(sql, lignes)
        nb = len(lignes) if source == SOURCE_V2 else nb_ajoutees

        annees = [ligne[2] for ligne in lignes]
        print(f"  {code} : {len(lignes)} valeurs reçues, {min(annees)}-{max(annees)}")
        total += nb
        details.append(f"{code} {nb}")

    return total, f"{source} : " + ", ".join(details)


if __name__ == "__main__":
    db.lancer("api_banque_mondiale", collecter)
