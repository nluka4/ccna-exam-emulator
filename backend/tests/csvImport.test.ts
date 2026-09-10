import { describe, expect, it } from 'vitest';
import { parseAndValidateCsv } from '../src/services/importService';

const header = 'external_id,day_number,topic,question_type,question,option_a,option_b,option_c,option_d,option_e,option_f,correct_answers,explanation';

describe('CSV validation', () => {
  it('parses quoted commas and newlines', () => {
    const csv = `${header}\nQ001,1,Network Devices,SINGLE_CHOICE,"Which device, at Layer 2, forwards frames?","Router","Layer 2 switch","Firewall","AP","","","B","Uses a MAC table\nand forwards Ethernet frames."`;
    const result = parseAndValidateCsv(csv);
    expect(result.errors).toHaveLength(0);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]?.questionText).toContain('Layer 2');
    expect(result.candidates[0]?.explanation).toContain('forwards Ethernet');
  });

  it('rejects a correct answer that references a missing option', () => {
    const csv = `${header}\nQ002,1,Network Devices,SINGLE_CHOICE,"Question?","A","B","","","","","D","Explanation"`;
    const result = parseAndValidateCsv(csv);
    expect(result.candidates).toHaveLength(0);
    expect(result.errors[0]?.error).toContain('missing option');
  });

  it('rejects duplicate external IDs inside the same import safely', () => {
    const row = 'Q003,1,Network Devices,SINGLE_CHOICE,"Question?","A","B","","","","","A","Explanation"';
    const result = parseAndValidateCsv(`${header}\n${row}\n${row}`);
    expect(result.candidates).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.error).toContain('duplicate external_id');
  });
});
