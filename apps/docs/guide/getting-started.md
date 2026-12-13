# Getting Started

Posvale is a pnpm + Turborepo monorepo. You need Node 22 or newer, pnpm 9 and Go. The
desktop app also needs the Rust toolchain and the
[Tauri system dependencies](https://tauri.app/start/prerequisites/).

```sh
git clone https://github.com/posvale/posvale-fullsnack.git
cd posvale-fullsnack
pnpm install
pnpm dev
```

`pnpm dev` starts PocketBase on `127.0.0.1:8090` and the front office SPA (`apps/app`)
on `127.0.0.1:5173`. To work on the backoffice, run it next to that:

```sh
pnpm --filter backoffice dev   # http://127.0.0.1:5174/backoffice/
```

To build the self-host binary (the SPA embedded in the Go server):

```sh
pnpm build
./apps/server/bin/server
```

The repository layout and the build pipeline are described in the
[README](https://github.com/posvale/posvale-fullsnack#readme).
