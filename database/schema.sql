-- Observatoire du pétrole en Afrique : création de la base de données.
-- Lancement : mysql -u obs_scripts -p < database/schema.sql
-- Le script peut être relancé sans risque : il ne supprime aucune donnée.

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS observatoire_petrole
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE observatoire_petrole;


-- ---------------------------------------------------------------------------
-- 1. Tables de référence
-- ---------------------------------------------------------------------------

-- Les 54 pays d'Afrique. Le code ISO3 (DZA, NGA...) relie toutes les sources.
CREATE TABLE IF NOT EXISTS pays (
  code_iso3         CHAR(3)      NOT NULL,
  nom               VARCHAR(60)  NOT NULL,
  region            VARCHAR(30)  NOT NULL,
  statut_producteur ENUM('historique', 'nouveau', 'non_producteur') NOT NULL,
  membre_opep       BOOL         NOT NULL DEFAULT 0,  -- rempli par le scraping de Wikipédia
  PRIMARY KEY (code_iso3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS indicateur (
  code    VARCHAR(30)  NOT NULL,
  libelle VARCHAR(120) NOT NULL,
  unite   VARCHAR(60)  NOT NULL,
  source  VARCHAR(60)  NOT NULL,
  PRIMARY KEY (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------------
-- 2. Données collectées
-- Chaque table a une clé unique : relancer la collecte met à jour les lignes
-- existantes au lieu de les ajouter une deuxième fois.
-- ---------------------------------------------------------------------------

-- Indicateurs annuels : Banque mondiale (API) et IDH (CSV du PNUD).
-- Une ligne = une valeur, pour un pays, un indicateur et une année.
CREATE TABLE IF NOT EXISTS mesure (
  id               INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  code_iso3        CHAR(3)           NOT NULL,
  code_indicateur  VARCHAR(30)       NOT NULL,
  annee            SMALLINT UNSIGNED NOT NULL,
  valeur           DOUBLE            NOT NULL,
  source           VARCHAR(60)       NOT NULL,
  date_collecte    DATETIME          NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mesure (code_iso3, code_indicateur, annee),
  KEY idx_mesure_pays_annee (code_iso3, annee),
  CONSTRAINT fk_mesure_pays FOREIGN KEY (code_iso3) REFERENCES pays (code_iso3),
  CONSTRAINT fk_mesure_indicateur FOREIGN KEY (code_indicateur) REFERENCES indicateur (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Production annuelle de pétrole brut (API de l'EIA), en barils par jour.
-- L'index sur (code_iso3, annee) est déjà fourni par le début de la clé unique.
CREATE TABLE IF NOT EXISTS production (
  id            INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  code_iso3     CHAR(3)           NOT NULL,
  annee         SMALLINT UNSIGNED NOT NULL,
  barils_jour   INT UNSIGNED      NOT NULL,
  source        VARCHAR(60)       NOT NULL,
  date_collecte DATETIME          NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_production (code_iso3, annee, source),
  CONSTRAINT fk_production_pays FOREIGN KEY (code_iso3) REFERENCES pays (code_iso3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Prix quotidien du Brent (CSV), en dollars par baril.
CREATE TABLE IF NOT EXISTS prix_brent (
  date_prix DATE         NOT NULL,
  prix_usd  DECIMAL(6,2) NOT NULL,
  PRIMARY KEY (date_prix)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Moyenne par année, calculée à la demande. nb_jours permet de repérer les
-- années incomplètes (1987, début du fichier, et l'année en cours).
CREATE OR REPLACE VIEW prix_brent_annuel AS
  SELECT YEAR(date_prix) AS annee,
         ROUND(AVG(prix_usd), 2) AS prix_moyen,
         COUNT(*) AS nb_jours
  FROM prix_brent
  GROUP BY YEAR(date_prix);

-- Données lues dans les tableaux de Wikipédia.
-- texte_brut garde le contenu exact de la cellule ; valeur est le nombre nettoyé
-- (NULL si la cellule n'est pas un nombre exact, par exemple "< 0.1" ou "Since 1969").
CREATE TABLE IF NOT EXISTS scraping_wikipedia (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code_iso3     CHAR(3)      NOT NULL,
  donnee        ENUM('production_recente', 'reserves_prouvees', 'opep_actuel', 'opep_ancien') NOT NULL,
  valeur        DOUBLE       NULL,
  unite         VARCHAR(40)  NULL,
  periode       VARCHAR(40)  NULL,
  texte_brut    VARCHAR(100) NOT NULL,
  url_page      VARCHAR(200) NOT NULL,
  date_collecte DATETIME     NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_scraping (code_iso3, donnee),
  CONSTRAINT fk_scraping_pays FOREIGN KEY (code_iso3) REFERENCES pays (code_iso3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------------
-- 3. Journal : une ligne par exécution d'un script de collecte
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journal_collecte (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  script          VARCHAR(50)  NOT NULL,
  debut           DATETIME     NOT NULL,
  fin             DATETIME     NULL,
  lignes_inserees INT UNSIGNED NOT NULL DEFAULT 0,  -- lignes ajoutées ou mises à jour
  statut          ENUM('en_cours', 'succes', 'erreur') NOT NULL DEFAULT 'en_cours',
  message         VARCHAR(500) NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ---------------------------------------------------------------------------
-- 4. Contenu des tables de référence
-- ---------------------------------------------------------------------------

-- Régions : découpage géographique des Nations unies.
-- Statut : règle décrite dans docs/sources_et_hypotheses.md (10 000 barils par jour
-- ou plus en 2025 ; "nouveau" si ce seuil est franchi pour la première fois à partir
-- de 2000). Seule exception : le Soudan du Sud, classé historique.
INSERT INTO pays (code_iso3, nom, region, statut_producteur) VALUES
  ('DZA', 'Algérie',                   'Afrique du Nord',     'historique'),
  ('AGO', 'Angola',                    'Afrique centrale',    'historique'),
  ('CMR', 'Cameroun',                  'Afrique centrale',    'historique'),
  ('COG', 'Congo',                     'Afrique centrale',    'historique'),
  ('COD', 'RD Congo',                  'Afrique centrale',    'historique'),
  ('CIV', 'Côte d''Ivoire',            'Afrique de l''Ouest', 'historique'),
  ('EGY', 'Égypte',                    'Afrique du Nord',     'historique'),
  ('GNQ', 'Guinée équatoriale',        'Afrique centrale',    'historique'),
  ('GAB', 'Gabon',                     'Afrique centrale',    'historique'),
  ('LBY', 'Libye',                     'Afrique du Nord',     'historique'),
  ('NGA', 'Nigeria',                   'Afrique de l''Ouest', 'historique'),
  ('SDN', 'Soudan',                    'Afrique du Nord',     'historique'),
  ('SSD', 'Soudan du Sud',             'Afrique de l''Est',   'historique'),
  ('TUN', 'Tunisie',                   'Afrique du Nord',     'historique'),
  ('TCD', 'Tchad',                     'Afrique centrale',    'nouveau'),
  ('GHA', 'Ghana',                     'Afrique de l''Ouest', 'nouveau'),
  ('NER', 'Niger',                     'Afrique de l''Ouest', 'nouveau'),
  ('SEN', 'Sénégal',                   'Afrique de l''Ouest', 'nouveau'),
  ('BEN', 'Bénin',                     'Afrique de l''Ouest', 'non_producteur'),
  ('BWA', 'Botswana',                  'Afrique australe',    'non_producteur'),
  ('BFA', 'Burkina Faso',              'Afrique de l''Ouest', 'non_producteur'),
  ('BDI', 'Burundi',                   'Afrique de l''Est',   'non_producteur'),
  ('CPV', 'Cap-Vert',                  'Afrique de l''Ouest', 'non_producteur'),
  ('CAF', 'République centrafricaine', 'Afrique centrale',    'non_producteur'),
  ('COM', 'Comores',                   'Afrique de l''Est',   'non_producteur'),
  ('DJI', 'Djibouti',                  'Afrique de l''Est',   'non_producteur'),
  ('ERI', 'Érythrée',                  'Afrique de l''Est',   'non_producteur'),
  ('SWZ', 'Eswatini',                  'Afrique australe',    'non_producteur'),
  ('ETH', 'Éthiopie',                  'Afrique de l''Est',   'non_producteur'),
  ('GMB', 'Gambie',                    'Afrique de l''Ouest', 'non_producteur'),
  ('GIN', 'Guinée',                    'Afrique de l''Ouest', 'non_producteur'),
  ('GNB', 'Guinée-Bissau',             'Afrique de l''Ouest', 'non_producteur'),
  ('KEN', 'Kenya',                     'Afrique de l''Est',   'non_producteur'),
  ('LSO', 'Lesotho',                   'Afrique australe',    'non_producteur'),
  ('LBR', 'Liberia',                   'Afrique de l''Ouest', 'non_producteur'),
  ('MDG', 'Madagascar',                'Afrique de l''Est',   'non_producteur'),
  ('MWI', 'Malawi',                    'Afrique de l''Est',   'non_producteur'),
  ('MLI', 'Mali',                      'Afrique de l''Ouest', 'non_producteur'),
  ('MRT', 'Mauritanie',                'Afrique de l''Ouest', 'non_producteur'),
  ('MUS', 'Maurice',                   'Afrique de l''Est',   'non_producteur'),
  ('MAR', 'Maroc',                     'Afrique du Nord',     'non_producteur'),
  ('MOZ', 'Mozambique',                'Afrique de l''Est',   'non_producteur'),
  ('NAM', 'Namibie',                   'Afrique australe',    'non_producteur'),
  ('RWA', 'Rwanda',                    'Afrique de l''Est',   'non_producteur'),
  ('STP', 'Sao Tomé-et-Principe',      'Afrique centrale',    'non_producteur'),
  ('SYC', 'Seychelles',                'Afrique de l''Est',   'non_producteur'),
  ('SLE', 'Sierra Leone',              'Afrique de l''Ouest', 'non_producteur'),
  ('SOM', 'Somalie',                   'Afrique de l''Est',   'non_producteur'),
  ('ZAF', 'Afrique du Sud',            'Afrique australe',    'non_producteur'),
  ('TZA', 'Tanzanie',                  'Afrique de l''Est',   'non_producteur'),
  ('TGO', 'Togo',                      'Afrique de l''Ouest', 'non_producteur'),
  ('UGA', 'Ouganda',                   'Afrique de l''Est',   'non_producteur'),
  ('ZMB', 'Zambie',                    'Afrique de l''Est',   'non_producteur'),
  ('ZWE', 'Zimbabwe',                  'Afrique de l''Est',   'non_producteur')
ON DUPLICATE KEY UPDATE
  nom = VALUES(nom), region = VALUES(region), statut_producteur = VALUES(statut_producteur);

INSERT INTO indicateur (code, libelle, unite, source) VALUES
  ('NY.GDP.PETR.RT.ZS', 'Rente pétrolière',                                '% du PIB',                  'Banque mondiale'),
  ('NY.GDP.MKTP.KD.ZG', 'Croissance du PIB',                               '% par an',                  'Banque mondiale'),
  ('NY.GDP.PCAP.CD',    'PIB par habitant',                                'dollars courants',          'Banque mondiale'),
  ('NY.GDP.PCAP.PP.KD', 'PIB par habitant en parité de pouvoir d''achat',  'dollars constants de 2021', 'Banque mondiale'),
  ('IDH',               'Indice de développement humain',                  'indice de 0 à 1',           'PNUD')
ON DUPLICATE KEY UPDATE
  libelle = VALUES(libelle), unite = VALUES(unite), source = VALUES(source);
