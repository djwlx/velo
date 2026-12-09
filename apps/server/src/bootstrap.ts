import { StartupError } from './libs/startup-error.js';
import { initializeServer } from './server/initialize.js';

try {
  initializeServer();

  if (process.argv.slice(2).includes('--migrate-only')) {
    console.info('Server data and migrations are ready.');
  } else {
    await import('./index.js');
  }
} catch (error) {
  // Never print raw driver/configuration errors, which may contain secrets.
  console.error(
    error instanceof StartupError
      ? error.message
      : 'Server startup failed. Check data directory access and database migrations.',
  );
  process.exitCode = 1;
}
