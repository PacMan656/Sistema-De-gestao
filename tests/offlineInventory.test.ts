import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { createOfflineData, OFFLINE_COPY_TTL, openOfflineData, sealOfflineData } from '../src/offline/inventoryCopy.ts';
import type { AppUser, EquipmentItem } from '../src/types/domain.ts';
import type { SharedWorkspaceSnapshot } from '../src/firebase/workspace.ts';

const now = 1800000000000;
const user = { id: 2, uid: 'offline-test-sector', active: true, role: 'colaborador', departmentId: 2, departmentCode: 'RH', email: 'personal@example.invalid', fullName: 'PRIVATE_PERSON' } as AppUser;
const workspace = {
  departments: [{ id: 2, name: 'Recursos Humanos', code: 'RH', location: 'Sede', accessUid: 'PRIVATE_ACCESS', passwordHash: 'PRIVATE_HASH' }, { id: 3, name: 'Financeiro', code: 'FIN', location: 'Sede' }],
  equipments: [
    { id: 10, departmentId: 2, assetTag: 'PC-001', serialNumber: 'SER-PC-001', sesapiAssetNumber: 'SESAPI-001', equipmentType: 'Desktop', brand: 'Marca', model: 'Modelo', operationalStatus: 'Disponível', parentEquipmentId: null, notes: 'PRIVATE_NOTES', currentHolderName: 'PRIVATE_PERSON', currentHolderDocument: 'PRIVATE_DOCUMENT', networkAddress: 'PRIVATE_NETWORK' },
    { id: 11, departmentId: 2, assetTag: 'MON-001', serialNumber: 'SER-MON-001', equipmentType: 'Monitor', brand: 'Marca', model: 'Monitor', operationalStatus: 'Disponível', parentEquipmentId: 10 },
    { id: 12, departmentId: 3, assetTag: 'FIN-001', serialNumber: 'FIN-SERIAL', equipmentType: 'Notebook', brand: 'Marca', model: 'Financeiro', operationalStatus: 'Em Uso', parentEquipmentId: null },
  ] as EquipmentItem[], movements: [{ collaboratorDocument: 'PRIVATE_MOVEMENT' }], incidents: [{ description: 'PRIVATE_INCIDENT' }],
} as unknown as SharedWorkspaceSnapshot;

test('offline copy is scoped to its sector and excludes people, access settings and private records', () => {
  const data = createOfflineData(user, workspace, now);
  assert.deepEqual(data.equipments.map(row => row.id), [10, 11]);
  assert.deepEqual(data.departments.map(row => row.id), [2]);
  assert.equal(data.equipments[1].parentEquipmentId, 10);
  assert.equal(data.expiresAt, now + OFFLINE_COPY_TTL);
  assert.doesNotMatch(JSON.stringify(data), /PRIVATE_|personal@|FIN-001|password|accessUid|movements|incidents/);
  const admin = createOfflineData({ ...user, role: 'admin_ti' }, workspace, now);
  assert.equal(admin.equipments.length, 3);
  assert.throws(() => createOfflineData({ ...user, active: false }, workspace, now));
  assert.equal(workspace.equipments[0].notes, 'PRIVATE_NOTES', 'Preparing a copy must not mutate the source');
});

test('offline copy is encrypted with a separate password; wrong password, tampering and identity substitution fail', async () => {
  const data = createOfflineData(user, workspace, now);
  const password = randomBytes(24).toString('hex');
  const first = await sealOfflineData(data, password);
  const second = await sealOfflineData(data, password);
  assert.notDeepEqual(first.salt, second.salt);
  assert.notDeepEqual(first.iv, second.iv);
  assert.notDeepEqual(first.ciphertext, second.ciphertext);
  assert.doesNotMatch(Buffer.from(first.ciphertext).toString(), /PC-001|Recursos Humanos|SER-PC-001/);
  assert.deepEqual(await openOfflineData(first, password, now), data);
  await assert.rejects(openOfflineData(first, 'incorrect password', now), /Senha da cópia incorreta/);
  const corrupted = structuredClone(first); new Uint8Array(corrupted.ciphertext)[0] ^= 1;
  await assert.rejects(openOfflineData(corrupted, password, now), /cópia inválida/);
  await assert.rejects(openOfflineData({ ...first, ownerUid: 'someone-else' }, password, now), /cópia inválida/);
  await assert.rejects(sealOfflineData(data, 'short'), /12 e 128/);
});

test('offline access expires and rejects future snapshots or invalid retention periods', async () => {
  const password = randomBytes(24).toString('hex');
  const data = createOfflineData(user, workspace, now);
  const copy = await sealOfflineData(data, password);
  assert.equal((await openOfflineData(copy, password, data.expiresAt - 1)).equipments.length, 2);
  await assert.rejects(openOfflineData(copy, password, data.expiresAt), /expirou/);
  await assert.rejects(openOfflineData(copy, password, now - 180000), /cópia inválida/);
  await assert.rejects(openOfflineData(await sealOfflineData({ ...data, expiresAt: data.expiresAt + 1 }, password), password, now), /cópia inválida/);
});
