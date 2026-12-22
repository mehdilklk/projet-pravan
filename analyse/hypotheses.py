"""
Calcul des quatre hypothèses à partir de la base MySQL.

Chaque fonction calcul_hX(conn) renvoie un dictionnaire prêt à être envoyé en JSON
par l'API : les chiffres, les séries à tracer, le verdict et une phrase de conclusion.
Les critères de décision ont été fixés avant les calculs (docs/sources_et_hypotheses.md).

Lancement seul, depuis la racine du projet : python -m analyse.hypotheses
"""

import numpy as np
from scipy import stats

from collecte.db import connexion

SEUIL_P = 0.05               # seuil de signification
DEBUT, FIN = 1971, 2025      # période étudiée dans H1

# Codes des indicateurs dans la table mesure
PRIX = "PRIX_PETROLE"
CROISSANCE = "NY.GDP.MKTP.KD.ZG"
RESERVES = "FI.RES.XGLD.CD"
SOLDE_COURANT = "SOLDE_COURANT_FMI"
DINAR = "PA.NUS.FCRF"
CARBURANTS = "TX.VAL.FUEL.ZS.UN"
INDUSTRIE = "INDUSTRIE_ONU"
PIB_HABITANT = "NY.GDP.PCAP.KD"
CHOMAGE_FMI = "CHOMAGE_FMI"
CHOMAGE_OIT = "SL.UEM.TOTL.ZS"
INFLATION = "FP.CPI.TOTL.ZG"
IDH = "IDH"


# --- Outils -----------------------------------------------------------------

def requete(conn, sql, parametres=()):
    """Exécute une requête paramétrée et renvoie toutes les lignes."""
    with conn.cursor() as curseur:
        curseur.execute(sql, parametres)
        return curseur.fetchall()


def lire_indicateur(conn, code):
    """{année: valeur} pour un indicateur de la table mesure."""
    return dict(requete(
        conn, "SELECT annee, valeur FROM mesure WHERE code_indicateur = %s ORDER BY annee", (code,)))


def lire_energie(conn, produit, flux):
    """{année: valeur} pour le pétrole ou le gaz."""
    return dict(requete(
        conn, "SELECT annee, valeur FROM energie WHERE produit = %s AND flux = %s ORDER BY annee",
        (produit, flux)))


def arrondi(x, decimales=5):
    """
    Nombre Python arrondi (numpy renvoie ses propres types, refusés par le JSON).
    On garde 5 décimales : arrondir à 2 ici puis à 1 sur la page donnerait parfois un faux
    résultat (-4,346 deviendrait -4,35 puis -4,4 au lieu de -4,3).
    """
    return round(float(x), decimales)


def fr(x, decimales=2, signe=False):
    """Nombre écrit à la française : 0.415 -> "0,42"."""
    return f"{x:{'+' if signe else ''}.{decimales}f}".replace(".", ",")


def fr_p(p):
    """Écrit une p-value : "p < 0,001" ou "p = 0,034"."""
    return "p < 0,001" if p < 0.001 else "p = " + fr(p, 3)


def moyenne(serie, annees):
    """Moyenne d'une série {année: valeur} sur les années connues."""
    return arrondi(np.mean([serie[a] for a in annees if a in serie]))


def en_points(serie):
    """{1990: 0.59} -> [{"annee": 1990, "valeur": 0.59}], la forme attendue par les graphiques."""
    return [{"annee": a, "valeur": arrondi(v)} for a, v in sorted(serie.items())]


def correlations(x, y):
    """Corrélations de Pearson (valeurs) et de Spearman (rangs), avec leur p-value."""
    pearson, spearman = stats.pearsonr(x, y), stats.spearmanr(x, y)
    return {
        "n": len(x),
        "pearson": arrondi(pearson.statistic), "p_pearson": arrondi(pearson.pvalue),
        "spearman": arrondi(spearman.statistic), "p_spearman": arrondi(spearman.pvalue),
    }


def regression(x, y):
    """
    Droite de régression y = pente * x + constante.
    erreur_type est l'écart habituel entre la droite et les points.
    """
    droite = stats.linregress(x, y)
    restes = np.array(y) - (droite.intercept + droite.slope * np.array(x))
    return {
        "n": len(x), "pente": arrondi(droite.slope), "constante": arrondi(droite.intercept),
        "r2": arrondi(droite.rvalue ** 2), "p": arrondi(droite.pvalue),
        "erreur_type": arrondi(np.sqrt(np.sum(restes ** 2) / (len(x) - 2))),
    }


def tendance(serie, debut=None):
    """Régression d'une série sur le temps : la pente est le changement moyen par an."""
    annees = [a for a in sorted(serie) if debut is None or a >= debut]
    return {"annees": [annees[0], annees[-1]], **regression(annees, [serie[a] for a in annees])}


def monte(t):
    """La tendance est-elle à la hausse, de façon significative ?"""
    return t["pente"] > 0 and t["p"] < SEUIL_P


def baisse(t):
    return t["pente"] < 0 and t["p"] < SEUIL_P


def variation(serie, mesure):
    """
    Changement d'une année sur l'autre : en % ("pourcentage") ou en différence ("points").
    Un taux de croissance ("taux") est déjà une variation : on le garde tel quel.
    """
    if mesure == "taux":
        return serie
    annees = [a for a in serie if a - 1 in serie]
    if mesure == "pourcentage":
        return {a: (serie[a] / serie[a - 1] - 1) * 100 for a in annees}
    return {a: serie[a] - serie[a - 1] for a in annees}


# --- H1 : le baril commande l'économie ----------------------------------------

# (code, nom, mesure de la variation, unité de la variation, sens attendu quand le pétrole monte)
INDICATEURS_H1 = [
    (CROISSANCE, "croissance du PIB", "taux", "%", 1),
    (RESERVES, "réserves de change", "pourcentage", "%", 1),
    (SOLDE_COURANT, "solde courant", "points", "points de PIB", 1),
    (DINAR, "dinars pour un dollar", "pourcentage", "%", -1),
]


def calcul_h1(conn):
    prix = lire_indicateur(conn, PRIX)
    var_prix = variation(prix, "pourcentage")

    indicateurs = []
    for code, nom, mesure, unite, sens in INDICATEURS_H1:
        niveau = lire_indicateur(conn, code)
        var = variation(niveau, mesure)
        annees = [a for a in range(DEBUT, FIN + 1) if a in var]

        def comparer(decalage, periode):
            """Corrélation avec le prix de la même année (0) ou de l'année précédente (1)."""
            return correlations([var_prix[a - decalage] for a in periode], [var[a] for a in periode])

        essais = [{"decalage": d, **comparer(d, annees)} for d in (0, 1)]
        # Bon sens et p < 0,025 : le seuil est divisé par deux, car il y a deux essais
        for e in essais:
            e["suit"] = e["spearman"] * sens > 0 and e["p_spearman"] < SEUIL_P / 2
        retenu = max(essais, key=lambda e: e["spearman"] * sens)
        d = retenu["decalage"]

        # Le lien tient-il sur chaque moitié de la période ?
        milieu = len(annees) // 2
        moities = [{"annees": [m[0], m[-1]], **comparer(d, m)} for m in (annees[:milieu], annees[milieu:])]

        # Sur les niveaux, à titre d'information : deux séries qui montent avec le temps
        # semblent liées même sans rapport entre elles
        communes = [a for a in range(DEBUT, FIN + 1) if a in niveau]
        indicateurs.append({
            "code": code, "nom": nom, "unite_variation": unite, "sens_attendu": sens,
            "annees": [annees[0], annees[-1]],
            "essais": essais, "decalage_retenu": d,
            "suit_le_baril": any(e["suit"] for e in essais),
            "regression": regression([var_prix[a - d] for a in annees], [var[a] for a in annees]),
            "moities": moities,
            "niveaux": correlations([prix[a] for a in communes], [niveau[a] for a in communes]),
            "serie": [{"annee": a, "niveau": arrondi(niveau[a]), "variation": arrondi(var[a]),
                       "variation_prix": arrondi(var_prix[a - d])} for a in annees],
        })

    suivent = [i for i in indicateurs if i["suit_le_baril"]]
    nb = len(suivent)
    verdict = "confirmée" if nb >= 3 else "nuancée" if nb >= 1 else "non confirmée"

    def resume(i):
        e = i["essais"][i["decalage_retenu"]]
        return f"{i['nom']} ({fr(e['spearman'], signe=True)}, {fr_p(e['p_spearman'])})"

    autres = [i for i in indicateurs if not i["suit_le_baril"]]
    conclusion = f"{nb} indicateur{'s' if nb > 1 else ''} sur 4 {'suivent' if nb > 1 else 'suit'} le prix du pétrole"
    if suivent:
        conclusion += " : " + " et ".join(resume(i) for i in suivent)
    conclusion += "."
    if autres:
        conclusion += " Pas de lien démontré pour les autres : " + " et ".join(resume(i) for i in autres) + "."

    return {
        "question": "Le prix du baril commande-t-il l'économie algérienne ?",
        "verdict": verdict,
        "conclusion": conclusion,
        "nb_indicateurs_qui_suivent": nb,
        "indicateurs": indicateurs,
        "prix": [{"annee": a, "niveau": arrondi(prix[a]), "variation": arrondi(var_prix[a])}
                 for a in range(DEBUT - 1, FIN + 1)],
        "prevision": prevoir_croissance(var_prix, lire_indicateur(conn, CROISSANCE)),
        "limites": [
            "Une corrélation ne prouve pas une cause.",
            "Le dinar a été fixé par l'État pendant une grande partie de la période.",
            "La croissance dépend aussi des volumes produits, du climat et de la situation politique,"
            " en particulier dans les années 1990.",
            "Quatre indicateurs et deux décalages font huit essais : le seuil plus strict de 2,5 % réduit"
            " le risque d'un lien dû au hasard, sans le supprimer.",
        ],
    }


def prevoir_croissance(var_prix, croissance, coupure=2010):
    """
    Bonus : peut-on prévoir la croissance avec le seul prix du pétrole ?
    La droite est calculée sur les années jusqu'à 2010, puis essayée sur les années suivantes,
    qu'elle n'a jamais vues. On la compare à une prévision naïve : toujours annoncer la moyenne.
    """
    passe = [a for a in range(DEBUT, coupure + 1)]
    futur = [a for a in range(coupure + 1, FIN + 1)]
    droite = regression([var_prix[a] for a in passe], [croissance[a] for a in passe])
    naive = float(np.mean([croissance[a] for a in passe]))
    prevu = {a: droite["constante"] + droite["pente"] * var_prix[a] for a in futur}
    return {
        "apprentissage": [passe[0], passe[-1]], "essai": [futur[0], futur[-1]], "droite": droite,
        "erreur_moyenne_modele": arrondi(np.mean([abs(croissance[a] - prevu[a]) for a in futur])),
        "erreur_moyenne_naive": arrondi(np.mean([abs(croissance[a] - naive) for a in futur])),
        "prevision_naive": arrondi(naive),
        "serie": [{"annee": a, "reel": arrondi(croissance[a]), "prevu": arrondi(prevu[a])} for a in futur],
    }


# --- H2 : pas de vraie diversification -----------------------------------------

SEUIL_EXPORTATIONS = 90   # % des exportations


def calcul_h2(conn):
    carburants = lire_indicateur(conn, CARBURANTS)
    industrie = lire_indicateur(conn, INDUSTRIE)

    decennies = []
    for debut in range(1960, 2030, 10):
        ligne = {"decennie": f"{debut}-{debut + 9}", "debut": debut}
        for nom, serie in (("carburants", carburants), ("industrie", industrie)):
            connues = [a for a in range(debut, debut + 10) if a in serie]
            ligne[nom] = moyenne(serie, connues) if connues else None
            ligne["nb_annees_" + nom] = len(connues)
        decennies.append(ligne)

    depuis_1980 = [d for d in decennies if d["debut"] >= 1980 and d["carburants"] is not None]
    derniere = max(carburants)
    t_industrie, t_carburants = tendance(industrie), tendance(carburants, 1980)
    sommet = max(industrie, key=industrie.get)

    conditions = {
        "carburants_toujours_au_dessus_de_90":
            all(d["carburants"] >= SEUIL_EXPORTATIONS for d in depuis_1980)
            and carburants[derniere] >= SEUIL_EXPORTATIONS,
        "industrie_sans_progression": not monte(t_industrie),
    }
    verdict = {2: "confirmée", 1: "nuancée", 0: "non confirmée"}[sum(conditions.values())]

    plus_basse = min(depuis_1980, key=lambda d: d["carburants"])
    premiere, fin = min(industrie), max(industrie)
    sens = "monte" if monte(t_industrie) else "baisse" if baisse(t_industrie) else "est stable"
    conclusion = (
        f"Dans chaque décennie depuis 1980, les carburants font au moins {fr(plus_basse['carburants'], 1)} %"
        f" des exportations. En {derniere}, dernière année connue, ils en font {fr(carburants[derniere], 1)} %."
        f" L'industrie manufacturière passe de {fr(industrie[premiere], 1)} % du PIB en {premiere} à"
        f" {fr(industrie[fin], 1)} % en {fin}, après un sommet de {fr(industrie[sommet], 1)} % en {sommet}."
        f" Sa tendance {sens} : {fr(t_industrie['pente'] * 10, 1, signe=True)} point tous les dix ans"
        f" ({fr_p(t_industrie['p'])}).")

    return {
        "question": "L'Algérie a-t-elle diversifié son économie ?",
        "verdict": verdict,
        "conclusion": conclusion,
        "conditions": conditions,
        "seuil": SEUIL_EXPORTATIONS,
        "derniere_valeur": {"annee": derniere, "carburants": arrondi(carburants[derniere])},
        "sommet_industrie": {"annee": sommet, "valeur": arrondi(industrie[sommet])},
        "tendances": {"industrie": t_industrie, "carburants_depuis_1980": t_carburants},
        "decennies": decennies,
        "series": {"carburants": en_points(carburants), "industrie": en_points(industrie)},
        "limites": [
            "L'Algérie n'a pas déclaré ses exportations par produit de 2018 à 2023 : la décennie 2020"
            " ne repose que sur l'année 2024.",
            "La part des carburants dépend aussi du prix : elle baisse quand le baril baisse, sans que"
            " le pays se diversifie.",
            "L'industrie manufacturière comprend le raffinage du pétrole.",
            "Une année ressemble à la précédente : la p-value de la tendance est donc trop optimiste.",
        ],
    }


# --- H3 : les chocs pétroliers touchent le niveau de vie ---------------------------

# (année du choc, série du chômage) : chaque choc est comparé avec une seule source
CHOCS = [(1986, CHOMAGE_FMI), (2014, CHOMAGE_FMI), (2020, CHOMAGE_OIT)]


def duree_du_recul(pib, choc, avant):
    """
    Nombre d'années passées sous la moyenne d'avant le choc, une fois que le PIB par habitant
    est passé dessous (l'année du choc ou dans les 3 années suivantes). 0 s'il n'y passe pas.
    Renvoie aussi l'année du retour, ou None s'il n'a pas encore eu lieu.
    """
    debut = next((a for a in range(choc, choc + 4) if pib[a] < avant), None)
    if debut is None:
        return {"debut": None, "retour": None, "annees": 0}
    retour = next((a for a in range(debut, FIN + 1) if pib[a] >= avant), None)
    return {"debut": debut, "retour": retour, "annees": (retour or FIN + 1) - debut}


def calcul_h3(conn):
    prix = lire_indicateur(conn, PRIX)
    pib, inflation, idh = (lire_indicateur(conn, c) for c in (PIB_HABITANT, INFLATION, IDH))

    chocs = []
    for annee, code_chomage in CHOCS:
        chomage = lire_indicateur(conn, code_chomage)
        avant, apres = range(annee - 3, annee), range(annee + 1, annee + 4)
        mesures = []
        # Le PIB par habitant se dégrade s'il baisse, le chômage et l'inflation s'ils montent
        for nom, serie, unite, sens in (("PIB par habitant", pib, "dollars de 2015", -1),
                                        ("Chômage", chomage, "%", 1), ("Inflation", inflation, "%", 1)):
            m_avant, m_apres = moyenne(serie, avant), moyenne(serie, apres)
            mesures.append({
                "nom": nom, "unite": unite, "avant": m_avant, "apres": m_apres,
                "ecart": arrondi(m_apres - m_avant), "ecart_pourcent": arrondi((m_apres / m_avant - 1) * 100),
                "se_degrade": (m_apres - m_avant) * sens > 0,
                "serie": [{"position": a - annee, "annee": a, "valeur": arrondi(serie[a])}
                          for a in range(annee - 5, annee + 9) if a in serie],
            })
        nb = sum(m["se_degrade"] for m in mesures)
        chocs.append({
            "annee": annee, "avant": [avant[0], avant[-1]], "apres": [apres[0], apres[-1]],
            "source_chomage": "FMI" if code_chomage == CHOMAGE_FMI else "OIT",
            "prix_avant": moyenne(prix, avant), "prix_apres": moyenne(prix, apres),
            "mesures": mesures, "nb_degradations": nb, "touche_le_niveau_de_vie": nb >= 2,
            "recul": duree_du_recul(pib, annee, moyenne(pib, avant)),
        })

    touches = [c for c in chocs if c["touche_le_niveau_de_vie"]]
    longs = [c for c in chocs if c["recul"]["annees"] >= 2]
    if len(touches) == 3 and len(longs) == 3:
        verdict = "confirmée"
    else:
        verdict = "nuancée" if touches else "non confirmée"

    # Un écart minuscule compte comme une dégradation : le critère le veut, mais il faut le dire
    faibles = [f"En {c['annee']}, {m['nom'].lower()} : hausse de seulement {fr(m['ecart'])} point. Le critère"
               " fixé d'avance la compte comme une dégradation, mais elle est négligeable."
               for c in chocs for m in c["mesures"] if m["unite"] == "%" and 0 < m["ecart"] < 0.1]

    def phrase_recul(c):
        r = c["recul"]
        if r["annees"] == 0:
            return f"pas de recul après {c['annee']}"
        ans = f"{r['annees']} an{'s' if r['annees'] > 1 else ''} après {c['annee']}"
        return ans if r["retour"] else ans + f", toujours pas revenu en {FIN}"

    nb = len(touches)
    conclusion = (
        f"{nb} choc{'s' if nb > 1 else ''} sur 3 dégrade{'nt' if nb > 1 else ''} au moins deux des trois"
        " indicateurs. Mais le PIB par habitant ne reste pas toujours sous son niveau d'avant le choc : "
        + ", ".join(phrase_recul(c) for c in chocs) + ".")

    return {
        "question": "Les chocs pétroliers touchent-ils le niveau de vie des Algériens ?",
        "verdict": verdict,
        "conclusion": conclusion,
        "conditions": {"nb_chocs_qui_touchent": len(touches), "nb_reculs_de_2_ans_ou_plus": len(longs)},
        "chocs": chocs,
        "series": {"pib_par_habitant": en_points(pib), "idh": en_points(idh)},
        "limites": [
            "Trois chocs ne suffisent pas pour un test statistique : nous décrivons ce qui s'est passé.",
            "En 2020, l'effet du pétrole se mélange à celui du confinement, et le prix du baril a dépassé dès 2021 son niveau d'avant.",
            "Les chiffres du chômage des années 1980 sont des estimations.",
            "D'autres causes ont pu jouer après chaque choc, comme la crise politique des années 1990.",
        ] + faibles,
    }


# --- H4 : moins de pétrole à vendre -------------------------------------------------

def calcul_h4(conn):
    def bilan(produit):
        """Production, consommation et part exportable d'un produit, sur les années communes."""
        production = lire_energie(conn, produit, "production")
        consommation = lire_energie(conn, produit, "consommation")
        annees = sorted(production.keys() & consommation.keys())
        production = {a: production[a] for a in annees}
        consommation = {a: consommation[a] for a in annees}
        part = {a: (production[a] - consommation[a]) / production[a] * 100 for a in annees}
        return production, consommation, part

    production, consommation, part = bilan("petrole")
    t = {"production": tendance(production), "consommation": tendance(consommation),
         "part_exportable": tendance(part)}
    conditions = {
        "production_sans_hausse": not monte(t["production"]),
        "consommation_en_hausse": monte(t["consommation"]),
        "part_exportable_en_baisse": baisse(t["part_exportable"]),
    }
    vraies = sum(conditions.values())
    verdict = {3: "confirmée", 0: "non confirmée"}.get(vraies, "nuancée")

    # En complément, sans changer le verdict : depuis le sommet de la production
    sommet = max(production, key=production.get)
    depuis_sommet = {"production": tendance(production, sommet), "consommation": tendance(consommation, sommet),
                     "part_exportable": tendance(part, sommet)}

    debut, fin = min(production), max(production)
    conclusion = (
        f"Depuis {debut}, la consommation monte de {fr(t['consommation']['pente'], 1)} milliers de barils par jour"
        f" chaque année ({fr_p(t['consommation']['p'])}), et la part exportable passe de {fr(part[debut], 0)} % à"
        f" {fr(part[fin], 0)} % de la production ({fr_p(t['part_exportable']['p'])} pour sa tendance)."
        f" La production, elle, {'monte' if monte(t['production']) else 'ne monte pas de façon significative'}"
        f" sur toute la période ({fr_p(t['production']['p'])}), mais elle a perdu"
        f" {fr((1 - production[fin] / production[sommet]) * 100, 0)} % depuis son sommet de {sommet}.")

    gaz_production, gaz_consommation, gaz_part = bilan("gaz")

    def series(p, c, r):
        return [{"annee": a, "production": arrondi(p[a]), "consommation": arrondi(c[a]),
                 "part_exportable": arrondi(r[a])} for a in p]

    return {
        "question": "L'Algérie a-t-elle de moins en moins de pétrole à vendre ?",
        "verdict": verdict,
        "conclusion": conclusion,
        "conditions": conditions,
        "tendances": t,
        "sommet_production": {"annee": sommet, "valeur": arrondi(production[sommet])},
        "depuis_le_sommet": depuis_sommet,
        "petrole": {"unite": "milliers de barils par jour", "serie": series(production, consommation, part)},
        "gaz": {"unite": "milliards de m³ par an", "serie": series(gaz_production, gaz_consommation, gaz_part),
                "tendances": {"production": tendance(gaz_production), "consommation": tendance(gaz_consommation),
                              "part_exportable": tendance(gaz_part)}},
        "limites": [
            "La part exportable est un maximum théorique, pas les exportations réelles.",
            "Une année ressemble à la précédente : les p-values des tendances sont donc trop optimistes.",
            "La production dépend aussi des quotas de l'OPEP, pas seulement des gisements.",
        ],
    }


# --- Lancement seul : affiche les résultats -----------------------------------------

def afficher(nom, resultat):
    print(f"\n=== {nom} : {resultat['question']}")
    print(f"{resultat['verdict'].upper()}. {resultat['conclusion']}")


if __name__ == "__main__":
    conn = connexion()
    for nom, calcul in (("H1", calcul_h1), ("H2", calcul_h2), ("H3", calcul_h3), ("H4", calcul_h4)):
        afficher(nom, calcul(conn))
    conn.close()
