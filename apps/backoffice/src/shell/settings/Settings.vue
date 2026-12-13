<script setup lang="ts">
// The unified settings takeover (wayfinder map #33, ticket #35). ONE Linear-style
// surface entered from the user menu, merging the two split surfaces («Ajustes
// del sistema» + «Ajustes de usuario», map #25) into one grouped left-nav:
// Personal · Restaurante · Dispositivos · Sistema. Driven by `/ajustes/:section`
// so every section is deep-linkable + ⌘K-reachable; lands on «Perfil».
//
// Most sections render mock setting cards (no backend this effort). The three
// Dispositivos sections render `DeviceCrud` — settings-native card+drawer CRUD
// over the real mock repos (#34 Option C). Appearance ▸ Tema is the only REAL
// setting (`useAppearance`/`useColorMode`, re-themes the app live).
import { computed, reactive, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import SettingsTakeover from "./SettingsTakeover.vue";
import SettingsTwoPane from "./SettingsTwoPane.vue";
import SettingsCard from "./SettingsCard.vue";
import SettingRow from "./SettingRow.vue";
import DeviceCrud from "./DeviceCrud.vue";
import { restaurant } from "../mock/restaurant";
import { sessionUser } from "../mock/session";
import { useAppearance, type Appearance } from "../useAppearance";
import { SETTINGS_GROUPS, SETTINGS_SECTIONS, SETTINGS_DEFAULT_SECTION } from "../../lib/settings-nav";
import { usePrinters } from "../../generated/printers/usePrinters";
import { useTerminals } from "../../generated/terminals/useTerminals";
import { useStations } from "../../generated/stations/useStations";
import type { PrinterCreate, PrinterUpdate } from "../../generated/printers/types";
import type { TerminalCreate, TerminalUpdate } from "../../generated/terminals/types";
import type { StationCreate, StationUpdate } from "../../generated/stations/types";
import { printerConfig, terminalConfig, stationConfig } from "../../lib/device-settings";

const route = useRoute();
const router = useRouter();
const { appearance } = useAppearance();

const current = computed(
  () =>
    SETTINGS_SECTIONS.find((s) => s.key === route.params.section) ??
    SETTINGS_SECTIONS.find((s) => s.key === SETTINGS_DEFAULT_SECTION)!,
);
const crumb = computed(() => `Ajustes · ${current.value.label}`);

function select(key: string) {
  router.push(`/ajustes/${key}`);
}
function stub(title: string) {
  useToast().add({ title, description: "Stub — sin backend.", color: "neutral" });
}

// ── Personal (mock) ──
const profile = reactive({ name: sessionUser.name, email: sessionUser.email, idioma: "Español" });
const apariencia = reactive({ densidad: "Cómoda", fuente: "Predeterminado" });
const prefs = reactive({ inicio: "Productos", semana: "Lunes", hora: "24 h" });
const notif = reactive({ enApp: true, sonido: false });
const avisos = reactive([
  { label: "Impresoras sin conexión", desc: "Cuando una impresora deja de responder", on: true },
  { label: "Cierre de caja pendiente", desc: "Si un turno queda sin cerrar", on: true },
  { label: "Stock bajo", desc: "Productos por debajo del mínimo", on: false },
  { label: "Resumen de ventas diario", desc: "Cada noche al cierre", on: true },
]);
const themeOpts: { value: Appearance; label: string; icon: string }[] = [
  { value: "light", label: "Claro", icon: "i-lucide-sun" },
  { value: "dark", label: "Oscuro", icon: "i-lucide-moon" },
  { value: "system", label: "Sistema", icon: "i-lucide-monitor" },
];

// ── Restaurante (mock) ──
const datos = reactive({
  nombre: restaurant.name,
  zona: "Europe/Madrid (GMT+2)",
  moneda: "Euro · €",
  idioma: "Español",
});
const impuestos = reactive({ iva: "10 %", incluidos: true, redondeo: "0,05 €" });
const horarios = reactive({ inicioDia: "06:00", abre: "08:00", cierra: "01:00", cierreSemanal: "Ninguno" });

// ── Sistema (mock) ──
const numeracion = reactive({ formato: "T-0001", reinicioDiario: true });
const copias = reactive({ frecuencia: "Diaria" });

// ── Dispositivos (real mock CRUD) ──
const printers = usePrinters();
const terminals = useTerminals();
const stations = useStations();
onMounted(() => {
  printers.list();
  terminals.list();
  stations.list();
});
// Impresoras feed the printer_id FK selects on Terminales + Estaciones (#34).
const printerFk = computed(() => ({
  printer_id: printers.items.value.map((p) => ({ value: p.id, label: p.name })),
}));

function toastErr(e: { message: string }) {
  useToast().add({ title: "No se pudo guardar", description: e.message, color: "error" });
}
function toastSaved(created: boolean) {
  useToast().add({ title: created ? "Creado" : "Cambios guardados", color: "success" });
}
function toastRemoved() {
  useToast().add({ title: "Eliminado", color: "success" });
}

type SavePayload = { id: string | null; data: Record<string, unknown> };

function savePrinter({ id, data }: SavePayload) {
  const op = id ? printers.update(id, data as PrinterUpdate) : printers.create(data as unknown as PrinterCreate);
  op.match(() => {
    printers.list();
    toastSaved(!id);
  }, toastErr);
}
function saveTerminal({ id, data }: SavePayload) {
  const op = id ? terminals.update(id, data as TerminalUpdate) : terminals.create(data as unknown as TerminalCreate);
  op.match(() => {
    terminals.list();
    toastSaved(!id);
  }, toastErr);
}
function saveStation({ id, data }: SavePayload) {
  const op = id ? stations.update(id, data as StationUpdate) : stations.create(data as unknown as StationCreate);
  op.match(() => {
    stations.list();
    toastSaved(!id);
  }, toastErr);
}
function removePrinter(id: string) {
  printers.remove(id).match(() => {
    printers.list();
    toastRemoved();
  }, toastErr);
}
function removeTerminal(id: string) {
  terminals.remove(id).match(() => {
    terminals.list();
    toastRemoved();
  }, toastErr);
}
function removeStation(id: string) {
  stations.remove(id).match(() => {
    stations.list();
    toastRemoved();
  }, toastErr);
}
</script>

<template>
  <SettingsTakeover :crumb="crumb">
    <SettingsTwoPane
      :groups="SETTINGS_GROUPS"
      :current="current.key"
      :title="current.label"
      :subtitle="current.desc"
      @select="select"
    >
      <template #rail-extra>
        <button type="button" class="logout" @click="stub('Sesión cerrada')">
          <UIcon name="i-lucide-log-out" class="logout-ic" /> Cerrar sesión
        </button>
      </template>

      <!-- ═══ Personal ═══ -->

      <!-- Perfil -->
      <SettingsCard v-if="current.key === 'perfil'">
        <SettingRow title="Nombre" description="Visible para tu equipo">
          <UInput v-model="profile.name" />
        </SettingRow>
        <SettingRow title="Correo" description="Para iniciar sesión y avisos">
          <UInput v-model="profile.email" class="w-64" />
        </SettingRow>
        <SettingRow title="Rol" description="Lo asigna un administrador">
          <UBadge color="primary" variant="subtle">{{ sessionUser.role }}</UBadge>
        </SettingRow>
        <SettingRow title="Idioma" description="Solo para tu cuenta">
          <USelect v-model="profile.idioma" :items="['Español', 'Català', 'English']" />
        </SettingRow>
      </SettingsCard>

      <!-- Preferencias -->
      <SettingsCard v-else-if="current.key === 'preferencias'">
        <SettingRow title="Pantalla de inicio" description="Al abrir el backoffice">
          <USelect v-model="prefs.inicio" :items="['Productos', 'Sala', 'Turnos']" />
        </SettingRow>
        <SettingRow title="Primer día de la semana" description="Para los selectores de fecha">
          <USelect v-model="prefs.semana" :items="['Lunes', 'Domingo']" />
        </SettingRow>
        <SettingRow title="Formato de hora">
          <USelect v-model="prefs.hora" :items="['24 h', '12 h (AM/PM)']" />
        </SettingRow>
      </SettingsCard>

      <!-- Apariencia -->
      <SettingsCard v-else-if="current.key === 'apariencia'">
        <SettingRow title="Tema" description="Claro, oscuro o según tu sistema">
          <div class="seg">
            <UButton
              v-for="o in themeOpts"
              :key="o.value"
              :icon="o.icon"
              :label="o.label"
              size="sm"
              :color="appearance === o.value ? 'primary' : 'neutral'"
              :variant="appearance === o.value ? 'solid' : 'ghost'"
              @click="appearance = o.value"
            />
          </div>
        </SettingRow>
        <SettingRow title="Densidad" description="Espaciado de listas y tablas">
          <USelect v-model="apariencia.densidad" :items="['Cómoda', 'Compacta']" />
        </SettingRow>
        <SettingRow title="Tamaño de fuente">
          <USelect v-model="apariencia.fuente" :items="['Predeterminado', 'Grande']" />
        </SettingRow>
      </SettingsCard>

      <!-- Notificaciones -->
      <template v-else-if="current.key === 'notificaciones'">
        <SettingsCard>
          <SettingRow title="Notificaciones en la app" description="Mostrar el aviso emergente">
            <USwitch v-model="notif.enApp" />
          </SettingRow>
          <SettingRow title="Sonido" description="Al llegar un aviso">
            <USwitch v-model="notif.sonido" />
          </SettingRow>
        </SettingsCard>
        <p class="group-heading">Qué avisos quiero recibir</p>
        <SettingsCard>
          <label v-for="a in avisos" :key="a.label" class="chk">
            <UCheckbox v-model="a.on" />
            <span class="chk-t"><b>{{ a.label }}</b><small>{{ a.desc }}</small></span>
          </label>
        </SettingsCard>
      </template>

      <!-- Cuenta -->
      <SettingsCard v-else-if="current.key === 'cuenta'">
        <SettingRow title="Contraseña" description="Última vez cambiada hace 3 meses">
          <UButton color="neutral" variant="outline" label="Cambiar contraseña" @click="stub('Cambiar contraseña')" />
        </SettingRow>
        <SettingRow title="Cerrar sesión" description="En este dispositivo">
          <UButton color="error" variant="ghost" icon="i-lucide-log-out" label="Cerrar sesión" @click="stub('Sesión cerrada')" />
        </SettingRow>
      </SettingsCard>

      <!-- ═══ Restaurante ═══ -->

      <!-- Datos -->
      <SettingsCard v-else-if="current.key === 'datos'">
        <SettingRow title="Nombre del restaurante" description="Aparece en tickets y pantallas">
          <UInput v-model="datos.nombre" />
        </SettingRow>
        <SettingRow title="Moneda" description="Símbolo y formato de importes">
          <USelect v-model="datos.moneda" :items="['Euro · €', 'Dólar · $', 'Libra · £']" />
        </SettingRow>
        <SettingRow title="Idioma del backoffice">
          <USelect v-model="datos.idioma" :items="['Español', 'Català', 'English']" />
        </SettingRow>
        <SettingRow title="Zona horaria" description="Para cierres de caja y turnos">
          <USelect v-model="datos.zona" :items="['Europe/Madrid (GMT+2)', 'Europe/Lisbon (GMT+1)', 'Atlantic/Canary (GMT+1)']" />
        </SettingRow>
      </SettingsCard>

      <!-- Impuestos y pagos -->
      <SettingsCard v-else-if="current.key === 'impuestos'">
        <SettingRow title="IVA por defecto" description="Se aplica a productos sin tipo propio">
          <USelect v-model="impuestos.iva" :items="['4 %', '10 %', '21 %']" />
        </SettingRow>
        <SettingRow title="Precios con impuestos incluidos" description="Mostrar PVP con IVA en carta y terminal">
          <USwitch v-model="impuestos.incluidos" />
        </SettingRow>
        <SettingRow title="Redondeo de efectivo" description="Al pagar en metálico">
          <USelect v-model="impuestos.redondeo" :items="['Sin redondeo', '0,05 €', '0,10 €']" />
        </SettingRow>
      </SettingsCard>

      <!-- Horarios -->
      <SettingsCard v-else-if="current.key === 'horarios'">
        <SettingRow title="Inicio del día operativo" description="La jornada de ventas empieza a esta hora">
          <USelect v-model="horarios.inicioDia" :items="['00:00', '05:00', '06:00', '07:00']" />
        </SettingRow>
        <SettingRow title="Hora de apertura">
          <USelect v-model="horarios.abre" :items="['07:00', '08:00', '09:00', '12:00']" />
        </SettingRow>
        <SettingRow title="Hora de cierre">
          <USelect v-model="horarios.cierra" :items="['23:00', '00:00', '01:00', '02:00']" />
        </SettingRow>
        <SettingRow title="Cierre semanal" description="Día que el local no abre">
          <USelect v-model="horarios.cierreSemanal" :items="['Ninguno', 'Lunes', 'Martes', 'Domingo']" />
        </SettingRow>
        <SettingRow title="Festivos" description="Días de cierre puntuales">
          <UButton color="neutral" variant="outline" label="Gestionar" @click="stub('Gestionar festivos')" />
        </SettingRow>
      </SettingsCard>

      <!-- ═══ Dispositivos (settings-native CRUD, #34 Option C) ═══ -->
      <DeviceCrud
        v-else-if="current.key === 'terminales'"
        :config="terminalConfig"
        :items="terminals.items.value"
        :fk-options="printerFk"
        @save="saveTerminal"
        @remove="removeTerminal"
      />
      <DeviceCrud
        v-else-if="current.key === 'impresoras'"
        :config="printerConfig"
        :items="printers.items.value"
        @save="savePrinter"
        @remove="removePrinter"
      />
      <DeviceCrud
        v-else-if="current.key === 'estaciones'"
        :config="stationConfig"
        :items="stations.items.value"
        :fk-options="printerFk"
        @save="saveStation"
        @remove="removeStation"
      />

      <!-- ═══ Sistema ═══ -->

      <!-- Numeración de tickets -->
      <SettingsCard v-else-if="current.key === 'numeracion'">
        <SettingRow title="Formato de numeración" description="Serie global de los tiques de venta">
          <UInput v-model="numeracion.formato" class="w-40" />
        </SettingRow>
        <SettingRow title="Reinicio diario" description="Reinicia el contador cada día operativo">
          <USwitch v-model="numeracion.reinicioDiario" />
        </SettingRow>
      </SettingsCard>

      <!-- Copias de seguridad -->
      <SettingsCard v-else-if="current.key === 'copias'">
        <SettingRow title="Frecuencia" description="Cada cuánto se respaldan los datos">
          <USelect v-model="copias.frecuencia" :items="['Diaria', 'Semanal', 'Manual']" />
        </SettingRow>
        <SettingRow title="Última copia" description="Hoy a las 04:00">
          <UButton color="neutral" variant="outline" label="Copiar ahora" @click="stub('Copia de seguridad')" />
        </SettingRow>
      </SettingsCard>

      <!-- Integraciones -->
      <SettingsCard v-else-if="current.key === 'integraciones'">
        <SettingRow title="TPV y pagos" description="Datáfonos y pasarelas de cobro">
          <UButton color="neutral" variant="outline" label="Conectar" @click="stub('Integración TPV')" />
        </SettingRow>
        <SettingRow title="Contabilidad" description="Exportar ventas al software contable">
          <UButton color="neutral" variant="outline" label="Conectar" @click="stub('Integración contabilidad')" />
        </SettingRow>
        <SettingRow title="Delivery" description="Glovo, Uber Eats, Just Eat">
          <UButton color="neutral" variant="outline" label="Conectar" @click="stub('Integración delivery')" />
        </SettingRow>
      </SettingsCard>
    </SettingsTwoPane>
  </SettingsTakeover>
</template>

<style scoped>
/* Cerrar sesión pinned to the bottom of the rail, in danger (from #27 B). */
.logout {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 9px;
  border-radius: 8px;
  font: inherit;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ui-error);
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
}
.logout:hover {
  background: color-mix(in oklch, var(--ui-error) 12%, transparent);
}
.logout-ic {
  width: 18px;
  height: 18px;
  flex: none;
}
.seg {
  display: inline-flex;
  gap: 2px;
  background: var(--ui-bg-elevated);
  border: 1px solid var(--ui-border);
  border-radius: 9px;
  padding: 3px;
}
.group-heading {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ui-text-dimmed);
  margin: 18px 2px 8px;
}
.chk {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 12px 18px;
  border-top: 1px solid var(--ui-border-muted);
  cursor: pointer;
}
.chk:first-child {
  border-top: none;
}
.chk-t b {
  display: block;
  color: var(--ui-text-highlighted);
  font-weight: 550;
  font-size: 13.5px;
}
.chk-t small {
  display: block;
  color: var(--ui-text-muted);
  font-size: 12px;
}
</style>
