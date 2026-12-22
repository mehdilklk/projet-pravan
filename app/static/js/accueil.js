/*
 * accueil.js : la nappe de pétrole de la page d'accueil.
 *
 * La surface du pétrole est la vraie courbe du prix du baril depuis 1970. Au chargement, elle
 * coule de 1970 à 2025. En dessous, quatre cadrans donnent l'économie algérienne l'année choisie.
 * On change d'année avec le curseur, en passant la souris sur la courbe ou avec les flèches du clavier.
 */

const [NAPPE_DEBUT, NAPPE_FIN] = [1970, 2025];
const DUREE_PAR_ANNEE = 110;   // millisecondes pendant la lecture
const PRIX_MAX = 125;          // haut du dessin, en dollars

// prix : {année: dollars} ; evenements : [{x, nom, choc, description}]
// cadrans : [{nom, points: [{x, y}], ecrire: (valeur) => texte, suit: true ou false}]
function creerNappe({ prix, evenements, cadrans }) {
  const zone = document.getElementById("nappe-dessin");
  const curseur = document.getElementById("nappe-annee");
  const bouton = document.getElementById("nappe-lecture");
  const svg = tracer(zone, "svg", { role: "img", "aria-label": "Prix du pétrole de 1970 à 2025. Le curseur placé dessous donne les valeurs année par année." });

  let position = NAPPE_FIN;   // année où se trouve le repère, avec une partie décimale pendant la lecture
  let coule = NAPPE_FIN;      // jusqu'où le pétrole a coulé
  let animation = null;       // numéro de l'animation en cours, null si elle est arrêtée
  let x, y;                   // échelles, recalculées à chaque dessin

  // Direction de la courbe à une année : 0 sur un sommet ou un creux, sinon une moyenne des deux
  // variations voisines. La courbe passe ainsi par les vraies valeurs, sans jamais les dépasser.
  function direction(annee) {
    const [avant, apres] = [prix[annee] - prix[annee - 1], prix[annee + 1] - prix[annee]];
    return avant * apres > 0 ? 2 * avant * apres / (avant + apres) : 0;
  }

  // Prix à une date quelconque, pour dessiner une surface lisse entre deux années
  function prixA(date) {
    const annee = Math.min(Math.floor(date), NAPPE_FIN - 1);
    const t = date - annee, t2 = t * t, t3 = t2 * t;
    return prix[annee] * (2 * t3 - 3 * t2 + 1) + prix[annee + 1] * (3 * t2 - 2 * t3)
      + direction(annee) * (t3 - 2 * t2 + t) + direction(annee + 1) * (t3 - t2);
  }

  // Hauteur du pétrole : le prix là où il a déjà coulé, puis une pente qui descend vite à zéro
  function surface(date) {
    return date <= coule ? prixA(date) : prixA(coule) * Math.exp(-(((date - coule) / 1.3) ** 2));
  }

  function dessiner() {
    const largeur = zone.clientWidth, hauteur = zone.clientHeight;
    if (largeur === 0) {
      return;
    }
    // La courbe commence et finit au même endroit que le curseur posé dessous
    const cadre = curseur.getBoundingClientRect(), bord = zone.getBoundingClientRect().left;
    const [gauche, droite] = [cadre.left - bord + 11, cadre.right - bord - 11];
    x = echelle(NAPPE_DEBUT, NAPPE_FIN, gauche, droite);
    y = echelle(0, PRIX_MAX, hauteur, 0);

    const points = [];
    for (let date = NAPPE_DEBUT; date <= NAPPE_FIN; date += 0.2) {
      points.push(`${x(date).toFixed(1)},${y(surface(date)).toFixed(1)}`);
    }
    points.push(`${droite},${y(surface(NAPPE_FIN)).toFixed(1)}`);
    const debut = y(surface(NAPPE_DEBUT)).toFixed(1), fin = y(surface(NAPPE_FIN)).toFixed(1);
    const ligne = `M0,${debut}L${points.join("L")}L${largeur},${fin}`;   // d'un bord à l'autre de l'écran

    svg.setAttribute("height", hauteur);
    svg.replaceChildren();
    const decoupe = tracer(tracer(svg, "defs"), "clipPath", { id: "nappe-forme" });
    tracer(decoupe, "path", { d: `${ligne}V${hauteur}H0Z` });
    tracer(svg, "path", { class: "petrole", d: `${ligne}V${hauteur}H0Z` });

    // Les niveaux de prix ne se voient que dans le pétrole
    const niveaux = tracer(svg, "g", { "clip-path": "url(#nappe-forme)" });
    for (const niveau of [25, 50, 75, 100]) {
      tracer(niveaux, "line", { class: "niveau", x1: 0, x2: largeur, y1: y(niveau), y2: y(niveau) });
      tracer(niveaux, "text", { class: "niveau-texte", x: x(2012), y: y(niveau) + 16, "text-anchor": "middle" }, niveau + " $");
    }
    tracer(svg, "path", { class: "surface", d: "M" + points.join("L") });   // l'or s'arrête avec les données

    // Repère de l'année lue : le trait passe derrière les années écrites, le rond devant
    const [px, py] = [x(position), y(prixA(position))];
    tracer(svg, "line", { class: "repere-nappe", x1: px, x2: px, y1: py, y2: hauteur });
    for (const e of evenements.filter((e) => e.x >= NAPPE_DEBUT && e.x <= coule)) {
      const classe = e.choc ? "jalon choc" : "jalon";
      tracer(svg, "circle", { class: classe, cx: x(e.x), cy: y(prix[e.x]), r: 5 });
      // Dans un creux, l'année est écrite sous le point, dans le pétrole
      const creux = prix[e.x - 1] > prix[e.x] && prix[e.x + 1] > prix[e.x];
      if (!e.choc && evenements.some((autre) => autre.x > e.x && x(autre.x) - x(e.x) < 34)) {
        continue;   // trop près de l'événement suivant sur un petit écran : l'année n'est pas écrite
      }
      // Sur une pente, l'année est décalée du côté où la courbe est plus basse, pour ne pas la toucher
      const monte = prix[e.x - 1] < prix[e.x] && prix[e.x] < prix[e.x + 1];
      const descend = prix[e.x - 1] > prix[e.x] && prix[e.x] > prix[e.x + 1];
      const decalage = monte ? -8 : descend ? 20 : 0;
      tracer(svg, "text", { class: `${classe}-texte${creux ? " creux" : ""}`, x: x(e.x) + decalage, y: y(prix[e.x]) + (creux ? 24 : -13), "text-anchor": "middle" }, e.x);
    }
    tracer(svg, "circle", { class: "repere-rond", cx: px, cy: py, r: 8 });
  }

  // --- Cadrans ---

  const lectures = cadrans.map((c) => {
    const valeur = creer("p", { class: "valeur" });
    const bloc = creer("div", { class: c.suit ? "cadran suit" : "cadran" }, creer("p", { class: "nom" }, c.nom), valeur);
    const marquer = miniCourbe(bloc, { points: c.points, couleur: c.suit ? "var(--vert-clair)" : "var(--gris-clair)", zero: c.points.some((p) => p.y < 0), hauteur: 76 });
    bloc.append(creer("p", { class: "lien" }, c.suit ? "Suit le baril" : "Lien non démontré"));
    document.getElementById("nappe-cadrans").append(bloc);
    return (annee) => {
      const point = c.points.find((p) => p.x === annee);
      valeur.replaceChildren(...(point ? c.ecrire(point.y) : [creer("small", {}, "pas de donnée")]));
      bloc.classList.toggle("vide", !point);
      marquer(annee);
    };
  });

  function phraseAnnee(annee) {
    const evenement = evenements.find((e) => e.x === annee);
    if (evenement) {
      return [creer("strong", { class: evenement.choc ? "choc" : "" }, evenement.nom + "."), " " + typographie(evenement.description)];
    }
    const ecart = Math.round((prix[annee] / prix[annee - 1] - 1) * 100);
    const sens = ecart > 0 ? `monte de ${ecart} %` : ecart < 0 ? `baisse de ${-ecart} %` : "ne bouge presque pas";
    return [typographie(`Le prix moyen ${sens} par rapport à ${annee - 1}.`)];
  }

  let anneeLue = null;
  function lireAnnee() {
    const annee = Math.round(position);
    if (annee === anneeLue) {
      return;
    }
    anneeLue = annee;
    curseur.value = annee;
    curseur.setAttribute("aria-valuetext", `${annee}, ${nombre(prix[annee])} dollars le baril`);
    document.getElementById("nappe-chiffre").textContent = annee;
    document.getElementById("nappe-prix").textContent = typographie(`${nombre(prix[annee], 1)} dollars le baril`);
    document.getElementById("nappe-texte").replaceChildren(...phraseAnnee(annee));
    lectures.forEach((lire) => lire(annee));
  }

  // --- Lecture automatique ---

  function arreter() {
    cancelAnimationFrame(animation);
    animation = null;
    coule = NAPPE_FIN;
    bouton.textContent = "Rejouer de 1970 à 2025";
    bouton.classList.remove("en-cours");
  }

  function jouer() {
    const depart = performance.now();
    bouton.textContent = "Arrêter";
    bouton.classList.add("en-cours");
    const avancer = (maintenant) => {
      position = Math.min(NAPPE_DEBUT + Math.max(0, maintenant - depart) / DUREE_PAR_ANNEE, NAPPE_FIN);
      coule = position;
      lireAnnee();
      if (position < NAPPE_FIN) {
        animation = requestAnimationFrame(avancer);
      } else {
        arreter();
      }
      dessiner();
    };
    animation = requestAnimationFrame(avancer);
  }

  function allerA(annee) {
    arreter();
    position = Math.max(NAPPE_DEBUT, Math.min(annee, NAPPE_FIN));
    lireAnnee();
    dessiner();
  }

  curseur.addEventListener("input", () => allerA(Number(curseur.value)));
  bouton.addEventListener("click", () => {
    if (animation === null) {
      jouer();
    } else {
      arreter();
      dessiner();
    }
  });
  // À la souris, on lit la courbe en la survolant. Pas pendant la lecture automatique.
  zone.addEventListener("pointermove", (evenement) => {
    if (animation === null && x) {   // x n'existe qu'après le premier dessin
      allerA(Math.round(NAPPE_DEBUT + (evenement.clientX - zone.getBoundingClientRect().left - x(NAPPE_DEBUT))
        / (x(NAPPE_FIN) - x(NAPPE_DEBUT)) * (NAPPE_FIN - NAPPE_DEBUT)));
    }
  });
  // Quand la largeur change ou quand on revient sur l'accueil, le dessin est refait
  new ResizeObserver(() => dessiner()).observe(zone);

  for (let annee = NAPPE_DEBUT; annee <= NAPPE_FIN; annee += 10) {
    const texte = creer("span", {}, String(annee));
    texte.style.left = `${(annee - NAPPE_DEBUT) / (NAPPE_FIN - NAPPE_DEBUT) * 100}%`;
    document.getElementById("nappe-decennies").append(texte);
  }

  lireAnnee();
  arreter();
  // Le pétrole coule une fois au chargement, sauf si le visiteur a demandé moins d'animations
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    jouer();
  }
}
