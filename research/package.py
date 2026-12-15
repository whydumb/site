"""Rebuild the portable QTrace page using its bundled archive or a new archive."""
import base64
import gzip
import json
import re
from pathlib import Path
from sys import argv

here = Path(__file__).parent
output = here.parent / "index.html"
if len(argv) > 1:
    archive = json.loads(Path(argv[1]).read_bytes())
    archive["seed"] = json.loads(Path(argv[2]).read_bytes())
    data = json.dumps(archive, ensure_ascii=False, separators=(",", ":")).encode()
    encoded = base64.b64encode(gzip.compress(data, mtime=0)).decode()
else:
    encoded = re.search(r'id="history-payload">([^<]+)', output.read_text())[1]

html = (here / "template.html").read_text()
css = "\n".join((here / name).read_text() for name in ["base.css", "explorer.css"])
script = (here / "explorer.js").read_text()
output.write_text(html.replace("/*STYLE*/", css).replace("/*ARCHIVE*/", encoded).replace("/*SCRIPT*/", script))
