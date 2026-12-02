import { z } from 'zod';
import type { AppUser } from '../types/domain.ts';
import type { SharedWorkspaceSnapshot } from '../firebase/workspace.ts';

export const OFFLINE_COPY_TTL = 24 * 60 * 60 * 1000;
export const OFFLINE_INVENTORY_PARAMETER = 'offline-inventory';
export const OFFLINE_INVENTORY_URL = `?${OFFLINE_INVENTORY_PARAMETER}=1`;
const encoder = new TextEncoder();
const text = z.string().max(500);
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const copySchema = z.object({
  version: z.literal(1), ownerUid: z.string().min(1).max(128),
  sectorCode: text, role: z.enum(['admin_ti', 'colaborador']), departmentId: id,
  savedAt: z.number().int().positive(), expiresAt: z.number().int().positive(),
  departments: z.array(z.object({ id, name: text, code: text, location: text }).strict()).max(10000),
  equipments: z.array(z.object({ id, assetTag: text, serialNumber: text, sesapiAssetNumber: text.nullable().optional(), equipmentType: text, brand: text, model: text, departmentId: id, operationalStatus: text, parentEquipmentId: id.nullable() }).strict()).max(50000),
}).strict();
export type OfflineInventoryData = z.infer<typeof copySchema>;
export interface SealedOfflineCopy {
  version: 1;
  ownerUid: string;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: ArrayBuffer;
}
function validCopy(value: unknown) {
  const result = copySchema.safeParse(value);
  if (!result.success) throw new Error('O inventário recebido não pôde ser preparado. Atualize os dados com internet e tente novamente.');
  return result.data;
}

// Deliberate allowlist: never copy authentication, people, movements, tickets,
// notes or network addresses. A sector can only prepare its own inventory.
export function createOfflineData(user: AppUser, workspace: SharedWorkspaceSnapshot, now = Date.now()): OfflineInventoryData {
  if (!user.active || !user.departmentId || !user.uid) throw new Error('Entre novamente para preparar a consulta offline.');
  const departments = workspace.departments.filter(row => user.role === 'admin_ti' || row.id === user.departmentId)
    .map(({ id, name, code, location }) => ({ id, name, code, location: location || '' }));
  const allowed = new Set(departments.map(row => row.id));
  const equipments = workspace.equipments.filter(row => allowed.has(row.departmentId))
    .map(({ id, assetTag, serialNumber, sesapiAssetNumber, equipmentType, brand, model, departmentId, operationalStatus, parentEquipmentId }) => ({ id, assetTag, serialNumber, sesapiAssetNumber: sesapiAssetNumber ?? null, equipmentType, brand, model, departmentId, operationalStatus, parentEquipmentId: parentEquipmentId ?? null }));
  const equipmentIds = new Set(equipments.map(row => row.id));
  for (const row of equipments) if (row.parentEquipmentId && !equipmentIds.has(row.parentEquipmentId)) row.parentEquipmentId = null;
  return validCopy({ version: 1, ownerUid: user.uid, sectorCode: user.departmentCode || '', role: user.role, departmentId: user.departmentId, savedAt: now, expiresAt: now + OFFLINE_COPY_TTL, departments, equipments });
}
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 310000, salt }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const binding = (ownerUid: string) => encoder.encode(`patriti-offline-inventory-v1:${ownerUid}`);
export async function sealOfflineData(data: OfflineInventoryData, password: string): Promise<SealedOfflineCopy> {
  if (password.length < 12 || password.length > 128) throw new Error('Use uma senha local entre 12 e 128 caracteres.');
  const parsed = validCopy(data);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: binding(parsed.ownerUid) }, await derive(password, salt), encoder.encode(JSON.stringify(parsed)));
  if (ciphertext.byteLength > 16 * 1024 * 1024) throw new Error('O inventário excede o limite da consulta offline neste dispositivo.');
  return { version: 1, ownerUid: parsed.ownerUid, salt, iv, ciphertext };
}
export async function openOfflineData(copy: SealedOfflineCopy, password: string, now = Date.now()): Promise<OfflineInventoryData> {
  let data: OfflineInventoryData;
  try {
    if (copy.version !== 1 || typeof copy.ownerUid !== 'string' || copy.ownerUid.length > 128 || copy.salt?.byteLength !== 16 || copy.iv?.byteLength !== 12 || !copy.ciphertext?.byteLength || copy.ciphertext.byteLength > 16 * 1024 * 1024 || password.length > 128) throw new Error();
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: copy.iv, additionalData: binding(copy.ownerUid) }, await derive(password, copy.salt), copy.ciphertext);
    data = copySchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
    if (data.ownerUid !== copy.ownerUid || data.expiresAt !== data.savedAt + OFFLINE_COPY_TTL || data.savedAt > now + 120000) throw new Error();
    if (data.role !== 'admin_ti' && (data.departments.some(row => row.id !== data.departmentId) || data.equipments.some(row => row.departmentId !== data.departmentId))) throw new Error();
  } catch { throw new Error('Senha da cópia incorreta ou cópia inválida.'); }
  if (now >= data.expiresAt) throw new Error('Esta cópia expirou. Conecte-se e prepare uma nova consulta offline.');
  return data;
}
