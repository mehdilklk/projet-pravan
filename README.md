# Observatoire du pétrole en Algérie

**L'Algérie est-elle prisonnière de son pétrole ?** Cette application web répond à partir de 10 237 données sur le pays, collectées auprès de huit sources. En bref : ses comptes avec l'étranger suivent le prix du baril, mais nos données ne montrent pas que sa croissance le suive.

![Page d'accueil de l'application](docs/captures/1_accueil.png)

## Cadre du projet

Mini-projet universitaire (USTHB) : construire un observatoire de données sur le web, de la collecte à l'affichage, et tester au moins trois hypothèses. L'énoncé est dans le [dépôt du module](https://github.com/usthb-boubenia/bg_2026_miniprojet).

Problématique : dans quelle mesure le prix du baril dicte-t-il l'économie et le niveau de vie des Algériens ? Nous suivons l'Algérie seule, année par année, en général de 1970 à 2025.

Livrables :

- l'application web, dans ce dépôt ;
- le rapport : [Word](docs/rapport.docx) ou [PDF](docs/rapport.pdf).

Une première version, qui comparait les pays africains, reste consultable sous le tag [`v1-afrique`](https://github.com/mehdilklk/projet-pravan/tree/v1-afrique).

## Module concerné

PRAVAN

## Étudiants

- CHIBANI Abderahmen Mohamed El Hachemi
- ABID Ibrahim
- NAIDJAOUI Mohamed El Mehdi
- MEHDI Abderrahmane

## Concepts clés

| Concept | Sens |
|---|---|
| Brent | Pétrole de la mer du Nord, dont le prix sert de référence mondiale |
| Solde courant | Ce que le pays gagne à l'étranger moins ce qu'il y dépense, en % du PIB |
| Réserves de change | Monnaies étrangères gardées par la banque centrale, pour payer les importations. Nous ne comptons pas l'or |
| Rente pétrolière | Valeur du pétrole produit moins son coût de production, en % du PIB |
| Diversification | Fait de vendre et de produire autre chose que des hydrocarbures |
| Choc pétrolier | Changement brutal du prix. Nous étudions trois chutes : 1986, 2014 et 2020 |
| Part exportable | Part de la production de pétrole qui reste après la consommation du pays |
| Corrélation de Spearman | Mesure, de −1 à 1, si deux grandeurs montent et descendent ensemble |
| p-value | Probabilité de trouver un lien au moins aussi fort par hasard, s'il n'y en avait aucun |

## Questions d'analyse

1. **H1, économie** : les variations du prix du baril se retrouvent-elles dans la croissance, les réserves de change, le solde courant et la valeur du dinar ?
2. **H2, diversification** : les hydrocarbures dominent-ils toujours les exportations, et l'industrie progresse-t-elle ?
3. **H3, niveau de vie** : après les chocs de 1986, 2014 et 2020, le PIB par habitant, le chômage et l'inflation se dégradent-ils, et pendant combien de temps ?
4. **H4, pétrole à vendre** : la consommation du pays réduit-elle la part exportable de sa production ?

Les critères de décision ont été fixés avant les calculs : voir [sources et hypothèses](docs/sources_et_hypotheses.md).

## Chaîne de collecte

```
          API                    FICHIERS CSV              WEB SCRAPING
    Banque mondiale            Brent (DataHub)               Wikipédia
     FMI, ONU, EIA         prix long (Our World in Data)    (11 pages)
                                IDH (PNUD)
           |                         |                          |
           +-------------------------+--------------------------+
                                     |
                          collecte/  (scripts Python)
              nettoyage, unités, prévisions et valeurs vides écartées
                                     |
                         MySQL  (observatoire_algerie)
                   données, contrôles, journal des collectes
                                     |
                   analyse/hypotheses.py  (H1, H2, H3, H4)
                                     |
                         app/app.py  (API REST Flask)
                                     |  JSON
                         page web  (fetch, SVG natif)
```

| Source | Technique | Données | Lignes |
|---|---|---|---:|
| [Banque mondiale](https://data.worldbank.org/country/algeria) | API | Croissance, PIB par habitant, réserves, dinar, inflation, exportations, rentes | 598 |
| [FMI](https://www.imf.org/external/datamapper/profile/DZA) | API | Solde courant, chômage | 86 |
| [ONU](https://unstats.un.org/unsd/snaama/) | API | Industrie manufacturière, depuis 1970 | 55 |
| [EIA](https://www.eia.gov/opendata/) | API | Pétrole et gaz : production, consommation, exportations | 227 |
| [DataHub](https://github.com/datasets/oil-prices) | CSV | Prix quotidien du Brent, depuis 1987 | 9 152 |
| [Our World in Data](https://ourworldindata.org/grapher/crude-oil-prices) | CSV | Prix annuel du pétrole, depuis 1960 | 66 |
| [PNUD](https://hdr.undp.org/) | CSV | Indice de développement humain | 36 |
| [Wikipédia](https://en.wikipedia.org/wiki/List_of_countries_by_oil_production) | Web scraping | Rangs mondiaux, réserves, gisements, événements | 17 |

Relancer la collecte met les données à jour sans créer de doublon. Trois séries trompeuses ont été repérées et remplacées : voir [qualité des données](docs/qualite_donnees.md).

## Résultats obtenus

| Hypothèse | Résultat principal | Verdict |
|---|---|---|
| H1, économie | 2 indicateurs sur 4 suivent le baril : le solde courant (+0,71) et les réserves de change (+0,38) | **Nuancée** |
| H2, diversification | Les carburants font au moins 93 % des exportations dans chaque décennie depuis 1980 | **Confirmée** |
| H3, niveau de vie | Temps passé par le PIB par habitant sous son niveau d'avant le choc : 18 ans (1986), 0 an (2014), 4 ans (2020) | **Nuancée** |
| H4, pétrole à vendre | La part exportable passe de 89 % (1980) à 66 % (2025) de la production | **Nuancée** |

- **H1** : pour la croissance (p = 0,082) et le dinar (p = 0,101), aucun lien n'est démontré. Un modèle qui prévoit la croissance avec le seul prix du baril se trompe plus (1,6 point) que la simple moyenne du passé (1,4 point).
- **H2** : l'industrie manufacturière recule, de 11,8 % du PIB en 1970 à 9,5 % en 2024. L'agriculture progresse, de 11,1 % en 1999 à 14,5 % en 2025, mais presque sans effet sur les exportations.
- **H3** : après chaque choc, au moins deux mesures sur trois se dégradent. Pour 2014, c'est de justesse : l'inflation n'a monté que de 0,03 point. Le PIB par habitant n'est alors pas passé sous son niveau d'avant le choc, mais il a perdu 2 % entre 2016 et 2019.
- **H4** : la consommation a été multipliée par 3,9 depuis 1980. L'hypothèse n'est que nuancée, car la production de 2025 reste plus haute que celle de 1980, malgré une baisse de 28 % depuis 2008.

Une corrélation ne prouve pas une cause, et ces moyennes nationales ne disent rien des écarts entre les régions ou entre les ménages.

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
GRANT ALL PRIVILEGES ON observatoire_algerie.* TO 'obs_scripts'@'localhost';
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

La collecte doit finir par « 8 sources sur 8 collectées ».

**5. Lancer l'application**

```
flask --app app/app.py run
```

Ouvrir ensuite http://127.0.0.1:5000.

Deux commandes utiles : `python -m analyse.hypotheses` affiche les résultats dans le terminal, et `mysql -u obs_scripts -p --table -e "source database/controles.sql" observatoire_algerie` contrôle la qualité des données.

### Sous Linux ou macOS

Remplacer `.venv\Scripts\activate` par `source .venv/bin/activate`, et `copy` par `cp`.

## API REST

Toutes les réponses sont en JSON : `{"data": …, "meta": …}`, ou `{"erreur": {"code": …, "message": …}}` en cas de problème.

| Adresse | Contenu |
|---|---|
| `/api/indicateurs` | Les 16 indicateurs annuels disponibles |
| `/api/series?indicateurs=IDH,PRIX_PETROLE&debut=1990&fin=2025` | Un ou plusieurs indicateurs, par année |
| `/api/brent?granularite=mensuelle` | Le prix du Brent, par mois ou par an |
| `/api/energie?produit=petrole&flux=production` | Le pétrole et le gaz : production, consommation, exportations |
| `/api/evenements` | Les dix événements affichés sur les courbes |
| `/api/hypotheses/h1`, `h2`, `h3`, `h4` | Les résultats des quatre analyses |
| `/api/stats` | Les chiffres clés et le nombre de données |
| `/api/collecte/journal` | Le journal des collectes |

## Organisation du dépôt

```
analyse/    calcul des quatre hypothèses
app/        API Flask et page web (HTML, CSS, JavaScript natif)
collecte/   un script par source, et run_all.py pour tout lancer
database/   création de la base et contrôles de qualité
docs/       rapport, méthode, image du README
```

Technologies : HTML, CSS, JavaScript natif, AJAX (`fetch`), Python, Flask et MySQL. Les graphiques sont dessinés en SVG par notre code, sans bibliothèque.
