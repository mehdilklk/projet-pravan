# Sources et hypothèses

**Problématique :** l'Algérie est-elle prisonnière de son pétrole ? Dans quelle mesure le prix du baril dicte-t-il l'économie et le niveau de vie des Algériens ?

L'étude porte sur l'Algérie seule. Elle suit ses indicateurs dans le temps, sur la plus longue période disponible, en général de 1970 à 2025. Les couvertures indiquées ici viennent d'appels réels aux sources, faits le 22/12/2026.

## 1. Sources

| Technique | Source | Données pour l'Algérie | Période | Licence |
|---|---|---|---|---|
| API REST (JSON) | Banque mondiale, API v2 | 11 indicateurs annuels | selon l'indicateur | CC BY 4.0 |
| API REST (JSON) | FMI, API DataMapper | chômage, solde courant | 1980-2025 | source à citer |
| API REST (JSON) | ONU, comptes nationaux | industrie manufacturière, PIB | 1970-2024 | libre, source à citer |
| API REST (JSON) | EIA, API v2 (clé gratuite) | pétrole et gaz : production, consommation, exportations | 1973-2025 | domaine public |
| Open data (CSV) | EIA, republié par DataHub | prix quotidien du Brent | 20/05/1987 à aujourd'hui | PDDL |
| Open data (CSV) | Energy Institute, republié par Our World in Data | prix annuel du pétrole | 1861-2025 | CC BY 4.0 |
| Open data (CSV) | PNUD, rapport 2026 | indice de développement humain (IDH) | 1990-2025 | CC BY 3.0 IGO |
| Web scraping (HTML) | Wikipédia | rangs mondiaux, réserves, OPEP, gisements, événements | selon la page | CC BY-SA 4.0 |

### 1.1 Banque mondiale

- **Adresse :** `https://api.worldbank.org/v2/country/DZA/indicator/{code}?format=json&per_page=200`
- **Secours :** l'autre API officielle, Data360 (`https://data360api.worldbank.org/data360/data`), si la première est en panne.

| Code | Contenu | Période | Années manquantes | Usage |
|---|---|---|---|---|
| `NY.GDP.MKTP.KD.ZG` | croissance du PIB (%) | 1961-2025 | aucune | H1 |
| `FI.RES.XGLD.CD` | réserves de change, hors or (dollars) | 1960-2025 | aucune | H1 |
| `PA.NUS.FCRF` | taux de change (dinars pour un dollar) | 1960-2025 | aucune | H1 |
| `TX.VAL.FUEL.ZS.UN` | carburants (% des exportations de marchandises) | 1966-2024 | 1967, 1972, 1988-1991, 2018-2023 | H2 |
| `NV.AGR.TOTL.ZS` | agriculture (% du PIB) | 1999-2025 | aucune | H2, contexte |
| `NY.GDP.PCAP.KD` | PIB par habitant (dollars constants de 2015) | 1960-2025 | aucune | H3 |
| `FP.CPI.TOTL.ZG` | inflation (%) | 1970-2025 | aucune | H3 |
| `SL.UEM.TOTL.ZS` | chômage, estimation de l'OIT (% des actifs) | 1991-2025 | aucune | H3, choc de 2020 |
| `NY.GDP.PETR.RT.ZS` | rente pétrolière (% du PIB) | 1970-2021 | aucune | accueil, contexte |
| `NY.GDP.NGAS.RT.ZS` | rente gazière (% du PIB) | 1970-2021 | aucune | accueil, contexte |
| `SP.POP.TOTL` | population | 1960-2025 | aucune | contexte |

Trois indicateurs prévus au départ ont été remplacés, car leurs données ne convenaient pas :

| Indicateur écarté | Problème constaté | Remplaçant |
|---|---|---|
| `NV.IND.MANF.ZS`, industrie manufacturière | commence en 1999 et passe de 45,0 % du PIB en 2000 à 10,3 % en 2001 : c'est une rupture de la série, pas une vraie baisse | ONU, depuis 1970 |
| `BN.CAB.XOKA.GD.ZS`, solde courant | aucune valeur de 1992 à 2004 | FMI, sans trou depuis 1980 |
| `FI.RES.TOTL.CD`, réserves totales | comprend l'or (73 % du total en 1990), dont la valeur suit le cours de l'or | réserves hors or |

### 1.2 FMI

- **Adresse :** `https://www.imf.org/external/datamapper/api/v1/{code}/DZA`, base « Perspectives de l'économie mondiale » d'octobre 2026.
- **Données :** `LUR`, chômage (1980-2019) ; `BCA_NGDPD`, solde courant en % du PIB (1980-2025).
- **Prévisions écartées :** le fichier va jusqu'en 2031. Nous gardons seulement les années jusqu'à 2025.
- **Contrôle :** les deux séries sont proches de celles de la Banque mondiale sur les années communes. L'écart moyen est de 0,2 point pour le solde courant (33 années) et de 0,7 point pour le chômage (29 années).

### 1.3 ONU, comptes nationaux

- **Adresse :** `https://unstats.un.org/unsd/amaapi/api/Data/basic/{série}` (requête POST avec le code pays 12 et les années).
- **Calcul :** part de l'industrie = valeur ajoutée manufacturière (série 22, activité 12) divisée par le PIB (série 2).
- **Contrôle :** sur 2001-2024, le résultat est le même que celui de la Banque mondiale, à 0,2 point près. La série de l'ONU est donc la même mesure, mais plus longue et sans rupture.
- **Limite :** l'industrie manufacturière comprend le raffinage du pétrole.

### 1.4 EIA

- **Adresse :** `https://api.eia.gov/v2/international/data/`, avec `countryRegionId=DZA` et une fréquence annuelle.
- **Clé gratuite :** le script l'envoie dans l'en-tête `X-Api-Key`, pour qu'elle n'apparaisse jamais dans une adresse.

| Produit | Flux | Unité | Période |
|---|---|---|---|
| Pétrole et autres liquides (`53`) | production | milliers de barils par jour | 1973-2025 |
| Pétrole brut et condensats (`57`) | production | milliers de barils par jour | 1973-2025 |
| Produits pétroliers (`5`) | consommation | milliers de barils par jour | 1980-2025 |
| Gaz naturel sec (`26`) | production, consommation | milliards de m³ | 1980-2025 |
| Gaz naturel sec (`26`) | exportations | milliards de m³ | 1990-2025 |

**Piège repéré :** la série du brut n'est pas continue. En 1984 et de 1992 à 2002, elle ne compte pas les condensats, d'où une fausse chute de 1 170 à 745 milliers de barils par jour en 1992, puis une fausse hausse en 2003. Le total des liquides, lui, est continu. C'est donc lui que nous utilisons.

### 1.5 Prix du pétrole

- **Brent quotidien :** `https://raw.githubusercontent.com/datasets/oil-prices/main/data/brent-daily.csv`. Il commence en mai 1987, donc après le contre-choc de 1986.
- **Prix annuel long :** `https://ourworldindata.org/grapher/crude-oil-prices.csv`. Il est en dollars par mètre cube : nous le convertissons en dollars par baril (1 baril = 0,158987 m³).
- **Contrôle :** sur 1988-2025, les deux séries ont un écart moyen de 0,3 %. Nous utilisons la série longue pour les calculs annuels, et le Brent quotidien pour la courbe mensuelle.
- **Limites :** les prix sont en dollars courants, sans correction de l'inflation. Avant 1976, le prix est celui d'un autre brut de référence, car le Brent n'était pas encore exploité.

### 1.6 IDH

- **Adresse :** `https://hdr.undp.org/sites/default/files/2026_HDR/HDR26_Composite_indices_complete_time_series.csv` (encodage Latin-1, une colonne par année).
- **Couverture :** 36 années, de 0,591 en 1990 à 0,775 en 2025, sans trou.

### 1.7 Wikipédia

| Page | Repérage | Données |
|---|---|---|
| [List of countries by oil production](https://en.wikipedia.org/wiki/List_of_countries_by_oil_production) | en-tête « Crude oil extracted » | production et rang mondial (17ᵉ sur 101, janvier 2026) |
| [List of countries by proven oil reserves](https://en.wikipedia.org/wiki/List_of_countries_by_proven_oil_reserves) | en-tête « U.S. EIA » | réserves de pétrole et rang (16ᵉ) |
| [List of countries by natural gas production](https://en.wikipedia.org/wiki/List_of_countries_by_natural_gas_production) | en-tête « Natural Gas Production » | production de gaz et rang (10ᵉ sur 77, 2025) |
| [List of countries by natural gas proven reserves](https://en.wikipedia.org/wiki/List_of_countries_by_natural_gas_proven_reserves) | en-tête « U.S. EIA » | réserves de gaz et rang (11ᵉ) |
| [OPEC](https://en.wikipedia.org/wiki/OPEC) | en-tête « Duration of membership » | date d'adhésion (1969) |
| [Sonatrach](https://en.wikipedia.org/wiki/Sonatrach) | en-têtes « Field » et « Annual production » | gisements de Hassi Messaoud et Hassi R'Mel |
| Pages de la partie 2 | phrase qui contient l'année et le mot cherché | événements |

- **Règles du site :** `robots.txt` autorise `/wiki/`. Le script s'identifie avec un `User-Agent` explicite et attend entre deux pages.
- **Rang :** il n'est pas écrit dans les pages. Nous le calculons en classant les pays, sans les lignes de total.
- **Nettoyage :** notes `[1]`, séparateurs de milliers, mentions `( OPEC )` et `*` collées aux noms.
- **Limite :** la production affichée vient elle-même de l'EIA. Elle ne peut donc pas servir à confirmer l'EIA.

## 2. Événements affichés sur les courbes

| Année | Événement | Page de référence |
|---|---|---|
| 1969 | Adhésion de l'Algérie à l'OPEP | [OPEP](https://fr.wikipedia.org/wiki/Organisation_des_pays_exportateurs_de_pétrole) |
| 1971 | Nationalisation des hydrocarbures | [Sonatrach](https://fr.wikipedia.org/wiki/Sonatrach) |
| 1973 | Premier choc pétrolier | [Choc pétrolier](https://fr.wikipedia.org/wiki/Choc_pétrolier) |
| 1979 | Deuxième choc pétrolier | [Choc pétrolier](https://fr.wikipedia.org/wiki/Choc_pétrolier) |
| **1986** | **Contre-choc pétrolier** | [Économie de l'Algérie](https://fr.wikipedia.org/wiki/Économie_de_l'Algérie) |
| 1994 | Dévaluation du dinar et rééchelonnement de la dette | [Économie de l'Algérie](https://fr.wikipedia.org/wiki/Économie_de_l'Algérie) |
| 2008 | Prix record, puis chute | [Choc pétrolier](https://fr.wikipedia.org/wiki/Choc_pétrolier) |
| **2014** | **Chute du prix du pétrole** | [Économie de l'Algérie](https://fr.wikipedia.org/wiki/Économie_de_l'Algérie) |
| **2020** | **Covid-19 et chute de la demande** | [Contre-choc pétrolier](https://fr.wikipedia.org/wiki/Contre-choc_pétrolier) |
| 2022 | Guerre en Ukraine, Brent au-dessus de 100 dollars | [Choc pétrolier](https://fr.wikipedia.org/wiki/Choc_pétrolier) |

En gras, les trois chocs étudiés dans H3.

## 3. Hypothèses et méthodes

Les critères de décision sont fixés ici, **avant** de lancer les tests. Le seuil de signification est de 5 % (p < 0,05). Quand nous calculons les corrélations de Pearson et de Spearman, c'est **Spearman qui décide**, car elle résiste mieux aux valeurs extrêmes.

Trois verdicts sont possibles : **confirmée**, **nuancée** ou **non confirmée**. Nous n'écrivons pas « rejetée », car un test non significatif ne prouve pas l'absence de lien.

### H1 : le baril commande l'économie

> Les variations du prix du pétrole se retrouvent dans la croissance, les réserves de change, le solde courant et le taux de change du dinar, la même année ou l'année suivante.

- **Variables :** variation annuelle du prix du pétrole (%), comparée à quatre indicateurs :

| Indicateur | Mesure comparée | Sens attendu si le pétrole monte | Années |
|---|---|---|---|
| Croissance du PIB | taux de croissance (%) | hausse | 1971-2025 |
| Réserves de change hors or | variation (%) | hausse | 1971-2025 |
| Solde courant | variation (points de PIB) | hausse | 1981-2025 |
| Dinars pour un dollar | variation (%) | baisse : le dinar se renforce | 1971-2025 |

- **Méthode :** corrélations de Pearson et de Spearman, la même année puis avec un an de décalage. Régression linéaire simple de la croissance sur la variation du prix. Les corrélations sur les niveaux sont données à titre d'information : deux séries qui montent toutes les deux avec le temps semblent liées même sans rapport entre elles.
- **Un indicateur « suit le baril »** si la corrélation a le sens attendu et si p < 0,025 pour l'un des deux décalages. Le seuil est divisé par deux parce que nous faisons deux essais.
- **Confirmée** si au moins 3 indicateurs sur 4 suivent le baril, **nuancée** si 1 ou 2, **non confirmée** si aucun.
- **Graphiques :** prix du pétrole et indicateur choisi sur deux axes, avec les événements ; nuage de points avec la droite de régression.
- **Limites :** le dinar a été fixé par l'État pendant une grande partie de la période. La croissance dépend aussi des volumes produits, du climat et de la situation politique, en particulier dans les années 1990.

### H2 : pas de vraie diversification

> Les hydrocarbures restent au-dessus de 90 % des exportations, et la part de l'industrie manufacturière dans le PIB ne progresse pas.

- **Variables :** part des carburants dans les exportations de marchandises (47 années entre 1966 et 2024) ; part de l'industrie manufacturière dans le PIB (1970-2024).
- **Méthode :** moyenne par décennie ; tendance par régression linéaire sur le temps (pente et p-value).
- **Deux conditions :**
  1. la moyenne de chaque décennie depuis 1980 et la dernière valeur connue sont au moins égales à 90 % ;
  2. la pente de la part de l'industrie n'est pas positive et significative.
- **Confirmée** si les deux conditions sont vraies, **nuancée** si une seule l'est, **non confirmée** si aucune ne l'est.
- **Graphiques :** les deux courbes avec leur tendance ; barres par décennie.
- **Limites :** l'Algérie n'a pas déclaré ses exportations par produit de 2018 à 2023, y compris dans les bases de l'ONU (Comtrade) et de l'OMC. Ces années restent vides sur les graphiques. L'année 2024 est donc isolée. La part des carburants dépend aussi du prix : elle baisse quand le baril baisse, sans que le pays se diversifie.

### H3 : les chocs pétroliers touchent le niveau de vie

> Après chaque chute forte du prix (1986, 2014, 2020), le PIB par habitant, le chômage et l'inflation se dégradent, et le recul dure plusieurs années.

- **Variables :** PIB par habitant en dollars constants, taux de chômage, inflation.
- **Méthode :** étude d'événements. Pour chaque choc, nous comparons la moyenne des 3 années avant et celle des 3 années après, sans l'année du choc. Le recul commence si le PIB par habitant passe sous sa moyenne d'avant le choc, l'année du choc ou dans les 3 années suivantes. Sa durée est le nombre d'années passées sous cette moyenne avant de la retrouver.

| Choc | Avant | Après | Source du chômage |
|---|---|---|---|
| 1986 | 1983-1985 | 1987-1989 | FMI |
| 2014 | 2011-2013 | 2015-2017 | FMI |
| 2020 | 2017-2019 | 2021-2023 | OIT, par la Banque mondiale |

- **Un choc « touche le niveau de vie »** si au moins 2 indicateurs sur 3 se dégradent : PIB par habitant plus bas, chômage plus haut, inflation plus haute.
- **Confirmée** si les trois chocs touchent le niveau de vie et si le recul du PIB par habitant dure au moins 2 ans à chaque fois. **Nuancée** si c'est vrai pour une partie des chocs. **Non confirmée** si aucun choc ne le touche.
- **Graphiques :** une petite courbe par choc, centrée sur l'année du choc ; IDH en complément.
- **Limites :** trois chocs ne suffisent pas pour un test statistique, nous décrivons donc ce qui s'est passé. En 2020, l'effet du pétrole se mélange à celui du confinement, et le prix du baril a dépassé dès 2021 son niveau d'avant. Les chiffres du chômage des années 1980 sont des estimations.

### H4 (complément) : moins de pétrole à vendre

> La production de pétrole stagne ou décline pendant que la consommation intérieure augmente, ce qui réduit la part exportable.

- **Variables :** production de pétrole et autres liquides, consommation de produits pétroliers (1980-2025, en milliers de barils par jour).
- **Calcul :** part exportable = (production − consommation) / production.
- **Méthode :** tendance de chaque série par régression linéaire sur le temps.
- **Trois conditions :**
  1. la pente de la production n'est pas positive et significative ;
  2. celle de la consommation est positive et significative ;
  3. celle de la part exportable est négative et significative.
- **Confirmée** si les trois conditions sont vraies, **nuancée** si une ou deux le sont, **non confirmée** si aucune ne l'est. Le même calcul depuis le sommet de la production est donné en complément, sans changer le verdict.
- **Graphique :** deux courbes sur la même échelle, avec l'écart entre elles colorié. Le gaz est présenté de la même façon.
- **Limite :** la part exportable est un maximum théorique, pas les exportations réelles.

## 4. Ce que les données ne permettent pas

- Une corrélation ne prouve pas une cause.
- Dans une série annuelle, une année ressemble souvent à la précédente. Les p-values des tendances (H2 et H4) sont donc trop optimistes.
- Les moyennes nationales ne disent rien des écarts entre les régions ou entre les ménages.
- La rente pétrolière est une estimation de la Banque mondiale, pas une recette encaissée par l'État.
