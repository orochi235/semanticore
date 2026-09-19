# Inject page/data.json into page/template.html, giving the Relation Axes artifact page (out/relation-axes.html).
from pathlib import Path
HERE = Path(__file__).resolve().parent
out = HERE.parent / 'out'
out.mkdir(exist_ok=True)
data = (HERE / 'data.json').read_text().replace('</', '<\\/')
(out / 'relation-axes.html').write_text((HERE / 'template.html').read_text().replace('/*DATA*/', data))
print(out / 'relation-axes.html')
