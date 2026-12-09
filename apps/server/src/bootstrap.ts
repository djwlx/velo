import { initializeServer } from './server/initialize.js';

try {
  initializeServer();

  if (process.argv.slice(2).includes('--migrate-only')) {
    console.info('Server data and migrations are ready.');
  } else {
    await import('./index.js');
  }
} catch (e) {
  console.error('Server startup failed. Check data directory access and database migrations.', e);
  process.exitCode = 1;
}
