import { z } from 'zod';

export const SWITCH_PORT_COUNT = 48;
export const MAX_NETWORK_POINTS = 200;
const unique = (values: (number | null)[]) => { const set = values.filter((value) => value !== null); return new Set(set).size === set.length; };

export const sectorNetworkSchema = z.object({
  networkLinks: z.array(z.object({
    port: z.number().int().min(1).max(SWITCH_PORT_COUNT).nullable(),
    equipmentId: z.number().int().positive().nullable(),
  })).max(MAX_NETWORK_POINTS, `Máximo de ${MAX_NETWORK_POINTS} pontos por setor.`)
    .refine((links) => unique(links.map((link) => link.port)), 'Há portas repetidas.')
    .refine((links) => unique(links.map((link) => link.equipmentId)), 'Um equipamento só pode estar em um ponto.'),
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

/** Moves the equipment to the point on `port`, creating the point if needed; null only unlinks it. */
export function assignPort(links: NetworkLink[], equipmentId: number, port: number | null) {
  const next = links.map((link) => link.equipmentId === equipmentId ? { ...link, equipmentId: null } : link);
  if (port === null) return next;
  return next.some((link) => link.port === port)
    ? next.map((link) => link.port === port ? { ...link, equipmentId } : link)
    : [...next, { port, equipmentId }];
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
