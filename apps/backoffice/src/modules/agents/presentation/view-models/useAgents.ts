// The flows-list ViewModel (tickets 01/08) — flows-as-managed-staff.
//   view -> this -> FlowRepository -> mock store
// Owns the list + the two on-ramps + the `enabled` kill-switch. Every write routes
// through the repository (schema-editor discipline); the on-ramps return the new
// flow id so the view can open it on the canvas.
import { ref } from "vue";
import { flowRepository } from "../../../../di/container";
import { sessionUser } from "../../../../shell/mock/session";
import {
  describeloAgentFlow,
  emptyAgentFlow,
} from "../../domain/model/flow-factories";
import type { Flow } from "../../domain/model/flow";

export function useAgents() {
  const flows = ref<Flow[]>([]);
  const loading = ref(true);
  const error = ref<string | null>(null);

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    (await flowRepository.listFlows()).match(
      (f) => {
        flows.value = f;
      },
      (e) => {
        error.value = e.message;
      },
    );
    loading.value = false;
  }

  /** The kill-switch (07): enable/disable an agent, persisted whole-graph. */
  async function toggleEnabled(flow: Flow): Promise<void> {
    (await flowRepository.saveFlow(flow.id, { ...flow, enabled: !flow.enabled })).match(
      () => void load(),
      (e) => {
        error.value = e.message;
      },
    );
  }

  /** constrúyelo: a bare trigger the author wires on the canvas. */
  async function createConstruyelo(): Promise<string | null> {
    return (
      await flowRepository.createFlow(emptyAgentFlow("Nuevo agente", sessionUser.name))
    ).match(
      (f) => f.id,
      (e) => {
        error.value = e.message;
        return null;
      },
    );
  }

  /** descríbelo: an ordinary 3-node agent flow from a natural-language brief. */
  async function createDescribelo(prompt: string): Promise<string | null> {
    const name = prompt.trim().slice(0, 40) || "Agente descrito";
    return (
      await flowRepository.createFlow(describeloAgentFlow(name, sessionUser.name, prompt))
    ).match(
      (f) => f.id,
      (e) => {
        error.value = e.message;
        return null;
      },
    );
  }

  async function remove(id: string): Promise<void> {
    (await flowRepository.deleteFlow(id)).match(
      () => void load(),
      (e) => {
        error.value = e.message;
      },
    );
  }

  return {
    flows,
    loading,
    error,
    load,
    toggleEnabled,
    createConstruyelo,
    createDescribelo,
    remove,
  };
}
