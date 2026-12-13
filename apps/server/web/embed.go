// Package web embeds the built SPA bundle into the server binary.
//
// //go:embed can only reference files INSIDE this package directory, so the
// Vite build must output here (apps/server/web/dist) — a sibling app's dist is
// unreachable. In the real template a sync step copies apps/app/dist into this
// dir immediately before `go build` (wayfinder #6). The `all:` prefix also
// embeds dotfiles (e.g. a committed placeholder), so the package always
// compiles even before the SPA has been built.
package web

import (
	"embed"
	"io/fs"
)

//go:embed all:dist
var dist embed.FS

// Dist returns the embedded bundle rooted at dist/. When the SPA has not been
// built yet the subtree contains only the placeholder, so HasIndex reports
// false and the caller falls back to dev serving (Vite).
func Dist() (fs.FS, error) {
	return fs.Sub(dist, "dist")
}

// HasIndex reports whether a real SPA bundle is embedded (dist/index.html
// present). This is the automatic dev/prod toggle: false in a fresh checkout
// where only the placeholder is embedded (serve API only, let Vite serve the
// UI); true once the bundle has been built in (serve the embedded SPA).
func HasIndex() bool {
	sub, err := Dist()
	if err != nil {
		return false
	}
	if _, err := fs.Stat(sub, "index.html"); err != nil {
		return false
	}
	return true
}
