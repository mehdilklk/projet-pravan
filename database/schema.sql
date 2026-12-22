-- Observatoire du pétrole en Algérie : création de la base de données.
-- Lancement : mysql -u obs_scripts -p -e "source database/schema.sql"
-- Le script peut être relancé sans risque : il ne supprime aucune donnée.

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS observatoire_algerie
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE observatoire_algerie;

-- Toutes les données concernent l'Algérie : il n'y a donc ni table des pays, ni code pays.


-- ---------------------------------------------------------------------------
-- 1. Table de référence
-- ---------------------------------------------------------------------------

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

-- Indicateurs annuels : Banque mondiale, FMI, ONU, PNUD et prix du pétrole.
-- Une ligne = une valeur, pour un indicateur et une année.
CREATE TABLE IF NOT EXISTS mesure (
  id               INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  code_indicateur  VARCHAR(30)       NOT NULL,
  annee            SMALLINT UNSIGNED NOT NULL,
  valeur           DOUBLE            NOT NULL,
  source           VARCHAR(60)       NOT NULL,
  date_collecte    DATETIME          NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mesure (code_indicateur, annee),
  CONSTRAINT fk_mesure_indicateur FOREIGN KEY (code_indicateur) REFERENCES indicateur (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pétrole et gaz (API de l'EIA) : production, consommation et exportations par année.
-- Le pétrole est en milliers de barils par jour, le gaz en milliards de m3 par an.
CREATE TABLE IF NOT EXISTS energie (
  id            INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  annee         SMALLINT UNSIGNED NOT NULL,
  produit       ENUM('petrole', 'gaz') NOT NULL,
  flux          ENUM('production', 'consommation', 'exportations') NOT NULL,
  valeur        DOUBLE            NOT NULL,
  unite         VARCHAR(40)       NOT NULL,
  source        VARCHAR(60)       NOT NULL,
  date_collecte DATETIME          NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_energie (produit, flux, annee)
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

-- Chiffres lus dans les tableaux de Wikipédia : rangs mondiaux, réserves, OPEP, gisements.
-- texte_brut garde le contenu exact de la cellule ; valeur est le nombre nettoyé.
-- rang est la place de l'Algérie parmi les nb_pays du tableau (NULL si on ne classe pas).
CREATE TABLE IF NOT EXISTS scraping_wikipedia (
  id            INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  donnee        VARCHAR(40)       NOT NULL,
  valeur        DOUBLE            NULL,
  unite         VARCHAR(40)       NULL,
  rang          SMALLINT UNSIGNED NULL,
  nb_pays       SMALLINT UNSIGNED NULL,
  periode       VARCHAR(40)       NULL,
  texte_brut    VARCHAR(100)      NOT NULL,
  url_page      VARCHAR(200)      NOT NULL,
  date_collecte DATETIME          NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_scraping (donnee)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Repères affichés sur les courbes. texte_brut est la phrase de Wikipédia qui confirme
-- l'événement, source est l'adresse de la page.
-- choc = 1 pour les trois chutes de prix étudiées dans H3.
CREATE TABLE IF NOT EXISTS evenement (
  id            INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  annee         SMALLINT UNSIGNED NOT NULL,
  titre         VARCHAR(80)       NOT NULL,
  description   VARCHAR(200)      NOT NULL,
  choc          BOOL              NOT NULL DEFAULT 0,
  texte_brut    VARCHAR(600)      NOT NULL,
  source        VARCHAR(200)      NOT NULL,
  date_collecte DATETIME          NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_evenement (annee)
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
-- 4. Liste des indicateurs annuels
-- ---------------------------------------------------------------------------
INSERT INTO indicateur (code, libelle, unite, source) VALUES
  ('PRIX_PETROLE',      'Prix du pétrole',                          'dollars courants par baril',              'Energy Institute (Our World in Data)'),
  ('NY.GDP.MKTP.KD.ZG', 'Croissance du PIB',                        '% par an',                                'Banque mondiale'),
  ('FI.RES.XGLD.CD',    'Réserves de change, hors or',              'dollars courants',                        'Banque mondiale'),
  ('SOLDE_COURANT_FMI', 'Solde courant',                            '% du PIB',                                'FMI'),
  ('PA.NUS.FCRF',       'Taux de change du dinar',                  'dinars pour un dollar',                   'Banque mondiale'),
  ('TX.VAL.FUEL.ZS.UN', 'Carburants dans les exportations',         '% des exportations de marchandises',      'Banque mondiale'),
  ('INDUSTRIE_ONU',     'Industrie manufacturière',                 '% du PIB',                                'ONU'),
  ('NV.AGR.TOTL.ZS',    'Agriculture',                              '% du PIB',                                'Banque mondiale'),
  ('NY.GDP.PCAP.KD',    'PIB par habitant',                         'dollars constants de 2015',               'Banque mondiale'),
  ('CHOMAGE_FMI',       'Chômage (FMI)',                            '% de la population active',               'FMI'),
  ('SL.UEM.TOTL.ZS',    'Chômage (estimation de l''OIT)',           '% de la population active',               'Banque mondiale'),
  ('FP.CPI.TOTL.ZG',    'Inflation',                                '% par an',                                'Banque mondiale'),
  ('IDH',               'Indice de développement humain',           'indice de 0 à 1',                         'PNUD'),
  ('NY.GDP.PETR.RT.ZS', 'Rente pétrolière',                         '% du PIB',                                'Banque mondiale'),
  ('NY.GDP.NGAS.RT.ZS', 'Rente gazière',                            '% du PIB',                                'Banque mondiale'),
  ('SP.POP.TOTL',       'Population',                               'habitants',                               'Banque mondiale')
ON DUPLICATE KEY UPDATE
  libelle = VALUES(libelle), unite = VALUES(unite), source = VALUES(source);
