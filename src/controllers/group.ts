import type { RequestHandler } from 'express';

import { getContactRepository } from '@/shared';
import { getSession, logger } from '../wa';
import { makePhotoURLHandler } from './misc';

export const list: RequestHandler = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { cursor = undefined, limit = 25 } = req.query;
    
    const contactRepository = getContactRepository();
    const queryBuilder = contactRepository.createQueryBuilder('contact')
      .where('contact.id LIKE :pattern', { pattern: '%g.us' })
      .andWhere('contact.sessionId = :sessionId', { sessionId })
      .orderBy('contact.pkId', 'ASC')
      .take(Number(limit));

    if (cursor) {
      queryBuilder.andWhere('contact.pkId > :cursor', { cursor: Number(cursor) });
    }

    const groups = await queryBuilder.getMany();

    res.status(200).json({
      data: groups,
      cursor:
        groups.length !== 0 && groups.length === Number(limit)
          ? groups[groups.length - 1].pkId
          : null,
    });
  } catch (e) {
    const message = 'An error occured during group list';
    logger.error(e, message);
    res.status(500).json({ error: message });
  }
};

export const find: RequestHandler = async (req, res) => {
  try {
    const { sessionId, jid } = req.params;
    const session = getSession(sessionId)!;
    const data = await session.groupMetadata(jid);
    res.status(200).json(data);
  } catch (e) {
    const message = 'An error occured during group metadata fetch';
    logger.error(e, message);
    res.status(500).json({ error: message });
  }
};

export const photo = makePhotoURLHandler('group');