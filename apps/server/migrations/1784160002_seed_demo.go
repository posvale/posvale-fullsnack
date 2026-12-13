// Seed migration: the demo's boot data (wayfinder #11).
//
// Runs once on a fresh boot (after the schema migrations 1784160000_init_users
// and 1784160001_init_contacts) so a clean
// `pnpm dev` or deploy comes up populated and loginable — closing the
// schema → generation → UI loop on first run. Everything here is idempotent
// (guarded by existence lookups), so replaying it onto a populated data dir is
// a no-op rather than a duplicate-key error.
//
// Seeded (#9):
//   - one dev _superusers entry, so PocketBase's `/_/` admin UI is reachable on
//     first run. This REPLACES the interactive first-run installer, which #10
//     disabled (InstallerFunc = nil) because it hijacked the browser on every
//     `serve`.
//   - two demo `users`: admin@demo.test and member@demo.test. Their fixed
//     credentials are shown on the login screen (#9), so the demo is loginable
//     with zero setup.
//   - five sample `contacts` spanning the status values, so the list and detail
//     views render real rows immediately.
//
// SECURITY: these are DEMO credentials with well-known passwords, meant only to
// make a freshly scaffolded starter runnable out of the box. A real deployment
// must rotate them (and remove the dev superuser) before going live.
package migrations

import (
	"fmt"

	"github.com/pocketbase/pocketbase/core"
	m "github.com/pocketbase/pocketbase/migrations"
)

// Fixed demo credentials. Kept in one place because the login screen (#12) and
// this seed must agree on them verbatim.
const (
	demoPassword = "1234567890" // >= 8 chars (PocketBase auth minimum)

	superuserEmail = "superuser@demo.test"
	adminEmail     = "admin@demo.test"
	memberEmail    = "member@demo.test"
)

func init() {
	m.Register(up_1784160002, down_1784160002)
}

func up_1784160002(app core.App) error {
	if err := seedSuperuser(app); err != nil {
		return fmt.Errorf("seed superuser: %w", err)
	}
	if err := seedDemoUsers(app); err != nil {
		return fmt.Errorf("seed demo users: %w", err)
	}
	if err := seedContacts(app); err != nil {
		return fmt.Errorf("seed contacts: %w", err)
	}
	return nil
}

func down_1784160002(app core.App) error {
	// Remove exactly what this migration seeded, by their known identities.
	// Absent records are not an error.
	deletions := []struct {
		collection string
		email      string
	}{
		{core.CollectionNameSuperusers, superuserEmail},
		{"users", adminEmail},
		{"users", memberEmail},
	}
	for _, d := range deletions {
		if rec, _ := app.FindAuthRecordByEmail(d.collection, d.email); rec != nil {
			if err := app.Delete(rec); err != nil {
				return fmt.Errorf("delete %s %s: %w", d.collection, d.email, err)
			}
		}
	}
	for _, c := range demoContacts() {
		if rec, _ := app.FindFirstRecordByData("contacts", "email", c.email); rec != nil {
			if err := app.Delete(rec); err != nil {
				return fmt.Errorf("delete contact %s: %w", c.email, err)
			}
		}
	}
	return nil
}

func seedSuperuser(app core.App) error {
	if existing, _ := app.FindAuthRecordByEmail(core.CollectionNameSuperusers, superuserEmail); existing != nil {
		return nil
	}
	col, err := app.FindCollectionByNameOrId(core.CollectionNameSuperusers)
	if err != nil {
		return err
	}
	su := core.NewRecord(col)
	su.SetEmail(superuserEmail)
	su.SetPassword(demoPassword)
	return app.Save(su)
}

func seedDemoUsers(app core.App) error {
	col, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		return err
	}
	users := []struct {
		email string
		role  string
	}{
		{adminEmail, "admin"},
		{memberEmail, "member"},
	}
	for _, u := range users {
		if existing, _ := app.FindAuthRecordByEmail(col, u.email); existing != nil {
			continue
		}
		rec := core.NewRecord(col)
		rec.SetEmail(u.email)
		rec.SetPassword(demoPassword)
		rec.SetVerified(true) // demo accounts are pre-verified so login is friction-free
		rec.Set("role", u.role)
		if err := app.Save(rec); err != nil {
			return fmt.Errorf("save user %s: %w", u.email, err)
		}
	}
	return nil
}

type demoContact struct {
	name    string
	email   string
	phone   string
	company string
	status  string
	notes   string
}

// demoContacts is the fixed sample set — five people spanning every status value
// (lead, active, archived) so both views show variety on first load.
func demoContacts() []demoContact {
	return []demoContact{
		{"Ada Lovelace", "ada@analytical.example", "+1-202-555-0101", "Analytical Engines", "active", "First contact; champion for the pilot."},
		{"Alan Turing", "alan@bletchley.example", "+44-20-7946-0102", "Bletchley Labs", "lead", "Inbound from the docs site. Needs a follow-up call."},
		{"Grace Hopper", "grace@navsys.example", "+1-202-555-0103", "NavSys", "active", "Renewed for another year. Very happy."},
		{"Katherine Johnson", "katherine@orbital.example", "+1-202-555-0104", "Orbital Dynamics", "lead", "Requested a demo of the desktop build."},
		{"Edsger Dijkstra", "edsger@shortestpath.example", "+31-20-555-0105", "Shortest Path", "archived", "Went quiet after evaluation; archived for now."},
	}
}

func seedContacts(app core.App) error {
	col, err := app.FindCollectionByNameOrId("contacts")
	if err != nil {
		return err
	}
	for _, c := range demoContacts() {
		if existing, _ := app.FindFirstRecordByData(col, "email", c.email); existing != nil {
			continue
		}
		rec := core.NewRecord(col)
		rec.Set("name", c.name)
		rec.Set("email", c.email)
		rec.Set("phone", c.phone)
		rec.Set("company", c.company)
		rec.Set("status", c.status)
		rec.Set("notes", c.notes)
		if err := app.Save(rec); err != nil {
			return fmt.Errorf("save contact %s: %w", c.email, err)
		}
	}
	return nil
}
