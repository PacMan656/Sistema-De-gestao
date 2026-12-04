import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { isFirebaseMode } from '../lib/runtime.ts';
import { devicesOn, equipmentIdsOf, MAX_NETWORK_POINTS, networkLinksOf, networkPointName, resizeNetworkLinks, SWITCH_PORT_COUNT, type NetworkLink } from '../shared/network.ts';
import { SwitchScanPanel } from './SwitchScanPanel.tsx';
import type { Department, EquipmentItem } from '../types/domain.ts';

// Odd ports on the top row and even ports below, as printed on the switch.
const PORTS = Array.from({ length: SWITCH_PORT_COUNT }, (_, index) => index + 1);
const FRONT_PANEL = [...PORTS.filter((port) => port % 2 === 1), ...PORTS.filter((port) => port % 2 === 0)];

export function NetworkView() {
  const { idToken, sharedWorkspace } = useAuth();
  const [loaded, setLoaded] = useState<{ sectors: Department[]; equipments: EquipmentItem[] }>({ sectors: [], equipments: [] });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // null = nothing edited yet, so live updates keep showing.
  const [draft, setDraft] = useState<NetworkLink[] | null>(null);
  const [quantity, setQuantity] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!idToken || isFirebaseMode) return;
    try {
      const [sectors, equipments] = await Promise.all([apiFetch<Department[]>('/api/departments', idToken), apiFetch<EquipmentItem[]>('/api/equipments', idToken)]);
      setLoaded({ sectors, equipments });
    } catch (error) { setError(error instanceof Error ? error.message : 'Erro ao carregar a rede.'); }
  }, [idToken]);
  useEffect(() => { void load(); }, [load]);

  const sectors = [...(isFirebaseMode ? sharedWorkspace?.departments ?? [] : loaded.sectors)].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const equipments = isFirebaseMode ? sharedWorkspace?.equipments ?? [] : loaded.equipments;
  const selected = sectors.find((sector) => sector.id === selectedId);
  const links = draft ?? (selected ? networkLinksOf(selected) : []);
  const sectorEquipments = equipments.filter((item) => item.departmentId === selectedId);
  const describe = (id: number | null) => {
    const item = equipments.find((candidate) => candidate.id === id);
    return item ? `${item.assetTag} · ${item.equipmentType} ${item.brand} ${item.model}` : '';
  };
  const otherSectors = sectors.filter((sector) => sector.id !== selectedId);
  const otherPorts = otherSectors.flatMap((sector) => networkLinksOf(sector).map((link) => link.port));
  const ownerOf = (port: number) => otherSectors.find((sector) => networkLinksOf(sector).some((link) => link.port === port));
  const rows = sectors.flatMap((sector) => networkLinksOf(sector).map((link, index) => {
    const equipment = devicesOn(link).map((device) => {
      if (!device.equipmentId) return device.mac ? `Aparelho ${device.mac}` : 'Sem equipamento';
      return equipments.some((item) => item.id === device.equipmentId && item.departmentId === sector.id) ? describe(device.equipmentId) : 'Equipamento saiu do setor: revise o vínculo';
    }).join(' + ');
    return { sector, name: networkPointName(sector.code, index), port: link.port, equipment };
  }));
  const visible = rows.filter((row) => `${row.sector.name} ${row.name} ${row.port ? `porta ${row.port}` : 'sem porta'} ${row.equipment}`.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')));
  const used = sectors.reduce((total, sector) => total + networkLinksOf(sector).filter((link) => link.port).length, 0);

  const select = (id: number | null) => { setSelectedId(id); setDraft(null); setQuantity(''); setError(null); setNotice(null); };
  const edit = (next: NetworkLink[]) => { setNotice(null); setDraft(next); };
  // A different equipment on the point invalidates the device recognised there.
  const change = (index: number, values: Partial<NetworkLink>) => edit(links.map((link, position) => { if (position !== index) return link; const { mac, ...rest } = link; return { ...rest, ...(mac && !('equipmentId' in values) ? { mac } : {}), ...values }; }));
  const togglePort = (port: number) => {
    const current = links.findIndex((link) => link.port === port);
    const free = links.findIndex((link) => !link.port);
    if (current >= 0) change(current, { port: null });
    else if (free >= 0) change(free, { port });
    else if (links.length < MAX_NETWORK_POINTS) edit([...links, { port, equipmentId: null }]);
  };
  const save = async (next: NetworkLink[]) => {
    if (!idToken || !selected) return false;
    setBusy(true); setError(null); setNotice(null);
    try {
      await apiFetch(`/api/departments/${selected.id}/network`, idToken, { method: 'PUT', body: JSON.stringify({ networkLinks: next }) });
      await load(); setDraft(null); setNotice(`Rede do setor ${selected.name} salva.`);
      return true;
    } catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível salvar.'); return false; }
    finally { setBusy(false); }
  };

  return <div className="space-y-5">
    <div><h2 className="text-xl font-bold">Infraestrutura de rede</h2><p className="text-sm text-slate-500 mt-1">Switch de {SWITCH_PORT_COUNT} portas: {used} em uso, {SWITCH_PORT_COUNT - used} livres. Pontos de rede cadastrados: {rows.length}.</p></div>
    {error && <p role="alert" className="bg-red-50 text-red-700 border border-red-200 p-3 rounded-lg text-sm">{error}</p>}
    {notice && <p role="status" className="bg-emerald-50 text-emerald-800 p-3 rounded-lg text-sm">{notice}</p>}

    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
      <div className="grid sm:grid-cols-2 gap-4 items-end">
        <label className="text-sm font-medium">Setor<select value={selectedId ?? ''} disabled={busy} onChange={(event) => select(event.target.value ? Number(event.target.value) : null)} className="form-input mt-1.5"><option value="">Selecione um setor para mapear</option>{sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.code} · {sector.name}</option>)}</select></label>
        {selected && <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); edit(resizeNetworkLinks(links, Number(quantity), otherPorts)); setQuantity(''); }}><label className="text-sm font-medium flex-1">Pontos de rede no setor<input type="number" required min={0} max={MAX_NETWORK_POINTS} step={1} value={quantity} placeholder={String(links.length)} disabled={busy} onChange={(event) => setQuantity(event.target.value)} className="form-input mt-1.5" /></label><button type="submit" disabled={busy} className="min-h-11 px-4 rounded-lg bg-slate-900 text-white text-sm">Gerar pontos</button></form>}
      </div>
      <p className="text-xs text-slate-500">{selected ? 'Os novos pontos recebem as primeiras portas livres. Troque a porta e escolha o equipamento na lista, ou clique no switch. Reduzir a quantidade remove os últimos pontos.' : 'Escolha um setor para editar. Cada porta mostra o código do setor vinculado.'}</p>
      <div className="overflow-x-auto pb-2">
        <div className="grid gap-1 bg-slate-900 rounded-lg p-3 min-w-[1100px]" style={{ gridTemplateColumns: `repeat(${SWITCH_PORT_COUNT / 2}, minmax(0, 1fr))` }}>
          {FRONT_PANEL.map((port) => {
            const owner = ownerOf(port);
            const mine = links.some((link) => link.port === port);
            const label = [mine ? selected?.code : null, owner?.code].filter(Boolean).join(' / ');
            return <button key={port} type="button" onClick={() => togglePort(port)} disabled={!selected || busy || (Boolean(owner) && !mine)} aria-pressed={mine} aria-label={`Porta ${port}: ${label || 'livre'}`} title={`Porta ${port}: ${mine ? selected?.name : owner?.name ?? 'livre'}`}
              className={`h-14 rounded text-center border px-0.5 ${mine ? 'bg-blue-600 border-blue-300 text-white' : owner ? 'bg-emerald-100 border-emerald-400 text-emerald-900' : 'bg-slate-100 border-slate-300 text-slate-600 enabled:hover:bg-blue-100'}`}>
              <span className="block text-sm font-bold">{port}</span><span className="block text-[9px] truncate">{label || 'livre'}</span>
            </button>;
          })}
        </div>
      </div>
      {selected && links.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm min-w-[560px]"><thead><tr className="border-b border-slate-200 text-xs text-slate-600"><th className="py-2 pr-3">Ponto</th><th className="py-2 pr-3">Porta</th><th className="py-2">Equipamento</th></tr></thead><tbody>{links.map((link, index) => {
        const name = networkPointName(selected.code, index);
        const stale = link.equipmentId !== null && !sectorEquipments.some((item) => item.id === link.equipmentId);
        return <tr key={name}><td className="py-1.5 pr-3 font-mono whitespace-nowrap">{name}</td>
          <td className="py-1.5 pr-3 w-36"><select aria-label={`Porta do ponto ${name}`} value={link.port ?? ''} disabled={busy} onChange={(event) => change(index, { port: event.target.value ? Number(event.target.value) : null })} className="form-input"><option value="">Sem porta</option>{PORTS.filter((port) => port === link.port || (!otherPorts.includes(port) && !links.some((item) => item.port === port))).map((port) => <option key={port} value={port}>{port}</option>)}</select></td>
          <td className="py-1.5"><select aria-label={`Equipamento do ponto ${name}`} value={link.equipmentId ?? ''} disabled={busy} onChange={(event) => change(index, { equipmentId: event.target.value ? Number(event.target.value) : null })} className="form-input"><option value="">Sem equipamento</option>{stale && <option value={link.equipmentId!}>Equipamento saiu do setor: remova o vínculo</option>}{sectorEquipments.filter((item) => item.id === link.equipmentId || !links.some((other) => equipmentIdsOf(other).includes(item.id))).map((item) => <option key={item.id} value={item.id}>{describe(item.id)}</option>)}</select>{link.extras?.map((extra, position) => <p key={position} className="flex items-center justify-between gap-2 text-xs text-slate-600 mt-1"><span>+ {extra.equipmentId ? describe(extra.equipmentId) || 'Equipamento removido' : `Aparelho ${extra.mac}`}</span><button type="button" disabled={busy} onClick={() => change(index, { extras: link.extras!.length > 1 ? link.extras!.filter((_, other) => other !== position) : undefined })} className="min-h-10 text-blue-700 underline">Remover<span className="sr-only"> do ponto {name}</span></button></p>)}</td></tr>;
      })}</tbody></table></div>}
      {selected && <div className="flex flex-wrap justify-between items-center gap-3"><p className="text-sm"><strong>{links.length}</strong> pontos · {links.filter((link) => link.port).length} com porta · {links.filter((link) => link.equipmentId).length} com equipamento{draft ? ' · alterações não salvas' : ''}</p><div className="flex gap-2">{draft && <button type="button" disabled={busy} onClick={() => setDraft(null)} className="min-h-11 px-4 rounded-lg border border-slate-300 text-sm">Descartar</button>}<button type="button" disabled={busy || !draft} onClick={() => void save(links)} className="min-h-11 px-5 rounded-lg bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">{busy ? 'Salvando...' : 'Salvar mapeamento'}</button></div></div>}
    </section>

    <SwitchScanPanel sectors={sectors} equipments={equipments} selected={selected} describe={describe} blocked={busy || draft !== null} onSave={save} />

    <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
      <label className="block text-sm font-medium">Localizar ponto para manutenção<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Setor, ponto, porta 12 ou patrimônio" className="form-input mt-1.5" /></label>
      {visible.length === 0 ? <p className="text-sm text-slate-500">Nenhum ponto de rede encontrado.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600"><th className="py-2.5 px-3">Setor</th><th className="py-2.5 px-3">Ponto</th><th className="py-2.5 px-3">Porta</th><th className="py-2.5 px-3">Equipamento</th><th className="py-2.5 px-3"><span className="sr-only">Ações</span></th></tr></thead>
        <tbody className="divide-y divide-slate-100">{visible.map((row) => <tr key={`${row.sector.id}-${row.name}`}><td className="py-2.5 px-3">{row.sector.name}</td><td className="py-2.5 px-3 font-mono whitespace-nowrap">{row.name}</td><td className="py-2.5 px-3 tabular-nums">{row.port ?? '—'}</td><td className="py-2.5 px-3">{row.equipment}</td><td className="py-2.5 px-3 text-right"><button type="button" disabled={busy} onClick={() => select(row.sector.id)} className="min-h-10 text-blue-700 underline">Editar<span className="sr-only"> {row.name}</span></button></td></tr>)}</tbody>
      </table></div>}
    </section>
  </div>;
}
