import { Server } from 'http';
import app from '../../src/app';

export const createTestServer = (): Server => {
  return app.listen(0); // Use random available port for testing
};