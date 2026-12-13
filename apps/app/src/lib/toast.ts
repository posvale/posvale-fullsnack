// The one transient-notice channel for the touch app — the bottom-center pill the
// prototype shows on "Añadido al pedido", "Ticket impreso", "Mesa liberada", etc.
// A module singleton so any view triggers it and the shell renders it once.
import { ref } from "vue";

const message = ref("");
const icon = ref("");
let timer: ReturnType<typeof setTimeout> | undefined;

export function useToast() {
  /** Flash a message (auto-hides after 2.2s), optional leading glyph. */
  function show(msg: string, glyph = ""): void {
    message.value = msg;
    icon.value = glyph;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      message.value = "";
      icon.value = "";
    }, 2200);
  }

  return { message, icon, show };
}
