import { useEffect, useRef, useState } from 'react';
import { confirmDevices, deviceKind, devicesMissingFrom, devicesOn, MAX_DEVICES_PER_PORT, networkLinksOf, SWITCH_PORT_COUNT, type NetworkLink, type ScannedDevice } from '../shared/network.ts';
import type { Department, EquipmentItem } from '../types/domain.ts';

declare global { interface Window { patritiDesktop?: { scanNetwork(): Promise<ScannedDevice[]> } } }

const PORTS = Array.from({ length: SWITCH_PORT_COUNT }, (_, index) => index + 1);
const WAIT_LIMIT = 3 * 60_000;

type Props = {
  sectors: Department[]; equipments: EquipmentItem[]; selected: Department | undefined;
  describe: (id: number | null) => string; blocked: boolean; onSave: (links: NetworkLink[]) => Promise<boolean>;
};

export function SwitchScanPanel({ sectors, equipments, selected, describe, blocked, onSave }: Props) {
  const [devices, setDevices] = useState<ScannedDevice[] | null>(null);
  const [port, setPort] = useState('');
  const [candidates, setCandidates] = useState<ScannedDevice[]>([]);
  // Checked devices of the port being confirmed: address -> registered equipment.
  const [chosen, setChosen] = useState<Record<string, number | null>>({});
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  // Bumping the run number abandons whatever scan loop is still waiting.
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);

  const clearResult = () => { setCandidates([]); setChosen({}); };
  const stop = () => { run.current++; setRunning(false); setStatus(''); };
  useEffect(() => { stop(); clearResult(); setPort(''); setError(''); }, [selected?.id]);

  const placeOf = (address: string) => {
    for (const sector of sectors) for (const link of networkLinksOf(sector)) {
      const device = devicesOn(link).find((item) => item.mac === address);
      if (device) return { sector, link, device };
    }
    return null;
  };
  const savedAt = (address: string) => { const place = placeOf(address); return place ? `${place.link.port ? `Porta ${place.link.port}` : 'Sem porta'} · ${place.sector.name}${place.device.equipmentId ? ` · ${describe(place.device.equipmentId)}` : ''}` : 'Ainda não mapeado'; };
  const savedOnPort = () => { const link = selected && networkLinksOf(selected).find((item) => item.port === Number(port)); return link ? devicesOn(link).filter((device) => device.mac || device.equipmentId) : []; };
  const label = (device: ScannedDevice) => `${deviceKind(device)} · ${device.name || 'sem nome'} · ${device.ip} · ${device.mac}`;

  const start = async (task: (scan: () => Promise<ScannedDevice[] | null>) => Promise<void>) => {
    const current = ++run.current;
    setRunning(true); setError(''); clearResult();
    // Resolves to null once the loop was stopped or replaced.
    const scan = async () => {
      const found = await window.patritiDesktop!.scanNetwork();
      if (current !== run.current) return null;
      setDevices(found);
      return found;
    };
    try { await task(scan); }
    catch (cause) { if (current === run.current) { setError(cause instanceof Error ? cause.message : 'Falha na varredura.'); setStatus(''); } }
    finally { if (current === run.current) setRunning(false); }
  };

  const scanOnce = () => start(async (scan) => {
    setStatus('Escaneando a rede...');
    const found = await scan();
    if (found) setStatus(`${found.length} aparelho(s) encontrado(s).`);
  });

  const suggestion = (device: ScannedDevice, alone: boolean) => {
    const byAddress = equipments.find((item) => item.departmentId === selected?.id && item.networkAddress === device.ip);
    const saved = savedOnPort();
    return byAddress?.id ?? saved.find((item) => item.mac === device.mac)?.equipmentId ?? (alone ? saved[0]?.equipmentId : null) ?? null;
  };

  const identify = () => start(async (scan) => {
    setStatus('Lendo a rede com o cabo ainda conectado. Não desconecte...');
    const before = await scan();
    if (!before) return;
    setStatus(`Agora desconecte o cabo da porta ${port} e aguarde.`);
    const deadline = Date.now() + WAIT_LIMIT;
    while (Date.now() < deadline) {
      const first = await scan();
      if (!first) return;
      const gone = devicesMissingFrom(before, first);
      if (!gone.length) continue;
      // A second reading filters out a device that merely failed to answer once.
      const second = await scan();
      if (!second) return;
      const missing = devicesMissingFrom(gone, second);
      if (!missing.length) continue;
      setCandidates(missing);
      // Two usually means a computer plugged through a phone; more than that is left for the technician to pick.
      if (missing.length <= 2) setChosen(Object.fromEntries(missing.map((device) => [device.mac, suggestion(device, missing.length === 1)])));
      setStatus(`${missing.length} aparelho(s) sumiram da porta ${port}. Reconecte o cabo, marque o que está nessa porta e confirme.${missing.length > 2 ? ' Muitos de uma vez indicam outro switch ou roteador nela.' : ''}`);
      return;
    }
    setStatus('Nenhum aparelho sumiu em 3 minutos. A porta pode estar vazia ou o aparelho desligado.');
  });

  const monitor = () => start(async (scan) => {
    setStatus('Preparando o monitoramento...');
    let previous = await scan();
    if (!previous) return;
    setStatus('Monitorando. Conecte um cabo no switch.');
    for (;;) {
      const next = await scan();
      if (!next) return;
      const arrived = devicesMissingFrom(next, previous);
      if (arrived.length) setStatus(`Conectado agora: ${arrived.map((device) => `${deviceKind(device)} ${device.name || device.ip} → ${savedAt(device.mac)}`).join(' | ')}`);
      previous = next;
    }
  });

  if (!window.patritiDesktop) return <section className="bg-white border border-slate-200 rounded-xl p-4 text-sm text-slate-600">A varredura do switch está disponível somente no aplicativo PatriTI para Windows, instalado no notebook.</section>;

  const macs = Object.keys(chosen);
  const elsewhere = macs.map(placeOf).find((place) => place && place.sector.id !== selected?.id);
  const portOwner = sectors.find((sector) => sector.id !== selected?.id && networkLinksOf(sector).some((link) => link.port === Number(port)));
  const conflict = portOwner ? `A porta ${port} já pertence ao setor ${portOwner.name}.` : elsewhere ? `Um aparelho marcado está salvo no setor ${elsewhere.sector.name}. Remova o vínculo lá antes.` : '';
  const replaced = candidates.length ? savedOnPort().filter((device) => !(device.mac && device.mac in chosen) && !(device.equipmentId && Object.values(chosen).includes(device.equipmentId))) : [];
  const toggle = (device: ScannedDevice, checked: boolean) => setChosen(({ [device.mac]: _removed, ...rest }) => checked ? { ...rest, [device.mac]: suggestion(device, false) } : rest);
  const confirm = async () => {
    if (!selected || !macs.length) return;
    if (await onSave(confirmDevices(networkLinksOf(selected), Number(port), Object.entries(chosen).map(([mac, equipmentId]) => ({ mac, equipmentId }))))) { clearResult(); setPort(''); setStatus('Porta confirmada e salva.'); }
  };
  const button = 'min-h-11 px-4 rounded-lg text-sm disabled:opacity-50';

  return <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
    <div><h3 className="font-bold">Varredura do switch</h3><p className="text-xs text-slate-500 mt-1">O switch não gerenciável não informa as portas: você escolhe a porta, desconecta o cabo e o app descobre qual aparelho sumiu. Aparelhos desligados não aparecem.</p></div>
    <div className="flex flex-wrap items-end gap-2">
      <button type="button" disabled={running} onClick={() => void scanOnce()} className={`${button} bg-slate-900 text-white`}>Escanear rede</button>
      <button type="button" disabled={running} onClick={() => void monitor()} className={`${button} border border-slate-300`}>Monitorar conexões</button>
      <label className="text-sm font-medium w-32">Porta<select value={port} disabled={running || !selected} onChange={(event) => { setPort(event.target.value); clearResult(); }} className="form-input mt-1.5"><option value="">Escolha</option>{PORTS.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      <button type="button" disabled={running || blocked || !selected || !port || Boolean(portOwner)} onClick={() => void identify()} className={`${button} bg-blue-600 text-white font-semibold`}>Identificar porta pelo cabo</button>
      {running && <button type="button" onClick={stop} className={`${button} border border-slate-300`}>Parar</button>}
    </div>
    {!selected && <p className="text-xs text-slate-500">Para mapear uma porta, escolha o setor acima.</p>}
    {selected && blocked && <p className="text-xs text-amber-800">Salve ou descarte as alterações do setor antes de identificar uma porta.</p>}
    <p role="status" className="text-sm font-medium">{status}</p>
    {(error || conflict) && <p role="alert" className="bg-red-50 text-red-700 border border-red-200 p-3 rounded-lg text-sm">{error || conflict}</p>}
    {candidates.length > 0 && <div className="border border-blue-200 bg-blue-50 rounded-lg p-3 space-y-3">
      <fieldset className="space-y-3"><legend className="text-sm font-medium mb-2">Aparelhos na porta {port}</legend>{candidates.map((device) => <div key={device.mac} className="space-y-1">
        <label className="flex items-center gap-2 text-sm min-h-10"><input type="checkbox" checked={device.mac in chosen} disabled={!(device.mac in chosen) && macs.length >= MAX_DEVICES_PER_PORT} onChange={(event) => toggle(device, event.target.checked)} />{label(device)}</label>
        {device.mac in chosen && <><select aria-label={`Equipamento cadastrado para ${device.mac}`} value={chosen[device.mac] ?? ''} onChange={(event) => setChosen({ ...chosen, [device.mac]: event.target.value ? Number(event.target.value) : null })} className="form-input"><option value="">Sem equipamento cadastrado</option>{equipments.filter((item) => item.departmentId === selected?.id).map((item) => <option key={item.id} value={item.id} disabled={item.id !== chosen[device.mac] && Object.values(chosen).includes(item.id)}>{describe(item.id)}</option>)}</select><p className="text-xs text-slate-600">Registro atual: {savedAt(device.mac)}</p></>}
      </div>)}</fieldset>
      {replaced.length > 0 && <p className="text-xs text-amber-800">Ao salvar, sai desta porta: {replaced.map((device) => device.equipmentId ? describe(device.equipmentId) : device.mac).join(', ')}.</p>}
      <div className="flex gap-2"><button type="button" disabled={blocked || !macs.length || Boolean(conflict)} onClick={() => void confirm()} className={`${button} bg-emerald-700 text-white font-semibold`}>Está correto, salvar</button><button type="button" onClick={() => { clearResult(); setStatus(''); }} className={`${button} border border-slate-300 bg-white`}>Cancelar</button></div>
    </div>}
    {devices && <div className="overflow-x-auto"><table className="w-full text-left text-sm min-w-[560px]"><thead><tr className="border-b border-slate-200 text-xs text-slate-600"><th className="py-2 pr-3">Tipo</th><th className="py-2 pr-3">Aparelho</th><th className="py-2 pr-3">IP</th><th className="py-2 pr-3">MAC</th><th className="py-2">Registro</th></tr></thead><tbody className="divide-y divide-slate-100">{devices.map((device) => <tr key={device.mac + device.ip}><td className="py-2 pr-3">{deviceKind(device)}</td><td className="py-2 pr-3">{device.name || '—'}</td><td className="py-2 pr-3 font-mono">{device.ip}</td><td className="py-2 pr-3 font-mono">{device.mac}</td><td className="py-2">{savedAt(device.mac)}</td></tr>)}</tbody></table></div>}
  </section>;
}
