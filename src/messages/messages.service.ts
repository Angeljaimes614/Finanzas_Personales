import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  TransactionKind,
  DebtDirection,
  MessageSource,
  TrackedItemKind,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GeminiService } from '../gemini/gemini.service';
import { MemoryService } from '../memory/memory.service';
import { TrackedItemsService } from '../tracked-items/tracked-items.service';
import { GamificationService } from '../gamification/gamification.service';
import { GroupsService } from '../groups/groups.service';
import { XP_REWARDS } from '../gamification/badges.catalog';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVT, TxCreatedPayload, DebtCreatedPayload, TrackedItemPayload } from '../events/events.constants';
import { ChatsService } from '../chats/chats.service';
import {
  FinancialEvent,
  FinancialEventType,
  MediaInput,
  TrackedItemSnapshot,
} from '../gemini/gemini.types';

const TRANSACTION_KIND_BY_EVENT: Partial<Record<FinancialEventType, TransactionKind>> = {
  expense: TransactionKind.EXPENSE,
  income: TransactionKind.INCOME,
  investment: TransactionKind.INVESTMENT,
  bill_payment: TransactionKind.BILL_PAYMENT,
};

const DEBT_DIRECTION_BY_EVENT: Partial<Record<FinancialEventType, DebtDirection>> = {
  debt_owed_to_me: DebtDirection.THEY_OWE_ME,
  debt_i_owe: DebtDirection.I_OWE,
};

export interface HandleInput {
  text?: string;
  media?: MediaInput[];
  userId?: string;
  groupId?: string;
}

@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);
  private readonly defaultUserId: string;
  private readonly defaultCurrency: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiService,
    private readonly memory: MemoryService,
    private readonly trackedItems: TrackedItemsService,
    private readonly gamification: GamificationService,
    private readonly groups: GroupsService,
    private readonly events: EventEmitter2,
    private readonly chats: ChatsService,
    config: ConfigService,
  ) {
    this.defaultUserId = config.get<string>(
      'DEV_DEFAULT_USER_ID',
      '00000000-0000-0000-0000-000000000001',
    );
    this.defaultCurrency = config.get<string>('DEFAULT_CURRENCY', 'USD');
  }

  async handle(input: HandleInput) {
    const effectiveUserId = input.userId ?? this.defaultUserId;
    const text = input.text?.trim() ?? '';
    const media = input.media ?? [];
    const source = this.detectSource(text, media);

    // Si se especifica groupId, verificar que el usuario es miembro
    if (input.groupId) {
      await this.groups.assertMember(effectiveUserId, input.groupId);
    }
    const groupId = input.groupId ?? null;

    // 0) Persistir mensaje del USER en el chat activo
    const chat = await this.chats.getOrCreateActiveChat(effectiveUserId);
    const mediaInfo = media.length > 0
      ? media.map((m) => ({ mimeType: m.mimeType, filename: m.filename, sizeBytes: m.data.length }))
      : null;
    await this.chats.appendUserMessage(chat.id, text || '[media]', source, mediaInfo);

    // 1) Cargar memorias e items activos para inyectarlos en el prompt
    const [memories, activeItems] = await Promise.all([
      this.memory.list(effectiveUserId),
      this.trackedItems.activeItems(effectiveUserId),
    ]);
    const itemSnapshots: TrackedItemSnapshot[] = activeItems.map((i) => {
      const s = this.trackedItems.serialize(i);
      return {
        id: s.id,
        name: s.name,
        kind: s.kind,
        totalAmount: s.totalAmount,
        paidAmount: s.paidAmount,
        remaining: s.remaining,
        paidInstallments: s.paidInstallments,
        totalInstallments: s.totalInstallments,
      };
    });

    // 2) Interpretar el mensaje con memoria + items activos
    const event = await this.gemini.interpret({
      text, media, memories, trackedItems: itemSnapshots,
    });
    const rawMessage = this.buildRawMessage(text, media);

    // 3) Ejecutar acción de TrackedItem si Gemini la detectó
    const trackedItemResult = await this.handleTrackedItem(
      effectiveUserId, event, rawMessage, groupId,
    );

    // 4) Persistir Transaction / Debt con groupId opcional
    const persisted = await this.persist(event, rawMessage, source, effectiveUserId, groupId);

    // 4b) Emitir eventos para listeners (cache invalidation, gamification listener, etc.)
    if (persisted.kind === 'transaction') {
      this.events.emit(EVT.TX_CREATED, {
        userId: effectiveUserId,
        transactionId: persisted.id,
        kind: event.type,
        amount: event.amount ?? 0,
        source,
        groupId,
      } satisfies TxCreatedPayload);
    } else if (persisted.kind === 'debt') {
      this.events.emit(EVT.DEBT_CREATED, {
        userId: effectiveUserId,
        debtId: persisted.id,
        direction: event.type,
        amount: event.amount ?? 0,
        counterparty: event.counterparty ?? '',
      } satisfies DebtCreatedPayload);
    }
    if (trackedItemResult.kind === 'created' && trackedItemResult.itemId) {
      this.events.emit(EVT.TRACKED_ITEM_CREATED, {
        userId: effectiveUserId,
        itemId: trackedItemResult.itemId,
        name: event.trackedItem?.name ?? '',
        kind: event.trackedItem?.kind ?? 'unknown',
      } satisfies TrackedItemPayload);
    } else if (trackedItemResult.kind === 'completed' && trackedItemResult.itemId) {
      this.events.emit(EVT.TRACKED_ITEM_COMPLETED, {
        userId: effectiveUserId,
        itemId: trackedItemResult.itemId,
        name: event.trackedItem?.name ?? '',
        kind: event.trackedItem?.kind ?? 'unknown',
        status: 'COMPLETED',
      } satisfies TrackedItemPayload);
    }

    // 5) Si había texto, extraer hechos perdurables
    let memoryUpdated: Array<{ key: string; value: string }> = [];
    if (text) {
      const extraction = await this.gemini.extractMemoryFacts(text, memories);
      if (extraction.facts.length > 0) {
        await this.memory.remember(effectiveUserId, extraction.facts);
        memoryUpdated = extraction.facts;
        this.logger.log(`memory updated: ${extraction.facts.map((f) => f.key).join(', ')}`);
      }
    }

    // 6) Enriquecer reply con info de progreso del item
    let finalReply = event.reply;
    if (trackedItemResult.progress) {
      finalReply = `${event.reply} ${trackedItemResult.progress}`;
    }

    // 6b) Persistir mensaje del ASSISTANT y actualizar lastMessageAt del chat
    await this.chats.appendAssistantMessage(chat.id, finalReply, {
      transactionId: persisted.kind === 'transaction' ? persisted.id : undefined,
      aiEventType: event.type,
      metadata: {
        amount: event.amount,
        currency: event.currency,
        category: event.category,
        merchant: event.merchant,
        counterparty: event.counterparty,
        recordKind: persisted.kind,
        trackedItem: trackedItemResult.kind,
      },
    });
    await this.chats.touchChat(chat.id);

    // 7) Gamificación: streak + XP por la acción + badges (que también dan XP)
    const xpAmount = this.computeXp(event.type, source, persisted.kind, trackedItemResult.kind);
    const streak = await this.gamification.tickStreak(effectiveUserId, 'registration');
    const xpResult = await this.gamification.addXp(effectiveUserId, xpAmount);
    const newBadges = await this.gamification.checkBadges(effectiveUserId);

    // Releer estado final (los badges pueden haber sumado XP / subido level)
    const finalUser = await this.prisma.user.findUnique({ where: { id: effectiveUserId } });
    const finalLevel = finalUser?.level ?? xpResult.level;
    const finalXp = finalUser?.xp ?? xpResult.totalXp;
    const badgeBonus = newBadges.reduce((s, b) => s + b.xpBonus, 0);

    this.logger.log(
      `src=${source} msg="${rawMessage.slice(0, 80)}" type=${event.type} amount=${event.amount} persisted=${persisted.kind} item=${trackedItemResult.kind} +${xpAmount + badgeBonus}xp lvl=${xpResult.previousLevel}→${finalLevel} badges=${newBadges.length}`,
    );

    return {
      reply: finalReply,
      event,
      record: persisted,
      source,
      memoryUpdated,
      trackedItem: trackedItemResult,
      gamification: {
        xpEarned: xpAmount + badgeBonus,
        xpFromAction: xpAmount,
        xpFromBadges: badgeBonus,
        totalXp: finalXp,
        level: finalLevel,
        levelUp: finalLevel > xpResult.previousLevel,
        previousLevel: xpResult.previousLevel,
        streakRegistration: { current: streak.current, longest: streak.longest, changed: streak.changed },
        newBadges,
      },
    };
  }

  /** Calcula la XP que merece el mensaje según las acciones realizadas. */
  private computeXp(
    eventType: string,
    source: MessageSource,
    persisted: 'transaction' | 'debt' | 'none',
    trackedKind: 'created' | 'payment' | 'completed' | 'none',
  ): number {
    let total = 0;

    if (persisted === 'transaction') {
      const reward = (XP_REWARDS as any)[eventType];
      total += typeof reward === 'number' ? reward : XP_REWARDS.expense;
    }
    if (persisted === 'debt') {
      total += eventType === 'debt_owed_to_me' ? XP_REWARDS.debt_owed_to_me : XP_REWARDS.debt_i_owe;
    }
    if (source === MessageSource.IMAGE || source === MessageSource.MIXED) {
      total += XP_REWARDS.image_message;
    }
    if (source === MessageSource.AUDIO) {
      total += XP_REWARDS.audio_message;
    }
    if (trackedKind === 'created') total += XP_REWARDS.tracked_item_create;
    if (trackedKind === 'payment') total += XP_REWARDS.tracked_item_payment;
    if (trackedKind === 'completed') total += XP_REWARDS.tracked_item_complete;

    return total;
  }

  /**
   * Si Gemini detectó una acción de TrackedItem, la ejecuta:
   * - create: crea un nuevo item
   * - payment: busca por nombre y registra el pago
   * - complete: marca como completado
   */
  private async handleTrackedItem(
    userId: string, event: FinancialEvent, rawMessage: string, groupId: string | null,
  ): Promise<{ kind: 'created' | 'payment' | 'completed' | 'none'; itemId?: string; progress?: string; reason?: string }> {
    const hint = event.trackedItem;
    if (!hint || !hint.action || hint.action === 'none') return { kind: 'none' };

    if (hint.action === 'create' && hint.name) {
      const kindMap: Record<string, TrackedItemKind> = {
        installment_purchase: TrackedItemKind.INSTALLMENT_PURCHASE,
        loan:                 TrackedItemKind.LOAN,
        savings_goal:         TrackedItemKind.SAVINGS_GOAL,
        subscription:         TrackedItemKind.SUBSCRIPTION,
      };
      const created = await this.trackedItems.create(userId, {
        name: hint.name,
        kind: hint.kind ? kindMap[hint.kind] : TrackedItemKind.INSTALLMENT_PURCHASE,
        totalAmount: hint.totalAmount ?? null,
        totalInstallments: hint.totalInstallments ?? null,
        installmentAmount: hint.installmentAmount ?? null,
        groupId: groupId ?? undefined,
        rawMessage,
      });
      const progress = this.trackedItems.progressLine(created);
      return { kind: 'created', itemId: created.id, progress };
    }

    if (hint.action === 'payment') {
      const match = hint.name
        ? await this.trackedItems.findMatch(userId, hint.name)
        : null;
      if (!match) return { kind: 'none', reason: 'no se encontró un item para asociar el pago' };

      // Si el usuario no especifica monto, usar la cuota fija del item ("pagué la mensualidad")
      const paymentAmount =
        event.amount != null
          ? event.amount
          : match.installmentAmount
            ? Number(match.installmentAmount)
            : null;

      if (paymentAmount == null) {
        return { kind: 'none', reason: 'sin monto y el item no tiene cuota fija definida' };
      }

      const updated = await this.trackedItems.addPayment(match.id, {
        amount: paymentAmount,
        rawMessage,
      });
      const progress = this.trackedItems.progressLine(updated);
      return {
        kind: updated.status === 'COMPLETED' ? 'completed' : 'payment',
        itemId: updated.id,
        progress,
      };
    }

    if (hint.action === 'complete' && hint.name) {
      const match = await this.trackedItems.findMatch(userId, hint.name);
      if (!match) return { kind: 'none', reason: 'no se encontró el item para completar' };
      const updated = await this.trackedItems.markCompleted(match.id);
      const progress = this.trackedItems.progressLine(updated) + ' ¡Listo, terminaste! 🎉';
      return { kind: 'completed', itemId: updated.id, progress };
    }

    return { kind: 'none' };
  }

  private detectSource(text: string, media: MediaInput[]): MessageSource {
    const hasText = text.length > 0;
    const hasImage = media.some((m) => m.mimeType.startsWith('image/'));
    const hasAudio = media.some((m) => m.mimeType.startsWith('audio/'));

    if (hasText && (hasImage || hasAudio)) return MessageSource.MIXED;
    if (hasImage) return MessageSource.IMAGE;
    if (hasAudio) return MessageSource.AUDIO;
    return MessageSource.TEXT;
  }

  private buildRawMessage(text: string, media: MediaInput[]): string {
    const mediaDesc = this.gemini.describeMedia(media);
    if (text && mediaDesc) return `${text} ${mediaDesc}`;
    if (mediaDesc) return mediaDesc;
    return text;
  }

  private async persist(
    event: FinancialEvent,
    rawMessage: string,
    source: MessageSource,
    userId: string,
    groupId: string | null,
  ) {
    const txKind = TRANSACTION_KIND_BY_EVENT[event.type];
    if (txKind && event.amount != null) {
      const tx = await this.prisma.transaction.create({
        data: {
          userId,
          groupId,
          kind: txKind,
          amount: event.amount,
          currency: event.currency ?? this.defaultCurrency,
          category: event.category ?? null,
          merchant: event.merchant ?? null,
          description: event.description ?? null,
          occurredAt: event.occurredAt ? new Date(event.occurredAt) : new Date(),
          source,
          rawMessage,
        },
      });
      return { kind: 'transaction' as const, id: tx.id };
    }

    const debtDirection = DEBT_DIRECTION_BY_EVENT[event.type];
    if (debtDirection && event.amount != null && event.counterparty) {
      const debt = await this.prisma.debt.create({
        data: {
          userId,
          groupId,
          counterparty: event.counterparty,
          direction: debtDirection,
          amount: event.amount,
          currency: event.currency ?? this.defaultCurrency,
          description: event.description ?? null,
          occurredAt: event.occurredAt ? new Date(event.occurredAt) : new Date(),
          source,
          rawMessage,
        },
      });
      return { kind: 'debt' as const, id: debt.id };
    }

    return { kind: 'none' as const, reason: this.skipReason(event) };
  }

  private skipReason(event: FinancialEvent): string {
    if (event.type === 'vague') return 'mensaje sin datos concretos';
    if (event.type === 'unknown') return 'no se reconoció como financiero';
    if (event.amount == null) return 'sin monto detectado';
    if (
      (event.type === 'debt_owed_to_me' || event.type === 'debt_i_owe') &&
      !event.counterparty
    ) {
      return 'sin contraparte detectada';
    }
    return 'no aplicable';
  }
}
