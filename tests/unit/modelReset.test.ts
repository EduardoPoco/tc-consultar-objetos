import { describe, expect, it, vi } from "vitest";
import type { WorkspaceAPI } from "trimble-connect-workspace-api";
import type { LabelPayload, SelectionGroup } from "../../src/domain/types";
import { createTrimbleHost } from "../../src/host/trimbleHost";
import type { WorkspaceConnection, WorkspaceEventListener } from "../../src/host/workspaceConnection";

interface RawProperty {
  id: number;
  product?: { name?: string };
}

interface Held<T> {
  started: Promise<void>;
  resolve: (value: T) => void;
}

function createFakeWorkspace() {
  let version = "v1";
  let selection: SelectionGroup[] = [];
  let pendingProperties: { promise: Promise<RawProperty[]>; markStarted: () => void } | null = null;
  let pendingMarkup: { promise: Promise<Array<{ id?: number; text?: string }>>; markStarted: () => void } | null = null;
  const listeners = new Set<WorkspaceEventListener>();
  const removeMarkups = vi.fn(async (_ids?: number[]) => undefined);

  const hold = <T>(): { slot: { promise: Promise<T>; markStarted: () => void }; held: Held<T> } => {
    let markStarted: () => void = () => undefined;
    let resolve: (value: T) => void = () => undefined;
    const started = new Promise<void>((done) => {
      markStarted = done;
    });
    const promise = new Promise<T>((done) => {
      resolve = done;
    });
    return { slot: { promise, markStarted }, held: { started, resolve } };
  };

  const api = {
    viewer: {
      getSelection: async () => selection,
      getObjects: async () => [{ modelId: "modelo", objects: [{ id: 7 }] }],
      setSelection: async () => undefined,
      getObjectProperties: async (_modelId: string, ids: number[]) => {
        const pending = pendingProperties;
        if (pending) {
          pendingProperties = null;
          pending.markStarted();
          return pending.promise;
        }
        return ids.map((id) => ({ id, product: { name: version } }));
      },
      getObjectBoundingBoxes: async () => [],
      isolateEntities: async () => true,
      setObjectState: async () => undefined,
    },
    markup: {
      addTextMarkup: async (markups: Array<{ text?: string }>) => {
        const pending = pendingMarkup;
        if (pending) {
          pendingMarkup = null;
          pending.markStarted();
          return pending.promise;
        }
        return markups.map((markup, index) => ({ id: index + 1, text: markup.text }));
      },
      getTextMarkups: async () => [],
      removeMarkups,
    },
  };

  const connection = {
    api: api as unknown as WorkspaceAPI,
    subscribe(listener: WorkspaceEventListener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } satisfies WorkspaceConnection;

  return {
    connection,
    removeMarkups,
    setVersion(next: string) {
      version = next;
    },
    setSelection(ids: number[]) {
      selection = [{ modelId: "modelo", objectRuntimeIds: ids }];
    },
    holdNextProperties(): Held<RawProperty[]> {
      const created = hold<RawProperty[]>();
      pendingProperties = created.slot;
      return created.held;
    },
    holdNextMarkup(): Held<Array<{ id?: number; text?: string }>> {
      const created = hold<Array<{ id?: number; text?: string }>>();
      pendingMarkup = created.slot;
      return created.held;
    },
    emitReset() {
      for (const listener of listeners) listener("viewer.onModelReset", undefined);
    },
  };
}

const namesOf = (objects: Array<{ raw: { product?: { name?: string } } }>) =>
  objects.map((object) => object.raw.product?.name);

const labelPayload = (): LabelPayload => ({
  modelId: "modelo",
  runtimeId: 7,
  text: "Peça",
  color: "#ffe14a",
  box: { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } },
});

describe("reposição do modelo", () => {
  it("descarta o catálogo em cache e relê os identificadores reutilizados", async () => {
    const fake = createFakeWorkspace();
    const host = await createTrimbleHost(fake.connection);
    expect(host.snapshot().modelEpoch).toBe(0);

    const first = await host.loadCatalog(() => undefined, () => false);
    expect(namesOf(first.objects)).toEqual(["v1"]);

    fake.setVersion("v2");
    const cached = await host.loadCatalog(() => undefined, () => false);
    expect(namesOf(cached.objects)).toEqual(["v1"]);
    expect(cached.cancelled).toBe(false);

    fake.setSelection([7]);
    fake.emitReset();
    await vi.waitFor(() => {
      const snapshot = host.snapshot();
      expect(snapshot.error).toBe("");
      expect(snapshot.modelEpoch).toBe(1);
      expect(namesOf(snapshot.objects)).toEqual(["v2"]);
    });

    const reread = await host.loadCatalog(() => undefined, () => false);
    expect(reread.cancelled).toBe(false);
    expect(namesOf(reread.objects)).toEqual(["v2"]);
  });

  it("descarta uma leitura de propriedades que atravessa a reposição", async () => {
    const fake = createFakeWorkspace();
    const host = await createTrimbleHost(fake.connection);
    const held = fake.holdNextProperties();
    const pending = host.loadCatalog(() => undefined, () => false);
    await held.started;

    fake.setVersion("v2");
    fake.setSelection([7]);
    fake.emitReset();
    held.resolve([{ id: 7, product: { name: "stale" } }]);

    await expect(pending).resolves.toEqual({ objects: [], cancelled: true });
    await vi.waitFor(() => {
      const snapshot = host.snapshot();
      expect(snapshot.error).toBe("");
      expect(namesOf(snapshot.objects)).toEqual(["v2"]);
    });

    const reread = await host.loadCatalog(() => undefined, () => false);
    expect(reread.cancelled).toBe(false);
    expect(namesOf(reread.objects)).toEqual(["v2"]);
  });

  it("não apaga marcações quando a reposição interrompe a colocação de etiquetas", async () => {
    const fake = createFakeWorkspace();
    const host = await createTrimbleHost(fake.connection);
    const held = fake.holdNextMarkup();
    const pending = host.showLabels([labelPayload()]);
    await held.started;

    fake.emitReset();
    held.resolve([{ id: 42, text: "Peça" }]);
    await pending;
    await vi.waitFor(() => expect(host.snapshot().loading).toBe(false));
    expect(fake.removeMarkups).not.toHaveBeenCalled();
  });

  it("uma interrupção no mesmo modelo apaga as etiquetas criadas por esse pedido", async () => {
    const fake = createFakeWorkspace();
    const host = await createTrimbleHost(fake.connection);
    const held = fake.holdNextMarkup();
    const pending = host.showLabels([labelPayload()]);
    await held.started;

    await host.clearLabels();
    held.resolve([{ id: 42, text: "Peça" }]);
    await pending;
    expect(fake.removeMarkups).toHaveBeenCalledTimes(1);
    expect(fake.removeMarkups).toHaveBeenCalledWith([42]);
  });
});
