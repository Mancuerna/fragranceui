"""Build a reproducible release from the extension runtime files only."""

import argparse
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
FILES = (
    "manifest.json", "content.js", "crypto.js", "styles.css",
    "icons/16.png", "icons/32.png", "icons/48.png", "icons/128.png",
)


def build(tag):
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){2}", version):
        raise SystemExit("Expected a three-part manifest version")
    if tag is not None and tag != f"v{version}":
        raise SystemExit(f"Release tag must match manifest version v{version}")

    required = {"manifest.json", *manifest["icons"].values()}
    for script in manifest["content_scripts"]:
        required.update(script["js"], script["css"])
    if required != set(FILES):
        raise SystemExit("Review the package file list after changing the manifest")

    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    name = f"fragrance-ui-{version}.zip"
    archive = output / name
    with ZipFile(archive, "w") as package:
        for name_in_zip in FILES:
            source = ROOT / name_in_zip
            if source.resolve() != source or not source.is_file():
                raise SystemExit(f"Expected a regular file at {name_in_zip}")
            info = ZipInfo(name_in_zip)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            package.writestr(info, source.read_bytes(), compress_type=ZIP_DEFLATED)

    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (output / f"{name}.sha256").write_text(f"{digest}  {name}\n", encoding="ascii")
    print(f"Built dist/{name} ({digest})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", help="Require a Git tag matching the manifest")
    build(parser.parse_args().tag)
