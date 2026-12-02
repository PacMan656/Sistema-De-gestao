import { createOfflineData, sealOfflineData } from '../src/offline/inventoryCopy.ts';
import { readOfflineCopy, writeOfflineCopy } from '../src/offline/storage.ts';
import type { AppUser, EquipmentItem } from '../src/types/domain.ts';
import type { SharedWorkspaceSnapshot } from '../src/firebase/workspace.ts';
export { readOfflineCopy };

function legacyAccess(write = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('patriti-test-legacy-sentinel', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('records');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result; const tx = db.transaction('records', write ? 'readwrite' : 'readonly'); const store = tx.objectStore('records');
      const operation = write ? store.put('preserved', 'sentinel') : store.get('sentinel');
      tx.oncomplete = () => { const value = write ? 'preserved' : operation.result; db.close(); resolve(value); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  });
}
export const legacyValue = () => legacyAccess();
export async function seed(password: string) {
  await legacyAccess(true);
  const user = { id: 2, uid: 'offline-ui-test', active: true, role: 'colaborador', departmentId: 2, departmentCode: 'RH' } as AppUser;
  const workspace = {
    departments: [{ id: 2, name: 'Recursos Humanos', code: 'RH', location: 'Sede', costCenter: null }],
    equipments: [
      { id: 10, departmentId: 2, assetTag: 'PC-OFFLINE-001', serialNumber: 'SER-PC-OFFLINE', equipmentType: 'Desktop', brand: 'Marca de teste', model: 'Estação administrativa', operationalStatus: 'Disponível', parentEquipmentId: null, currentHolderDocument: 'PRIVATE_DOCUMENT' },
      { id: 11, departmentId: 2, assetTag: 'MON-OFFLINE-001', serialNumber: 'SER-MON-OFFLINE', equipmentType: 'Monitor', brand: 'Marca de teste', model: 'Tela de teste', operationalStatus: 'Disponível', parentEquipmentId: 10 },
    ] as EquipmentItem[], movements: [], incidents: [],
  } as SharedWorkspaceSnapshot;
  const sealed = await sealOfflineData(createOfflineData(user, workspace), password);
  await writeOfflineCopy(sealed);
  const stored = await readOfflineCopy();
  return Boolean(stored && !new TextDecoder().decode(stored.ciphertext).includes('PC-OFFLINE-001'));
}
