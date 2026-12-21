# Sources et hypothèses

**Problématique :** les pays africains producteurs profitent-ils vraiment de leur pétrole ?

Tous les chiffres de couverture ci-dessous viennent d'appels réels aux sources, faits le 19/12/2026.

## 1. Pays étudiés

Nous étudions les 54 pays d'Afrique, classés par **une seule règle**, calculée sur les données de production de l'EIA :

| Groupe | Règle | Pays |
|---|---|---|
| **Producteurs historiques** (14) | au moins 10 000 barils/jour en 2025, et seuil déjà franchi avant 2000 | Algérie (DZA), Angola (AGO), Cameroun (CMR), Congo (COG), RD Congo (COD), Côte d'Ivoire (CIV), Égypte (EGY), Guinée équatoriale (GNQ), Gabon (GAB), Libye (LBY), Nigeria (NGA), Soudan (SDN), Soudan du Sud (SSD), Tunisie (TUN) |
| **Nouveaux producteurs** (4) | au moins 10 000 barils/jour en 2025, seuil franchi pour la première fois à partir de 2000 | Tchad (TCD, 2003), Ghana (GHA, 2011), Niger (NER, 2012), Sénégal (SEN, 2024) |
| **Non-producteurs** (36) | moins de 10 000 barils/jour en 2025 | BEN, BWA, BFA, BDI, CPV, CAF, COM, DJI, ERI, SWZ, ETH, GMB, GIN, GNB, KEN, LSO, LBR, MDG, MWI, MLI, MRT, MUS, MAR, MOZ, NAM, RWA, STP, SYC, SLE, SOM, ZAF, TZA, TGO, UGA, ZMB, ZWE |

Trois cas particuliers :

- **Ouganda, Mozambique, Namibie :** l'EIA indique une production de brut nulle jusqu'en août 2026, dernier mois disponible. Ils ne peuvent donc pas être comptés parmi les nouveaux producteurs.
- **Soudan du Sud :** sa série commence en 2012, après l'indépendance, mais ses gisements produisaient déjà dans l'ancien Soudan. C'est la seule exception à la règle : nous le classons avec les historiques.
- **Mauritanie et Afrique du Sud :** elles ont dépassé le seuil dans le passé, mais produisent aujourd'hui moins de 1 000 barils/jour.

## 2. Sources

| Donnée | Technique | Source | Période | Couverture en Afrique | Licence |
|---|---|---|---|---|---|
| Rente pétrolière, croissance, PIB/habitant | API REST (JSON) | Banque mondiale | rente 1970-**2021**, autres jusqu'en 2025 | 54 pays (52 pour le PIB/hab. en parité de pouvoir d'achat) | CC BY 4.0 |
| Production de brut | API REST (JSON) | EIA, API v2 | 1973-2025 | 54 pays | domaine public |
| Prix du Brent | Open data (CSV) | EIA, republié par DataHub | 20/05/1987 - 15/12/2026, 9 152 jours | sans objet | PDDL |
| IDH | Open data (CSV) | PNUD, rapport 2026 | 1990-2025 | 54 pays (47 en 2000) | CC BY 3.0 IGO |
| Réserves, membres de l'OPEP, production récente | Web scraping (HTML) | Wikipédia (en anglais) | selon la page | 19 producteurs dans le tableau de production | CC BY-SA 4.0 |

### 2.1 Banque mondiale

- **API v2 :** `https://api.worldbank.org/v2/country/{ISO3}/indicator/{code}?format=json&per_page=…&page=…`
- **API Data360 :** `https://data360api.worldbank.org/data360/data?DATABASE_ID=WB_WDI&INDICATOR=WB_WDI_NY_GDP_PETR_RT_ZS&REF_AREA=DZA&skip=0`
- **Choix :** l'API v2 est la source principale. Elle a été en panne pendant une partie du projet (erreur 502), donc Data360, l'autre API officielle de la Banque mondiale, sert de secours. Data360 couvre les mêmes pays et années, mais avec une version moins récente des données (voir `docs/qualite_donnees.md`).

| Code | Contenu | Usage |
|---|---|---|
| `NY.GDP.PETR.RT.ZS` | rente pétrolière (% du PIB) | H2 |
| `NY.GDP.MKTP.KD.ZG` | croissance du PIB (% par an) | H1 |
| `NY.GDP.PCAP.CD` | PIB par habitant (dollars courants) | page Explorer |
| `NY.GDP.PCAP.PP.KD` | PIB par habitant en parité de pouvoir d'achat (dollars constants de 2021) | H2, comparaison à revenu égal |

**Limites :** la rente s'arrête en 2021. La croissance du Soudan du Sud s'arrête en 2015 et celle de l'Érythrée en 2011.

### 2.2 EIA

- **Route :** `https://api.eia.gov/v2/international/data/` avec `productId=57` (brut et condensats), `activityId=1` (production), l'unité `TBPD` (milliers de barils par jour) et une fréquence annuelle.
- **Clé gratuite obligatoire :** sans clé, l'API répond 403. Le script l'envoie dans l'en-tête `X-Api-Key`, pour qu'elle n'apparaisse jamais dans une adresse. Le pare-feu de l'EIA refuse les `User-Agent` personnalisés : le script garde celui de `python-requests`.
- **Vérification :** les valeurs reçues par l'API sont identiques à celles du fichier public `https://www.eia.gov/opendata/bulk/INTL.zip` (17 Mo), qui contient la série `INTL.57-1-{ISO3}-TBPD.A` de chaque pays.
- **Limite :** 5 000 lignes au maximum par réponse, d'où une pagination.

### 2.3 Prix du Brent

- **Fichier :** `https://raw.githubusercontent.com/datasets/oil-prices/main/data/brent-daily.csv` (colonnes `Date`, `Price`, en dollars par baril).
- **Contrôle :** les 9 152 prix sont identiques à ceux du fichier Excel officiel de l'EIA (`RBRTEd.xls`). Nous utilisons le CSV car il se lit sans bibliothèque supplémentaire.
- **Limite :** l'année 1987 est incomplète, et 2026 n'est pas terminée. Les moyennes annuelles utilisables vont de 1988 à 2025. Des jours manquent de 1993 à 2006, dans le fichier officiel aussi, avec un effet négligeable sur ces moyennes.

### 2.4 IDH

- **Fichier :** `https://hdr.undp.org/sites/default/files/2026_HDR/HDR26_Composite_indices_complete_time_series.csv` (colonnes `iso3`, `country`, `hdi_1990` à `hdi_2025`).
- **Attention :** le fichier est encodé en Latin-1, pas en UTF-8. Il a une colonne par année, à transformer en une ligne par année.
- **Limite :** l'IDH de 2000 manque pour 7 pays (BFA, ERI, GNB, STP, SYC, SOM, SSD).

### 2.5 Wikipédia

| Page | Tableau à repérer | Données |
|---|---|---|
| `List_of_countries_by_oil_production` | en-tête « Crude oil extracted » | production du dernier mois publié (janvier 2026) |
| `List_of_countries_by_proven_oil_reserves` | en-têtes « U.S. EIA », « OPEC », « BP » | réserves prouvées, en millions de barils |
| `OPEC` | « Duration of membership » et « Membership years » | membres actuels et anciens, avec les dates |

- **Règles du site :** `robots.txt` autorise `/wiki/`. Le script s'identifie avec un `User-Agent` explicite et attend entre deux pages.
- **Nettoyage nécessaire :** notes `[1]`, séparateurs de milliers, mentions `( OPEC )` et `*` collées au nom, et correspondance nom → ISO3. Pièges repérés : « Papua New Guinea », « Congo » et « DR Congo », « Niger » et « Nigeria ».
- **Limite :** la production affichée provient elle-même de l'EIA. Elle ne peut donc pas servir à confirmer l'EIA. Pour les réserves, nous retenons la colonne « U.S. EIA », la plus complète.

## 3. Hypothèses et méthodes

Les critères de décision sont fixés ici, **avant** de calculer les résultats. Le seuil de signification est de 5 % (p < 0,05). Quand les coefficients de Pearson et de Spearman sont tous les deux calculés, c'est **Spearman qui décide**, car il résiste mieux aux valeurs extrêmes.

### H1 : la croissance des producteurs suit le prix du Brent

- **Variables :** variation annuelle du Brent moyen (%), croissance annuelle du PIB (%).
- **Échantillon :** 2000-2025, pour les producteurs ayant au moins 20 ans de croissance connue et de production au-dessus du seuil de 10 000 barils/jour, soit 14 pays. Le Ghana, le Niger, le Sénégal et le Soudan du Sud ont trop peu d'années.
- **Méthode :**
  1. corrélations de Pearson et de Spearman par pays, sans décalage puis avec un an de décalage ;
  2. même calcul sur la croissance moyenne des producteurs, puis sur celle de 34 non-producteurs (sans Djibouti ni l'Érythrée, qui n'ont que 12 années) ;
  3. régression linéaire simple croissance ~ variation du Brent.
- **Confirmée si** la corrélation moyenne des producteurs est positive et significative, si elle est plus forte que celle des non-producteurs et si elle est significative dans plus de la moitié des 14 pays. **Nuancée** si une partie seulement est vraie, **non confirmée** si rien ne l'est (nous avions d'abord écrit « rejetée » : seul le mot a changé après le calcul, car un test non significatif ne prouve pas l'absence de lien). Ces trois conditions sont examinées pour chaque décalage, et nous retenons celui où la corrélation des producteurs est la plus forte.
- **Vérification :** le calcul est refait sans la Libye, puis sans l'année 2020, pour voir si le résultat dépend de ces cas extrêmes.
- **Écart entre les deux groupes :** un test de Williams dit si l'écart entre la corrélation des producteurs et celle des non-producteurs est significatif. Ce test a été ajouté après les premiers calculs. Il ne change pas le verdict, mais il limite ce que nous pouvons affirmer.
- **Graphiques :** deux courbes superposées (Brent et croissance), nuage de points avec droite de régression.
- **Limites :** la guerre civile en Libye donne des valeurs extrêmes (-50 % en 2011, +87 % en 2012), d'où l'usage de Spearman. Les crises mondiales comme celle de 2020 font baisser à la fois le Brent et la croissance. Avec autant de tests, quelques-uns peuvent être significatifs par hasard.

### H2 : une rente élevée ne s'accompagne pas d'un IDH plus élevé

- **Variables :** rente moyenne 2000-2021 (% du PIB), IDH en 2021, progression de l'IDH entre 2000 et 2021, PIB par habitant en parité de pouvoir d'achat.
- **Échantillon :** 53 pays pour le niveau d'IDH, 47 pour la progression, 51 pour la comparaison à revenu égal.
- **Méthode :**
  1. corrélation entre la rente et l'IDH, puis entre la rente et la progression de l'IDH ;
  2. comparaison à revenu égal : une régression donne l'IDH attendu pour le PIB par habitant de chaque pays, puis on regarde si les pays à forte rente sont au-dessus ou au-dessous. La régression porte sur le logarithme du PIB par habitant, car 1 000 dollars de plus comptent beaucoup pour un pays pauvre et peu pour un pays riche. Un pays est « à forte rente » si sa rente moyenne atteint 10 % du PIB, soit 9 pays (8 ont un PIB par habitant connu). Le test de Mann-Whitney compare leurs écarts à ceux des autres pays.
- **Confirmée si** la rente n'est pas liée positivement à l'IDH et si les pays à forte rente ont un IDH significativement inférieur à celui attendu pour leur revenu. **Nuancée** si une seule condition est vraie, **rejetée** si aucune ne l'est.
- **Graphiques :** nuage de points étiqueté (rente et IDH), barres classées par écart à l'IDH attendu.
- **Limites :** l'analyse s'arrête en 2021, comme la rente. L'IDH contient déjà le revenu par habitant, ce qui lie en partie les deux mesures. Ne pas trouver de lien ne prouve pas qu'il n'existe pas.

### H3 : les producteurs historiques perdent des parts face aux nouveaux

- **Variables :** production annuelle de brut par pays (milliers de barils par jour).
- **Échantillon :** les 18 producteurs, 2000-2025.
- **Méthode :**
  1. part de chaque groupe dans la production africaine, en comparant les moyennes 2000-2002 et 2023-2025 pour ne pas dépendre d'une seule année ;
  2. taux de croissance annuel moyen par pays ;
  3. séparation des deux effets, la baisse des historiques et la hausse des nouveaux :
     - en volume : combien de barils chaque groupe a gagnés ou perdus ;
     - en points de part : on fait varier un seul groupe à la fois, les autres restant à leur niveau de départ. Comme le résultat dépend de l'ordre choisi, on calcule tous les ordres possibles et on prend la moyenne ;
  4. même calcul depuis le sommet des historiques (la période de trois ans où leur production est la plus forte), en complément.
- **Confirmée si** la part des historiques baisse et si la hausse des nouveaux explique la plus grande partie de cette baisse. **Nuancée** si la baisse vient surtout du recul des historiques, **rejetée** si leur part ne baisse pas.
- **Graphiques :** aires empilées par groupe, tableau des évolutions par pays.
- **Premier constat, fait en vérifiant les données :** la part des nouveaux passe de 0,1 % en 2000 à 7,3 % en 2025. Le mouvement existe, mais il reste limité.
- **Années absentes :** elles comptent comme une production nulle, et les deux Soudans sont réunis dans le tableau par pays (justification dans `docs/qualite_donnees.md`, partie 6).
- **Limites :** quatre nouveaux producteurs seulement, dont le Sénégal qui n'a que deux années de production. Les réserves lues sur Wikipédia montrent que d'autres pays peuvent suivre : l'Ouganda a par exemple 2 500 millions de barils de réserves et aucune production.

## 4. Ce que les données ne permettent pas

- Une corrélation ne prouve pas une cause.
- Les données sont nationales : elles ne disent rien de la répartition des richesses à l'intérieur d'un pays.
- La rente pétrolière est une estimation de la Banque mondiale, pas une recette réellement encaissée par l'État.
