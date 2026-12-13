// Mock session user for the sidebar footer user-menu stub — static user; the menu stays lean (Apariencia + Cerrar sesión,
// per the decision). No auth/session backend this effort (out of scope).
export interface SessionUser {
  name: string;
  email: string;
  /** Two-letter avatar fallback. */
  initials: string;
  role: string;
}

export const sessionUser: SessionUser = {
  name: "Alex Roca",
  email: "alex@example.com",
  initials: "AR",
  role: "Administrador",
};
