import { PrismaClient, QuestionType } from '@prisma/client';
import { domainForCourseDay } from '../src/utils/ccnaDomains';

const prisma = new PrismaClient();

const topics = [
  [1, 'Network Devices'],
  [2, 'Interfaces and Cables'],
  [3, 'The TCP/IP Model'],
  [4, 'Intro to the CLI'],
  [5, 'Ethernet LAN Switching (Part 1)'],
  [6, 'Ethernet LAN Switching (Part 2)'],
  [7, 'IPv4 Addressing (Part 1)'],
  [8, 'IPv4 Addressing (Part 2)'],
  [9, 'Switch Interfaces'],
  [10, 'The IPv4 Header'],
  [11, 'Routing Fundamentals & Static Routing'],
  [12, 'Life of a Packet'],
  [13, 'Subnetting (Part 1)'],
  [14, 'Subnetting (Part 2)'],
  [15, 'Subnetting (Part 3)'],
  [16, 'VLANs (Part 1)'],
  [17, 'VLANs (Part 2)'],
  [18, 'VLANs (Part 3)'],
  [19, 'DTP & VTP'],
  [20, 'Spanning Tree Protocol (Part 1)'],
  [21, 'Spanning Tree Protocol (Part 2)'],
  [22, 'Rapid STP'],
  [23, 'EtherChannel'],
  [24, 'Dynamic Routing'],
  [25, 'RIP & EIGRP'],
  [26, 'OSPF (Part 1)'],
  [27, 'OSPF (Part 2)'],
  [28, 'OSPF (Part 3)'],
  [29, 'First Hop Redundancy Protocols'],
  [30, 'TCP & UDP'],
  [31, 'IPv6 (Part 1)'],
  [32, 'IPv6 (Part 2)'],
  [33, 'IPv6 (Part 3)'],
  [34, 'Standard Access Control Lists (ACLs)'],
  [35, 'Extended Access Control Lists (ACLs)'],
  [36, 'CDP & LLDP'],
  [37, 'NTP (Network Time Protocol)'],
  [38, 'DNS'],
  [39, 'DHCP'],
  [40, 'SNMP'],
  [41, 'Syslog'],
  [42, 'SSH'],
  [43, 'FTP & TFTP'],
  [44, 'NAT (Part 1)'],
  [45, 'NAT (Part 2)'],
  [46, 'QoS (Part 1)'],
  [47, 'QoS (Part 2)'],
  [48, 'Security Fundamentals'],
  [49, 'Port Security'],
  [50, 'DHCP Snooping'],
  [51, 'Dynamic ARP Inspection'],
  [52, 'LAN Architectures'],
  [53, 'WAN Architectures'],
  [54, 'Virtualization & Cloud'],
  [55, 'Wireless Fundamentals'],
  [56, 'Wireless Architectures'],
  [57, 'Wireless Security'],
  [58, 'Wireless Configuration'],
  [59, 'Intro to Network Automation'],
  [60, 'JSON, XML, & YAML'],
  [61, 'REST APIs'],
  [62, 'Software-Defined Networking'],
  [63, 'Ansible, Puppet, Chef'],
] as const;

function slugify(value: string) {
  return value.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function category(day: number) {
  if (day <= 15) return 'Network Fundamentals';
  if (day <= 23) return 'Layer 2';
  if (day <= 33) return 'Routing & IP Connectivity';
  if (day <= 35) return 'Security';
  if (day <= 47) return 'IP Services';
  if (day <= 54) return 'Security & Architecture';
  if (day <= 58) return 'Wireless';
  return 'Automation & Programmability';
}

async function seedTopic(dayNumber: number, name: string) {
  return prisma.topic.upsert({
    where: { dayNumber },
    update: { name, slug: `day-${dayNumber}-${slugify(name)}`, order: dayNumber, category: category(dayNumber) },
    create: { dayNumber, name, slug: `day-${dayNumber}-${slugify(name)}`, order: dayNumber, category: category(dayNumber) },
  });
}

async function seedQuestion(data: {
  externalId: string;
  dayNumber: number;
  questionType: QuestionType;
  questionText: string;
  explanation: string;
  options: Array<{ label: string; text: string; isCorrect: boolean }>;
}) {
  const topic = await prisma.topic.findUniqueOrThrow({ where: { dayNumber: data.dayNumber } });
  await prisma.question.upsert({
    where: { externalId: data.externalId },
    update: {},
    create: {
      externalId: data.externalId,
      topicId: topic.id,
      domain: domainForCourseDay(data.dayNumber),
      questionType: data.questionType,
      questionText: data.questionText,
      explanation: data.explanation,
      options: { create: data.options.map((option, order) => ({ ...option, order })) },
    },
  });
}

async function main() {
  for (const [day, name] of topics) await seedTopic(day, name);

  await seedQuestion({
    externalId: 'DEMO-D1-001',
    dayNumber: 1,
    questionType: 'SINGLE_CHOICE',
    questionText: 'Which device primarily forwards Ethernet frames using a MAC address table?',
    explanation: 'A Layer 2 switch learns source MAC addresses and forwards Ethernet frames using its MAC address table.',
    options: [
      { label: 'A', text: 'Router', isCorrect: false },
      { label: 'B', text: 'Layer 2 switch', isCorrect: true },
      { label: 'C', text: 'DNS server', isCorrect: false },
      { label: 'D', text: 'Firewall', isCorrect: false },
    ],
  });

  await seedQuestion({
    externalId: 'DEMO-D20-001',
    dayNumber: 20,
    questionType: 'MULTIPLE_CHOICE',
    questionText: 'Which two values participate in electing the root bridge in classic STP?',
    explanation: 'STP compares Bridge IDs. The Bridge ID contains the bridge priority and the switch MAC address.',
    options: [
      { label: 'A', text: 'Bridge priority', isCorrect: true },
      { label: 'B', text: 'MAC address', isCorrect: true },
      { label: 'C', text: 'Interface bandwidth', isCorrect: false },
      { label: 'D', text: 'IP address', isCorrect: false },
    ],
  });

  await seedQuestion({
    externalId: 'DEMO-D30-001',
    dayNumber: 30,
    questionType: 'SINGLE_CHOICE',
    questionText: 'Which transport protocol provides reliable, connection-oriented delivery?',
    explanation: 'TCP establishes a connection and uses sequencing, acknowledgements, retransmission, and flow control to provide reliable delivery.',
    options: [
      { label: 'A', text: 'UDP', isCorrect: false },
      { label: 'B', text: 'TCP', isCorrect: true },
      { label: 'C', text: 'ICMP', isCorrect: false },
      { label: 'D', text: 'ARP', isCorrect: false },
    ],
  });
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
