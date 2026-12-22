"""
API REST : part de l'industrie manufacturière dans le PIB, comptes nationaux de l'ONU.

La série de la Banque mondiale commence en 1999 et a une rupture en 2001. Celle de l'ONU
donne les mêmes valeurs depuis 2001, mais elle remonte à 1970 et n'a pas de rupture.
"""

import time
from datetime import date

import config
import db

SERIE_PIB = 2                 # PIB en dollars courants
SERIE_VALEUR_AJOUTEE = 22     # valeur ajoutée par activité, en dollars courants
ACTIVITE_INDUSTRIE = 12       # industrie manufacturière (classification ISIC, section D)


def lire_serie(serie):
    """Télécharge une série de l'ONU pour l'Algérie, de 1970 à aujourd'hui."""
    corps = {"paramCodes": [config.CODE_ONU], "years": list(range(1970, date.today().year + 1))}
    reponse = config.telecharger(f"{config.URL_ONU}/{serie}", corps=corps)
    config.garder_brut(f"onu_{serie}.json", reponse.content)
    time.sleep(config.PAUSE)
    return reponse.json()


def collecter(conn):
    # 1. Télécharger le PIB et la valeur ajoutée de l'industrie
    pib = {obs["fiscalYear"]: obs["observationValue"] for obs in lire_serie(SERIE_PIB)}
    industrie = {obs["fiscalYear"]: obs["observationValue"]
                 for obs in lire_serie(SERIE_VALEUR_AJOUTEE)
                 if obs["itemId"] == ACTIVITE_INDUSTRIE}

    # 2. Calculer la part de l'industrie dans le PIB, en %
    parts = {annee: 100 * valeur / pib[annee]
             for annee, valeur in industrie.items() if valeur and pib.get(annee)}

    # 3. Enregistrer
    total = db.enregistrer_mesures(conn, "INDUSTRIE_ONU", parts, "ONU (comptes nationaux)")
    return total, "part calculée : valeur ajoutée de l'industrie divisée par le PIB"


if __name__ == "__main__":
    db.lancer("api_onu", collecter)
