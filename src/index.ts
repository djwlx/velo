import { app } from './app.js';
import { startAutoUpdateScheduler } from './modules/integration/services/auto-update.js';
import { initializeTaskSystem } from './server/task-system.js';

initializeTaskSystem();
startAutoUpdateScheduler();

const server = Bun.serve({
  fetch: app.fetch,
  port: 3000,
  idleTimeout: 30,
});

console.log(`Server is running on port:${server.port}`);
