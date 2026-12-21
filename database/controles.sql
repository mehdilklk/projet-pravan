-- Contrôle de la qualité des données après une collecte (lecture seule).
-- Lancement : mysql -u obs_scripts -p --table -e "source database/controles.sql" observatoire_petrole

SET NAMES utf8mb4;

SELECT '1. Dernière exécution de chaque script' AS controle;
SELECT script, fin, lignes_inserees, statut, LEFT(message, 70) AS message
FROM journal_collecte
WHERE id IN (SELECT MAX(id) FROM journal_collecte GROUP BY script)
ORDER BY script;

SELECT '2. Couverture de chaque indicateur' AS controle;
SELECT code_indicateur, source, COUNT(*) AS lignes, COUNT(DISTINCT code_iso3) AS pays,
       MIN(annee) AS debut, MAX(annee) AS fin,
       ROUND(MIN(valeur), 3) AS mini, ROUND(MAX(valeur), 3) AS maxi
FROM mesure GROUP BY code_indicateur, source;

SELECT '3. Pays sans aucune valeur pour un indicateur' AS controle;
SELECT i.code AS indicateur, GROUP_CONCAT(p.nom ORDER BY p.nom SEPARATOR ', ') AS pays_absents
FROM indicateur i CROSS JOIN pays p
LEFT JOIN mesure m ON m.code_iso3 = p.code_iso3 AND m.code_indicateur = i.code
WHERE m.id IS NULL GROUP BY i.code;

SELECT '4. Années manquantes au milieu d''une série depuis 2000' AS controle;
SELECT code_indicateur, code_iso3, MIN(annee) AS debut, MAX(annee) AS fin,
       MAX(annee) - MIN(annee) + 1 - COUNT(*) AS annees_manquantes
FROM mesure WHERE annee >= 2000
GROUP BY code_indicateur, code_iso3 HAVING annees_manquantes > 0;

SELECT '5. Séries qui s''arrêtent avant les autres' AS controle;
SELECT m.code_indicateur, m.code_iso3, MAX(m.annee) AS derniere_annee
FROM mesure m
JOIN (SELECT code_indicateur, MAX(annee) AS fin FROM mesure GROUP BY code_indicateur) f
  ON f.code_indicateur = m.code_indicateur
GROUP BY m.code_indicateur, m.code_iso3, f.fin HAVING derniere_annee < f.fin
ORDER BY m.code_indicateur, derniere_annee;

SELECT '6. Valeurs impossibles (doit être vide)' AS controle;
SELECT code_iso3, code_indicateur, annee, valeur FROM mesure
WHERE (code_indicateur = 'IDH' AND (valeur <= 0 OR valeur >= 1))
   OR (code_indicateur = 'NY.GDP.PETR.RT.ZS' AND (valeur < 0 OR valeur > 100))
   OR (code_indicateur LIKE 'NY.GDP.PCAP%' AND valeur <= 0);

SELECT '7. Croissances extrêmes depuis 2000 (plus de 25 % en valeur absolue)' AS controle;
SELECT p.nom, p.statut_producteur, m.annee, ROUND(m.valeur, 1) AS croissance
FROM mesure m JOIN pays p USING (code_iso3)
WHERE m.code_indicateur = 'NY.GDP.MKTP.KD.ZG' AND m.annee >= 2000 AND ABS(m.valeur) > 25
ORDER BY ABS(m.valeur) DESC;

SELECT '8. Brent : années incomplètes (moins de 245 jours) et valeurs extrêmes' AS controle;
SELECT * FROM prix_brent_annuel WHERE nb_jours < 245;
SELECT MIN(prix_usd) AS mini, MAX(prix_usd) AS maxi, COUNT(*) AS jours FROM prix_brent;

SELECT '9. Production : couverture' AS controle;
SELECT COUNT(*) AS lignes, COUNT(DISTINCT code_iso3) AS pays, MIN(annee) AS debut, MAX(annee) AS fin
FROM production;

SELECT '10. Statut des pays : la règle des 10 000 barils par jour, recalculée' AS controle;
-- Seule différence attendue : le Soudan du Sud, notre exception.
SELECT p.nom, p.statut_producteur AS statut_enregistre, r.statut_calcule, r.premiere_annee
FROM pays p JOIN (
  SELECT code_iso3, MIN(CASE WHEN barils_jour >= 10000 THEN annee END) AS premiere_annee,
         CASE WHEN COALESCE(MAX(CASE WHEN annee = 2025 THEN barils_jour END), 0) < 10000 THEN 'non_producteur'
              WHEN MIN(CASE WHEN barils_jour >= 10000 THEN annee END) < 2000 THEN 'historique'
              ELSE 'nouveau' END AS statut_calcule
  FROM production GROUP BY code_iso3) r USING (code_iso3)
WHERE p.statut_producteur <> r.statut_calcule;

SELECT '11. Wikipédia (dernier mois) comparé à la moyenne annuelle 2025 de l''EIA' AS controle;
SELECT p.nom, w.valeur AS wikipedia, ROUND(pr.barils_jour / 1000) AS eia_2025, w.periode
FROM scraping_wikipedia w
JOIN pays p USING (code_iso3)
JOIN production pr ON pr.code_iso3 = w.code_iso3 AND pr.annee = 2025
WHERE w.donnee = 'production_recente' AND w.valeur > 0 ORDER BY w.valeur DESC;
