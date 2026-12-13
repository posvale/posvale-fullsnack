<script setup lang="ts">
// The desktop app's ONLY bundled frontend: a minimal pre-navigation loading
// screen. Per the "one renderer only" decision, the real UI is the SPA served
// by the Go/PocketBase sidecar — there is no second app here.
//
// On a release launch the Rust setup (src-tauri/src/lib.rs) spawns the sidecar,
// waits for /api/health, then navigates THIS webview to the served origin,
// replacing this screen. It exists only so the window has something to show for
// the brief moment before that navigation. In dev this is bypassed entirely:
// the webview loads the Vite dev origin (tauri.conf.json > build.devUrl), i.e.
// apps/app with HMR.
</script>

<template>
  <main class="loading">
    <div class="loading__spinner" aria-hidden="true" />
    <p class="loading__text">Starting…</p>
  </main>
</template>

<style>
:root {
  color-scheme: light dark;
  font-family: system-ui, sans-serif;
}
body {
  margin: 0;
}
</style>

<style scoped>
.loading {
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
}
.loading__spinner {
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  border: 3px solid color-mix(in srgb, currentColor 20%, transparent);
  border-top-color: currentColor;
  animation: spin 0.8s linear infinite;
}
.loading__text {
  margin: 0;
  font-size: 0.9rem;
  opacity: 0.7;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
