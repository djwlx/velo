```
Node Version: 26.13.1
pnpm Version: 12.23.0
```

```
pnpm install
pnpm run dev
```

Development, production (`pnpm start`) and Docker all use the same bootstrap.
It prepares `data`, applies Drizzle migrations, then loads the application and
starts the HTTP server. No env file is required for a new installation. The
database and private key are created at runtime, never during an image build.

## Database migrations

Startup applies the Drizzle migrations in `drizzle/` before business modules
load. `data/index.db` is created automatically on first start. The current
schema is defined by `src/modules/**/schema.ts` and `drizzle/0000_initial.sql`
is the baseline for a fresh database.

Run all pending migrations without starting HTTP:

```sh
pnpm run migrate
# In the deployed production directory:
node dist/bootstrap.js --migrate-only
```

To change the schema, update the module schema files and generate a new
migration with:

```sh
pnpm run db:generate
```

To reset a development database, stop the server and remove `data/index.db`.

The server reads its key exclusively from `data/app-secret`. `APP_SECRET`
environment variables and `.env` files are ignored. A fresh installation creates
a 32-byte random key with permission `0600`; existing keys are reused unchanged.
Back up the entire `data` directory together with the database. If the key is
missing while user or configuration data exists, startup stops; restore it from
the same backup as the database.

## Server files

Uploaded avatars are stored in `data/uploads` relative to the server working
directory. In Docker this is `/app/data/uploads`, inside the existing
`/app/data` volume.

All file endpoints require login. `POST /api/files/upload` requires
`file:write`, and `GET /api/files/:id` serves an uploaded file to its owner or
an administrator.

Startup applies database migrations automatically.

## Permissions

Roles can grant `file:read` and `file:write`. The built-in `admin` role has
administrator access; it is not grantable as an ordinary permission.

Run the API and filesystem security tests with:

```sh
pnpm exec turbo run test --filter=@velo/server
```

Tests create and remove their own temporary database and files, without accessing development data.
