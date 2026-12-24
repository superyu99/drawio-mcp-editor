# Local draw.io Editor assets

The local stdio MCP serves the **official complete draw.io Web Editor** from
`mcp-app-server/vendor/drawio-webapp/` on a shared fixed loopback port (default 41391). The
Editor static webapp is distinct from `viewer-static.min.js` and is not supplied
by the VS Code extension alone.

Neither the repository nor releases include the Editor. To install it once from the repository root with Git, Node.js and Bash:

```bash
bash scripts/bundle-editor.sh
```

The script checks out the pinned upstream `jgraph/drawio` revision, includes its
license/version information, and installs the webapp locally only. Verify that the installation contains
`mcp-app-server/vendor/drawio-webapp/index.html` and `js/app.min.js`.

npm dependencies must still be installed (`npm ci --omit=dev`) or provided by an
authorized offline mirror. No `DRAWIO_EDITOR_DIR` environment setting or
`hediet.vscode-drawio` extension is required when installed at the default path.

Bundling assets fixes *missing Editor files*, not the separate question of
whether a specific Cursor MCP Apps sandbox allows loading the nested localhost
Editor. Validate Edit → Finish editing in your Cursor version.

For complete installation instructions and release notes, see [README.md](README.md).

For v0.1.5, math typesetting in the inline Viewer loads the official math bundle
from the same local resource host: `math4/es5/drawio-mathjax.min.js`.
Verify this file exists alongside `index.html` and `js/app.min.js`.


## Strict offline deployment (v0.1.8)

Node MCP defaults to `DRAWIO_OFFLINE=1`. **No public CDN scripts are used** for
Viewer, ELK, Mermaid or libavoid; the assets must be included in the locally
installed official Editor directory. Startup fails with `DRAWIO_OFFLINE: ...` if
any bundle is missing. The icon search network service is disabled and CDN ETag
checks are skipped. `get_snapshot` uses the remote/local Editor and headless
Chrome on the **same machine**, without any outside network access.

Local stdio checks `http://127.0.0.1:41391/__drawio_health__` and reuses a
compatible Editor or launches one detached copy on connection refusal. Set
`DRAWIO_LOCAL_EDITOR_PORT` to change the port. A conflicting or unresponsive
service disables Edit without choosing a random port. The static host survives
MCP exit; stop it separately before replacing its assets. For foreground use,
run `node mcp-app-server/src/serve-local-editor.js` before starting MCP.

For Remote SSH and Dev Containers, use **client-local** official Editor assets for
Viewer/MathJax/Edit. Start one client-local resource host with
`node mcp-app-server/src/serve-local-editor.js` (default 127.0.0.1:41391),
configure the **remote MCP process** with
`DRAWIO_VIEWER_EDITOR_URL=http://127.0.0.1:41391` and **unset** the old
`DRAWIO_EDITOR_PORT=41391`. Explicit client URLs skip local checks and startup
in stdio. Do not forward the client port. Remote stdio snapshots serve bundled
assets through Chrome DevTools interception on demand, without a separate
Editor HTTP listener. Chrome still uses a temporary loopback debugging port.

Keep the local resource host running and ensure its `vendor/drawio-webapp`
assets are present. The local resource host serves only official assets; it
stores no user diagrams and is not an MCP server. `get_snapshot` remains fully
on the remote host and does not talk to the local resource host. Both computers
need their own copy of the offline Editor assets.

Existing diagrams containing external HTTP(S) images/fonts may still need those
external assets; replace them with bundled shapes/data URIs for fully offline
rendering. `Open in draw.io` URLs are optional external links, not required for
Viewer, Edit, or PNG export.
