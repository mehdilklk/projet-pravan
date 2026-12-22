# Qualité des données collectées

Contrôles faits le 22/12/2026 avec les requêtes de `database/controles.sql`, après deux collectes complètes.

## 1. Ce qui est en base

| Source | Table | Lignes | Années |
|---|---|---|---|
| Banque mondiale, 11 indicateurs | `mesure` | 598 | 1960-2025 selon l'indicateur |
| FMI, chômage | `mesure` | 40 | 1980-2019 |
| FMI, solde courant | `mesure` | 46 | 1980-2025 |
| ONU, industrie manufacturière | `mesure` | 55 | 1970-2024 |
| Energy Institute, prix annuel du pétrole | `mesure` | 66 | 1960-2025 |
| PNUD, IDH | `mesure` | 36 | 1990-2025 |
| EIA, pétrole : production, consommation | `energie` | 53 et 46 | 1973-2025 et 1980-2025 |
| EIA, gaz : production, consommation, exportations | `energie` | 46, 46 et 36 | 1980-2025, exportations depuis 1990 |
| EIA (DataHub), prix quotidien du Brent | `prix_brent` | 9 152 | 20/05/1987 - 15/12/2026 |
| Wikipédia, rangs, réserves, OPEP, gisements | `scraping_wikipedia` | 7 | photo du jour |
| Wikipédia, événements | `evenement` | 10 | 1969-2022 |

Au total : **10 237 données**, dont 1 085 hors prix quotidien du Brent.

## 2. Ce qui est vérifié

- **Aucun doublon :** les clés uniques de la base les empêchent. Relancer toute la collecte ne change pas le nombre de lignes.
- **Aucune valeur impossible :** pourcentages entre 0 et 100, IDH entre 0 et 1, prix, réserves et population positifs.
- **Aucune perte en cas de panne :** avec une clé EIA fausse ou une page Wikipédia modifiée, le script note l'erreur dans le journal et les données déjà en base restent en place. La clé n'apparaît ni dans l'erreur ni dans le journal.
- **Source de secours :** les deux API de la Banque mondiale donnent exactement les mêmes années et les mêmes valeurs pour nos 11 indicateurs.
- **Événements :** chacun est confirmé par une phrase de Wikipédia, gardée dans la colonne `texte_brut`.

## 3. Les sources se confirment entre elles

| Comparaison | Années communes | Écart moyen | Écart maximal |
|---|---|---|---|
| Prix annuel du pétrole et moyenne du Brent quotidien | 38 (1988-2025) | 0,3 % | 1,5 % |
| Industrie : ONU et Banque mondiale depuis 2001 | 24 | moins de 0,01 point | 0,2 point (2023) |
| Solde courant : FMI et Banque mondiale | 33 | 0,2 point | 1,0 point (2011) |
| Chômage : FMI et OIT | 29 (1991-2019) | 0,7 point | 3,7 points (1995) |
| Gaz : production comparée à consommation + exportations | 36 (1990-2025) | sans objet | 1,7 milliard de m³ (2022) |

## 4. Ce qui manque ou demande de la prudence

| Constat | Conséquence |
|---|---|
| Les exportations par produit manquent en 1967, 1972, de 1988 à 1991 et de 2018 à 2023. L'Algérie ne les a pas déclarées : Comtrade (ONU) et l'OMC n'ont pas non plus les années 2018 à 2023. | Années laissées vides dans H2. L'année 2024 est isolée. |
| La rente pétrolière et la rente gazière s'arrêtent en 2021. | Utilisées comme contexte, pas dans les tests. |
| Le chômage du FMI s'arrête en 2019. | Pour le choc de 2020, H3 utilise l'estimation de l'OIT. Chaque choc est comparé avec une seule source. |
| Le Brent quotidien a des jours manquants de 1993 à 2006 (127 jours cotés en 1995, contre environ 250). | Sans effet sur les calculs annuels, qui utilisent le prix annuel. |
| Les années 1987 et 2026 du Brent quotidien sont incomplètes. | Non utilisées comme moyennes annuelles. |
| Les tableaux de Wikipédia n'ont pas la même date : janvier 2026 pour la production de pétrole, 2025 pour le gaz, 2021 pour les réserves de gaz. | La période est gardée en base et affichée. |
| En 1980, la consommation de gaz (13,0) dépasse la production (11,6), et les exportations ne commencent qu'en 1990 dans la source. | Le gaz est présenté en complément, sans test. |

## 5. Trois séries écartées parce qu'elles étaient trompeuses

1. **Industrie manufacturière de la Banque mondiale.** Elle passe de 45,0 % du PIB en 2000 à 10,3 % en 2001. La série de l'ONU donne 9,5 % en 2000 : la chute vient donc de la série, pas de l'économie. Avec cette série, nous aurions trouvé un déclin qui n'existe pas.
2. **Production de brut seul de l'EIA.** Elle ne compte pas les condensats en 1984 et de 1992 à 2002, d'où une fausse chute de 36 % en un an. Nous utilisons le total des liquides, continu depuis 1973.
3. **Réserves totales de la Banque mondiale.** Elles comprennent l'or, compté à son prix de marché. En 1990, il représentait 73 % du total. Nous utilisons les réserves hors or.

## 6. Valeurs extrêmes

Ce sont des valeurs publiées, pas des erreurs de collecte. Nous les gardons.

| Indicateur | Année | Valeur |
|---|---|---|
| Croissance du PIB | 1963 | +34,3 % |
| Croissance du PIB | 1972 | +27,4 % |
| Inflation | 1991 à 1995 | de 20,5 % à 31,7 % |

La croissance de 1963 est hors de la période de H1, qui commence en 1971. Celle de 1972 pèse lourd dans une corrélation de Pearson. C'est pourquoi c'est la corrélation de Spearman, qui compare des rangs, qui décide.
