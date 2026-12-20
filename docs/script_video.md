# Script de la vidéo (3 minutes)

Une voix par partie, soit quatre personnes. Le texte fait environ 360 mots : lu calmement, il tient en 3 minutes, gestes compris.

| Temps | Partie | Voix | Écran à montrer |
|---|---|---|---|
| 0:00 - 0:30 | Le contexte | [NOM 1] | Onglet **Accueil**, graphique de la production |
| 0:30 - 0:55 | Les questions | [NOM 1] | Onglet **Accueil**, les trois hypothèses |
| 0:55 - 1:25 | La collecte | [NOM 2] | Onglet **Données et méthode** |
| 1:25 - 1:45 | Le tableau de bord | [NOM 2] | Onglet **Explorer** |
| 1:45 - 2:10 | Résultat H1 | [NOM 3] | Onglet **Brent et croissance** |
| 2:10 - 2:30 | Résultat H2 | [NOM 3] | Onglet **Rente et développement** |
| 2:30 - 3:00 | Résultat H3 et conclusion | [NOM 4] | Onglet **Anciens et nouveaux**, puis **Accueil** |

## 0:00 - 0:30, le contexte

**Geste :** passer lentement la souris sur le graphique, de 2010 à 2025.

> En 2025, dix-huit pays africains produisent au moins dix mille barils de pétrole par jour. Pour certains, c'est une ressource énorme. En Libye, la rente pétrolière a représenté en moyenne 41 % du PIB entre 2000 et 2021. Mais le prix du pétrole change vite, et la production africaine recule depuis 2010. D'où notre question : les pays africains producteurs profitent-ils vraiment de leur pétrole ?

## 0:30 - 0:55, les questions

**Geste :** descendre jusqu'aux trois hypothèses.

> Nous avons testé trois hypothèses. Un : la croissance des producteurs suit le prix du Brent, le prix de référence du pétrole. Deux : une rente élevée ne s'accompagne pas d'un meilleur développement humain. Trois : les producteurs historiques perdent des parts face aux nouveaux, c'est-à-dire le Tchad, le Ghana, le Niger et le Sénégal.

## 0:55 - 1:25, la collecte

**Geste :** montrer les cinq étapes, puis le tableau des sources, puis le journal des collectes.

> Nos données viennent de cinq sources et de trois techniques. Deux API : la Banque mondiale et l'agence américaine de l'énergie. Deux fichiers ouverts : le prix du Brent et l'indice de développement humain. Et du web scraping sur Wikipédia. Nos scripts Python enregistrent plus de vingt-trois mille données dans MySQL. Une API REST écrite avec Flask les envoie ensuite à la page.

## 1:25 - 1:45, le tableau de bord

**Geste :** ajouter la Libye, choisir « Rente pétrolière », survoler une courbe.

> Dans l'onglet Explorer, on choisit une donnée, jusqu'à six pays et une période. Le graphique se met à jour sans recharger la page. Tous les graphiques sont dessinés en SVG par notre propre code, sans bibliothèque.

## 1:45 - 2:10, résultat H1

**Geste :** montrer les deux chiffres, 0,38 et 0,51, puis les deux courbes.

> La première hypothèse n'est pas confirmée. La corrélation avec le Brent est de 0,38 pour les producteurs, et elle n'est pas significative. Surtout, elle atteint 0,51 pour les pays qui ne produisent pas de pétrole. Le lien n'est donc pas plus fort chez les producteurs.

## 2:10 - 2:30, résultat H2

**Geste :** montrer l'Algérie et le Tchad sur le nuage, puis descendre aux barres.

> La deuxième est nuancée. À revenu égal, quatre pays à forte rente ont un développement humain plus bas que prévu, comme le Tchad. Quatre autres font mieux que prévu, comme l'Algérie. Le pétrole ne garantit rien, mais il ne condamne pas.

## 2:30 - 3:00, résultat H3 et conclusion

**Geste :** montrer les deux chiffres, puis revenir sur l'accueil pour la dernière phrase.

> La troisième est confirmée : la part des historiques passe de 99,7 à 94,2 %, surtout à cause de la hausse des nouveaux. Mais depuis 2008-2010, ces nouveaux ne remplacent que 8 % des volumes perdus. Alors, les producteurs profitent-ils vraiment de leur pétrole ? Nos données ne le montrent pas. Une limite à retenir : une corrélation ne prouve pas une cause.

## Avant de filmer

1. Lancer l'application et ouvrir chaque onglet une fois, pour que les données soient déjà chargées.
2. Mettre le navigateur en plein écran (F11) et le zoom à 110 % ou 125 %, pour que les textes restent lisibles.
3. Faire une répétition avec un chronomètre. Si c'est trop long, raccourcir d'abord la partie « Le tableau de bord ».
