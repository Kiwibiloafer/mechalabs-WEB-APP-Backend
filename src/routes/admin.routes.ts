import { Router } from 'express';
import { adminController } from '../controllers/admin.controller';
import { authenticate, requireRole } from '../middleware/auth.middleware';

const router = Router();

// All admin routes require authentication + ADMIN role
router.use(authenticate);
router.use(requireRole('ADMIN'));

// ─── Stats ─────────────────────────────────────────────────────────────────
router.get('/stats', adminController.getStats);

// ─── Roles ─────────────────────────────────────────────────────────────────
router.get('/roles', adminController.listRoles);

// ─── Users ─────────────────────────────────────────────────────────────────
router.get('/users', adminController.listUsers);
router.post('/users', adminController.createUser);
router.get('/users/:id', adminController.getUserById);
router.get('/users/:id/devices', adminController.getUserDevices);
router.patch('/users/:id/role', adminController.updateUserRole);
router.patch('/users/:id/toggle', adminController.toggleUserActive);
router.delete('/users/:id', adminController.deleteUser);

// ─── Devices (Global / All Users) ─────────────────────────────────────────
router.get('/devices', adminController.listAllDevices);

export default router;
