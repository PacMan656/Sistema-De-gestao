import { randomBytes } from 'node:crypto';

// "SALA DE TI" fica de fora: é o setor TI, criado no primeiro acesso.
export const SECTORS = [
  ['FATURAMENTO', 'FATURAMENTO'],
  ['CENTRO DE ABAST. FARMACEUTICO', 'CAF'],
  ['CONSULTORIO 1', 'CONSULTORIO1'],
  ['CONSULTORIO 2', 'CONSULTORIO2'],
  ['CONSULTORIO 3', 'CONSULTORIO3'],
  ['SALA DE ASSISTENTE SOCIAL', 'ASSISTENTE-SOCIAL'],
  ['SALA DE TRIAGEM', 'TRIAGEM'],
  ['RECEPÇAO', 'RECEPCAO'],
  ['SALA DE COLETA DE EXAMES', 'COLETA'],
  ['SALA AMARELA 1', 'AMARELA1'],
  ['SALA DE ELETROCARDIOGRAMA', 'ECG'],
  ['FARMACIA/DISTRIBUIÇÃO S/MEDICAÇÃO', 'FARMACIA'],
  ['SALA VERMELHA', 'VERMELHA'],
  ['COORDENAÇÃO DE ENFERMAGEM', 'COORD-ENFERMAGEM'],
  ['SALA AMARELA 2', 'AMARELA2'],
  ['COPA', 'COPA'],
  ['SALA DE MEDICAÇÃO', 'MEDICACAO'],
  ['ROUPARIO', 'ROUPARIO'],
] as const;

type Call = (route: string, method?: string, body?: unknown) => Promise<Response>;

/** Cria os setores que faltam. Cada senha é entregue a `savePassword` antes do cadastro, para não se perder. */
export async function importSectors(call: Call, savePassword: (name: string, code: string, password: string) => void) {
  const read = async (response: Response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Falha ${response.status}`);
    return data;
  };
  const existing: { name: string; code: string }[] = await read(await call('/departments'));
  const created: string[] = [];
  for (const [name, code] of SECTORS) {
    if (existing.some(row => row.code === code || row.name.trim().toUpperCase() === name)) continue;
    const password = randomBytes(12).toString('base64url');
    savePassword(name, code, password);
    await read(await call('/departments', 'POST', { name, code, location: 'Sede', password }));
    created.push(code);
  }
  return created;
}
