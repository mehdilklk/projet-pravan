"""
Serveur Flask : sert la page unique de l'application et l'API REST (JSON).

    GET /                                   page de l'application
    GET /api/pays?statut=historique         liste des pays
    GET /api/indicateurs                    liste des indicateurs
    GET /api/series?pays=DZA,NGA&indicateur=IDH&debut=2000&fin=2021
    GET /api/production?pays=DZA,NGA&debut=2000&fin=2025
    GET /api/brent?granularite=annuelle     ou mensuelle
    GET /api/hypotheses/h1                  ou h2, h3
    GET /api/stats                          chiffres de la page d'accueil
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

from analyse.hypotheses import calcul_h1, calcul_h2, calcul_h3
from collecte.db import connexion

app = Flask(__name__)
app.json.ensure_ascii = False   # garde les accents lisibles dans le JSON
app.json.sort_keys = False      # garde l'ordre des champs tel que nous l'écrivons

STATUTS = ("historique", "nouveau", "non_producteur")
ANNEE_MIN, ANNEE_MAX = 1960, 2100
CALCULS = {"h1": calcul_h1, "h2": calcul_h2, "h3": calcul_h3}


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


def parametre_pays():
    """Lit ?pays=DZA,NGA, vérifie que les codes existent et renvoie {code: nom}."""
    codes = {c.strip().upper() for c in request.args.get("pays", "").split(",") if c.strip()}
    if not codes:
        abort(400, "Le paramètre 'pays' est obligatoire, par exemple ?pays=DZA,NGA")
    connus = {p["code_iso3"]: p["nom"] for p in lire("SELECT code_iso3, nom FROM pays")}
    inconnus = sorted(codes - connus.keys())
    if inconnus:
        abort(400, "Code pays inconnu : " + ", ".join(inconnus))
    return {code: connus[code] for code in sorted(codes)}


def parametre_periode():
    """Lit ?debut=2000&fin=2025 et vérifie que ce sont des années dans le bon ordre."""
    annees = []
    for nom, defaut in (("debut", ANNEE_MIN), ("fin", ANNEE_MAX)):
        texte = request.args.get(nom, str(defaut))
        if not (texte.isascii() and texte.isdigit() and ANNEE_MIN <= int(texte) <= ANNEE_MAX):
            abort(400, f"Le paramètre '{nom}' doit être une année entre {ANNEE_MIN} et {ANNEE_MAX}")
        annees.append(int(texte))
    if annees[0] > annees[1]:
        abort(400, "'debut' doit être inférieur ou égal à 'fin'")
    return annees


def en_series(lignes, noms):
    """Regroupe des lignes (code_iso3, annee, valeur) en une série par pays."""
    series = {code: {"code_iso3": code, "nom": nom, "points": []} for code, nom in noms.items()}
    for ligne in lignes:
        series[ligne["code_iso3"]]["points"].append(
            {"annee": ligne["annee"], "valeur": ligne["valeur"]})
    return list(series.values())


# --- Page de l'application ----------------------------------------------------

@app.get("/")
def accueil():
    return render_template("index.html")


# --- API : données ------------------------------------------------------------

@app.get("/api/pays")
def api_pays():
    statut = request.args.get("statut")
    if statut is not None and statut not in STATUTS:
        abort(400, "Le paramètre 'statut' doit valoir : " + ", ".join(STATUTS))
    # Si statut est absent (NULL), la condition est vraie pour tous les pays
    lignes = lire(
        "SELECT code_iso3, nom, region, statut_producteur, membre_opep FROM pays"
        " WHERE %s IS NULL OR statut_producteur = %s ORDER BY nom", (statut, statut))
    for ligne in lignes:
        ligne["membre_opep"] = bool(ligne["membre_opep"])   # MySQL renvoie 0 ou 1
    return reponse(lignes, nombre=len(lignes),
                   source="Classement : production de l'EIA ; OPEP : Wikipédia")


@app.get("/api/indicateurs")
def api_indicateurs():
    lignes = lire(
        "SELECT i.code, i.libelle, i.unite, i.source, MIN(m.annee) AS debut, MAX(m.annee) AS fin"
        " FROM indicateur i LEFT JOIN mesure m ON m.code_indicateur = i.code"
        " GROUP BY i.code, i.libelle, i.unite, i.source ORDER BY i.libelle")
    return reponse(lignes, nombre=len(lignes))


@app.get("/api/series")
def api_series():
    noms = parametre_pays()
    debut, fin = parametre_periode()
    code = request.args.get("indicateur", "")
    trouve = lire("SELECT code, libelle, unite, source FROM indicateur WHERE code = %s", (code,))
    if not trouve:
        abort(400, "Le paramètre 'indicateur' est absent ou inconnu (liste : /api/indicateurs)")
    # PyMySQL transforme la liste de codes en ('DZA','NGA') en protégeant chaque valeur
    lignes = lire(
        "SELECT code_iso3, annee, valeur FROM mesure"
        " WHERE code_indicateur = %s AND code_iso3 IN %s AND annee BETWEEN %s AND %s"
        " ORDER BY code_iso3, annee", (trouve[0]["code"], list(noms), debut, fin))
    return reponse(en_series(lignes, noms), indicateur=trouve[0]["code"],
                   libelle=trouve[0]["libelle"], unite=trouve[0]["unite"],
                   source=trouve[0]["source"], nombre=len(lignes))


@app.get("/api/production")
def api_production():
    noms = parametre_pays()
    debut, fin = parametre_periode()
    lignes = lire(
        "SELECT code_iso3, annee, barils_jour AS valeur FROM production"
        " WHERE code_iso3 IN %s AND annee BETWEEN %s AND %s ORDER BY code_iso3, annee",
        (list(noms), debut, fin))
    return reponse(en_series(lignes, noms), libelle="Production de pétrole brut",
                   unite="barils par jour", source="EIA", nombre=len(lignes))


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


# --- API : analyses et suivi ----------------------------------------------------

@app.get("/api/hypotheses/<nom>")
def api_hypotheses(nom):
    if nom not in CALCULS:
        abort(404, "Hypothèse inconnue : choisir h1, h2 ou h3")
    conn = connexion()
    try:
        resultat = CALCULS[nom](conn)
    finally:
        conn.close()
    return reponse(resultat, hypothese=nom.upper(),
                   source="Calculs du projet, données Banque mondiale, EIA et PNUD")


@app.get("/api/stats")
def api_stats():
    lignes = lire(
        "SELECT (SELECT COUNT(*) FROM pays) AS pays,"
        " (SELECT COUNT(*) FROM mesure) AS mesures,"
        " (SELECT COUNT(*) FROM production) AS productions,"
        " (SELECT COUNT(*) FROM prix_brent) AS prix_brent,"
        " (SELECT COUNT(*) FROM scraping_wikipedia) AS donnees_wikipedia")[0]
    statuts = lire("SELECT statut_producteur, COUNT(*) AS nombre FROM pays GROUP BY statut_producteur")
    # Dernière année de production : total africain et part de chaque groupe
    production = lire(
        "SELECT p.statut_producteur, pr.annee, SUM(pr.barils_jour) AS barils_jour"
        " FROM production pr JOIN pays p ON p.code_iso3 = pr.code_iso3"
        " WHERE pr.annee = (SELECT MAX(annee) FROM production)"
        " GROUP BY p.statut_producteur, pr.annee")
    volumes = {l["statut_producteur"]: int(l["barils_jour"]) for l in production}
    total = sum(volumes.values())
    derniere = lire("SELECT MAX(fin) AS fin FROM journal_collecte WHERE statut = 'succes'")[0]["fin"]
    return reponse({
        "lignes_collectees": {**lignes, "total": sum(lignes.values()) - lignes["pays"]},
        "pays_par_statut": {l["statut_producteur"]: l["nombre"] for l in statuts},
        "production_africaine": {
            "annee": production[0]["annee"] if production else None,
            "barils_jour": total,
            "part_par_statut": {s: round(v / total * 100, 2) for s, v in volumes.items()} if total else {},
        },
        "derniere_collecte": derniere.isoformat() if derniere else None,
    }, nombre_de_sources=5)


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
