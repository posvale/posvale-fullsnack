# AGENTS

Notes for AI coding agents (and humans) working in this repo.

## Layout

Posvale is a restaurant POS built as a pnpm + Turborepo monorepo: two Vue 3 SPAs
(`apps/app` front office, `apps/backoffice`), a Go + PocketBase server (`apps/server`)
that embeds the front office SPA, a Tauri shell (`apps/desktop`), a VitePress site
(`apps/docs`) and shared packages under `packages/`. The README has the full map.

## Architecture rules

- Both SPAs follow the clean architecture + MVVM layout in
  [FRONTEND-ARCHITECTURE.md](./FRONTEND-ARCHITECTURE.md): `domain` has no framework
  imports, `infrastructure` implements the domain repositories, `di/container.ts` is
  the only place that binds one to the other.
- UI is Nuxt UI v4 (`U*` components) on Tailwind v4. Follow
  [FRONTEND-COMPONENT-ARCHITECTURE.md](./FRONTEND-COMPONENT-ARCHITECTURE.md) before
  hand-rolling a component.
- Both SPAs currently run on in-memory mock repositories. Moving a feature to the real
  backend is a one-line change in the app's `di/container.ts`.

## Checks

Run these before sending a change; CI runs the same commands.

```sh
pnpm lint
pnpm check-types
pnpm test                                  # build-pipeline unit tests (node --test)
cd apps/server && go vet ./... && go test ./...
```

Do not add dependencies or change the lockfile unless the change needs it.
