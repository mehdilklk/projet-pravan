# Qualité des données collectées

Contrôles faits le 19/12/2026 avec les requêtes de `database/controles.sql`, lancées avec le compte en lecture seule.

## 1. Ce qui est en base

| Source | Table | Lignes | Pays | Années |
|---|---|---|---|---|
| Banque mondiale, rente pétrolière | `mesure` | 2 280 | 54 | 1970-2021 |
| Banque mondiale, croissance du PIB | `mesure` | 3 149 | 54 | 1961-2025 |
| Banque mondiale, PIB/habitant (dollars courants) | `mesure` | 3 254 | 54 | 1960-2025 |
| Banque mondiale, PIB/habitant (parité de pouvoir d'achat) | `mesure` | 1 848 | 52 | 1990-2025 |
| PNUD, IDH | `mesure` | 1 723 | 54 | 1990-2025 |
| Brent, prix quotidien | `prix_brent` | 9 152 | sans objet | 20/05/1987 - 15/12/2026 |
| Wikipédia, production, réserves et OPEP | `scraping_wikipedia` | 53 | 27 | photo du jour |
| EIA, production de brut | `production` | 1 563 | 54 | 1973-2025 |

## 2. Ce qui est vérifié

- **Aucune perte à l'enregistrement :** les valeurs de la Banque mondiale en base sont identiques à celles d'un second téléchargement. Pour l'IDH, 1 723 valeurs et 221 cases vides font bien 54 pays × 36 années. Les 1 563 valeurs de production reçues par l'API de l'EIA sont identiques à celles de son fichier public (`INTL.zip`).
- **Aucune valeur impossible :** IDH entre 0 et 1, rente entre 0 et 100 %, PIB par habitant positif.
- **Aucun doublon :** les clés uniques de la base les empêchent, et relancer la collecte ne change pas le nombre de lignes.
- **Classement des pays confirmé :** la règle des 10 000 barils par jour, recalculée sur la base, redonne le statut des 54 pays. Seul le Soudan du Sud diffère, car c'est notre exception.
- **Échantillons prévus confirmés :** H1 dispose bien de 14 producteurs ayant au moins 20 ans de croissance et de production au-dessus du seuil. H2 dispose bien de 53 pays pour le niveau d'IDH, 47 pour la progression et 51 pour la comparaison à revenu égal.

## 3. Ce qui manque ou demande de la prudence

| Constat | Conséquence |
|---|---|
| La rente s'arrête en 2021 pour tous les pays. | H2 s'arrête en 2021. |
| La rente de la Guinée équatoriale manque de 2001 à 2004, celle du Bénin de 2000 à 2003. | Leur moyenne porte sur 18 années au lieu de 22. |
| Le Soudan du Sud n'a que 8 années de rente (2008-2015) et 7 de croissance depuis 2000. | Exclu de H1, à signaler dans H2. |
| L'Érythrée s'arrête en 2011. | Exclue du groupe de comparaison de H1, avec Djibouti (12 années chacune). |
| L'IDH de la Centrafrique manque en 2009 et en 2022. | Aucun effet : H2 utilise 2000 et 2021. |
| Le Brent a des jours manquants de 1993 à 2006 (127 jours cotés en 1995, 194 en 2001, contre environ 250). Le fichier officiel de l'EIA a les mêmes trous. | Effet négligeable : depuis 1999, nos moyennes annuelles s'écartent de 1,4 % au plus de celles publiées par l'EIA. |
| Les années 1987 et 2026 du Brent sont incomplètes. | Non utilisées comme moyennes annuelles. |
| La production de 33 pays ne commence qu'en 2004 dans l'API, dont celle du Niger et du Sénégal. Celle du Tchad commence en 2003, celle du Soudan du Sud en 2012. | Pour H3, une année sans ligne est comptée comme une production nulle (voir la partie 6). |
| La production affichée par Wikipédia vient elle-même de l'EIA. | La proximité entre les deux contrôle notre scraping, pas la donnée elle-même. |
| Sur Wikipédia, la case « U.S. EIA » du Sénégal est vide dans le tableau des réserves. | Pas de réserves pour le Sénégal. Nous n'inventons pas de valeur. |
| La production du Maroc est notée « < 0.1 ». | Texte gardé, valeur laissée vide. |

## 4. Valeurs extrêmes

Ce sont des valeurs publiées par la Banque mondiale, pas des erreurs de collecte. Nous les gardons. Les plus fortes depuis 2000 :

| Pays | Année | Croissance du PIB |
|---|---|---|
| Libye | 2012 | +86,8 % |
| Guinée équatoriale | 2001 | +63,4 % |
| Libye | 2011 | -50,3 % |
| Soudan du Sud | 2012 | -46,1 % |
| Guinée équatoriale | 2004 | +38,0 % |

Elles pèsent lourd dans une corrélation de Pearson. C'est pourquoi H1 utilise aussi celle de Spearman, qui compare des rangs et non des valeurs.

## 5. Deux versions des données de la Banque mondiale

Nous avons comparé ses deux API. Elles couvrent exactement les mêmes pays et les mêmes années, et la rente pétrolière est la même. Mais la croissance et le PIB par habitant diffèrent pour certains pays : pour la Guinée en 2009, l'API v2 donne +4,79 % et Data360 -1,12 %. L'API v2 a été mise à jour le 16/12/2026, alors que Data360 sert une version plus ancienne.

Le script utilise donc l'API v2. Si elle est en panne, Data360 complète les valeurs absentes sans remplacer celles qui sont déjà en base. La colonne `source` indique l'origine de chaque valeur.

## 6. Choix pour H3 : les années de production absentes comptent comme nulles

L'API de l'EIA ne donne aucune ligne pour le Tchad de 2000 à 2002, ni pour le Niger et le Sénégal de 2000 à 2003. Nous comptons ces années comme une production nulle, pour trois raisons :

1. **Une autre source le confirme.** La Banque mondiale donne, pour ces mêmes pays et ces mêmes années, une rente pétrolière de 0 % du PIB (0,001 % au plus, pour le Sénégal en 2000).
2. **La suite de la série le confirme.** Les premières lignes du Niger et du Sénégal, à partir de 2004, valent zéro. La production commence en 2011 au Niger et en 2024 au Sénégal. Au Tchad, elle démarre en 2003, avec la première ligne.
3. **Ignorer ces années fausserait le calcul.** La moyenne 2000-2002 des nouveaux producteurs ne reposerait plus que sur le Ghana.

Pour les 35 non-producteurs concernés, la rente de ces années ne dépasse pas 0,1 % du PIB : l'effet sur le total africain est négligeable.

**Exception, le Soudan du Sud.** Son absence avant 2012 ne veut pas dire que sa production était nulle : l'EIA la comptait dans celle du Soudan. La part des historiques reste juste, car les deux pays sont dans ce groupe. Mais, dans le tableau par pays, nous réunissons les deux Soudans. Sinon, le Soudan semblerait perdre presque toute sa production en un an.
