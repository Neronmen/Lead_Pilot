// Shared flat config. Apps extend it (the web app adds Next.js rules).
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/dist-eval/**',
      '**/dist-seed/**',
      '**/.next/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/generated/**',
    ],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Tenancy guard (CLAUDE.md): API code reaches tenant tables only through
  // TenantPrisma.for(workspaceId). The raw client and raw SQL bypass that
  // scope, so they are allowed only in the files listed in the next block.
  {
    files: ['apps/api/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/prisma/prisma.service'],
              message:
                'Query tenant data through TenantPrisma.for(workspaceId). The raw PrismaService is allowlisted in eslint.config.mjs.',
            },
            {
              group: ['**/generated/prisma/client'],
              importNames: ['PrismaClient'],
              message:
                'Use TenantPrisma (or the allowlisted PrismaService), not a new PrismaClient.',
            },
            {
              group: ['@prisma/client', '@prisma/client/*', '**/generated/prisma/internal/*'],
              message: 'Import Prisma types from src/generated/prisma/client only.',
            },
          ],
        },
      ],
      // Dot access, computed access and destructuring of the raw-SQL methods,
      // plus a dynamic import of PrismaService. Anything more creative is
      // left to code review.
      'no-restricted-syntax': [
        'error',
        ...[
          'MemberExpression[property.name=/^\\$(queryRaw|executeRaw)/]',
          'MemberExpression[computed=true][property.value=/^\\$(queryRaw|executeRaw)/]',
          'MemberExpression[computed=true] > TemplateLiteral.property[quasis.0.value.raw=/^\\$(queryRaw|executeRaw)/]',
          'ObjectPattern > Property[key.name=/^\\$(queryRaw|executeRaw)/]',
        ].map((selector) => ({
          selector,
          message:
            'Raw SQL bypasses the workspace scope. It is allowlisted in eslint.config.mjs for reviewed files only.',
        })),
        {
          selector: 'ImportExpression[source.value=/prisma\\.service/]',
          message: 'Query tenant data through TenantPrisma.for(workspaceId).',
        },
      ],
    },
  },
  {
    // Allowlist, reviewed per entry:
    // - prisma/: defines PrismaService and the workspace scope itself.
    // - health/: `SELECT 1` readiness probe, touches no table.
    // - auth/: runs before a workspace is known (global users, a user's
    //   memberships across workspaces at login, the per-request guard).
    // - invites/invite-accept.service.ts: finds an invite by its token across
    //   workspaces, before the person has a session, and then creates the user,
    //   the membership, the history row (given its workspace id by hand) and the
    //   first refresh token on the raw client, in one transaction. The write path
    //   is allowlisted on purpose: there is no workspace session to scope it with.
    // - maintenance/maintenance.service.ts: retention clean-up and the stuck-lead
    //   sweep run across every workspace with no request (so no workspace to scope
    //   to), and one statement is raw SQL (strip raw payloads out of JSON). Every
    //   statement only deletes, blanks or re-queues; none reads data out.
    // - enrichment/enrichment.service.ts: the company-info cache is one global table of
    //   public website metadata (no workspace, no lead data), which the scope cannot query.
    // - scoring/prompt.service.ts: prompt versions are one global table (no workspace, no
    //   lead data), which the scope cannot query.
    // - auth/account.service.ts: password reset and email verification tokens belong to the user (global),
    //   and work before any workspace is known, like the rest of auth.
    // - workspaces/workspaces.service.ts: deleting a workspace removes the workspace row itself, which the
    //   scoped client may not do (and the cascade takes the workspace's data with it).
    // - seed/run-seed.ts: a command-line script that removes the demo account's workspace and counts
    //   what it made. It talks to the API over HTTP for everything else.
    // - ingest/ingest-auth.service.ts: finds a source by its API key prefix
    //   (globally unique) before the workspace is known; read-only, one lookup.
    files: [
      'apps/api/src/prisma/**/*.ts',
      'apps/api/src/health/**/*.ts',
      'apps/api/src/auth/auth.service.ts',
      'apps/api/src/auth/session.service.ts',
      'apps/api/src/auth/jwt-auth.guard.ts',
      // DemoGuard reads the signed-in person's email (User is shared by all workspaces).
      'apps/api/src/auth/abuse-guards.ts',
      'apps/api/src/auth/abuse-guards.spec.ts',
      'apps/api/src/invites/invite-accept.service.ts',
      'apps/api/src/ingest/ingest-auth.service.ts',
      'apps/api/src/maintenance/maintenance.service.ts',
      'apps/api/src/enrichment/enrichment.service.ts',
      'apps/api/src/scoring/prompt.service.ts',
      'apps/api/src/seed/run-seed.ts',
      'apps/api/src/auth/account.service.ts',
      'apps/api/src/workspaces/workspaces.service.ts',
    ],
    rules: { 'no-restricted-imports': 'off', 'no-restricted-syntax': 'off' },
  },
  prettier,
);
