// =====================================================================
// CONSTRUCTION AUTOMATIQUE DES CARTES DE L’INDEX
// =====================================================================
// Les projets gardent leur catégorie technique (filtres) et possèdent
// désormais un deuxième classement destiné uniquement à la présentation :
// Projets phares, Outils utiles ou Défis & expérimentations.
// =====================================================================

function mentionsOiseTourisme(...values) {
    return values.some(value => /\boise[\s_–—-]+tourisme\b/i.test(String(value || "").replaceAll("&nbsp;", " ")));
}

async function isOiseTourismeProject(project, repo) {
    if (mentionsOiseTourisme(project.id, project.repository, project.title, project.description,
        project.readmeMarkdown, ...(project.topics || []), repo?.description, ...(repo?.topics || []))) return true;

    if (!project.localPage) return false;
    try {
        const url = new URL(project.localPage, PORTFOLIO_ROOT_URL);
        if (url.origin !== location.origin) return false;
        const response = await fetch(url);
        if (!response.ok) return false;
        const page = new DOMParser().parseFromString(await response.text(), "text/html");
        page.querySelectorAll("script, style, nav, footer").forEach(element => element.remove());
        return mentionsOiseTourisme(page.title, page.body.textContent);
    } catch {
        return false;
    }
}

async function loadLocalPageDates() {
    try {
        const response = await fetch(new URL("data/pages-locales.json", PORTFOLIO_ROOT_URL), { cache: "no-cache" });
        if (!response.ok) return new Map();
        const { pages } = await response.json();
        return new Map(pages.map(page => [page.path, page]));
    } catch {
        return new Map();
    }
}

window.portfolioProjectsReady = new Promise(resolve => {
    document.addEventListener("DOMContentLoaded", () => resolve(renderPortfolioProjects()), { once: true });
});

async function renderPortfolioProjects() {
    const section = document.querySelector("section.row.justify-content-center");
    if (!section) return;
    section.id = "projects-grid";
    section.addEventListener("error", event => {
        const image = event.target;
        if (!image.matches?.(".portfolio-project-card .projet")) return;
        const placeholder = image.nextElementSibling;
        if (!placeholder?.matches(".project-preview-unavailable")) return;
        if (image.src !== PORTFOLIO_WORK_GIF) {
            image.src = PORTFOLIO_WORK_GIF;
            return;
        }
        image.hidden = true;
        placeholder.hidden = false;
    }, true);
    const oiseTourismeOnly = section.dataset.projectCollection === "oise-tourisme";

    try {
        const [published, localPageDates] = await Promise.all([loadPublishedConfig(), loadLocalPageDates()]);
        const draft = loadDraftConfig(published);
        const config = consolidateMergedProjects(draft || published);
        const token = sessionStorage.getItem(PORTFOLIO_TOKEN_KEY) || "";

        let repos = [];
        try { repos = await fetchRepositories(token, false); }
        catch (error) { console.warn("GitHub indisponible, utilisation de la configuration enregistrée.", error); }

        const repoMap = new Map(repos.map(repo => [repo.name.toLowerCase(), repo]));
        const groups = { featured: [], useful: [], experiments: [] };

        if (!config.projects?.length) throw new Error("Catalogue indisponible");
        let projects = config.projects.filter(project => project.visible !== false);
        if (oiseTourismeOnly) {
            const matches = await Promise.all(projects.map(project =>
                isOiseTourismeProject(project, repoMap.get((project.repository || "").toLowerCase()))
            ));
            projects = projects.filter((project, index) => matches[index] && project.id !== section.dataset.featuredProject);
        }

        for (const project of projects) {

            const repo = repoMap.get((project.repository || "").toLowerCase()) || {
                name: project.repository || project.title,
                full_name: `${config.githubUser || PORTFOLIO_GITHUB_USER}/${project.repository || project.id}`,
                html_url: project.repository ? `https://github.com/${config.githubUser || PORTFOLIO_GITHUB_USER}/${project.repository}` : "#",
                homepage: project.publicUrl || "",
                owner: { avatar_url: "./assets/image/portfolio-icone-192.png" },
                _languages: Object.fromEntries((project.languages || []).map(language => [language, 1]))
            };

            const languages = [...new Set(project.languages || Object.keys(repo._languages || {}))];
            const primary = primaryProjectCategory(repo, project);
            const category = primary.category;
            const href = destination(repo, project);
            const opensNewTab = /^https?:/.test(href)
                && project.destination !== "readme"
                && href !== localReadmeUrl(project);
            const image = projectImage(repo, project);
            const portfolioSection = project.portfolioSection || inferPortfolioSection(repo, project);
            const languageTags = languages.length
                ? `<div class="project-tags">${languages.map(language => `<span style="--language-color:${languageColor(language)}">${esc(language)}</span>`).join("")}</div>`
                : "";

            const cardBadges = [];
            const projectDates = renderProjectDates(project, repo, false, localPageDates.get(project.localPage));

            if (portfolioSection === "featured") {
                cardBadges.push('<span class="featured-project-badge">⭐ Projet phare</span>');
            }

            // La validation de diplôme est une information complémentaire.
            // Elle ne change ni la catégorie technique ni le groupe d'accueil.
            if (project.diplomaValidation === true) {
                cardBadges.push('<span class="diploma-project-badge">🎓 Validation de diplôme</span>');
            }

            const card = `<aside class="portfolio-project-card col-12 col-lg-3 ${esc(category)} ${portfolioSection === "featured" ? "is-featured" : ""}"
                data-category="${esc(category)}"
                data-category-label="${esc(primary.label)}"
                data-project-id="${esc(project.id || project.repository)}"
                data-repository="${esc(project.repository || "")}"
                data-portfolio-section="${esc(portfolioSection)}">
                <center>
                    ${cardBadges.length ? `<div class="project-context-badges">${cardBadges.join("")}</div>` : ""}
                    <div class="cadre-container">
                        <img class="projet" src="${esc(image)}" alt="Aperçu ${esc(project.title || repo.name)}" loading="lazy">
                        <span class="project-preview-unavailable" hidden>Aperçu indisponible</span>
                    </div>
                    <h2>${esc(project.title || repo.name.replaceAll("-", " "))}</h2>
                    ${languageTags}
                    ${projectDates ? `<p class="project-dates">${projectDates}</p>` : ""}
                    <a class="bouton project-card-link" href="${esc(href)}" ${opensNewTab ? 'target="_blank" rel="noopener noreferrer"' : ""}>Voir plus</a>
                </center>
            </aside>`;

            (groups[portfolioSection] || groups.experiments).push(card);
        }

        const descriptions = {
            featured: "Mes projets les plus complets, récents ou représentatifs de mes compétences actuelles.",
            useful: "Des outils conçus pour simplifier un besoin concret et rendre le numérique plus accessible.",
            experiments: "Des projets réalisés pour apprendre, tester une technologie, créer et me challenger."
        };

        const order = ["featured", "useful", "experiments"];
        if (oiseTourismeOnly) {
            section.innerHTML = projects.length
                ? `<div class="portfolio-section-grid">${order.flatMap(key => groups[key]).join("")}</div>`
                : "<p>Aucun autre projet Oise Tourisme trouvé pour le moment.</p>";
            return;
        }
        section.innerHTML = order
            .filter(key => groups[key].length)
            .map(key => `
                <div class="portfolio-section" data-section="${key}">
                    <div class="portfolio-section-heading">
                        <h2>${PORTFOLIO_SECTION_META[key].icon} ${PORTFOLIO_SECTION_META[key].label}</h2>
                        <p>${descriptions[key]}</p>
                    </div>
                    <div class="portfolio-section-grid">${groups[key].join("")}</div>
                </div>
            `).join("");

        window.currentCategory = "all";

        if (typeof initialiseProjectSearchAndFilters === "function") {
            initialiseProjectSearchAndFilters();
        }
    } catch (error) {
        if (oiseTourismeOnly) section.innerHTML = "<p>Impossible de charger les projets pour le moment.</p>";
        console.warn("Cartes dynamiques indisponibles, conservation des cartes HTML.", error);
    }
}
