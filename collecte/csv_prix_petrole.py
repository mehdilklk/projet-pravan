"""
Open data (CSV) : prix annuel du pétrole depuis 1861, données de l'Energy Institute
republiées par Our World in Data. Il complète le Brent quotidien, qui commence en 1987.
"""

import csv

import config
import db

METRES_CUBES_PAR_BARIL = 0.158987294928
PREMIERE_ANNEE = 1960          # début de nos autres séries


def collecter(conn):
    # 1. Télécharger. Le fichier a quatre colonnes : pays, code, année, prix.
    reponse = config.telecharger(config.URL_PRIX_PETROLE)
    config.garder_brut("prix_petrole.csv", reponse.content)

    # 2. Nettoyer : le prix est en dollars par mètre cube, on le convertit en dollars par baril
    valeurs = {}
    lecteur = csv.DictReader(reponse.text.splitlines())
    colonne_prix = lecteur.fieldnames[-1]
    for ligne in lecteur:
        annee = int(ligne["Year"])
        if annee >= PREMIERE_ANNEE and ligne[colonne_prix]:
            valeurs[annee] = round(float(ligne[colonne_prix]) * METRES_CUBES_PAR_BARIL, 2)

    # 3. Enregistrer
    total = db.enregistrer_mesures(conn, "PRIX_PETROLE", valeurs,
                                   "Energy Institute (Our World in Data)")
    return total, "converti en dollars par baril"


if __name__ == "__main__":
    db.lancer("csv_prix_petrole", collecter)
