import { isSameProcess, readProcessIdentity } from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity";
import { loadPersistedRuntimeState, updatePersistedRuntimeState } from "@llmr/core/config/config-repository";

// `version` and `drainSeconds` are of the version whose file the gateway process runs.
export type Marker = { drainSeconds?: number; gatewayPid?: number; gatewayStart?: string; ownerPid: number; ownerStart: string; version?: number };
export type ClaimResult = { owned: true; previous?: Marker } | { by: Marker; owned: false };
type Self = { pid: number; start: string };

function ownershipKey(gatewayId: string): string {
  return `apps-gateway:${gatewayId}`;
}

function thisProcess(): Self {
  const identity = readProcessIdentity(process.pid);
  if (!identity) throw new Error("This process's start time cannot be read, so it cannot own a gateway.");
  return { pid: identity.pid, start: identity.start };
}

// A row that cannot be read names no owner, so a claim may take it.
function parseMarker(value: unknown): Marker | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { drainSeconds, gatewayPid, gatewayStart, ownerPid, ownerStart, version } = value as Record<string, unknown>;
  if (!Number.isInteger(ownerPid) || typeof ownerStart !== "string") return undefined;
  const marker: Marker = { ownerPid: ownerPid as number, ownerStart };
  if (Number.isInteger(gatewayPid) && typeof gatewayStart === "string") {
    marker.gatewayPid = gatewayPid as number;
    marker.gatewayStart = gatewayStart;
  }
  if (Number.isInteger(version) && Number.isInteger(drainSeconds)) {
    marker.drainSeconds = drainSeconds as number;
    marker.version = version as number;
  }
  return marker;
}

function isOwner(marker: Marker | undefined, self: Self): boolean {
  return marker?.ownerPid === self.pid && marker.ownerStart === self.start;
}

// The liveness read runs inside the transaction, so the check and the take are one step.
export async function claimAppsGateway(gatewayId: string, self: Self = thisProcess()): Promise<ClaimResult> {
  let result: ClaimResult = { owned: true };
  await updatePersistedRuntimeState(ownershipKey(gatewayId), (current) => {
    const marker = parseMarker(current);
    if (!marker) return { ownerPid: self.pid, ownerStart: self.start };
    if (!isOwner(marker, self) && isSameProcess(marker.ownerPid, marker.ownerStart)) {
      result = { by: marker, owned: false };
      return marker;
    }
    result = { owned: true, previous: marker };
    return { ...marker, ownerPid: self.pid, ownerStart: self.start };
  });
  return result;
}

// An update of the row by its owner, refused when this process does not own it.
async function updateOwnMarker(gatewayId: string, self: Self, update: (marker: Marker) => Marker): Promise<void> {
  await updatePersistedRuntimeState(ownershipKey(gatewayId), (current) => {
    const marker = parseMarker(current);
    if (!marker || !isOwner(marker, self)) throw new Error(`Process ${self.pid} is not the owner of gateway ${gatewayId}.`);
    return update(marker);
  });
}

// Written before a spawn, with the file the process will read: until the process is identified the marker names no
// pid, so a kill in between leaves a marker that vouches for no process.
export async function recordAppsGatewaySpawn(
  gatewayId: string,
  spawning: { drainSeconds: number; version: number },
  self: Self = thisProcess()
): Promise<void> {
  await updateOwnMarker(gatewayId, self, (marker) => ({ drainSeconds: spawning.drainSeconds, ownerPid: marker.ownerPid, ownerStart: marker.ownerStart, version: spawning.version }));
}

export async function recordAppsGatewayProcess(gatewayId: string, pid: number, start: string, self: Self = thisProcess()): Promise<void> {
  await updateOwnMarker(gatewayId, self, (marker) => ({ ...marker, gatewayPid: pid, gatewayStart: start }));
}

// A publish of the running version's file keeps its process, so the marker names that process by the new number, or the
// next start would not vouch for it. A marker with no drain would drop the number at its next read.
export async function recordAppsGatewayVersionNumber(gatewayId: string, version: number, self: Self = thisProcess()): Promise<void> {
  await updateOwnMarker(gatewayId, self, (marker) => {
    if (marker.drainSeconds === undefined) throw new Error(`The marker of gateway ${gatewayId} names no drain, so it cannot name a version.`);
    return { ...marker, version };
  });
}

export async function releaseAppsGateway(gatewayId: string, self: Self = thisProcess()): Promise<void> {
  await updatePersistedRuntimeState(ownershipKey(gatewayId), (current) => {
    if (current === undefined) return undefined;
    if (!isOwner(parseMarker(current), self)) throw new Error(`Process ${self.pid} is not the owner of gateway ${gatewayId}.`);
    return undefined;
  });
}

export async function readAppsGatewayOwner(gatewayId: string): Promise<Marker | undefined> {
  return parseMarker(await loadPersistedRuntimeState(ownershipKey(gatewayId)));
}
