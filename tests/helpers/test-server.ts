import { Server } from 'http';
import { app } from '../../src/app';

export const createTestServer = (expressApp: any): Server => {
  return expressApp.listen(0); // Use random available port for testing
};