import { Command, CommandStatus } from '@prisma/client';
import { prisma } from '../config/database';

export const commandRepository = {
  /**
   * Create a new command.
   */
  async create(data: {
    deviceId: string;
    datastreamId: string;
    value: string;
  }): Promise<Command> {
    return prisma.command.create({ data });
  },

  /**
   * Find a command by its UUID.
   */
  async findById(id: string): Promise<Command | null> {
    return prisma.command.findUnique({
      where: { id },
      include: { datastream: true },
    }) as Promise<Command | null>;
  },

  /**
   * List commands for a device with pagination.
   */
  async findAllByDevice(
    deviceId: string,
    params: { skip?: number; take?: number; status?: CommandStatus } = {},
  ): Promise<{ commands: Command[]; total: number }> {
    const { skip, take, status } = params;
    const where = { deviceId, ...(status ? { status } : {}) };

    const [commands, total] = await Promise.all([
      prisma.command.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { datastream: { select: { key: true, name: true } } },
      }),
      prisma.command.count({ where }),
    ]);

    return { commands, total };
  },

  /**
   * Update command status (e.g. SENT, SUCCESS, FAILED, TIMEOUT).
   */
  async updateStatus(id: string, status: CommandStatus): Promise<Command> {
    const data: Partial<Command> = { status };

    if (status === CommandStatus.SENT) data.sentAt = new Date();
    if (status === CommandStatus.SUCCESS || status === CommandStatus.FAILED) {
      data.ackedAt = new Date();
    }

    return prisma.command.update({ where: { id }, data });
  },

  /**
   * Find stale PENDING/SENT commands older than a given date — for timeout detection.
   */
  async findStale(olderThan: Date): Promise<Command[]> {
    return prisma.command.findMany({
      where: {
        status: { in: [CommandStatus.PENDING, CommandStatus.SENT] },
        createdAt: { lt: olderThan },
      },
    });
  },
};
