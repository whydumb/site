"""Bundle the research layer and data into the site's standalone HTML."""
import base64,gzip
from pathlib import Path
from sys import argv
base, data, output = map(Path,argv[1:])
here=Path(__file__).parent
html=base.read_text().replace('<button id="scores">점수 기록','<button id="scores">점수 변동')
css=(here/'explorer.css').read_text()
script=(here/'explorer.js').read_text()
encoded=base64.b64encode(gzip.compress(data.read_bytes(),mtime=0)).decode()
loader="""async function loadArchive(){
const bytes=Uint8Array.from(atob(document.getElementById('history-payload').textContent),c=>c.charCodeAt(0))
return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}"""
html=html.replace('</style>',css+'</style>',1)
output.write_text(html.replace('</script></html>','</script><script type="application/octet-stream" id="history-payload">'+encoded+'</script><script>'+loader+'\n;'+script+'</script></html>'))
