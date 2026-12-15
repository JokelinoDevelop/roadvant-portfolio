# Security

Roadvant is available for local portfolio evaluation. Use synthetic data and a disposable environment. Do not connect it to real fleets, customer records or production services.

## Report a concern

Use GitHub's **Security → Report a vulnerability** if the repository offers it. Otherwise, contact the maintainer privately through the channel where you received access. If neither option is available, request a private contact in an issue without including details.

Include the revision, affected feature, expected behavior and observed impact. Use a minimal local example with synthetic data. Remove credentials, tracking URLs, personal details, location history and documents from reports. Do not test live systems or other people's accounts.

## Credentials and existing installations

- Generate independent credentials for every environment. Keep them outside Git. Use a secret manager for deployed services.
- If you ever copied a previous template, replace the authentication secret, database and Redis passwords, administrator password and any reused storage credentials. Change existing accounts at the service itself. Editing the environment alone cannot reset an existing administrator or PostgreSQL volume.
- Restart API and worker processes together. Expect sign-ins and tracking links to be affected. Revoke old sessions and review outstanding links before reissuing them.
- Production requires an explicit trusted proxy setting, HTTPS API and web URLs, and exact HTTPS origins or the Roadvant app scheme. Disable database seeding and omit the demo password. Use at least 32 characters for the authentication and storage secrets and at least 16 for database, Redis and administrator passwords.
- Supply the PostgreSQL password in the connection URL before the host, never as a query parameter. URL-encode special characters.
- Review both `pnpm audit --prod` and `pnpm audit` before considering deployment. A passing test suite does not establish that dependencies are secure.
