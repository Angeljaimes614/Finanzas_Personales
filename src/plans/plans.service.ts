import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  PLAN_CATALOG,
  PlanFeatures,
  FeatureKey,
} from './plans.catalog';

@Injectable()
export class PlansService {
  private readonly logger = new Logger(PlansService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Idempotente: sincroniza el catálogo en código con la tabla Plan. */
  async seedCatalog() {
    for (const p of PLAN_CATALOG) {
      await this.prisma.plan.upsert({
        where: { slug: p.slug },
        update: {
          name: p.name,
          description: p.description,
          monthlyPrice: new Prisma.Decimal(p.monthlyPrice),
          yearlyPrice: p.yearlyPrice != null ? new Prisma.Decimal(p.yearlyPrice) : null,
          currency: p.currency,
          tier: p.tier,
          features: p.features as unknown as Prisma.InputJsonValue,
          isPublic: p.isPublic,
          badge: p.badge ?? null,
        },
        create: {
          slug: p.slug,
          name: p.name,
          description: p.description,
          monthlyPrice: new Prisma.Decimal(p.monthlyPrice),
          yearlyPrice: p.yearlyPrice != null ? new Prisma.Decimal(p.yearlyPrice) : null,
          currency: p.currency,
          tier: p.tier,
          features: p.features as unknown as Prisma.InputJsonValue,
          isPublic: p.isPublic,
          badge: p.badge ?? null,
        },
      });
    }
    this.logger.log(`Catálogo sincronizado: ${PLAN_CATALOG.length} planes`);
  }

  async listPublic() {
    const rows = await this.prisma.plan.findMany({
      where: { isPublic: true },
      orderBy: { tier: 'asc' },
    });
    return rows.map((p) => this.serialize(p));
  }

  async getBySlug(slug: string) {
    const p = await this.prisma.plan.findUnique({ where: { slug } });
    if (!p) throw new NotFoundException(`Plan ${slug} no existe`);
    return this.serialize(p);
  }

  async getMyPlan(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException();
    const plan = await this.prisma.plan.findUnique({ where: { slug: user.planSlug } });
    return {
      planSlug: user.planSlug,
      planSince: user.planSince?.toISOString() ?? null,
      planExpiresAt: user.planExpiresAt?.toISOString() ?? null,
      plan: plan ? this.serialize(plan) : null,
    };
  }

  /** Cambia el plan del user. Stub sin payment — para una versión real se integra Stripe. */
  async upgrade(userId: string, targetSlug: string) {
    const plan = await this.prisma.plan.findUnique({ where: { slug: targetSlug } });
    if (!plan) throw new NotFoundException(`Plan ${targetSlug} no existe`);
    if (!plan.isPublic) {
      throw new ForbiddenException('Plan no público. Contactá ventas para Enterprise.');
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        planSlug: targetSlug,
        planSince: new Date(),
        planExpiresAt: null, // sin expiración hasta que haya billing real
      },
    });
    return {
      ok: true,
      message: `Plan actualizado a "${plan.name}". (Stub: no se cobró aún)`,
      planSlug: user.planSlug,
    };
  }

  /** Devuelve las features completas del user actual. */
  async featuresFor(userId: string): Promise<PlanFeatures> {
    const my = await this.getMyPlan(userId);
    if (my.plan) {
      return my.plan.features as unknown as PlanFeatures;
    }
    // Fallback a free si por alguna razón no hay plan
    return PLAN_CATALOG[0].features;
  }

  /** Lanza ForbiddenException si el user no tiene la feature. */
  async assertFeature(userId: string, key: FeatureKey) {
    const features = await this.featuresFor(userId);
    const value = features[key];
    if (value === false || value === 'none' || value === 0) {
      const my = await this.getMyPlan(userId);
      throw new ForbiddenException(
        `Tu plan "${my.plan?.name ?? 'Free'}" no incluye ${String(key)}. Upgrade en /plans/me/upgrade.`,
      );
    }
    if (Array.isArray(value) && value.length === 0) {
      const my = await this.getMyPlan(userId);
      throw new ForbiddenException(
        `Tu plan "${my.plan?.name ?? 'Free'}" no incluye ${String(key)}.`,
      );
    }
  }

  // ---------- helpers ----------

  private serialize(p: any) {
    return {
      slug: p.slug,
      name: p.name,
      description: p.description,
      monthlyPrice: Number(p.monthlyPrice),
      yearlyPrice: p.yearlyPrice != null ? Number(p.yearlyPrice) : null,
      currency: p.currency,
      tier: p.tier,
      features: p.features as PlanFeatures,
      isPublic: p.isPublic,
      badge: p.badge,
    };
  }
}
