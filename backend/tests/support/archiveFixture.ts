import yazl from 'yazl';

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * A valid 1x1 PNG. A text chunk carrying "#<tag>" (kept inside the file, so image
 * decoders still read it) makes the files distinguishable by content.
 */
export function tinyPng(tag: string): Buffer {
  const base = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
    'base64',
  );
  const typeAndData = Buffer.concat([Buffer.from('tEXt'), Buffer.from(`Comment\0#${tag}`, 'latin1')]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(typeAndData.length - 4);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData));
  const iend = base.subarray(base.length - 12);
  return Buffer.concat([base.subarray(0, base.length - 12), length, typeAndData, crc, iend]);
}

const HEADER = 'exam,q_no,type,category,question,code_block,options,correct_answer,explanation,reference,question_image,answer_image';

export function csvLine(values: string[]): string {
  return values.map((value) => `"${value.replace(/"/g, '""')}"`).join(',');
}

export interface FixtureFile {
  path: string;
  content: Buffer | string;
}

/** Synthetic two-exam archive in the converted format (no real exam content). */
export function syntheticArchiveFiles(): FixtureFile[] {
  const examA = [
    HEADER,
    csvLine(['Exam A', '1', 'lab', '', 'Configure the lab.', '', 'Task 1: set hostname\\nTask 2: save', 'UNKNOWN', '', '', 'q01_question.png', '']),
    csvLine(['Exam A', '2', 'single_choice', 'Network Fundamentals', 'Which layer forwards frames, using "MAC" addresses?', '', 'A. Layer 1 || B. Layer 2 || C. Layer 3 || D. Layer 4', 'B', 'Switches work at Layer 2.\\nThey use MAC tables.', 'Synthetic ref 1 | Synthetic ref 2', 'q02_question.png', 'q02_answer.png']),
    csvLine(['Exam A', '3', 'multiple_choice', 'IP Connectivity', 'Which two are routing protocols? (Select 2 choices.)', 'R1(config)#router ospf 1\\n R1(config-router)#network 10.0.0.0 0.255.255.255 area 0', 'A. OSPF || B. STP || C. EIGRP || D. VTP', 'A, C', 'OSPF and EIGRP route packets.', '', 'q03_question.png', '']),
    csvLine(['Exam A', '4', 'single_choice', 'Security Fundamentals', 'What is unknown here?', '', 'A. One || B. Two', 'UNKNOWN', '', '', 'q04_question.png', '']),
    csvLine(['Exam A', '5', 'drag_and_drop', 'Security Fundamentals', 'Drag the factors. Factors can be used more than once.', '', 'ITEMS: something you are | something you have | something you know || TARGETS: your password | your fingerprint | your PIN', 'your password -> something you know || your fingerprint -> something you are || your PIN -> something you know', 'Explained.', '', 'q05_question.png', 'q05_answer.png']),
    csvLine(['Exam A', '6', 'single_choice', 'Fundamantale', 'Refer to the exhibit. Which host is reachable?', 'R1#show ip route', 'A. HostA || B. HostB', 'A', 'Explained.', '', 'q06_question.png', 'q06_answer.png']),
    csvLine(['Exam A', '7', 'true_false', 'Network Access', 'Unsupported type row', '', 'A. True || B. False', 'A', '', '', 'q07_question.png', '']),
    csvLine(['Exam A', '8', 'single_choice', 'Network Access', 'Missing image row', '', 'A. x || B. y', 'A', '', '', 'q08_question.png', 'q08_missing.png']),
  ].join('\n');
  const examB = [
    HEADER,
    csvLine(['Exam B', '1', 'single_choice', 'IP Services', 'Which protocol synchronizes clocks?', '', 'A. NTP || B. DNS || C. SNMP', 'A', 'NTP synchronizes time.', '', 'q01_question.png', 'q01_answer.png']),
    csvLine(['Exam B', '2', 'drag_and_drop', 'Network Fundamentals', 'Place each address in its category.', '', 'ITEMS: 10.0.0.0/8 | 10.255.255.255/8 | 10.1.1.1/8 | 192.0.2.9/24 || TARGETS: Subnet Address | Host Address | Broadcast Address', 'Subnet Address -> 10.0.0.0/8 || Host Address -> 10.1.1.1/8 || Host Address -> 192.0.2.9/24 || Broadcast Address -> 10.255.255.255/8', 'Explained.', '', 'q02_question.png', '']),
    csvLine(['Exam B', '3', 'drag_and_drop', 'Automation and Programmability', 'Broken OCR mapping.', '', 'ITEMS: alpha | beta || TARGETS: one | two', 'one -> alpha || two -> gamma', '', '', 'q03_question.png', '']),
    csvLine(['Exam B', '4', 'single_choice', 'Automation and Programmability', 'Which format uses key/value pairs?', '', 'A. JSON || B. MPLS || C. OSPF', 'A', 'JSON uses key/value pairs.', '', 'q04_question.png', 'q04_answer.png']),
  ].join('\n');
  const review = ['exam,q_no,issue', csvLine(['Exam A', '3', 'Choice labels or text need review against the image.']), csvLine(['Exam B', '1', 'Check topology transcription against the question image.'])].join('\n');
  const pageMap = ['exam,q_no,start_page,end_page,note', csvLine(['Exam A', '2', '3', '4', '']), csvLine(['Exam B', '4', '9', '9', 'Inferred boundary'])].join('\n');

  const images = (exam: string, names: string[]) => names.map((name) => ({ path: `Exam_${exam}/images/${name}`, content: tinyPng(`${exam}-${name}`) }));
  return [
    { path: 'Exam_A/exam_A.csv', content: examA },
    { path: 'Exam_B/exam_B.csv', content: examB },
    { path: 'review.csv', content: review },
    { path: 'page_map.csv', content: pageMap },
    ...images('A', ['q01_question.png', 'q02_question.png', 'q02_answer.png', 'q03_question.png', 'q04_question.png', 'q05_question.png', 'q05_answer.png', 'q06_question.png', 'q06_answer.png', 'q07_question.png', 'q08_question.png']),
    ...images('B', ['q01_question.png', 'q01_answer.png', 'q02_question.png', 'q03_question.png', 'q04_question.png', 'q04_answer.png']),
  ];
}

export function buildZip(files: FixtureFile[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const zip = new yazl.ZipFile();
    for (const file of files) zip.addBuffer(Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, 'utf-8'), file.path);
    zip.end();
    const chunks: Buffer[] = [];
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
    zip.outputStream.on('error', reject);
  });
}

/** Rewrites an entry name in-place (same length) to craft archives yazl refuses to build. */
export function renameEntry(zip: Buffer, from: string, to: string): Buffer {
  if (from.length !== to.length) throw new Error('names must have equal length');
  const copy = Buffer.from(zip);
  const needle = Buffer.from(from, 'utf-8');
  let index = copy.indexOf(needle);
  while (index >= 0) {
    copy.write(to, index, 'utf-8');
    index = copy.indexOf(needle, index + needle.length);
  }
  return copy;
}
