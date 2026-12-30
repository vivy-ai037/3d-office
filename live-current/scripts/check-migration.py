"""Offline fixture only. No connection to Muse."""
import sqlite3, pathlib, json
root = pathlib.Path(__file__).resolve().parents[1]
db = sqlite3.connect(':memory:')
for path in sorted((root/'drizzle').glob('*.sql')):
    if path.name[:4] <= '0010':
        db.executescript(path.read_text())
db.executescript((root/'seed/seed.sql').read_text())
rows = {name: db.execute('SELECT * FROM '+name).fetchall()
        for name in ('people','tasks','layout','scenes')}
assert len(rows['people']) == 3
layout, active = db.execute('SELECT data,active_scene_id FROM layout').fetchone()
assert active == 11 and len(json.loads(layout)) == 800
for _ in range(2):
    db.executescript((root/'drizzle/0011_office_extensions.sql').read_text())
    for table, records in rows.items():
        assert db.execute('SELECT * FROM '+table).fetchall() == records
    for table in ('office_theme','office_visitors'):
        assert db.execute('SELECT count(*) FROM '+table).fetchone()[0] == 0
print('PASS', {name:len(items) for name,items in rows.items()})
