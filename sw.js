// Service Worker du portfolio.
// Le numéro change à chaque correction importante pour supprimer l'ancien cache.
const CACHE_NAME = "portfolio-v6";

const ASSETS = [
    "./",
    "./index.html",
    "./apropos.html",
    "./Projet_qui_ne_sont_pas_en_lien/readme.html",
    "./admin/dashboard.html",
    "./manifest.json",
    "./manifest.json?v=portfolio",
    "./projects-config.json",
    "./data/pages-locales.json",
    "./assets/image/intro/intro.css?v=1",
    "./assets/image/intro/intro.js?v=1",
    "./assets/image/intro/attente.png",
    "./assets/image/intro/fin.png",
    "./assets/js/portfolio-common.js?v=20261202-cadres",
    "./assets/js/portfolio-index.js?v=20261203-intro",
    "./assets/js/filtre.js?v=20261202-recherche",
    "./assets/css/bootstrap.min.css",
    "./assets/css/header.css",
    "./assets/css/style accueil.css?v=20261203-apercus",
    "./assets/css/style accueil.css",
    "./assets/css/readme.css",
    "./assets/css/dashboard.css",
    "./assets/image/portfolio-icone-512.png",
    "./assets/image/portfolio-icone-192.png",
    "./assets/image/portfolio-icone-32.png"
];

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => Promise.allSettled(ASSETS.map(asset => cache.add(asset))))
    );
    self.skipWaiting();
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(keys => Promise.all(
            keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
        ))
    );
    self.clients.claim();
});

self.addEventListener("fetch", event => {
    if (event.request.method !== "GET") return;

    const url = new URL(event.request.url);

    // Les extensions et les services externes restent geres par le navigateur.
    if (!["http:", "https:"].includes(url.protocol) || url.origin !== self.location.origin) return;

    if (url.pathname.includes("/admin/")) {
        event.respondWith(fetch(event.request, { cache: "no-store" }));
        return;
    }

    const isCatalog = url.pathname.endsWith("/projects-config.json");
    const key = isCatalog ? `${url.origin}${url.pathname}` : event.request;
    const networkOptions = isCatalog || url.pathname.includes("/assets/js/") ? { cache: "no-store" } : {};

    event.respondWith(
        caches.open(CACHE_NAME).then(async cache => {
            // Le GIF, volumineux, entre dans le cache au premier affichage.
            if (url.pathname.endsWith("/assets/image/intro/az-entree.gif")) {
                const cached = await cache.match(key);
                if (cached) return cached;
            }
            return fetch(event.request, networkOptions)
            .then(response => {
                if (response.ok && response.status !== 206) {
                    const copy = response.clone();
                    event.waitUntil(
                        cache.put(key, copy)
                            .catch(error => console.warn("Cache du portfolio indisponible :", error))
                    );
                }
                return response;
            })
            .catch(async () => (await cache.match(key)) || Response.error());
        })
    );
});
