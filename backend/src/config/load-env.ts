import { resolve } from 'path';

/**
 * Side-effect import: load backend/.env before other modules read process.env.
 * Keep this as the first import in main.ts.
 */
try {
  process.loadEnvFile(resolve(process.cwd(), '.env'));
} catch {
  // Missing .env is fine when variables are provided by the host / Docker.
}
