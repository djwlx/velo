import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { deleteProviderHandler, getProvidersHandler, saveProviderHandler } from './service.js';

export const providerRoute = new Hono();

providerRoute.use('*', requirePermission('admin'));
providerRoute.get('/', getProvidersHandler);
providerRoute.put('/:provider', saveProviderHandler);
providerRoute.delete('/:provider', deleteProviderHandler);
