import { PrismaClient, DataType, DatastreamCategory, DatastreamDirection, Permission } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

// ─── All system permissions ────────────────────────────────────────────────
const PERMISSIONS = [
  'USER_READ',
  'USER_MANAGE',
  'DEVICE_READ',
  'DEVICE_CREATE',
  'DEVICE_UPDATE',
  'DEVICE_DELETE',
  'DEVICE_CONTROL',
  'DATASTREAM_READ',
  'DATASTREAM_MANAGE',
  'TELEMETRY_READ',
  'COMMAND_READ',
  'COMMAND_CREATE',
] as const;

async function main() {
  console.log('🌱 Seeding database...');

  // ─── Create all permissions ─────────────────────────────────────────────
  console.log('  Creating permissions...');
  for (const name of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }
  console.log(`  ✅ ${PERMISSIONS.length} permissions created`);

  // ─── Admin role (all permissions) ───────────────────────────────────────
  console.log('  Creating admin role...');
  const allPermissions = await prisma.permission.findMany();

  const adminRole = await prisma.role.upsert({
    where: { name: 'ADMIN' },
    update: {},
    create: {
      name: 'ADMIN',
      description: 'Full system access',
      permissions: {
        create: allPermissions.map((p: Permission) => ({ permissionId: p.id })),
      },
    },
  });
  console.log(`  ✅ Admin role created: ${adminRole.id}`);

  // ─── User role (read + basic device ops) ────────────────────────────────
  console.log('  Creating user role...');
  const userPermissions = await prisma.permission.findMany({
    where: {
      name: {
        in: [
          'USER_READ',
          'DEVICE_READ',
          'DEVICE_CREATE',
          'DEVICE_UPDATE',
          'DEVICE_CONTROL',
          'DATASTREAM_READ',
          'DATASTREAM_MANAGE',
          'TELEMETRY_READ',
          'COMMAND_READ',
          'COMMAND_CREATE',
        ],
      },
    },
  });

  const userRole = await prisma.role.upsert({
    where: { name: 'USER' },
    update: {},
    create: {
      name: 'USER',
      description: 'Standard user — can manage own devices',
      permissions: {
        create: userPermissions.map((p: Permission) => ({ permissionId: p.id })),
      },
    },
  });
  console.log(`  ✅ User role created: ${userRole.id}`);

  // ─── Admin user ──────────────────────────────────────────────────────────
  console.log('  Creating admin user...');
  const adminPasswordHash = await argon2.hash('admin123!@#', {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@mechalabs.dev' },
    update: {},
    create: {
      email: 'admin@mechalabs.dev',
      passwordHash: adminPasswordHash,
      firstName: 'Admin',
      lastName: 'MechaLabs',
      roleId: adminRole.id,
    },
  });
  console.log(`  ✅ Admin user created: ${adminUser.email}`);

  // ─── Demo device with diverse datastreams ────────────────────────────────
  console.log('  Creating demo device with custom datastreams...');
  const demoDevice = await prisma.device.upsert({
    where: { deviceId: 'ESP32-DEMO-001' },
    update: {},
    create: {
      deviceId: 'ESP32-DEMO-001',
      name: 'Demo ESP32',
      description: 'Seeded demo device for testing',
      ownerId: adminUser.id,
    },
  });

  const demoDatastreams = [
    { key: 'temperature', name: 'Temperature', dataType: DataType.DOUBLE, unit: '°C', category: DatastreamCategory.SENSOR, direction: DatastreamDirection.READ },
    { key: 'humidity', name: 'Humidity', dataType: DataType.DOUBLE, unit: '%', category: DatastreamCategory.SENSOR, direction: DatastreamDirection.READ },
    { key: 'motor_rpm', name: 'Main Motor RPM', dataType: DataType.DOUBLE, unit: 'RPM', category: DatastreamCategory.SENSOR, direction: DatastreamDirection.READ },
    { key: 'led_status', name: 'LED Status', dataType: DataType.BOOLEAN, unit: null, category: DatastreamCategory.STATUS, direction: DatastreamDirection.READ_WRITE },
    { key: 'relay_1', name: 'Relay 1', dataType: DataType.BOOLEAN, unit: null, category: DatastreamCategory.ACTUATOR, direction: DatastreamDirection.WRITE },
    { key: 'custom_01', name: 'Production Index', dataType: DataType.DOUBLE, unit: 'index', category: DatastreamCategory.CUSTOM, direction: DatastreamDirection.READ },
  ];

  for (const ds of demoDatastreams) {
    await prisma.datastream.upsert({
      where: { deviceId_key: { deviceId: demoDevice.id, key: ds.key } },
      update: {},
      create: { ...ds, deviceId: demoDevice.id },
    });
  }
  console.log(`  ✅ Demo device created: ${demoDevice.deviceId} with ${demoDatastreams.length} datastreams`);

  console.log('\n✅ Seed complete!');
  console.log('   Admin login: admin@mechalabs.dev / admin123!@#');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
