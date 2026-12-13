import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AnimalReportSource } from '../reports/ports/animal-report.source';

/** BE-03 implementation of the reports port: current herd counts, grouped in the database. */
@Injectable()
export class PrismaAnimalReportSource implements AnimalReportSource {
  constructor(private readonly prisma: PrismaService) {}

  async countByType(): Promise<{ type: string; count: number }[]> {
    const rows = await this.prisma.animal.groupBy({
      by: ['type'],
      _count: { _all: true },
      orderBy: { type: 'asc' },
    });
    return rows.map((r) => ({ type: r.type, count: r._count._all }));
  }

  async countByStatus(): Promise<{ status: string; count: number }[]> {
    const rows = await this.prisma.animal.groupBy({
      by: ['status'],
      _count: { _all: true },
      orderBy: { status: 'asc' },
    });
    return rows.map((r) => ({ status: r.status, count: r._count._all }));
  }
}
