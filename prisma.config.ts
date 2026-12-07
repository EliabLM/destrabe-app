import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'backend/prisma/schema.prisma',
  migrations: { path: 'backend/prisma/migrations' },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
    // Solo lo lee `prisma migrate diff` en la CI (deriva de migraciones).
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
