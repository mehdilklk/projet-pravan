/*
 * api.js : appels AJAX vers notre API REST, avec fetch.
 * Toutes les réponses ont la forme {data, meta} ou {erreur: {code, message}}.
 */

// Réponses déjà reçues : revenir sur un onglet ne refait pas la requête.
const reponsesRecues = {};

async function lireApi(chemin) {
  if (reponsesRecues[chemin]) {
    return reponsesRecues[chemin];
  }

  let reponse;
  let contenu;
  try {
    reponse = await fetch(chemin);
    contenu = await reponse.json();
  } catch (erreur) {
    // fetch échoue si le serveur est arrêté, json() si la réponse n'est pas du JSON
    throw new Error("Le serveur ne répond pas. Vérifiez que Flask est lancé, puis réessayez.");
  }
  if (!reponse.ok) {
    throw new Error(contenu.erreur.message);
  }

  reponsesRecues[chemin] = contenu;
  return contenu;
}
