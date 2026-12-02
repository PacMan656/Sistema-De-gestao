import { Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { KEYBOARD_ROWS } from '../shared/keyboardLayout.ts';

const TABS = ['Teclado', 'Mouse', 'Impressora'] as const;
const card = 'bg-white border border-slate-200 rounded-xl p-4 space-y-3';
const secondary = 'px-3 py-2 text-xs font-medium bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg';

export function DeviceTestView() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Teclado');
  return (
    <div className="space-y-4">
      <div className="flex gap-1 p-1 bg-slate-100 rounded-lg w-fit" role="group" aria-label="Tipo de teste">
        {TABS.map((name) => (
          <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)} className={`px-4 py-2 text-xs font-medium rounded-md ${tab === name ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>{name}</button>
        ))}
      </div>
      {tab === 'Teclado' ? <KeyboardTest /> : tab === 'Mouse' ? <MouseTest /> : <PrinterTest />}
    </div>
  );
}

function KeyboardTest() {
  const [pressed, setPressed] = useState<string[]>([]);
  const [tested, setTested] = useState<string[]>([]);
  const [last, setLast] = useState('');
  const previous = useRef('');
  const mark = (code: string) => setTested((list) => (list.includes(code) ? list : [...list, code]));
  const all = KEYBOARD_ROWS.flat();
  const count = all.filter(([code]) => tested.includes(code)).length;

  return (
    <div className={card}>
      <p className="text-xs text-slate-600">Clique na área abaixo e pressione cada tecla. Azul = pressionada agora, verde = já respondeu. Para sair pelo teclado, pressione Esc duas vezes. Atalhos reservados pelo Windows (tecla Win, Alt+Tab, Ctrl+Alt+Del) podem não chegar ao navegador.</p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p aria-live="polite"><strong>{count}</strong> de {all.length} teclas testadas{last && <> · Última: <span className="font-mono">{last}</span></>}</p>
        <button type="button" className={secondary} onClick={() => { setTested([]); setPressed([]); setLast(''); }}>Reiniciar</button>
      </div>
      <div
        tabIndex={0}
        aria-label="Área de teste do teclado"
        onClick={(event) => event.currentTarget.focus()}
        onKeyDown={(event) => {
          event.preventDefault();
          if (event.code === 'Escape' && previous.current === 'Escape' && !event.repeat) event.currentTarget.blur();
          previous.current = event.code;
          setPressed((list) => (list.includes(event.code) ? list : [...list, event.code]));
          mark(event.code);
          setLast(`${event.key === ' ' ? 'Espaço' : event.key} (${event.code})`);
        }}
        // PrintScreen só dispara keyup no Windows.
        onKeyUp={(event) => { event.preventDefault(); mark(event.code); setPressed((list) => list.filter((code) => code !== event.code)); }}
        onBlur={() => { setPressed([]); previous.current = ''; }}
        className="space-y-1.5 p-3 rounded-lg border-2 border-dashed border-slate-300 focus:border-blue-600 focus:outline-none overflow-x-auto"
      >
        {KEYBOARD_ROWS.map((row, index) => (
          <div key={index} className="flex gap-1 min-w-[620px]">
            {row.map(([code, label, width = 1]) => (
              <span key={code} style={{ flex: width }} className={`min-w-0 h-10 flex items-center justify-center rounded border text-[11px] text-center ${pressed.includes(code) ? 'bg-blue-600 border-blue-700 text-white' : tested.includes(code) ? 'bg-emerald-100 border-emerald-500 text-emerald-900' : 'bg-slate-50 border-slate-300 text-slate-700'}`}>{label}</span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Os cinco primeiros seguem a ordem de MouseEvent.button.
const MOUSE_CHECKS = ['Botão esquerdo', 'Botão do meio', 'Botão direito', 'Botão voltar', 'Botão avançar', 'Rolagem para cima', 'Rolagem para baixo', 'Duplo clique', 'Movimento'];

function MouseTest() {
  const [done, setDone] = useState<string[]>([]);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const area = useRef<HTMLDivElement>(null);
  const mark = (name: string) => setDone((list) => (list.includes(name) ? list : [...list, name]));

  useEffect(() => {
    const node = area.current!;
    // Listener nativo: o onWheel do React é passivo e não impede a página de rolar.
    const wheel = (event: WheelEvent) => { event.preventDefault(); if (event.deltaY) mark(event.deltaY < 0 ? 'Rolagem para cima' : 'Rolagem para baixo'); };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, []);

  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">Use todos os botões e a rolagem dentro da área. Cada função detectada fica verde.</p>
        <button type="button" className={secondary} onClick={() => setDone([])}>Reiniciar</button>
      </div>
      <div
        ref={area}
        onMouseDown={(event) => { event.preventDefault(); if (event.button < 5) mark(MOUSE_CHECKS[event.button]); }}
        // Impede que os botões laterais naveguem para outra página.
        onMouseUp={(event) => event.preventDefault()}
        onContextMenu={(event) => event.preventDefault()}
        onDoubleClick={() => mark('Duplo clique')}
        onMouseMove={(event) => { const box = event.currentTarget.getBoundingClientRect(); setPosition({ x: Math.round(event.clientX - box.left), y: Math.round(event.clientY - box.top) }); mark('Movimento'); }}
        className="relative h-72 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 select-none overflow-hidden"
      >
        <span className="absolute left-3 top-3 font-mono text-xs text-slate-500">X {position.x} · Y {position.y}</span>
        <span className="pointer-events-none absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full bg-blue-600" style={{ left: position.x, top: position.y }} />
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs" aria-live="polite">
        {MOUSE_CHECKS.map((name) => <li key={name} className={`rounded-lg border px-3 py-2 ${done.includes(name) ? 'bg-emerald-100 border-emerald-500 text-emerald-900' : 'border-slate-200 text-slate-600'}`}>{done.includes(name) ? '✓ ' : '○ '}{name}</li>)}
      </ul>
    </div>
  );
}

const INKS = [
  { id: 'K', name: 'Preto', color: '#000000' },
  { id: 'C', name: 'Ciano', color: '#00ffff' },
  { id: 'M', name: 'Magenta', color: '#ff00ff' },
  { id: 'Y', name: 'Amarelo', color: '#ffff00' },
];

function PrinterTest() {
  const [selected, setSelected] = useState(INKS.map((ink) => ink.id));
  const inks = INKS.filter((ink) => selected.includes(ink.id));
  const sheet = <TestSheet inks={inks} />;
  return (
    <div className={card}>
      <p className="text-xs text-slate-600">Vale para impressoras instaladas neste computador, via USB ou pela mesma rede. Clique em imprimir, escolha a impressora na janela do sistema e, nas opções dela, selecione "Colorido" ou "Preto e branco". Falhas, listras ou tons fracos em uma faixa indicam toner/tinta baixo ou cabeça suja naquela cor. As cores são aproximadas (o driver converte a imagem para CMYK) e este teste não lê o nível do toner.</p>
      <fieldset className="flex flex-wrap items-center gap-3 text-sm">
        <legend className="text-xs font-semibold mb-1">Cores que irão sair na página</legend>
        {INKS.map((ink) => (
          <label key={ink.id} className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={selected.includes(ink.id)} onChange={(event) => setSelected((list) => (event.target.checked ? [...list, ink.id] : list.filter((id) => id !== ink.id)))} />
            {ink.name}
          </label>
        ))}
        <button type="button" className={secondary} onClick={() => setSelected(INKS.map((ink) => ink.id))}>Colorida</button>
        <button type="button" className={secondary} onClick={() => setSelected(['K'])}>Somente preto</button>
      </fieldset>
      <button type="button" disabled={!inks.length} onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg disabled:opacity-50"><Printer className="w-4 h-4" />Imprimir página de teste</button>
      <div className="border border-slate-200 rounded-lg p-4 overflow-x-auto">{sheet}</div>
      {createPortal(<div className="print-sheet">{sheet}</div>, document.body)}
    </div>
  );
}

function TestSheet({ inks }: { inks: typeof INKS }) {
  return (
    <div className="space-y-3 text-black bg-white">
      <div>
        <p className="text-base font-bold">PatriTI · Página de teste de impressora</p>
        <p className="text-xs">{new Date().toLocaleString('pt-BR')} · Cores: {inks.map((ink) => ink.name).join(', ') || 'nenhuma'}</p>
      </div>
      {inks.map((ink) => (
        <div key={ink.id}>
          <p className="text-xs font-semibold">{ink.name}: bloco sólido, degradê e tons</p>
          <div className="h-8" style={{ background: ink.color }} />
          <div className="h-4 mt-1" style={{ background: `linear-gradient(to right, ${ink.color}, #ffffff)` }} />
          <div className="flex mt-1 gap-1">
            {[100, 75, 50, 25, 10].map((level) => <div key={level} className="flex-1 text-[10px] text-center"><div className="h-5 border border-slate-300" style={{ background: `color-mix(in srgb, ${ink.color} ${level}%, #ffffff)` }} />{level}%</div>)}
          </div>
        </div>
      ))}
      {inks.filter((ink) => ink.id !== 'K').length === 3 && (
        <div>
          <p className="text-xs font-semibold">Misturas (vermelho, verde, azul)</p>
          <div className="flex gap-1">{['#ff0000', '#00ff00', '#0000ff'].map((color) => <div key={color} className="flex-1 h-6" style={{ background: color }} />)}</div>
        </div>
      )}
      {inks.some((ink) => ink.id === 'K') && (
        <div>
          <p className="text-xs font-semibold">Nitidez e alinhamento</p>
          <div className="h-6" style={{ background: 'repeating-linear-gradient(to right, #000 0 1px, #fff 1px 4px)' }} />
          {[8, 10, 12, 16].map((size) => <p key={size} style={{ fontSize: size }}>{size}px ABCDEFGHIJKLM 0123456789 áçãõ</p>)}
        </div>
      )}
    </div>
  );
}
