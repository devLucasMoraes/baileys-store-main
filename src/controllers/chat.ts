import { getChatRepository, getMessageRepository } from '@/shared';
import { serializePrisma } from '@/utils';
import { logger } from '@/wa';
import type { RequestHandler } from 'express';


export const list: RequestHandler = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { cursor = undefined, limit = 25 } = req.query;
    
    const chatRepository = getChatRepository();
    const queryBuilder = chatRepository.createQueryBuilder('chat')
      .where('chat.sessionId = :sessionId', { sessionId })
      .orderBy('chat.pkId', 'ASC')
      .take(Number(limit));

    if (cursor) {
      queryBuilder.andWhere('chat.pkId > :cursor', { cursor: Number(cursor) });
    }

    const chats = (await queryBuilder.getMany()).map((c) => serializePrisma(c));

    res.status(200).json({
      data: chats,
      cursor:
        chats.length !== 0 && chats.length === Number(limit) 
          ? chats[chats.length - 1].pkId 
          : null,
    });
  } catch (e) {
    const message = 'An error occured during chat list';
    logger.error(e, message);
    res.status(500).json({ error: message });
  }
};

export const find: RequestHandler = async (req, res) => {
  try {
    const { sessionId, jid } = req.params;
    const { cursor = undefined, limit = 25 } = req.query;
    
    const messageRepository = getMessageRepository();
    const queryBuilder = messageRepository.createQueryBuilder('message')
      .where('message.sessionId = :sessionId', { sessionId })
      .andWhere('message.remoteJid = :jid', { jid })
      .orderBy('message.messageTimestamp', 'DESC')
      .take(Number(limit));

    if (cursor) {
      queryBuilder.andWhere('message.pkId < :cursor', { cursor: Number(cursor) });
    }

    const messages = (await queryBuilder.getMany()).map((m) => serializePrisma(m));

    res.status(200).json({
      data: messages,
      cursor:
        messages.length !== 0 && messages.length === Number(limit)
          ? messages[messages.length - 1].pkId
          : null,
    });
  } catch (e) {
    const message = 'An error occured during chat find';
    logger.error(e, message);
    res.status(500).json({ error: message });
  }
};