from pathlib import Path
import json
import os
import re
import shutil
import subprocess

# Le script part toujours de la racine du portfolio, même s'il est lancé depuis le dossier outils.
ROOT = Path(__file__).resolve().parent.parent
LOCAL_PAGES_DIR = ROOT / "Projet_qui_ne_sont_pas_en_lien"
CARD_IMAGES_DIR = ROOT / "assets" / "image" / "image-accueil"
DATA_DIR = ROOT / "data"


def readable_title(filename: str) -> str:
    """Transforme un nom de fichier en titre simple pour les menus du dashboard."""
    stem = Path(filename).stem
    return re.sub(r"[_-]+", " ", stem).strip()


def find_git() -> str:
    git = shutil.which("git")
    if git:
        return git
    for location in ("LOCALAPPDATA", "ProgramFiles"):
        directory = os.environ.get(location)
        if directory:
            path = Path(directory) / ("Programs/Git/cmd/git.exe" if location == "LOCALAPPDATA" else "Git/cmd/git.exe")
            if path.is_file():
                return str(path)
    raise SystemExit("Git est introuvable. Ajoute Git au PATH pour lire les dates des pages.")


def local_page_dates(git: str, path: str) -> dict[str, str]:
    """Relève le premier et le dernier commit du fichier, en suivant ses renommages."""
    history = subprocess.run(
        [git, "log", "--follow", "-M30%", "--format=%aI", "--", path],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.splitlines()
    if not history:
        return {}
    return {"createdAt": history[-1], "updatedAt": history[0]}


def update_local_pages() -> int:
    """Liste toutes les pages HTML locales afin qu'elles soient proposées dans le dashboard."""
    git = find_git()
    pages = []
    for page in sorted(LOCAL_PAGES_DIR.glob("*.html"), key=lambda path: path.name.lower()):
        path = page.relative_to(ROOT).as_posix()
        pages.append({
            "path": path,
            "title": readable_title(page.name),
            **local_page_dates(git, path),
        })
    (DATA_DIR / "pages-locales.json").write_text(
        json.dumps({"pages": pages}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return len(pages)


def update_card_images() -> int:
    """Liste les images de image-accueil pour éviter de saisir leur chemin à la main."""
    allowed = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
    images = []
    for image in sorted(CARD_IMAGES_DIR.iterdir(), key=lambda path: path.name.lower()):
        if image.is_file() and image.suffix.lower() in allowed:
            images.append({
                "path": f"assets/image/image-accueil/{image.name}",
                "title": readable_title(image.name),
            })
    (DATA_DIR / "images-accueil.json").write_text(
        json.dumps({"images": images}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return len(images)


if __name__ == "__main__":
    DATA_DIR.mkdir(exist_ok=True)
    page_count = update_local_pages()
    image_count = update_card_images()
    print(f"{page_count} page(s) locale(s) et {image_count} image(s) de carte détectée(s).")
