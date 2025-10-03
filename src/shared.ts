import type { SocketConfig } from 'baileys';
import { DEFAULT_CONNECTION_CONFIG } from 'baileys';
import invariant from 'tiny-invariant';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { Chat } from './database/entities/Chat';
import { Contact } from './database/entities/Contact';
import { Message } from './database/entities/Message';
import { Session } from './database/entities/Session';


let dataSource: DataSource | null = null;
let logger: SocketConfig['logger'] | null = null;

export function setDataSource(dataSourceInstance: DataSource) {
  dataSource = dataSourceInstance;
}

export function setLogger(pinoLogger?: SocketConfig['logger']) {
  logger = pinoLogger || DEFAULT_CONNECTION_CONFIG.logger;
}

export function useDataSource() {
  invariant(dataSource, 'DataSource cannot be used before initialization');
  return dataSource;
}

export function useLogger() {
  invariant(logger, 'Pino logger cannot be used before initialization');
  return logger;
}

// Repositórios auxiliares
export function getChatRepository(manager?: EntityManager): Repository<Chat> {
  return manager ? manager.getRepository(Chat) : useDataSource().getRepository(Chat);
}

export function getContactRepository(manager?: EntityManager): Repository<Contact> {
  return manager ? manager.getRepository(Contact) : useDataSource().getRepository(Contact);
}

export function getMessageRepository(manager?: EntityManager): Repository<Message> {
  return manager ? manager.getRepository(Message) : useDataSource().getRepository(Message);
}

export function getSessionRepository(manager?: EntityManager): Repository<Session> {
  return manager ? manager.getRepository(Session) : useDataSource().getRepository(Session);
}


