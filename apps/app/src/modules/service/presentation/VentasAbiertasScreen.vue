<script setup lang="ts">
// "Ventas abiertas" — the venue-wide list of held sales (ticket 07). Every open
// tab / parked sale in the venue, whatever till opened it, recoverable BY NAME
// from here (settle-anywhere: a tab opened at Barra 1 cashes out at Barra 2).
// Full-screen so the list has room to grow, mirroring the Z / arqueo surface.
// Tapping a row recovers that sale into the venta screen. Pure presentation over
// the shared session; recover + refresh are the session's.
import { computed, ref, watch } from "vue";
import { euro } from "../../../lib/money";
import { outstandingCents } from "../domain/model/open-sale";
import { useServiceSession } from "../../floor/presentation/view-models/useServiceSession";
import { useOperatorSession } from "../../operators/presentation/view-models/useOperatorSession";

const { ventasOpen, heldSales, recoverHeldSale, closeVentas } =
  useServiceSession();
const { roster } = useOperatorSession();

const query = ref("");
// Clear the search each time the screen opens.
watch(ventasOpen, (open) => {
  if (open) query.value = "";
});

function ownerName(id: string): string {
  return roster.value.find((o) => o.id === id)?.name ?? "—";
}

/** One display row per held sale — alias, item count, outstanding, opener. */
const rows = computed(() =>
  heldSales.value
    .filter((s) => s.anchor.kind === "alias")
    .map((s) => ({
      id: s.id,
      name: s.anchor.kind === "alias" ? s.anchor.name : "—",
      items: s.order.reduce((sum, l) => sum + l.qty, 0),
      outstanding: outstandingCents(s),
      partial: s.receipts.length > 0,
      owner: ownerName(s.ownerOperatorId),
    })),
);

/** The rows matching the search box (by alias, case-insensitive). */
const visibleRows = computed(() => {
  const q = query.value.trim().toLowerCase();
  return q ? rows.value.filter((r) => r.name.toLowerCase().includes(q)) : rows.value;
});
</script>

<template>
  <div v-if="ventasOpen" class="va-screen">
    <header class="va-head">
      <div class="va-title">
        <h1>Ventas abiertas</h1>
        <p>Cuentas abiertas en todo el local · recupéralas por nombre.</p>
      </div>
      <button class="cancel" type="button" @click="closeVentas">Cerrar</button>
    </header>

    <div class="va-body">
      <div class="search">
        <span class="ico" aria-hidden="true">🔎</span>
        <input
          v-model="query"
          type="text"
          placeholder="Buscar cuenta por nombre…"
          autocomplete="off"
        />
      </div>

      <div v-if="visibleRows.length" class="list">
        <button
          v-for="r in visibleRows"
          :key="r.id"
          class="row"
          type="button"
          @click="recoverHeldSale(r.id)"
        >
          <div class="r-main">
            <div class="r-name">
              {{ r.name }}
              <span v-if="r.partial" class="pill">Pago parcial</span>
            </div>
            <div class="r-meta">
              {{ r.items }} art · abrió {{ r.owner }}
            </div>
          </div>
          <div class="r-amt num">{{ euro(r.outstanding) }}</div>
          <div class="r-go" aria-hidden="true">→</div>
        </button>
      </div>

      <div v-else class="empty">
        <div class="big">🧾</div>
        <div v-if="query">Ninguna cuenta coincide con «{{ query }}».</div>
        <div v-else>No hay ventas abiertas.<br />Pon una venta «en espera» para verla aquí.</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.va-screen {
  position: fixed;
  inset: 0;
  z-index: 205;
  display: flex;
  flex-direction: column;
  background: var(--bg);
}
.va-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}
.va-title h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.va-title p {
  margin: 3px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.cancel {
  height: 42px;
  padding: 0 18px;
  border: 1px solid var(--line-strong);
  border-radius: 11px;
  background: var(--panel-2);
  color: var(--ink);
  font-weight: 700;
  font-size: 14px;
  cursor: pointer;
}
.cancel:hover {
  border-color: var(--muted);
}
.va-body {
  flex: 1;
  overflow-y: auto;
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 760px;
  width: 100%;
  margin: 0 auto;
}
.search {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  border: 1.5px solid var(--line-strong);
  border-radius: 12px;
  background: var(--panel-2);
}
.search .ico {
  font-size: 15px;
  opacity: 0.7;
}
.search input {
  flex: 1;
  padding: 13px 0;
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 16px;
}
.search input:focus {
  outline: none;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border: 1px solid var(--line-strong);
  border-radius: 14px;
  background: var(--panel);
  cursor: pointer;
  text-align: left;
  transition:
    border-color 0.12s,
    transform 0.06s;
}
.row:hover {
  border-color: var(--accent);
}
.row:active {
  transform: scale(0.995);
}
.r-name {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.01em;
  display: flex;
  align-items: center;
  gap: 8px;
}
.pill {
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--warn);
  background: var(--warn-soft);
  padding: 2px 7px;
  border-radius: 999px;
}
.r-meta {
  margin-top: 3px;
  font-size: 13px;
  color: var(--muted);
}
.r-amt {
  font-size: 18px;
  font-weight: 850;
  letter-spacing: -0.01em;
}
.r-go {
  font-size: 20px;
  color: var(--faint);
}
.empty {
  margin-top: 40px;
  display: grid;
  place-items: center;
  gap: 10px;
  text-align: center;
  color: var(--faint);
}
.empty .big {
  font-size: 34px;
}
.num {
  font-variant-numeric: tabular-nums;
}
</style>
