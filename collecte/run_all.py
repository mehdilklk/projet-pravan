"""
Lance toute la collecte, une source après l'autre, puis affiche un résumé.
Si une source échoue, les autres sont quand même collectées.

Lancement : python collecte/run_all.py
"""

import sys

import api_banque_mondiale
import api_eia
import api_fmi
import api_onu
import csv_brent
import csv_idh
import csv_prix_petrole
import db
import scraping_wikipedia

SCRIPTS = [
    ("api_banque_mondiale", api_banque_mondiale.collecter),
    ("api_fmi", api_fmi.collecter),
    ("api_onu", api_onu.collecter),
    ("api_eia", api_eia.collecter),
    ("csv_brent", csv_brent.collecter),
    ("csv_prix_petrole", csv_prix_petrole.collecter),
    ("csv_idh", csv_idh.collecter),
    ("scraping_wikipedia", scraping_wikipedia.collecter),
]

if __name__ == "__main__":
    resultats = [db.lancer(nom, collecter) for nom, collecter in SCRIPTS]

    print("\nRésumé")
    for r in resultats:
        print(f"  {r['script']:<22} {r['statut']:<8} {r['lignes']:>6} lignes")
    nb_erreurs = sum(r["statut"] == "erreur" for r in resultats)
    print(f"  {len(resultats) - nb_erreurs} sources sur {len(resultats)} collectées")

    # Code de sortie : 0 si tout va bien, 1 si une source a échoué
    sys.exit(1 if nb_erreurs else 0)
