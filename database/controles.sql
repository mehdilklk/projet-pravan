-- Contrôle de la qualité des données après une collecte (lecture seule).
-- Lancement : mysql -u obs_scripts -p --table -e "source database/controles.sql" observatoire_algerie

SET NAMES utf8mb4;

SELECT '1. Dernière exécution de chaque script' AS controle;
SELECT script, fin, lignes_inserees, statut, LEFT(message, 70) AS message
FROM journal_collecte
WHERE id IN (SELECT MAX(id) FROM journal_collecte GROUP BY script)
ORDER BY script;

SELECT '2. Couverture de chaque indicateur annuel' AS controle;
SELECT i.code, i.libelle, COUNT(m.id) AS lignes, MIN(m.annee) AS debut, MAX(m.annee) AS fin,
       MAX(m.annee) - MIN(m.annee) + 1 - COUNT(m.id) AS annees_manquantes,
       ROUND(MIN(m.valeur), 3) AS mini, ROUND(MAX(m.valeur), 3) AS maxi
FROM indicateur i LEFT JOIN mesure m ON m.code_indicateur = i.code
GROUP BY i.code, i.libelle ORDER BY i.code;

SELECT '3. Trous dans les séries : une ligne par trou' AS controle;
-- LEAD donne l'année suivante de la même série : si l'écart dépasse 1, il manque des années.
SELECT code_indicateur, annee + 1 AS de, suivante - 1 AS a
FROM (SELECT code_indicateur, annee,
             LEAD(annee) OVER (PARTITION BY code_indicateur ORDER BY annee) AS suivante
      FROM mesure) s
WHERE suivante - annee > 1;

SELECT '4. Valeurs impossibles (doit être vide)' AS controle;
SELECT code_indicateur, annee, valeur FROM mesure
WHERE (code_indicateur = 'IDH' AND (valeur <= 0 OR valeur >= 1))
   OR (code_indicateur IN ('TX.VAL.FUEL.ZS.UN', 'INDUSTRIE_ONU', 'NV.AGR.TOTL.ZS', 'CHOMAGE_FMI',
                           'SL.UEM.TOTL.ZS', 'NY.GDP.PETR.RT.ZS', 'NY.GDP.NGAS.RT.ZS')
       AND (valeur < 0 OR valeur > 100))
   OR (code_indicateur IN ('PRIX_PETROLE', 'FI.RES.XGLD.CD', 'PA.NUS.FCRF', 'NY.GDP.PCAP.KD', 'SP.POP.TOTL')
       AND valeur <= 0);

SELECT '5. Croissances et inflations extrêmes (plus de 20 % en valeur absolue)' AS controle;
SELECT code_indicateur, annee, ROUND(valeur, 1) AS valeur FROM mesure
WHERE code_indicateur IN ('NY.GDP.MKTP.KD.ZG', 'FP.CPI.TOTL.ZG') AND ABS(valeur) > 20
ORDER BY code_indicateur, annee;

SELECT '6. Les deux prix du pétrole : écart sur les années complètes du Brent' AS controle;
SELECT COUNT(*) AS annees, ROUND(AVG(ABS(b.prix_moyen - m.valeur) / m.valeur) * 100, 2) AS ecart_moyen_pct,
       ROUND(MAX(ABS(b.prix_moyen - m.valeur) / m.valeur) * 100, 2) AS ecart_max_pct
FROM prix_brent_annuel b JOIN mesure m ON m.annee = b.annee AND m.code_indicateur = 'PRIX_PETROLE'
WHERE b.annee > 1987;

SELECT '7. Les deux sources du chômage : écart sur les années communes (en points)' AS controle;
SELECT COUNT(*) AS annees, ROUND(AVG(ABS(f.valeur - o.valeur)), 2) AS ecart_moyen,
       ROUND(MAX(ABS(f.valeur - o.valeur)), 2) AS ecart_max
FROM mesure f JOIN mesure o ON o.annee = f.annee AND o.code_indicateur = 'SL.UEM.TOTL.ZS'
WHERE f.code_indicateur = 'CHOMAGE_FMI';

SELECT '8. Brent : années incomplètes (moins de 245 jours) et valeurs extrêmes' AS controle;
SELECT * FROM prix_brent_annuel WHERE nb_jours < 245;
SELECT MIN(prix_usd) AS mini, MAX(prix_usd) AS maxi, COUNT(*) AS jours FROM prix_brent;

SELECT '9. Énergie : couverture' AS controle;
SELECT produit, flux, unite, COUNT(*) AS lignes, MIN(annee) AS debut, MAX(annee) AS fin,
       MAX(annee) - MIN(annee) + 1 - COUNT(*) AS annees_manquantes,
       ROUND(MIN(valeur), 1) AS mini, ROUND(MAX(valeur), 1) AS maxi
FROM energie GROUP BY produit, flux, unite;

SELECT '10. Gaz : production moins consommation moins exportations (proche de 0 attendu)' AS controle;
SELECT ROUND(MIN(p.valeur - c.valeur - e.valeur), 2) AS ecart_min,
       ROUND(MAX(p.valeur - c.valeur - e.valeur), 2) AS ecart_max
FROM energie p
JOIN energie c ON c.produit = 'gaz' AND c.flux = 'consommation' AND c.annee = p.annee
JOIN energie e ON e.produit = 'gaz' AND e.flux = 'exportations' AND e.annee = p.annee
WHERE p.produit = 'gaz' AND p.flux = 'production';

SELECT '11. Chiffres et rangs lus sur Wikipédia' AS controle;
SELECT donnee, texte_brut, valeur, unite, rang, nb_pays, periode FROM scraping_wikipedia ORDER BY id;

SELECT '12. Événements et phrase de preuve' AS controle;
SELECT annee, titre, choc, LEFT(texte_brut, 110) AS preuve FROM evenement ORDER BY annee;
