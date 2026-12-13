// Light/dark theme control. The tokens (@repo/ui/tokens.css) default to the
// viewer's OS preference; toggling stamps `data-theme` on <html>, which the
// token layer overrides in both directions. The choice persists in
// localStorage; with nothing stored we follow the OS.
import { ref } from "vue";

type Theme = "light" | "dark";
const KEY = "posvale-theme";

const stored = localStorage.getItem(KEY);
const theme = ref<Theme | null>(stored === "light" || stored === "dark" ? stored : null);

function apply(t: Theme | null): void {
  const root = document.documentElement;
  if (t) root.setAttribute("data-theme", t);
  else root.removeAttribute("data-theme");
}

apply(theme.value);

export function useTheme() {
  function toggle(): void {
    const current: Theme =
      theme.value ??
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next: Theme = current === "dark" ? "light" : "dark";
    theme.value = next;
    localStorage.setItem(KEY, next);
    apply(next);
  }

  return { theme, toggle };
}
