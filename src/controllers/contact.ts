import type { RequestHandler } from 'express';

import { getContactRepository } from '@/shared';
import { getSession, jidExists, logger } from '../wa';
import { makePhotoURLHandler } from './misc';

export const list: RequestHandler = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { cursor = undefined, limit = 25 } = req.query;
    
    const contactRepository = getContactRepository();
    const queryBuilder = contactRepository.createQueryBuilder('contact')
      .where('contact.id LIKE :pattern', { pattern: '%s.whatsapp.net' })
      .andWhere('contact.sessionId = :sessionId', { sessionId })
      .orderBy('contact.pkId', 'ASC')
      .take(Number(limit));

    if (cursor) {
      queryBuilder.andWhere('contact.pkId > :cursor', { cursor: Number(cursor) });
    }

    const contacts = await queryBuilder.getMany();

    res.status(200).json({
      data: contacts,
      cursor:
        contacts.length !== 0 && contacts.length === Number(limit)
          ? contacts[contacts.length - 1].pkId
          : null,
    });
  } catch (e) {
    const message = 'An error occured during contact list';
    logger.error(e, message);
    res.status(500).json({ error: message });
  }
};

export const listBlocked: RequestHandler = async (req, res) => {
  try {
    const session = getSession(req.params.sessionId)!;
    const data = await session.fetchBlocklist();
    res.status(200).json(data);
  } catch (e) {
    const message = 'An error occured during blocklist fetch';
    logger.error(e, message);
    res.status(500).json({ error: message });
  }
};

export const updateBlock: RequestHandler = async (req, res) => {
  try {
    const session = getSession(req.params.sessionId)!;
    const { jid, action = 'block' } = req.body;

    const exists = await jidExists(session, jid);
    if (!exists) return res.status(400).json({ error: 'Jid does not exists' });

    await session.updateBlockStatus(jid, action);
    res.status(200).json({ message: `Contact ${action}ed` });
  } catch (e) {
    const message = 'An error occured during blocklist update';
    logger.error(e, message);
    res.status(500).json({ error: message });
  }
};

export const check: RequestHandler = async (req, res) => {
  try {
    const { sessionId, jid } = req.params;
    const session = getSession(sessionId)!;

    const exists = await jidExists(session, jid);
    res.status(200).json({ exists });
  } catch (e) {
    const message = 'An error occured during jid check';
    logger.error(e, message);
    res.status(500).json({ error: message });
  }
};

export const photo = makePhotoURLHandler();