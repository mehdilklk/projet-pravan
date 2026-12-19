"""
Web scraping : réserves prouvées, production récente et membres de l'OPEP,
lus dans les tableaux de trois pages de Wikipédia (en anglais).
"""

import re
import time
from datetime import datetime
from urllib.robotparser import RobotFileParser

from bs4 import BeautifulSoup

import config
import db

PAGE_PRODUCTION = "/wiki/List_of_countries_by_oil_production"
PAGE_RESERVES = "/wiki/List_of_countries_by_proven_oil_reserves"
PAGE_OPEP = "/wiki/OPEC"

# Nom anglais (tel qu'écrit sur Wikipédia) -> code ISO3. La comparaison se fait sur
# le nom exact : "Niger" ne doit pas trouver "Nigeria", ni "Guinea" "Papua New Guinea".
NOMS = {
    "Algeria": "DZA", "Angola": "AGO", "Benin": "BEN", "Botswana": "BWA",
    "Burkina Faso": "BFA", "Burundi": "BDI", "Cape Verde": "CPV", "Cabo Verde": "CPV",
    "Cameroon": "CMR", "Central African Republic": "CAF", "Chad": "TCD", "Comoros": "COM",
    "Congo": "COG", "Republic of the Congo": "COG", "DR Congo": "COD",
    "Democratic Republic of the Congo": "COD", "Djibouti": "DJI", "Egypt": "EGY",
    "Equatorial Guinea": "GNQ", "Eritrea": "ERI", "Eswatini": "SWZ", "Ethiopia": "ETH",
    "Gabon": "GAB", "Gambia": "GMB", "The Gambia": "GMB", "Ghana": "GHA", "Guinea": "GIN",
    "Guinea-Bissau": "GNB", "Ivory Coast": "CIV", "Côte d'Ivoire": "CIV", "Kenya": "KEN",
    "Lesotho": "LSO", "Liberia": "LBR", "Libya": "LBY", "Madagascar": "MDG", "Malawi": "MWI",
    "Mali": "MLI", "Mauritania": "MRT", "Mauritius": "MUS", "Morocco": "MAR",
    "Mozambique": "MOZ", "Namibia": "NAM", "Niger": "NER", "Nigeria": "NGA", "Rwanda": "RWA",
    "São Tomé and Príncipe": "STP", "Senegal": "SEN", "Seychelles": "SYC",
    "Sierra Leone": "SLE", "Somalia": "SOM", "South Africa": "ZAF", "South Sudan": "SSD",
    "Sudan": "SDN", "Tanzania": "TZA", "Togo": "TGO", "Tunisia": "TUN", "Uganda": "UGA",
    "Zambia": "ZMB", "Zimbabwe": "ZWE",
}


# --- Fonctions de nettoyage -------------------------------------------------

def texte(cellule):
    """Texte d'une cellule, sans les notes [1] et avec des espaces simples."""
    contenu = re.sub(r"\[[^\]]*\]", "", cellule.get_text(" ", strip=True))
    return re.sub(r"\s+", " ", contenu).strip()


def code_pays(cellule):
    """Code ISO3 du pays d'une cellule, ou None si ce n'est pas un pays d'Afrique."""
    nom = re.sub(r"\([^)]*\)", "", texte(cellule))    # enlève "( OPEC )"
    return NOMS.get(nom.replace("*", "").strip())


def nombre(contenu):
    """"1,548" -> 1548.0 ; renvoie None si le texte n'est pas un nombre exact ("< 0.1")."""
    contenu = contenu.replace(",", "")
    return float(contenu) if re.fullmatch(r"\d+(\.\d+)?", contenu) else None


# --- Lecture des pages ------------------------------------------------------

def lire_page(adresse, robots):
    """Télécharge une page si robots.txt l'autorise et renvoie son contenu HTML analysé."""
    url = config.URL_WIKIPEDIA + adresse
    if not robots.can_fetch(config.USER_AGENT, url):
        raise RuntimeError(f"robots.txt interdit {url}")
    reponse = config.telecharger(url)
    config.garder_brut("wikipedia_" + adresse.split("/")[-1] + ".html", reponse.content)
    time.sleep(config.PAUSE)
    return BeautifulSoup(reponse.content, "lxml")


def trouver_tableau(page, *mots):
    """
    Cherche le tableau dont les en-têtes contiennent tous les mots donnés.
    Renvoie la liste des en-têtes et la liste des lignes de données (cellules).
    On ne se fie pas à la position du tableau, qui peut changer.
    """
    for tableau in page.select("table.wikitable"):
        lignes = [ligne.find_all(["th", "td"]) for ligne in tableau.find_all("tr")]
        en_tetes = [texte(cellule) for cellule in lignes[0]]
        if all(any(mot in en_tete for en_tete in en_tetes) for mot in mots):
            return en_tetes, lignes[1:]
    raise RuntimeError(f"tableau introuvable (en-têtes cherchés : {mots}), la page a changé")


def colonne(en_tetes, mot):
    """Position de la première colonne dont l'en-tête contient le mot."""
    return next(i for i, en_tete in enumerate(en_tetes) if mot in en_tete)


def lire_production(page):
    """Production du dernier mois publié, en milliers de barils par jour."""
    en_tetes, lignes = trouver_tableau(page, "Crude oil extracted", "Continent")
    col_valeur = colonne(en_tetes, "Crude oil extracted")
    col_continent = colonne(en_tetes, "Continent")
    mois = re.search(r"[A-Z][a-z]+ \d{4}", en_tetes[col_valeur])   # "January 2026"
    periode = mois.group() if mois else None

    resultat = []
    for cellules in lignes:
        if "Africa" not in texte(cellules[col_continent]):
            continue
        code = code_pays(cellules[0])
        if code is None:   # un pays d'Afrique absent de NOMS : il faut le voir, pas le perdre
            raise RuntimeError(f"pays africain non reconnu : {texte(cellules[0])}")
        contenu = texte(cellules[col_valeur])
        resultat.append((code, "production_recente", nombre(contenu),
                         "milliers de barils par jour", periode, contenu))
    return resultat


def lire_reserves(page):
    """Réserves prouvées selon l'EIA, la colonne la plus complète, en millions de barils."""
    en_tetes, lignes = trouver_tableau(page, "U.S. EIA", "OPEC", "BP")
    col_valeur = colonne(en_tetes, "U.S. EIA")

    resultat = []
    for cellules in lignes:
        code = code_pays(cellules[0])
        if code is None:
            continue
        contenu = texte(cellules[col_valeur])
        if contenu:   # la case du Sénégal est vide : on n'invente pas de valeur
            resultat.append((code, "reserves_prouvees", nombre(contenu),
                             "millions de barils", None, contenu))
    return resultat


def lire_opep(page):
    """Membres actuels et anciens membres de l'OPEP, avec leurs dates."""
    resultat = []
    for mot, donnee in (("Duration of membership", "opep_actuel"),
                        ("Membership years", "opep_ancien")):
        en_tetes, lignes = trouver_tableau(page, "Country", mot)
        col_dates = colonne(en_tetes, mot)
        for cellules in lignes:
            code = code_pays(cellules[0])
            if code:
                resultat.append((code, donnee, None, None, None, texte(cellules[col_dates])))
    return resultat


# --- Collecte ---------------------------------------------------------------

def collecter(conn):
    # 1. Télécharger, en respectant les règles du site
    robots = RobotFileParser()
    robots.parse(config.telecharger(config.URL_WIKIPEDIA + "/robots.txt").text.splitlines())

    # 2. Lire et nettoyer les trois pages
    maintenant = datetime.now()
    lignes = []
    for adresse, lire in ((PAGE_PRODUCTION, lire_production),
                          (PAGE_RESERVES, lire_reserves),
                          (PAGE_OPEP, lire_opep)):
        trouvees = lire(lire_page(adresse, robots))
        if not trouvees:
            raise RuntimeError(f"aucun pays africain trouvé dans {adresse}")
        print(f"  {adresse} : {len(trouvees)} lignes")
        lignes += [ligne + (config.URL_WIKIPEDIA + adresse, maintenant) for ligne in trouvees]

    # 3. Enregistrer. Ce sont des photos du moment : on remplace l'ancienne par la nouvelle,
    #    pour qu'un pays qui quitte l'OPEP ne reste pas dans la table.
    membres = [(ligne[0],) for ligne in lignes if ligne[1] == "opep_actuel"]
    with conn.cursor() as curseur:
        curseur.execute("DELETE FROM scraping_wikipedia")
        curseur.executemany(
            "INSERT INTO scraping_wikipedia"
            " (code_iso3, donnee, valeur, unite, periode, texte_brut, url_page, date_collecte)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s, %s)"
            " ON DUPLICATE KEY UPDATE valeur = VALUES(valeur), unite = VALUES(unite),"
            " periode = VALUES(periode), texte_brut = VALUES(texte_brut),"
            " url_page = VALUES(url_page), date_collecte = VALUES(date_collecte)",
            lignes)
        curseur.execute("UPDATE pays SET membre_opep = 0")
        curseur.executemany("UPDATE pays SET membre_opep = 1 WHERE code_iso3 = %s", membres)

    return len(lignes), f"3 pages lues, {len(membres)} pays africains membres de l'OPEP"


if __name__ == "__main__":
    db.lancer("scraping_wikipedia", collecter)
