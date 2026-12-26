import { KeyboardEvent, PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { DeviceIcon } from './DeviceIcon';
import { drawLinks, fitView, View, zoomView } from './topologyGeometry';
import { LabTopology } from './types';

/** Interactive network drawing: select devices, drag to pan, wheel or buttons to zoom. */
export function TopologyCanvas({ topology, selected, onSelect }: { topology: LabTopology; selected: string | null; onSelect: (device: string) => void }) {
  const fitted = useMemo(() => fitView(topology), [topology]);
  const links = useMemo(() => drawLinks(topology), [topology]);
  const [view, setView] = useState<View>(fitted);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; view: View; scale: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  useEffect(() => setView(fitted), [fitted]);

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const onWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      const matrix = element.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      setView((current) => zoomView(current, fitted, event.deltaY > 0 ? 1.12 : 1 / 1.12, point));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [fitted]);

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    if ((event.target as Element).closest('[data-device]')) return;
    const matrix = svg.current?.getScreenCTM();
    drag.current = { x: event.clientX, y: event.clientY, view, scale: matrix?.a || 1 };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const start = drag.current;
    if (!start) return;
    setView({ ...start.view, x: start.view.x - (event.clientX - start.x) / start.scale, y: start.view.y - (event.clientY - start.y) / start.scale });
  }
  const stop = () => { drag.current = null; setDragging(false); };
  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (event.target !== event.currentTarget) return;
    const step = view.width / 12;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => setView({ ...view, x: view.x - step }), ArrowRight: () => setView({ ...view, x: view.x + step }), ArrowUp: () => setView({ ...view, y: view.y - step }), ArrowDown: () => setView({ ...view, y: view.y + step }),
      '+': () => setView(zoomView(view, fitted, 0.8)), '=': () => setView(zoomView(view, fitted, 0.8)), '-': () => setView(zoomView(view, fitted, 1.25)), '0': () => setView(fitted),
    };
    const move = moves[event.key];
    if (move) { event.preventDefault(); move(); }
  }

  const position = new Map([...topology.nodes.map((node) => [node.id, node] as const)]);
  const control = 'grid h-8 min-w-8 place-items-center rounded-md border border-ink-600 bg-ink-900/90 px-2 text-sm font-semibold text-slate-200 hover:border-ink-500';
  return (
    <div className="relative h-full min-h-[260px] overflow-hidden rounded-xl border border-ink-700 bg-ink-900 bg-[radial-gradient(circle,rgb(var(--ink-700))_1px,transparent_1px)] bg-[length:22px_22px]">
      <svg
        ref={svg} viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} preserveAspectRatio="xMidYMid meet" tabIndex={0}
        aria-label="Network topology. Use the arrow keys to move, plus and minus to zoom, 0 to fit." role="group"
        className={`h-full w-full touch-none select-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-400 ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop} onKeyDown={onKeyDown}
      >
        {topology.areas.map((area) => <g key={area.label}><ellipse cx={area.x} cy={area.y} rx={area.rx} ry={area.ry} fill="rgb(var(--brand-500))" fillOpacity={0.05} stroke="rgb(var(--brand-400))" strokeOpacity={0.45} strokeDasharray="6 5" /><text x={area.x} y={area.y - area.ry + 16} textAnchor="middle" fontSize="12" fontWeight="700" fill="rgb(var(--brand-300))">{area.label}</text></g>)}
        {topology.decorations.map((item, index) => { const to = item.to ? position.get(item.to) : undefined; return to && <path key={`line-${index}`} d={`M${item.x} ${item.y}L${to.x} ${to.y}`} stroke="rgb(var(--slate-600))" strokeWidth="1.8" strokeDasharray="6 6" fill="none" />; })}
        {links.map((link) => <path key={link.key} d={link.path} stroke="rgb(var(--slate-500))" strokeWidth="2" fill="none" />)}
        {topology.decorations.map((item, index) => <g key={`item-${index}`} transform={`translate(${item.x} ${item.y})`} aria-hidden>
          {item.kind === 'stub' ? <circle r="4" fill="rgb(var(--slate-600))" /> : <DeviceIcon kind={item.kind === 'cloud' ? 'cloud' : 'host'} muted />}
          {item.label && <text y={item.kind === 'stub' ? 20 : 34} textAnchor="middle" fontSize="12" fill="rgb(var(--slate-400))">{item.label}</text>}
        </g>)}
        {topology.nodes.map((node) => {
          const closed = node.access === 'none';
          const active = selected === node.id;
          const name = node.label.trim() || 'Provider network';
          return (
            <g
              key={node.id} data-device={node.id} transform={`translate(${node.x} ${node.y})`} role="button" tabIndex={0} aria-pressed={active}
              aria-label={closed ? `${name}, no console access` : `Open the console of ${name}${node.access === 'readonly' ? ', view only' : ''}`}
              className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-brand-400 [&:hover>rect]:fill-ink-700"
              onClick={() => onSelect(node.id)}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(node.id); } }}
            >
              <rect x="-38" y="-27" width="76" height={node.label.trim() ? 66 : 54} rx="10" fill="rgb(var(--ink-900))" fillOpacity={0.94} stroke={active ? 'rgb(var(--brand-400))' : 'transparent'} strokeWidth="2" />
              <DeviceIcon kind={node.icon} muted={closed} />
              <text y="32" textAnchor="middle" fontSize="13" fontWeight="600" fill={closed ? 'rgb(var(--slate-400))' : 'rgb(var(--fg))'}>{node.label}</text>
              {node.access !== 'full' && node.label.trim() && <text x="30" y="-16" textAnchor="middle" fontSize="11" fill="rgb(var(--amber-300))">{closed ? '✕' : '◉'}<title>{closed ? 'No console access' : 'View only'}</title></text>}
              {node.note && <text y="51" textAnchor="middle" fontSize="11" fill="rgb(var(--slate-400))" stroke="rgb(var(--ink-900))" strokeWidth="3" paintOrder="stroke">{node.note}</text>}
            </g>
          );
        })}
        {links.flatMap((link) => [link.aLabel, link.bLabel].map((label, end) => label && <text key={`${link.key}-${end}`} x={label.x} y={label.y + 4} textAnchor="middle" fontSize="11" fontFamily="'JetBrains Mono Variable', monospace" fill="rgb(var(--slate-300))" stroke="rgb(var(--ink-900))" strokeWidth="4" paintOrder="stroke" pointerEvents="none">{label.text}</text>))}
      </svg>
      <div className="absolute bottom-2 right-2 flex gap-1">
        <button type="button" className={control} onClick={() => setView(zoomView(view, fitted, 0.8))} aria-label="Zoom in">+</button>
        <button type="button" className={control} onClick={() => setView(zoomView(view, fitted, 1.25))} aria-label="Zoom out">−</button>
        <button type="button" className={control} onClick={() => setView(fitted)}>Fit</button>
      </div>
    </div>
  );
}
