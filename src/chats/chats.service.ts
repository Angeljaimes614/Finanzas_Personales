import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { ChatMessageRole, MessageSource, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChatsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reusa el chat más reciente del user si tiene actividad en las últimas 4 horas,
   * o crea uno nuevo. Mantiene un chat "activo" por sesión natural.
   */
  async getOrCreateActiveChat(userId: string) {
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000);
    const existing = await this.prisma.chat.findFirst({
      where: { userId, lastMessageAt: { gte: fourHoursAgo } },
      orderBy: { lastMessageAt: 'desc' },
    });
    if (existing) return existing;
    return this.prisma.chat.create({ data: { userId } });
  }

  async appendUserMessage(chatId: string, content: string, source: MessageSource, mediaInfo?: any) {
    return this.prisma.chatMessage.create({
      data: {
        chatId,
        role: ChatMessageRole.USER,
        content,
        source,
        mediaInfo: mediaInfo ? (mediaInfo as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    });
  }

  async appendAssistantMessage(
    chatId: string,
    content: string,
    extras?: {
      transactionId?: string;
      aiEventType?: string;
      metadata?: any;
    },
  ) {
    return this.prisma.chatMessage.create({
      data: {
        chatId,
        role: ChatMessageRole.ASSISTANT,
        content,
        transactionId: extras?.transactionId,
        aiEventType: extras?.aiEventType,
        metadata: extras?.metadata ? (extras.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    });
  }

  async touchChat(chatId: string) {
    return this.prisma.chat.update({
      where: { id: chatId },
      data: { lastMessageAt: new Date() },
    });
  }

  async list(userId: string, limit = 20) {
    const chats = await this.prisma.chat.findMany({
      where: { userId },
      orderBy: { lastMessageAt: 'desc' },
      take: Math.min(limit, 100),
      include: { _count: { select: { messages: true } } },
    });
    return chats.map((c) => ({
      id: c.id,
      title: c.title,
      lastMessageAt: c.lastMessageAt.toISOString(),
      createdAt: c.createdAt.toISOString(),
      messageCount: c._count.messages,
    }));
  }

  async detail(userId: string, chatId: string) {
    const chat = await this.prisma.chat.findUnique({
      where: { id: chatId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!chat) throw new NotFoundException('Chat no encontrado');
    if (chat.userId !== userId) throw new ForbiddenException('No es tuyo');
    return {
      id: chat.id,
      title: chat.title,
      createdAt: chat.createdAt.toISOString(),
      messages: chat.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        source: m.source,
        aiEventType: m.aiEventType,
        metadata: m.metadata,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }
}
