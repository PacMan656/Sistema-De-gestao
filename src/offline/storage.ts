import type { SealedOfflineCopy } from './inventoryCopy.ts';

// Separate database: never opens or alters the old browser inventory or Firebase.
const DATABASE = 'patriti-encrypted-offline-inventory-v1';
const STORE = 'copy';
async function access<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(new Error('Não foi possível acessar a cópia local neste navegador.'));
    opening.onblocked = () => reject(new Error('Feche outras abas do PatriTI e tente novamente.'));
    opening.onsuccess = () => {
      const db = opening.result;
      db.onversionchange = () => db.close();
      const transaction = db.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      transaction.oncomplete = () => { db.close(); resolve(request.result); };
      transaction.onabort = transaction.onerror = () => { db.close(); reject(new Error('Não foi possível guardar ou ler a cópia local. Confira o espaço e as permissões do navegador.')); };
    };
  });
}
export const readOfflineCopy = () => access<SealedOfflineCopy | undefined>('readonly', store => store.get('current'));
export const writeOfflineCopy = (copy: SealedOfflineCopy) => access('readwrite', store => store.put(copy, 'current'));
export const removeOfflineCopy = () => access('readwrite', store => store.delete('current'));
export async function removeRevokedOfflineCopy(uid: string) {
  // Inspect and delete in one transaction to avoid removing a newer user's copy.
  await new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(new Error('Cópia local indisponível.'));
    opening.onsuccess = () => {
      const db = opening.result; const tx = db.transaction(STORE, 'readwrite'); const store = tx.objectStore(STORE);
      const read = store.get('current');
      read.onsuccess = () => { if (read.result?.ownerUid === uid) store.delete('current'); };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Não foi possível remover a cópia local.')); };
    };
  });
}
