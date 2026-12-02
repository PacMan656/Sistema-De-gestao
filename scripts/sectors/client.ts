// Substitui src/firebase/client.ts quando o importador roda no Node.
import { initializeApp } from 'firebase/app';
import { getAuth, inMemoryPersistence, setPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { SHARED_APP_URL } from '../../src/shared/deployment.ts';

let ready: Promise<{ auth: ReturnType<typeof getAuth>; db: ReturnType<typeof getFirestore> }>;
export function firebaseClient() {
  return ready ??= (async () => {
    const response = await fetch(`${SHARED_APP_URL}/__/firebase/init.json`);
    if (!response.ok) throw new Error('Não foi possível obter a configuração do Firebase.');
    const app = initializeApp(await response.json());
    const auth = getAuth(app);
    await setPersistence(auth, inMemoryPersistence);
    return { auth, db: getFirestore(app) };
  })();
}
