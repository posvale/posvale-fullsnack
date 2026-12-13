// Mock notifications for the footer-bell slideover stub — shape decided in
// wayfinder #7. Replaces the dashboard-vue template's remote `useFetch`; the
// list is a local reactive ref so "mark read" (per-row + all) works in memory.
// No notifications backend this effort (out of scope). Icons are lucide names
// (the installed collection), tone tints the row per `NotificationsSlideover`.
import { ref } from "vue";

export interface Notif {
  id: string;
  title: string;
  body: string;
  /** Pre-formatted relative time (mock — no live clock). */
  ago: string;
  /** Iconify lucide name. */
  icon: string;
  unread: boolean;
  tone?: "warn" | "ok" | "";
}

export const notifications = ref<Notif[]>([
  {
    id: "n1",
    icon: "i-lucide-printer",
    tone: "warn",
    title: "Impresora de cocina sin conexión",
    body: "«Cocina» no responde desde hace 5 min.",
    ago: "hace 5 min",
    unread: true,
  },
  {
    id: "n2",
    icon: "i-lucide-receipt",
    tone: "",
    title: "Cierre de caja pendiente",
    body: "El turno de tarde de ayer no se cerró.",
    ago: "hace 2 h",
    unread: true,
  },
  {
    id: "n3",
    icon: "i-lucide-euro",
    tone: "ok",
    title: "Cambio de precios aplicado",
    body: "12 productos actualizados en la tarifa «Terraza».",
    ago: "hace 3 h",
    unread: false,
  },
  {
    id: "n4",
    icon: "i-lucide-package",
    tone: "warn",
    title: "Stock bajo",
    body: "Croquetas de jamón por debajo del mínimo.",
    ago: "ayer",
    unread: false,
  },
  {
    id: "n5",
    icon: "i-lucide-user-plus",
    tone: "",
    title: "Nuevo usuario",
    body: "Anna Roig añadida como camarera.",
    ago: "lun",
    unread: false,
  },
]);

export function markAllRead(): void {
  for (const n of notifications.value) n.unread = false;
}

export function markRead(id: string): void {
  const n = notifications.value.find((x) => x.id === id);
  if (n) n.unread = false;
}
