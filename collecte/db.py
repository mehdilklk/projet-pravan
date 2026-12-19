"""
Accès à MySQL : connexion, liste des pays et journal des collectes.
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
        database=os.getenv("MYSQL_DB", "observatoire_petrole"),
        charset="utf8mb4",
    )


def codes_pays(conn):
    """Renvoie l'ensemble des codes ISO3 des 54 pays, lus dans la table pays."""
    with conn.cursor() as curseur:
        curseur.execute("SELECT code_iso3 FROM pays")
        return {ligne[0] for ligne in curseur.fetchall()}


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
