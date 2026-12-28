# Builds src/changelog.json: every released version's notes (from the repo's tags) and the one being released.
import subprocess, json, sys
repo, cur, out = sys.argv[1], sys.argv[2], sys.argv[3]
subprocess.run(['git', '-C', repo, 'fetch', '-q', '--tags'], check=False)
tags = subprocess.run(['git', '-C', repo, 'tag', '--sort=-v:refname'], capture_output=True, text=True).stdout.split()
notes = open(cur).read(); v = notes.split('\n', 1)[0].replace('# Combat+', '').strip()
rel = [{'version': v, 'notes': notes}]
for t in tags:
    if t == v: continue
    r = subprocess.run(['git', '-C', repo, 'show', f'{t}:release-notes.md'], capture_output=True, text=True)
    if r.returncode == 0: rel.append({'version': t, 'notes': r.stdout})
json.dump({'releases': rel}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
# CHANGELOG.md beside it, at the repository's top: Atlas's updates window reads a newer release's notes from it
# ("## x.y.z" each; a "##" that is no version ends one, so a version's own headings go down a level)
import os, re
md = ['# Combat+ changelog', '']
for r in rel:
    body = re.sub(r'^#\s+Combat\+[^\n]*\n+', '', r['notes'].strip())
    body = re.sub(r'(?m)^#{1,2}(?=\s)', '###', body)
    md += [f"## {r['version']}", '', body.strip(), '']
open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(out))), 'CHANGELOG.md'), 'w').write('\n'.join(md))
print(len(rel), 'versions,', v, 'newest')
