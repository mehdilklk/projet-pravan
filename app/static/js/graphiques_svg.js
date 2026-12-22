/*
 * graphiques_svg.js : graphiques en SVG natif, sans aucune bibliothèque.
 *
 * Quatre fonctions à utiliser :
 *   lineChart(conteneur, options)     courbes, avec un deuxième axe à droite si besoin
 *   scatterChart(conteneur, options)  nuage de points, avec droite de régression
 *   columnChart(conteneur, options)   colonnes (une par décennie, par exemple)
 *   miniCourbe(conteneur, options)    petite courbe sans axes
 *
 * Options communes : titre, sousTitre, source, description (pour les lecteurs d'écran),
 * tableau {colonnes, lignes}, qui affiche les mêmes données sous forme de tableau,
 * decimales (nombre de décimales des valeurs) et signe (true pour écrire +3).
 *
 * Chaque graphique se redessine quand la largeur de la page change, et se parcourt
 * à la souris, au doigt ou avec les flèches du clavier.
 */

const ESPACE_SVG = "http://www.w3.org/2000/svg";
const ESPACE_FINE = "\u202f";   // espace fine insécable, entre les milliers
let nbGraphiques = 0;   // sert à numéroter les graphiques


// --- Petits outils ------------------------------------------------------------

// Typographie française : pas de retour à la ligne avant ? ! : ; %, ni au milieu de
// "2000-2002", "va-t-elle" ou "p = 0,054". Le tiret d'un nombre négatif devient un vrai moins.
function typographie(texte) {
  return String(texte).replace(/'/g, "’")
    .replace(/ ([?!:;%=<])/g, "\u00a0$1").replace(/([=<]) (?=\d)/g, "$1\u00a0")
    .replace(/(\d{4})-(?=\d{4})/g, "$1-\u2060").replace(/-(?=t-|elle|ils|il )/g, "-\u2060")
    .replace(/(^|[ (])-(?=\d)/g, "$1−");
}

// Crée un élément HTML : creer("p", {class: "note"}, "texte", autreElement)
function creer(balise, attributs = {}, ...enfants) {
  const element = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    element.setAttribute(nom, valeur);
  }
  // append() insère les textes comme du texte, jamais comme du HTML : pas d'injection possible
  element.append(...enfants.map((e) => (e instanceof Node ? e : typographie(e))));
  return element;
}

// Crée un élément SVG et l'ajoute à son parent
function tracer(parent, balise, attributs = {}, texte = "") {
  const element = document.createElementNS(ESPACE_SVG, balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    element.setAttribute(nom, valeur);
  }
  // L'espace fine des milliers ("10 000") ne fait que 2 pixels dans cette taille de texte :
  // on l'élargit de 2 pixels en décalant le groupe de chiffres suivant (dx)
  const [debut, ...suite] = typographie(texte).split(ESPACE_FINE);
  element.textContent = debut;
  for (const chiffres of suite) {
    const groupe = document.createElementNS(ESPACE_SVG, "tspan");
    groupe.setAttribute("dx", 2);
    groupe.textContent = ESPACE_FINE + chiffres;
    element.append(groupe);
  }
  parent.append(element);
  return element;
}

// Nombre écrit à la française : 1234.5 -> "1 234,5", avec un vrai signe moins
function nombre(valeur, decimales = 0) {
  return valeur.toLocaleString("fr-FR", {
    minimumFractionDigits: decimales, maximumFractionDigits: decimales,
  }).replace("-", "−");
}

// Même chose avec le signe + devant les nombres positifs
function nombreSigne(valeur, decimales = 0) {
  return (valeur > 0 ? "+" : "") + nombre(valeur, decimales);
}

// Écrit une valeur selon les options d'un graphique : decimales et signe
function ecrire(valeur, { decimales = 0, signe = false }) {
  return signe ? nombreSigne(valeur, decimales) : nombre(valeur, decimales);
}

// Échelle linéaire : renvoie une fonction qui transforme une valeur en position (pixels)
function echelle(min, max, debut, fin) {
  return (valeur) => debut + (valeur - min) / (max - min) * (fin - debut);
}

// Axe aux valeurs rondes (pas de 1, 2 ou 5 × une puissance de 10) qui contient min et max
function calculerAxe(min, max, nbGraduations = 5) {
  if (min === max) {   // une seule valeur : on élargit pour ne pas diviser par zéro
    max = min + 1;
  }
  const pasBrut = (max - min) / nbGraduations;
  const puissance = 10 ** Math.floor(Math.log10(pasBrut));
  const pas = [1, 2, 5, 10].map((m) => m * puissance).find((p) => p >= pasBrut);
  const premier = Math.floor(min / pas + 1e-9);
  const dernier = Math.ceil(max / pas - 1e-9);
  const graduations = [];
  for (let i = premier; i <= dernier; i++) {
    graduations.push(i * pas);
  }
  // Juste assez de décimales pour écrire les graduations : 0 pour un pas de 2, 1 pour 0,1
  const decimales = Math.max(0, -Math.floor(Math.log10(pas) + 1e-9));
  return { min: premier * pas, max: dernier * pas, graduations, decimales };
}

// Axe de droite : le même nombre d'intervalles que celui de gauche, pour partager la même grille
function axeAligne(min, max, nbIntervalles) {
  for (let puissance = 10 ** Math.floor(Math.log10((max - min) / nbIntervalles)); ; puissance *= 10) {
    for (const pas of [1, 2, 2.5, 5].map((m) => m * puissance)) {
      const premier = Math.floor(min / pas + 1e-9);
      if ((premier + nbIntervalles) * pas >= max - 1e-9) {
        const graduations = Array.from({ length: nbIntervalles + 1 }, (_, i) => (premier + i) * pas);
        const decimales = Number.isInteger(+pas.toFixed(6)) ? 0 : pas < 0.1 ? 2 : 1;
        return { min: premier * pas, max: (premier + nbIntervalles) * pas, graduations, decimales };
      }
    }
  }
}

// Années à écrire sous l'axe horizontal, selon la place disponible
function anneesRondes(min, max, largeur) {
  const pas = [1, 2, 5, 10, 20].find((p) => (max - min) / p <= largeur / 60) || 20;
  const annees = [];
  for (let a = Math.ceil(min / pas) * pas; a <= max; a += pas) {
    annees.push(a);
  }
  return annees;
}


// --- Cadre commun à tous les graphiques -----------------------------------------

/*
 * Crée le titre, la légende, la zone de dessin, l'infobulle, la source et le tableau.
 * dessiner(svg, largeur) trace le graphique et renvoie de quoi gérer le survol :
 *   points   : [{x, y, titre, lignes: [{couleur, valeur, nom}]}]
 *   trouver  : (x, y) de la souris -> numéro du point le plus proche
 *   marquer  : (calque, point) -> dessine le repère de survol
 */
function creerGraphique(conteneur, options, dessiner) {
  const figure = creer("figure", { class: "graphique" });
  const entete = creer("figcaption", {}, creer("h3", { class: "titre-graphique" }, options.titre));
  if (options.sousTitre) {
    entete.append(creer("p", {}, options.sousTitre));
  }
  figure.append(entete);

  // Légende : seulement s'il y a au moins deux séries à distinguer
  if (options.legende && options.legende.length > 1) {
    const liste = creer("ul", { class: "legende" });
    for (const serie of options.legende) {
      const repere = creer("span", { class: "repere " + (serie.forme || options.formeLegende || "ligne") });
      repere.style.background = serie.couleur;
      if (options.masquees) {   // légende cliquable : chaque nom masque ou affiche sa série
        const visible = !options.masquees.has(serie.nom);
        const bouton = creer("button", { type: "button", "aria-pressed": visible, title: "Masquer ou afficher" }, repere, serie.nom);
        bouton.addEventListener("click", () => basculer(serie.nom, bouton));
        liste.append(creer("li", {}, bouton));
      } else {
        liste.append(creer("li", {}, repere, serie.nom));
      }
    }
    figure.append(liste);
  }

  // Masque ou affiche une série, puis redessine. La dernière série visible ne peut pas être masquée.
  function basculer(nom, bouton) {
    const { masquees } = options;
    if (masquees.has(nom)) {
      masquees.delete(nom);
    } else if (masquees.size < options.legende.length - 1) {
      masquees.add(nom);
    }
    bouton.setAttribute("aria-pressed", !masquees.has(nom));
    redessiner(true);
  }

  const zone = creer("div", { class: "zone" });
  // <title> et <desc> sont lus par les lecteurs d'écran ; il leur faut un identifiant unique
  const numero = ++nbGraphiques;
  const svg = tracer(zone, "svg", {
    role: "img", tabindex: "0", "aria-labelledby": `titre-${numero}`, "aria-describedby": `desc-${numero}`,
  });
  const textes = [
    tracer(svg, "title", { id: `titre-${numero}` }, options.titre),
    tracer(svg, "desc", { id: `desc-${numero}` },
      `${options.description || ""} Flèches gauche et droite pour lire les valeurs.`),
  ];
  const bulle = creer("div", { class: "infobulle", role: "status", hidden: "" });
  zone.append(bulle);
  figure.append(zone);

  if (options.source) {
    figure.append(creer("p", { class: "source" }, "Source : " + options.source));
  }
  if (options.tableau) {
    figure.append(creer("details", {}, creer("summary", {}, "Voir les données"),
      creerTableau(options.tableau.colonnes, options.tableau.lignes)));
  }
  conteneur.append(figure);

  // Dessin immédiat, puis refait à chaque changement de largeur. Un onglet caché a une largeur
  // de 0 : le graphique est alors dessiné quand l'onglet devient visible.
  let survol = null;
  let largeurDessinee = 0;
  const redessiner = (force) => {
    const largeur = Math.floor(zone.clientWidth);
    if (largeur === 0 || (largeur === largeurDessinee && force !== true)) {
      return;
    }
    largeurDessinee = largeur;
    svg.replaceChildren(...textes);   // efface le dessin, garde le titre et la description
    bulle.hidden = true;
    survol = dessiner(svg, largeur);
    survol.calque = tracer(svg, "g", { class: "survol" });
  };
  redessiner();
  new ResizeObserver(redessiner).observe(zone);

  activerSurvol(zone, svg, bulle, () => survol);
  return { redessiner: () => redessiner(true) };
}

// Infobulle : à la souris, au doigt, et au clavier avec les flèches
function activerSurvol(zone, svg, bulle, lireSurvol) {
  let actif = -1;

  function montrer(numero) {
    const survol = lireSurvol();
    actif = Math.max(0, Math.min(survol.points.length - 1, numero));
    const point = survol.points[actif];

    survol.calque.replaceChildren();
    survol.marquer(survol.calque, point);

    const titre = creer("strong", {}, point.titre);
    const lignes = point.lignes.map((ligne) => {
      const repere = creer("span", { class: "repere ligne" });
      repere.style.background = ligne.couleur || "transparent";
      return creer("div", {}, repere, creer("b", {}, ligne.valeur), " " + ligne.nom);
    });
    bulle.replaceChildren(titre, ...lignes);
    bulle.hidden = false;

    // L'infobulle passe à gauche du point dans la moitié droite, et reste dans la zone
    const aGauche = point.x > zone.clientWidth / 2;
    const x = aGauche ? point.x - bulle.offsetWidth - 14 : point.x + 14;
    const y = Math.min(point.y, zone.clientHeight - bulle.offsetHeight);
    bulle.style.left = Math.max(0, Math.min(x, zone.clientWidth - bulle.offsetWidth)) + "px";
    bulle.style.top = Math.max(0, y) + "px";
  }

  function cacher() {
    bulle.hidden = true;
    lireSurvol()?.calque.replaceChildren();
  }

  function suivrePointeur(evenement) {
    const cadre = svg.getBoundingClientRect();
    const survol = lireSurvol();
    if (survol.points.length > 0) {
      montrer(survol.trouver(evenement.clientX - cadre.left, evenement.clientY - cadre.top));
    }
  }

  // La souris est suivie sur la zone et pas sur le SVG : sinon le navigateur afficherait
  // en plus sa propre bulle avec le <title> (voir pointer-events dans style.css)
  zone.addEventListener("pointermove", suivrePointeur);
  zone.addEventListener("pointerdown", suivrePointeur);
  zone.addEventListener("pointerleave", cacher);
  svg.addEventListener("blur", cacher);
  svg.addEventListener("keydown", (evenement) => {
    const nbPoints = lireSurvol().points.length;
    if (nbPoints === 0) {
      return;
    }
    if (evenement.key === "ArrowRight" || evenement.key === "ArrowDown") {
      montrer(actif + 1);
    } else if (evenement.key === "ArrowLeft" || evenement.key === "ArrowUp") {
      montrer(actif === -1 ? nbPoints - 1 : actif - 1);
    } else if (evenement.key === "Escape") {
      cacher();
      return;
    } else {
      return;
    }
    evenement.preventDefault();   // les flèches ne font pas défiler la page
  });
}

// Tableau HTML simple : la première colonne sert de titre de ligne.
// Une case contient un texte, un nombre ou un élément (un badge, par exemple).
function creerTableau(colonnes, lignes) {
  const entete = creer("tr", {}, ...colonnes.map((c) => creer("th", { scope: "col" }, c)));
  const corps = lignes.map(([titre, ...valeurs]) => creer("tr", {},
    creer("th", { scope: "row" }, titre), ...valeurs.map((v) => creer("td", {}, v ?? "–"))));
  return creer("div", { class: "tableau", tabindex: "0", role: "region", "aria-label": "Tableau de données" },
    creer("table", {}, creer("thead", {}, entete), creer("tbody", {}, ...corps)));
}

// Largeur en pixels du plus long des noms, mesurée par le navigateur
function largeurNoms(svg, noms) {
  const essai = tracer(svg, "text", { class: "etiquette" });
  const largeurs = noms.map((nom) => {
    essai.textContent = nom;
    return essai.getComputedTextLength();
  });
  essai.remove();
  return Math.max(...largeurs);
}

// Axe vertical : lignes horizontales fines et valeurs à gauche
function tracerAxeY(svg, axe, y, gauche, droite, signe) {
  for (const valeur of axe.graduations) {
    const estZero = Math.abs(valeur) < 1e-9;
    // Le 0 est un simple axe s'il est en bas, un trait bien visible s'il sépare le positif du négatif
    const classe = !estZero ? "grille" : axe.min < 0 ? "zero" : "axe";
    tracer(svg, "line", { class: classe, x1: gauche, x2: droite, y1: y(valeur), y2: y(valeur) });
    tracer(svg, "text", { class: "graduation", x: gauche - 8, y: y(valeur) + 4, "text-anchor": "end" },
      ecrire(valeur, { decimales: axe.decimales, signe }));
  }
}

function tracerAnnees(svg, min, max, x, bas, largeur, formatAxe = String) {
  for (const annee of anneesRondes(min, max, largeur)) {
    tracer(svg, "text", { class: "graduation", x: x(annee), y: bas + 20, "text-anchor": "middle" }, formatAxe(annee));
  }
}

/*
 * Événements : un trait vertical et un nom court au-dessus du graphique, sur trois étages au plus.
 * On les place de droite à gauche. Un nom monte d'un étage tant que le trait d'un événement placé à
 * sa droite le couperait. S'il n'y a plus de place, il reste dans l'infobulle.
 */
const ETAGES = 3;
const HAUTEUR_ETAGE = 17;

function tracerEvenements(svg, evenements, x, haut, bas, limite) {
  const places = [];   // {x, etage} des événements déjà placés
  for (const e of [...evenements].sort((a, b) => b.x - a.x)) {
    const debut = x(e.x), fin = debut + 5 + largeurNoms(svg, [e.court]);
    let etage = 0;
    while (places.some((p) => p.x < fin + 6 && p.etage >= etage)) {
      etage++;
    }
    if (etage >= ETAGES || fin > limite) {
      etage = -1;   // le trait seul
    }
    places.push({ x: debut, etage });
    const sommet = haut - 8 - Math.max(etage, 0) * HAUTEUR_ETAGE;
    const classe = e.choc ? "evenement choc" : "evenement";
    tracer(svg, "line", { class: classe, x1: debut, x2: debut, y1: etage < 0 ? haut : sommet - 9, y2: bas });
    if (etage >= 0) {
      tracer(svg, "text", { class: "nom-" + classe, x: debut + 5, y: sommet }, e.court);
    }
  }
}

// Nom de l'événement d'une année, à ajouter au titre de l'infobulle : " (Covid-19)"
function nomEvenement(evenements, position) {
  const trouve = evenements.find((e) => Math.abs(e.x - position) < 0.04);
  return trouve ? ` (${trouve.nom})` : "";
}

// Numéro de la valeur la plus proche de la cible dans une liste de positions
function plusProche(positions, cible) {
  let meilleur = 0;
  positions.forEach((position, i) => {
    if (Math.abs(position - cible) < Math.abs(positions[meilleur] - cible)) {
      meilleur = i;
    }
  });
  return meilleur;
}


// --- Courbes ----------------------------------------------------------------------

/*
 * options.series : [{nom, couleur, points: [{x, y, texte}]}]
 *   x est une année (ou une année à virgule pour un mois), texte remplace y dans l'infobulle.
 *   droite: true       la série se lit sur l'axe de droite
 *   libre: true        la série a sa propre échelle, sans axe : on voit sa forme et l'infobulle
 *                      donne ses valeurs
 *   fond: couleur      colorie sous la courbe, jusqu'en bas ou jusqu'à la série jusqua
 *   pointilles: true   trait en pointillés
 *   decimales, signe   remplacent ceux du graphique pour cette série
 * options.titreGauche et titreDroite : ce que mesure chaque axe.
 * options.formatX    : écrit la position horizontale dans l'infobulle ; formatAxe, sous l'axe.
 * options.ecart      : écart normal entre deux points ; au-delà, la courbe est coupée.
 * options.inclure    : valeurs que l'axe vertical doit contenir ([0] par défaut). Donner les
 *   mêmes à plusieurs graphiques leur donne la même échelle. limitesX fait pareil pour les années.
 * options.evenements : [{x, nom, court, choc}], traits verticaux aux dates clés.
 * options.bandes     : [{debut, fin, texte, classe}], périodes colorées.
 * options.droites    : [{pente, constante, debut, fin, couleur}], tendances en pointillés.
 * options.mots       : [{x, y, texte, classe}], textes écrits dans le graphique.
 * options.reference  : {valeur, texte}, trait horizontal en pointillés.
 * options.masquees   : Set des noms de séries masquées. S'il est donné, la légende est cliquable.
 */
function lineChart(conteneur, options) {
  const { formatX = String, ecart = 1, inclure = [0], hauteur = 320, masquees, reference,
    bandes = [], droites = [], mots = [] } = options;

  return creerGraphique(conteneur, { ...options, legende: options.series }, (svg, largeur) => {
    const series = options.series.filter((s) => !masquees?.has(s.nom));
    const positions = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b);
    const [xMin, xMax] = options.limitesX || [positions[0], positions[positions.length - 1]];
    const valeursDe = (liste) => liste.flatMap((s) => s.points.map((p) => p.y));

    // Axe de gauche, puis axe de droite s'il y a des séries à y lire
    const aGauche = valeursDe(series.filter((s) => !s.droite && !s.libre)).concat(inclure);
    const axe = calculerAxe(Math.min(...aGauche), Math.max(...aGauche));
    const aDroite = valeursDe(series.filter((s) => s.droite));
    const axeDroit = aDroite.length > 0
      ? axeAligne(Math.min(0, ...aDroite), Math.max(...aDroite), axe.graduations.length - 1) : null;

    const evenements = (options.evenements || []).filter((e) => e.x > xMin && e.x < xMax);
    const titres = options.titreGauche || options.titreDroite ? 24 : 0;
    const etages = Math.min(ETAGES, evenements.filter((e) => e.court).length);
    const haut = 14 + titres + etages * HAUTEUR_ETAGE;
    const bas = hauteur - 36, gauche = 58, droite = largeur - (axeDroit ? 52 : 20);
    const y = echelle(axe.min, axe.max, bas, haut);
    const yDroit = axeDroit ? echelle(axeDroit.min, axeDroit.max, bas, haut) : y;
    const yLibre = (serie) => echelle(0, Math.max(...serie.points.map((p) => p.y)), bas, haut);
    const yDe = (serie) => (serie.libre ? yLibre(serie) : serie.droite ? yDroit : y);
    const x = echelle(xMin, xMax === xMin ? xMin + 1 : xMax, gauche, droite);

    svg.setAttribute("height", hauteur);
    for (const bande of bandes) {
      const [debut, fin] = [x(Math.max(bande.debut, xMin)), x(Math.min(bande.fin, xMax))];
      tracer(svg, "rect", { class: "bande " + (bande.classe || ""), x: debut, y: haut, width: fin - debut, height: bas - haut });
    }
    tracerAxeY(svg, axe, y, gauche, droite, options.signe);
    if (axeDroit) {
      for (const valeur of axeDroit.graduations) {
        tracer(svg, "text", { class: "graduation", x: droite + 8, y: yDroit(valeur) + 4 }, nombre(valeur, axeDroit.decimales));
      }
    }
    if (options.titreGauche) {
      tracer(svg, "text", { class: "titre-axe", x: 0, y: 13 }, options.titreGauche);
    }
    if (options.titreDroite) {
      tracer(svg, "text", { class: "titre-axe", x: largeur, y: 13, "text-anchor": "end" }, options.titreDroite);
    }
    tracerAnnees(svg, xMin, xMax, x, bas, droite - gauche, options.formatAxe);
    tracerEvenements(svg, evenements, x, haut, bas, largeur);
    if (reference) {
      tracer(svg, "line", { class: "seuil", x1: gauche, x2: droite, y1: y(reference.valeur), y2: y(reference.valeur) });
    }

    // Découpe une série en morceaux continus : la courbe s'arrête là où des années manquent
    const morceaux = (points) => points.reduce((liste, p, i) => {
      if (i === 0 || p.x - points[i - 1].x > ecart * 1.5) {
        liste.push([]);
      }
      liste[liste.length - 1].push(p);
      return liste;
    }, []);

    // Les fonds d'abord, pour que les courbes passent devant
    for (const serie of series.filter((s) => s.fond)) {
      const versY = yDe(serie);
      for (const morceau of morceaux(serie.points)) {
        const dessus = morceau.map((p) => `${x(p.x).toFixed(1)},${versY(p.y).toFixed(1)}`);
        const dessous = [...morceau].reverse().map((p) => {
          const autre = serie.jusqua?.points.find((q) => q.x === p.x);
          return `${x(p.x).toFixed(1)},${(autre ? versY(autre.y) : bas).toFixed(1)}`;
        });
        tracer(svg, "path", { class: "fond", d: `M${dessus.join("L")}L${dessous.join("L")}Z`, fill: serie.fond });
      }
    }
    for (const d of droites) {
      tracer(svg, "line", { class: "tendance", stroke: d.couleur,
        x1: x(d.debut), y1: y(d.constante + d.pente * d.debut), x2: x(d.fin), y2: y(d.constante + d.pente * d.fin) });
    }
    for (const serie of series) {
      const versY = yDe(serie);
      for (const morceau of morceaux(serie.points)) {
        if (morceau.length === 1) {   // une année isolée entre deux trous : un point
          tracer(svg, "circle", { class: "point", cx: x(morceau[0].x), cy: versY(morceau[0].y), r: 4, fill: serie.couleur });
          continue;
        }
        const chemin = morceau.map((p) => `${x(p.x).toFixed(1)},${versY(p.y).toFixed(1)}`).join("L");
        tracer(svg, "path", { class: "courbe" + (serie.pointilles ? " pointilles" : ""), d: "M" + chemin, stroke: serie.couleur });
      }
      const fin = serie.points[serie.points.length - 1];
      if (fin) {
        tracer(svg, "circle", { class: "point", cx: x(fin.x), cy: versY(fin.y), r: 4.5, fill: serie.couleur });
      }
    }
    for (const mot of mots) {
      tracer(svg, "text", { class: "mot " + (mot.classe || ""), x: x(mot.x), y: y(mot.y), "text-anchor": "middle" }, mot.texte);
    }
    // Écrit après les courbes, pour rester lisible, et seulement s'il y a la place au-dessus de l'axe
    if (reference && bas - y(reference.valeur) > 26) {
      tracer(svg, "text", { class: "etiquette", x: gauche + 6, y: y(reference.valeur) + 16 }, reference.texte);
    }

    return {
      points: positions.map((position) => {
        const presents = series.map((s) => ({ serie: s, p: s.points.find((p) => p.x === position) })).filter((e) => e.p);
        return {
          x: x(position), y: haut, titre: formatX(position) + nomEvenement(evenements, position), presents,
          lignes: presents.map(({ serie, p }) => ({
            couleur: serie.couleur, valeur: p.texte || ecrire(p.y, { ...options, ...serie }), nom: serie.nom })),
        };
      }),
      trouver: (sourisX) => plusProche(positions.map(x), sourisX),
      marquer: (calque, point) => {
        tracer(calque, "line", { class: "repere-vertical", x1: point.x, x2: point.x, y1: haut, y2: bas });
        for (const { serie, p } of point.presents) {
          tracer(calque, "circle", { class: "point", cx: point.x, cy: yDe(serie)(p.y), r: 5, fill: serie.couleur });
        }
      },
    };
  });
}


// --- Petite courbe, sans axes ---------------------------------------------------------

/*
 * options : {points: [{x, y}], couleur, largeur, hauteur, zero: true pour tracer le zéro}
 * Renvoie marquer(x), qui déplace un point sur la courbe. Le SVG garde ses proportions (viewBox).
 */
function miniCourbe(conteneur, { points, couleur, largeur = 260, hauteur = 56, zero = false }) {
  const svg = tracer(conteneur, "svg", { viewBox: `0 0 ${largeur} ${hauteur}`, class: "mini", "aria-hidden": "true" });
  const valeurs = points.map((p) => p.y).concat(zero ? [0] : []);
  const x = echelle(points[0].x, points[points.length - 1].x, 5, largeur - 5);
  const y = echelle(Math.min(...valeurs), Math.max(...valeurs), hauteur - 6, 6);
  if (zero) {
    tracer(svg, "line", { class: "mini-zero", x1: 0, x2: largeur, y1: y(0), y2: y(0) });
  }
  tracer(svg, "path", { class: "courbe", stroke: couleur, d: "M" + points.map((p) => `${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join("L") });
  const rond = tracer(svg, "circle", { class: "mini-point", r: 4.5, fill: couleur });
  const marquer = (position) => {
    const point = points[plusProche(points.map((p) => p.x), position)];
    rond.setAttribute("cx", x(point.x));
    rond.setAttribute("cy", y(point.y));
  };
  marquer(points[points.length - 1].x);
  return marquer;
}


// --- Nuage de points ------------------------------------------------------------------

// Cherche où écrire un nom : tout autour du point, de plus en plus loin. Renvoie la première
// place qui ne touche ni un point, ni une droite, ni un autre nom. S'il n'y en a aucune, renvoie
// undefined : le nom n'est pas écrit, mais il reste dans l'infobulle et dans le tableau.
// À distance égale, on préfère une place qui ne coupe pas une ligne de la grille.
function placerNom(x, y, longueur, occupes, cadre, distances) {
  const touche = (a, b, vide) => a.x1 < b.x2 + vide && a.x2 > b.x1 - vide && a.y1 < b.y2 + vide && a.y2 > b.y1 - vide;
  for (const d of distances) {
    const places = [[x + d, y - 7], [x - d - longueur, y - 7],                  // à droite, à gauche
      [x - longueur / 2, y - d - 13], [x - longueur / 2, y + d - 1],            // au-dessus, au-dessous
      [x + d * 0.7, y - d * 0.7 - 13], [x + d * 0.7, y + d * 0.7 - 1],          // en diagonale
      [x - d * 0.7 - longueur, y - d * 0.7 - 13], [x - d * 0.7 - longueur, y + d * 0.7 - 1]]
      .map(([x1, y1]) => ({ x1, x2: x1 + longueur, y1, y2: y1 + 14, loin: d > 10 }));
    const libres = places.filter((a) => a.x1 >= cadre.gauche && a.x2 <= cadre.droite && a.y1 >= cadre.haut
      && a.y2 <= cadre.bas && !occupes.some((b) => touche(a, b, 2)));   // 2 pixels de vide autour
    if (libres.length > 0) {
      return libres.find((a) => !cadre.lignes.some((ligne) => a.y1 < ligne && a.y2 > ligne)) || libres[0];
    }
  }
}

/*
 * options.series  : [{nom, couleur, points: [{x, y, nom, etiquette}]}]
 *   etiquette: true écrit le nom du point sur le graphique (à réserver aux points importants).
 * options.droites : [{serie, pente, constante}], droite de régression de chaque série
 * options.curseur : fonction qui renvoie {x, y, marge}, le repère mobile du simulateur
 * options.x et options.y : {titre, nom, decimales, signe}, titre de l'axe et nom dans l'infobulle.
 */
function scatterChart(conteneur, options) {
  const { series, droites = [], hauteur = 420 } = options;
  // Légende : pour chaque série, un rond pour ses points, puis un trait pour sa droite
  const legende = series.flatMap((s) => [s, ...droites.filter((d) => d.serie === s).map(() => ({
    nom: "Droite de régression", couleur: "var(--brut)", forme: "ligne" }))]);

  return creerGraphique(conteneur, { ...options, legende, formeLegende: "rond" }, (svg, largeur) => {
    const tous = series.flatMap((s) => s.points.map((p) => ({ ...p, serie: s })));
    const axeX = calculerAxe(Math.min(...tous.map((p) => p.x)), Math.max(...tous.map((p) => p.x)), largeur < 520 ? 4 : 8);
    const axeY = calculerAxe(Math.min(...tous.map((p) => p.y)), Math.max(...tous.map((p) => p.y)));
    const haut = 40, bas = hauteur - 52, gauche = 58, droite = largeur - 20;
    const x = echelle(axeX.min, axeX.max, gauche, droite);
    const y = echelle(axeY.min, axeY.max, bas, haut);

    svg.setAttribute("height", hauteur);
    tracerAxeY(svg, axeY, y, gauche - 8, droite, options.y.signe);   // 8 : place des points en x = 0
    for (const valeur of axeX.graduations) {
      if (Math.abs(valeur) < 1e-9 && axeX.min < 0) {
        tracer(svg, "line", { class: "zero", x1: x(0), x2: x(0), y1: haut, y2: bas });
      }
      tracer(svg, "text", { class: "graduation", x: x(valeur), y: bas + 20, "text-anchor": "middle" },
        ecrire(valeur, { decimales: axeX.decimales, signe: options.x.signe }));
    }
    tracer(svg, "text", { class: "titre-axe", x: 0, y: 14 }, options.y.titre);
    tracer(svg, "text", { class: "titre-axe", x: droite, y: bas + 44, "text-anchor": "end" }, options.x.titre);

    const occupes = [];   // rectangles où un nom ne doit pas être écrit
    for (const droiteR of droites) {
      const xs = droiteR.serie.points.map((p) => p.x);
      const [x1, x2] = [Math.min(...xs), Math.max(...xs)];
      tracer(svg, "line", {
        class: "regression",
        x1: x(x1), y1: y(droiteR.constante + droiteR.pente * x1),
        x2: x(x2), y2: y(droiteR.constante + droiteR.pente * x2),
      });
      for (let px = x(x1); px <= x(x2); px += 8) {   // la droite, découpée en petits carrés
        const py = y(droiteR.constante + droiteR.pente * (x1 + (px - x(x1)) / (x(x2) - x(x1)) * (x2 - x1)));
        occupes.push({ x1: px - 4, x2: px + 4, y1: py - 2, y2: py + 2 });
      }
    }
    for (const p of tous) {
      tracer(svg, "circle", { class: "point", cx: x(p.x), cy: y(p.y), r: 5.5, fill: p.serie.couleur });
    }
    const repere = options.curseur?.();
    if (repere) {
      const borner = (valeur) => y(Math.max(axeY.min, Math.min(valeur, axeY.max)));
      tracer(svg, "line", { class: "marge", x1: x(repere.x), x2: x(repere.x), y1: borner(repere.y - repere.marge), y2: borner(repere.y + repere.marge) });
      tracer(svg, "circle", { class: "curseur", cx: x(repere.x), cy: y(repere.y), r: 9 });
    }
    occupes.push(...tous.map((p) => ({ x1: x(p.x) - 7, x2: x(p.x) + 7, y1: y(p.y) - 7, y2: y(p.y) + 7 })));
    // Les noms les plus longs d'abord : ce sont les plus difficiles à placer
    for (const p of tous.filter((point) => point.etiquette).sort((a, b) => b.nom.length - a.nom.length)) {
      const place = placerNom(x(p.x), y(p.y), largeurNoms(svg, [p.nom]), occupes,
        { gauche, droite, haut, bas: bas + 8, lignes: axeY.graduations.map(y) },
        [10, 20, 32, 46, 60]);
      if (!place) {
        continue;
      }
      if (place.loin) {   // un trait fin relie le nom à son point
        const borner = (valeur, min, max) => Math.max(min, Math.min(valeur, max));
        tracer(svg, "line", { class: "fil", x1: x(p.x), y1: y(p.y),
          x2: borner(x(p.x), place.x1, place.x2), y2: borner(y(p.y), place.y1, place.y2) });
      }
      tracer(svg, "text", { class: "etiquette", x: place.x1, y: place.y2 - 3 }, p.nom);
      occupes.push(place);
    }

    // Pour le clavier, les points sont parcourus de gauche à droite
    const ordonnes = [...tous].sort((a, b) => a.x - b.x);
    // Deux points aux mêmes valeurs sont l'un sur l'autre : l'infobulle donne leurs deux noms
    const valeurs = (p) => ecrire(p.x, options.x) + " / " + ecrire(p.y, options.y);
    const nomsAuPoint = (p) => ordonnes.filter((autre) => valeurs(autre) === valeurs(p)).map((q) => q.nom).join(" et ");
    return {
      points: ordonnes.map((p) => ({
        x: x(p.x), y: y(p.y), titre: nomsAuPoint(p), couleur: p.serie.couleur,
        lignes: [{ couleur: p.serie.couleur, valeur: ecrire(p.y, options.y), nom: options.y.nom },
                 { valeur: ecrire(p.x, options.x), nom: options.x.nom }],
      })),
      trouver: (sourisX, sourisY) =>
        plusProche(ordonnes.map((p) => Math.hypot(x(p.x) - sourisX, y(p.y) - sourisY)), 0),
      marquer: (calque, point) =>
        tracer(calque, "circle", { class: "point choisi", cx: point.x, cy: point.y, r: 8, fill: point.couleur }),
    };
  });
}


// --- Colonnes ------------------------------------------------------------------------------

/*
 * options.colonnes  : [{nom, valeur, couleur, note, pale}], pale pour une colonne à lire avec prudence
 * options.reference : {valeur, texte}, trait horizontal en pointillés
 * options.nomValeur : ce que mesure la colonne, pour l'infobulle
 */
function columnChart(conteneur, options) {
  const { colonnes, reference, hauteur = 260 } = options;

  return creerGraphique(conteneur, options, (svg, largeur) => {
    const axe = calculerAxe(0, Math.max(...colonnes.map((c) => c.valeur), reference ? reference.valeur : 0), 4);
    const haut = 26, bas = hauteur - 32, gauche = 44, droite = largeur - 4;
    const y = echelle(axe.min, axe.max, bas, haut);
    const pas = (droite - gauche) / colonnes.length;
    const epaisseur = Math.min(64, pas * 0.62);
    const milieu = (i) => gauche + pas * (i + 0.5);

    svg.setAttribute("height", hauteur);
    tracerAxeY(svg, axe, y, gauche, droite);
    colonnes.forEach((c, i) => {
      const g = milieu(i) - epaisseur / 2, d = g + epaisseur, sommet = y(c.valeur);
      tracer(svg, "path", { class: c.pale ? "colonne pale" : "colonne", fill: c.couleur, stroke: c.couleur,
        d: `M${g},${bas}V${sommet + 4}Q${g},${sommet} ${g + 4},${sommet}H${d - 4}Q${d},${sommet} ${d},${sommet + 4}V${bas}Z` });
      tracer(svg, "text", { class: "valeur", x: milieu(i), y: sommet - 7, "text-anchor": "middle" }, ecrire(c.valeur, options));
      tracer(svg, "text", { class: "graduation", x: milieu(i), y: bas + 20, "text-anchor": "middle" }, c.nom);
    });
    if (reference) {
      tracer(svg, "line", { class: "seuil", x1: gauche, x2: droite, y1: y(reference.valeur), y2: y(reference.valeur) });
    }

    return {
      points: colonnes.map((c, i) => ({
        x: milieu(i), y: y(c.valeur), rang: i, titre: c.nom,
        lignes: [{ couleur: c.couleur, valeur: ecrire(c.valeur, options), nom: options.nomValeur },
                 ...(c.note ? [{ valeur: "", nom: c.note }] : [])],
      })),
      trouver: (sourisX) => Math.floor((sourisX - gauche) / pas),
      marquer: (calque, point) => tracer(calque, "rect", {
        class: "colonne-choisie", x: gauche + point.rang * pas, y: haut, width: pas, height: bas - haut }),
    };
  });
}
