"""
Accès à MySQL : connexion, enregistrement des mesures annuelles et journal des collectes.
"""

import os
from datetime import datetime
from pathlib import Path

import pymysql
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def connexion():
    """Ouvre une connexion à la base avec le compte des scripts."""
    return pymysql.connect(
        host=os.getenv("MYSQL_HOST", "127.0.0.1"),
        port=int(os.getenv("MYSQL_PORT", "3306")),
        user=os.getenv("MYSQL_USER"),
        password=os.getenv("MYSQL_PASSWORD"),
        database=os.getenv("MYSQL_DB", "observatoire_algerie"),
        charset="utf8mb4",
    )


def enregistrer_mesures(conn, code, valeurs, source, remplacer=True):
    """
    Enregistre une série annuelle {année: valeur} dans la table mesure et renvoie le
    nombre de lignes ajoutées ou mises à jour. Avec remplacer=False, une année déjà
    présente est gardée telle quelle (id = id ne change rien).
    """
    if not valeurs:
        raise RuntimeError(f"{code} : aucune valeur reçue")
    if remplacer:
        si_existe = ("valeur = VALUES(valeur), source = VALUES(source),"
                     " date_collecte = VALUES(date_collecte)")
    else:
        si_existe = "id = id"

    maintenant = datetime.now()
    lignes = [(code, annee, valeur, source, maintenant) for annee, valeur in valeurs.items()]
    with conn.cursor() as curseur:
        nb = curseur.executemany(
            "INSERT INTO mesure (code_indicateur, annee, valeur, source, date_collecte)"
            " VALUES (%s, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE " + si_existe, lignes)
    print(f"  {code} : {len(valeurs)} valeurs, {min(valeurs)}-{max(valeurs)}")
    # MySQL compte 2 pour une ligne remplacée : on compte donc les lignes nous-mêmes.
    return len(lignes) if remplacer else nb


def lancer(nom_script, collecter):
    """
    Exécute une fonction de collecte et note son résultat dans journal_collecte.

    collecter(conn) fait tout le travail d'une source et renvoie (nombre de lignes, message).
    Si elle échoue, rien n'est enregistré à moitié : rollback() annule ses écritures.
    """
    print(f"[{nom_script}]")
    conn = connexion()
    curseur = conn.cursor()
    curseur.execute("INSERT INTO journal_collecte (script, debut) VALUES (%s, %s)",
                    (nom_script, datetime.now()))
    id_journal = curseur.lastrowid
    conn.commit()

    try:
        nb_lignes, message = collecter(conn)
        statut = "succes"
        conn.commit()
    except Exception as erreur:
        conn.rollback()
        nb_lignes, statut, message = 0, "erreur", str(erreur) or type(erreur).__name__

    curseur.execute(
        "UPDATE journal_collecte SET fin = %s, lignes_inserees = %s, statut = %s, message = %s"
        " WHERE id = %s",
        (datetime.now(), nb_lignes, statut, message[:500], id_journal))
    conn.commit()
    conn.close()
    print(f"  {statut} : {nb_lignes} lignes. {message}")
    return {"script": nom_script, "statut": statut, "lignes": nb_lignes, "message": message}
