# 3D Office server

Zero-dependency Node server that adds the three shared features to the
static page:

1. Persistent shared task board (`GET/POST /api/tasks`)
2. Live CEO/COO quota + working status sync (`GET/POST /api/status`,
   working state expires after 5 minutes without an update)
3. Visitor presence heartbeat (`POST /api/presence`, 30 second window)

## Run

```sh
node server/server.js        # PORT env var, default 8787
```

Open `http://localhost:8787/`. Data persists to `server/data.json`
(created on first write, gitignored).

The page auto-detects the API on the same origin. When the page is hosted
elsewhere (for example GitHub Pages), point it at a deployed server with
`?api=https://your-server.example`. Without a server the page falls back
to local tasks and `status.json`, as before.

## Update a Muse status

```sh
curl -X POST localhost:8787/api/status -H 'Content-Type: application/json' \
  -d '{"who":"leo","quota":100,"working":true}'
```
