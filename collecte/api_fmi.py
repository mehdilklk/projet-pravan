"""
API REST : chômage et solde courant de l'Algérie, lus sur l'API DataMapper du FMI.
Ces deux séries n'ont pas de trou depuis 1980, contrairement à celles de la Banque mondiale.
"""

import time
from datetime import date

import config
import db

# Code du FMI -> code dans notre base
SERIES = {
    "LUR": "CHOMAGE_FMI",              # chômage (% de la population active)
    "BCA_NGDPD": "SOLDE_COURANT_FMI",  # solde courant (% du PIB)
}


def collecter(conn):
    total = 0
    for code_fmi, code in SERIES.items():
        # 1. Télécharger
        reponse = config.telecharger(f"{config.URL_FMI}/{code_fmi}/{config.CODE_ISO3}",
                                     en_tetes={"User-Agent": config.USER_AGENT_STANDARD})
        config.garder_brut(f"fmi_{code_fmi}.json", reponse.content)
        valeurs = reponse.json()["values"][code_fmi][config.CODE_ISO3]

        # 2. Nettoyer : le FMI publie aussi des prévisions. On s'arrête à la dernière année finie.
        derniere_annee = date.today().year - 1
        valeurs = {int(annee): float(v) for annee, v in valeurs.items()
                   if v is not None and int(annee) <= derniere_annee}

        # 3. Enregistrer
        total += db.enregistrer_mesures(conn, code, valeurs, "FMI (API DataMapper)")
        time.sleep(config.PAUSE)

    return total, f"{len(SERIES)} séries, prévisions écartées"


if __name__ == "__main__":
    db.lancer("api_fmi", collecter)
