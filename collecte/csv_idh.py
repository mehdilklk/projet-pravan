"""
Open data (CSV) : indice de développement humain (IDH), rapport 2026 du PNUD.
Le fichier a une ligne par pays et une colonne par année : hdi_1990, hdi_1991...
Nous le transformons en une ligne par pays et par année.
"""

import csv
from datetime import datetime

import config
import db


def collecter(conn):
    # 1. Télécharger. Le fichier est encodé en Latin-1, pas en UTF-8.
    reponse = config.telecharger(config.URL_IDH)
    config.garder_brut("idh.csv", reponse.content)
    texte = reponse.content.decode("latin-1")

    # 2. Nettoyer : seulement les 54 pays, seulement les colonnes hdi_AAAA
    pays = db.codes_pays(conn)
    maintenant = datetime.now()
    lignes = []
    manquantes = 0
    lecteur = csv.DictReader(texte.splitlines())
    # hdi_1990 convient, mais pas hdi_f_1990 (IDH des femmes) ni hdi_rank_2025 (rang)
    colonnes = [c for c in lecteur.fieldnames if c.startswith("hdi_") and c[4:].isdigit()]
    for ligne in lecteur:
        if ligne["iso3"] not in pays:
            continue
        for colonne in colonnes:
            if ligne[colonne]:
                lignes.append((ligne["iso3"], "IDH", int(colonne[4:]), float(ligne[colonne]),
                               "PNUD, rapport 2026", maintenant))
            else:
                manquantes += 1
    if not lignes:
        raise RuntimeError("aucun IDH trouvé : la structure du fichier a peut-être changé")

    # 3. Enregistrer
    with conn.cursor() as curseur:
        curseur.executemany(
            "INSERT INTO mesure (code_iso3, code_indicateur, annee, valeur, source, date_collecte)"
            " VALUES (%s, %s, %s, %s, %s, %s)"
            " ON DUPLICATE KEY UPDATE valeur = VALUES(valeur), source = VALUES(source),"
            " date_collecte = VALUES(date_collecte)",
            lignes)

    nb_pays = len({ligne[0] for ligne in lignes})
    return len(lignes), f"{nb_pays} pays, {len(colonnes)} années, {manquantes} valeurs absentes"


if __name__ == "__main__":
    db.lancer("csv_idh", collecter)
