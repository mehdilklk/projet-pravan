/*
 * graphiques_svg.js : graphiques en SVG natif, sans aucune bibliothèque.
 *
 * Quatre fonctions à utiliser :
 *   lineChart(conteneur, options)     courbes
 *   stackedArea(conteneur, options)   aires empilées
 *   scatterChart(conteneur, options)  nuage de points, avec droites de régression
 *   barChart(conteneur, options)      barres horizontales
 *
 * Options communes : titre, sousTitre, source, description (pour les lecteurs d'écran),
 * tableau {colonnes, lignes}, qui affiche les mêmes données sous forme de tableau,
 * decimales (nombre de décimales des valeurs), signe (true pour écrire +3)
 * et niveau ("h2" si le graphique n'est pas sous un titre h2, sinon "h3").
 *
 * Courbes et aires : evenements [{x, nom, court}], traits verticaux discrets aux dates clés.
 *
 * Chaque graphique se redessine quand la largeur de la page change, et se parcourt
 * à la souris, au doigt ou avec les flèches du clavier.
 */

const ESPACE_SVG = "http://www.w3.org/2000/svg";
const ESPACE_FINE = "\u202f";   // espace fine insécable, entre les milliers
let nbGraphiques = 0;   // sert à numéroter les graphiques


// --- Petits outils ------------------------------------------------------------

// Typographie française : pas de retour à la ligne avant ? ! : ; %, ni au milieu de
// "2000-2002", "suit-elle" ou "p = 0,054". Le tiret d'un nombre négatif devient un vrai moins.
function typographie(texte) {
  return String(texte)
    .replace(/ ([?!:;%=])/g, "\u00a0$1").replace(/([=<]) (?=\d)/g, "$1\u00a0")
    .replace(/(\d{4})-(?=\d{4})/g, "$1-\u2060").replace(/-(?=elle|ils|producteurs)/g, "-\u2060")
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
  if (min === max) {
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
  const entete = creer("figcaption", {}, creer(options.niveau || "h3", { class: "titre-graphique" }, options.titre));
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
    largeurDessinee = 0;
    redessiner();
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
  const redessiner = () => {
    const largeur = Math.floor(zone.clientWidth);
    if (largeur === 0 || largeur === largeurDessinee) {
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

// Distance minimale, en pixels, entre deux noms écrits l'un sous l'autre à droite d'un graphique
const ECART_NOMS = 24;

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

function tracerAnnees(svg, min, max, x, bas, largeur) {
  for (const annee of anneesRondes(min, max, largeur)) {
    tracer(svg, "text", { class: "graduation", x: x(annee), y: bas + 20, "text-anchor": "middle" }, annee);
  }
}

// Dates clés : un trait vertical en pointillés et un nom au-dessus du graphique. Le nom est court,
// ou absent, si la place manque : il reste alors dans l'infobulle.
function tracerEvenements(svg, evenements, x, haut, bas, droite) {
  evenements.forEach((e, i) => {
    tracer(svg, "line", { class: "evenement", x1: x(e.x), x2: x(e.x), y1: haut - 14, y2: bas });
    const fin = i + 1 < evenements.length ? x(evenements[i + 1].x) : droite + 16;
    const nom = [e.nom, e.court].find((texte) => x(e.x) + 5 + largeurNoms(svg, [texte]) < fin - 4);
    if (nom) {
      tracer(svg, "text", { class: "titre-axe", x: x(e.x) + 5, y: haut - 6 }, nom);
    }
  });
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
 * options.formatX : écrit la position horizontale dans l'infobulle.
 * options.ecart   : écart normal entre deux points ; au-delà, la courbe est coupée.
 * options.inclure : valeurs que l'axe vertical doit contenir ([0] par défaut). Donner les
 *   mêmes à deux graphiques leur donne la même échelle.
 * options.masquees : Set des noms de séries masquées. S'il est donné, la légende est cliquable.
 * options.reference : {valeur, texte}, trait horizontal en pointillés (le niveau 100 en base 100)
 */
function lineChart(conteneur, options) {
  const { formatX = String, ecart = 1, inclure = [0], hauteur = 320, masquees, reference } = options;

  creerGraphique(conteneur, { ...options, legende: options.series }, (svg, largeur) => {
    const series = options.series.filter((s) => !masquees?.has(s.nom));
    const tous = series.flatMap((s) => s.points);
    const positions = [...new Set(tous.map((p) => p.x))].sort((a, b) => a - b);
    const valeurs = [...tous.map((p) => p.y), ...inclure];
    const axe = calculerAxe(Math.min(...valeurs), Math.max(...valeurs));
    const [xMin, xMax] = [positions[0], positions[positions.length - 1]];

    const evenements = (options.evenements || []).filter((e) => e.x > xMin && e.x < xMax);
    const haut = options.evenements ? 30 : 16, bas = hauteur - 36, gauche = 58;
    const y = echelle(axe.min, axe.max, bas, haut);

    // Nom au bout de chaque courbe, seulement si les noms ne se chevauchent pas
    const bouts = series.filter((s) => s.points.length > 0)
      .map((s) => ({ nom: s.nom, fin: s.points[s.points.length - 1] }))
      .sort((a, b) => a.fin.y - b.fin.y);
    const lisibles = largeur >= 620 && series.length > 1 && series.length <= 4
      && bouts.every((b, i) => b.fin.x === xMax && (i === 0 || y(bouts[i - 1].fin.y) - y(b.fin.y) >= ECART_NOMS));
    const droite = largeur - (lisibles ? largeurNoms(svg, bouts.map((b) => b.nom)) + 18 : 20);
    // Une seule année : on élargit l'intervalle pour ne pas diviser par zéro
    const x = echelle(xMin, xMax === xMin ? xMin + 1 : xMax, gauche, droite);

    svg.setAttribute("height", hauteur);
    tracerAxeY(svg, axe, y, gauche, droite, options.signe);
    tracerAnnees(svg, xMin, xMax, x, bas, droite - gauche);
    tracerEvenements(svg, evenements, x, haut, bas, droite);
    if (reference) {
      tracer(svg, "line", { class: "seuil", x1: gauche, x2: droite, y1: y(reference.valeur), y2: y(reference.valeur) });
    }

    for (const serie of series) {
      let chemin = "";
      serie.points.forEach((p, i) => {
        // "M" lève le crayon : au début, et quand des années manquent
        const trou = i === 0 || p.x - serie.points[i - 1].x > ecart * 1.5;
        chemin += `${trou ? "M" : "L"}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`;
      });
      tracer(svg, "path", { class: "courbe", d: chemin, stroke: serie.couleur });
      const fin = serie.points[serie.points.length - 1];
      if (fin) {
        tracer(svg, "circle", { class: "point", cx: x(fin.x), cy: y(fin.y), r: 4.5, fill: serie.couleur });
      }
    }
    if (lisibles) {
      for (const bout of bouts) {
        tracer(svg, "text", { class: "etiquette", x: droite + 10, y: y(bout.fin.y) + 4 }, bout.nom);
      }
    }
    // Écrit après les courbes, pour rester lisible, et seulement s'il y a la place au-dessus de l'axe
    if (reference && bas - y(reference.valeur) > 26) {
      tracer(svg, "text", { class: "etiquette", x: gauche + 6, y: y(reference.valeur) + 16 }, reference.texte);
    }

    return {
      points: positions.map((position) => {
        const presents = series.map((s) => ({ serie: s, p: s.points.find((p) => p.x === position) }))
          .filter((e) => e.p);
        return {
          x: x(position), y: haut, titre: formatX(position) + nomEvenement(evenements, position), presents,
          lignes: presents.map(({ serie, p }) => ({
            couleur: serie.couleur, valeur: p.texte || ecrire(p.y, options), nom: serie.nom })),
        };
      }),
      trouver: (sourisX) => plusProche(positions.map(x), sourisX),
      marquer: (calque, point) => {
        tracer(calque, "line", { class: "repere-vertical", x1: point.x, x2: point.x, y1: haut, y2: bas });
        for (const { serie, p } of point.presents) {
          tracer(calque, "circle", { class: "point", cx: point.x, cy: y(p.y), r: 5, fill: serie.couleur });
        }
      },
    };
  });
}


// --- Aires empilées -----------------------------------------------------------------

/*
 * options.annees  : [2000, 2001, ...]
 * options.couches : [{nom, couleur, valeurs: [...]}], de la couche du bas à celle du haut
 * Sur un graphique large, chaque nom est écrit en face de sa couche. Sinon, la légende
 * s'affiche au-dessus et le graphique prend toute la largeur.
 */
function stackedArea(conteneur, options) {
  const { annees, couches, hauteur = 340 } = options;

  creerGraphique(conteneur, { ...options, legende: couches, formeLegende: "carre" },
    (svg, largeur) => {
      const totaux = annees.map((_, i) => couches.reduce((somme, c) => somme + c.valeurs[i], 0));
      const axe = calculerAxe(0, Math.max(...totaux));
      const nomsEnFace = largeur >= 620;
      svg.closest("figure").querySelector(".legende").hidden = nomsEnFace;
      const place = 34;   // entre le graphique et les noms : un vide, puis le carré de couleur
      const evenements = options.evenements || [];
      const haut = evenements.length > 0 ? 30 : 16, bas = hauteur - 36, gauche = 58;
      const droite = largeur - (nomsEnFace ? largeurNoms(svg, couches.map((c) => c.nom)) + place : 20);
      const x = echelle(annees[0], annees[annees.length - 1], gauche, droite);
      const y = echelle(axe.min, axe.max, bas, haut);

      svg.setAttribute("height", hauteur);
      tracerAxeY(svg, axe, y, gauche, droite);
      tracerAnnees(svg, annees[0], annees[annees.length - 1], x, bas, droite - gauche);

      // Chaque couche est posée sur le cumul des couches du dessous
      const groupe = tracer(svg, "g", { class: "couches" });
      let dessous = annees.map(() => 0);
      let hauteurNom = Infinity;
      for (const couche of couches) {
        const dessus = dessous.map((v, i) => v + couche.valeurs[i]);
        const aller = annees.map((a, i) => `${x(a).toFixed(1)},${y(dessus[i]).toFixed(1)}`);
        const retour = annees.map((a, i) => `${x(a).toFixed(1)},${y(dessous[i]).toFixed(1)}`).reverse();
        tracer(groupe, "path", { class: "couche", d: `M${aller.join("L")}L${retour.join("L")}Z`, fill: couche.couleur });

        if (nomsEnFace) {   // en face de sa couche, ou plus haut si le nom précédent est trop près
          const fin = annees.length - 1;
          hauteurNom = Math.min(y((dessous[fin] + dessus[fin]) / 2) + 4, hauteurNom - ECART_NOMS);
          tracer(svg, "rect", { x: droite + 14, y: hauteurNom - 10, width: 11, height: 11, rx: 2, fill: couche.couleur });
          tracer(svg, "text", { class: "etiquette", x: droite + place, y: hauteurNom }, couche.nom);
        }
        dessous = dessus;
      }
      tracerEvenements(svg, evenements, x, haut, bas, droite);

      return {
        points: annees.map((annee, i) => ({
          x: x(annee), y: haut, titre: `${annee}${nomEvenement(evenements, annee)} : ${ecrire(totaux[i], options)} au total`,
          lignes: couches.map((c) => ({ couleur: c.couleur, valeur: ecrire(c.valeurs[i], options), nom: c.nom })).reverse(),
        })),
        trouver: (sourisX) => plusProche(annees.map(x), sourisX),
        marquer: (calque, point) =>
          tracer(calque, "line", { class: "repere-vertical", x1: point.x, x2: point.x, y1: haut, y2: bas }),
      };
    });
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
 * options.nomsDecales : true pour écarter les noms de leur point, reliés par un trait fin
 * options.droites : [{serie, pente, constante}], droite de régression de chaque série
 * options.x et options.y : {titre, nom, decimales, signe}, titre de l'axe et nom dans l'infobulle.
 */
function scatterChart(conteneur, options) {
  const { series, droites = [], hauteur = 420 } = options;
  // Légende : pour chaque série, un rond pour ses points, puis un trait pour sa droite
  const legende = series.flatMap((s) => [s, ...droites.filter((d) => d.serie === s).map(() => ({
    nom: "Tendance des " + s.nom.toLowerCase(), couleur: s.couleur, forme: "ligne" }))]);

  creerGraphique(conteneur, { ...options, legende, formeLegende: "rond" }, (svg, largeur) => {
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
        class: "regression", stroke: droiteR.serie.couleur,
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
    occupes.push(...tous.map((p) => ({ x1: x(p.x) - 7, x2: x(p.x) + 7, y1: y(p.y) - 7, y2: y(p.y) + 7 })));
    // Les noms les plus longs d'abord : ce sont les plus difficiles à placer
    for (const p of tous.filter((point) => point.etiquette).sort((a, b) => b.nom.length - a.nom.length)) {
      const place = placerNom(x(p.x), y(p.y), largeurNoms(svg, [p.nom]), occupes,
        { gauche, droite, haut, bas: bas + 8, lignes: axeY.graduations.map(y) },
        options.nomsDecales ? [24, 34, 46, 60] : [10, 20, 32, 46, 60]);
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


// --- Barres horizontales -----------------------------------------------------------------

/*
 * options.barres  : [{nom, valeur, couleur, details: [{valeur, nom}]}]
 * options.groupes : [{nom, couleur}] pour la légende
 * options.repere  : {valeur, texte}, trait vertical en pointillés (un seuil, par exemple)
 * options.cotes   : [texte à gauche du 0, texte à droite], ["Pertes", "Gains"] par exemple
 */
function barChart(conteneur, options) {
  const { barres, repere, cotes } = options;
  const epaisseur = 16;

  creerGraphique(conteneur, { ...options, legende: options.groupes, formeLegende: "carre" }, (svg, largeur) => {
    const valeurs = barres.map((b) => b.valeur);
    const min = Math.min(0, ...valeurs), max = Math.max(0, ...valeurs, repere ? repere.valeur : 0);
    // Le nom est à gauche de la barre, ou au-dessus d'elle si le graphique est étroit
    const etroit = largeur < 480;
    const pas = etroit ? 44 : barres.length <= 6 ? 34 : 28;
    const colonne = etroit ? 0 : largeurNoms(svg, barres.map((b) => b.nom)) + 24;
    const placeNombre = 62;   // pour écrire la valeur au bout de la barre, à l'extérieur
    const haut = repere || cotes ? 30 : 6;
    const hauteur = haut + barres.length * pas + 6;
    const x = echelle(min, max, colonne + (min < 0 ? placeNombre : 0), largeur - (max > 0 ? placeNombre : 8));

    svg.setAttribute("height", hauteur);
    const milieu = (i) => haut + i * pas + (etroit ? 30 : pas / 2);

    barres.forEach((barre, i) => {
      const debut = x(0), fin = x(barre.valeur), y = milieu(i) - epaisseur / 2;
      const sens = barre.valeur < 0 ? -1 : 1;
      const rayon = Math.min(4, Math.abs(fin - debut));
      // Bout arrondi du côté de la valeur, droit du côté du zéro
      tracer(svg, "path", {
        fill: barre.couleur,
        d: `M${debut},${y}H${fin - sens * rayon}Q${fin},${y} ${fin},${y + rayon}`
          + `V${y + epaisseur - rayon}Q${fin},${y + epaisseur} ${fin - sens * rayon},${y + epaisseur}H${debut}Z`,
      });
      tracer(svg, "text", { class: "etiquette", x: 0, y: milieu(i) + (etroit ? -13 : 4) }, barre.nom);
      tracer(svg, "text", {
        class: "valeur", x: fin + sens * 7, y: milieu(i) + 4, "text-anchor": sens < 0 ? "end" : "start",
      }, ecrire(barre.valeur, options));
    });

    tracer(svg, "line", { class: "zero", x1: x(0), x2: x(0), y1: cotes ? 2 : haut, y2: hauteur - 2 });
    if (cotes) {
      tracer(svg, "text", { class: "titre-axe", x: x(0) - 9, y: 14, "text-anchor": "end" }, cotes[0]);
      tracer(svg, "text", { class: "titre-axe", x: x(0) + 9, y: 14 }, cotes[1]);
    }
    if (repere) {
      const aGauche = x(repere.valeur) > largeur * 0.6;
      tracer(svg, "line", { class: "seuil", x1: x(repere.valeur), x2: x(repere.valeur), y1: haut - 8, y2: hauteur - 6 });
      tracer(svg, "text", {
        class: "titre-axe", x: x(repere.valeur) + (aGauche ? 4 : 0), y: 14,
        "text-anchor": aGauche ? "end" : "middle",
      }, repere.texte);
    }

    return {
      points: barres.map((b, i) => ({
        x: x(Math.max(b.valeur, 0)), y: milieu(i) - 14, ligne: i, titre: b.nom,
        lignes: [{ couleur: b.couleur, valeur: ecrire(b.valeur, options), nom: options.nomValeur }, ...(b.details || [])],
      })),
      trouver: (_, sourisY) => Math.floor((sourisY - haut) / pas),
      marquer: (calque, point) => tracer(calque, "rect", {
        class: "ligne-choisie", x: 0, y: haut + point.ligne * pas + 1, width: largeur, height: pas - 2, rx: 3 }),
    };
  });
}
