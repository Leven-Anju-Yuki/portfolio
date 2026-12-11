// =====================================================================
// AFFICHAGE LOCAL DES README
// =====================================================================
// Le README et ses petites images sont copiés dans projects-config.json
// depuis le dashboard. Le visiteur n'a donc pas besoin d'ouvrir GitHub.
// =====================================================================

let currentReadmeProject = null;

document.addEventListener("DOMContentLoaded", async () => {
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get("project") || "";
    const title = document.getElementById("readme-title");
    const description = document.getElementById("readme-description");
    const tags = document.getElementById("readme-tags");
    const content = document.getElementById("readme-content");

    const published = await loadPublishedConfig();
    const draft = loadDraftConfig(published);
    const config = consolidateMergedProjects(draft || published);
    const project = (config.projects || []).find(item =>
        [item.id, item.repository].some(value => value && String(value).toLowerCase() === projectId.toLowerCase())
    );

    if (!project) {
        title.textContent = "Projet introuvable";
        content.innerHTML = "<p>Cette présentation n’existe pas dans la configuration publiée.</p>";
        return;
    }

    currentReadmeProject = project;

    document.title = `${project.title || project.repository} - Portfolio`;
    title.textContent = project.title || project.repository || "Projet";
    description.textContent = project.description || "";
    tags.innerHTML = (project.languages || []).map(language =>
        `<span style="--language-color:${languageColor(language)}">${esc(language)}</span>`
    ).join("");

    const publishedReadme = (published?.projects || []).find(item =>
        item.repository === project.repository && item.readmePath === project.readmePath
    );
    const readme = project.readmeMarkdown?.trim() ? project : publishedReadme;
    if (!readme?.readmeMarkdown?.trim()) {
        content.innerHTML = "<p>La présentation de ce projet sera bientôt disponible.</p>";
        displayProjectCover(project, content);
        return;
    }

    content.innerHTML = renderSafeMarkdown(readme.readmeMarkdown, readme);
    displayProjectCover(project, content);
});




// Corrige les chemins des images du portfolio maintenant que readme.html
// se trouve dans le dossier Projet_qui_ne_sont_pas_en_lien.
function resolvePortfolioImageUrl(originalUrl) {
    const url = String(originalUrl || "").trim();

    if (!url) {
        return "";
    }

    // Les liens Internet, data et blob fonctionnent déjà tels quels.
    if (/^(https?:|data:|blob:)/i.test(url)) {
        return url;
    }

    // Retire ./ ou / au début pour obtenir un chemin propre.
    const cleanUrl = url
        .replace(/^\.?\//, "")
        .replace(/^\//, "");

    // Les images du portfolio sont un niveau au-dessus de readme.html.
    if (cleanUrl.startsWith("assets/")) {
        return `../${cleanUrl}`;
    }

    return url;
}

function waitForReadmeImage(image) {
    if (image.complete) return Promise.resolve(image.naturalWidth > 0);

    return new Promise(resolve => {
        const finish = () => {
            image.removeEventListener("load", finish);
            image.removeEventListener("error", finish);
            resolve(image.naturalWidth > 0);
        };
        image.addEventListener("load", finish);
        image.addEventListener("error", finish);
        image.loading = "eager";
    });
}

// Utilise l'image de la carte si le README ne contient aucune image qui s'affiche.
async function displayProjectCover(project, content) {
    const container = document.getElementById("readme-cover-container");
    const image = document.getElementById("readme-cover");

    if (!container || !image) return;

    const imageUrl = String(project?.image || "").trim();

    if (!imageUrl) return;

    for (const inlineImage of content.querySelectorAll("img")) {
        if (!inlineImage.getClientRects().length || getComputedStyle(inlineImage).visibility !== "visible") continue;
        if (await waitForReadmeImage(inlineImage)) return;
    }

    image.alt = `Illustration du projet ${project.title || project.repository || ""}`;
    image.src = resolvePortfolioImageUrl(imageUrl);
    if (await waitForReadmeImage(image)) container.hidden = false;
}

// Retrouve une image relative qui a été copiée par le dashboard.
function resolveReadmeImage(project, originalUrl) {
    const clean = String(originalUrl || "").trim();
    if (!clean) return "";
    if (/^(https?:|data:)/i.test(clean)) return clean;

    const assets = project.readmeAssets || {};
    if (assets[clean]) return assets[clean];

    if (typeof resolveRepositoryRelativePath === "function") {
        const resolved = resolveRepositoryRelativePath(project.readmePath || "", clean);
        if (assets[resolved]) return assets[resolved];
    }

    return "";
}

// Fabrique une balise image sûre. Si l'image privée n'a pas été copiée,
// un message clair est affiché à la place d'une image cassée.
function renderReadmeImage(project, url, alt = "", width = "") {
    const source = resolveReadmeImage(project, url);
    if (!source) {
        return `<span class="readme-image-note">${esc(alt || "Image du README")} — image indisponible.`;
    }

    const numericWidth = String(width || "").match(/^\d{1,4}$/)?.[0];
    const widthAttribute = numericWidth ? ` style="max-width:${numericWidth}px"` : "";
    return `<img class="readme-inline-image" src="${esc(source)}" alt="${esc(alt)}" loading="lazy"${widthAttribute}>`;
}

// Convertit le Markdown présent à l'intérieur d'une ligne de texte.
function renderInlineMarkdown(text, project) {
    const placeholders = [];
    const protect = html => {
        const token = `@@README-TOKEN-${placeholders.length}@@`;
        placeholders.push(html);
        return token;
    };

    let prepared = String(text || "").replace(
        /`([^`]+)`|!\[([^\]]*)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g,
        (_, code, alt, url) => protect(code === undefined
            ? renderReadmeImage(project, url, alt)
            : `<code>${esc(code)}</code>`)
    );

    // On protège tout le reste avant de créer les balises autorisées.
    prepared = esc(prepared)
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/__([^_]+)__/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>")
        .replace(/_([^_]+)_/g, "<em>$1</em>")
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
            '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<span class="readme-relative-link">$1</span>');

    placeholders.forEach((html, index) => {
        prepared = prepared.replace(`@@README-TOKEN-${index}@@`, () => html);
    });

    return prepared;
}

// Autorise uniquement les quelques balises HTML souvent utilisées dans les README.
function renderAllowedHtmlLine(line, project) {
    const trimmed = line.trim();

    if (/^<p\b[^>]*align=["']?center["']?[^>]*>$/i.test(trimmed)) {
        return '<div class="readme-center">';
    }
    if (/^<\/p>$/i.test(trimmed)) return "</div>";
    if (/^<br\s*\/?>$/i.test(trimmed)) return "<br>";

    const image = trimmed.match(/^<img\b([^>]*)>$/i);
    if (image) {
        const attributes = image[1];
        const src = attributes.match(/\bsrc=["']([^"']+)["']/i)?.[1] || "";
        const alt = attributes.match(/\balt=["']([^"']*)["']/i)?.[1] || "";
        const width = attributes.match(/\bwidth=["']?(\d+)["']?/i)?.[1] || "";
        return renderReadmeImage(project, src, alt, width);
    }

    return null;
}

function splitReadmeTableRow(line) {
    const cells = [""];
    let hasSeparator = false;
    for (const part of line.trim().match(/\\.|[^\\|]+|[\\|]/g) || []) {
        if (part === "|") {
            hasSeparator = true;
            cells.push("");
        } else {
            cells[cells.length - 1] += part === "\\|" ? "|" : part;
        }
    }

    if (!hasSeparator) return null;
    if (cells[0] === "") cells.shift();
    if (cells[cells.length - 1] === "") cells.pop();
    return cells.map(cell => cell.trim());
}

function renderReadmeTable(lines, start, project) {
    const headers = splitReadmeTableRow(lines[start]);
    if (!headers?.length) return null;

    const delimiter = lines[start + 1]?.trim() || "";
    const columns = splitReadmeTableRow(delimiter) || [delimiter];
    if (headers.length !== columns.length || !columns.every(column => /^:?-+:?$/.test(column))) {
        return null;
    }

    const alignments = columns.map(column => {
        if (column.endsWith(":")) return column.startsWith(":") ? "center" : "right";
        return "left";
    });
    const renderCells = (cells, tag) => alignments.map((alignment, index) =>
        `<${tag}${tag === "th" ? ' scope="col"' : ""} class="readme-align-${alignment}">${renderInlineMarkdown(cells[index], project)}</${tag}>`
    ).join("");

    const rows = [];
    let next = start + 2;
    for (; next < lines.length; next++) {
        if (/^\s*(?:```|~~~|#{1,6}\s|>|[-+*]\s|\d+[.)]\s)/.test(lines[next])) break;
        const cells = splitReadmeTableRow(lines[next]);
        if (!cells) break;
        rows.push(`<tr>${renderCells(cells, "td")}</tr>`);
    }

    const body = rows.length ? `<tbody>${rows.join("")}</tbody>` : "";
    return {
        html: `<div class="readme-table-wrapper" tabindex="0" role="region" aria-label="Tableau du README"><table><thead><tr>${renderCells(headers, "th")}</tr></thead>${body}</table></div>`,
        next
    };
}

// Transforme le README en HTML sans exécuter de script ni de code dangereux.
function renderSafeMarkdown(markdown, project) {
    const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
    const html = [];
    let inCode = false;
    let code = [];
    let listType = "";

    function closeList() {
        if (listType) html.push(`</${listType}>`);
        listType = "";
    }

    for (let index = 0; index < lines.length; index++) {
        const line = lines[index];

        if (line.startsWith("```")) {
            closeList();
            if (!inCode) {
                inCode = true;
                code = [];
            } else {
                html.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
                inCode = false;
            }
            continue;
        }

        if (inCode) {
            code.push(line);
            continue;
        }

        const allowedHtml = renderAllowedHtmlLine(line, project);
        if (allowedHtml !== null) {
            closeList();
            html.push(allowedHtml);
            continue;
        }

        if (!line.trim()) {
            closeList();
            continue;
        }

        const heading = line.match(/^(#{1,6})\s+(.+)$/);
        if (heading) {
            closeList();
            const level = heading[1].length;
            html.push(`<h${level}>${renderInlineMarkdown(heading[2], project)}</h${level}>`);
            continue;
        }

        const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
        if (unordered) {
            if (listType !== "ul") {
                closeList();
                listType = "ul";
                html.push("<ul>");
            }
            html.push(`<li>${renderInlineMarkdown(unordered[1], project)}</li>`);
            continue;
        }

        const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
        if (ordered) {
            if (listType !== "ol") {
                closeList();
                listType = "ol";
                html.push("<ol>");
            }
            html.push(`<li>${renderInlineMarkdown(ordered[1], project)}</li>`);
            continue;
        }

        const quote = line.match(/^>\s?(.*)$/);
        if (quote) {
            closeList();
            html.push(`<blockquote>${renderInlineMarkdown(quote[1], project)}</blockquote>`);
            continue;
        }

        if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
            closeList();
            html.push("<hr>");
            continue;
        }

        const table = renderReadmeTable(lines, index, project);
        if (table) {
            closeList();
            html.push(table.html);
            index = table.next - 1;
            continue;
        }

        closeList();
        html.push(`<p>${renderInlineMarkdown(line, project)}</p>`);
    }

    closeList();
    if (inCode) html.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
    return html.join("\n");
}
