// Posvale server — Go + PocketBase, embedding and serving the Vue SPA.
//
// It keeps the sidecar contract the Tauri shell depends on, and adds the
// embed/serve/SPA-fallback pattern on top of PocketBase's Go SDK.
//
// Sidecar contract (the Tauri parent depends on it):
//  1. Bind a FIXED, configurable port — the PocketBase `--http` address (default
//     127.0.0.1:8090), read from config, not the kernel. A venue runs ONE server,
//     so LAN terminals need a stable address and Tauri grants IPC to a known
//     origin; the old ephemeral 127.0.0.1:0 profile is retired (plan callout
//     co-fixedport).
//  2. Emit a machine-readable handshake line on stdout the moment the listener
//     is up:  {"port":<n>,"ready":true}   (the parent skips any non-JSON lines,
//     so PocketBase's own startup banner is harmless.)
//  3. Serve GET /api/health -> 200  (PocketBase provides this built-in).
//  4. Self-exit when stdin closes, so a dead parent never orphans us.
//
// Serving (new in #4):
//   - //go:embed the built SPA; mount a catch-all that serves the asset or
//     falls back to index.html (SPA pretty-url routing), coexisting with
//     PocketBase's /api/* and /_/ admin UI.
//   - Correct MIME for web fonts; no-cache on index.html, immutable on hashed
//     /assets/*.
//   - Automatic dev/prod toggle: if no bundle is embedded, serve API-only and
//     let Vite serve the UI in dev.
package main

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"log"
	"mime"
	"net"
	"os"

	"github.com/pocketbase/pocketbase"
	"github.com/pocketbase/pocketbase/apis"
	"github.com/pocketbase/pocketbase/core"
	"github.com/pocketbase/pocketbase/plugins/migratecmd"

	// Registers the schema + seed migrations for their side effects. PocketBase
	// applies any pending migrations automatically at the start of `serve`, so a
	// clean `pnpm dev` (or a fresh deploy) boots with the collections in place —
	// wayfinder #10. The migration files themselves are #9's downstream build.
	_ "github.com/posvale/posvale-fullsnack/apps/server/migrations"
	"github.com/posvale/posvale-fullsnack/apps/server/web"
)

func init() {
	// Go's built-in MIME table is missing web fonts (notably woff2), and can be
	// unreliable for js on some platforms. http.ServeContent (used by PocketBase's
	// file serving) resolves Content-Type via mime.TypeByExtension, so register
	// the extensions the SPA bundle actually ships.
	for ext, typ := range map[string]string{
		".woff2": "font/woff2",
		".woff":  "font/woff",
		".ttf":   "font/ttf",
		".js":    "text/javascript; charset=utf-8",
		".mjs":   "text/javascript; charset=utf-8",
		".css":   "text/css; charset=utf-8",
	} {
		_ = mime.AddExtensionType(ext, typ)
	}
}

func main() {
	log.SetPrefix("[server] ")
	log.SetFlags(log.Ltime)

	// The Tauri parent spawns the sidecar with NO arguments; PocketBase's root
	// command would otherwise print help. Default to `serve` so a bare launch
	// starts the HTTP server. Explicit subcommands (migrate, superuser, ...)
	// still work when passed.
	if len(os.Args) == 1 {
		os.Args = append(os.Args, "serve")
	}

	app := pocketbase.New()

	// The `migrate` subcommand plus Automigrate: while developing, schema changes
	// made through the admin UI (`/_/`) are written back out as Go migration files
	// under migrations/, so the schema stays in version control and reproduces on
	// the next boot. TemplateLang Go keeps migrations in the same language as the
	// rest of apps/server.
	migratecmd.MustRegister(app, app.RootCmd, migratecmd.Config{
		TemplateLang: migratecmd.TemplateLangGo,
		Automigrate:  true,
	})

	app.OnServe().BindFunc(func(e *core.ServeEvent) error {
		// --- Sidecar contract: handshake on the configured port (co-fixedport) ---
		// ONLY as a Tauri sidecar. Tauri's shell plugin pipes our stdin, so a pipe
		// on fd 0 is the reliable "I am the sidecar" signal (see runningAsSidecar).
		// Dev (`go run .`) and the self-host binary (systemd/docker) don't need the
		// handshake or the reaper — they already know the fixed address and have no
		// parent to be orphaned by.
		//
		// The port is NO LONGER ephemeral in any profile: every mode binds the
		// configured PocketBase address (`--http`, default 127.0.0.1:8090). A venue
		// runs one server, so LAN terminals get a stable address and the Tauri
		// capability can name a known origin (co-fixedport). The sidecar's only
		// extra duties are to announce that address and reap itself if the parent dies.
		if runningAsSidecar() {
			// Bind the listener ourselves, on the CONFIGURED address, so the socket
			// is already in LISTEN state before we print `ready:true` — the parent
			// may dial the origin the instant it reads the handshake. ServeEvent.
			// Listener is the sanctioned seam: PocketBase serves on it instead of
			// dialing e.Server.Addr itself. The port comes from config, but we still
			// report the *real* bound port so the parent needs no prior knowledge.
			ln, err := net.Listen("tcp", e.Server.Addr)
			if err != nil {
				return fmt.Errorf("listen %q: %w", e.Server.Addr, err)
			}
			e.Listener = ln
			port := ln.Addr().(*net.TCPAddr).Port

			line, _ := json.Marshal(map[string]any{"port": port, "ready": true})
			fmt.Println(string(line))
			_ = os.Stdout.Sync()
			log.Printf("listening on http://%s", ln.Addr())

			// Parent-death backstop: if the parent dies without reaping us (Tauri
			// also explicitly .kill()s us), our piped stdin hits EOF and we self-exit
			// rather than orphan.
			go reapWhenParentGone()
		}

		// Disable PocketBase's interactive first-run installer in ALL modes.
		// With no superuser present it otherwise pops its setup page open in the
		// browser on every `serve` — noise in the dev loop (#10), and wrong for a
		// headless sidecar/self-host. The starter instead seeds the demo superuser
		// via an idempotent boot migration (#9); until that migration exists, make
		// `/_/` reachable with:  cd apps/server && go run . superuser upsert <email> <pass>
		e.InstallerFunc = nil

		// --- Serving: embed + SPA fallback (#4) -----------------------------
		if web.HasIndex() {
			distFS, err := web.Dist()
			if err != nil {
				return fmt.Errorf("embedded dist: %w", err)
			}
			assetsFS, err := fs.Sub(distFS, "assets")
			if err != nil {
				return fmt.Errorf("embedded dist/assets: %w", err)
			}

			// Two routes, split so an SPA fallback never masks a genuinely
			// missing asset. Both are less specific than PocketBase's /api/* and
			// /_/ admin, which therefore win via net/http ServeMux longest-pattern
			// matching — the catch-alls only see paths PocketBase doesn't claim.
			//
			//  1. /assets/* — content-hashed bundle files. indexFallback=FALSE:
			//     a miss returns 404, not index.html. (With fallback on, a stale
			//     index.html requesting an old hashed chunk after a redeploy would
			//     receive HTML, which the browser can't parse as JS/CSS — a white
			//     screen. 404 lets the client hard-reload instead.) Immutable cache.
			e.Router.GET("/assets/{path...}", immutableCache(apis.Static(assetsFS, false)))

			//  2. /{path...} — everything else. indexFallback=TRUE so a hard load
			//     of a client route (e.g. /contacts/42) returns index.html and the
			//     Vue router takes over. no-cache so redeploys are seen immediately.
			e.Router.GET("/{path...}", noCache(apis.Static(distFS, true)))

			log.Printf("serving embedded SPA at /")
		} else {
			// Dev: no bundle embedded. Serve the API only; Vite serves the UI and
			// proxies /api + /_ to this origin (that dev wiring is #10's job).
			log.Printf("no embedded SPA bundle — API-only (dev mode; run Vite for the UI)")
		}

		return e.Next()
	})

	if err := app.Start(); err != nil {
		log.Fatal(err)
	}
}

// immutableCache marks content-addressed assets cacheable forever: the hash in
// the filename changes whenever the bytes change, so the URL is a safe cache key.
// On a miss apis.Static returns ErrFileNotFound *before* writing the response,
// so we drop the header — a year-long cached 404 could otherwise mask an asset
// that a later deploy adds.
func immutableCache(next func(*core.RequestEvent) error) func(*core.RequestEvent) error {
	return func(e *core.RequestEvent) error {
		e.Response.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		if err := next(e); err != nil {
			e.Response.Header().Del("Cache-Control")
			return err
		}
		return nil
	}
}

// noCache forces revalidation. index.html (served directly and via SPA
// fallback) must never be cached hard, or a redeploy's new asset hashes stay
// invisible behind a stale index.
func noCache(next func(*core.RequestEvent) error) func(*core.RequestEvent) error {
	return func(e *core.RequestEvent) error {
		e.Response.Header().Set("Cache-Control", "no-cache")
		return next(e)
	}
}

// isPipe reports whether the given stdin FileInfo is an anonymous or named pipe
// — the shape Tauri's sidecar spawn gives fd 0. A tty, /dev/null, or a regular
// file (systemd/docker/interactive/`go run .`) is not a pipe, so neither the
// self-host binary nor the dev server is ever mistaken for the sidecar.
func isPipe(fi fs.FileInfo) bool {
	return fi != nil && fi.Mode()&fs.ModeNamedPipe != 0
}

// stdinIsPipe reports whether this process's stdin is a pipe (see isPipe).
func stdinIsPipe() bool {
	fi, err := os.Stdin.Stat()
	if err != nil {
		return false
	}
	return isPipe(fi)
}

// runningAsSidecar reports whether we were spawned as the Tauri desktop sidecar,
// as opposed to launched for local dev (`go run .`) or as the self-host binary.
// Tauri's shell plugin pipes the child's stdin, so a pipe on fd 0 is the signal.
// It gates the sidecar-only duties (stdout handshake + parent-death reaper); the
// listen port is the configured fixed PocketBase address in EVERY mode now
// (co-fixedport), not something the sidecar path chooses.
func runningAsSidecar() bool {
	return stdinIsPipe()
}

// reapWhenParentGone exits the process when stdin closes. The Tauri parent
// holds our stdin open; if it dies without reaping us (#3 research §6), the
// read fails and we self-terminate rather than linger as an orphan. Started
// ONLY when stdin is a pipe (i.e. we are the sidecar) — see stdinIsPipe.
func reapWhenParentGone() {
	buf := make([]byte, 256)
	for {
		if _, err := os.Stdin.Read(buf); err != nil {
			log.Println("stdin closed (parent gone); exiting")
			os.Exit(0)
		}
	}
}
