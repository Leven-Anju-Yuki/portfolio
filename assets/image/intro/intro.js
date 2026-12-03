(() => {
    const base = new URL(".", document.currentScript.src);
    const root = document.getElementById("portfolio-intro");
    const boot = window.portfolioIntroBoot;
    let started = false;

    window.PortfolioIntro = { start };

    async function start({ ready = Promise.resolve() } = {}) {
        if (started || !root?.isConnected || !boot) return;
        started = true;

        const scene = root.querySelector(".portfolio-intro__stage img");
        const stage = scene.parentElement;
        const progress = root.querySelector("[role=progressbar]");
        const fill = progress.firstElementChild;
        const skip = root.querySelector("button");
        const motion = matchMedia("(prefers-reduced-motion: reduce)");
        if (motion.matches) {
            boot.finish();
            return;
        }

        const previousFocus = document.activeElement;
        const siblings = [...document.body.children].filter(element =>
            element !== root && !element.inert && !element.matches("script")
        );
        siblings.forEach(element => { element.inert = true; });
        skip.focus({ preventScroll: true });

        const abort = new AbortController();
        const timers = [];
        const objectUrls = [];
        const finishForMotion = event => { if (event.matches) boot.finish(); };
        motion.addEventListener("change", finishForMotion);
        root.addEventListener("portfolio:intro-close", () => {
            abort.abort();
            timers.forEach(clearTimeout);
            objectUrls.forEach(url => URL.revokeObjectURL(url));
            siblings.forEach(element => { element.inert = false; });
            motion.removeEventListener("change", finishForMotion);
            if (previousFocus !== document.body) previousFocus?.focus({ preventScroll: true });
        }, { once: true });

        let completed = 0;
        function countReady(promise) {
            return promise.then(result => {
                if (!abort.signal.aborted) {
                    completed += 1;
                    const value = completed * 25;
                    progress.setAttribute("aria-valuenow", value);
                    fill.style.width = `${value}%`;
                }
                return result;
            });
        }

        function decodeImage(source) {
            const image = new Image();
            image.src = source;
            return image.decode();
        }

        try {
            const gif = fetch(new URL("az-entree.gif", base), { signal: abort.signal }).then(async response => {
                if (!response.ok) throw new Error(`GIF HTTP ${response.status}`);
                const blob = await response.blob();
                if (abort.signal.aborted) return null;
                const probe = URL.createObjectURL(blob);
                try {
                    await decodeImage(probe);
                    return blob;
                } finally {
                    URL.revokeObjectURL(probe);
                }
            });

            const [, animation] = await Promise.all([
                countReady(scene.decode()),
                countReady(gif),
                countReady(decodeImage(new URL("fin.png", base).href)),
                countReady(Promise.resolve(ready))
            ]);
            if (abort.signal.aborted) return;

            const animated = new Image();
            const source = URL.createObjectURL(animation);
            objectUrls.push(source);
            animated.alt = "";
            animated.addEventListener("error", () => boot.finish(), { once: true });
            animated.addEventListener("load", () => {
                if (abort.signal.aborted) return;
                scene.replaceWith(animated);
                progress.hidden = true;
                timers.push(setTimeout(openCurtain, 4400));
            }, { once: true });
            animated.src = source;
        } catch (error) {
            if (!abort.signal.aborted) {
                console.warn("Introduction ignorée :", error);
                boot.finish();
            }
        }

        function openCurtain() {
            const panels = ["left", "right"].map(side => {
                const panel = document.createElement("div");
                panel.className = `portfolio-intro__curtain portfolio-intro__curtain--${side}`;
                return panel;
            });
            panels[1].addEventListener("animationend", () => boot.finish(true), { once: true });
            root.prepend(...panels);
            stage.remove();
            root.classList.add("is-opening");
            timers.push(setTimeout(() => boot.finish(true), 1000));
        }
    }

    if (boot && window.portfolioProjectsReady) {
        start({ ready: window.portfolioProjectsReady }).catch(error => {
            console.warn("Introduction ignorée :", error);
            boot.finish();
        });
    } else {
        boot?.finish();
    }
})();
