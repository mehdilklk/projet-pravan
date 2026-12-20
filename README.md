# Observatoire du pétrole en Afrique

**Les pays africains producteurs profitent-ils vraiment de leur pétrole ?** Cette application web répond à partir de 23 022 données collectées auprès de cinq sources. En bref : nos données ne le montrent pas.

![Page d'accueil de l'application](docs/captures/1_accueil.png)

## Cadre du projet

Mini-projet universitaire (USTHB) : construire un observatoire de données sur le web, de la collecte à l'affichage, et tester au moins trois hypothèses. L'énoncé est dans le [dépôt du module](https://github.com/usthb-boubenia/bg_2026_miniprojet).

Livrables :

- l'application web, dans ce dépôt ;
- le rapport : [Word](docs/rapport.docx) ou [PDF](docs/rapport.pdf) ;
- le [script de la vidéo](docs/script_video.md).

## Module concerné

PRAVAN

## Étudiants

- [NOM 1]
- [NOM 2]
- [NOM 3]
- [NOM 4]

## Concepts clés

| Concept | Sens |
|---|---|
| Brent | Pétrole de la mer du Nord, dont le prix sert de référence mondiale |
| Rente pétrolière | Valeur du pétrole produit moins son coût de production, en % du PIB |
| IDH | Indice de développement humain, de 0 à 1 : santé, éducation, revenu |
| Producteur | Pays qui extrait au moins 10 000 barils par jour en 2025 (18 pays sur 54) |
| Nouveau producteur | Producteur qui a franchi ce seuil pour la première fois à partir de 2000 : Tchad, Ghana, Niger, Sénégal |
| Corrélation de Spearman | Mesure, de −1 à 1, si deux grandeurs montent et descendent ensemble |
| p-value | Probabilité d'obtenir un lien aussi fort par hasard. Sous 5 %, le lien est dit significatif |

Le Soudan du Sud est classé parmi les historiques, car ses gisements produisaient déjà avant son indépendance.

## Questions d'analyse

1. **H1, Brent et croissance** : la croissance des producteurs suit-elle le prix du Brent ?
2. **H2, rente et développement humain** : une rente pétrolière élevée va-t-elle avec un meilleur développement humain ?
3. **H3, anciens et nouveaux** : les producteurs historiques perdent-ils des parts face aux nouveaux ?

Les critères de décision ont été fixés avant les calculs : voir [sources et hypothèses](docs/sources_et_hypotheses.md).

## Chaîne de collecte

```
      API                      FICHIERS CSV               WEB SCRAPING
  Banque mondiale            Brent (DataHub)               Wikipédia
       EIA                     IDH (PNUD)               (3 pages HTML)
        |                          |                          |
        +--------------------------+--------------------------+
                                   |
                        collecte/  (scripts Python)
               lecture, nettoyage, code ISO3 de chaque pays
                                   |
                        MySQL  (observatoire_petrole)
                  données, contrôles, journal des collectes
                                   |
                   analyse/hypotheses.py  (H1, H2, H3)
                                   |
                        app/app.py  (API REST Flask)
                                   |  JSON
                        page web  (fetch, SVG natif)
```

| Source | Technique | Données | Lignes |
|---|---|---|---:|
| [Banque mondiale](https://data.worldbank.org/) | API | Rente pétrolière, croissance, PIB par habitant | 10 531 |
| [EIA](https://www.eia.gov/opendata/) | API | Production de pétrole brut par pays | 1 563 |
| [DataHub](https://github.com/datasets/oil-prices) | CSV | Prix quotidien du Brent (données de l'EIA) | 9 152 |
| [PNUD](https://hdr.undp.org/) | CSV | Indice de développement humain | 1 723 |
| [Wikipédia](https://en.wikipedia.org/wiki/List_of_countries_by_proven_oil_reserves) | Web scraping | Réserves, production récente, membres de l'OPEP | 53 |

Relancer la collecte met les données à jour sans créer de doublon. Les problèmes trouvés dans les sources et nos choix sont expliqués dans [qualité des données](docs/qualite_donnees.md).

## Résultats

| Hypothèse | Résultat principal | Verdict |
|---|---|---|
| H1 | Corrélation avec le Brent de 0,38 pour les producteurs (p = 0,054), contre 0,51 pour les non-producteurs (p = 0,007) | **Non confirmée** |
| H2 | À revenu égal, 4 pays à forte rente sur 8 ont un IDH plus bas que prévu, 4 un IDH plus haut | **Nuancée** |
| H3 | La part des historiques passe de 99,7 % (2000-2002) à 94,2 % (2023-2025) | **Confirmée** |

- **H1** : le lien n'est pas plus fort chez les producteurs, alors qu'il devrait l'être si le pétrole tirait leur croissance. Nous ne disons pas qu'il est plus faible, car l'écart entre les deux groupes n'est pas significatif (p = 0,53).
- **H2** : le pétrole ne garantit pas un bon développement humain, mais il ne l'empêche pas non plus. L'Algérie fait mieux que prévu, le Tchad moins bien.
- **H3** : la perte de parts vient surtout de la hausse des nouveaux. Mais depuis le sommet de 2008-2010, ils ne compensent que 8 % des volumes perdus par les historiques.

Une corrélation ne prouve pas une cause, et ces moyennes nationales ne disent rien du partage des richesses dans un pays.

## Installation et lancement

Il faut Python 3.13 ou 3.14, MySQL 8, Git et une [clé gratuite de l'API EIA](https://www.eia.gov/opendata/register.php). Les commandes sont écrites pour Windows.

**1. Récupérer le projet et installer les bibliothèques**

```
git clone https://github.com/mehdilklk/projet-pravan.git
cd projet-pravan
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

**2. Créer le compte MySQL du projet**

Ouvrir MySQL avec `mysql -u root -p`, puis lancer ces deux commandes en choisissant un mot de passe :

```sql
CREATE USER 'obs_scripts'@'localhost' IDENTIFIED BY 'votre_mot_de_passe';
GRANT ALL PRIVILEGES ON observatoire_petrole.* TO 'obs_scripts'@'localhost';
```

**3. Écrire la configuration**

```
copy .env.example .env
```

Dans `.env`, remplir `MYSQL_PASSWORD` (le mot de passe choisi) et `EIA_API_KEY`. Ce fichier n'est jamais publié.

**4. Créer la base et collecter les données**

```
mysql -u obs_scripts -p -e "source database/schema.sql"
python collecte/run_all.py
```

La collecte doit finir par « 5 sources sur 5 collectées ».

**5. Lancer l'application**

```
flask --app app/app.py run
```

Ouvrir ensuite http://127.0.0.1:5000.

Deux commandes utiles : `python -m analyse.hypotheses` affiche les résultats dans le terminal, et `mysql -u obs_scripts -p --table -e "source database/controles.sql" observatoire_petrole` contrôle la qualité des données.

### Sous Linux ou macOS

Remplacer `.venv\Scripts\activate` par `source .venv/bin/activate`, et `copy` par `cp`.

## API REST

Toutes les réponses sont en JSON : `{"data": …, "meta": …}`, ou `{"erreur": {"code": …, "message": …}}` en cas de problème.

| Adresse | Contenu |
|---|---|
| `/api/pays` | Les 54 pays et leur groupe |
| `/api/indicateurs` | Les indicateurs disponibles |
| `/api/series?indicateur=IDH&pays=DZA,NGA&debut=2000&fin=2025` | Un indicateur, par pays et par année |
| `/api/production?pays=DZA,NGA&debut=2000` | La production de pétrole brut |
| `/api/brent?granularite=mensuelle` | Le prix du Brent |
| `/api/hypotheses/h1`, `h2`, `h3` | Les résultats des trois analyses |
| `/api/stats` | Le nombre de données et la dernière collecte |
| `/api/collecte/journal` | Le journal des collectes |

## Organisation du dépôt

```
analyse/    calcul des trois hypothèses
app/        API Flask et page web (HTML, CSS, JavaScript natif)
collecte/   un script par source, et run_all.py pour tout lancer
database/   création de la base et contrôles de qualité
docs/       rapport, script de la vidéo, méthode, captures d'écran
```

Technologies : HTML, CSS, JavaScript natif, AJAX (`fetch`), Python, Flask et MySQL. Les graphiques sont dessinés en SVG par notre code, sans bibliothèque.
