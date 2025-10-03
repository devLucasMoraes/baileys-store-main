import type { BaileysEventEmitter } from 'baileys';
import { In } from 'typeorm';
import { Chat } from '../database/entities/Chat';
import { getChatRepository, useLogger } from '../shared';
import type { BaileysEventHandler } from '../types';
import { transformPrisma } from '../utils';

export default function chatHandler(sessionId: string, event: BaileysEventEmitter) {
  const chatRepository = getChatRepository();
  const logger = useLogger();
  let listening = false;

  const set: BaileysEventHandler<'messaging-history.set'> = async ({ chats, isLatest }) => {
    const queryRunner = chatRepository.manager.connection.createQueryRunner();

    try {
      await queryRunner.connect();
      await queryRunner.startTransaction();

      if (isLatest) {
        await queryRunner.manager.delete(Chat, { sessionId });
      }

      const existingIds = (
        await queryRunner.manager.find(Chat, {
          select: ['id'],
          where: {
            id: In(chats.map((c) => c.id)),
            sessionId,
          },
        })
      ).map((i) => i.id);

      const chatsToCreate = chats
        .filter((c) => !existingIds.includes(c.id))
        .map((c) => ({ ...transformPrisma(c), sessionId }));

      if (chatsToCreate.length > 0) {
        await queryRunner.manager.save(Chat, chatsToCreate);
      }

      await queryRunner.commitTransaction();
      logger.info({ chatsAdded: chatsToCreate.length }, 'Synced chats');
    } catch (e) {
      await queryRunner.rollbackTransaction();
      logger.error(e, 'An error occured during chats set');
    } finally {
      await queryRunner.release();
    }
  };

  const upsert: BaileysEventHandler<'chats.upsert'> = async (chats) => {
    try {
      for (const chat of chats) {
        const data = transformPrisma(chat);
        const existing = await chatRepository.findOne({
          where: { id: String(data.id), sessionId },
        });

        if (existing) {
          await chatRepository.update({ id: data.id, sessionId }, data);
        } else {
          await chatRepository.save({
            ...data,
            sessionId,
          });
        }
      }
    } catch (e) {
      logger.error(e, 'An error occured during chats upsert');
    }
  };

  const update: BaileysEventHandler<'chats.update'> = async (updates) => {
    for (const update of updates) {
      try {
        const data = transformPrisma(update);
        const existing = await chatRepository.findOne({
          where: { id: update.id!, sessionId },
        });

        if (!existing) {
          logger.info({ update }, 'Got update for non existent chat');
          continue;
        }

        const updateData: any = { ...data };

        if (typeof data.unreadCount === 'number') {
          if (data.unreadCount > 0) {
            updateData.unreadCount = (existing.unreadCount ?? 0) + data.unreadCount;
          } else {
            updateData.unreadCount = data.unreadCount;
          }
        }

        await chatRepository.update({ id: update.id!, sessionId }, updateData);
      } catch (e) {
        logger.error(e, 'An error occured during chat update');
      }
    }
  };

  const del: BaileysEventHandler<'chats.delete'> = async (ids) => {
    try {
      await chatRepository.delete(ids.map((id) => ({ id, sessionId })));
    } catch (e) {
      logger.error(e, 'An error occured during chats delete');
    }
  };

  const listen = () => {
    if (listening) return;

    event.on('messaging-history.set', set);
    event.on('chats.upsert', upsert);
    event.on('chats.update', update);
    event.on('chats.delete', del);
    listening = true;
  };

  const unlisten = () => {
    if (!listening) return;

    event.off('messaging-history.set', set);
    event.off('chats.upsert', upsert);
    event.off('chats.update', update);
    event.off('chats.delete', del);
    listening = false;
  };

  return { listen, unlisten };
}
