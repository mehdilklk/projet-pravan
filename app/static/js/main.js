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

// Dates clés, marquées sur les graphiques par année. mois : position sur la courbe mensuelle du Brent.
const EVENEMENTS = [
  { x: 2008, mois: 2008 + 8 / 12, nom: "Crise financière", court: "Crise" },
  { x: 2014, mois: 2014 + 6 / 12, nom: "Chute du Brent", court: "Chute" },
  { x: 2020, mois: 2020 + 2 / 12, nom: "Covid-19", court: "Covid" },
];

// Écrit une phrase, avec la typographie française
const ecrireTexte = (id, texte) => { trouver(id).textContent = typographie(texte); };

// Même chose, avec les passages entre ** en gras
const ecrireAvecGras = (id, texte) => trouver(id).replaceChildren(
  ...texte.split("**").map((morceau, i) => (i % 2 ? creer("strong", {}, morceau) : typographie(morceau))));

// Volumes : l'API donne des barils par jour, toute l'application affiche des milliers
const UNITE = "milliers de barils par jour";
const SEUIL_PRODUCTEUR = 10000;   // barils par jour, la règle de l'onglet Données et méthode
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
      lien.scrollIntoView({ block: "nearest", inline: "center" });   // sur un petit écran, les onglets défilent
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
  const symbole = { "confirmée": "plein", "nuancée": "moitie" }[verdict] || "vide";   // et sa teinte, dans style.css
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

// Une phrase par onglet : combien de pays, et pourquoi ce nombre
function afficherPerimetre(onglet, phrase) {
  trouver(onglet + "-perimetre").replaceChildren(creer("strong", {}, "Pays étudiés :"), " " + typographie(phrase));
}

// ["Tchad", "Ghana", "Niger"] -> "Tchad, Ghana et Niger"
function enumerer(noms) {
  return noms.length < 2 ? noms.join("") : noms.slice(0, -1).join(", ") + " et " + noms[noms.length - 1];
}

// Première année au-dessus du seuil : "Tchad (2003), Ghana (2011), Niger (2012) et Sénégal (2024)"
async function lireEntrees(pays) {
  const codes = pays.filter((p) => p.statut_producteur === "nouveau").map((p) => p.code_iso3);
  const entrees = (await lireApi(`/api/production?pays=${codes}`)).data
    .map((s) => ({ nom: s.nom, annee: s.points.find((p) => p.valeur >= SEUIL_PRODUCTEUR).annee }));
  entrees.sort((a, b) => a.annee - b.annee);
  return enumerer(entrees.map((e) => `${e.nom} (${e.annee})`));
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

  // Le ton suit les trois verdicts, calculés par l'API
  ecrireAvecGras("accueil-reponse", "**Nos données ne permettent pas de l'affirmer.**"
    + " La croissance des producteurs **n'est pas liée de façon significative au prix du Brent**"
    + ` (H1 ${h1.verdict}). Une forte rente **ne va pas avec un développement humain plus élevé**, mais pas non plus`
    + ` avec un niveau nettement plus bas que prévu (H2 ${h2.verdict}). Les producteurs historiques`
    + ` **perdent des parts face aux nouveaux**, qui ne remplacent que ${nombre(h3.depuis_le_sommet.compensation)} %`
    + ` des volumes perdus depuis 2008-2010 (H3 ${h3.verdict}).`);
  afficherPerimetre("accueil", `sur les ${pays.length} pays d'Afrique, ${codes.length} sont des producteurs, car ils`
    + " extraient au moins 10 milliers de barils par jour en 2025.");

  // Une couche par grand producteur, les autres historiques, puis les nouveaux.
  // Une année absente compte comme une production nulle (docs/qualite_donnees.md, partie 6).
  const annees = h3.series.map((s) => s.annee);
  const somme = (series) => annees.map((annee) => series.reduce(
    (total, s) => total + (s.points.find((p) => p.annee === annee)?.valeur ?? 0), 0) / 1000);
  const grands = ["NGA", "DZA", "LBY", "AGO", "EGY"];
  const autresAnciens = production.filter((s) => statut[s.code_iso3] === "historique" && !grands.includes(s.code_iso3));
  const nouveaux = production.filter((s) => statut[s.code_iso3] === "nouveau");
  const couches = [
    ...grands.map((code) => production.find((s) => s.code_iso3 === code))
      .map((s, i) => ({ nom: s.nom, couleur: `var(--strate-${i + 1})`, valeurs: somme([s]) })),
    { nom: "Autres historiques", couleur: "var(--strate-6)", valeurs: somme(autresAnciens) },
    { nom: "Nouveaux", couleur: "var(--nouveaux)", valeurs: somme(nouveaux) },
  ];

  trouver("accueil-graphique").replaceChildren();
  stackedArea(trouver("accueil-graphique"), {
    titre: "La production africaine de pétrole brut, pays par pays",
    sousTitre: `En ${UNITE}. En bleu, les ${codes.length - nouveaux.length} historiques. En orange, les`
      + ` ${nouveaux.length} nouveaux : ${enumerer(nouveaux.map((s) => s.nom))}.`,
    description: "Aires empilées de 2000 à 2025, une couche par grand producteur.",
    source: `EIA, ${codes.length} pays producteurs`, annees, couches, hauteur: 400,
    evenements: EVENEMENTS,
    tableau: {
      colonnes: ["Année", ...couches.map((c) => c.nom)],
      lignes: annees.map((annee, i) => [annee, ...couches.map((c) => nombre(c.valeurs[i]))]),
    },
  });

  // Les trois hypothèses, en une ligne chacune
  const correlation = h1.resultats[h1.decalage_retenu];
  const ecarts = h2.a_revenu_egal.forte_rente;
  const part = h3.comparaison.groupes.historique;
  const derniere = h3.series[h3.series.length - 1];
  const lignes = [
    ["h1", h1, `Corrélation avec le Brent : ${nombre(correlation.producteurs.spearman, 2)} pour les producteurs,`
      + ` ${nombre(correlation.non_producteurs.spearman, 2)} pour les non-producteurs.`],
    ["h2", h2, `À revenu égal, ${ecarts.nb_sous_l_attendu} pays à forte rente sur ${ecarts.n}`
      + " ont un développement humain inférieur à la valeur attendue."],
    ["h3", h3, `La part des historiques passe de ${nombre(part.part_avant, 1)} % en 2000-2002`
      + ` à ${nombre(part.part_apres, 1)} % en moyenne sur 2023-2025, et à ${nombre(derniere.parts.historique, 1)} %`
      + ` pour la seule année ${derniere.annee}.`],
  ];
  trouver("accueil-hypotheses").replaceChildren(...lignes.map(([nom, h, resume]) =>
    creer("li", {}, creerVerdict(h.verdict), creer("h3", {}, h.question), creer("p", {}, resume),
      creer("a", { href: "#" + nom, "aria-label": "Voir l'analyse : " + h.question }, "Voir l'analyse",
        creer("span", { class: "fleche" }, "→")))));

  trouver("accueil-donnees").replaceChildren(
    `Ces résultats reposent sur ${nombre(stats.lignes_collectees.total)} données, collectées par nos scripts`
    + " auprès de cinq sources. ", creer("a", { href: "#donnees" }, "Voir les données et la méthode"));
}


// --- Explorer ------------------------------------------------------------------------------

const PRODUCTION = "production";
const MAX_PAYS = 6;
const [PREMIERE_ANNEE, DERNIERE_ANNEE] = [1990, 2025];

const [CROISSANCE, RENTE] = ["NY.GDP.MKTP.KD.ZG", "NY.GDP.PETR.RT.ZS"];

// Choix affichés à l'ouverture et après "Réinitialiser".
// Un pays garde sa couleur (1 à 6) tant qu'il est affiché.
const choixDeDepart = () => ({
  indicateur: PRODUCTION, debut: 2000, fin: 2025, base100: false,
  masquees: new Set(),   // noms des courbes masquées par un clic dans la légende
  pays: [{ code: "DZA", couleur: 1 }, { code: "NGA", couleur: 2 },
         { code: "AGO", couleur: 3 }, { code: "GHA", couleur: 4 }],
});
let choix = choixDeDepart();
let nomsPays = {};
let limites = {};   // {code de l'indicateur: [première année, dernière année]}
let derniereDemande = 0;

async function remplirExplorer() {
  const [indicateurs, pays] = (await Promise.all([lireApi("/api/indicateurs"), lireApi("/api/pays")]))
    .map((reponse) => reponse.data);
  nomsPays = Object.fromEntries(pays.map((p) => [p.code_iso3, p.nom]));
  limites = Object.fromEntries(indicateurs.map((i) =>
    [i.code, [Math.max(i.debut, PREMIERE_ANNEE), Math.min(i.fin, DERNIERE_ANNEE)]]));
  limites[PRODUCTION] = [PREMIERE_ANNEE, DERNIERE_ANNEE];

  const nbProducteurs = pays.filter((p) => p.statut_producteur !== "non_producteur").length;
  afficherPerimetre("explorer", `les ${pays.length} pays d'Afrique, soit ${nbProducteurs} producteurs (au moins`
    + ` 10 milliers de barils par jour en 2025) et ${pays.length - nbProducteurs} non-producteurs.`);

  // Remplir les listes déroulantes. Les pays sont rangés par groupe.
  const option = (valeur, texte) => creer("option", { value: valeur }, String(texte));
  trouver("choix-indicateur").replaceChildren(option(PRODUCTION, "Production de pétrole brut"),
    ...indicateurs.map((i) => option(i.code, `${i.libelle} (${i.unite})`)));
  trouver("choix-pays").replaceChildren(option("", "Choisir…"),
    ...Object.entries(GROUPES).map(([statut, groupe]) => creer("optgroup", { label: groupe.nom },
      ...pays.filter((p) => p.statut_producteur === statut).map((p) => option(p.code_iso3, p.nom)))));
  for (let annee = PREMIERE_ANNEE; annee <= DERNIERE_ANNEE; annee++) {
    trouver("choix-debut").append(option(annee, annee));
    trouver("choix-fin").append(option(annee, annee));
  }

  trouver("choix-indicateur").addEventListener("change", (e) => {
    choix.indicateur = e.target.value;
    actualiserExplorer();
  });
  trouver("choix-pays").addEventListener("change", (e) => {
    ajouterPays(e.target.value);
    e.target.value = "";
  });
  trouver("choix-debut").addEventListener("change", (e) => {
    choix.debut = Number(e.target.value);
    actualiserExplorer();
  });
  trouver("choix-fin").addEventListener("change", (e) => {
    choix.fin = Number(e.target.value);
    actualiserExplorer();
  });
  trouver("choix-echelle").addEventListener("change", (e) => {
    choix.base100 = e.target.value === "base100";
    actualiserExplorer();
  });
  trouver("reinitialiser").addEventListener("click", () => {
    choix = choixDeDepart();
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

// Met les listes déroulantes en accord avec les choix. Une période vide ou à l'envers est
// impossible : les années sans donnée, et celles qui croiseraient l'autre limite, sont grisées.
function accorderFiltres() {
  const [premiere, derniere] = limites[choix.indicateur];   // la rente, par exemple, s'arrête en 2021
  choix.fin = Math.min(choix.fin, derniere);
  choix.debut = Math.max(premiere, Math.min(choix.debut, choix.fin - 1));
  for (const option of trouver("choix-debut").options) {
    const annee = Number(option.value);
    option.disabled = annee < premiere || annee >= choix.fin;
  }
  for (const option of trouver("choix-fin").options) {
    const annee = Number(option.value);
    option.disabled = annee <= choix.debut || annee > derniere;
  }
  trouver("choix-indicateur").value = choix.indicateur;
  trouver("choix-debut").value = choix.debut;
  trouver("choix-fin").value = choix.fin;

  ecrireTexte("periode-possible", `Données disponibles de ${premiere} à ${derniere}. La première année doit`
    + " précéder la dernière.");

  // La croissance et la rente sont déjà des pourcentages : les mettre en base 100 n'a pas de sens
  const possible = choix.indicateur !== CROISSANCE && choix.indicateur !== RENTE;
  choix.base100 = choix.base100 && possible;
  trouver("choix-echelle").disabled = !possible;
  trouver("choix-echelle").value = choix.base100 ? "base100" : "valeurs";
  trouver("choix-echelle").options[1].textContent = `Base 100 en ${choix.debut}`;
}

// Redessine l'onglet après un changement. L'ancien graphique reste visible, atténué, en attendant.
async function actualiserExplorer() {
  const demande = ++derniereDemande;
  const zone = trouver("explorer-graphique");
  accorderFiltres();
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
      choix.masquees.delete(nomsPays[p.code]);
      actualiserExplorer();
      trouver("choix-pays").focus();   // le bouton disparaît : le clavier reprend ici
    });
    return creer("li", {}, bouton);
  }));
  ecrireTexte("nb-pays", `${choix.pays.length} / ${MAX_PAYS} pays`);
  const complet = choix.pays.length >= MAX_PAYS;
  trouver("choix-pays").disabled = complet;
  trouver("choix-pays").options[0].textContent = complet ? "Six pays au maximum" : "Choisir…";
}

function dessinerSeries(zone, { data, meta }) {
  const estProduction = choix.indicateur === PRODUCTION;
  // Décimales adaptées à la donnée : 0,749 pour un IDH, 1 143 pour une production
  const decimales = { "IDH": 3, [CROISSANCE]: 1, [RENTE]: 1 }[choix.indicateur] || 0;
  const unite = estProduction ? UNITE : meta.unite;

  const series = choix.pays.map((p) => {
    const serie = data.find((s) => s.code_iso3 === p.code);
    return { nom: serie.nom, couleur: `var(--serie-${p.couleur})`,
      points: serie.points.map((point) => {
        const valeur = estProduction ? point.valeur / 1000 : point.valeur;
        return { x: point.annee, y: valeur, texte: nombre(valeur, decimales) };
      }) };
  });
  const vides = series.filter((s) => s.points.length === 0);
  let pleines = series.filter((s) => s.points.length > 0);

  // Base 100 : chaque valeur est divisée par celle de la première année, puis multipliée par 100.
  // C'est impossible si cette première valeur manque ou vaut zéro.
  let sansBase = [];
  if (choix.base100) {
    const depart = (s) => s.points.find((p) => p.x === choix.debut)?.y ?? 0;
    sansBase = pleines.filter((s) => depart(s) <= 0);
    pleines = pleines.filter((s) => depart(s) > 0).map((s) => ({
      ...s, points: s.points.map((p) => {
        const indice = p.y / depart(s) * 100;
        return { x: p.x, y: indice, texte: `${nombre(indice)} (${p.texte})` };
      }),
    }));
  }

  zone.replaceChildren();
  if (pleines.length > 0) {
    const annees = [...new Set(pleines.flatMap((s) => s.points.map((p) => p.x)))].sort();
    if (pleines.every((s) => choix.masquees.has(s.nom))) {
      choix.masquees.clear();   // il reste toujours au moins une courbe visible
    }
    lineChart(zone, {
      niveau: "h2", titre: meta.libelle + (choix.base100 ? `, base 100 en ${choix.debut}` : ""),
      sousTitre: choix.base100
        ? `La valeur de chaque pays en ${choix.debut} vaut 100. La valeur réelle est entre parenthèses`
          + ` dans l'infobulle et le tableau (${unite}).`
        : "Unité : " + unite,
      description: `Courbes pour ${pleines.map((s) => s.nom).join(", ")}.`,
      source: meta.source, series: pleines, hauteur: 380,
      evenements: EVENEMENTS, masquees: choix.masquees,
      reference: choix.base100 ? { valeur: 100, texte: `100 = niveau de ${choix.debut}` } : null,
      // L'axe contient zéro, sauf pour l'IDH, dont les variations seraient invisibles
      inclure: choix.indicateur === "IDH" ? [] : [0],
      tableau: {
        colonnes: ["Année", ...pleines.map((s) => s.nom)],
        lignes: annees.map((annee) => [annee, ...pleines.map((s) => {
          const point = s.points.find((p) => p.x === annee);
          return point ? point.texte : null;
        })]),
      },
    });
  }
  if (vides.length > 0) {
    zone.append(creer("p", {}, `Pas de donnée sur cette période pour : ${vides.map((s) => s.nom).join(", ")}.`));
  }
  if (sansBase.length > 0) {
    zone.append(creer("p", {}, `Base 100 impossible pour : ${sansBase.map((s) => s.nom).join(", ")}`
      + ` (valeur absente ou nulle en ${choix.debut}). Choisissez une autre année de départ.`));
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
    description: "Courbe du prix mensuel.", source: meta.source, hauteur: 320, ecart: 1 / 12,
    evenements: EVENEMENTS.map((e) => ({ ...e, x: e.mois })),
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
  const [h1, pays] = (await Promise.all([lireApi("/api/hypotheses/h1"), lireApi("/api/pays")]))
    .map((reponse) => reponse.data);
  const retenu = h1.resultats[h1.decalage_retenu];
  const nbProducteurs = h1.echantillon.producteurs.length;
  const groupes = [
    { nom: "Producteurs", champ: "croissance_producteurs", couleur: "var(--historiques)", taille: nbProducteurs,
      test: retenu.producteurs, droite: retenu.regression },
    { nom: "Non-producteurs", champ: "croissance_non_producteurs", couleur: "var(--non-producteurs)",
      taille: h1.echantillon.non_producteurs.length,
      test: retenu.non_producteurs, droite: retenu.regression_non_producteurs },
  ];

  const { producteurs, non_producteurs: temoins } = h1.echantillon;   // listes de codes ISO3
  const nbTousProducteurs = pays.filter((p) => p.statut_producteur !== "non_producteur").length;
  const ecartes = pays.filter((p) => !producteurs.includes(p.code_iso3) && !temoins.includes(p.code_iso3));
  afficherPerimetre("h1", `${producteurs.length} des ${nbTousProducteurs} producteurs et ${temoins.length} des`
    + ` ${pays.length - nbTousProducteurs} non-producteurs, car il faut au moins 20 années de données, ce qui écarte`
    + ` ${ecartes.length} pays (${enumerer(ecartes.map((p) => p.nom))}).`);

  const [avecPetrole, sansPetrole] = groupes.map((g) => g.test);
  afficherVerdict("h1-verdict", h1.verdict, `Sur ${avecPetrole.n} ans, la corrélation entre la variation du Brent et la`
    + ` croissance moyenne des producteurs est de ${ecrireTest(avecPetrole)} : elle n'est pas significative.`
    + ` Chez les non-producteurs, elle est de ${ecrireTest(sansPetrole)}. Le lien n'est donc pas plus fort`
    + " dans les pays qui produisent du pétrole.");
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
      source: "EIA et Banque mondiale, " + CALCULS, hauteur: 300, signe: true, inclure: echelleCommune,
      evenements: EVENEMENTS,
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
    source: "EIA et Banque mondiale, " + CALCULS, series, nomsDecales: true,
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
  // Tests multiples : avec la correction de Bonferroni, le seuil de 5 % est divisé par le nombre de tests
  const seuilCorrige = 0.05 / nbProducteurs;
  const isoles = retenu.pays.filter((p) => p.spearman > 0 && p.p_spearman < 0.05);
  const resistants = isoles.filter((p) => p.p_spearman < seuilCorrige);
  ecrireTexte("h1-hasard", `Pris seuls, ${isoles.length} pays dépassent le seuil : ${enumerer(isoles.map((p) => p.nom))}.`
    + ` C'est probablement dû au hasard. Nous faisons ${nbProducteurs} tests, et plus on en fait, plus on risque de`
    + ` trouver un faux lien. Avec un seuil corrigé (0,05 divisé par ${nbProducteurs}, soit ${nombre(seuilCorrige, 4)}),`
    + (resistants.length === 0 ? " aucun lien n'est significatif." : ` il en reste ${resistants.length}.`));
  trouver("h1-pays").replaceChildren();
  barChart(trouver("h1-pays"), {
    titre: "Pris un par un, aucun producteur n'a de lien sûr avec le Brent",
    sousTitre: "Corrélation de Spearman entre la croissance du pays et la variation du Brent",
    description: "Barres classées de la plus forte corrélation à la plus faible.", source: SOURCE_CALCULS,
    decimales: 2, nomValeur: "de corrélation",
    repere: { valeur: seuil, texte: "Seuil pour un seul test : " + nombre(seuil, 2) },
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
  const [h2, pays] = (await Promise.all([lireApi("/api/hypotheses/h2"), lireApi("/api/pays")]))
    .map((reponse) => reponse.data);
  const parEcart = h2.pays.filter((p) => p.ecart_idh !== null).sort((a, b) => b.ecart_idh - a.ecart_idh);
  const dessus = parEcart.filter((p) => p.forte_rente && p.ecart_idh >= 0);
  const dessous = parEcart.filter((p) => p.forte_rente && p.ecart_idh < 0).reverse();
  const noms = (liste) => liste.map((p) => p.nom).join(", ");
  const forteRente = { nom: `Forte rente (${h2.a_revenu_egal.seuil_forte_rente} % du PIB ou plus)`, couleur: "var(--forte-rente)" };
  const autres = { nom: "Autres pays", couleur: "var(--non-producteurs)" };

  const tousProducteurs = h2.pays.filter((p) => p.statut !== "non_producteur");
  const producteurs = parEcart.filter((p) => p.statut !== "non_producteur");   // à revenu égal
  const absents = pays.filter((p) => !h2.pays.some((present) => present.code_iso3 === p.code_iso3));
  const sansPib = tousProducteurs.filter((p) => p.ecart_idh === null);
  afficherPerimetre("h2", `${h2.pays.length} des ${pays.length} pays, car l'IDH de 2021 manque pour un pays`
    + ` (${enumerer(absents.map((p) => p.nom))}) ; et, à revenu égal, ${producteurs.length} des ${tousProducteurs.length}`
    + ` producteurs, car le PIB par habitant manque pour un autre (${enumerer(sansPib.map((p) => p.nom))}).`);
  afficherVerdict("h2-verdict", h2.verdict, h2.conclusion);
  afficherDuel("h2-duel", [
    { couleur: forteRente.couleur, chiffre: `${dessous.length} sur ${h2.a_revenu_egal.forte_rente.n}`,
      qui: "Pays à forte rente sous l'IDH attendu", detail: noms(dessous) },
    { couleur: forteRente.couleur, chiffre: `${dessus.length} sur ${h2.a_revenu_egal.forte_rente.n}`,
      qui: "Pays à forte rente au-dessus", detail: noms(dessus) },
  ]);

  ecrireTexte("h2-retenir", "Le pétrole ne garantit pas un bon développement humain, mais il ne l'empêche pas non plus."
    + ` À revenu égal, ${dessous.length} pays à forte rente sur ${h2.a_revenu_egal.forte_rente.n} ont un IDH plus bas que`
    + ` prévu, et ${dessus.length} un IDH plus haut.`);

  // Seuls les pays à forte rente ont leur nom écrit. Les autres sont trop serrés près de 0 % :
  // leur nom s'affiche au survol.
  const sansForteRente = h2.pays.filter((p) => !p.forte_rente);
  const presDeZero = h2.pays.filter((p) => p.rente_moyenne < 1);
  const versPoint = (p) => ({ x: p.rente_moyenne, y: p.idh, nom: p.nom, etiquette: p.forte_rente });
  trouver("h2-nuage").replaceChildren();
  scatterChart(trouver("h2-nuage"), {
    titre: "Beaucoup de pétrole ne garantit pas un IDH élevé",
    sousTitre: `Chaque point est un pays africain (${h2.pays.length} pays). ${presDeZero.length} d'entre eux ont une`
      + " rente inférieure à 1 % : passez la souris sur un point pour lire son nom.",
    description: "Rente pétrolière moyenne et indice de développement humain en 2021.",
    source: "Banque mondiale (rente), PNUD (IDH)", hauteur: 480,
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

  trouver("h2-ecarts").replaceChildren();
  barChart(trouver("h2-ecarts"), {
    titre: "Les pays à forte rente sont des deux côtés",
    sousTitre: `Écart entre l'IDH réel et l'IDH attendu en 2021, pour ${producteurs.length} producteurs`,
    description: "Barres classées du meilleur écart au plus mauvais.", source: SOURCE_CALCULS,
    decimales: 3, signe: true, nomValeur: "d'écart", cotes: ["Sous l'IDH attendu", "Au-dessus"],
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
    "Le Soudan du Sud a une forte rente, mais son PIB par habitant en parité de pouvoir d'achat n'est pas publié : il manque à la comparaison à revenu égal."]);
}


// --- H3 : anciens et nouveaux producteurs --------------------------------------------------------------

async function remplirH3() {
  const [h3, pays] = (await Promise.all([lireApi("/api/hypotheses/h3"), lireApi("/api/pays")]))
    .map((reponse) => reponse.data);
  const derniere = h3.series[h3.series.length - 1];
  const { comparaison, depuis_le_sommet: sommet } = h3;
  const [depuisDebut, fin] = comparaison.periodes.map((p) => p.join("-"));
  const depuisSommet = sommet.periodes[0].join("-");
  const source = "EIA, " + CALCULS;
  const legende = [GROUPES.historique, GROUPES.nouveau];
  const part = comparaison.groupes.historique;

  const nbTousProducteurs = pays.filter((p) => p.statut_producteur !== "non_producteur").length;

  afficherVerdict("h3-verdict", h3.verdict,
    `La part des historiques passe de ${nombre(part.part_avant, 1)} % en ${depuisDebut} à ${nombre(part.part_apres, 1)} %`
    + ` en moyenne sur ${fin}. Pour la seule année ${derniere.annee}, elle est de ${nombre(derniere.parts.historique, 1)} %.`
    + " Cette baisse vient surtout de la hausse des nouveaux.");
  afficherPerimetre("h3", `les ${nbTousProducteurs} producteurs, sur ${h3.pays.length} lignes dans le graphique par pays,`
    + " car le Soudan et le Soudan du Sud y sont réunis.");
  afficherDuel("h3-duel", ["historique", "nouveau"].map((statut) => {
    const g = comparaison.groupes[statut];
    return {
      couleur: GROUPES[statut].couleur, qui: GROUPES[statut].nom,
      chiffre: `${nombre(g.part_avant, 1)} % → ${nombre(g.part_apres, 1)} %`,
      detail: `de la production africaine, de ${depuisDebut} à ${fin} (${nombre(derniere.parts[statut], 1)} %`
        + ` en ${derniere.annee})`,
    };
  }));
  const [perte, gain] = ["historique", "nouveau"].map((statut) => Math.abs(sommet.groupes[statut].variation_volume));
  ecrireTexte("h3-compensation", "Les nouveaux prennent des parts, mais ils ne remplacent pas le pétrole perdu."
    + ` Entre ${depuisSommet}, le sommet de la production, et ${fin}, les historiques ont perdu ${milliers(perte)} ${UNITE}.`
    + ` Les nouveaux en ont gagné ${milliers(gain)}, soit ${nombre(sommet.compensation)} % des volumes perdus.`);
  ecrireTexte("h3-entrees", "Année où chaque nouveau producteur a dépassé 10 milliers de barils par jour pour la"
    + ` première fois : ${await lireEntrees(pays)}.`);

  const couche = (statut, nom) => ({ nom, couleur: GROUPES[statut].couleur, valeurs: h3.series.map((s) => s.volumes[statut] / 1000) });
  trouver("h3-aires").replaceChildren();
  stackedArea(trouver("h3-aires"), {
    titre: "La production recule depuis 2010",
    sousTitre: "En " + UNITE,
    description: "Aires empilées de 2000 à 2025 : producteurs historiques, puis nouveaux producteurs.",
    source, annees: h3.series.map((s) => s.annee), hauteur: 320, evenements: EVENEMENTS,
    couches: [couche("historique", "Historiques"), couche("nouveau", "Nouveaux")],
    tableau: {
      colonnes: ["Année", `Historiques (${UNITE})`, "Nouveaux", "Très petits",
        "Part des historiques (%)", "Part des nouveaux (%)"],
      lignes: h3.series.map((s) => [s.annee, milliers(s.volumes.historique), milliers(s.volumes.nouveau),
        nombre(s.volumes.non_producteur / 1000, 1), nombre(s.parts.historique, 1), nombre(s.parts.nouveau, 1)]),
    },
  });

  trouver("h3-part").replaceChildren();
  lineChart(trouver("h3-part"), {
    titre: "La part des nouveaux progresse",
    sousTitre: "En % de la production africaine",
    description: "Courbe de la part des nouveaux producteurs, de 2000 à 2025.", source, decimales: 1, hauteur: 320, evenements: EVENEMENTS,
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
    sousTitre: `En ${UNITE}, jusqu'à ${fin}`,
    description: "Quatre barres, selon le groupe et la période de départ.", source,
    signe: true, nomValeur: "de variation", groupes: legende, barres: volumes, cotes: ["Pertes", "Gains"],
    tableau: { colonnes: ["Groupe", `Variation (${UNITE})`],
      lignes: volumes.map((b) => [b.nom, nombreSigne(b.valeur)]) },
  });

  // En points : un signe moins fait baisser la part des historiques, un signe plus la fait monter
  const points = (valeur) => nombreSigne(valeur, 1) + " points";
  const effet = (nom, champ) => [nom, points(comparaison[champ]), points(sommet[champ])];
  afficherTableau("h3-effets", ["Ce qui change la part des historiques", "Depuis " + depuisDebut, "Depuis " + depuisSommet], [
    effet("Les nouveaux produisent plus", "effet_des_nouveaux"),
    effet("Les historiques produisent moins", "effet_des_historiques"),
    effet("Les très petits producteurs produisent moins", "effet_des_non_producteurs"),
    effet("Total", "variation_part_historiques"),
  ]);
  trouver("h3-effets").querySelector("tbody tr:last-child").classList.add("total");

  const historiques = h3.pays.filter((p) => p.statut === "historique");   // triés du plus fort recul à la plus forte hausse
  trouver("h3-pays").replaceChildren();
  barChart(trouver("h3-pays"), {
    titre: `Chez les historiques, plus fort recul : ${historiques[0].nom}, plus forte hausse : ${historiques[historiques.length - 1].nom}`,
    sousTitre: `Variation de la production entre ${depuisDebut} et ${fin}, en ${UNITE}`,
    description: "Barres classées de la plus forte baisse à la plus forte hausse.", source,
    signe: true, nomValeur: "de variation", groupes: legende, cotes: ["Pertes", "Gains"],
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

// Petites étiquettes, une par pays
const etiquettes = (pays) => creer("ul", { class: "etiquettes" }, ...pays.map((p) => creer("li", {}, p.nom)));

async function remplirDonnees() {
  const [stats, pays, journal, h1, h2, h3] = (await Promise.all([
    lireApi("/api/stats"), lireApi("/api/pays"), lireApi("/api/collecte/journal"),
    lireApi("/api/hypotheses/h1"), lireApi("/api/hypotheses/h2"), lireApi("/api/hypotheses/h3"),
  ])).map((reponse) => reponse.data);
  const ecrireDate = (iso) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })
    .replace(" ", "\u00a0");   // date et heure restent sur la même ligne

  ecrireTexte("donnees-total", `${nombre(stats.lignes_collectees.total)} données collectées auprès de cinq sources.`
    + (stats.derniere_collecte ? ` Dernière collecte : ${ecrireDate(stats.derniere_collecte)}.` : ""));

  // Le classement. La longue liste des non-producteurs est repliée.
  const groupe = (statut) => pays.filter((p) => p.statut_producteur === statut);
  const [historiques, nouveaux, autres] = ["historique", "nouveau", "non_producteur"].map(groupe);
  const opep = pays.filter((p) => p.membre_opep);
  const nbProducteurs = historiques.length + nouveaux.length;
  afficherPerimetre("donnees", `les ${pays.length} pays d'Afrique, soit ${nbProducteurs} producteurs (${historiques.length}`
    + ` historiques et ${nouveaux.length} nouveaux) et ${autres.length} non-producteurs, selon la règle donnée plus bas.`);
  ecrireTexte("donnees-entrees", `Année où chaque nouveau producteur a franchi le seuil : ${await lireEntrees(pays)}.`);
  trouver("donnees-pays").replaceChildren(creerTableau(["Groupe", "Nombre", "Pays"], [
    [GROUPES.historique.nom, historiques.length, etiquettes(historiques)],
    [GROUPES.nouveau.nom, nouveaux.length, etiquettes(nouveaux)],
    [GROUPES.non_producteur.nom, autres.length,
      creer("details", {}, creer("summary", {}, `Voir les ${autres.length} pays`), etiquettes(autres))],
    ["Membres actuels de l'OPEP", opep.length, etiquettes(opep)],
  ]));

  // Pourquoi le nombre de pays change d'un onglet à l'autre
  const producteursH2 = h2.pays.filter((p) => p.statut !== "non_producteur");
  const avecPib = (liste) => liste.filter((p) => p.ecart_idh !== null).length;
  const phrases = (...liste) => creer("div", {}, ...liste.map((phrase) => creer("p", {}, phrase)));   // une par ligne
  trouver("donnees-effectifs").replaceChildren(creerTableau(["Onglet", "Pays étudiés", "Pourquoi"], [
    ["Accueil", `${nbProducteurs} producteurs`, "Tous les producteurs."],
    ["Explorer", `${pays.length} pays`, "Tous les pays d'Afrique."],
    ["H1", `${h1.echantillon.producteurs.length} producteurs et ${h1.echantillon.non_producteurs.length} non-producteurs`,
      phrases("Il faut 20 années de croissance connue.", "Un producteur doit aussi avoir 20 années au-dessus du seuil.",
        `Ce ne sont pas les ${historiques.length} historiques : le Tchad en fait partie, le Soudan du Sud non.`)],
    ["H2", `${h2.pays.length} pays, dont ${producteursH2.length} producteurs`,
      phrases("L'IDH de la Somalie n'est publié que depuis 2022.",
        `À revenu égal, il reste ${avecPib(h2.pays)} pays, dont ${avecPib(producteursH2)} producteurs.`,
        "Le PIB par habitant manque pour le Soudan du Sud et l'Érythrée.")],
    ["H3", `${nbProducteurs} producteurs`, phrases("Tous les producteurs.",
      `Le graphique par pays a ${h3.pays.length} lignes, car les deux Soudans sont réunis.`)],
  ]));

  // Journal : le résultat en badge. Un message long tient sur une ligne, que l'on peut déplier.
  const badge = (texte, classe) => creer("span", { class: "badge " + classe }, texte);
  const resultats = {
    succes: () => badge("✓ Réussi", "reussi"), erreur: () => badge("✕ Échec", "echec"), en_cours: () => badge("En cours", ""),
  };
  const message = (texte) => (texte === null || texte.length <= 60 ? texte
    : creer("details", { class: "message" }, creer("summary", {}, texte)));
  trouver("donnees-journal").replaceChildren(creerTableau(["Script", "Fin", "Résultat", "Lignes", "Message"],
    journal.slice(0, 10).map((j) => [j.script, j.fin && ecrireDate(j.fin), resultats[j.statut](),
      nombre(j.lignes_inserees), message(j.message)])));
}


// --- Démarrage -------------------------------------------------------------------------------------------------

afficherOnglet(false);
