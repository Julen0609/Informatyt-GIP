"use client";

const STACK_KEY = "gip_navigation_stack";

// Root hub routes that reset the drill-down stack
const ROOT_ROUTES = [
  "/",
  "/interventions",
  "/clients",
  "/materiel",
  "/catalogue",
  "/stats",
  "/technicians",
  "/settings"
];

function getRootForSubRoute(pathname: string): string {
  if (pathname.startsWith("/interventions")) return "/interventions";
  if (pathname.startsWith("/materiel")) return "/materiel";
  if (pathname.startsWith("/clients")) return "/clients";
  if (pathname.startsWith("/catalogue")) return "/catalogue";
  if (pathname.startsWith("/stats")) return "/stats";
  if (pathname.startsWith("/technicians")) return "/technicians";
  return "/";
}

/**
 * Enregistre et gère la pile de navigation (LIFO).
 * Appelé automatiquement sur chaque changement de route.
 */
export function trackRoute(pathname: string) {
  if (typeof window === "undefined" || !pathname || pathname === "/login") return;

  try {
    const raw = sessionStorage.getItem(STACK_KEY);
    let stack: string[] = raw ? JSON.parse(raw) : [];

    // Si on arrive sur une page racine du menu, on réinitialise la pile à cette racine
    if (ROOT_ROUTES.includes(pathname)) {
      sessionStorage.setItem(STACK_KEY, JSON.stringify([pathname]));
      return;
    }

    // Si la pile était vide, on l'initialise avec la racine de la section puis la sous-page
    if (stack.length === 0) {
      const root = getRootForSubRoute(pathname);
      stack = root !== pathname ? [root, pathname] : [pathname];
      sessionStorage.setItem(STACK_KEY, JSON.stringify(stack));
      return;
    }

    const lastIdx = stack.length - 1;

    // Si la page actuelle est déjà le sommet de la pile (re-render), ne rien faire
    if (stack[lastIdx] === pathname) {
      return;
    }

    // Si la page existe déjà plus bas dans la pile (retour en arrière naturel), tronquer la pile
    const existingIdx = stack.indexOf(pathname);
    if (existingIdx !== -1) {
      stack = stack.slice(0, existingIdx + 1);
    } else {
      // Nouvelle sous-page : empiler
      stack.push(pathname);
    }

    sessionStorage.setItem(STACK_KEY, JSON.stringify(stack));
  } catch (e) {
    console.warn("trackRoute error:", e);
  }
}

/**
 * Réinitialise manuellement la pile (par exemple lors d'un clic explicite dans le menu)
 */
export function resetNavigationStack(rootPath: string) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(STACK_KEY, JSON.stringify([rootPath]));
  } catch (e) {}
}

/**
 * Dépile la page actuelle et navigue vers la page parente précédente sans risque de boucle infinie.
 */
export function handleSmartBack(router: any, defaultFallback: string) {
  if (typeof window === "undefined") {
    router.push(defaultFallback);
    return;
  }

  // 1. Paramètre explicite ?returnUrl= ou ?from=
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const returnUrl = urlParams.get("returnUrl") || urlParams.get("from");
    if (returnUrl && returnUrl.startsWith("/") && returnUrl !== window.location.pathname) {
      router.push(returnUrl);
      return;
    }
  } catch (e) {}

  // 2. Gestion par la pile de navigation active
  try {
    const raw = sessionStorage.getItem(STACK_KEY);
    let stack: string[] = raw ? JSON.parse(raw) : [];

    // Si la pile contient au moins 2 éléments [..., page_précédente, page_actuelle]
    if (stack.length >= 2) {
      // Retirer la page actuelle du sommet
      stack.pop();
      // Récupérer la page précédente
      const targetRoute = stack[stack.length - 1];

      // Sauvegarder la pile mise à jour
      sessionStorage.setItem(STACK_KEY, JSON.stringify(stack));

      if (targetRoute && targetRoute !== window.location.pathname) {
        router.push(targetRoute);
        return;
      }
    }
  } catch (e) {
    console.warn("handleSmartBack stack pop error:", e);
  }

  // 3. Si aucun historique de pile valide, repli vers le fallback par défaut
  resetNavigationStack(defaultFallback);
  router.push(defaultFallback);
}
