/*
 * main.js : navigation entre les onglets et remplissage des pages.
 * Toutes les données viennent de l'API (api.js), tous les graphiques de graphiques_svg.js.
 */

const trouver = (id) => document.getElementById(id);

// Une couleur désigne toujours la même chose (définies dans style.css)
const PRIX = "var(--or)";          // le prix du pétrole
const ALGERIE = "var(--vert)";     // l'indicateur algérien étudié
const PETROLE = "var(--brut)";     // le pétrole lui-même : production, exportations
const SECOND = "var(--violet)";    // un deuxième indicateur

// Codes des indicateurs dans la base
const CODE = {
  prix: "PRIX_PETROLE", croissance: "NY.GDP.MKTP.KD.ZG", reserves: "FI.RES.XGLD.CD",
  solde: "SOLDE_COURANT_FMI", dinar: "PA.NUS.FCRF", agriculture: "NV.AGR.TOTL.ZS", population: "SP.POP.TOTL",
};
const SOURCE_PRIX = "Energy Institute, par Our World in Data";
const SOURCES = {
  [CODE.croissance]: "Banque mondiale", [CODE.reserves]: "Banque mondiale",
  [CODE.solde]: "FMI", [CODE.dinar]: "Banque mondiale",
};

// Les grands nombres sont affichés en milliards ou en millions
const AFFICHAGE = {
  "FI.RES.XGLD.CD": { diviseur: 1e9, unite: "milliards de dollars", decimales: 1 },
  "SP.POP.TOTL": { diviseur: 1e6, unite: "millions d'habitants", decimales: 1 },
  "NY.GDP.PCAP.KD": { decimales: 0 },
  "IDH": { decimales: 3 },
};

// Noms courts des événements, pour les écrire au-dessus des courbes
const NOMS_COURTS = {
  1969: "OPEP", 1971: "Nationalisation", 1973: "1er choc", 1979: "2e choc", 1986: "Contre-choc",
  1994: "Dévaluation", 2008: "Record", 2014: "Chute du prix", 2020: "Covid-19", 2022: "Ukraine",
};

const majuscule = (texte) => texte[0].toUpperCase() + texte.slice(1);
const ecrireTexte = (id, texte) => { trouver(id).textContent = typographie(texte); };

// Un texte dont les passages entre ** sont en gras
const ecrireAvecGras = (id, texte) => trouver(id).replaceChildren(
  ...texte.split("**").map((morceau, i) => (i % 2 ? creer("strong", {}, morceau) : typographie(morceau))));

// Résultats de tests : "p = 0,054", puis "+0,38 (p = 0,054)"
const ecrireP = (p) => (p < 0.001 ? "p < 0,001" : "p = " + nombre(p, 3));
const ecrireTest = (c) => `${nombreSigne(c.spearman, 2)} (${ecrireP(c.p_spearman)})`;

// {annee, valeur} -> {x, y}, la forme attendue par les graphiques
const enXY = (points, champ = "valeur") => points.map((p) => ({ x: p.annee, y: p[champ] }));

// "January 2026" (Wikipédia en anglais) -> "janvier 2026"
const MOIS = { January: "janvier", February: "février", March: "mars", April: "avril", May: "mai", June: "juin", July: "juillet",
  August: "août", September: "septembre", October: "octobre", November: "novembre", December: "décembre" };
const enFrancais = (periode) => periode.replace(/^[A-Z][a-z]+/, (mois) => MOIS[mois] || mois);

// Les événements de la base, prêts pour les graphiques
async function lireEvenements() {
  return (await lireApi("/api/evenements")).data.map((e) =>
    ({ x: e.annee, nom: e.titre, court: NOMS_COURTS[e.annee], choc: e.choc, description: e.description }));
}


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
  h4: remplirH4,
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
  document.title = (nom === "accueil" ? "" : titre.textContent.replaceAll("\u2060", "") + " | ") + "Observatoire du pétrole en Algérie";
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


// --- Éléments communs à plusieurs pages ------------------------------------------

// Le mot du verdict, avec un rond plein, à moitié plein ou vide
function creerVerdict(verdict) {
  const symbole = { "confirmée": "plein", "nuancée": "moitie" }[verdict] || "vide";
  return creer("span", { class: "verdict " + symbole }, majuscule(verdict));
}

function afficherVerdict(nom, resultat) {
  trouver(nom + "-verdict").replaceChildren(creerVerdict(resultat.verdict),
    creer("p", { class: "chapeau" }, resultat.conclusion));
  trouver(nom + "-limites").replaceChildren(...resultat.limites.map((l) => creer("li", {}, l)));
}

function afficherTableau(id, colonnes, lignes) {
  const tableau = creerTableau(colonnes, lignes);
  tableau.classList.add("chiffres");
  trouver(id).replaceChildren(tableau);
}

// Vide une zone, puis y dessine un graphique
function dessinerDans(id, fonction, options) {
  trouver(id).replaceChildren();
  return fonction(trouver(id), options);
}

/*
 * Barres horizontales découpées en morceaux, pour la preuve en tête d'une hypothèse.
 * lignes : [{nom, morceaux: [{valeur, couleur, texte}]}], max : valeur d'une barre pleine
 */
function creerBarres(titre, lignes, max) {
  return creer("figure", { class: "barres" }, creer("figcaption", {}, titre), ...lignes.map((ligne) => {
    const barre = creer("div", { class: "barre-parts" }, ...ligne.morceaux.map((m) => {
      const aCote = ligne.morceaux.length === 1 && m.valeur / max < 0.2;   // trop étroit pour son texte
      const morceau = creer("span", {}, aCote ? creer("em", {}, m.texte) : m.texte);
      morceau.style.width = `${m.valeur / max * 100}%`;
      morceau.style.background = m.couleur;
      return morceau;
    }));
    return creer("div", { class: "ligne-parts" }, creer("p", {}, ligne.nom), barre);
  }));
}

// Boutons radio côte à côte : [{valeur, nom, note}]. auChoix(valeur) est appelé au départ et à chaque clic.
function creerOnglets(id, choix, auChoix) {
  const groupe = trouver(id);
  choix.forEach((c, i) => {
    const bouton = creer("input", { type: "radio", name: id, value: c.valeur });
    bouton.checked = i === 0;
    bouton.addEventListener("change", () => auChoix(c.valeur));
    groupe.append(creer("label", {}, bouton, creer("span", {}, c.nom, ...(c.note ? [creer("small", {}, c.note)] : []))));
  });
  auChoix(choix[0].valeur);
}

// 100 barils dessinés en SVG, dont nb en noir : un dollar d'exportation par baril
function creerBarils(nb) {
  const [colonnes, l, h] = [20, 26, 34];
  const figure = creer("figure", { class: "barils" });
  const svg = tracer(figure, "svg", { viewBox: `0 0 ${colonnes * l} ${100 / colonnes * h}`, role: "img",
    "aria-label": `${nb} barils noirs sur 100` });
  for (let i = 0; i < 100; i++) {
    const baril = tracer(svg, "g", { class: i < nb ? "baril" : "baril autre",
      transform: `translate(${(i % colonnes) * l + 3} ${Math.floor(i / colonnes) * h + 4})` });
    tracer(baril, "rect", { width: 20, height: 26, rx: 3 });
    for (const y of [8.5, 17.5]) {   // les deux cerclages
      tracer(baril, "line", { x1: 0, x2: 20, y1: y, y2: y });
    }
  }
  return figure;
}


// --- Accueil ---------------------------------------------------------------------------

async function remplirAccueil() {
  const [h1, h2, h3, h4, stats, series] = (await Promise.all([
    ...["h1", "h2", "h3", "h4"].map((h) => lireApi("/api/hypotheses/" + h)), lireApi("/api/stats"),
    lireApi(`/api/series?indicateurs=${[CODE.prix, CODE.solde, CODE.reserves, CODE.croissance, CODE.dinar]}&debut=1970`),
  ])).map((reponse) => reponse.data);
  const evenements = await lireEvenements();
  const points = Object.fromEntries(series.map((s) => [s.code, enXY(s.points)]));
  const carburants = h2.derniere_valeur;

  ecrireAvecGras("accueil-reponse", "**Pour ses comptes avec l'étranger, oui.** Le solde courant et les réserves de change"
    + ` suivent le baril, et ${nombre(carburants.carburants)} % des exportations sont des carburants. **Pour sa croissance,`
    + " nos données ne le montrent pas.** Pour le niveau de vie, tout dépend du choc.");

  // La nappe de pétrole et ses quatre cadrans. "suit" vient du test de H1, calculé par l'API.
  const suit = Object.fromEntries(h1.indicateurs.map((i) => [i.code, i.suit_le_baril]));
  const cadran = (code, nom, ecrire, diviseur = 1) => ({
    nom, suit: suit[code], points: points[code].map((p) => ({ x: p.x, y: p.y / diviseur })), ecrire });
  const unite = (texte) => creer("small", {}, " " + texte);
  creerNappe({
    prix: Object.fromEntries(points[CODE.prix].map((p) => [p.x, p.y])),
    evenements,
    cadrans: [
      cadran(CODE.solde, "Solde courant", (v) => [nombreSigne(v, 1), unite("% du PIB")]),
      cadran(CODE.reserves, "Réserves de change", (v) => [nombre(v, v < 10 ? 1 : 0), unite("milliards de dollars")], 1e9),
      cadran(CODE.croissance, "Croissance du PIB", (v) => [nombreSigne(v, 1), unite("%")]),
      cadran(CODE.dinar, "Un dollar vaut", (v) => [nombre(v, v < 10 ? 1 : 0), unite("dinars")]),
    ],
  });

  // Les quatre hypothèses : la question, la réponse et la courbe qui la résume
  const bout = (p, ecrire) => ({ annee: p.x, texte: ecrire(p.y) });
  const parts = enXY(h4.petrole.serie, "part_exportable");
  const lignes = [
    ["h1", h1, `${h1.nb_indicateurs_qui_suivent} indicateurs sur 4 suivent le baril : les réserves de change et le solde courant.`
      + " Pas de lien démontré avec la croissance ni avec le dinar.",
      "Solde courant", points[CODE.solde], (v) => nombreSigne(v, 1) + " %"],
    ["h2", h2, `Les carburants dominent toujours les exportations, et l'industrie recule : ${nombre(h2.sommet_industrie.valeur, 1)} %`
      + ` du PIB à son sommet de ${h2.sommet_industrie.annee}, ${nombre(h2.series.industrie.at(-1).valeur, 1)} % en ${h2.series.industrie.at(-1).annee}.`,
      "Industrie dans le PIB", enXY(h2.series.industrie), (v) => nombre(v, 1) + " %"],
    ["h3", h3, `Le PIB par habitant est resté ${h3.chocs[0].recul.annees} ans sous son niveau d'avant 1986 et`
      + ` ${h3.chocs[2].recul.annees} ans sous celui d'avant 2020. Après 2014, il n'est pas passé dessous.`,
      "PIB par habitant", enXY(h3.series.pib_par_habitant.filter((p) => p.annee >= 1980)), (v) => nombre(v) + " $"],
    ["h4", h4, `La production a perdu ${nombre((1 - h4.petrole.serie.at(-1).production / h4.sommet_production.valeur) * 100)} %`
      + ` depuis ${h4.sommet_production.annee}, et la consommation du pays monte toujours.`,
      "Part du pétrole qui reste à vendre", parts, (v) => nombre(v) + " %"],
  ];
  trouver("accueil-hypotheses").replaceChildren(...lignes.map(([nom, h, resume, titre, serie, ecrire]) => {
    const mini = creer("div", { class: "apercu" }, creer("p", {}, titre));
    miniCourbe(mini, { points: serie, couleur: ALGERIE, largeur: 300, hauteur: 60, zero: nom === "h1" });
    const [debut, fin] = [bout(serie[0], ecrire), bout(serie.at(-1), ecrire)];
    mini.append(creer("p", { class: "bouts" }, creer("span", {}, `${debut.annee} : ${debut.texte}`), creer("span", {}, `${fin.annee} : ${fin.texte}`)));
    return creer("li", {}, creerVerdict(h.verdict),
      creer("div", {}, creer("h3", {}, creer("a", { href: "#" + nom }, h.question)), creer("p", {}, resume)), mini);
  }));

  // Ce que pèse le pétrole
  const barils = creerBarils(Math.round(carburants.carburants));
  barils.append(creer("figcaption", {}, `Sur 100 dollars exportés en ${carburants.annee}, `,
    creer("strong", {}, `${nombre(carburants.carburants)} viennent des carburants`), "."));
  trouver("accueil-barils").replaceChildren(barils);
  const { indicateurs, energie, wikipedia } = stats;
  const [rentePetrole, renteGaz] = [indicateurs["NY.GDP.PETR.RT.ZS"], indicateurs["NY.GDP.NGAS.RT.ZS"]];
  const chiffres = [
    [`${nombre(rentePetrole.valeur + renteGaz.valeur, 1)} %`, `du PIB : la rente du pétrole (${nombre(rentePetrole.valeur, 1)} %) et du gaz`
      + ` (${nombre(renteGaz.valeur, 1)} %) en ${rentePetrole.annee}, dernière année connue`],
    [nombre(energie.petrole_production.valeur), `milliers de barils produits par jour en ${energie.petrole_production.annee},`
      + ` dont ${nombre(energie.petrole_consommation.valeur)} consommés sur place`],
    [nombre(energie.gaz_production.valeur), `milliards de m³ de gaz produits en ${energie.gaz_production.annee},`
      + ` dont ${nombre(energie.gaz_exportations.valeur)} exportés`],
    [nombre(wikipedia.gisement_hassi_messaoud.valeur), "milliers de barils par jour à Hassi Messaoud, et"
      + ` ${nombre(wikipedia.gisement_hassi_rmel.valeur)} à Hassi R'Mel, d'après Wikipédia`],
  ];
  trouver("accueil-chiffres").replaceChildren(...chiffres.map(([valeur, texte]) =>
    creer("div", {}, creer("dt", {}, valeur), creer("dd", {}, texte))));

  // Rangs mondiaux : un trait par pays, celui de l'Algérie en vert
  const rangs = [["production_petrole", "Production de pétrole"], ["reserves_petrole", "Réserves de pétrole"],
    ["production_gaz", "Production de gaz"], ["reserves_gaz", "Réserves de gaz"]];
  trouver("accueil-rangs").replaceChildren(...rangs.map(([cle, nom]) => {
    const { rang, nb_pays, periode } = wikipedia[cle];
    const bloc = creer("div", {}, creer("p", { class: "rang" }, String(rang), creer("sup", {}, "e")),
      creer("p", { class: "quoi" }, creer("strong", {}, nom), ` sur ${nb_pays} pays` + (periode ? `, ${enFrancais(periode)}` : "")));
    const svg = tracer(bloc, "svg", { viewBox: `0 0 ${nb_pays * 5} 34`, preserveAspectRatio: "none", "aria-hidden": "true" });
    for (let i = 1; i <= nb_pays; i++) {
      tracer(svg, "rect", { class: i === rang ? "ici" : "", x: (i - 1) * 5 + 1, y: i === rang ? 0 : 12, width: i === rang ? 4 : 2, height: i === rang ? 34 : 22 });
    }
    return bloc;
  }));
  ecrireTexte("accueil-source-rangs", "Source : classements de Wikipédia, rang calculé par nos scripts.");
  trouver("accueil-donnees").replaceChildren(
    typographie(`Ces résultats reposent sur ${nombre(stats.lignes_collectees.total)} données, collectées par nos scripts auprès de huit sources. `),
    creer("a", { href: "#donnees" }, "Voir les données et la méthode"));
}


// --- Explorer ------------------------------------------------------------------------------

// Les séries d'énergie viennent d'une autre route de l'API : on leur donne un code "energie:..."
const SERIES_ENERGIE = [
  ["energie:petrole:production", "Production de pétrole"], ["energie:petrole:consommation", "Consommation de pétrole"],
  ["energie:gaz:production", "Production de gaz"], ["energie:gaz:consommation", "Consommation de gaz"],
  ["energie:gaz:exportations", "Exportations de gaz"],
];
const [EXPLORER_DEBUT, EXPLORER_FIN] = [1960, 2025];

// Série prête à tracer : {nom, unite, source, decimales, points}
async function lireSerie(code) {
  if (code.startsWith("energie:")) {
    const [, produit, flux] = code.split(":");
    const { data, meta } = await lireApi(`/api/energie?produit=${produit}&flux=${flux}`);
    return { nom: SERIES_ENERGIE.find(([c]) => c === code)[1], unite: meta.unite.replace("m3", "m³"), source: "EIA",
      decimales: produit === "gaz" ? 1 : 0, points: enXY(data) };
  }
  const [serie] = (await lireApi("/api/series?indicateurs=" + code)).data;
  const { diviseur = 1, unite = serie.unite, decimales = 1 } = AFFICHAGE[code] || {};
  return { nom: serie.libelle, unite, source: serie.source, decimales, points: enXY(serie.points).map((p) => ({ x: p.x, y: p.y / diviseur })) };
}

async function remplirExplorer() {
  const indicateurs = (await lireApi("/api/indicateurs")).data.filter((i) => i.code !== CODE.prix);
  const evenements = await lireEvenements();
  const champs = Object.fromEntries(["1", "2", "debut", "fin", "prix", "evenements"].map((nom) => [nom, trouver("choix-" + nom)]));

  const option = (valeur, texte) => creer("option", { value: valeur }, String(texte));
  const liste = () => [creer("optgroup", { label: "Économie et société" }, ...indicateurs.map((i) => option(i.code, i.libelle))),
    creer("optgroup", { label: "Énergie" }, ...SERIES_ENERGIE.map(([code, nom]) => option(code, nom)))];
  champs[1].replaceChildren(...liste());
  champs[2].replaceChildren(option("", "Rien"), ...liste());
  for (let annee = EXPLORER_DEBUT; annee <= EXPLORER_FIN; annee++) {
    champs.debut.append(option(annee, annee));
    champs.fin.append(option(annee, annee));
  }

  function choixDeDepart() {
    champs[1].value = CODE.solde;
    champs[2].value = "";
    champs.debut.value = 1970;
    champs.fin.value = EXPLORER_FIN;
    champs.prix.checked = champs.evenements.checked = true;
  }

  let numero = 0;   // si deux demandes se croisent, on ne garde que la dernière
  async function actualiser() {
    const demande = ++numero;
    const codes = [champs[1].value, champs[2].value].filter((code, i, tous) => code && tous.indexOf(code) === i);
    const [debut, fin] = [Number(champs.debut.value), Number(champs.fin.value)];
    // Les années impossibles sont grisées dans les listes : la période reste toujours valable
    for (const o of champs.debut.options) { o.disabled = Number(o.value) >= fin; }
    for (const o of champs.fin.options) { o.disabled = Number(o.value) <= debut; }

    const zone = trouver("explorer-graphique");
    zone.classList.add("en-attente");   // l'ancien graphique est grisé jusqu'à l'arrivée des données
    try {
      const [prix, ...lues] = await Promise.all([lireSerie(CODE.prix), ...codes.map(lireSerie)]);
      if (demande !== numero) {
        return;
      }
      dessinerExplorer(lues, prix, debut, fin);
    } catch (erreur) {
      zone.replaceChildren(creer("p", { class: "fiche" }, erreur.message));
    }
    zone.classList.remove("en-attente");
  }

  function dessinerExplorer(lues, prix, debut, fin) {
    const couper = (serie) => ({ ...serie, points: serie.points.filter((p) => p.x >= debut && p.x <= fin) });
    const [premiere, seconde] = lues.map(couper);
    ecrireTexte("explorer-periode", lues.map((s) =>
      `${s.nom} : données de ${s.points[0].x} à ${s.points.at(-1).x}.`).join(" "));
    const series = [{ ...premiere, couleur: ALGERIE }];
    // Même unité : même axe. Sinon, le deuxième indicateur se lit à droite.
    if (seconde) {
      series.push({ ...seconde, couleur: SECOND, droite: seconde.unite !== premiere.unite });
    }
    const axeLibre = !series.some((s) => s.droite);
    if (champs.prix.checked) {
      series.push({ ...couper(prix), nom: "Prix du pétrole", decimales: 1, couleur: PRIX, fond: "var(--or-fond)", droite: axeLibre, libre: !axeLibre });
    }
    if (series.slice(0, lues.length).every((s) => s.points.length === 0)) {
      trouver("explorer-graphique").replaceChildren(creer("p", { class: "fiche" }, "Pas de données entre ces deux années. Élargissez la période."));
      return;
    }
    const aDroite = series.find((s) => s.droite);
    const petites = series.filter((s) => !s.droite && !s.libre).flatMap((s) => s.points.map((p) => p.y));
    const noms = lues.map((s) => s.nom).join(" et ");
    dessinerDans("explorer-graphique", lineChart, {
      titre: noms, sousTitre: champs.prix.checked && !axeLibre
        ? "La silhouette du prix du pétrole a sa propre échelle : ses valeurs sont dans l'infobulle." : undefined,
      description: `Courbes de ${debut} à ${fin}.`, series, hauteur: 440, limitesX: [debut, fin],
      // Une série toujours très au-dessus de zéro (PIB par habitant, IDH) a un axe qui ne part pas de zéro
      inclure: Math.min(...petites) > Math.max(...petites) * 0.5 ? [] : [0],
      titreGauche: `${seconde && !series[1].droite ? noms : premiere.nom} (${premiere.unite})`,
      titreDroite: aDroite && `${aDroite.nom} (${aDroite.unite})`,
      evenements: champs.evenements.checked ? evenements : [],
      source: [...new Set(series.map((s) => s.source))].join(", "),
      tableau: {
        colonnes: ["Année", ...series.map((s) => `${s.nom} (${s.unite})`)],
        lignes: Array.from({ length: fin - debut + 1 }, (_, i) => debut + i).map((annee) => [annee, ...series.map((s) => {
          const point = s.points.find((p) => p.x === annee);
          return point ? nombre(point.y, s.decimales) : "–";
        })]),
      },
    });
  }

  trouver("filtres").addEventListener("change", actualiser);
  trouver("reinitialiser").addEventListener("click", () => {
    choixDeDepart();
    actualiser();
  });
  choixDeDepart();
  await actualiser();

  // Prix mensuel du Brent : le mois devient une année à virgule ("1990-07" -> 1990,5)
  const { data } = await lireApi("/api/brent?granularite=mensuelle");
  const nomsMois = Object.values(MOIS);
  const mois = data.map((l) => ({ x: Number(l.periode.slice(0, 4)) + (Number(l.periode.slice(5)) - 1) / 12, y: l.valeur }));
  const enMois = (x) => `${nomsMois[Math.round((x % 1) * 12)]} ${Math.floor(x + 0.01)}`;
  const [bas, haut] = [mois.reduce((a, b) => (b.y < a.y ? b : a)), mois.reduce((a, b) => (b.y > a.y ? b : a))];
  dessinerDans("explorer-brent", lineChart, {
    titre: `De ${nombre(bas.y)} à ${nombre(haut.y)} dollars : le prix moyen du Brent chaque mois`,
    sousTitre: `Le plus bas en ${enMois(bas.x)}, le plus haut en ${enMois(haut.x)}. En dollars courants par baril.`,
    description: "Courbe mensuelle depuis mai 1987.", series: [{ nom: "Brent", couleur: PRIX, fond: "var(--or-fond)", points: mois }],
    ecart: 1 / 12, decimales: 1, formatX: enMois, hauteur: 340,
    evenements: evenements.filter((e) => e.x > 1987), source: "EIA, par DataHub",
  });
}


// --- H1 : le baril commande-t-il l'économie ? -------------------------------------------------

async function remplirH1() {
  const h1 = (await lireApi("/api/hypotheses/h1")).data;
  const evenements = await lireEvenements();
  afficherVerdict("h1", h1);

  // Preuve : les quatre corrélations sur une échelle de -1 à +1
  const jauges = [...h1.indicateurs].sort((a, b) => b.suit_le_baril - a.suit_le_baril
    || Math.abs(b.essais[b.decalage_retenu].spearman) - Math.abs(a.essais[a.decalage_retenu].spearman));
  trouver("h1-preuve").replaceChildren(creer("figure", { class: "jauges" },
    creer("figcaption", {}, "Lien avec le prix du pétrole, de −1 (sens contraire) à +1 (même sens)"),
    ...jauges.map((i) => {
      const { spearman } = i.essais[i.decalage_retenu];
      const trait = creer("i"), rond = creer("b", {}, nombreSigne(spearman, 2));
      trait.style.left = `${50 + Math.min(spearman, 0) * 50}%`;
      trait.style.width = `${Math.abs(spearman) * 50}%`;
      rond.style.left = `${50 + spearman * 50}%`;
      return creer("div", { class: i.suit_le_baril ? "jauge suit" : "jauge" },
        creer("p", {}, creer("strong", {}, majuscule(i.nom)), i.suit_le_baril ? "suit le baril" : "lien non démontré"),
        creer("div", { class: "axe-jauge" }, trait, rond));
    })));

  // Courbes et nuage de l'indicateur choisi
  const parCode = Object.fromEntries(h1.indicateurs.map((i) => [i.code, i]));
  const ordre = [CODE.solde, CODE.reserves, CODE.croissance, CODE.dinar];
  creerOnglets("h1-choix", ordre.map((code) => ({ valeur: code, nom: majuscule(parCode[code].nom) })), (code) => {
    const i = parCode[code];
    const { diviseur = 1 } = AFFICHAGE[code] || {};
    const unite = { [CODE.solde]: "% du PIB", [CODE.reserves]: "milliards de dollars", [CODE.croissance]: "% par an", [CODE.dinar]: "dinars" }[code];
    const niveaux = i.serie.map((p) => ({ x: p.annee, y: p.niveau / diviseur }));
    const [debut, fin] = i.annees;
    dessinerDans("h1-courbes", lineChart, {
      titre: `${majuscule(i.nom)} et prix du pétrole`,
      sousTitre: `Deux échelles différentes : on compare les mouvements, pas les hauteurs.`,
      description: `Deux courbes de ${debut} à ${fin}.`, hauteur: 420, evenements,
      titreGauche: `${majuscule(i.nom)} (${unite})`, titreDroite: "Prix du pétrole (dollars par baril)",
      series: [
        { nom: majuscule(i.nom), couleur: ALGERIE, decimales: 1, points: niveaux },
        { nom: "Prix du pétrole", couleur: PRIX, fond: "var(--or-fond)", decimales: 1, droite: true,
          points: h1.prix.filter((p) => p.annee >= debut).map((p) => ({ x: p.annee, y: p.niveau })) },
      ],
      source: `${SOURCES[code]} ; ${SOURCE_PRIX}`,
      tableau: {
        colonnes: ["Année", `${majuscule(i.nom)} (${unite})`, "Prix (dollars par baril)"],
        lignes: niveaux.map((p) => [p.x, nombre(p.y, 1), nombre(h1.prix.find((q) => q.annee === p.x).niveau, 1)]),
      },
    });
    const quand = i.decalage_retenu === 0 ? "la même année" : "un an après";
    dessinerDans("h1-nuage", scatterChart, {
      ...optionsNuage(i),
      titre: `${majuscule(i.nom)} : ce qui se passe ${quand} quand le prix bouge`,
      sousTitre: `Un point par année. Corrélation de Spearman : ${ecrireTest(i.essais[i.decalage_retenu])}`
        + ` sur ${i.essais[0].n} années. La droite explique ${nombre(i.regression.r2 * 100)} % des écarts entre années.`,
      hauteur: 440, source: `calculs du projet, données ${SOURCES[code]} et Energy Institute`,
    });
  });

  remplirSimulateur(parCode[CODE.solde]);

  // Bonus : prévoir la croissance
  const prevision = h1.prevision;
  const mieux = prevision.erreur_moyenne_modele < prevision.erreur_moyenne_naive;
  ecrireAvecGras("h1-prevision-texte", `**${mieux ? "Un peu." : "Non."}** Nous avons calculé une droite sur ${prevision.apprentissage.join("-")}, puis nous l'avons`
    + ` essayée sur ${prevision.essai.join("-")}, des années qu'elle n'avait jamais vues. Elle se trompe en moyenne de`
    + ` ${nombre(prevision.erreur_moyenne_modele, 1)} point. Annoncer chaque année la croissance moyenne du passé`
    + ` (${nombre(prevision.prevision_naive, 1)} %) ne se trompe que de ${nombre(prevision.erreur_moyenne_naive, 1)} point.`);
  dessinerDans("h1-prevision", lineChart, {
    titre: "Croissance réelle et croissance prévue par le modèle", sousTitre: "En % par an.",
    description: "Deux courbes de 2011 à 2025.", signe: true, decimales: 1, hauteur: 300,
    series: [{ nom: "Croissance réelle", couleur: ALGERIE, points: enXY(prevision.serie, "reel") },
             { nom: "Prévue avec le seul prix du pétrole", couleur: PRIX, pointilles: true, points: enXY(prevision.serie, "prevu") }],
    source: "calculs du projet, données Banque mondiale et Energy Institute",
    tableau: { colonnes: ["Année", "Réelle (%)", "Prévue (%)"], lignes: prevision.serie.map((p) => [p.annee, nombreSigne(p.reel, 1), nombreSigne(p.prevu, 1)]) },
  });

  afficherTableau("h1-tableau",
    ["Indicateur", "La même année", "Un an après", "Première moitié", "Seconde moitié", "Niveaux (trompeur)"],
    h1.indicateurs.map((i) => [majuscule(i.nom) + ` (${i.annees.join("-")})`, ...i.essais.map(ecrireTest),
      ...i.moities.map(ecrireTest), ecrireTest(i.niveaux)]));
}

// Nuage : variation du prix en abscisse, variation de l'indicateur en ordonnée
function optionsNuage(indicateur) {
  const aNommer = [1974, 1979, 1986, 1991, 1998, 2009, 2014, 2015, 2020, 2021];
  const serie = { nom: "Années", couleur: ALGERIE, points: indicateur.serie.map((p) =>
    ({ x: p.variation_prix, y: p.variation, nom: String(p.annee), etiquette: aNommer.includes(p.annee) })) };
  return {
    series: [serie], droites: [{ serie, ...indicateur.regression }],
    description: "Nuage de points avec sa droite de régression.",
    x: { titre: indicateur.decalage_retenu ? "Variation du prix l'année d'avant (%)" : "Variation du prix du pétrole (%)",
         nom: "prix du pétrole (%)", signe: true, decimales: 0 },
    y: { titre: `${majuscule(indicateur.nom)} : variation (${indicateur.unite_variation})`, nom: indicateur.unite_variation, signe: true, decimales: 1 },
  };
}

// Simulateur : la droite de régression du solde courant, lue pour une variation du prix choisie
function remplirSimulateur(indicateur) {
  const { pente, constante, erreur_type, r2 } = indicateur.regression;
  const curseur = trouver("simulateur-prix");
  // On reste dans les variations déjà observées : au-delà, la droite n'a rien appris
  const observees = indicateur.serie.map((p) => p.variation_prix);
  curseur.min = Math.ceil(Math.min(...observees));
  curseur.max = Math.floor(Math.max(...observees));
  curseur.value = -40;
  const attendu = () => constante + pente * Number(curseur.value);

  ecrireTexte("h1-simulateur-texte", "Le solde courant est l'indicateur le plus lié au prix : la droite de régression explique"
    + ` ${nombre(r2 * 100)} % de ses variations depuis ${indicateur.annees[0]}. Déplacez le curseur pour voir ce qu'elle annonce.`);
  const nuage = dessinerDans("simulateur-nuage", scatterChart, {
    ...optionsNuage(indicateur), hauteur: 360, titre: "Ce qui s'est vraiment passé, année par année",
    source: "calculs du projet, données FMI et Energy Institute",
    curseur: () => ({ x: Number(curseur.value), y: attendu(), marge: 2 * erreur_type }),
  });

  function actualiser() {
    const variation = Number(curseur.value);
    trouver("simulateur-valeur").textContent = typographie(nombreSigne(variation) + " %");
    trouver("simulateur-resultat").replaceChildren(nombreSigne(attendu(), 1), creer("small", {}, " points de PIB"));
    ecrireTexte("simulateur-marge", `À ${nombre(2 * erreur_type, 1)} points près, dans environ 19 cas sur 20 : c'est la longueur du trait vertical.`);
    const proche = indicateur.serie.reduce((a, b) =>
      (Math.abs(b.variation_prix - variation) < Math.abs(a.variation_prix - variation) ? b : a));
    ecrireTexte("simulateur-reel", `Année la plus proche : ${proche.annee}. Le prix avait changé de ${nombreSigne(proche.variation_prix)} %`
      + ` et le solde courant de ${nombreSigne(proche.variation, 1)} points.`);
    nuage.redessiner();
  }
  curseur.addEventListener("input", actualiser);
  actualiser();
}


// --- H2 : diversification -----------------------------------------------------------------------

async function remplirH2() {
  const h2 = (await lireApi("/api/hypotheses/h2")).data;
  const agriculture = (await lireApi("/api/series?indicateurs=" + CODE.agriculture)).data[0].points;
  const evenements = await lireEvenements();
  const { carburants, industrie } = h2.series;
  const { annee, carburants: part } = h2.derniere_valeur;
  const [debut, fin] = [industrie[0], industrie.at(-1)];
  afficherVerdict("h2", h2);

  const partIndustrie = (p) => ({ nom: `Industrie dans le PIB, ${p.annee}`, morceaux: [{ valeur: p.valeur, couleur: ALGERIE, texte: nombre(p.valeur, 1) + " %" }] });
  trouver("h2-preuve").replaceChildren(creerBarres("Une économie qui vend toujours la même chose", [
    { nom: `Carburants dans les exportations, ${annee}`, morceaux: [{ valeur: part, couleur: PETROLE, texte: nombre(part, 1) + " %" }] },
    partIndustrie(debut), partIndustrie(fin)], 100));

  ecrireTexte("h2-retenir", `Sur 100 dollars exportés en ${annee}, ${nombre(part)} viennent encore des carburants. L'industrie, qui pourrait prendre`
    + ` le relais, pèse moins dans le PIB qu'en ${debut.annee}. L'agriculture progresse : ${nombre(agriculture[0].valeur, 1)} % du PIB en`
    + ` ${agriculture[0].annee}, ${nombre(agriculture.at(-1).valeur, 1)} % en ${agriculture.at(-1).annee}. Mais cela ne se voit presque pas dans les exportations.`);

  dessinerDans("h2-carburants", lineChart, {
    titre: "La part des carburants dans les exportations", sousTitre: "En % des exportations de marchandises. La courbe s'arrête quand les données manquent.",
    description: "Courbe de 1966 à 2024.", series: [{ nom: "Carburants", couleur: PETROLE, points: enXY(carburants) }],
    decimales: 1, inclure: [0, 100], hauteur: 380, evenements, reference: { valeur: h2.seuil, texte: "Notre seuil : 90 %" },
    bandes: [{ debut: 2017.5, fin: 2023.5, classe: "sans-donnees" }], mots: [{ x: 2020.5, y: 45, texte: "non déclaré", classe: "discret" }],
    source: "Banque mondiale", tableau: { colonnes: ["Année", "Carburants (%)"], lignes: carburants.map((p) => [p.annee, nombre(p.valeur, 1)]) },
  });

  const t = h2.tendances.industrie;
  dessinerDans("h2-industrie", lineChart, {
    titre: "L'industrie manufacturière et l'agriculture dans le PIB",
    sousTitre: `En % du PIB. En pointillés, la tendance de l'industrie : ${nombreSigne(t.pente * 10, 1)} point tous les dix ans (${ecrireP(t.p)}).`,
    description: "Industrie de 1970 à 2024, agriculture depuis 1999.",
    series: [{ nom: "Industrie manufacturière", couleur: ALGERIE, points: enXY(industrie) },
             { nom: "Agriculture (depuis 1999)", couleur: SECOND, points: enXY(agriculture) }],
    droites: [{ ...t, debut: t.annees[0], fin: t.annees[1], couleur: ALGERIE }], decimales: 1, hauteur: 380, evenements,
    source: "ONU pour l'industrie, Banque mondiale pour l'agriculture",
    tableau: { colonnes: ["Année", "Industrie (%)", "Agriculture (%)"], lignes: industrie.map((p) => {
      const a = agriculture.find((q) => q.annee === p.annee);
      return [p.annee, nombre(p.valeur, 1), a ? nombre(a.valeur, 1) : "–"];
    }) },
  });

  const colonnes = (cle, couleur) => h2.decennies.filter((d) => d[cle] !== null).map((d) => ({
    nom: `${d.debut}-${String(d.debut + 9).slice(2)}`, valeur: d[cle], couleur, pale: d["nb_annees_" + cle] < 5,
    note: `moyenne de ${d["nb_annees_" + cle]} année${d["nb_annees_" + cle] > 1 ? "s" : ""} connue${d["nb_annees_" + cle] > 1 ? "s" : ""}` }));
  const parDecennie = (id, cle, couleur, titre, nomValeur, reference) => dessinerDans(id, columnChart, {
    titre, sousTitre: "Moyenne par décennie. Colonne pâle : moins de cinq années connues.", description: "Une colonne par décennie.",
    colonnes: colonnes(cle, couleur), nomValeur, decimales: 1, reference, source: cle === "industrie" ? "ONU" : "Banque mondiale" });
  parDecennie("h2-decennies-carburants", "carburants", PETROLE, "Carburants, en % des exportations", "% des exportations", { valeur: h2.seuil });
  parDecennie("h2-decennies-industrie", "industrie", ALGERIE, "Industrie, en % du PIB", "% du PIB");
}


// --- H3 : niveau de vie ----------------------------------------------------------------------------

async function remplirH3() {
  const h3 = (await lireApi("/api/hypotheses/h3")).data;
  const reserves = (await lireApi("/api/series?indicateurs=" + CODE.reserves)).data[0].points;
  const evenements = await lireEvenements();
  afficherVerdict("h3", h3);

  trouver("h3-preuve").replaceChildren(creerBarres("Temps passé par le PIB par habitant sous son niveau d'avant le choc",
    h3.chocs.map((c) => ({ nom: `Choc de ${c.annee}`, morceaux: [{ valeur: c.recul.annees, couleur: "var(--choc)",
      texte: c.recul.annees === 0 ? "0 an" : `${c.recul.annees} ans` }] })), 20));

  const enMilliards = (annee) => nombre(reserves.find((p) => p.annee === annee).valeur / 1e9);
  const pibEn = (annee) => h3.series.pib_par_habitant.find((p) => p.annee === annee).valeur;
  ecrireTexte("h3-retenir", `Le choc de 1986 a été le plus dur : il a fallu attendre ${h3.chocs[0].recul.retour} pour que le PIB par habitant retrouve son niveau`
    + " de 1983-1985. En 2014, le prix s'est effondré aussi, mais le PIB par habitant a continué à monter pendant deux ans, avant de perdre"
    + ` ${nombre((1 - pibEn(2019) / pibEn(2016)) * 100)} % entre 2016 et 2019. Cette différence avec 1986 a une explication possible, que nos données`
    + ` ne prouvent pas : le pays avait ${enMilliards(2013)} milliards de dollars de réserves de change en 2013, contre ${enMilliards(1985)} en 1985.`);

  const pib = enXY(h3.series.pib_par_habitant);
  const reculs = h3.chocs.filter((c) => c.recul.annees > 0).map((c) => ({ debut: c.recul.debut, fin: c.recul.retour ?? 2025, annees: c.recul.annees, classe: "recul" }));
  dessinerDans("h3-pib", lineChart, {
    titre: "Le PIB par habitant depuis 1960", sousTitre: "En dollars constants de 2015, donc sans l'effet de l'inflation. En rouge, les années passées sous le niveau d'avant le choc. L'axe ne part pas de zéro.",
    description: "Courbe de 1960 à 2025, avec deux périodes de recul.", series: [{ nom: "PIB par habitant", couleur: ALGERIE, points: pib }],
    inclure: [1500], hauteur: 420, evenements, bandes: reculs,
    mots: reculs.map((r) => ({ x: (r.debut + r.fin) / 2, y: 1750, texte: `${r.annees} ans`, classe: "recul" })),
    source: "Banque mondiale", tableau: { colonnes: ["Année", "PIB par habitant (dollars de 2015)"], lignes: pib.map((p) => [p.x, nombre(p.y)]) },
  });

  // Trois petits graphiques, un par choc, à la même échelle
  const mesures = h3.chocs[0].mesures.map((m) => m.nom);
  creerOnglets("h3-choix", mesures.map((nom, i) => ({ valeur: i, nom })), (rang) => {
    const toutes = h3.chocs.map((c) => c.mesures[rang]);
    const valeurs = toutes.flatMap((m) => m.serie.map((p) => p.valeur));
    const decimales = rang === 0 ? 0 : 1;
    trouver("h3-chocs").replaceChildren();
    h3.chocs.forEach((c, i) => {
      const m = toutes[i];
      lineChart(trouver("h3-chocs"), {
        titre: `Choc de ${c.annee}`,
        sousTitre: `${nombre(m.avant, decimales)} avant, ${nombre(m.apres, decimales)} après (${m.unite})`,
        description: `${m.nom}, de cinq ans avant à huit ans après.`, hauteur: 280, decimales,
        series: [{ nom: m.nom, couleur: ALGERIE, points: m.serie.map((p) => ({ x: p.position, y: p.valeur })) }],
        inclure: rang === 0 ? [Math.min(...valeurs), Math.max(...valeurs)] : [0, Math.max(...valeurs)], limitesX: [-5, 8],
        bandes: [{ debut: -3.5, fin: -0.5, classe: "avant" }, { debut: 0.5, fin: 3.5, classe: "apres" }],
        droites: [{ pente: 0, constante: m.avant, debut: -3, fin: 8, couleur: "var(--encre-douce)" }],
        evenements: [{ x: 0, nom: "année du choc", court: "", choc: true }],
        formatAxe: (x) => (x === 0 ? "choc" : `${nombreSigne(x)} ans`), formatX: (x) => String(c.annee + x),
        source: m.nom === "Chômage" ? `${c.source_chomage}` : "Banque mondiale",
      });
    });
  });

  const degrade = (m) => creer("span", { class: m.se_degrade ? "badge echec" : "badge reussi" }, m.se_degrade ? "se dégrade" : "s'améliore");
  afficherTableau("h3-tableau", ["Choc et mesure", "Avant", "Après", "Écart", "Résultat"], h3.chocs.flatMap((c) => c.mesures.map((m) => {
    const d = m.unite === "%" ? (Math.abs(m.ecart) < 0.1 ? 2 : 1) : 0;
    return [`${c.annee}, ${m.nom === "PIB par habitant" ? "PIB par habitant (dollars)" : m.nom.toLowerCase() + " (%)"}`, nombre(m.avant, d), nombre(m.apres, d),
      nombreSigne(m.ecart, d), degrade(m)];
  })));

  const idh = enXY(h3.series.idh);
  dessinerDans("h3-idh", lineChart, {
    titre: "L'indice de développement humain", sousTitre: "De 0 à 1. Il combine la santé, l'éducation et le revenu. L'axe ne part pas de zéro.", description: "Courbe de 1990 à 2025.",
    series: [{ nom: "IDH", couleur: ALGERIE, points: idh }], decimales: 3, inclure: [0.55, 0.8], hauteur: 320, evenements, source: "PNUD, rapport 2026",
    tableau: { colonnes: ["Année", "IDH"], lignes: idh.map((p) => [p.x, nombre(p.y, 3)]) },
  });
}


// --- H4 : pétrole à vendre ----------------------------------------------------------------------------

async function remplirH4() {
  const h4 = (await lireApi("/api/hypotheses/h4")).data;
  const evenements = await lireEvenements();
  afficherVerdict("h4", h4);
  const [debut, fin] = [h4.petrole.serie[0], h4.petrole.serie.at(-1)];

  const partage = (p) => ({ nom: String(p.annee), morceaux: [
    { valeur: 100 - p.part_exportable, couleur: ALGERIE, texte: nombre(100 - p.part_exportable) + " %" },
    { valeur: p.part_exportable, couleur: PETROLE, texte: `${nombre(p.part_exportable)} % à vendre` }] });
  trouver("h4-preuve").replaceChildren(creerBarres("Sur 100 barils produits : consommés dans le pays (en vert) ou disponibles pour l'exportation",
    [partage(debut), partage(fin)], 100));

  ecrireTexte("h4-retenir", `En ${debut.annee}, le pays gardait un baril sur ${nombre(100 / (100 - debut.part_exportable))}. En ${fin.annee}, il en garde un sur`
    + ` ${nombre(100 / (100 - fin.part_exportable))}. La consommation a été multipliée par ${nombre(fin.consommation / debut.consommation, 1)}.`
    + ` La production, elle, est encore plus haute qu'en ${debut.annee}, mais elle baisse depuis ${h4.sommet_production.annee}. C'est pourquoi l'hypothèse n'est que nuancée.`);

  creerOnglets("h4-choix", [{ valeur: "petrole", nom: "Pétrole" }, { valeur: "gaz", nom: "Gaz naturel" }], (produit) => {
    const { unite, serie } = h4[produit];
    const decimales = produit === "gaz" ? 1 : 0;
    const consommation = { nom: "Consommation du pays", couleur: ALGERIE, fond: "var(--vert)", points: enXY(serie, "consommation") };
    const production = { nom: "Production", couleur: PETROLE, fond: "var(--brut)", jusqua: consommation, points: enXY(serie, "production") };
    // Les mots sont écrits au milieu de leur zone, une année où elle est haute
    const en = (annee) => serie.find((p) => p.annee === annee);
    dessinerDans("h4-courbes", lineChart, {
      titre: produit === "petrole" ? "Le pétrole produit et le pétrole consommé" : "Le gaz produit et le gaz consommé",
      sousTitre: `En ${unite}. L'écart entre les deux courbes est ce qui reste à vendre.`,
      description: "Deux courbes de 1980 à 2025, avec leur écart en noir.", series: [production, consommation], decimales, hauteur: 440, evenements,
      mots: [{ x: 2003, y: (en(2003).production + en(2003).consommation) / 2, texte: "Reste à vendre", classe: "sur-noir" },
             { x: 2016, y: en(2016).consommation / 2, texte: "Consommé en Algérie", classe: "sur-noir" }],
      source: "EIA", tableau: { colonnes: ["Année", "Production", "Consommation", "Part exportable (%)"],
        lignes: serie.map((p) => [p.annee, nombre(p.production, decimales), nombre(p.consommation, decimales), nombre(p.part_exportable, 1)]) },
    });
    const tendance = produit === "petrole" ? h4.tendances.part_exportable : h4.gaz.tendances.part_exportable;
    dessinerDans("h4-part", lineChart, {
      titre: "La part de la production qui reste à vendre",
      sousTitre: `En %. Tendance : ${nombreSigne(tendance.pente * 10, 1)} points tous les dix ans (${ecrireP(tendance.p)}).`,
      description: "Courbe de 1980 à 2025.", series: [{ nom: "Part exportable", couleur: PETROLE, points: enXY(serie, "part_exportable") }],
      droites: [{ ...tendance, debut: tendance.annees[0], fin: tendance.annees[1], couleur: PETROLE }],
      decimales: 1, inclure: [0, 100], hauteur: 320, evenements, source: "calculs du projet, données EIA",
    });
  });

  const lignes = [["production", "Production", 1], ["consommation", "Consommation", 1], ["part_exportable", "Part exportable, en points", 2]];
  const pente = (t, d) => `${nombreSigne(t.pente, d)} par an (${ecrireP(t.p)})`;
  afficherTableau("h4-tableau", ["En milliers de barils par jour", `Depuis ${debut.annee} (décide)`, `Depuis le sommet de ${h4.sommet_production.annee} (complément)`],
    lignes.map(([cle, nom, d]) => [nom, pente(h4.tendances[cle], d), pente(h4.depuis_le_sommet[cle], d)]));
}


// --- Données et méthode ------------------------------------------------------------------------------------

async function remplirDonnees() {
  const stats = (await lireApi("/api/stats")).data;
  const { lignes_collectees: l, derniere_collecte } = stats;
  const jour = new Date(derniere_collecte).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  ecrireTexte("donnees-total", `${nombre(l.total)} données, collectées par nos scripts auprès de huit sources : ${nombre(l.prix_brent)} prix quotidiens du`
    + ` Brent, ${nombre(l.mesures)} mesures annuelles, ${nombre(l.energie)} chiffres sur le pétrole et le gaz, et ${nombre(l.chiffres_wikipedia + l.evenements)}`
    + ` informations lues sur Wikipédia. Dernière collecte : ${jour}.`);

  const evenements = (await lireApi("/api/evenements")).data;
  trouver("donnees-evenements").replaceChildren(creerTableau(["Année", "Événement", "Phrase trouvée sur Wikipédia", "Page"], evenements.map((e) =>
    [e.annee, e.titre, creer("q", {}, e.preuve), creer("a", { class: "badge", href: e.source, "aria-label": `Ouvrir la page de Wikipédia sur l'événement de ${e.annee}` }, "Wikipédia")])));

  const journal = (await lireApi("/api/collecte/journal")).data.slice(0, 16);
  trouver("donnees-journal").replaceChildren(creerTableau(["Script", "Date", "Résultat", "Lignes", "Message"], journal.map((j) => {
    const reussi = j.statut === "succes";
    const date = new Date(j.debut).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    // Un long message tient sur une ligne ; un clic l'affiche en entier
    return [j.script, date, creer("span", { class: "badge " + (reussi ? "reussi" : "echec") }, reussi ? "Réussi" : "Échec"),
      nombre(j.lignes_inserees), creer("details", { class: "message" }, creer("summary", {}, j.message || "–"))];
  })));
}


afficherOnglet(false);
