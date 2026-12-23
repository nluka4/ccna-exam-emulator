import { LabTopology, TopologyLink } from './types';

export interface View { x: number; y: number; width: number; height: number }
export interface DrawnLink { key: string; path: string; aLabel: { x: number; y: number; text: string } | null; bLabel: { x: number; y: number; text: string } | null }

const GAP = 16;

/** Parallel cables between the same two devices are drawn side by side, each with its own labels. */
export function drawLinks(topology: Pick<LabTopology, 'nodes' | 'links'>): DrawnLink[] {
  const at = new Map(topology.nodes.map((node) => [node.id, node]));
  const pair = (link: TopologyLink) => [link.a, link.b].sort().join('|');
  const totals = new Map<string, number>();
  for (const link of topology.links) totals.set(pair(link), (totals.get(pair(link)) ?? 0) + 1);
  const used = new Map<string, number>();
  return topology.links.flatMap((link, index) => {
    const from = at.get(link.a); const to = at.get(link.b);
    if (!from || !to) return [];
    const key = pair(link);
    const place = used.get(key) ?? 0;
    used.set(key, place + 1);
    // The offset direction must not depend on which end is listed first.
    const [first, second] = link.a < link.b ? [from, to] : [to, from];
    const length = Math.hypot(second.x - first.x, second.y - first.y) || 1;
    const shift = (place - (totals.get(key)! - 1) / 2) * GAP;
    const nx = (-(second.y - first.y) / length) * shift;
    const ny = ((second.x - first.x) / length) * shift;
    const x1 = from.x + nx; const y1 = from.y + ny; const x2 = to.x + nx; const y2 = to.y + ny;
    const label = (text: string | null, near: 'a' | 'b') => {
      if (!text) return null;
      const share = Math.min(0.36, 56 / length + (totals.get(key)! > 1 ? place * 0.03 : 0));
      const t = near === 'a' ? share : 1 - share;
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, text: shortPort(text) };
    };
    return [{ key: `${index}`, path: `M${x1} ${y1}L${x2} ${y2}`, aLabel: label(link.aPort, 'a'), bLabel: label(link.bPort, 'b') }];
  });
}

export function shortPort(name: string): string {
  return name.replace(/^FastEthernet/i, 'Fa').replace(/^GigabitEthernet/i, 'Gi').replace(/^Serial/i, 'Se').replace(/^Loopback/i, 'Lo').replace(/^Ethernet/i, 'E');
}

/** Box around everything drawn, with room for labels. */
export function fitView(topology: LabTopology): View {
  const xs = [...topology.nodes.flatMap((node) => [node.x - 60, node.x + 60]), ...topology.decorations.flatMap((item) => [item.x - 50, item.x + 50]), ...topology.areas.flatMap((area) => [area.x - area.rx - 8, area.x + area.rx + 8])];
  const ys = [...topology.nodes.flatMap((node) => [node.y - 40, node.y + 66]), ...topology.decorations.flatMap((item) => [item.y - 35, item.y + 50]), ...topology.areas.flatMap((area) => [area.y - area.ry - 8, area.y + area.ry + 8])];
  const x = Math.min(...xs); const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Zooms around a point that stays still; limited to a quarter and six times the fitted view. */
export function zoomView(view: View, fitted: View, factor: number, center = { x: view.x + view.width / 2, y: view.y + view.height / 2 }): View {
  const width = Math.min(fitted.width * 4, Math.max(fitted.width / 6, view.width * factor));
  const scale = width / view.width;
  return { x: center.x - (center.x - view.x) * scale, y: center.y - (center.y - view.y) * scale, width, height: view.height * scale };
}
