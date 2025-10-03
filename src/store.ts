import type { BaileysEventEmitter, SocketConfig } from 'baileys';
import type { DataSource } from 'typeorm';
import * as handlers from './handlers';
import { setDataSource, setLogger } from './shared';

type initStoreOptions = {
  /** TypeORM DataSource instance */
  dataSource: DataSource;
  /** Baileys pino logger */
  logger?: SocketConfig['logger'];
};

/** Initialize shared instances that will be consumed by the Store instance */
export function initStore({ dataSource, logger }: initStoreOptions) {
  setDataSource(dataSource);
  setLogger(logger);
}

export class Store {
  private readonly chatHandler;
  private readonly messageHandler;
  private readonly contactHandler;

  constructor(sessionId: string, event: BaileysEventEmitter) {
    this.chatHandler = handlers.chatHandler(sessionId, event);
    this.messageHandler = handlers.messageHandler(sessionId, event);
    this.contactHandler = handlers.contactHandler(sessionId, event);
    this.listen();
  }

  /** Start listening to the events */
  public listen() {
    this.chatHandler.listen();
    this.messageHandler.listen();
    this.contactHandler.listen();
  }

  /** Stop listening to the events */
  public unlisten() {
    this.chatHandler.unlisten();
    this.messageHandler.unlisten();
    this.contactHandler.unlisten();
  }
}
