/**
 * Suggests the course day (Jeremy's IT Lab CCNA, days 1-63) an imported question belongs
 * to, from the words it uses. Each day has weighted patterns; matches in the question text
 * count most, then the source category, the answer choices and finally the explanation.
 * It only sorts questions into topics for browsing and practice: it never touches answers.
 */

type Rule = [RegExp, number];

const RULES: Record<number, Rule[]> = {
  1: [[/\bnetwork devices?\b/i, 3], [/\b(next[- ]generation (firewall|ips)|ngfw|ngips)\b/i, 4], [/\bfirewalls?\b/i, 2], [/\b(ips|ids)\b/i, 1], [/\bhubs?\b/i, 1], [/\bendpoints?\b/i, 1]],
  2: [[/\bcables?\b|\bcabling\b/i, 3], [/\b(utp|stp cable|coax(ial)?|fib(er|re)|single-?mode|multi-?mode)\b/i, 3], [/\b(rj-?45|rj-?11|bnc|db-?9|lc|sc|st) connectors?\b|\bconnectors?\b/i, 3], [/\b(straight-through|crossover|rollover|auto-?mdix)\b/i, 4], [/\b\d+(g)?base-?[a-z0-9]+\b/i, 3], [/\bcat ?[56]e?\b/i, 3], [/\bsfp\b|\btransceiver/i, 2]],
  3: [[/\bosi\b/i, 3], [/\btcp\/ip model\b/i, 4], [/\b(physical|data link|network|transport|session|presentation|application) layer\b/i, 2], [/\bencapsulat|\bde-?encapsulat|\bpdu\b/i, 2], [/\blayer [1-7]\b/i, 1]],
  4: [[/\benable (secret|password)\b/i, 4], [/\bservice password-encryption\b/i, 5], [/\bprivileged exec\b|\buser exec\b/i, 3], [/\b(running|startup)-config\b/i, 2], [/\btype [0-9] (password|hash)|\btype [5789]\b/i, 3], [/\bline con(sole)? 0\b|\bconsole (port|password|line)\b/i, 2], [/\bpassword (7|0|5)\b|\bsecret (0|5|8|9)\b/i, 3]],
  5: [[/\bethernet (frame|header|trailer)\b/i, 4], [/\b(preamble|sfd|start frame delimiter)\b/i, 4], [/\bfcs\b|\bframe check sequence\b/i, 3], [/\bmac address(es)? table\b|\bcam table\b/i, 3], [/\bflood(s|ing|ed)?\b/i, 2], [/\bunknown unicast\b/i, 3], [/\bmac addresses?\b/i, 1], [/\bethernet\b/i, 1]],
  6: [[/\barp\b/i, 2], [/\baddress resolution protocol\b/i, 3], [/\bping\b/i, 1], [/\bshow arp\b|\barp (table|cache|request|reply)\b/i, 3]],
  7: [[/\bclass(ful)? [abc]\b|\bclass [abcde] (address|network)\b/i, 3], [/\bdotted decimal\b|\bbinary\b/i, 2], [/\bbroadcast address\b|\bnetwork address\b/i, 2], [/\bipv4 address(es|ing)?\b/i, 1], [/\bprivate (ip|ipv4) address|\brfc ?1918\b/i, 3], [/\b(apipa|169\.254)\b/i, 3], [/\bglobally routable\b|\bpublic (ip|ipv4) address/i, 4], [/\bloopback address\b|\b127\.0\.0\.\d\b/i, 2]],
  8: [[/\bip address \d/i, 2], [/\bshow ip interface brief\b/i, 3], [/\bno shutdown\b/i, 2]],
  9: [[/\bspeed\b.*\bduplex\b|\bduplex\b/i, 3], [/\b(runts?|giants?|baby giants?|late collisions?|crc errors?|input errors?|alignment errors?)\b/i, 4], [/\bshow interfaces? status\b/i, 4], [/\binterface range\b/i, 3], [/\berr-?disabled\b/i, 1]],
  10: [[/\bipv4 header\b/i, 5], [/\b(ttl|time to live)\b/i, 3], [/\b(identification|flags|fragment offset|header checksum|protocol field|ihl)\b/i, 2], [/\bfragment/i, 2]],
  11: [[/\bstatic routes?\b/i, 4], [/\bip route \d/i, 4], [/\bdefault (route|gateway)\b/i, 2], [/\bgateway of last resort\b/i, 3], [/\blongest[- ]prefix\b|\bmost specific\b/i, 4], [/\bfloating static\b/i, 5], [/\brouting table\b|\bshow ip route\b/i, 2], [/\bnext[- ]hop\b/i, 2], [/\b0\.0\.0\.0 0\.0\.0\.0\b/i, 2]],
  12: [[/\blife of a packet\b/i, 5], [/\bdestination mac\b.*\b(router|gateway)\b/i, 3]],
  13: [[/\bsubnet(s|ting|ted)?\b/i, 2], [/\bsubnet mask\b/i, 3], [/\bhosts? (per|on each|in each) subnet\b|\busable (host|address)/i, 4], [/\bhow many (hosts|subnets|usable)\b/i, 4], [/\/(2[4-9]|30|31|32)\b/, 1], [/\b255\.255\.255\.\d+\b/, 2], [/\b1{8}\.1{8}\.1{8}\.[01]{8}\b/, 4]],
  14: [[/\/(1[6-9]|2[0-3])\b/, 1], [/\b255\.255\.(\d{1,3})\.0\b/, 1]],
  15: [[/\bvlsm\b|\bvariable[- ]length subnet/i, 6], [/\b(marketing|administration|research|sales|engineering)\b.*\/\d\d/i, 3]],
  16: [[/\bvlans?\b/i, 2], [/\baccess (port|mode)\b|\bswitchport mode access\b|\bswitchport access vlan\b/i, 3], [/\bbroadcast domains?\b/i, 2]],
  17: [[/\btrunk(s|ing)?\b/i, 3], [/\b802\.1q\b|\bdot1q\b/i, 3], [/\bnative vlan\b/i, 4], [/\bswitchport trunk\b|\ballowed vlan\b/i, 3], [/\btag(ged|ging)?\b/i, 1]],
  18: [[/\brouter[- ]on[- ]a[- ]stick\b|\broas\b/i, 6], [/\bsub-?interfaces?\b/i, 4], [/\bsvi\b|\bswitch virtual interface\b|\binterface vlan \d/i, 4], [/\blayer 3 switch|\bmultilayer switch|\bip routing\b/i, 4], [/\bencapsulation dot1q\b/i, 4], [/\binter-?vlan\b/i, 4]],
  19: [[/\bdtp\b|\bdynamic trunking protocol\b/i, 6], [/\bvtp\b|\bvlan trunking protocol\b/i, 6], [/\bdynamic (desirable|auto)\b/i, 4], [/\bnonegotiate\b/i, 4], [/\bvtp (server|client|transparent)\b/i, 2]],
  20: [[/\bspanning[- ]tree\b|\bstp\b/i, 3], [/\broot bridge\b|\bbridge id\b|\bbridge priority\b/i, 4], [/\bbpdus?\b/i, 2], [/\broot port\b|\bdesignated port\b|\bnon-?designated\b/i, 3], [/\bblocking state\b|\bswitching loops?\b|\bbroadcast storm/i, 3], [/\bpriority: ?\d{4,5}\b/i, 3]],
  21: [[/\bportfast\b/i, 4], [/\bbpdu ?(guard|filter)\b/i, 5], [/\broot guard\b|\bloop guard\b/i, 5], [/\b(listening|learning|forwarding) state\b/i, 2], [/\b(hello|max age|forward delay) timer\b/i, 3]],
  22: [[/\brstp\b|\brapid (stp|spanning|pvst)/i, 6], [/\b802\.1w\b/i, 5], [/\balternate port\b|\bbackup port\b/i, 5], [/\bdiscarding\b/i, 3], [/\bpvst\+?\b|\bmstp?\b|\b802\.1s\b|\b802\.1d\b/i, 3]],
  23: [[/\betherchannel\b/i, 6], [/\blacp\b|\bpagp\b/i, 5], [/\bport-?channel\b|\bchannel-group\b/i, 5], [/\blink aggregation\b/i, 4], [/\bchannel-group \d+ mode\b/i, 3]],
  24: [[/\badministrative distance\b|\bAD\b/, 4], [/\bdynamic routing\b/i, 3], [/\b(distance[- ]vector|link[- ]state)\b/i, 3], [/\bmetric\b/i, 2], [/\b(igp|egp|bgp)\b/i, 2], [/\bequal[- ]cost\b|\becmp\b|\bload[- ]balanc/i, 2], [/\bdifferent routing protocol/i, 3]],
  25: [[/\beigrp\b/i, 5], [/\brip(v2)?\b/i, 4], [/\bfeasible successor\b|\bsuccessor\b|\bvariance\b/i, 4]],
  26: [[/\bospf\b/i, 3], [/\blsas?\b|\blsdb\b|\blink[- ]state advertisement/i, 3], [/\bareas?\b/i, 1], [/\brouter[- ]id\b/i, 3], [/\bdefault-information originate\b/i, 4], [/\bnetwork \d+\.\d+\.\d+\.\d+ \d+\.\d+\.\d+\.\d+ area\b/i, 3]],
  27: [[/\bospf cost\b|\breference bandwidth\b|\bauto-cost\b/i, 4], [/\bpassive-interface\b/i, 3], [/\bip ospf \d+ area\b/i, 3], [/\bcost\b/i, 1]],
  28: [[/\b(dr|bdr|drother)\b|\bdesignated router\b/i, 4], [/\badjacenc(y|ies)\b|\bneighbou?r(s|ship)?\b/i, 2], [/\b(hello|dead) (timer|interval)\b|\bhello \d+, dead \d+\b/i, 3], [/\bnetwork type\b|\bpoint-to-point\b|\bbroadcast network\b/i, 3], [/\bospf priority\b/i, 4], [/\b(full|2-?way|exstart|exchange|loading) state\b/i, 4]],
  29: [[/\bhsrp\b|\bvrrp\b|\bglbp\b/i, 6], [/\bfirst[- ]hop redundancy\b|\bfhrp\b/i, 6], [/\bvirtual (ip|mac) address\b/i, 3], [/\bstandby router\b|\bactive router\b/i, 3]],
  30: [[/\btcp\b/i, 2], [/\budp\b/i, 2], [/\bport (number )?\d+\b|\bwell-known port/i, 2], [/\bthree-way handshake\b|\bsyn\b|\bfin\b/i, 4], [/\bwindow(ing)?\b|\bsequence number\b|\backnowledg(e)?ment\b/i, 2], [/\bconnection-?(oriented|less)\b/i, 3]],
  31: [[/\bipv6\b/i, 3], [/\babbreviat|\bshorten|\bcompress(ed)? (form|notation)\b/i, 3], [/\b[0-9a-f]{1,4}::[0-9a-f]{0,4}/i, 1], [/\bipv6 address\b/i, 2]],
  32: [[/\beui-?64\b/i, 5], [/\blink-local\b|\bunique local\b|\bula\b|\bglobal unicast\b|\banycast\b/i, 4], [/\bfe80::|\bfc00::|\bfd00::|\bff0[0-9a-f]::|\b2000::\/3\b/i, 3], [/\bipv6 multicast\b|\bsolicited-node\b/i, 4]],
  33: [[/\bipv6 route\b/i, 5], [/\bndp\b|\bneighbou?r discovery\b|\bslaac\b|\brouter (solicitation|advertisement)\b|\bdad\b/i, 5], [/\bipv6 unicast-routing\b/i, 3]],
  34: [[/\bacls?\b|\baccess[- ]control lists?\b|\baccess-lists?\b/i, 3], [/\bstandard (acl|access)/i, 4], [/\baccess-list ([1-9]|[1-9]\d) (permit|deny)\b/i, 4], [/\bwildcard mask\b/i, 2], [/\bip access-group\b|\baccess-class\b/i, 2]],
  35: [[/\bextended (acl|access)|\bip access-list extended\b/i, 5], [/\baccess-list 1\d\d (permit|deny)\b/i, 4], [/\b(deny|permit) (tcp|udp|icmp|ip) /i, 3], [/\beq (\d+|telnet|ftp|www|ssh|domain)\b|\bestablished\b|\bneq\b/i, 2], [/\bconfig-ext-nacl\b/i, 4]],
  36: [[/\bcdp\b|\bcisco discovery protocol\b/i, 6], [/\blldp\b|\blink layer discovery\b/i, 6]],
  37: [[/\bntp\b|\bnetwork time protocol\b/i, 6], [/\bclock\b|\bstratum\b|\btime zone\b/i, 2]],
  38: [[/\bdns\b|\bdomain name system\b/i, 4], [/\bname resolution\b|\bip name-server\b|\bip domain[- ]lookup\b|\bnslookup\b/i, 4], [/\b(a|aaaa|cname|mx) record\b/i, 4]],
  39: [[/\bdhcp\b/i, 4], [/\bip helper-address\b|\bdhcp relay\b/i, 5], [/\bdora\b|\bdhcp(discover|offer|request|ack)\b/i, 4], [/\bip dhcp (pool|excluded-address)\b/i, 4]],
  40: [[/\bsnmp\b/i, 6], [/\bmibs?\b|\boids?\b|\btraps?\b|\binform(s)? message/i, 3], [/\bcommunity string\b/i, 4]],
  41: [[/\bsyslog\b/i, 6], [/\bseverity level\b|\blogging (buffered|console|trap|host|monitor)\b/i, 4], [/\b(emergencies|alerts|critical|errors|warnings|notifications|informational|debugging)\b/i, 1]],
  42: [[/\bssh\b|\bsecure shell\b/i, 5], [/\btelnet\b/i, 2], [/\btransport input\b|\bcrypto key generate\b|\bvty\b|\bline vty\b/i, 4], [/\bremote access\b/i, 1]],
  43: [[/\btftp\b|\bftp\b|\bfile transfer protocol\b/i, 5], [/\bios image\b|\bcopy tftp\b|\bupgrade\b.*\bios\b/i, 4]],
  44: [[/\bnat\b|\bnetwork address translation\b/i, 3], [/\bstatic nat\b|\bnat overlapping\b/i, 4], [/\binside (local|global)\b|\boutside (local|global)\b/i, 4], [/\bip nat inside source static\b/i, 4]],
  45: [[/\bpat\b|\bport address translation\b|\boverload(ing)?\b/i, 4], [/\bdynamic nat\b|\bnat pool\b|\bip nat pool\b/i, 4], [/\bip nat inside source list\b/i, 3]],
  46: [[/\bvoice vlan\b|\bip phones?\b|\bvoip\b/i, 4], [/\bpoe\b|\bpower over ethernet\b/i, 5], [/\bswitchport voice vlan\b/i, 5]],
  47: [[/\bqos\b|\bquality of service\b/i, 4], [/\bdscp\b|\bcos\b|\bipp\b|\b(af|ef|cs)\d*\b.*\bphb\b|\bper-hop behavio/i, 4], [/\b(polic(ing|er)|shap(ing|er)|queu(e|ing)|congestion|cbwfq|llq|wred|tail drop)\b/i, 3], [/\bclassification\b|\bmarking\b|\btrust boundary\b/i, 3], [/\b(delay|jitter|loss)\b/i, 1]],
  48: [[/\baaa\b|\bauthentication, authorization,? and accounting\b/i, 4], [/\btacacs\+?\b|\bradius\b/i, 4], [/\bauthenticat(ion|e)\b|\bauthoriz(ation|e)\b|\baccounting\b/i, 2], [/\b(dos|ddos|denial[- ]of[- ]service|spoofing|phishing|man-in-the-middle|on-path|malware|social engineering|reconnaissance|brute[- ]force)\b/i, 4], [/\bmulti-?factor\b|\bmfa\b|\bsomething you (know|have|are)\b|\bauthentication factors?\b/i, 5], [/\bpassword (polic|complexity)\b|\bcertificates?\b|\bpki\b|\bsecurity program\b|\buser awareness\b/i, 3], [/\bthreats?\b|\bvulnerabilit|\bexploits?\b|\bmitigat/i, 2], [/\bvpns?\b/i, 1]],
  49: [[/\bport[- ]security\b/i, 6], [/\bswitchport port-security\b|\bsticky\b/i, 5], [/\bviolation mode\b|\b(shutdown|restrict|protect) mode\b/i, 4], [/\bmaximum (number of )?mac\b/i, 3]],
  50: [[/\bdhcp snooping\b/i, 8], [/\boption 82\b|\btrusted port\b|\buntrusted port\b/i, 3]],
  51: [[/\bdynamic arp inspection\b|\bdai\b|\bip arp inspection\b/i, 8], [/\barp (spoofing|poisoning)\b/i, 4]],
  52: [[/\b(two|three)-tier\b|\bcollapsed core\b|\bspine[- ]leaf\b|\bspine\b/i, 6], [/\b(access|distribution|core) layer\b/i, 4], [/\bsoho\b|\bsmall office\b/i, 4], [/\b(star|full mesh|partial mesh|mesh) topolog/i, 4], [/\bcampus lan\b|\blan architecture/i, 4]],
  53: [[/\bwans?\b/i, 3], [/\bmpls\b|\bmetro ethernet\b|\bleased line\b|\bdmvpn\b|\bgre\b/i, 5], [/\bipsec\b|\bsite-to-site\b|\bremote-access vpn\b|\bvpns?\b/i, 4], [/\b[te][13]\b/i, 3], [/\b(dsl|cable modem|pppoe|broadband|4g|5g|lte)\b/i, 3], [/\bhub[- ]and[- ]spoke\b|\binternet connection\b/i, 2], [/\b(ce|pe) router\b/i, 3], [/\b1\.544 ?mbps\b|\b2\.048 ?mbps\b|\b(44\.736|34\.368) ?mbps\b/i, 5]],
  54: [[/\bvirtuali[sz]ation\b|\bvirtual machines?\b|\bvms?\b|\bhypervisor\b/i, 5], [/\bcloud\b|\b(saas|paas|iaas)\b/i, 4], [/\bcontainers?\b|\bdocker\b|\bvrf\b/i, 4], [/\bvirtual (switch|network)\b/i, 2]],
  55: [[/\bwireless\b|\bwi-?fi\b|\bwlans?\b/i, 2], [/\b802\.11[a-z]*\b/i, 3], [/\b(2\.4|5) ?ghz\b|\bchannels? 1, 6,? and 11\b|\bnon-?overlapping channels?\b|\b1, 6, and 11\b/i, 5], [/\bssid\b|\bbss\b|\bess\b|\bibss\b|\bcsma\/ca\b/i, 4], [/\brf\b|\bradio frequency\b|\binterference\b|\bsignal\b/i, 2], [/\baccess points?\b|\baps?\b/i, 1], [/\bamplitude\b|\bwavelength\b|\bfrequency\b/i, 3]],
  56: [[/\bautonomous ap\b|\blightweight ap\b|\bcloud-based ap\b/i, 6], [/\bcapwap\b|\bsplit-mac\b|\blwapp\b/i, 6], [/\bflexconnect\b|\b(local|monitor|sniffer|rogue detector|bridge|se-connect) mode\b/i, 5], [/\bwlc\b|\bwireless lan controller\b/i, 3]],
  57: [[/\bwpa[23]?\b|\bwep\b/i, 5], [/\btkip\b|\bccmp\b|\bgcmp\b|\bsae\b|\bpmf\b|\bcckm\b/i, 5], [/\bpsk\b|\bpre-shared key\b|\b802\.1x\b|\beap(-[a-z]+)?\b|\bpeap\b/i, 4], [/\bwireless (security|encryption|authentication)\b/i, 5]],
  58: [[/\b(dynamic|management|virtual|service port|ap-manager) interfaces?\b/i, 5], [/\bservice port\b/i, 3], [/\bwlc (gui|configuration|interface)/i, 5], [/\bcreate a wlan\b|\bwlan (id|profile)\b/i, 4]],
  59: [[/\bnetwork automation\b|\bautomat(ion|e|ed)\b/i, 3], [/\b(control|data|management) plane\b/i, 5], [/\b(artificial intelligence|machine learning|ai\b|ml\b|generative ai|predictive ai)/i, 5], [/\bscript(s|ing)?\b/i, 2]],
  60: [[/\bjson\b|\bxml\b|\byaml\b|\bbson\b/i, 5], [/\bdata serialization\b|\bkey[- ]value\b|\bobject\b.*\barray\b/i, 4]],
  61: [[/\brest(ful)?\b|\bapis?\b/i, 3], [/\bcrud\b|\b(create|read|update|delete)\b.*\b(http|verb|method)/i, 4], [/\bhttp (verbs?|methods?|status|response codes?)\b|\b(get|post|put|patch|delete) (method|request)\b/i, 5], [/\b(200|201|401|403|404) ?(ok|created|unauthorized|forbidden|not found)\b/i, 4], [/\bstateless\b|\bcacheable\b|\bidempotent\b|\buri\b/i, 3]],
  62: [[/\bsdn\b|\bsoftware-defined\b/i, 5], [/\b(northbound|southbound) (api|interface)\b/i, 5], [/\bsd-access\b|\bsd-wan\b|\bdna center\b|\bcatalyst center\b|\bcontroller-based\b/i, 5], [/\b(underlay|overlay|fabric|vxlan|lisp)\b/i, 4], [/\bsda\b/i, 4]],
  63: [[/\bansible\b|\bpuppet\b|\bchef\b|\bterraform\b|\bsaltstack\b/i, 6], [/\bplaybooks?\b|\bmanifests?\b|\brecipes?\b|\bcookbooks?\b|\binventory\b/i, 4], [/\bconfiguration management\b|\bagentless\b|\bconfiguration drift\b/i, 5]],
};

export interface TopicSuggestion {
  day: number;
  score: number;
  runnerUp: number | null;
}

export interface ClassifierInput {
  questionText: string;
  codeBlock?: string | null;
  sourceCategory?: string | null;
  rawOptions?: string | null;
  explanation?: string | null;
}

const FIELD_WEIGHTS: Array<[keyof ClassifierInput, number]> = [
  ['questionText', 3],
  ['codeBlock', 1],
  ['sourceCategory', 3],
  ['rawOptions', 1.5],
  ['explanation', 0.5],
];

function scoreDay(rules: Rule[], text: string): number {
  return rules.reduce((sum, [pattern, weight]) => sum + (pattern.test(text) ? weight : 0), 0);
}

/** Best-matching course day, or null when nothing in the question points to a topic. */
export function suggestTopicDay(input: ClassifierInput): TopicSuggestion | null {
  const totals = new Map<number, number>();
  for (const [field, fieldWeight] of FIELD_WEIGHTS) {
    const text = input[field];
    if (!text) continue;
    for (const [day, rules] of Object.entries(RULES)) {
      const score = scoreDay(rules, text) * fieldWeight;
      if (score > 0) totals.set(Number(day), (totals.get(Number(day)) ?? 0) + score);
    }
  }
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const best = ranked[0];
  if (!best || best[1] < 3) return null;
  return { day: best[0], score: best[1], runnerUp: ranked[1]?.[0] ?? null };
}
