"""
Open data (CSV) : prix quotidien du Brent, données de l'EIA republiées par DataHub.
Le fichier a deux colonnes : Date (AAAA-MM-JJ) et Price (dollars par baril).
"""

import csv

import config
import db


def collecter(conn):
    # 1. Télécharger
    reponse = config.telecharger(config.URL_BRENT)
    config.garder_brut("brent-daily.csv", reponse.content)

    # 2. Nettoyer : on garde les lignes qui ont une date et un prix
    lignes = []
    ignorees = 0
    for ligne in csv.DictReader(reponse.text.splitlines()):
        if ligne["Date"] and ligne["Price"]:
            lignes.append((ligne["Date"], float(ligne["Price"])))
        else:
            ignorees += 1
    if not lignes:
        raise RuntimeError("aucun prix trouvé dans le fichier")

    # 3. Enregistrer : si la date existe déjà, son prix est mis à jour
    with conn.cursor() as curseur:
        curseur.executemany(
            "INSERT INTO prix_brent (date_prix, prix_usd) VALUES (%s, %s)"
            " ON DUPLICATE KEY UPDATE prix_usd = VALUES(prix_usd)",
            lignes)

    return len(lignes), f"du {lignes[0][0]} au {lignes[-1][0]}, {ignorees} lignes vides ignorées"


if __name__ == "__main__":
    db.lancer("csv_brent", collecter)
