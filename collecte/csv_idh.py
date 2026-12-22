"""
Open data (CSV) : indice de développement humain (IDH), rapport 2026 du PNUD.
Le fichier a une ligne par pays et une colonne par année : hdi_1990, hdi_1991...
Nous gardons la ligne de l'Algérie et la transformons en une ligne par année.
"""

import csv

import config
import db


def collecter(conn):
    # 1. Télécharger. Le fichier est encodé en Latin-1, pas en UTF-8.
    reponse = config.telecharger(config.URL_IDH)
    config.garder_brut("idh.csv", reponse.content)
    lecteur = csv.DictReader(reponse.content.decode("latin-1").splitlines())

    # 2. Nettoyer : la ligne de l'Algérie, et seulement les colonnes hdi_AAAA.
    # hdi_1990 convient, mais pas hdi_f_1990 (IDH des femmes) ni hdi_rank_2025 (rang).
    colonnes = [c for c in lecteur.fieldnames if c.startswith("hdi_") and c[4:].isdigit()]
    algerie = next(ligne for ligne in lecteur if ligne["iso3"] == config.CODE_ISO3)
    valeurs = {int(c[4:]): float(algerie[c]) for c in colonnes if algerie[c]}

    # 3. Enregistrer
    total = db.enregistrer_mesures(conn, "IDH", valeurs, "PNUD, rapport 2026")
    return total, f"{len(colonnes) - len(valeurs)} années sans valeur"


if __name__ == "__main__":
    db.lancer("csv_idh", collecter)
