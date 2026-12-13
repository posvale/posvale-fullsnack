import { defineConfig } from "vitepress";

// Standalone docs site (no auth, not embedded in the server).
export default defineConfig({
  title: "Posvale",
  description: "A point of sale for restaurants and bars",
  themeConfig: {
    nav: [
      { text: "Home", link: "/" },
      { text: "Guide", link: "/guide/getting-started" },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [{ text: "Getting Started", link: "/guide/getting-started" }],
      },
    ],
    socialLinks: [
      { icon: "github", link: "https://github.com/posvale/posvale-fullsnack" },
    ],
  },
});
