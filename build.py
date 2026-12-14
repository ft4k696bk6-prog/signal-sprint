from pathlib import Path
base=Path(__file__).parent
doc=(base/'src/game.html').read_text(encoding='utf-8')
for part in ['engine','controller']:
    doc=doc.replace('/* '+part.upper()+' */',(base/('src/'+part+'.js')).read_text(encoding='utf-8'))
(base/'index.html').write_text(doc,encoding='utf-8')
