import { z } from 'zod';

export const SWITCH_PORT_COUNT = 48;
export const MAX_NETWORK_POINTS = 200;
export const MAX_DEVICES_PER_PORT = 8;
const unique = (values: (number | null)[]) => { const set = values.filter((value) => value !== null); return new Set(set).size === set.length; };

const portDeviceSchema = z.object({
  equipmentId: z.number().int().positive().nullable(),
  // Adapter address of the device confirmed on this port, used to recognise it in later scans.
  mac: z.string().regex(/^([0-9A-F]{2}-){5}[0-9A-F]{2}$/).optional(),
});
export type PortDevice = z.infer<typeof portDeviceSchema>;

export const sectorNetworkSchema = z.object({
  networkLinks: z.array(portDeviceSchema.extend({
    port: z.number().int().min(1).max(SWITCH_PORT_COUNT).nullable(),
    // Further devices reached through the same port, such as a computer plugged into a phone.
    extras: z.array(portDeviceSchema).max(MAX_DEVICES_PER_PORT - 1).optional(),
  })).max(MAX_NETWORK_POINTS, `Máximo de ${MAX_NETWORK_POINTS} pontos por setor.`)
    .refine((links) => unique(links.map((link) => link.port)), 'Há portas repetidas.')
    .refine((links) => unique(links.flatMap(equipmentIdsOf)), 'Um equipamento só pode estar em um ponto.'),
});
export type SectorNetworkInput = z.infer<typeof sectorNetworkSchema>;
export type NetworkLink = SectorNetworkInput['networkLinks'][number];

// A point keeps its number because points are only added or removed at the end.
export const networkPointName = (code: string, index: number) => `${code}-${String(index + 1).padStart(2, '0')}`;

/** Also reads the first version of this screen, which saved a point count and a list of ports. */
export function networkLinksOf(sector: { networkLinks?: NetworkLink[]; networkPoints?: number; switchPorts?: number[] }): NetworkLink[] {
  if (sector.networkLinks?.length || (!sector.networkPoints && !sector.switchPorts?.length)) return sector.networkLinks ?? [];
  const ports = sector.switchPorts ?? [];
  return Array.from({ length: Math.max(sector.networkPoints ?? 0, ports.length) }, (_, index) => ({ port: ports[index] ?? null, equipmentId: null }));
}

export const devicesOn = (link: PortDevice & { extras?: PortDevice[] }): PortDevice[] => [{ equipmentId: link.equipmentId, ...(link.mac ? { mac: link.mac } : {}) }, ...(link.extras ?? [])];
export function equipmentIdsOf(link: PortDevice & { extras?: PortDevice[] }): number[] { return devicesOn(link).flatMap((device) => device.equipmentId === null ? [] : [device.equipmentId]); }

/** Builds a point from its devices, keeping a registered equipment as the main one. */
function pointWith(port: number | null, devices: PortDevice[]): NetworkLink {
  const [main = { equipmentId: null }, ...extras] = devices.filter((device) => device.equipmentId !== null || device.mac)
    .sort((a, b) => Number(a.equipmentId === null) - Number(b.equipmentId === null));
  return { port, ...main, ...(extras.length ? { extras } : {}) };
}

/** Moves the equipment to the point on `port`, creating the point if needed; null only unlinks it. */
export function assignPort(links: NetworkLink[], equipmentId: number, port: number | null) {
  const next = links.map((link) => equipmentIdsOf(link).includes(equipmentId) ? pointWith(link.port, devicesOn(link).filter((device) => device.equipmentId !== equipmentId)) : link);
  if (port === null) return next;
  return next.some((link) => link.port === port)
    ? next.map((link) => link.port === port ? { port, equipmentId, ...(link.extras ? { extras: link.extras } : {}) } : link)
    : [...next, { port, equipmentId }];
}

export type ScannedDevice = { ip: string; mac: string; name: string; ports?: number[]; gateway?: boolean };
export const devicesMissingFrom = (before: ScannedDevice[], after: ScannedDevice[]) => before.filter((device) => !after.some((other) => other.mac === device.mac));

// shortcut: only Grandstream phones are known by manufacturer; add prefixes here when another brand is bought.
const PHONE_PREFIXES = ['00-0B-82', 'C0-74-AD', 'EC-74-D7'];
/** A guess from what the device answers; the technician confirms the equipment. */
export function deviceKind({ mac, ports = [], gateway }: ScannedDevice) {
  if (gateway) return 'Roteador principal';
  if (ports.some((port) => port === 9100 || port === 515 || port === 631)) return 'Impressora';
  if (ports.includes(5060) || PHONE_PREFIXES.includes(mac.slice(0, 8))) return 'Telefone';
  return 'Desconhecido';
}

/** Replaces what is recorded on `port` with the confirmed devices; they leave any other point. */
export function confirmDevices(links: NetworkLink[], port: number, confirmed: PortDevice[]): NetworkLink[] {
  const macs = new Set(confirmed.map((device) => device.mac));
  const ids = new Set(confirmed.flatMap((device) => device.equipmentId === null ? [] : [device.equipmentId]));
  return (links.some((link) => link.port === port) ? links : [...links, { port, equipmentId: null }]).map((link) => {
    if (link.port === port) return pointWith(port, confirmed);
    return pointWith(link.port, devicesOn(link)
      .filter((device) => device.equipmentId === null || !ids.has(device.equipmentId))
      .map(({ mac, equipmentId }) => ({ equipmentId, ...(mac && !macs.has(mac) ? { mac } : {}) })));
  });
}

/** New points take the lowest ports not used by this or any other sector. */
export function resizeNetworkLinks(links: NetworkLink[], quantity: number, takenElsewhere: (number | null)[]) {
  const next = links.slice(0, quantity);
  const taken = new Set([...takenElsewhere, ...next.map((link) => link.port)]);
  let port = 1;
  while (next.length < Math.min(quantity, MAX_NETWORK_POINTS)) {
    while (taken.has(port)) port++;
    next.push({ port: port <= SWITCH_PORT_COUNT ? port : null, equipmentId: null });
    taken.add(port);
  }
  return next;
}
