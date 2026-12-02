// =====================================================================
// NOTES PERSONNELLES
// Fait apparaître de petits lapins lorsque je clique sur une page.
// Notes simples pour comprendre rapidement le rôle du fichier lors d’une future reprise.
// =====================================================================

(function () {
    const BUNNIES = ['🐰', '🐇'];
    let cooldown = false;

// Crée un petit lapin animé à la position du clic.
    function createBunny(x, y) {
        const bunny = document.createElement('span');
        bunny.className = 'click-bunny';
        bunny.textContent = BUNNIES[Math.floor(Math.random() * BUNNIES.length)];

        const offsetX = (Math.random() - 0.5) * 80;
        const offsetY = (Math.random() - 0.5) * 40;
        const rotate = (Math.random() - 0.5) * 40;
        const duration = 1200 + Math.random() * 600;

        bunny.style.left = `${x + offsetX}px`;
        bunny.style.top = `${y + offsetY}px`;
        bunny.style.setProperty('--bunny-rotate', `${rotate}deg`);
        bunny.style.animationDuration = `${duration}ms`;

        document.body.appendChild(bunny);
        setTimeout(() => bunny.remove(), duration);
    }

// Fait apparaître plusieurs lapins avec un léger décalage.
    function burstBunnies(x, y, count) {
        for (let i = 0; i < count; i++) {
            setTimeout(() => createBunny(x, y), i * 60);
        }
    }

// Récupère les coordonnées d’un clic de souris ou d’un toucher sur mobile.
    function getPointFromEvent(event) {
        if (event.touches && event.touches[0]) {
            return { x: event.touches[0].clientX, y: event.touches[0].clientY };
        }
        return { x: event.clientX, y: event.clientY };
    }

// Déclenche l’animation de lapins sans en créer trop rapidement.
    function handleInteraction(event) {
        if (cooldown) return;
        const point = getPointFromEvent(event);
        if (!point || typeof point.x !== 'number' || typeof point.y !== 'number') return;
        cooldown = true;
        burstBunnies(point.x, point.y, 3);
        setTimeout(() => { cooldown = false; }, 120);
    }

    document.addEventListener('click', handleInteraction, true);
    document.addEventListener('touchstart', handleInteraction, { passive: true, capture: true });
})();

(function () {
    const pointer = matchMedia("(any-hover: hover) and (any-pointer: fine)");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const assets = new URL("../image/", document.currentScript.src);
    const preferenceKey = "portfolio-cursor";

    async function loadImage(filename) {
        const image = new Image();
        image.src = new URL(filename, assets).href;
        await image.decode();
        image.alt = "";
        return image;
    }

    const setting = document.createElement("label");
    setting.className = "bunny-cursor-setting";
    setting.innerHTML = 'Curseur <select><option value="normal">Normal</option><option value="azazel">Azazel</option></select>';
    const select = setting.querySelector("select");
    try {
        if (localStorage.getItem(preferenceKey) === "azazel") select.value = "azazel";
    } catch { /* Le réglage reste utilisable pendant la visite. */ }

    const cursor = document.createElement("span");
    cursor.className = "bunny-cursor";
    cursor.setAttribute("aria-hidden", "true");
    document.body.append(cursor, setting);

    let images;
    let ready = false;
    let idleTimer;
    let previousX;
    function hideCursor() {
        clearTimeout(idleTimer);
        document.body.classList.remove("has-bunny-cursor");
        cursor.classList.remove("is-running");
        previousX = undefined;
    }

    async function updateCursorSetting() {
        hideCursor();
        setting.hidden = !pointer.matches || reducedMotion.matches;
        if (setting.hidden || select.value !== "azazel" || ready) return;

        try {
            images ??= Promise.all([
                loadImage("https://res.cloudinary.com/dgrszi9wf/image/upload/v1792230120/lapinous/Ouverture_du_jeu/animations/azazel_course__gif_7275ba8e8ba0073b.gif"),
                loadImage("Azazel/lapin-curseur-assis.png")
            ]);
            cursor.replaceChildren(...await images);
            ready = true;
        } catch {
            images = undefined;
            if (select.value === "azazel") {
                select.value = "normal";
                rememberCursorSetting();
            }
        }
    }

    function rememberCursorSetting() {
        try {
            localStorage.setItem(preferenceKey, select.value);
        } catch { /* Le réglage reste utilisable pendant la visite. */ }
    }

    select.addEventListener("change", () => {
        rememberCursorSetting();
        updateCursorSetting();
    });

    document.addEventListener("pointermove", event => {
        if (event.pointerType !== "mouse" || !ready || setting.hidden || select.value !== "azazel") return;
        if (setting.contains(event.target)) {
            hideCursor();
            return;
        }
        if (previousX !== undefined && event.clientX !== previousX) {
            cursor.classList.toggle("is-facing-left", event.clientX < previousX);
        }
        previousX = event.clientX;
        cursor.style.left = `${event.clientX}px`;
        cursor.style.top = `${event.clientY}px`;
        cursor.classList.add("is-running");
        document.body.classList.add("has-bunny-cursor");
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => cursor.classList.remove("is-running"), 180);
    }, { passive: true });

    document.documentElement.addEventListener("pointerleave", hideCursor);
    document.addEventListener("pointerdown", event => {
        if (event.pointerType !== "mouse") hideCursor();
    }, { passive: true });
    document.addEventListener("visibilitychange", hideCursor);
    window.addEventListener("blur", hideCursor);
    pointer.addEventListener("change", updateCursorSetting);
    reducedMotion.addEventListener("change", updateCursorSetting);
    updateCursorSetting();
})();
