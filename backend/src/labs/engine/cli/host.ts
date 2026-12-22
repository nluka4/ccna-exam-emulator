import { parseIp, parseIp6 } from '../ip';
import { addressOf, l3Ports, macOf, Net } from '../l3';
import { acceptLease, connect, dhcpOffer, exchange, ftpPassive, ping, ping6, resolveName, toAddress } from '../traffic';
import { DeviceState, LabState } from '../types';

export const HOST_COMMANDS: Array<[string, string]> = [
  ['ipconfig', 'Show addressing (also /all, /release, /renew)'], ['ping <host>', 'Test reachability by address or name'], ['tracert <host>', 'List the routers on the path'],
  ['nslookup <name>', 'Query the DNS server'], ['http <host>', 'Open a web page (TCP port 80)'], ['ftp <host>', 'Transfer a file with passive FTP'], ['ssh <host>', 'Test an SSH connection (TCP port 22)'], ['telnet <host>', 'Test a Telnet connection (TCP port 23)'], ['arp', 'Show this host\'s gateway'], ['cls', 'Clear the screen'],
];

/** Command prompt of an end host. Hosts are diagnostic tools here: their settings come from the lab. */
export function runHost(state: LabState, device: DeviceState, net: () => Net, line: string): string[] {
  const [command = '', ...args] = line.trim().split(/\s+/);
  const target = args[0]?.replace(/^https?:\/\//i, '').replace(/\/.*$/, '') ?? '';
  const port = l3Ports(device, state)[0];
  const current = port ? addressOf(device, port) : null;
  const lookup = (): { address: string } | { error: string[] } => {
    const result = toAddress(state, net(), device.id, target);
    return result.address ? { address: result.address } : { error: [`Could not find host ${target} (${result.reason}).`] };
  };
  switch (command.toLowerCase()) {
    case 'help': case '?': return ['Available commands:', ...HOST_COMMANDS.map(([name, help]) => `  ${name.padEnd(18)}${help}`)];
    case 'hostname': return [device.config.hostname];
    case 'ipconfig': {
      const option = args.join(' ').toLowerCase().replace(/^\//, '');
      if (option === 'release') { if (!device.host?.dhcp) return ['This host uses a static address.']; const lease = device.runtime.lease; delete device.runtime.lease; if (lease) state.devices[lease.server]!.runtime.dhcpBindings = state.devices[lease.server]!.runtime.dhcpBindings.filter((item) => item.client !== device.id); return ['Address released.']; }
      if (option === 'renew') {
        if (!device.host?.dhcp) return ['This host uses a static address.'];
        const offer = dhcpOffer(state, net(), device.id);
        if (!offer.lease) { delete device.runtime.lease; return [`Unable to contact a DHCP server: ${offer.reason}.`]; }
        acceptLease(state, device.id, offer);
        return runHost(state, device, net, 'ipconfig /all');
      }
      if (option && option !== 'all') return ['Usage: ipconfig [/all | /release | /renew]'];
      const lease = device.runtime.lease;
      const rows: Array<[string, string]> = [['IPv4 Address', current?.address ?? (device.host?.dhcp ? '0.0.0.0 (no lease)' : 'not configured')], ['Subnet Mask', current?.mask ?? '0.0.0.0'], ['Default Gateway', lease ? lease.gateway ?? '' : device.host?.gateway ?? '']];
      if (device.host?.address6) rows.push(['IPv6 Address', device.host.address6], ['IPv6 Gateway', device.host.gateway6 ?? '']);
      if (option === 'all') rows.push(['Physical Address', macOf(device, port ?? '')], ['DHCP Enabled', device.host?.dhcp ? 'Yes' : 'No'], ['DNS Servers', (lease ? lease.dns : device.host?.dns) ?? ''], ['DNS Suffix', (lease ? lease.domain : device.host?.domain) ?? ''], ...(lease ? [['WINS Server', lease.netbios ?? ''] as [string, string]] : []));
      return ['Ethernet adapter:', ...rows.map(([name, value]) => `   ${name.padEnd(18, ' .')}: ${value}`)];
    }
    case 'ping': {
      if (!target) return ['Usage: ping <address or name>'];
      if (target.includes(':') && parseIp6(target) !== null) { const ok = ping6(state, net(), device.id, target); return [`Pinging ${target.toUpperCase()}:`, ...Array<string>(4).fill(ok ? `Reply from ${target.toUpperCase()}: time<1ms` : 'Request timed out.'), `Packets: Sent = 4, Received = ${ok ? 4 : 0}`]; }
      const found = lookup();
      if ('error' in found) return found.error;
      const result = ping(state, net(), device.id, found.address);
      const failure = result.forward && !result.forward.ok && result.forward.at !== device.id && ['no-route', 'filtered', 'unreachable'].includes(result.forward.reason) ? 'Destination host unreachable.' : 'Request timed out.';
      return [`Pinging ${parseIp(target) === null ? `${target} [${found.address}]` : target}:`, ...Array<string>(4).fill(result.ok ? `Reply from ${found.address}: bytes=32 time<1ms TTL=${128 - (result.forward?.path.length ?? 1) + 1}` : failure), `Packets: Sent = 4, Received = ${result.ok ? 4 : 0}, Lost = ${result.ok ? 0 : 4}`];
    }
    case 'tracert': case 'traceroute': {
      if (!target) return ['Usage: tracert <address or name>'];
      const found = lookup();
      if ('error' in found) return found.error;
      const result = exchange(state, net(), device.id, { protocol: 'icmp', destination: found.address, destinationPort: 0, icmp: 'echo' });
      return [`Tracing route to ${found.address}:`, ...(result.forward?.path ?? []).map((hop, index) => `  ${index + 1}    <1 ms    ${hop}`), result.ok ? 'Trace complete.' : `  ${(result.forward?.path.length ?? 0) + 1}    *        Request timed out.`];
    }
    case 'nslookup': {
      if (!target) return ['Usage: nslookup <name>'];
      const result = resolveName(state, net(), device.id, target);
      return [`Server:  ${(device.runtime.lease ? device.runtime.lease.dns : device.host?.dns) ?? 'none'}`, ...(result.address ? [`Name:    ${result.query}`, `Address: ${result.address}`] : [`*** Can't find ${result.query}: ${result.reason}`])];
    }
    case 'http': case 'browse': case 'curl': {
      if (!target) return ['Usage: http <address or name>'];
      const found = lookup();
      if ('error' in found) return found.error;
      const result = connect(state, net(), device.id, found.address, 80);
      return result.ok ? [`Connected to ${found.address} port 80`, 'HTTP/1.1 200 OK'] : [`Connection to ${found.address} port 80 failed: ${result.reason}`];
    }
    case 'ftp': {
      if (!target) return ['Usage: ftp <address or name>'];
      const found = lookup();
      if ('error' in found) return found.error;
      const result = ftpPassive(state, net(), device.id, found.address);
      return result.ok ? [`Connected to ${found.address} port 21`, '227 Entering Passive Mode', '226 Transfer complete'] : [`FTP ${result.stage} connection to ${found.address} failed: ${result.reason}`];
    }
    case 'ssh': case 'telnet': {
      const name = target.split('@').pop() ?? '';
      if (!name) return [`Usage: ${command.toLowerCase()} <address or name>`];
      const found = toAddress(state, net(), device.id, name);
      if (!found.address) return [`Could not find host ${name} (${found.reason}).`];
      const result = connect(state, net(), device.id, found.address, command.toLowerCase() === 'ssh' ? 22 : 23);
      return [result.ok ? `Connected to ${found.address}: login prompt received` : `Connection to ${found.address} failed: ${result.reason}`];
    }
    case 'arp': return [device.host?.gateway || device.runtime.lease?.gateway ? `Default gateway ${device.runtime.lease?.gateway ?? device.host?.gateway}` : 'No gateway configured'];
    default: return [`'${command}' is not a command on this host. Type help for the list.`];
  }
}
