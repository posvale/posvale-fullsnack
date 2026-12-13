import { onBeforeUnmount, onMounted, watch } from "vue";
import { useOperatorSession } from "./useOperatorSession";

/**
 * Idle auto-logout (FrontRest-adoption 02) — a shared till is never left logged
 * in. After `IDLE_MS` with no pointer/keyboard activity the active operator is
 * logged out, dropping back to the seller login pad. Mounted once in the shell.
 * Only armed while someone is logged in; any input resets the timer.
 */
const IDLE_MS = 5 * 60 * 1000; // 5 minutes

export function useIdleLogout() {
  const { activeOperator, logout } = useOperatorSession();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function arm(): void {
    if (timer) clearTimeout(timer);
    if (!activeOperator.value) return;
    timer = setTimeout(() => {
      if (activeOperator.value) logout();
    }, IDLE_MS);
  }

  const events: (keyof WindowEventMap)[] = ["pointerdown", "keydown"];

  onMounted(() => {
    for (const event of events) {
      window.addEventListener(event, arm, { passive: true });
    }
    arm();
  });

  // Re-arm (or disarm) whenever the login state flips.
  watch(activeOperator, arm);

  onBeforeUnmount(() => {
    for (const event of events) window.removeEventListener(event, arm);
    if (timer) clearTimeout(timer);
  });
}
