"""
API REST : onze indicateurs annuels de la Banque mondiale pour l'Algérie.

Source principale : l'API v2. Si elle est en panne, le script passe à Data360, l'autre
API officielle. Data360 donne les mêmes indicateurs, mais elle est parfois mise à jour plus
tard : ses valeurs complètent la base, sans jamais remplacer celles de la v2.
"""

import time

import config
import db

INDICATEURS = [
    "NY.GDP.MKTP.KD.ZG",   # croissance du PIB (%)
    "FI.RES.XGLD.CD",      # réserves de change, sans l'or (dollars)
    "PA.NUS.FCRF",         # taux de change (dinars pour un dollar)
    "TX.VAL.FUEL.ZS.UN",   # carburants (% des exportations de marchandises)
    "NV.AGR.TOTL.ZS",      # agriculture (% du PIB)
    "NY.GDP.PCAP.KD",      # PIB par habitant (dollars constants)
    "FP.CPI.TOTL.ZG",      # inflation (%)
    "SL.UEM.TOTL.ZS",      # chômage, estimation de l'OIT (%)
    "NY.GDP.PETR.RT.ZS",   # rente pétrolière (% du PIB)
    "NY.GDP.NGAS.RT.ZS",   # rente gazière (% du PIB)
    "SP.POP.TOTL",         # population
]


def lire_v2(code):
    """Lit un indicateur avec l'API v2. Renvoie {année: valeur}, sans les années vides."""
    url = f"{config.URL_BANQUE_MONDIALE}/{config.CODE_ISO3}/indicator/{code}"
    # Une ligne par année depuis 1960 : 200 lignes suffisent, il n'y a qu'une page.
    reponse = config.telecharger(url, {"format": "json", "per_page": 200})
    config.garder_brut(f"banque_mondiale_{code}.json", reponse.content)
    donnees = reponse.json()                 # [informations, observations]
    if len(donnees) < 2 or not donnees[1]:
        raise RuntimeError(f"{code} : réponse inattendue de l'API v2")
    return {int(obs["date"]): float(obs["value"])
            for obs in donnees[1] if obs["value"] is not None}


def lire_data360(code):
    """Même chose avec l'API Data360, utilisée en secours."""
    reponse = config.telecharger(config.URL_DATA360, {
        "DATABASE_ID": "WB_WDI",
        "INDICATOR": "WB_WDI_" + code.replace(".", "_"),
        "REF_AREA": config.CODE_ISO3,
    })
    config.garder_brut(f"data360_{code}.json", reponse.content)
    return {int(obs["TIME_PERIOD"]): float(obs["OBS_VALUE"])
            for obs in reponse.json()["value"] if obs["OBS_VALUE"] is not None}


def lire_tout(lire):
    """Lit tous les indicateurs avec la même API, pour ne pas mélanger deux versions."""
    donnees = {}
    for code in INDICATEURS:
        donnees[code] = lire(code)
        time.sleep(config.PAUSE)
    return donnees


def collecter(conn):
    # 1. Télécharger
    try:
        source, donnees = "Banque mondiale (API v2)", lire_tout(lire_v2)
    except (RuntimeError, ValueError) as erreur:   # panne, ou réponse illisible
        print(f"  API v2 indisponible ({erreur}), passage à Data360")
        source, donnees = "Banque mondiale (API Data360)", lire_tout(lire_data360)

    # 2. Enregistrer. Avec Data360, seules les années absentes de la base sont ajoutées.
    en_secours = "Data360" in source
    total = sum(db.enregistrer_mesures(conn, code, valeurs, source, remplacer=not en_secours)
                for code, valeurs in donnees.items())
    return total, f"{source}, {len(donnees)} indicateurs"


if __name__ == "__main__":
    db.lancer("api_banque_mondiale", collecter)
