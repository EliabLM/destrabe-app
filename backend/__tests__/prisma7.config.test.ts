import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/lib/prisma';

const root = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('Prisma 7 (#56)', () => {
  it('el datasource del esquema no declara url', () => {
    const datasource = read('backend/prisma/schema.prisma').match(
      /datasource db \{[^}]*\}/s,
    )?.[0];
    expect(datasource).toBeDefined();
    expect(datasource).not.toMatch(/^\s*url\s*=/m);
  });

  it('prisma.config.ts lleva la url y el esquema', () => {
    const config = read('prisma.config.ts');
    expect(config).toContain('DATABASE_URL');
    expect(config).toContain('backend/prisma/schema.prisma');
  });

  it('createPrismaClient crea un cliente con adaptador sin conectar', async () => {
    const client = createPrismaClient('postgresql://u:p@127.0.0.1:1/x');
    expect(typeof client.$connect).toBe('function');
    await client.$disconnect();
  });
});
