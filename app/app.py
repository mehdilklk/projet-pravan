"""
Serveur Flask : sert la page unique de l'application et l'API REST (JSON).

    GET /                                   page de l'application
    GET /api/indicateurs                    liste des indicateurs annuels
    GET /api/series?indicateurs=IDH,PRIX_PETROLE&debut=1990&fin=2025
    GET /api/brent?granularite=annuelle     ou mensuelle
    GET /api/energie?produit=petrole&flux=production
                                            produit : petrole, gaz
                                            flux : production, consommation, exportations
    GET /api/evenements                     repères affichés sur les courbes
    GET /api/hypotheses/h1                  ou h2, h3, h4
    GET /api/stats                          chiffres clés de la page d'accueil
    GET /api/collecte/journal               dernières collectes

Toutes les réponses ont la même forme :
    succès : {"data": ..., "meta": {...}}
    erreur : {"erreur": {"code": 400, "message": "..."}}

Lancement, depuis la racine du projet : flask --app app/app.py run
"""

import sys
from pathlib import Path

import pymysql
from flask import Flask, abort, jsonify, render_template, request
from werkzeug.exceptions import HTTPException

# Permet d'importer les dossiers voisins collecte/ et analyse/
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from analyse.hypotheses import calcul_h1, calcul_h2, calcul_h3, calcul_h4
from collecte.db import connexion

app = Flask(__name__)
app.json.ensure_ascii = False   # garde les accents lisibles dans le JSON
app.json.sort_keys = False      # garde l'ordre des champs tel que nous l'écrivons

ANNEE_MIN, ANNEE_MAX = 1960, 2100
PRODUITS = ("petrole", "gaz")
FLUX = ("production", "consommation", "exportations")
CALCULS = {"h1": calcul_h1, "h2": calcul_h2, "h3": calcul_h3, "h4": calcul_h4}


# --- Outils -----------------------------------------------------------------

def lire(sql, parametres=()):
    """Exécute une requête SELECT paramétrée. Renvoie une liste de dictionnaires."""
    conn = connexion()
    try:
        with conn.cursor(pymysql.cursors.DictCursor) as curseur:
            curseur.execute(sql, parametres)
            return curseur.fetchall()
    finally:
        conn.close()


def reponse(data, **meta):
    """Réponse JSON commune à toutes les routes."""
    return jsonify({"data": data, "meta": meta})


def parametre_choix(nom, choix):
    """Lit un paramètre qui doit être une des valeurs autorisées."""
    valeur = request.args.get(nom)
    if valeur not in choix:
        abort(400, f"Le paramètre '{nom}' doit valoir : " + ", ".join(choix))
    return valeur


def parametre_periode():
    """Lit ?debut=1970&fin=2025 et vérifie que ce sont des années dans le bon ordre."""
    annees = []
    for nom, defaut in (("debut", ANNEE_MIN), ("fin", ANNEE_MAX)):
        texte = request.args.get(nom, str(defaut))
        if not (texte.isascii() and texte.isdigit() and ANNEE_MIN <= int(texte) <= ANNEE_MAX):
            abort(400, f"Le paramètre '{nom}' doit être une année entre {ANNEE_MIN} et {ANNEE_MAX}")
        annees.append(int(texte))
    if annees[0] > annees[1]:
        abort(400, "'debut' doit être inférieur ou égal à 'fin'")
    return annees


# --- Page de l'application ----------------------------------------------------

@app.get("/")
def accueil():
    return render_template("index.html")


# --- API : données ------------------------------------------------------------

@app.get("/api/indicateurs")
def api_indicateurs():
    lignes = lire(
        "SELECT i.code, i.libelle, i.unite, i.source, MIN(m.annee) AS debut, MAX(m.annee) AS fin,"
        " COUNT(m.annee) AS nb_annees"
        " FROM indicateur i LEFT JOIN mesure m ON m.code_indicateur = i.code"
        " GROUP BY i.code, i.libelle, i.unite, i.source ORDER BY i.libelle")
    return reponse(lignes, nombre=len(lignes))


@app.get("/api/series")
def api_series():
    codes = [c.strip() for c in request.args.get("indicateurs", "").split(",") if c.strip()]
    if not codes:
        abort(400, "Le paramètre 'indicateurs' est obligatoire, par exemple ?indicateurs=IDH,PRIX_PETROLE")
    debut, fin = parametre_periode()

    # PyMySQL transforme la liste de codes en ('IDH','PRIX_PETROLE') en protégeant chaque valeur
    connus = {i["code"]: i for i in lire(
        "SELECT code, libelle, unite, source FROM indicateur WHERE code IN %s", (codes,))}
    inconnus = [c for c in codes if c not in connus]
    if inconnus:
        abort(400, "Indicateur inconnu : " + ", ".join(inconnus) + " (liste : /api/indicateurs)")

    lignes = lire(
        "SELECT code_indicateur, annee, valeur FROM mesure"
        " WHERE code_indicateur IN %s AND annee BETWEEN %s AND %s ORDER BY annee", (codes, debut, fin))
    series = [{**connus[code], "points": [{"annee": l["annee"], "valeur": l["valeur"]}
                                          for l in lignes if l["code_indicateur"] == code]}
              for code in dict.fromkeys(codes)]   # sans répétition, dans l'ordre demandé
    return reponse(series, pays="Algérie", nombre=len(lignes))


@app.get("/api/brent")
def api_brent():
    granularite = request.args.get("granularite", "annuelle")
    if granularite == "annuelle":
        # nb_jours permet de signaler les années incomplètes (1987 et l'année en cours)
        lignes = lire("SELECT annee AS periode, prix_moyen AS valeur, nb_jours"
                      " FROM prix_brent_annuel ORDER BY annee")
    elif granularite == "mensuelle":
        # %% s'écrit double car % seul est réservé aux paramètres
        lignes = lire("SELECT DATE_FORMAT(date_prix, '%%Y-%%m') AS periode,"
                      " ROUND(AVG(prix_usd), 2) AS valeur, COUNT(*) AS nb_jours"
                      " FROM prix_brent GROUP BY periode ORDER BY periode", ())
    else:
        abort(400, "Le paramètre 'granularite' doit valoir annuelle ou mensuelle")
    for ligne in lignes:
        ligne["valeur"] = float(ligne["valeur"])   # MySQL renvoie un Decimal
    return reponse(lignes, granularite=granularite, libelle="Prix moyen du Brent",
                   unite="dollars par baril", source="EIA, via DataHub", nombre=len(lignes))


@app.get("/api/energie")
def api_energie():
    produit, flux = parametre_choix("produit", PRODUITS), parametre_choix("flux", FLUX)
    lignes = lire("SELECT annee, valeur, unite, source FROM energie"
                  " WHERE produit = %s AND flux = %s ORDER BY annee", (produit, flux))
    if not lignes:
        abort(404, "Pas de données dans la base pour ce produit et ce flux")
    return reponse([{"annee": l["annee"], "valeur": l["valeur"]} for l in lignes],
                   produit=produit, flux=flux, unite=lignes[0]["unite"], source=lignes[0]["source"],
                   nombre=len(lignes))


@app.get("/api/evenements")
def api_evenements():
    lignes = lire("SELECT annee, titre, description, choc, texte_brut AS preuve, source"
                  " FROM evenement ORDER BY annee")
    for ligne in lignes:
        ligne["choc"] = bool(ligne["choc"])   # MySQL renvoie 0 ou 1
    return reponse(lignes, nombre=len(lignes), source="Wikipédia")


# --- API : analyses et suivi ----------------------------------------------------

@app.get("/api/hypotheses/<nom>")
def api_hypotheses(nom):
    if nom not in CALCULS:
        abort(404, "Hypothèse inconnue : choisir h1, h2, h3 ou h4")
    conn = connexion()
    try:
        resultat = CALCULS[nom](conn)
    finally:
        conn.close()
    return reponse(resultat, hypothese=nom.upper(),
                   source="Calculs du projet, données Banque mondiale, FMI, ONU, EIA et Energy Institute")


@app.get("/api/stats")
def api_stats():
    # Dernière valeur connue de chaque indicateur utile à la page d'accueil
    codes = ["NY.GDP.PETR.RT.ZS", "NY.GDP.NGAS.RT.ZS", "TX.VAL.FUEL.ZS.UN", "PRIX_PETROLE", "SP.POP.TOTL"]
    dernieres = lire(
        "SELECT m.code_indicateur, m.annee, m.valeur, i.unite, i.source FROM mesure m"
        " JOIN indicateur i ON i.code = m.code_indicateur"
        " WHERE m.code_indicateur IN %s AND m.annee ="
        " (SELECT MAX(annee) FROM mesure WHERE code_indicateur = m.code_indicateur)", (codes,))
    energie = lire(
        "SELECT produit, flux, annee, valeur, unite FROM energie e WHERE annee ="
        " (SELECT MAX(annee) FROM energie WHERE produit = e.produit AND flux = e.flux)")
    wikipedia = lire("SELECT donnee, valeur, unite, rang, nb_pays, periode, url_page"
                     " FROM scraping_wikipedia ORDER BY id")
    lignes = lire(
        "SELECT (SELECT COUNT(*) FROM mesure) AS mesures, (SELECT COUNT(*) FROM energie) AS energie,"
        " (SELECT COUNT(*) FROM prix_brent) AS prix_brent,"
        " (SELECT COUNT(*) FROM scraping_wikipedia) AS chiffres_wikipedia,"
        " (SELECT COUNT(*) FROM evenement) AS evenements")[0]
    derniere = lire("SELECT MAX(fin) AS fin FROM journal_collecte WHERE statut = 'succes'")[0]["fin"]
    return reponse({
        "indicateurs": {l.pop("code_indicateur"): l for l in dernieres},
        "energie": {f"{l['produit']}_{l['flux']}": {"annee": l["annee"], "valeur": l["valeur"],
                                                  "unite": l["unite"]} for l in energie},
        "wikipedia": {l.pop("donnee"): l for l in wikipedia},
        "lignes_collectees": {**lignes, "total": sum(lignes.values())},
        "derniere_collecte": derniere.isoformat() if derniere else None,
    }, nombre_de_sources=8)


@app.get("/api/collecte/journal")
def api_journal():
    lignes = lire("SELECT id, script, debut, fin, lignes_inserees, statut, message"
                  " FROM journal_collecte ORDER BY id DESC LIMIT 50")
    for ligne in lignes:
        for champ in ("debut", "fin"):
            ligne[champ] = ligne[champ].isoformat() if ligne[champ] else None
    return reponse(lignes, nombre=len(lignes), ordre="de la plus récente à la plus ancienne")


# --- Erreurs : toujours en JSON, jamais de détail technique pour le visiteur -----

@app.errorhandler(HTTPException)
def erreur_http(erreur):
    messages = {404: "Adresse inconnue", 405: "Seule la méthode GET est acceptée",
                500: "Erreur interne du serveur"}
    message = erreur.description
    if message == type(erreur).description:          # texte anglais par défaut de Flask
        message = messages.get(erreur.code, message)
    return jsonify({"erreur": {"code": erreur.code, "message": message}}), erreur.code


@app.errorhandler(pymysql.MySQLError)
def erreur_base(erreur):
    app.logger.error("Erreur MySQL : %s", erreur)    # le détail reste dans le terminal
    return jsonify({"erreur": {"code": 503, "message": "La base de données ne répond pas"}}), 503


if __name__ == "__main__":
    app.run()
