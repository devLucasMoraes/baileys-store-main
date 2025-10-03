import type { BaileysEventEmitter, MessageUserReceipt, proto, WAMessageKey } from 'baileys';
import { jidNormalizedUser, toNumber } from 'baileys';
import { In } from 'typeorm';
import { Message } from '../database/entities/Message';
import { getChatRepository, getMessageRepository, useLogger } from '../shared';
import type { BaileysEventHandler } from '../types';
import { transformPrisma } from '../utils';

const getKeyAuthor = (key: WAMessageKey | undefined | null) =>
  (key?.fromMe ? 'me' : key?.participant || key?.remoteJid) || '';

export default function messageHandler(sessionId: string, event: BaileysEventEmitter) {
  const messageRepository = getMessageRepository();
  const chatRepository = getChatRepository();
  const logger = useLogger();
  let listening = false;

  const set: BaileysEventHandler<'messaging-history.set'> = async ({ messages, isLatest }) => {
    const queryRunner = messageRepository.manager.connection.createQueryRunner();

    try {
      await queryRunner.connect();
      await queryRunner.startTransaction();

      if (isLatest) {
        await queryRunner.manager.delete(Message, { sessionId });
      }

      const messagesToSave = messages.map((message) => ({
        ...transformPrisma(message),
        remoteJid: message.key.remoteJid!,
        id: message.key.id!,
        sessionId,
      }));

      if (messagesToSave.length > 0) {
        await queryRunner.manager.save(Message, messagesToSave);
      }

      await queryRunner.commitTransaction();
      logger.info({ messages: messages.length }, 'Synced messages');
    } catch (e) {
      await queryRunner.rollbackTransaction();
      logger.error(e, 'An error occured during messages set');
    } finally {
      await queryRunner.release();
    }
  };

  const upsert: BaileysEventHandler<'messages.upsert'> = async ({ messages, type }) => {
    switch (type) {
      case 'append':
      case 'notify':
        for (const message of messages) {
          try {
            const jid = jidNormalizedUser(message.key.remoteJid!);
            const data = transformPrisma(message);

            const existing = await messageRepository.findOne({
              where: {
                id: message.key.id!,
                remoteJid: jid,
                sessionId,
              },
            });

            if (existing) {
              await messageRepository.update(
                { id: message.key.id!, remoteJid: jid, sessionId },
                data
              );
            } else {
              await messageRepository.save({
                ...data,
                remoteJid: jid,
                id: message.key.id!,
                sessionId,
              });
            }

            if (type === 'notify') {
              const chatExists =
                (await chatRepository.count({
                  where: { id: jid, sessionId },
                })) > 0;

              if (!chatExists) {
                event.emit('chats.upsert', [
                  {
                    id: jid,
                    conversationTimestamp: toNumber(message.messageTimestamp),
                    unreadCount: 1,
                  },
                ]);
              }
            }
          } catch (e) {
            logger.error(e, 'An error occured during message upsert');
          }
        }
        break;
    }
  };

  const update: BaileysEventHandler<'messages.update'> = async (updates) => {
    for (const { update: updateData, key } of updates) {
      try {
        const existing = await messageRepository.findOne({
          where: {
            id: key.id!,
            remoteJid: key.remoteJid!,
            sessionId,
          },
        });

        if (!existing) {
          logger.info({ update: updateData }, 'Got update for non existent message');
          continue;
        }

        const mergedData = { ...existing, ...updateData };
        await messageRepository.update(
          { id: key.id!, remoteJid: key.remoteJid!, sessionId },
          transformPrisma(mergedData)
        );
      } catch (e) {
        logger.error(e, 'An error occured during message update');
      }
    }
  };

  const del: BaileysEventHandler<'messages.delete'> = async (item) => {
    try {
      if ('all' in item) {
        await messageRepository.delete({
          remoteJid: item.jid,
          sessionId,
        });
        return;
      }

      await messageRepository.delete({
        id: In(item.keys.map((k) => k.id!)),
        remoteJid: item.keys[0].remoteJid!,
        sessionId,
      });
    } catch (e) {
      logger.error(e, 'An error occured during message delete');
    }
  };

  const updateReceipt: BaileysEventHandler<'message-receipt.update'> = async (updates) => {
    for (const { key, receipt } of updates) {
      try {
        const message = await messageRepository.findOne({
          where: {
            id: key.id!,
            remoteJid: key.remoteJid!,
            sessionId,
          },
        });

        if (!message) {
          logger.debug({ receipt }, 'Got receipt update for non existent message');
          continue;
        }

        let userReceipt = (message.userReceipt || []) as unknown as MessageUserReceipt[];
        const recipient = userReceipt.find((m) => m.userJid === receipt.userJid);

        if (recipient) {
          userReceipt = [...userReceipt.filter((m) => m.userJid !== receipt.userJid), receipt];
        } else {
          userReceipt.push(receipt);
        }

        await messageRepository.update(
          { id: key.id!, remoteJid: key.remoteJid!, sessionId },
          { userReceipt }
        );
      } catch (e) {
        logger.error(e, 'An error occured during message receipt update');
      }
    }
  };

  const updateReaction: BaileysEventHandler<'messages.reaction'> = async (reactions) => {
    for (const { key, reaction } of reactions) {
      try {
        const message = await messageRepository.findOne({
          where: {
            id: key.id!,
            remoteJid: key.remoteJid!,
            sessionId,
          },
        });

        if (!message) {
          logger.debug({ reaction }, 'Got reaction update for non existent message');
          continue;
        }

        const authorID = getKeyAuthor(reaction.key);
        const reactionsArray = ((message.reactions || []) as proto.IReaction[]).filter(
          (r) => getKeyAuthor(r.key) !== authorID
        );

        if (reaction.text) reactionsArray.push(reaction);

        await messageRepository.update(
          { id: key.id!, remoteJid: key.remoteJid!, sessionId },
          { reactions: reactionsArray }
        );
      } catch (e) {
        logger.error(e, 'An error occured during message reaction update');
      }
    }
  };

  const listen = () => {
    if (listening) return;

    event.on('messaging-history.set', set);
    event.on('messages.upsert', upsert);
    event.on('messages.update', update);
    event.on('messages.delete', del);
    event.on('message-receipt.update', updateReceipt);
    event.on('messages.reaction', updateReaction);
    listening = true;
  };

  const unlisten = () => {
    if (!listening) return;

    event.off('messaging-history.set', set);
    event.off('messages.upsert', upsert);
    event.off('messages.update', update);
    event.off('messages.delete', del);
    event.off('message-receipt.update', updateReceipt);
    event.off('messages.reaction', updateReaction);
    listening = false;
  };

  return { listen, unlisten };
}
