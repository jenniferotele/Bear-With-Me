# Bundles the demo into one file (preview.html). Always demo mode.
import pathlib
d = pathlib.Path(__file__).parent
html = (d/'index.html').read_text()
html = html.replace('<link rel="stylesheet" href="styles.css">', '<style>\n'+(d/'styles.css').read_text()+'</style>')
html = html.replace('<script src="config.js"></script>', '<script>window.BWM_CONFIG={};</script>')
import re
html = re.sub(r'<link rel="(icon|apple-touch-icon|manifest)"[^>]*>\n', '', html)
for f in ['questions.js','legal.js','api.js','media.js','app.js']:
    html = html.replace(f'<script src="{f}"></script>', '<script>\n'+(d/f).read_text()+'</script>')
(d/'preview.html').write_text(html)
