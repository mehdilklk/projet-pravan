"""
Calcul des trois hypothèses à partir de la base MySQL.

Chaque fonction calcul_hX(conn) renvoie un dictionnaire prêt à être envoyé en JSON
par l'API : les chiffres, les séries à tracer, le verdict et une phrase de conclusion.
Les critères de décision ont été fixés avant les calculs (docs/sources_et_hypotheses.md).

Lancement seul, depuis la racine du projet : python -m analyse.hypotheses
"""

from itertools import permutations

import numpy as np
from scipy import stats

from collecte.db import connexion

SEUIL_P = 0.05            # seuil de signification
DEBUT, FIN = 2000, 2025   # période étudiée (H2 s'arrête en 2021, comme la rente)
FIN_RENTE = 2021
SEUIL_PRODUCTION = 10000  # barils par jour
MIN_ANNEES = 20           # nombre minimal d'années pour étudier un pays dans H1
SEUIL_FORTE_RENTE = 10    # % du PIB

CROISSANCE = "NY.GDP.MKTP.KD.ZG"
RENTE = "NY.GDP.PETR.RT.ZS"
PIB_PPA = "NY.GDP.PCAP.PP.KD"
IDH = "IDH"


# --- Outils -----------------------------------------------------------------

def requete(conn, sql, parametres=()):
    """Exécute une requête paramétrée et renvoie toutes les lignes."""
    with conn.cursor() as curseur:
        curseur.execute(sql, parametres)
        return curseur.fetchall()


def lire_pays(conn):
    """{code ISO3: {"nom": ..., "statut": ...}}"""
    lignes = requete(conn, "SELECT code_iso3, nom, statut_producteur FROM pays ORDER BY nom")
    return {code: {"nom": nom, "statut": statut} for code, nom, statut in lignes}


def lire_indicateur(conn, indicateur, debut, fin):
    """{code ISO3: {année: valeur}}"""
    lignes = requete(
        conn,
        "SELECT code_iso3, annee, valeur FROM mesure"
        " WHERE code_indicateur = %s AND annee BETWEEN %s AND %s ORDER BY annee",
        (indicateur, debut, fin))
    resultat = {}
    for code, annee, valeur in lignes:
        resultat.setdefault(code, {})[annee] = valeur
    return resultat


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


def correlations(x, y):
    """Corrélations de Pearson (valeurs) et de Spearman (rangs), avec leur p-value."""
    pearson, spearman = stats.pearsonr(x, y), stats.spearmanr(x, y)
    return {
        "n": len(x),
        "pearson": arrondi(pearson.statistic), "p_pearson": arrondi(pearson.pvalue),
        "spearman": arrondi(spearman.statistic), "p_spearman": arrondi(spearman.pvalue),
    }


def regression(x, y):
    """Droite de régression y = pente * x + constante."""
    droite = stats.linregress(x, y)
    return {
        "n": len(x), "pente": arrondi(droite.slope), "constante": arrondi(droite.intercept),
        "r2": arrondi(droite.rvalue ** 2), "p": arrondi(droite.pvalue),
    }


def correlation_minimale(n):
    """Plus petite corrélation significative au seuil de 5 % pour n observations."""
    t = stats.t.ppf(1 - SEUIL_P / 2, n - 2)
    return float(t / np.sqrt(n - 2 + t ** 2))


def ecart_entre_correlations(x, y1, y2):
    """
    Deux groupes sont comparés au même Brent x : l'écart entre leurs corrélations de Spearman
    est-il significatif ? Test de Williams, fait pour deux corrélations qui partagent une variable.
    """
    n = len(x)
    r1, r2, r12 = (stats.spearmanr(a, b).statistic for a, b in ((x, y1), (x, y2), (y1, y2)))
    moyenne = (r1 + r2) / 2
    determinant = 1 - r1 ** 2 - r2 ** 2 - r12 ** 2 + 2 * r1 * r2 * r12
    t = (r1 - r2) * np.sqrt((n - 1) * (1 + r12) / (
        2 * determinant * (n - 1) / (n - 3) + moyenne ** 2 * (1 - r12) ** 3))
    p = 2 * stats.t.sf(abs(t), n - 3)
    return {"ecart": arrondi(r1 - r2), "t": arrondi(t), "p": arrondi(p)}


def positif_et_significatif(c):
    """Le coefficient de Spearman décide, car il résiste mieux aux valeurs extrêmes."""
    return c["spearman"] > 0 and c["p_spearman"] < SEUIL_P


# --- H1 : Brent et croissance -----------------------------------------------

def calcul_h1(conn):
    pays = lire_pays(conn)
    croissance = lire_indicateur(conn, CROISSANCE, DEBUT, FIN)
    annees = list(range(DEBUT, FIN + 1))

    # Variation annuelle du Brent, en %. Il faut remonter à 1998 pour avoir la
    # variation de 1999, utilisée avec un an de décalage pour l'année 2000.
    prix = {annee: float(p) for annee, p in
            requete(conn, "SELECT annee, prix_moyen FROM prix_brent_annuel")}
    variation = {a: (prix[a] / prix[a - 1] - 1) * 100 for a in range(DEBUT - 1, FIN + 1)}

    # Échantillon : producteurs avec au moins 20 ans de croissance connue et 20 ans
    # de production au-dessus du seuil ; non-producteurs avec 20 ans de croissance.
    annees_production = dict(requete(
        conn,
        "SELECT code_iso3, COUNT(*) FROM production"
        " WHERE annee BETWEEN %s AND %s AND barils_jour >= %s GROUP BY code_iso3",
        (DEBUT, FIN, SEUIL_PRODUCTION)))
    assez = [code for code in pays if len(croissance.get(code, {})) >= MIN_ANNEES]
    producteurs = [c for c in assez if pays[c]["statut"] != "non_producteur"
                   and annees_production.get(c, 0) >= MIN_ANNEES]
    temoins = [c for c in assez if pays[c]["statut"] == "non_producteur"]

    def moyenne(codes):
        """Croissance moyenne d'un groupe de pays, année par année."""
        return [np.mean([croissance[c][a] for c in codes if a in croissance[c]]) for a in annees]

    moy_producteurs, moy_temoins = moyenne(producteurs), moyenne(temoins)

    def brent(decalage):
        return [variation[a - decalage] for a in annees]

    def correlation_pays(code, decalage):
        connues = [a for a in annees if a in croissance[code]]
        return correlations([variation[a - decalage] for a in connues],
                            [croissance[code][a] for a in connues])

    # Les trois conditions, examinées sans décalage puis avec un an de décalage
    resultats = []
    for decalage in (0, 1):
        groupe = correlations(brent(decalage), moy_producteurs)
        temoin = correlations(brent(decalage), moy_temoins)
        par_pays = [{"code_iso3": c, "nom": pays[c]["nom"], **correlation_pays(c, decalage)}
                    for c in producteurs]
        par_pays.sort(key=lambda ligne: -ligne["spearman"])
        nb = sum(positif_et_significatif(ligne) for ligne in par_pays)
        resultats.append({
            "decalage": decalage,
            "producteurs": groupe,
            "non_producteurs": temoin,
            "ecart_entre_les_groupes": ecart_entre_correlations(
                brent(decalage), moy_producteurs, moy_temoins),
            "regression": regression(brent(decalage), moy_producteurs),
            "regression_non_producteurs": regression(brent(decalage), moy_temoins),
            "pays": par_pays,
            "nb_pays_significatifs": nb,
            "conditions": {
                "correlation_positive_et_significative": positif_et_significatif(groupe),
                "plus_forte_que_les_non_producteurs": groupe["spearman"] > temoin["spearman"],
                "significative_dans_plus_de_la_moitie_des_pays": nb > len(producteurs) / 2,
            },
        })

    retenu = max(resultats, key=lambda r: r["producteurs"]["spearman"])
    d = retenu["decalage"]
    vraies = sum(retenu["conditions"].values())
    # "non confirmée" et pas "rejetée" : un test non significatif ne prouve pas l'absence de lien
    verdict = {3: "confirmée", 0: "non confirmée"}.get(vraies, "nuancée")

    # Vérification : le résultat dépend-il de la Libye ou de l'année 2020 ?
    sans_libye = moyenne([c for c in producteurs if c != "LBY"])
    sans_2020 = [i for i, a in enumerate(annees) if a != 2020]
    verifications = {
        "sans_la_libye": correlations(brent(d), sans_libye),
        "sans_2020": correlations([brent(d)[i] for i in sans_2020],
                                  [moy_producteurs[i] for i in sans_2020]),
        "non_producteurs_sans_2020": correlations([brent(d)[i] for i in sans_2020],
                                                  [moy_temoins[i] for i in sans_2020]),
    }

    debut_phrase = "H1 n'est pas confirmée." if vraies == 0 else f"H1 est {verdict}."
    quand = "la même année" if d == 0 else "avec un an de décalage"
    p, t = retenu["producteurs"], retenu["non_producteurs"]
    conclusion = (
        f"{debut_phrase} Sur {p['n']} ans, la croissance moyenne des {len(producteurs)} producteurs"
        f" et la variation du Brent ont une corrélation de {fr(p['spearman'])} ({fr_p(p['p_spearman'])})"
        f" {quand}, contre {fr(t['spearman'])} ({fr_p(t['p_spearman'])}) pour les non-producteurs."
        f" Pris un par un, {retenu['nb_pays_significatifs']} producteurs sur {len(producteurs)}"
        f" ont un lien positif et significatif.")

    seuil = correlation_minimale(len(annees))
    ecart = retenu["ecart_entre_les_groupes"]

    return {
        "question": "La croissance des pays producteurs suit-elle le prix du Brent ?",
        "verdict": verdict,
        "conclusion": conclusion,
        "decalage_retenu": d,
        "correlation_minimale_significative": arrondi(seuil),
        "resultats": resultats,
        "verifications": verifications,
        "echantillon": {
            "annees": [DEBUT, FIN],
            "producteurs": producteurs,
            "non_producteurs": temoins,
            "producteurs_exclus": [c for c in pays if pays[c]["statut"] != "non_producteur"
                                   and c not in producteurs],
        },
        "series": [
            {"annee": a, "variation_brent": arrondi(variation[a]),
             "variation_brent_annee_precedente": arrondi(variation[a - 1]),
             "croissance_producteurs": arrondi(moy_producteurs[i]),
             "croissance_non_producteurs": arrondi(moy_temoins[i])}
            for i, a in enumerate(annees)],
        "limites": [
            "Une corrélation ne prouve pas une cause.",
            "Une crise mondiale comme celle de 2020 fait baisser à la fois le Brent et la croissance.",
            f"Avec {len(producteurs)} tests par décalage, un pays environ peut sembler significatif par hasard.",
            "Nous retenons le meilleur de deux décalages, ce qui augmente un peu ce risque.",
            f"Avec {len(annees)} années, seule une corrélation d'environ {fr(seuil)} ou plus peut être"
            " significative : un lien plus faible existe peut-être sans être détecté.",
            f"L'écart entre {fr(p['spearman'])} et {fr(t['spearman'])} "
            + ("est significatif" if ecart["p"] < SEUIL_P else
               "n'est pas significatif : nous n'affirmons pas que le lien est plus faible chez les producteurs")
            + f" (test de Williams, {fr_p(ecart['p'])}).",
        ],
    }


# --- H2 : rente et développement humain --------------------------------------

def calcul_h2(conn):
    pays = lire_pays(conn)
    rentes = lire_indicateur(conn, RENTE, DEBUT, FIN_RENTE)
    idh = lire_indicateur(conn, IDH, DEBUT, FIN_RENTE)
    pib = lire_indicateur(conn, PIB_PPA, FIN_RENTE, FIN_RENTE)

    # Une ligne par pays ayant une rente et un IDH en 2021
    lignes = []
    for code, infos in pays.items():
        if code not in rentes or FIN_RENTE not in idh.get(code, {}):
            continue
        debut, fin = idh[code].get(DEBUT), idh[code][FIN_RENTE]
        rente = float(np.mean(list(rentes[code].values())))
        lignes.append({
            "code_iso3": code, "nom": infos["nom"], "statut": infos["statut"],
            "rente_moyenne": rente, "annees_rente": len(rentes[code]),
            "forte_rente": rente >= SEUIL_FORTE_RENTE,
            "idh": fin, "progression_idh": None if debut is None else arrondi(fin - debut),
            "pib_habitant": pib.get(code, {}).get(FIN_RENTE),
            "idh_attendu": None, "ecart_idh": None,
        })

    # 1. Corrélations : rente et niveau d'IDH, puis rente et progression de l'IDH
    niveau = correlations([l["rente_moyenne"] for l in lignes], [l["idh"] for l in lignes])
    avec_debut = [l for l in lignes if l["progression_idh"] is not None]
    progression = correlations([l["rente_moyenne"] for l in avec_debut],
                               [l["progression_idh"] for l in avec_debut])

    # 2. À revenu égal : IDH attendu = droite de régression sur le logarithme du PIB
    avec_pib = [l for l in lignes if l["pib_habitant"] is not None]
    droite = regression([np.log(l["pib_habitant"]) for l in avec_pib], [l["idh"] for l in avec_pib])
    for l in avec_pib:
        attendu = droite["constante"] + droite["pente"] * np.log(l["pib_habitant"])
        l["idh_attendu"], l["ecart_idh"] = float(attendu), float(l["idh"] - attendu)
    forts = [l["ecart_idh"] for l in avec_pib if l["forte_rente"]]
    autres = [l["ecart_idh"] for l in avec_pib if not l["forte_rente"]]
    test = stats.mannwhitneyu(forts, autres, alternative="two-sided")
    ecarts = {
        "seuil_forte_rente": SEUIL_FORTE_RENTE,
        "forte_rente": {"n": len(forts), "ecart_moyen": arrondi(np.mean(forts)),
                        "ecart_median": arrondi(np.median(forts)),
                        "nb_sous_l_attendu": sum(e < 0 for e in forts)},
        "autres": {"n": len(autres), "ecart_moyen": arrondi(np.mean(autres)),
                   "ecart_median": arrondi(np.median(autres))},
        "p_mann_whitney": arrondi(test.pvalue),
    }

    # Corrélation parmi les seuls producteurs, en complément
    producteurs = [l for l in lignes if l["statut"] != "non_producteur"]
    niveau_producteurs = correlations([l["rente_moyenne"] for l in producteurs],
                                      [l["idh"] for l in producteurs])

    # On arrondit seulement maintenant : arrondir avant les calculs créerait de fausses
    # égalités entre pays et changerait les rangs utilisés par Spearman.
    for l in lignes:
        l["rente_moyenne"] = arrondi(l["rente_moyenne"])
        if l["ecart_idh"] is not None:
            l["idh_attendu"], l["ecart_idh"] = arrondi(l["idh_attendu"]), arrondi(l["ecart_idh"])

    conditions = {
        "rente_non_liee_positivement_a_l_idh": not positif_et_significatif(niveau),
        "forte_rente_sous_l_idh_attendu":
            ecarts["forte_rente"]["ecart_median"] < 0 and ecarts["p_mann_whitney"] < SEUIL_P,
    }
    verdict = {2: "confirmée", 1: "nuancée", 0: "rejetée"}[sum(conditions.values())]
    f = ecarts["forte_rente"]
    conclusion = (
        f"H2 est {verdict}. Sur {niveau['n']} pays, la rente moyenne et l'IDH de {FIN_RENTE} ont une"
        f" corrélation de {fr(niveau['spearman'])} ({fr_p(niveau['p_spearman'])})."
        f" À revenu égal, les {f['n']} pays à forte rente ont un IDH qui s'écarte en moyenne de"
        f" {fr(f['ecart_moyen'], 3, signe=True)} de la valeur attendue, contre"
        f" {fr(ecarts['autres']['ecart_moyen'], 3, signe=True)} pour les autres"
        f" ({fr_p(ecarts['p_mann_whitney'])}) ; {f['nb_sous_l_attendu']} sur {f['n']} sont au-dessous.")

    return {
        "question": "Une rente pétrolière élevée va-t-elle avec un meilleur développement humain ?",
        "verdict": verdict,
        "conclusion": conclusion,
        "correlation_rente_idh": niveau,
        "correlation_rente_progression_idh": progression,
        "correlation_rente_idh_producteurs": niveau_producteurs,
        "regression_idh_log_pib": droite,
        "a_revenu_egal": ecarts,
        "conditions": conditions,
        "pays": sorted(lignes, key=lambda l: -l["rente_moyenne"]),
        "limites": [
            f"L'analyse s'arrête en {FIN_RENTE}, dernière année de la rente pétrolière.",
            "L'IDH contient déjà le revenu par habitant, ce qui lie en partie les deux mesures.",
            f"Le groupe à forte rente est petit ({f['n']} pays) : seul un grand écart peut être détecté.",
            "L'absence de lien significatif ne prouve pas l'absence de lien.",
        ],
    }


# --- H3 : producteurs historiques et nouveaux -------------------------------

def parts(volumes):
    """Part de chaque groupe dans le total, en %."""
    total = sum(volumes.values())
    return {g: v / total * 100 for g, v in volumes.items()}


def effets_sur_la_part(avant, apres):
    """
    Explique la variation de la part des historiques par l'évolution de chaque groupe.

    On part de la situation de départ et on fait passer un seul groupe à la fois à son
    niveau d'arrivée, en notant de combien la part des historiques change. Comme le
    résultat dépend de l'ordre, on essaie tous les ordres et on fait la moyenne.
    La somme des effets est exactement égale à la variation totale.
    """
    ordres = list(permutations(avant))
    effets = dict.fromkeys(avant, 0.0)
    for ordre in ordres:
        volumes = dict(avant)
        for groupe in ordre:
            part_avant = parts(volumes)["historique"]
            volumes[groupe] = apres[groupe]
            effets[groupe] += (parts(volumes)["historique"] - part_avant) / len(ordres)
    return effets


def calcul_h3(conn):
    pays = lire_pays(conn)
    annees = list(range(DEBUT, FIN + 1))
    production = {}
    for code, annee, barils in requete(
            conn, "SELECT code_iso3, annee, barils_jour FROM production"
                  " WHERE annee BETWEEN %s AND %s", (DEBUT, FIN)):
        production[code, annee] = barils

    # Une année sans ligne compte comme une production nulle : .get(..., 0)
    # (choix justifié dans docs/qualite_donnees.md, partie 6)
    def volume(codes, annee):
        return sum(production.get((code, annee), 0) for code in codes)

    def volume_moyen(codes, periode):
        return float(np.mean([volume(codes, a) for a in periode]))

    groupes = {statut: [c for c in pays if pays[c]["statut"] == statut]
               for statut in ("historique", "nouveau", "non_producteur")}

    def comparer(periode_1, periode_2):
        """Compare deux périodes : volumes, parts, et les deux effets séparés."""
        avant = {g: volume_moyen(codes, periode_1) for g, codes in groupes.items()}
        apres = {g: volume_moyen(codes, periode_2) for g, codes in groupes.items()}
        parts_avant, parts_apres = parts(avant), parts(apres)
        effets = effets_sur_la_part(avant, apres)
        variation = parts_apres["historique"] - parts_avant["historique"]
        perte = avant["historique"] - apres["historique"]
        gain = apres["nouveau"] - avant["nouveau"]
        return {
            "periodes": [[periode_1[0], periode_1[-1]], [periode_2[0], periode_2[-1]]],
            "groupes": {g: {
                "volume_avant": round(avant[g]), "volume_apres": round(apres[g]),
                "variation_volume": round(apres[g] - avant[g]),
                "part_avant": arrondi(parts_avant[g]), "part_apres": arrondi(parts_apres[g]),
            } for g in groupes},
            "variation_total": round(sum(apres.values()) - sum(avant.values())),
            # Part des volumes perdus par les historiques que les nouveaux remplacent, en %
            "compensation": arrondi(gain / perte * 100) if perte > 0 else None,
            "variation_part_historiques": arrondi(variation),
            "effet_des_historiques": arrondi(effets["historique"]),
            "effet_des_nouveaux": arrondi(effets["nouveau"]),
            "effet_des_non_producteurs": arrondi(effets["non_producteur"]),
        }

    debut, fin = [2000, 2001, 2002], [2023, 2024, 2025]
    principal = comparer(debut, fin)
    # En complément : depuis les trois années où les historiques ont produit le plus
    sommet = max(([a, a + 1, a + 2] for a in range(DEBUT, FIN - 1)),
                 key=lambda periode: volume_moyen(groupes["historique"], periode))
    depuis_sommet = comparer(sommet, fin)

    # Évolution par pays. Les deux Soudans sont réunis : avant 2012, l'EIA compte la
    # production du Soudan du Sud dans celle du Soudan.
    unites = [(pays[c]["nom"], pays[c]["statut"], [c])
              for c in groupes["historique"] + groupes["nouveau"] if c not in ("SDN", "SSD")]
    unites.append(("Soudan et Soudan du Sud", "historique", ["SDN", "SSD"]))
    nb_ans = fin[1] - debut[1]
    evolution = []
    for nom, statut, codes in unites:
        avant, apres = volume_moyen(codes, debut), volume_moyen(codes, fin)
        # Le taux annuel moyen n'existe pas si la production de départ est nulle
        taux = ((apres / avant) ** (1 / nb_ans) - 1) * 100 if avant > 0 else None
        evolution.append({
            "nom": nom, "codes": codes, "statut": statut,
            "volume_avant": round(avant), "volume_apres": round(apres),
            "variation_volume": round(apres - avant),
            "taux_annuel_moyen": None if taux is None else arrondi(taux),
            "variation_depuis_sommet": round(apres - volume_moyen(codes, sommet)),
        })
    evolution.sort(key=lambda e: e["variation_volume"])

    baisse = principal["variation_part_historiques"]
    conditions = {
        "part_des_historiques_en_baisse": baisse < 0,
        "baisse_expliquee_surtout_par_les_nouveaux":
            baisse < 0 and principal["effet_des_nouveaux"] / baisse > 0.5,
    }
    verdict = {2: "confirmée", 1: "nuancée", 0: "rejetée"}[sum(conditions.values())]

    def milliers(x):
        return f"{x / 1000:+,.0f}".replace(",", " ")

    h, n = principal["groupes"]["historique"], principal["groupes"]["nouveau"]
    hs, ns = depuis_sommet["groupes"]["historique"], depuis_sommet["groupes"]["nouveau"]
    conclusion = (
        f"H3 est {verdict}. Entre 2000-2002 et 2023-2025, la part des historiques passe de"
        f" {fr(h['part_avant'], 1)} % à {fr(h['part_apres'], 1)} %, soit {fr(baisse, 1, signe=True)} points :"
        f" {fr(principal['effet_des_nouveaux'], 1, signe=True)} par la hausse des nouveaux,"
        f" {fr(principal['effet_des_historiques'], 1, signe=True)} par la baisse des historiques et"
        f" {fr(principal['effet_des_non_producteurs'], 1, signe=True)} par le recul des très petits producteurs."
        f" En volume, les historiques varient de {milliers(h['variation_volume'])} milliers de barils par"
        f" jour et les nouveaux de {milliers(n['variation_volume'])}."
        f" Depuis le sommet de {sommet[0]}-{sommet[-1]}, les historiques varient de"
        f" {milliers(hs['variation_volume'])} milliers de barils par jour et les nouveaux de"
        f" {milliers(ns['variation_volume'])} : ils ne compensent que"
        f" {fr(depuis_sommet['compensation'], 0)} % des volumes perdus.")

    series = []
    for a in annees:
        volumes = {g: volume(codes, a) for g, codes in groupes.items()}
        series.append({"annee": a, "volumes": volumes,
                       "parts": {g: arrondi(p) for g, p in parts(volumes).items()}})

    return {
        "question": "Les producteurs historiques perdent-ils des parts face aux nouveaux ?",
        "verdict": verdict,
        "conclusion": conclusion,
        "unite": "barils par jour",
        "comparaison": principal,
        "depuis_le_sommet": depuis_sommet,
        "conditions": conditions,
        "series": series,
        "pays": evolution,
        "choix_de_methode": "Les années absentes des données de l'EIA sont comptées comme une production nulle.",
        "limites": [
            "Il n'y a que quatre nouveaux producteurs, et le Sénégal ne produit que depuis 2024.",
            "Le résultat en volume dépend de l'année de départ : il faut lire les deux comparaisons.",
            "Une baisse de production peut venir d'une guerre, des quotas de l'OPEP ou de gisements"
            " épuisés : ces données ne permettent pas de les distinguer.",
        ],
    }


# --- Lancement seul : affiche les résultats ----------------------------------

def afficher(nom, resultat):
    print(f"\n=== {nom} : {resultat['question']}")
    print(resultat["conclusion"])


if __name__ == "__main__":
    conn = connexion()
    afficher("H1", calcul_h1(conn))
    afficher("H2", calcul_h2(conn))
    afficher("H3", calcul_h3(conn))
    conn.close()
