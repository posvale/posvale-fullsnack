// The settings-surface structure — the source of truth for the unified settings
// takeover (wayfinder map #33, ticket #35). ONE grouped surface entered from the
// user menu, merging the two split surfaces («Ajustes del sistema» + «Ajustes de
// usuario», map #25) into grouped left-nav sections:
//
//   Personal · Restaurante · Dispositivos · Sistema
//
// The rail renders each group's label above its cluster (Linear Preferences
// idiom). The surface lands on «Perfil». Every section renders setting cards; the
// Dispositivos sections render settings-native card+drawer CRUD forms (#34
// Option C) instead. Appearance (Personal ▸ Apariencia ▸ Tema) is the only real
// setting; everything else is mock/stub this effort.

export interface SettingsSection {
  key: string;
  label: string;
  /** One-line description shown under the section title. */
  desc: string;
  /** Iconify lucide name (chrome uses lucide). */
  icon: string;
  /**
   * When set, the section renders a settings-native CRUD form for this device
   * collection (#34 Option C) instead of the plain setting cards.
   */
  device?: "terminals" | "printers" | "stations";
}

/** A labelled cluster of sections in the rail (Personal / Restaurante / …). */
export interface SettingsGroup {
  label: string;
  sections: SettingsSection[];
}

// The unified grouped tree (#34's locked strawman). Order is meaningful — the
// rail renders groups and sections top-to-bottom, landing on the first section.
export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    label: "Personal",
    sections: [
      { key: "perfil", label: "Perfil", desc: "Tus datos personales y de acceso.", icon: "i-lucide-user" },
      { key: "preferencias", label: "Preferencias", desc: "Ajustes de uso diario.", icon: "i-lucide-sliders-horizontal" },
      { key: "apariencia", label: "Apariencia", desc: "Cómo se ve el backoffice para ti.", icon: "i-lucide-palette" },
      { key: "notificaciones", label: "Notificaciones", desc: "Qué avisos recibes y cómo.", icon: "i-lucide-bell" },
      { key: "cuenta", label: "Cuenta", desc: "Acceso y seguridad.", icon: "i-lucide-shield" },
    ],
  },
  {
    label: "Restaurante",
    sections: [
      { key: "datos", label: "Datos", desc: "Nombre, moneda, idioma y zona horaria.", icon: "i-lucide-store" },
      { key: "impuestos", label: "Impuestos y pagos", desc: "IVA, redondeo, precios con impuestos.", icon: "i-lucide-euro" },
      { key: "horarios", label: "Horarios", desc: "Día operativo, turnos y festivos.", icon: "i-lucide-clock" },
    ],
  },
  {
    label: "Dispositivos",
    sections: [
      { key: "terminales", label: "Terminales", desc: "Cajas y comanderas que venden.", icon: "i-lucide-monitor", device: "terminals" },
      { key: "impresoras", label: "Impresoras", desc: "Tiques de caja y comandas de cocina o barra.", icon: "i-lucide-printer", device: "printers" },
      { key: "estaciones", label: "Estaciones", desc: "Enrutan las comandas a una impresora.", icon: "i-lucide-flame", device: "stations" },
    ],
  },
  {
    label: "Sistema",
    sections: [
      { key: "numeracion", label: "Numeración de tickets", desc: "Formato global y reinicio del contador.", icon: "i-lucide-hash" },
      { key: "copias", label: "Copias de seguridad", desc: "Respaldos automáticos de tus datos.", icon: "i-lucide-database-backup" },
      { key: "integraciones", label: "Integraciones", desc: "TPV, contabilidad y delivery.", icon: "i-lucide-plug" },
    ],
  },
];

/** Flat lookup over every section (route resolution + ⌘K). */
export const SETTINGS_SECTIONS: SettingsSection[] = SETTINGS_GROUPS.flatMap((g) => g.sections);

/** The section the surface lands on when none is given. */
export const SETTINGS_DEFAULT_SECTION = "perfil";
