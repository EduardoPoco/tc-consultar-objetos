import type { ColumnSet, InquiredObject, LabelPayload, SelectionGroup, TextLabel } from "../domain/types";
import type { DemoPiece } from "../demo/fixtures";

export interface ColumnSetResult {
  sets: ColumnSet[];
  activeName: string | null;
}

export interface HostSnapshot {
  objects: InquiredObject[];
  totalSelected: number;
  labels: TextLabel[];
  isolated: boolean;
  isolatedRuntimeIds: number[];
  highlightColor: string | null;
  objectColors: Record<string, string>;
  loading: boolean;
  loadedCount: number;
  cancelled: boolean;
  labeling: boolean;
  labelsPlaced: number;
  labelsTotal: number;
  labelsCancelled: boolean;
  selectionId: number;
  /** Bumps when the loaded model is replaced. Runtime ids from the previous model are then meaningless. */
  modelEpoch: number;
  error: string;
  connectionFailed: boolean;
}

export interface ViewerHost {
  readonly mode: "demo" | "trimble";
  subscribe(listener: () => void): () => void;
  snapshot(): HostSnapshot;
  loadColumnSets(): Promise<ColumnSetResult | null>;
  showLabels(payloads: LabelPayload[]): Promise<void>;
  clearLabels(): Promise<void>;
  isolate(objects: InquiredObject[], color: string): Promise<void>;
  resetAppearance(): Promise<void>;
  projectId(): Promise<string>;
  listAllObjects(): Promise<InquiredObject[]>;
  loadCatalog(
    onProgress: (loaded: number, total: number) => void,
    shouldStop: () => boolean,
  ): Promise<{ objects: InquiredObject[]; cancelled: boolean }>;
  selectObjects(refs: Array<{ modelId: string; runtimeId: number }>): Promise<void>;
  colorByObject(entries: Array<{ modelId: string; runtimeId: number; color: string }>): Promise<void>;
  cancelLoad(): void;
}

export interface DemoHost extends ViewerHost {
  readonly mode: "demo";
  pieces(): DemoPiece[];
  select(runtimeIds: number[], how: "set" | "add" | "toggle"): void;
  selectMany(): void;
  clearSelection(): void;
  emitSelection(groups: SelectionGroup[]): void;
  readCount(): number;
}

export function isDemoHost(host: ViewerHost): host is DemoHost {
  return host.mode === "demo";
}
