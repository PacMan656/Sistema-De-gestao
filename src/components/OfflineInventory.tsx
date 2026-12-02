import { ArrowLeft, Download, Lock, Search, Trash2, WifiOff, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { createOfflineData, OFFLINE_INVENTORY_URL, openOfflineData, sealOfflineData, type OfflineInventoryData } from '../offline/inventoryCopy.ts';
import { readOfflineCopy, removeOfflineCopy, writeOfflineCopy } from '../offline/storage.ts';

const date = (value: number) => new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Fortaleza', timeZoneName: 'short' });
const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900';

export function OfflineCopyControls() {
  const { appUser, sharedConnected, sharedWorkspace } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const current = useRef({ appUser, sharedConnected });
  current.current = { appUser, sharedConnected };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  if (!appUser) return null;
  return <div className="flex flex-wrap items-center gap-3">
    <button type="button" className="font-semibold underline min-h-10" onClick={() => { setOpen(true); setMessage(''); }}>Preparar consulta offline</button>
    <a className="font-semibold underline min-h-10 inline-flex items-center" href={OFFLINE_INVENTORY_URL}>Abrir consulta offline</a>
    {open && <div className="fixed inset-0 z-50 bg-slate-900/40 p-4 flex items-center justify-center">
      <section role="dialog" aria-modal="true" aria-labelledby="offline-prepare-title" className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-5 sm:p-7 max-h-[90dvh] overflow-y-auto text-sm text-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-3"><h2 id="offline-prepare-title" className="text-lg font-bold">Preparar consulta offline</h2><button type="button" disabled={busy} aria-label="Fechar" className="p-2" onClick={() => { setOpen(false); setPassword(''); setConfirmation(''); }}><X size={20} /></button></div>
        <p>Guarde neste navegador uma cópia criptografada do inventário autorizado, válida por 24 horas. Use um computador autorizado e crie uma senha exclusiva para abrir a cópia.</p>
        <p className="text-slate-600">Inclui equipamentos, setores e vínculos. Documentos pessoais, observações, chamados e mensagens ficam fora da cópia. Sem internet, será possível apenas consultar. O banco Firebase permanece inalterado.</p>
        <p className="text-slate-600">A cópia permanece no dispositivo ao sair do sistema e substitui uma cópia offline anterior. Um bloqueio pelo TI só pode ser verificado com internet; a cópia já preparada poderá ser consultada até expirar.</p>
        <form className="space-y-4" onSubmit={async event => {
          event.preventDefault(); setMessage('');
          if (password !== confirmation) { setMessage('As senhas da cópia precisam ser iguais.'); return; }
          if (!sharedConnected || !sharedWorkspace) { setMessage('Aguarde a sincronização com o Firebase antes de preparar a cópia.'); return; }
          setBusy(true);
          try {
            const registration = await navigator.serviceWorker?.getRegistration();
            if (!registration?.active || !navigator.serviceWorker.controller) throw new Error('Aguarde a instalação do aplicativo e recarregue esta página com internet antes de preparar a cópia.');
            try { await registration.update(); }
            catch { throw new Error('Conecte-se à internet para confirmar a instalação do aplicativo e preparar a cópia.'); }
            if (registration.waiting || registration.installing) throw new Error('Há uma atualização do aplicativo. Recarregue pelo aviso de atualização e prepare a cópia novamente.');
            const data = createOfflineData(appUser, sharedWorkspace);
            const sealed = await sealOfflineData(data, password);
            if (!mounted.current || current.current.appUser?.uid !== appUser.uid || !current.current.sharedConnected) throw new Error('A conexão ou o acesso mudou. Entre novamente antes de preparar a cópia.');
            await writeOfflineCopy(sealed);
            setMessage(`Consulta offline preparada com ${data.equipments.length} equipamentos. Válida até ${date(data.expiresAt)}.`);
          } catch (error) { if (mounted.current) setMessage(error instanceof Error ? error.message : 'Não foi possível preparar a consulta offline.'); }
          finally { if (mounted.current) { setBusy(false); setPassword(''); setConfirmation(''); } }
        }}>
          <label className="block font-medium">Senha da cópia local<input name="offlinePassword" autoComplete="new-password" type="password" required minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} className={inputClass + ' mt-1'} /><span className="text-xs text-slate-500">Pelo menos 12 caracteres. Esta senha não é enviada ao Firebase.</span></label>
          <label className="block font-medium">Repita a senha<input autoComplete="new-password" type="password" required minLength={12} maxLength={128} value={confirmation} onChange={event => setConfirmation(event.target.value)} className={inputClass + ' mt-1'} /></label>
          <button type="submit" disabled={busy || !sharedConnected} className="min-h-11 bg-blue-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 font-semibold inline-flex items-center gap-2"><Download size={17} />{busy ? 'Preparando cópia...' : 'Salvar cópia neste dispositivo'}</button>
        </form>
        {message && <p role="status" className="rounded-lg bg-slate-100 p-3">{message}</p>}
        <a href={OFFLINE_INVENTORY_URL} className="inline-flex min-h-10 items-center font-semibold underline text-blue-700">Abrir ou excluir a cópia local</a>
      </section>
    </div>}
  </div>;
}

// This page mounts before AuthProvider and never invokes appFetch or Firebase.
// It cannot authenticate, queue mutations or upload its local snapshot.
export function OfflineInventoryPage() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [data, setData] = useState<OfflineInventoryData | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { let disposed = false; void readOfflineCopy().then(copy => { if (!disposed) setAvailable(Boolean(copy)); }).catch(() => { if (!disposed) { setAvailable(false); setMessage('O navegador não permitiu ler a cópia local.'); } }); return () => { disposed = true; }; }, []);
  useEffect(() => {
    if (!data) return;
    const timeout = setTimeout(() => { setData(null); setSelected(null); setMessage('A cópia expirou. Conecte-se e prepare uma nova consulta offline.'); }, Math.max(0, data.expiresAt - Date.now()));
    return () => clearTimeout(timeout);
  }, [data]);
  const filtered = data?.equipments.filter(row => (department === 'all' || String(row.departmentId) === department) && [row.assetTag, row.serialNumber, row.sesapiAssetNumber || '', row.brand, row.model, row.equipmentType, data.departments.find(item => item.id === row.departmentId)?.name || ''].some(value => value.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')))) || [];
  const pages = Math.max(1, Math.ceil(filtered.length / 30));
  const activePage = Math.min(page, pages - 1);
  const equipment = data?.equipments.find(row => row.id === selected);
  return <main className="min-h-dvh bg-slate-50 px-4 py-6 sm:p-8 text-slate-900">
    <section className="max-w-6xl mx-auto space-y-5">
      <header className="flex flex-wrap justify-between gap-3 items-center"><div><p className="text-sm font-bold text-blue-700">PatriTI</p><h1 className="text-xl sm:text-2xl font-bold mt-1">Consulta offline do inventário</h1></div><a href={import.meta.env.BASE_URL} className="min-h-11 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 underline"><ArrowLeft size={17} />Voltar ao sistema compartilhado</a></header>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 space-y-2"><p className="font-semibold flex gap-2 items-center"><WifiOff size={18} />Somente leitura · cópia deste dispositivo</p><p>Esta consulta não envia alterações ao Firebase. Sem internet, os computadores não trocam dados. Para atualizar a cópia, conecte-se, entre no sistema e prepare uma nova consulta.</p></div>
      {message && <p role="status" className="rounded-lg border border-slate-200 bg-white p-4 text-sm">{message}</p>}
      {!data && <section className="max-w-lg rounded-xl bg-white border border-slate-200 p-5 sm:p-7 space-y-4">
        <h2 className="font-bold text-lg inline-flex items-center gap-2"><Lock size={20} />Abrir cópia protegida</h2>
        {available === null ? <p>Procurando cópia neste navegador...</p> : !available ? <p className="text-sm text-slate-600">Nenhuma cópia offline foi preparada neste navegador. Com internet, entre no sistema e use Preparar consulta offline. Instale ou abra o aplicativo ao menos uma vez com internet.</p> : <form className="space-y-4" onSubmit={async event => {
          event.preventDefault(); setBusy(true); setMessage(''); const secret = password; setPassword('');
          try { const copy = await readOfflineCopy(); if (!copy) { setAvailable(false); throw new Error('Nenhuma cópia offline disponível.'); } const opened = await openOfflineData(copy, secret); setData(opened); setSearch(''); setDepartment('all'); setPage(0); }
          catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível abrir a cópia.'); }
          finally { setBusy(false); }
        }}><label className="block text-sm font-medium">Senha da cópia local<input name="offlinePassword" autoComplete="off" autoFocus type="password" required maxLength={128} value={password} onChange={event => setPassword(event.target.value)} className={inputClass + ' mt-2'} /></label><button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-blue-700 text-white px-5 py-2 font-semibold disabled:opacity-50">{busy ? 'Abrindo...' : 'Consultar inventário'}</button></form>}
      </section>}
      {data && <>
        <div className="flex flex-wrap justify-between items-start gap-3 text-sm"><div className="space-y-1"><p><strong>Setor do acesso: {data.sectorCode}</strong> · {data.equipments.length} equipamentos</p><p>Atualização: <time dateTime={new Date(data.savedAt).toISOString()}>{date(data.savedAt)}</time></p><p className="text-slate-500">Válida até {date(data.expiresAt)}. Os dados podem ter mudado no sistema compartilhado.</p></div><button type="button" onClick={() => { setData(null); setSelected(null); }} className="min-h-11 px-4 rounded-lg bg-white border border-slate-300 inline-flex items-center gap-2 font-semibold"><Lock size={16} />Bloquear consulta</button></div>
        <div className="flex flex-col sm:flex-row gap-3"><label className="flex-1 relative"><span className="sr-only">Pesquisar equipamento</span><Search size={18} className="absolute left-3 top-3 text-slate-400" /><input placeholder="Patrimônio, série, modelo ou setor" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} className={inputClass + ' pl-10'} /></label><label><span className="sr-only">Filtrar setor</span><select value={department} onChange={event => { setDepartment(event.target.value); setPage(0); }} className={inputClass}><option value="all">Todos os setores da cópia</option>{data.departments.map(row => <option key={row.id} value={row.id}>{row.code} · {row.name}</option>)}</select></label></div>
        <p role="status" className="text-sm text-slate-600">{filtered.length} equipamentos encontrados</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{filtered.slice(activePage * 30, activePage * 30 + 30).map(row => <article key={row.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 break-words"><h2 className="font-bold">{row.assetTag}</h2><p className="text-sm">{row.equipmentType} · {row.brand} {row.model}</p><p className="text-xs text-slate-600">Série: {row.serialNumber}</p>{row.sesapiAssetNumber && <p className="text-xs text-slate-600">N° Patrimônio/SESAPI: {row.sesapiAssetNumber}</p>}<p className="text-sm">{data.departments.find(item => item.id === row.departmentId)?.name}</p><p className="text-xs font-semibold">{row.operationalStatus}</p><button type="button" className="min-h-10 underline font-semibold text-sm text-blue-700" onClick={() => setSelected(row.id)}>Consultar vínculos</button></article>)}</div>
        {pages > 1 && <nav aria-label="Páginas do inventário" className="flex flex-wrap gap-4 items-center text-sm"><button type="button" disabled={activePage === 0} className="min-h-11 underline disabled:opacity-40" onClick={() => setPage(activePage - 1)}>Anterior</button><span>Página {activePage + 1} de {pages}</span><button type="button" disabled={activePage + 1 >= pages} className="min-h-11 underline disabled:opacity-40" onClick={() => setPage(activePage + 1)}>Próxima</button></nav>}
        {equipment && <section className="rounded-xl border border-blue-200 bg-white p-5 space-y-3"><div className="flex justify-between items-center gap-2"><h2 className="font-bold">Vínculos de {equipment.assetTag}</h2><button type="button" className="min-h-10 p-2" aria-label="Fechar vínculos" onClick={() => setSelected(null)}><X size={18} /></button></div><p className="text-sm">Computador principal: {data.equipments.find(row => row.id === equipment.parentEquipmentId)?.assetTag || 'Sem vínculo'}</p><p className="text-sm">Equipamentos e periféricos: {data.equipments.filter(row => row.parentEquipmentId === equipment.id).map(row => `${row.assetTag} (${row.equipmentType})`).join(', ') || 'Nenhum vinculado'}</p></section>}
      </>}
      {available && <footer className="border-t border-slate-200 pt-4 text-sm space-y-3">{!confirmDelete ? <button type="button" onClick={() => setConfirmDelete(true)} className="min-h-11 inline-flex gap-2 items-center underline text-red-700"><Trash2 size={16} />Excluir cópia offline deste dispositivo</button> : <div className="rounded-lg border border-red-200 bg-white p-4 space-y-3"><p>Excluir somente esta cópia offline? Os dados do Firebase e o inventário local antigo serão preservados.</p><div className="flex flex-wrap gap-4"><button type="button" disabled={busy} className="min-h-11 font-semibold underline text-red-700" onClick={async () => { setBusy(true); try { await removeOfflineCopy(); setData(null); setAvailable(false); setSelected(null); setConfirmDelete(false); setMessage('Cópia offline excluída deste dispositivo.'); } catch { setMessage('Não foi possível excluir a cópia local.'); } finally { setBusy(false); } }}>Confirmar exclusão da cópia</button><button type="button" disabled={busy} className="min-h-11 underline" onClick={() => setConfirmDelete(false)}>Cancelar</button></div></div>}</footer>}
    </section>
  </main>;
}
