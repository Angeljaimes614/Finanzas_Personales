import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { CategoryKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const DEFAULT_CATEGORIES = [
  { name: 'comida',         kind: CategoryKind.EXPENSE, icon: '🍔', color: '#f5a623' },
  { name: 'transporte',     kind: CategoryKind.EXPENSE, icon: '🚗', color: '#5ab9ff' },
  { name: 'servicios',      kind: CategoryKind.EXPENSE, icon: '💡', color: '#9b6dff' },
  { name: 'entretenimiento',kind: CategoryKind.EXPENSE, icon: '🎮', color: '#ff6e8e' },
  { name: 'ropa',           kind: CategoryKind.EXPENSE, icon: '👕', color: '#43d9b6' },
  { name: 'salud',          kind: CategoryKind.EXPENSE, icon: '🏥', color: '#f15c6d' },
  { name: 'educación',      kind: CategoryKind.EXPENSE, icon: '📚', color: '#00d8a8' },
  { name: 'hogar',          kind: CategoryKind.EXPENSE, icon: '🏠', color: '#8b94a8' },
  { name: 'mascotas',       kind: CategoryKind.EXPENSE, icon: '🐶', color: '#f5a623' },
  { name: 'viajes',         kind: CategoryKind.EXPENSE, icon: '✈️', color: '#5ab9ff' },
  { name: 'otros',          kind: CategoryKind.EXPENSE, icon: '📦', color: '#8b94a8' },
  { name: 'salario',        kind: CategoryKind.INCOME,  icon: '💼', color: '#2ecc71' },
  { name: 'freelance',      kind: CategoryKind.INCOME,  icon: '💻', color: '#00d8a8' },
  { name: 'inversión',      kind: CategoryKind.BOTH,    icon: '📈', color: '#9b6dff' },
  { name: 'reembolso',      kind: CategoryKind.INCOME,  icon: '↩️', color: '#43d9b6' },
];

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Idempotente: solo crea las del sistema que aún no existan. */
  async seedSystemCategories() {
    for (const c of DEFAULT_CATEGORIES) {
      try {
        await this.prisma.category.upsert({
          where: { userId_name: { userId: null as any, name: c.name } },
          update: {},
          create: { ...c, isSystem: true, userId: null },
        });
      } catch {
        // Si el upsert no funciona con userId null por restricción Prisma, hago findFirst + create.
        const existing = await this.prisma.category.findFirst({
          where: { isSystem: true, name: c.name, userId: null },
        });
        if (!existing) {
          await this.prisma.category.create({ data: { ...c, isSystem: true } });
        }
      }
    }
  }

  async list(userId: string, kind?: CategoryKind) {
    // System + custom del user
    const rows = await this.prisma.category.findMany({
      where: {
        AND: [
          { OR: [{ isSystem: true }, { userId }] },
          kind ? { kind: { in: [kind, CategoryKind.BOTH] } } : {},
        ],
      },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    return rows;
  }

  async create(userId: string, data: { name: string; kind?: CategoryKind; icon?: string; color?: string; parentId?: string }) {
    return this.prisma.category.create({
      data: {
        userId,
        name: data.name.trim().toLowerCase(),
        kind: data.kind ?? CategoryKind.EXPENSE,
        icon: data.icon,
        color: data.color,
        parentId: data.parentId,
        isSystem: false,
      },
    });
  }

  async update(userId: string, id: string, patch: { name?: string; icon?: string; color?: string }) {
    const cat = await this.prisma.category.findUnique({ where: { id } });
    if (!cat) throw new NotFoundException('Categoría no encontrada');
    if (cat.isSystem) throw new ForbiddenException('No se pueden modificar categorías del sistema');
    if (cat.userId !== userId) throw new ForbiddenException('No es tuya');
    return this.prisma.category.update({
      where: { id },
      data: {
        name: patch.name?.trim().toLowerCase(),
        icon: patch.icon,
        color: patch.color,
      },
    });
  }

  async remove(userId: string, id: string) {
    const cat = await this.prisma.category.findUnique({ where: { id } });
    if (!cat) throw new NotFoundException('Categoría no encontrada');
    if (cat.isSystem) throw new ForbiddenException('No se pueden borrar categorías del sistema');
    if (cat.userId !== userId) throw new ForbiddenException('No es tuya');
    await this.prisma.category.delete({ where: { id } });
    return { ok: true };
  }
}
