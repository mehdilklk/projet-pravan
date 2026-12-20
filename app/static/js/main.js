/*
 * main.js : navigation entre les onglets et remplissage des pages.
 * Toutes les données viennent de l'API (api.js), tous les graphiques de graphiques_svg.js.
 */

const CALCULS = "calculs du projet";
const SOURCE_CALCULS = CALCULS + ", données Banque mondiale, EIA et PNUD";

// Nom affiché et couleur de chaque groupe de pays (couleurs définies dans style.css)
const GROUPES = {
  historique: { nom: "Producteurs historiques", couleur: "var(--historiques)" },
  nouveau: { nom: "Nouveaux producteurs", couleur: "var(--nouveaux)" },
  non_producteur: { nom: "Non-producteurs", couleur: "var(--non-producteurs)" },
};

const trouver = (id) => document.getElementById(id);

// Volumes : l'API donne des barils par jour, les tableaux affichent des milliers
const milliers = (barils) => nombre(barils / 1000);
const milliersSigne = (barils) => nombreSigne(barils / 1000);

// Résultats de tests : "p = 0,054", puis "0,38 (p = 0,054)"
const ecrireP = (p) => (p < 0.001 ? "p < 0,001" : "p = " + nombre(p, 3));
const ecrireTest = (c) => `${nombre(c.spearman, 2)} (${ecrireP(c.p_spearman)})`;
const ecrireSignification = (p) => `${ecrireP(p)}, lien ${p < 0.05 ? "" : "non "}significatif au seuil de 5 %`;


// --- Navigation ------------------------------------------------------------------

/*
 * L'onglet affiché est écrit dans l'adresse après # (#accueil, #h1...). Le bouton
 * Retour du navigateur et les liens directs fonctionnent donc sans recharger la page.
 */
const ONGLETS = {
  accueil: remplirAccueil,
  explorer: remplirExplorer,
  h1: remplirH1,
  h2: remplirH2,
  h3: remplirH3,
  donnees: remplirDonnees,
};
const ongletsRemplis = new Set();

function ongletDemande() {
  const nom = location.hash.slice(1);
  return nom in ONGLETS ? nom : "accueil";
}

async function afficherOnglet(deplacerFocus) {
  const nom = ongletDemande();
  const section = trouver("page-" + nom);
  const etat = trouver("etat");

  for (const autre of Object.keys(ONGLETS)) {
    trouver("page-" + autre).hidden = true;
  }
  for (const lien of document.querySelectorAll(".barre nav a")) {
    if (lien.hash === "#" + nom) {
      lien.setAttribute("aria-current", "page");
      lien.scrollIntoView({ block: "nearest", inline: "nearest" });
    } else {
      lien.removeAttribute("aria-current");
    }
  }
  window.scrollTo(0, 0);

  // Les données d'un onglet sont demandées à sa première ouverture
  if (!ongletsRemplis.has(nom)) {
    etat.textContent = "Chargement des données…";
    let erreur = null;
    try {
      await ONGLETS[nom]();
      ongletsRemplis.add(nom);
    } catch (e) {
      erreur = e;
    }
    if (nom !== ongletDemande()) {
      return;   // l'utilisateur a changé d'onglet pendant le chargement
    }
    if (erreur) {
      const bouton = creer("button", { type: "button" }, "Réessayer");
      bouton.addEventListener("click", () => afficherOnglet(true));
      etat.replaceChildren(creer("h1", {}, "Les données ne sont pas disponibles"),
        creer("p", {}, erreur.message), bouton);
      return;
    }
  }

  etat.replaceChildren();
  section.hidden = false;
  const titre = section.querySelector("h1");
  document.title = (nom === "accueil" ? "" : titre.textContent.replace("\u2060", "") + " | ") + "Observatoire du pétrole en Afrique";
  if (deplacerFocus) {
    titre.tabIndex = -1;   // pour que les lecteurs d'écran annoncent la nouvelle page
    titre.focus({ preventScroll: true });
  }
}

window.addEventListener("hashchange", () => {
  if (location.hash !== "#contenu") {   // "#contenu" est le lien "Aller au contenu"
    afficherOnglet(true);
  }
});


// --- Éléments communs aux pages d'hypothèses ------------------------------------------

// Le mot du verdict, avec un rond plein, à moitié plein ou vide
function creerVerdict(verdict) {
  const symbole = { "confirmée": "plein", "nuancée": "moitie" }[verdict] || "vide";
  return creer("span", { class: "verdict " + symbole }, verdict[0].toUpperCase() + verdict.slice(1));
}

function afficherVerdict(id, verdict, conclusion) {
  trouver(id).replaceChildren(creerVerdict(verdict), creer("p", { class: "chapeau" }, conclusion));
}

// Deux chiffres face à face : [{couleur, chiffre, qui, detail}]
function afficherDuel(id, elements) {
  trouver(id).replaceChildren(...elements.map((e) => {
    const bloc = creer("div", {},
      creer("p", { class: "chiffre" }, e.chiffre), creer("p", { class: "qui" }, e.qui),
      creer("p", { class: "detail" }, e.detail));
    bloc.style.setProperty("--couleur", e.couleur);
    return bloc;
  }));
}

function afficherListe(id, phrases) {
  trouver(id).replaceChildren(...phrases.map((phrase) => creer("li", {}, phrase)));
}

function afficherTableau(id, colonnes, lignes) {
  const tableau = creerTableau(colonnes, lignes);
  tableau.classList.add("chiffres");
  trouver(id).replaceChildren(tableau);
}


// --- Accueil ---------------------------------------------------------------------------

async function remplirAccueil() {
  const [h1, h2, h3, stats, pays] = (await Promise.all([
    lireApi("/api/hypotheses/h1"), lireApi("/api/hypotheses/h2"), lireApi("/api/hypotheses/h3"),
    lireApi("/api/stats"), lireApi("/api/pays"),
  ])).map((reponse) => reponse.data);

  const statut = Object.fromEntries(pays.map((p) => [p.code_iso3, p.statut_producteur]));
  const codes = Object.keys(statut).filter((code) => statut[code] !== "non_producteur");
  const production = (await lireApi(`/api/production?pays=${codes}&debut=2000`)).data;

  trouver("accueil-reponse").textContent = "Nos données ne le montrent pas. La croissance des producteurs"
    + " n'est pas liée de façon significative au prix du pétrole, une forte rente ne garantit pas un meilleur"
    + " développement humain, et les nouveaux producteurs ne remplacent que"
    + ` ${nombre(h3.depuis_le_sommet.compensation)} % des volumes perdus par les anciens depuis 2008-\u20602010.`;

  // La coupe : une strate par grand producteur, les autres historiques, puis les nouveaux.
  // Une année absente compte comme une production nulle (docs/qualite_donnees.md, partie 6).
  const annees = h3.series.map((s) => s.annee);
  const somme = (series) => annees.map((annee) => series.reduce(
    (total, s) => total + (s.points.find((p) => p.annee === annee)?.valeur ?? 0), 0) / 1e6);
  const grands = ["NGA", "DZA", "LBY", "AGO", "EGY"];
  const autresAnciens = production.filter((s) => statut[s.code_iso3] === "historique" && !grands.includes(s.code_iso3));
  const nouveaux = production.filter((s) => statut[s.code_iso3] === "nouveau");
  const couches = [
    ...grands.map((code) => production.find((s) => s.code_iso3 === code))
      .map((s) => ({ nom: s.nom, couleur: "var(--historiques)", valeurs: somme([s]) })),
    { nom: "Autres anciens", couleur: "var(--historiques)", valeurs: somme(autresAnciens) },
    { nom: "Nouveaux", couleur: "var(--nouveaux)", valeurs: somme(nouveaux) },
  ];

  trouver("accueil-coupe").replaceChildren();
  stackedArea(trouver("accueil-coupe"), {
    niveau: "h2", titre: "La production africaine de pétrole brut, pays par pays",
    sousTitre: "En millions de barils par jour. Les nouveaux producteurs sont le Tchad, le Ghana, le Niger et le Sénégal.",
    description: "Aires empilées de 2000 à 2025, une couche par grand producteur.",
    source: `EIA, ${codes.length} pays producteurs`, annees, couches, decimales: 2, sansLegende: true, hauteur: 380,
    tableau: {
      colonnes: ["Année", ...couches.map((c) => c.nom)],
      lignes: annees.map((annee, i) => [annee, ...couches.map((c) => nombre(c.valeurs[i], 2))]),
    },
  });

  // Les trois hypothèses, en une ligne chacune
  const correlation = h1.resultats[h1.decalage_retenu];
  const ecarts = h2.a_revenu_egal.forte_rente;
  const part = h3.comparaison.groupes.historique;
  const lignes = [
    ["h1", h1, `Corrélation avec le Brent : ${nombre(correlation.producteurs.spearman, 2)} pour les producteurs,`
      + ` ${nombre(correlation.non_producteurs.spearman, 2)} pour les non-producteurs.`],
    ["h2", h2, `À revenu égal, ${ecarts.nb_sous_l_attendu} pays à forte rente sur ${ecarts.n}`
      + " ont un développement humain inférieur à la valeur attendue."],
    ["h3", h3, `La part des historiques passe de ${nombre(part.part_avant, 1)} % en 2000-2002`
      + ` à ${nombre(part.part_apres, 1)} % en 2023-2025.`],
  ];
  trouver("accueil-hypotheses").replaceChildren(...lignes.map(([nom, h, resume]) =>
    creer("li", {}, creerVerdict(h.verdict),
      creer("div", {}, creer("h3", {}, h.question), creer("p", {}, resume)),
      creer("a", { href: "#" + nom, "aria-label": "Voir l'analyse : " + h.question }, "Voir l'analyse"))));

  trouver("accueil-donnees").replaceChildren(
    `Ces résultats reposent sur ${nombre(stats.lignes_collectees.total)} données, collectées par nos scripts`
    + " auprès de cinq sources. ", creer("a", { href: "#donnees" }, "Voir les données et la méthode"));
}


// --- Explorer ------------------------------------------------------------------------------

const PRODUCTION = "production";
const MAX_PAYS = 6;
const [PREMIERE_ANNEE, DERNIERE_ANNEE] = [1990, 2025];

// Choix affichés à l'ouverture. Un pays garde sa couleur (1 à 6) tant qu'il est affiché.
const choix = {
  indicateur: PRODUCTION, debut: 2000, fin: 2025,
  pays: [{ code: "DZA", couleur: 1 }, { code: "NGA", couleur: 2 },
         { code: "AGO", couleur: 3 }, { code: "GHA", couleur: 4 }],
};
let nomsPays = {};
let derniereDemande = 0;

async function remplirExplorer() {
  const [indicateurs, pays] = (await Promise.all([lireApi("/api/indicateurs"), lireApi("/api/pays")]))
    .map((reponse) => reponse.data);
  nomsPays = Object.fromEntries(pays.map((p) => [p.code_iso3, p.nom]));

  // Remplir les listes déroulantes. Les pays sont rangés par groupe.
  const option = (valeur, texte) => creer("option", { value: valeur }, String(texte));
  trouver("choix-indicateur").replaceChildren(option(PRODUCTION, "Production de pétrole brut"),
    ...indicateurs.map((i) => option(i.code, `${i.libelle} (${i.unite})`)));
  trouver("choix-pays").replaceChildren(option("", "Choisir…"),
    ...Object.entries(GROUPES).map(([statut, groupe]) => creer("optgroup", { label: groupe.nom },
      ...pays.filter((p) => p.statut_producteur === statut).map((p) => option(p.code_iso3, p.nom)))));
  for (let annee = PREMIERE_ANNEE; annee <= DERNIERE_ANNEE; annee++) {
    if (annee < DERNIERE_ANNEE) { trouver("choix-debut").append(option(annee, annee)); }
    if (annee > PREMIERE_ANNEE) { trouver("choix-fin").append(option(annee, annee)); }
  }

  trouver("choix-indicateur").addEventListener("change", (e) => {
    choix.indicateur = e.target.value;
    actualiserExplorer();
  });
  trouver("choix-pays").addEventListener("change", (e) => {
    ajouterPays(e.target.value);
    e.target.value = "";
  });
  // La fin doit rester après le début : l'autre limite se décale si besoin
  trouver("choix-debut").addEventListener("change", (e) => {
    choix.debut = Number(e.target.value);
    choix.fin = Math.max(choix.fin, choix.debut + 1);
    actualiserExplorer();
  });
  trouver("choix-fin").addEventListener("change", (e) => {
    choix.fin = Number(e.target.value);
    choix.debut = Math.min(choix.debut, choix.fin - 1);
    actualiserExplorer();
  });
  actualiserExplorer();
}

function ajouterPays(code) {
  if (choix.pays.length >= MAX_PAYS || choix.pays.some((p) => p.code === code)) {
    return;
  }
  const couleursPrises = choix.pays.map((p) => p.couleur);
  const couleur = [1, 2, 3, 4, 5, 6].find((c) => !couleursPrises.includes(c));
  choix.pays.push({ code, couleur });
  actualiserExplorer();
}

// Redessine l'onglet après un changement. L'ancien graphique reste visible, atténué, en attendant.
async function actualiserExplorer() {
  const demande = ++derniereDemande;
  const zone = trouver("explorer-graphique");
  trouver("choix-debut").value = choix.debut;
  trouver("choix-fin").value = choix.fin;
  afficherPaysChoisis();

  if (choix.pays.length === 0) {
    zone.replaceChildren(creer("p", {}, "Ajoutez un pays pour afficher ses données."));
    return;
  }

  const filtres = `pays=${choix.pays.map((p) => p.code)}&debut=${choix.debut}&fin=${choix.fin}`;
  const adresse = choix.indicateur === PRODUCTION
    ? `/api/production?${filtres}` : `/api/series?indicateur=${choix.indicateur}&${filtres}`;
  zone.classList.add("en-attente");
  try {
    const [reponse, brent] = await Promise.all([lireApi(adresse), lireApi("/api/brent?granularite=mensuelle")]);
    if (demande === derniereDemande) {   // sinon, un autre filtre a changé entre-temps
      dessinerSeries(zone, reponse);
      dessinerBrent(brent);
    }
  } catch (erreur) {
    zone.replaceChildren(creer("p", {}, erreur.message));
  }
  zone.classList.remove("en-attente");
}

// Un bouton par pays affiché, pour le retirer
function afficherPaysChoisis() {
  trouver("pays-choisis").replaceChildren(...choix.pays.map((p) => {
    const repere = creer("span", { class: "repere rond" });
    repere.style.background = `var(--serie-${p.couleur})`;
    const bouton = creer("button", { type: "button", "aria-label": "Retirer " + nomsPays[p.code] },
      repere, nomsPays[p.code] + " ×");
    bouton.addEventListener("click", () => {
      choix.pays = choix.pays.filter((autre) => autre !== p);
      actualiserExplorer();
      trouver("choix-pays").focus();   // le bouton disparaît : le clavier reprend ici
    });
    return creer("li", {}, bouton);
  }));
  const complet = choix.pays.length >= MAX_PAYS;
  trouver("choix-pays").disabled = complet;
  trouver("choix-pays").options[0].textContent = complet ? "Six pays au maximum" : "Choisir…";
}

function dessinerSeries(zone, { data, meta }) {
  const estProduction = choix.indicateur === PRODUCTION;
  // Décimales adaptées à la donnée : 0,749 pour un IDH, 1 143 pour une production
  const decimales = { "IDH": 3, "NY.GDP.MKTP.KD.ZG": 1, "NY.GDP.PETR.RT.ZS": 1 }[choix.indicateur] || 0;

  const series = choix.pays.map((p) => {
    const serie = data.find((s) => s.code_iso3 === p.code);
    return { nom: serie.nom, couleur: `var(--serie-${p.couleur})`,
      points: serie.points.map((point) => ({
        x: point.annee, y: estProduction ? point.valeur / 1000 : point.valeur })) };
  });
  const pleines = series.filter((s) => s.points.length > 0);
  const vides = series.filter((s) => s.points.length === 0);

  zone.replaceChildren();
  if (pleines.length > 0) {
    const annees = [...new Set(pleines.flatMap((s) => s.points.map((p) => p.x)))].sort();
    lineChart(zone, {
      niveau: "h2", titre: meta.libelle,
      sousTitre: "Unité : " + (estProduction ? "milliers de barils par jour" : meta.unite),
      description: `Courbes pour ${pleines.map((s) => s.nom).join(", ")}.`,
      source: meta.source, series: pleines, decimales, hauteur: 380,
      // L'axe contient zéro, sauf pour l'IDH, dont les variations seraient invisibles
      inclure: choix.indicateur === "IDH" ? [] : [0],
      tableau: {
        colonnes: ["Année", ...pleines.map((s) => s.nom)],
        lignes: annees.map((annee) => [annee, ...pleines.map((s) => {
          const point = s.points.find((p) => p.x === annee);
          return point ? nombre(point.y, decimales) : null;
        })]),
      },
    });
  }
  if (vides.length > 0) {
    zone.append(creer("p", {}, `Pas de donnée sur cette période pour : ${vides.map((s) => s.nom).join(", ")}.`));
  }
}

function dessinerBrent({ data, meta }) {
  // Sur l'axe horizontal, "2020-04" devient 2020,25 (avril = 3 mois après janvier)
  const mois = data.map((b) => {
    const [annee, numero] = b.periode.split("-").map(Number);
    return { x: annee + (numero - 1) / 12, y: b.valeur, texte: nombre(b.valeur, 2) + " $",
      nom: new Date(annee, numero - 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) };
  }).filter((b) => b.x >= choix.debut && b.x < choix.fin + 1);

  trouver("explorer-brent").replaceChildren();
  lineChart(trouver("explorer-brent"), {
    niveau: "h2", titre: "Le prix du Brent sur la même période", sousTitre: "Moyenne mensuelle, en dollars par baril",
    description: "Courbe du prix mensuel.", source: meta.source, hauteur: 240, ecart: 1 / 12,
    formatX: (x) => mois.find((b) => b.x === x).nom,
    series: [{ nom: "Brent", couleur: "var(--brent)", points: mois }],
    tableau: { colonnes: ["Mois", "Prix moyen (dollars)"], lignes: mois.map((b) => [b.nom, nombre(b.y, 2)]) },
  });
}


// --- H1 : Brent et croissance ------------------------------------------------------------------

// Écart de chaque valeur à la moyenne, divisé par l'écart-type. Deux séries d'ordres de
// grandeur différents se comparent alors sur un même axe ; l'infobulle montre la vraie valeur.
function centrerReduire(lignes, champ) {
  const valeurs = lignes.map((l) => l[champ]);
  const moyenne = valeurs.reduce((s, v) => s + v, 0) / valeurs.length;
  const ecartType = Math.sqrt(valeurs.reduce((s, v) => s + (v - moyenne) ** 2, 0) / valeurs.length);
  return lignes.map((l) => ({
    x: l.annee, y: (l[champ] - moyenne) / ecartType, texte: nombreSigne(l[champ], 1) + " %" }));
}

async function remplirH1() {
  const h1 = (await lireApi("/api/hypotheses/h1")).data;
  const retenu = h1.resultats[h1.decalage_retenu];
  const nbProducteurs = h1.echantillon.producteurs.length;
  const groupes = [
    { nom: "Producteurs", champ: "croissance_producteurs", couleur: "var(--historiques)", taille: nbProducteurs,
      test: retenu.producteurs, droite: retenu.regression },
    { nom: "Non-producteurs", champ: "croissance_non_producteurs", couleur: "var(--non-producteurs)",
      taille: h1.echantillon.non_producteurs.length,
      test: retenu.non_producteurs, droite: retenu.regression_non_producteurs },
  ];

  afficherVerdict("h1-verdict", h1.verdict, h1.conclusion);
  afficherDuel("h1-duel", groupes.map((g) => ({
    couleur: g.couleur, chiffre: nombre(g.test.spearman, 2), qui: `${g.taille} ${g.nom.toLowerCase()}`,
    detail: ecrireSignification(g.test.p_spearman) })));

  // Deux graphiques côte à côte, avec la même échelle : le Brent face à chaque groupe de pays
  const ecartsBrent = centrerReduire(h1.series, "variation_brent");
  const echelleCommune = groupes.flatMap((g) => centrerReduire(h1.series, g.champ)).concat(ecartsBrent).map((p) => p.y);
  trouver("h1-courbes").replaceChildren();
  for (const g of groupes) {
    const cellule = creer("div");
    trouver("h1-courbes").append(cellule);
    lineChart(cellule, {
      titre: `${g.nom} : corrélation de ${nombre(g.test.spearman, 2)}`,
      sousTitre: "Écart à la moyenne, en écarts-types",
      description: "Variation du Brent et croissance du PIB, de 2000 à 2025.",
      source: "EIA et Banque mondiale, " + CALCULS, hauteur: 280, signe: true, inclure: echelleCommune,
      series: [
        { nom: "Variation du Brent", couleur: "var(--brent)", points: ecartsBrent },
        { nom: "Croissance du PIB", couleur: g.couleur, points: centrerReduire(h1.series, g.champ) },
      ],
      tableau: {
        colonnes: ["Année", "Variation du Brent (%)", "Croissance du PIB (%)"],
        lignes: h1.series.map((s) => [s.annee, nombre(s.variation_brent, 1), nombre(s[g.champ], 1)]),
      },
    });
  }

  // Nuage de points : une année = un point par groupe. Les années de crise sont nommées.
  const series = groupes.map((g) => ({
    nom: g.nom, couleur: g.couleur,
    points: h1.series.map((s) => ({ x: s.variation_brent, y: s[g.champ], nom: String(s.annee),
      etiquette: g.nom === "Producteurs" && [2009, 2020].includes(s.annee) })) })).reverse();
  trouver("h1-nuage").replaceChildren();
  scatterChart(trouver("h1-nuage"), {
    titre: "Quand le Brent augmente, la croissance suit-elle ?",
    sousTitre: "Chaque point est une année. La droite de régression résume la tendance de chaque groupe.",
    description: "Variation du Brent et croissance moyenne du PIB, de 2000 à 2025.",
    source: "EIA et Banque mondiale, " + CALCULS, series,
    droites: groupes.map((g) => ({ serie: series.find((s) => s.nom === g.nom), ...g.droite })),
    x: { titre: "Variation annuelle du Brent (%)", nom: "% de variation du Brent", decimales: 1, signe: true },
    y: { titre: "Croissance moyenne du PIB (%)", nom: "% de croissance du PIB", decimales: 1, signe: true },
    tableau: {
      colonnes: ["Droite de régression", "Pente", "Constante", "R²", "p"],
      lignes: groupes.map((g) => [g.nom, nombre(g.droite.pente, 3), nombre(g.droite.constante, 2),
        nombre(g.droite.r2, 2), nombre(g.droite.p, 3)]),
    },
  });

  // Corrélation de chaque pays, avec le seuil à partir duquel elle est significative
  const seuil = h1.correlation_minimale_significative;
  trouver("h1-pays").replaceChildren();
  barChart(trouver("h1-pays"), {
    titre: `${retenu.nb_pays_significatifs} producteurs sur ${nbProducteurs} ont un lien significatif avec le Brent`,
    sousTitre: "Corrélation de Spearman entre la croissance du pays et la variation du Brent",
    description: "Barres classées de la plus forte corrélation à la plus faible.", source: SOURCE_CALCULS,
    decimales: 2, nomValeur: "de corrélation",
    repere: { valeur: seuil, texte: "Significatif à partir de " + nombre(seuil, 2) },
    barres: retenu.pays.map((p) => ({
      nom: p.nom, valeur: p.spearman, couleur: "var(--historiques)",
      details: [{ valeur: ecrireP(p.p_spearman), nom: "" }, { valeur: nombre(p.pearson, 2), nom: "avec Pearson" }] })),
    tableau: {
      colonnes: ["Pays", "Spearman", "p", "Pearson", "p", "Années"],
      lignes: retenu.pays.map((p) => [p.nom, nombre(p.spearman, 2), nombre(p.p_spearman, 3),
        nombre(p.pearson, 2), nombre(p.p_pearson, 3), p.n]),
    },
  });

  const [direct, decale] = h1.resultats;
  const v = h1.verifications;
  afficherTableau("h1-verifications", ["Corrélation avec le Brent", "Producteurs", "Non-producteurs"], [
    ["Même année", ecrireTest(direct.producteurs), ecrireTest(direct.non_producteurs)],
    ["Un an plus tard", ecrireTest(decale.producteurs), ecrireTest(decale.non_producteurs)],
    ["Sans la Libye", ecrireTest(v.sans_la_libye), null],
    ["Sans l'année 2020", ecrireTest(v.sans_2020), ecrireTest(v.non_producteurs_sans_2020)],
  ]);
  afficherListe("h1-limites", h1.limites);
}


// --- H2 : rente et développement humain ------------------------------------------------------------

async function remplirH2() {
  const h2 = (await lireApi("/api/hypotheses/h2")).data;
  const parEcart = h2.pays.filter((p) => p.ecart_idh !== null).sort((a, b) => b.ecart_idh - a.ecart_idh);
  const dessus = parEcart.filter((p) => p.forte_rente && p.ecart_idh >= 0);
  const dessous = parEcart.filter((p) => p.forte_rente && p.ecart_idh < 0).reverse();
  const noms = (liste) => liste.map((p) => p.nom).join(", ");
  const forteRente = { nom: `Forte rente (${h2.a_revenu_egal.seuil_forte_rente} % du PIB ou plus)`, couleur: "var(--forte-rente)" };
  const autres = { nom: "Autres pays", couleur: "var(--non-producteurs)" };

  afficherVerdict("h2-verdict", h2.verdict, h2.conclusion);
  afficherDuel("h2-duel", [
    { couleur: forteRente.couleur, chiffre: dessous.length, qui: "pays à forte rente sous l'IDH attendu", detail: noms(dessous) },
    { couleur: forteRente.couleur, chiffre: dessus.length, qui: "pays à forte rente au-dessus", detail: noms(dessus) },
  ]);

  // Noms écrits sur le nuage : les pays à forte rente, et les deux extrêmes des autres pays
  const sansForteRente = h2.pays.filter((p) => !p.forte_rente).sort((a, b) => a.idh - b.idh);
  const extremes = [sansForteRente[0], sansForteRente[sansForteRente.length - 1]];
  const versPoint = (p) => ({ x: p.rente_moyenne, y: p.idh, nom: p.nom, etiquette: p.forte_rente || extremes.includes(p) });
  trouver("h2-nuage").replaceChildren();
  scatterChart(trouver("h2-nuage"), {
    titre: "Beaucoup de pétrole ne garantit pas un IDH élevé",
    sousTitre: `Chaque point est un pays africain (${h2.pays.length} pays)`,
    description: "Rente pétrolière moyenne et indice de développement humain en 2021.",
    source: "Banque mondiale (rente), PNUD (IDH)", hauteur: 460,
    series: [{ ...autres, points: sansForteRente.map(versPoint) },
             { ...forteRente, points: h2.pays.filter((p) => p.forte_rente).map(versPoint) }],
    x: { titre: "Rente pétrolière moyenne, 2000-2021 (% du PIB)", nom: "% du PIB de rente", decimales: 1 },
    y: { titre: "IDH en 2021", nom: "d'IDH", decimales: 3 },
    tableau: {
      colonnes: ["Pays", "Rente moyenne (% du PIB)", "IDH 2021", "IDH attendu", "Écart"],
      lignes: h2.pays.map((p) => [p.nom, nombre(p.rente_moyenne, 1), nombre(p.idh, 3),
        p.ecart_idh === null ? null : nombre(p.idh_attendu, 3), p.ecart_idh === null ? null : nombreSigne(p.ecart_idh, 3)]),
    },
  });

  const producteurs = parEcart.filter((p) => p.statut !== "non_producteur");
  trouver("h2-ecarts").replaceChildren();
  barChart(trouver("h2-ecarts"), {
    titre: "Les pays à forte rente sont des deux côtés",
    sousTitre: `Écart entre l'IDH réel et l'IDH attendu en 2021, pour ${producteurs.length} producteurs`,
    description: "Barres classées du meilleur écart au plus mauvais.", source: SOURCE_CALCULS,
    decimales: 3, signe: true, nomValeur: "d'écart",
    groupes: [{ ...autres, nom: "Autres producteurs" }, forteRente],
    barres: producteurs.map((p) => ({
      nom: p.nom, valeur: p.ecart_idh, couleur: (p.forte_rente ? forteRente : autres).couleur,
      details: [{ valeur: nombre(p.idh, 3), nom: "IDH réel" }, { valeur: nombre(p.idh_attendu, 3), nom: "IDH attendu" }] })),
    tableau: {
      colonnes: ["Pays", "Écart", "IDH réel", "IDH attendu", "PIB par habitant (parité de pouvoir d'achat)"],
      lignes: producteurs.map((p) => [p.nom, nombreSigne(p.ecart_idh, 3), nombre(p.idh, 3),
        nombre(p.idh_attendu, 3), nombre(p.pib_habitant)]),
    },
  });

  const ligne = (nom, c) => [nom, c.n, ecrireTest(c), `${nombre(c.pearson, 2)} (${ecrireP(c.p_pearson)})`];
  afficherTableau("h2-correlations", ["Rente moyenne et…", "Pays", "Spearman", "Pearson"], [
    ligne("IDH en 2021", h2.correlation_rente_idh),
    ligne("IDH en 2021, producteurs seuls", h2.correlation_rente_idh_producteurs),
    ligne("Progrès de l'IDH de 2000 à 2021", h2.correlation_rente_progression_idh),
  ]);
  afficherListe("h2-limites", [...h2.limites,
    "Le Soudan du Sud a une forte rente, mais son PIB par habitant n'est pas publié : il manque à la comparaison à revenu égal."]);
}


// --- H3 : anciens et nouveaux producteurs --------------------------------------------------------------

async function remplirH3() {
  const h3 = (await lireApi("/api/hypotheses/h3")).data;
  const { comparaison, depuis_le_sommet: sommet } = h3;
  const [depuisDebut, fin] = comparaison.periodes.map((p) => p.join("-"));
  const depuisSommet = sommet.periodes[0].join("-");
  const source = "EIA, " + CALCULS;
  const legende = [GROUPES.historique, GROUPES.nouveau];
  const part = comparaison.groupes.historique;

  afficherVerdict("h3-verdict", h3.verdict,
    `La part des producteurs historiques passe de ${nombre(part.part_avant, 1)} % à ${nombre(part.part_apres, 1)} %`
    + ` entre ${depuisDebut} et ${fin}. Cette perte de parts vient surtout de la hausse des nouveaux.`);
  afficherDuel("h3-duel", ["historique", "nouveau"].map((statut) => ({
    couleur: GROUPES[statut].couleur, chiffre: milliersSigne(sommet.groupes[statut].variation_volume),
    qui: GROUPES[statut].nom, detail: `milliers de barils par jour, entre ${depuisSommet} et ${fin}` })));
  trouver("h3-compensation").textContent = "Les nouveaux prennent des parts, mais ils ne remplacent pas le pétrole perdu."
    + ` Depuis le sommet de ${depuisSommet}, ils ne compensent que ${nombre(sommet.compensation)} % des volumes`
    + " perdus par les historiques.";

  const couche = (statut, nom) => ({ nom, couleur: GROUPES[statut].couleur, valeurs: h3.series.map((s) => s.volumes[statut] / 1e6) });
  trouver("h3-aires").replaceChildren();
  stackedArea(trouver("h3-aires"), {
    titre: "La production recule depuis 2010",
    sousTitre: "En millions de barils par jour",
    description: "Aires empilées de 2000 à 2025 : producteurs historiques, puis nouveaux producteurs.",
    source, annees: h3.series.map((s) => s.annee), decimales: 2, hauteur: 300,
    couches: [couche("historique", "Historiques"), couche("nouveau", "Nouveaux")],
    tableau: {
      colonnes: ["Année", "Historiques (milliers de barils par jour)", "Nouveaux", "Très petits",
        "Part des historiques (%)", "Part des nouveaux (%)"],
      lignes: h3.series.map((s) => [s.annee, milliers(s.volumes.historique), milliers(s.volumes.nouveau),
        milliers(s.volumes.non_producteur), nombre(s.parts.historique, 1), nombre(s.parts.nouveau, 1)]),
    },
  });

  trouver("h3-part").replaceChildren();
  lineChart(trouver("h3-part"), {
    titre: "La part des nouveaux progresse",
    sousTitre: "En % de la production africaine",
    description: "Courbe de la part des nouveaux producteurs, de 2000 à 2025.", source, decimales: 1, hauteur: 300,
    series: [{ nom: "pour les nouveaux", couleur: GROUPES.nouveau.couleur,
      points: h3.series.map((s) => ({ x: s.annee, y: s.parts.nouveau, texte: nombre(s.parts.nouveau, 1) + " %" })) }],
    tableau: { colonnes: ["Année", "Part des nouveaux (%)"], lignes: h3.series.map((s) => [s.annee, nombre(s.parts.nouveau, 1)]) },
  });

  // Quatre barres sur la même échelle : deux groupes, deux périodes de départ
  const volumes = [[comparaison, depuisDebut], [sommet, depuisSommet]].flatMap(([c, depuis]) =>
    [["historique", "Historiques"], ["nouveau", "Nouveaux"]].map(([statut, nom]) => ({
      nom: `${nom}, depuis ${depuis}`, valeur: c.groupes[statut].variation_volume / 1000, couleur: GROUPES[statut].couleur,
      details: [{ valeur: milliers(c.groupes[statut].volume_avant), nom: "en " + depuis },
                { valeur: milliers(c.groupes[statut].volume_apres), nom: "en " + fin }] })));
  trouver("h3-volumes").replaceChildren();
  barChart(trouver("h3-volumes"), {
    titre: "En volume : ce que chaque groupe a gagné ou perdu",
    sousTitre: `En milliers de barils par jour, jusqu'à ${fin}`,
    description: "Quatre barres, selon le groupe et la période de départ.", source,
    signe: true, nomValeur: "de variation", groupes: legende, barres: volumes,
    tableau: { colonnes: ["Groupe", "Variation (milliers de barils par jour)"],
      lignes: volumes.map((b) => [b.nom, nombreSigne(b.valeur)]) },
  });

  const effet = (nom, champ) => [nom, nombreSigne(comparaison[champ], 1), nombreSigne(sommet[champ], 1)];
  afficherTableau("h3-effets", ["", "Depuis " + depuisDebut, "Depuis " + depuisSommet], [
    effet("Effet de la hausse des nouveaux", "effet_des_nouveaux"),
    effet("Effet de la baisse des historiques", "effet_des_historiques"),
    effet("Effet du recul des très petits producteurs", "effet_des_non_producteurs"),
    effet("Variation totale de la part", "variation_part_historiques"),
  ]);

  const historiques = h3.pays.filter((p) => p.statut === "historique");   // triés du plus fort recul à la plus forte hausse
  trouver("h3-pays").replaceChildren();
  barChart(trouver("h3-pays"), {
    titre: `Chez les historiques, plus fort recul : ${historiques[0].nom}, plus forte hausse : ${historiques[historiques.length - 1].nom}`,
    sousTitre: `Variation de la production entre ${depuisDebut} et ${fin}, en milliers de barils par jour`,
    description: "Barres classées de la plus forte baisse à la plus forte hausse.", source,
    signe: true, nomValeur: "de variation", groupes: legende,
    barres: h3.pays.map((p) => ({
      nom: p.nom, valeur: p.variation_volume / 1000, couleur: GROUPES[p.statut].couleur,
      details: [{ valeur: milliers(p.volume_avant), nom: "en " + depuisDebut }, { valeur: milliers(p.volume_apres), nom: "en " + fin },
                { valeur: milliersSigne(p.variation_depuis_sommet), nom: "depuis " + depuisSommet }] })),
    tableau: {
      colonnes: ["Pays", depuisDebut, fin, "Variation", "Taux annuel moyen (%)", "Variation depuis " + depuisSommet],
      lignes: h3.pays.map((p) => [p.nom, milliers(p.volume_avant), milliers(p.volume_apres), milliersSigne(p.variation_volume),
        p.taux_annuel_moyen === null ? null : nombreSigne(p.taux_annuel_moyen, 1), milliersSigne(p.variation_depuis_sommet)]),
    },
  });
  afficherListe("h3-limites", h3.limites);
}


// --- Données et méthode ------------------------------------------------------------------------------------

async function remplirDonnees() {
  const [stats, pays, journal] = (await Promise.all([
    lireApi("/api/stats"), lireApi("/api/pays"), lireApi("/api/collecte/journal"),
  ])).map((reponse) => reponse.data);
  const ecrireDate = (iso) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })
    .replace(" ", "\u00a0");   // date et heure restent sur la même ligne

  trouver("donnees-total").textContent = `${nombre(stats.lignes_collectees.total)} données collectées auprès de cinq sources.`
    + (stats.derniere_collecte ? ` Dernière collecte : ${ecrireDate(stats.derniere_collecte)}.` : "");

  const ligne = (nom, liste) => [nom, liste.length, liste.map((p) => p.nom).join(", ")];
  trouver("donnees-pays").replaceChildren(creerTableau(["Groupe", "Nombre", "Pays"], [
    ...Object.entries(GROUPES).map(([statut, g]) => ligne(g.nom, pays.filter((p) => p.statut_producteur === statut))),
    ligne("Membres actuels de l'OPEP", pays.filter((p) => p.membre_opep)),
  ]));

  const resultats = { succes: "Réussi", erreur: "Échec", en_cours: "En cours" };
  trouver("donnees-journal").replaceChildren(creerTableau(["Script", "Fin", "Résultat", "Lignes", "Message"],
    journal.slice(0, 10).map((j) => [j.script, j.fin && ecrireDate(j.fin), resultats[j.statut], nombre(j.lignes_inserees), j.message])));
}


// --- Démarrage -------------------------------------------------------------------------------------------------

afficherOnglet(false);
