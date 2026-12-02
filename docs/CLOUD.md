# Cloud saves: the server

The server behind cloud saves (DESIGN §16, 3.27.0) is a Cloudflare Worker with a D1 database, in `cloud/`. It runs on the free plan, which needs no card.

## Deploying it, the first time

1. Sign this machine in to Cloudflare. This opens the browser:

   ```
   npx wrangler login
   ```

2. Deploy:

   ```
   npm run cloud:deploy
   ```

   This does three things:
   - makes the database `the-depot-saves` and writes its id into `cloud/wrangler.toml`;
   - deploys the Worker to `https://the-depot.<your subdomain>.workers.dev`;
   - writes that address into `src/ui/cloud-url.ts`.

   If your account has no workers.dev subdomain yet, Cloudflare asks you to pick one.

3. Commit `cloud/wrangler.toml` and `src/ui/cloud-url.ts`.

4. Build the app again (`npm run apk`). Settings now has *Cloud save*, and the title of a new game has *I have a code*.

The privacy policy is at `<address>/privacy`. That's the link for the store page.

## Later

`npm run cloud:deploy` again after changing `cloud/`. The address and the database stay the same.

## Looking at it

- **The dashboard:** Workers & Pages → the-depot. It shows requests and errors.
- **The data:** D1 → the-depot-saves. There's one row per save: its latest, plus a copy a day for the last 3 days.
- **From the command line:**

  ```
  cd cloud && npx wrangler d1 execute the-depot-saves --remote --command "SELECT id, slot, saved_at, length(body) FROM saves"
  ```
