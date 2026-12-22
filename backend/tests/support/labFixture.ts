import fs from 'fs';
import os from 'os';
import path from 'path';
import { LabDefinition, labDefinitionSchema } from '../../src/labs/definition';

const example = path.resolve(__dirname, '../../src/labs/examples/example-vlan-trunk.json');

/** The committed original example under another ID; tests never contain imported lab material. */
export function syntheticLab(id = 'example-vlan-trunk', overrides: Partial<LabDefinition> = {}): LabDefinition {
  return labDefinitionSchema.parse({ ...JSON.parse(fs.readFileSync(example, 'utf8')), id, ...overrides });
}

/** Writes definitions to a fresh directory in the private-storage layout. */
export function definitionDirectory(...labs: unknown[]): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ccna-labs-'));
  labs.forEach((lab, index) => fs.writeFileSync(path.join(directory, `${index}.json`), JSON.stringify(lab)));
  return directory;
}

export const SOLUTION = ['en', 'conf t', 'vlan 30', 'name Research', 'int fa0/5', 'sw mo acc', 'sw acc vl 30', 'int fa0/1', 'sw mo tr', 'end', 'wr'];
/** VLAN and access port only: 60 of 100 points, because the dynamic uplink already negotiates a trunk. */
export const PARTIAL = ['en', 'conf t', 'vlan 30', 'name Research', 'int fa0/5', 'sw mo acc', 'sw acc vl 30', 'end'];
