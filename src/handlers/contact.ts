import type { BaileysEventEmitter } from 'baileys';
import { Contact } from '../database/entities/Contact';
import { getContactRepository, useLogger } from '../shared';
import type { BaileysEventHandler } from '../types';
import { transformPrisma } from '../utils';

export default function contactHandler(sessionId: string, event: BaileysEventEmitter) {
  const contactRepository = getContactRepository();
  const logger = useLogger();
  let listening = false;

  const set: BaileysEventHandler<'messaging-history.set'> = async ({ contacts }) => {
    const queryRunner = contactRepository.manager.connection.createQueryRunner();

    try {
      await queryRunner.connect();
      await queryRunner.startTransaction();

      const contactIds = contacts.map((c) => c.id);

      // Deletar contatos antigos que não estão na lista atual
      await queryRunner.manager.delete(Contact, {
        id: contactIds,
        sessionId,
      });

      // Upsert para cada contato
      for (const contact of contacts) {
        const data = transformPrisma(contact);
        const existing = await queryRunner.manager.findOne(Contact, {
          where: { id: String(data.id), sessionId },
        });

        if (existing) {
          await queryRunner.manager.update(Contact, { id: data.id, sessionId }, data);
        } else {
          await queryRunner.manager.save(Contact, {
            ...data,
            id: String(data.id),
            sessionId,
            name: data.name !== undefined ? String(data.name) : undefined,
            notify: data.notify !== undefined ? String(data.notify) : undefined,
            verifiedName: data.verifiedName !== undefined ? String(data.verifiedName) : undefined,
            imgUrl: data.imgUrl !== undefined ? String(data.imgUrl) : undefined,
            status: data.status !== undefined ? String(data.status) : undefined,
          });
        }
      }

      await queryRunner.commitTransaction();
      logger.info({ newContacts: contacts.length }, 'Synced contacts');
    } catch (e) {
      await queryRunner.rollbackTransaction();
      logger.error(e, 'An error occured during contacts set');
    } finally {
      await queryRunner.release();
    }
  };

  const upsert: BaileysEventHandler<'contacts.upsert'> = async (contacts) => {
    try {
      for (const contact of contacts) {
        const data = transformPrisma(contact);
        const existing = await contactRepository.findOne({
          where: { id: String(data.id), sessionId },
        });

        if (existing) {
          await contactRepository.update({ id: data.id, sessionId }, data);
        } else {
          await contactRepository.save({
            ...data,
            sessionId,
          });
        }
      }
    } catch (e) {
      logger.error(e, 'An error occured during contacts upsert');
    }
  };

  const update: BaileysEventHandler<'contacts.update'> = async (updates) => {
    for (const update of updates) {
      try {
        const data = transformPrisma(update);
        const existing = await contactRepository.findOne({
          where: { id: update.id!, sessionId },
        });

        if (!existing) {
          logger.info({ update }, 'Got update for non existent contact');
          continue;
        }

        await contactRepository.update({ id: update.id!, sessionId }, data);
      } catch (e) {
        logger.error(e, 'An error occured during contact update');
      }
    }
  };

  const listen = () => {
    if (listening) return;

    event.on('messaging-history.set', set);
    event.on('contacts.upsert', upsert);
    event.on('contacts.update', update);
    listening = true;
  };

  const unlisten = () => {
    if (!listening) return;

    event.off('messaging-history.set', set);
    event.off('contacts.upsert', upsert);
    event.off('contacts.update', update);
    listening = false;
  };

  return { listen, unlisten };
}
