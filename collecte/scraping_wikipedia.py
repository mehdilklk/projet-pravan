"""
Web scraping : place de l'Algérie dans les classements mondiaux du pétrole et du gaz,
adhésion à l'OPEP, gisements et grands événements, lus sur des pages de Wikipédia.
"""

import re
import time
from datetime import datetime
from urllib.parse import quote
from urllib.robotparser import RobotFileParser

from bs4 import BeautifulSoup

import config
import db

SITE_EN = "https://en.wikipedia.org"
SITE_FR = "https://fr.wikipedia.org"

MOIS = "January|February|March|April|May|June|July|August|September|October|November|December"

# Classements : nom de la donnée, page, mot cherché dans l'en-tête de la colonne, unité
CLASSEMENTS = [
    ("production_petrole", "List_of_countries_by_oil_production",
     "Crude oil extracted", "milliers de barils par jour"),
    ("reserves_petrole", "List_of_countries_by_proven_oil_reserves",
     "U.S. EIA", "millions de barils"),
    ("production_gaz", "List_of_countries_by_natural_gas_production",
     "Natural Gas Production", "millions de m3"),
    ("reserves_gaz", "List_of_countries_by_natural_gas_proven_reserves",
     "U.S. EIA", "milliards de m3"),
]

# Gisements : nom de la donnée et mot cherché dans la première colonne du tableau
GISEMENTS = [("gisement_hassi_messaoud", "Hassi Messaoud"), ("gisement_hassi_rmel", "Hassi R'Mel")]

# Événements : année, titre, description, choc étudié dans H3 (1 ou 0), page, mots de preuve.
# Le script cherche dans la page une phrase qui contient l'année et ces mots.
EVENEMENTS = [
    (1969, "Entrée dans l'OPEP", "L'Algérie rejoint l'Organisation des pays exportateurs de pétrole.",
     0, "Organisation_des_pays_exportateurs_de_pétrole", "Algérie"),
    (1971, "Nationalisation", "L'Algérie nationalise ses hydrocarbures le 24 février.",
     0, "Sonatrach", "nationalisation des hydrocarbures"),
    (1973, "Premier choc pétrolier", "L'embargo de l'OPEP fait fortement monter le prix du pétrole.",
     0, "Choc_pétrolier", "embargo pétrolier imposé"),
    (1979, "Deuxième choc pétrolier", "La révolution iranienne fait de nouveau monter les prix.",
     0, "Choc_pétrolier", "après la révolution iranienne"),
    (1986, "Contre-choc pétrolier", "Le prix du pétrole s'effondre et l'État perd plus d'un tiers"
     " de ses ressources en devises.",
     1, "Économie_de_l'Algérie", "plus d'un tiers de ses ressources en devises"),
    (1994, "Dévaluation du dinar", "L'Algérie dévalue le dinar, libère les prix et rééchelonne sa dette.",
     0, "Économie_de_l'Algérie", "rééchelonnement de la dette"),
    (2008, "Prix record, puis chute", "Le baril atteint 147 dollars, puis plonge jusqu'à 40 dollars en quelques mois.",
     0, "Choc_pétrolier", "147 dollars"),
    (2014, "Chute du prix", "Le prix du pétrole chute et les réserves de change commencent à fondre.",
     1, "Économie_de_l'Algérie", "les réserves de change ont baissé"),
    (2020, "Covid-19", "La pandémie fait chuter la demande et le prix du pétrole.",
     1, "Contre-choc_pétrolier", "baisse de la demande de brut"),
    (2022, "Guerre en Ukraine", "Le Brent dépasse 100 dollars le baril.",
     0, "Choc_pétrolier", "le prix du Brent dépasse 100"),
]


# --- Fonctions de nettoyage -------------------------------------------------

def texte(element):
    """Texte d'un élément HTML, sans les notes [1] et avec des espaces simples."""
    contenu = re.sub(r"\[[^\]]*\]", "", element.get_text(" ", strip=True))
    contenu = re.sub(r"\s+", " ", contenu).replace("’", "'").replace("l' ", "l'").strip()
    return re.sub(r" ([.,;)])", r"\1", contenu)


def nombre(contenu):
    """Premier nombre d'un texte : "1,170" -> 1170.0. None si le texte ne commence pas par un nombre."""
    trouve = re.match(r"\d[\d,]*(\.\d+)?", contenu)
    return float(trouve.group().replace(",", "")) if trouve else None


# --- Lecture des pages ------------------------------------------------------

def lire_page(site, nom, robots):
    """Télécharge une page si robots.txt l'autorise. Renvoie son adresse et son HTML analysé."""
    if site not in robots:
        robots[site] = RobotFileParser()
        robots[site].parse(config.telecharger(site + "/robots.txt").text.splitlines())
    url = f"{site}/wiki/{quote(nom)}"
    if not robots[site].can_fetch(config.USER_AGENT, url):
        raise RuntimeError(f"robots.txt interdit {url}")
    reponse = config.telecharger(url)
    config.garder_brut(f"wikipedia_{nom}.html", reponse.content)
    time.sleep(config.PAUSE)
    return url, BeautifulSoup(reponse.content, "lxml")


def trouver_tableau(page, *mots):
    """
    Cherche le tableau dont les en-têtes contiennent tous les mots donnés.
    Renvoie la liste des en-têtes et la liste des lignes de données (textes des cellules).
    On ne se fie pas à la position du tableau, qui peut changer.
    """
    for tableau in page.select("table.wikitable"):
        lignes = [[texte(cellule) for cellule in ligne.find_all(["th", "td"])]
                  for ligne in tableau.find_all("tr")]
        if all(any(mot in en_tete for en_tete in lignes[0]) for mot in mots):
            return lignes[0], lignes[1:]
    raise RuntimeError(f"tableau introuvable (en-têtes cherchés : {mots}), la page a changé")


def lire_classement(page, mot):
    """
    Valeur et rang de l'Algérie dans un classement mondial. Le rang n'est pas écrit dans la
    page : c'est 1 + le nombre de pays qui ont une valeur plus grande.
    """
    en_tetes, lignes = trouver_tableau(page, "Country", mot)
    colonne = next(i for i, en_tete in enumerate(en_tetes) if mot in en_tete)

    valeurs, brut = {}, None
    for cellules in lignes:
        # Une ligne "World" ou "World total" est un total, pas un pays.
        if len(cellules) <= colonne or cellules[0].startswith("World"):
            continue
        # "Algeria * ( OPEC )" -> "Algeria"
        pays = re.sub(r"\(.*?\)|\*", "", cellules[0]).strip()
        valeur = nombre(cellules[colonne])
        if valeur is not None:
            valeurs[pays] = valeur
        if pays == "Algeria":
            brut = cellules[colonne]
    if "Algeria" not in valeurs:
        raise RuntimeError(f"Algérie absente du tableau « {mot} »")

    rang = 1 + sum(valeur > valeurs["Algeria"] for valeur in valeurs.values())
    periode = re.search(rf"(({MOIS}) )?\d{{4}}", en_tetes[colonne])   # "January 2026" ou "2025"
    return valeurs["Algeria"], rang, len(valeurs), periode.group() if periode else None, brut


def trouver_phrase(page, annee, mots):
    """Première phrase de la page qui contient l'année et les mots donnés."""
    for bloc in page.select("#mw-content-text p, #mw-content-text li"):
        for phrase in re.split(r"(?<=[.!?]) (?=[A-ZÀÉ])", texte(bloc)):
            if str(annee) in phrase and mots.lower() in phrase.lower():
                return phrase.rstrip(" ;")
    raise RuntimeError(f"{annee} : phrase introuvable (« {mots} »), la page a changé")


# --- Collecte ---------------------------------------------------------------

def collecter(conn):
    maintenant = datetime.now()
    robots, pages, chiffres, evenements = {}, {}, [], []

    # 1. Classements mondiaux
    for donnee, nom, mot, unite in CLASSEMENTS:
        url, page = lire_page(SITE_EN, nom, robots)
        valeur, rang, nb_pays, periode, brut = lire_classement(page, mot)
        print(f"  {donnee} : {brut} {unite}, rang {rang} sur {nb_pays}")
        chiffres.append((donnee, valeur, unite, rang, nb_pays, periode, brut, url, maintenant))

    # 2. Date d'entrée dans l'OPEP
    url, page = lire_page(SITE_EN, "OPEC", robots)
    en_tetes, lignes = trouver_tableau(page, "Country", "Duration of membership")
    colonne = en_tetes.index("Duration of membership")
    brut = next(cellules[colonne] for cellules in lignes if cellules[0] == "Algeria")
    annee = re.search(r"\d{4}", brut).group()          # "Since 1969" -> 1969
    chiffres.append(("adhesion_opep", float(annee), "année", None, None, None, brut, url, maintenant))

    # 3. Grands gisements
    url, page = lire_page(SITE_EN, "Sonatrach", robots)
    _, lignes = trouver_tableau(page, "Field", "Annual production")
    for donnee, mot in GISEMENTS:
        brut = next(cellules[1] for cellules in lignes if mot in cellules[0])
        chiffres.append((donnee, nombre(brut) / 1000, "milliers de barils par jour",
                         None, None, None, brut, url, maintenant))

    # 4. Événements : chaque page n'est téléchargée qu'une fois
    for annee, titre, description, choc, nom, mots in EVENEMENTS:
        if nom not in pages:
            pages[nom] = lire_page(SITE_FR, nom, robots)
        url, page = pages[nom]
        phrase = trouver_phrase(page, annee, mots)
        evenements.append((annee, titre, description, choc, phrase[:600], url, maintenant))
    print(f"  {len(evenements)} événements confirmés par une phrase de Wikipédia")

    # 5. Enregistrer. Ce sont des photos du moment : on remplace l'ancienne par la nouvelle.
    with conn.cursor() as curseur:
        curseur.execute("DELETE FROM scraping_wikipedia")
        curseur.executemany(
            "INSERT INTO scraping_wikipedia (donnee, valeur, unite, rang, nb_pays, periode,"
            " texte_brut, url_page, date_collecte) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
            chiffres)
        curseur.execute("DELETE FROM evenement")
        curseur.executemany(
            "INSERT INTO evenement (annee, titre, description, choc, texte_brut, source,"
            " date_collecte) VALUES (%s, %s, %s, %s, %s, %s, %s)", evenements)

    return (len(chiffres) + len(evenements),
            f"{len(chiffres)} chiffres et {len(evenements)} événements")


if __name__ == "__main__":
    db.lancer("scraping_wikipedia", collecter)
