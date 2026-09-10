import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Topic list approximating Jeremy's IT Lab free CCNA course ordering.
 * This is intentionally editable and NOT hardcoded into application logic —
 * topics are plain data rows. Add/rename/reorder freely, or replace entirely
 * via the Import Questions CSV flow (day_number + topic columns create topics
 * automatically). Where an exact lesson title was uncertain, a reasonably
 * descriptive title was used instead of guessing.
 */
const TOPICS: { day: number; name: string; category?: string }[] = [
  { day: 1, name: 'Networking Devices', category: 'Fundamentals' },
  { day: 2, name: 'Interfaces and Cables', category: 'Fundamentals' },
  { day: 3, name: 'OSI Model', category: 'Fundamentals' },
  { day: 4, name: 'Introduction to the CLI', category: 'Fundamentals' },
  { day: 5, name: 'Ethernet LAN Switching Fundamentals', category: 'Layer 2' },
  { day: 6, name: 'TCP and UDP', category: 'Fundamentals' },
  { day: 7, name: 'IPv4 Addressing Fundamentals', category: 'IP Services' },
  { day: 8, name: 'IPv4 Subnetting Part 1', category: 'IP Services' },
  { day: 9, name: 'IPv4 Subnetting Part 2', category: 'IP Services' },
  { day: 10, name: 'IPv4 Subnetting Part 3', category: 'IP Services' },
  { day: 11, name: 'Variable Length Subnet Masking (VLSM)', category: 'IP Services' },
  { day: 12, name: 'IPv6 Addressing Fundamentals', category: 'IP Services' },
  { day: 13, name: 'IPv6 Subnetting', category: 'IP Services' },
  { day: 14, name: 'Configuring IPv4 and IPv6 Addresses', category: 'IP Services' },
  { day: 15, name: 'Switch and Router Interfaces', category: 'Fundamentals' },
  { day: 16, name: 'Verifying IPv4 and IPv6 Interfaces', category: 'Fundamentals' },
  { day: 17, name: 'Extended Topics: Verifying Connectivity', category: 'Fundamentals' },
  { day: 18, name: 'VLANs', category: 'Layer 2' },
  { day: 19, name: 'VLAN Trunking Protocol (DTP) and Trunking', category: 'Layer 2' },
  { day: 20, name: 'Spanning Tree Protocol (STP) Part 1', category: 'Layer 2' },
  { day: 21, name: 'Spanning Tree Protocol (STP) Part 2', category: 'Layer 2' },
  { day: 22, name: 'Rapid Spanning Tree Protocol (RSTP)', category: 'Layer 2' },
  { day: 23, name: 'EtherChannel', category: 'Layer 2' },
  { day: 24, name: 'IP Routing Fundamentals', category: 'Routing' },
  { day: 25, name: 'Static Routing', category: 'Routing' },
  { day: 26, name: 'Inter-VLAN Routing', category: 'Routing' },
  { day: 27, name: 'First Hop Redundancy Protocols (FHRP)', category: 'Routing' },
  { day: 28, name: 'OSPF Fundamentals', category: 'Routing' },
  { day: 29, name: 'OSPF Network Types and Neighbor Adjacencies', category: 'Routing' },
  { day: 30, name: 'OSPF Advanced Topics', category: 'Routing' },
  { day: 31, name: 'Access Control Lists (ACLs)', category: 'Security' },
  { day: 32, name: 'Network Address Translation (NAT)', category: 'IP Services' },
  { day: 33, name: 'DHCP', category: 'IP Services' },
  { day: 34, name: 'NTP and Syslog', category: 'IP Services' },
  { day: 35, name: 'Device Access Security', category: 'Security' },
  { day: 36, name: 'Wireless Networking Fundamentals', category: 'Wireless' },
  { day: 37, name: 'WLAN Configuration', category: 'Wireless' },
  { day: 38, name: 'Security Fundamentals', category: 'Security' },
  { day: 39, name: 'VPNs', category: 'Security' },
  { day: 40, name: 'Automation and Programmability Fundamentals', category: 'Automation' },
];

async function main() {
  console.log('Seeding topics (Jeremy\'s IT Lab CCNA ordering)...');
  const createdTopics = new Map<number, string>();

  for (const t of TOPICS) {
    const slug = `day-${t.day}-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`;
    const topic = await prisma.topic.upsert({
      where: { slug },
      update: { name: t.name, category: t.category, order: t.day },
      create: { dayNumber: t.day, name: t.name, slug, category: t.category, order: t.day },
    });
    createdTopics.set(t.day, topic.id);
  }

  console.log(`Seeded ${createdTopics.size} topics.`);

  const existingQuestions = await prisma.question.count();
  if (existingQuestions > 0) {
    console.log(`Database already has ${existingQuestions} question(s) — skipping demo question seed.`);
    return;
  }

  console.log('Seeding original demo questions (for development/testing only)...');

  const demoQuestions: {
    day: number;
    externalId: string;
    questionText: string;
    questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE';
    explanation: string;
    options: { label: string; text: string; isCorrect: boolean }[];
  }[] = [
    {
      day: 1,
      externalId: 'SEED-001',
      questionText: 'Which device primarily forwards Ethernet frames using a MAC address table?',
      questionType: 'SINGLE_CHOICE',
      explanation: 'A Layer 2 switch learns source MAC addresses and forwards frames based on its MAC address table.',
      options: [
        { label: 'A', text: 'Router', isCorrect: false },
        { label: 'B', text: 'Layer 2 switch', isCorrect: true },
        { label: 'C', text: 'DNS server', isCorrect: false },
        { label: 'D', text: 'Firewall', isCorrect: false },
      ],
    },
    {
      day: 3,
      externalId: 'SEED-002',
      questionText: 'At which OSI layer does a router primarily operate when making forwarding decisions?',
      questionType: 'SINGLE_CHOICE',
      explanation: 'Routers forward packets based on Layer 3 (Network layer) IP addressing information.',
      options: [
        { label: 'A', text: 'Layer 1 - Physical', isCorrect: false },
        { label: 'B', text: 'Layer 2 - Data Link', isCorrect: false },
        { label: 'C', text: 'Layer 3 - Network', isCorrect: true },
        { label: 'D', text: 'Layer 4 - Transport', isCorrect: false },
      ],
    },
    {
      day: 8,
      externalId: 'SEED-003',
      questionText: 'How many usable host addresses are available in a /28 subnet?',
      questionType: 'SINGLE_CHOICE',
      explanation: 'A /28 provides 16 total addresses; subtracting the network and broadcast addresses leaves 14 usable hosts.',
      options: [
        { label: 'A', text: '14', isCorrect: true },
        { label: 'B', text: '16', isCorrect: false },
        { label: 'C', text: '30', isCorrect: false },
        { label: 'D', text: '62', isCorrect: false },
      ],
    },
    {
      day: 18,
      externalId: 'SEED-004',
      questionText: 'What is the purpose of a VLAN?',
      questionType: 'SINGLE_CHOICE',
      explanation: 'VLANs logically segment a single physical switch into multiple isolated broadcast domains.',
      options: [
        { label: 'A', text: 'To encrypt traffic between switches', isCorrect: false },
        { label: 'B', text: 'To create separate broadcast domains on the same physical switch', isCorrect: true },
        { label: 'C', text: 'To physically separate switch ports', isCorrect: false },
        { label: 'D', text: 'To assign IP addresses automatically', isCorrect: false },
      ],
    },
    {
      day: 20,
      externalId: 'SEED-005',
      questionText: 'Which two statements about STP port states are correct? (Choose two.)',
      questionType: 'MULTIPLE_CHOICE',
      explanation: 'Blocking ports do not forward frames but do listen for BPDUs. Forwarding ports both learn MAC addresses and forward frames.',
      options: [
        { label: 'A', text: 'A blocking port does not forward frames', isCorrect: true },
        { label: 'B', text: 'A forwarding port learns MAC addresses', isCorrect: true },
        { label: 'C', text: 'A listening port forwards frames', isCorrect: false },
        { label: 'D', text: 'A disabled port participates in STP elections', isCorrect: false },
      ],
    },
    {
      day: 28,
      externalId: 'SEED-006',
      questionText: 'Which two statements about OSPF are correct? (Choose two.)',
      questionType: 'MULTIPLE_CHOICE',
      explanation: 'OSPF is a link-state protocol that uses cost as its metric and Dijkstra\'s SPF algorithm to compute best paths.',
      options: [
        { label: 'A', text: 'OSPF is a link-state routing protocol', isCorrect: true },
        { label: 'B', text: 'OSPF uses hop count as its metric', isCorrect: false },
        { label: 'C', text: 'OSPF uses cost as its metric', isCorrect: true },
        { label: 'D', text: 'OSPF is a distance-vector routing protocol', isCorrect: false },
      ],
    },
    {
      day: 31,
      externalId: 'SEED-007',
      questionText: 'What does an implicit deny at the end of an ACL do?',
      questionType: 'SINGLE_CHOICE',
      explanation: 'Every ACL ends with an implicit deny-all statement, so traffic not explicitly permitted is dropped.',
      options: [
        { label: 'A', text: 'Permits all traffic not otherwise matched', isCorrect: false },
        { label: 'B', text: 'Denies all traffic not explicitly permitted', isCorrect: true },
        { label: 'C', text: 'Logs traffic without dropping it', isCorrect: false },
        { label: 'D', text: 'Has no effect unless configured explicitly', isCorrect: false },
      ],
    },
    {
      day: 32,
      externalId: 'SEED-008',
      questionText: 'Which NAT type maps multiple private IP addresses to a single public IP using different port numbers?',
      questionType: 'SINGLE_CHOICE',
      explanation: 'PAT (NAT Overload) allows many internal hosts to share one public IP by tracking unique source port numbers.',
      options: [
        { label: 'A', text: 'Static NAT', isCorrect: false },
        { label: 'B', text: 'Dynamic NAT', isCorrect: false },
        { label: 'C', text: 'PAT (NAT Overload)', isCorrect: true },
        { label: 'D', text: 'Twice NAT', isCorrect: false },
      ],
    },
  ];

  for (const q of demoQuestions) {
    const topicId = createdTopics.get(q.day);
    if (!topicId) continue;
    await prisma.question.create({
      data: {
        topicId,
        externalId: q.externalId,
        questionText: q.questionText,
        questionType: q.questionType,
        explanation: q.explanation,
        options: {
          create: q.options.map((o, idx) => ({ label: o.label, text: o.text, isCorrect: o.isCorrect, order: idx })),
        },
      },
    });
  }

  console.log(`Seeded ${demoQuestions.length} demo questions.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });