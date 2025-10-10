import type { Boom } from '@hapi/boom';
import type { ConnectionState, proto, SocketConfig, WASocket } from 'baileys';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  isJidBroadcast,
  makeCacheableSignalKeyStore,
} from 'baileys';
import type { Response } from 'express';
import { toDataURL } from 'qrcode';
import type { WebSocket } from 'ws';
import { AppDataSource } from './database/data-source';
import { useSession } from './session';
import {
  getChatRepository,
  getContactRepository,
  getMessageRepository,
  getSessionRepository,
} from './shared';
import { initStore, Store } from './store';
import { delay } from './utils';
import pino = require('pino');

// ============================================================================
// CONFIGURAÇÕES E CONSTANTES
// ============================================================================

export const logger = pino({ level: process.env.LOG_LEVEL || 'debug' });

const RECONNECT_INTERVAL = Number(process.env.RECONNECT_INTERVAL || 0);
const MAX_RECONNECT_RETRIES = Number(process.env.MAX_RECONNECT_RETRIES || 5);
const SSE_MAX_QR_GENERATION = Number(process.env.SSE_MAX_QR_GENERATION || 5);
const SESSION_CONFIG_ID = 'session-config';

// ============================================================================
// TIPOS
// ============================================================================

type Session = WASocket & {
  destroy: () => Promise<void>;
  store: Store;
};

type CreateSessionOptions = {
  sessionId: string;
  res?: Response;
  SSE?: boolean;
  readIncomingMessages?: boolean;
  socketConfig?: SocketConfig;
};

// ============================================================================
// ESTADO GLOBAL
// ============================================================================

const sessions = new Map<string, Session>();
const retries = new Map<string, number>();
const SSEQRGenerations = new Map<string, number>();
const dataSource = AppDataSource;

// ============================================================================
// INICIALIZAÇÃO
// ============================================================================

export async function init() {
  initStore({ dataSource, logger });
  await restoreExistingSessions();
}

/**
 * Restaura todas as sessões salvas no banco de dados
 *
 * Passos:
 * 1. Busca todas as configurações de sessão salvas (prefixadas com 'session-config')
 * 2. Para cada configuração encontrada:
 *    - Faz parse do JSON armazenado
 *    - Extrai as opções (readIncomingMessages e socketConfig)
 *    - Recria a sessão do WhatsApp com essas configurações
 *
 * Isso permite que as sessões persistam mesmo após reinicialização do servidor
 */
async function restoreExistingSessions() {
  const sessionRepository = getSessionRepository();
  const sessionConfigs = await sessionRepository
    .createQueryBuilder('session')
    .select(['session.sessionId', 'session.data'])
    .where('session.id LIKE :prefix', { prefix: `${SESSION_CONFIG_ID}%` })
    .getMany();

  for (const { sessionId, data } of sessionConfigs) {
    const { readIncomingMessages, ...socketConfig } = JSON.parse(data);
    await createSession({ sessionId, readIncomingMessages, socketConfig });
  }
}

// ============================================================================
// GERENCIAMENTO DE SESSÕES
// ============================================================================

/**
 * Cria uma nova sessão do WhatsApp
 *
 * Fluxo completo:
 * 1. Cria o socket de conexão com o WhatsApp usando as credenciais salvas
 * 2. Inicializa o store para gerenciar eventos da sessão
 * 3. Cria a função destroy para limpar a sessão quando necessário
 * 4. Armazena a sessão no Map global para acesso posterior
 * 5. Configura todos os event handlers (connection.update, messages.upsert, etc)
 * 6. Salva a configuração no banco de dados para persistência
 *
 * @param options - Configurações da sessão incluindo ID, resposta HTTP, modo SSE, etc
 */
export async function createSession(options: CreateSessionOptions) {
  const { sessionId, res, SSE = false, readIncomingMessages = false, socketConfig } = options;

  let connectionState: Partial<ConnectionState> = { connection: 'close' };

  const socket = await createWhatsAppSocket(sessionId, socketConfig);
  const store = new Store(sessionId, socket.ev);
  const destroy = createDestroyFunction(sessionId, socket);

  sessions.set(sessionId, { ...socket, destroy, store });

  setupSocketEventHandlers({
    socket,
    sessionId,
    connectionState,
    options,
    destroy,
  });

  await saveSessionConfig(sessionId, readIncomingMessages, socketConfig);
}

export function getSession(sessionId: string) {
  return sessions.get(sessionId);
}

export function sessionExists(sessionId: string) {
  return sessions.has(sessionId);
}

export async function deleteSession(sessionId: string) {
  const session = sessions.get(sessionId);
  if (session) {
    await session.destroy();
  }
}

export function listSessions() {
  return Array.from(sessions.entries()).map(([id, session]) => ({
    id,
    status: getSessionStatus(session),
  }));
}

export function getSessionStatus(session: Session) {
  const states = ['CONNECTING', 'CONNECTED', 'DISCONNECTING', 'DISCONNECTED'];
  const wsState = (session.ws as WebSocket).readyState;
  const status = states[wsState];
  return session.user ? 'AUTHENTICATED' : status;
}

// ============================================================================
// CRIAÇÃO E CONFIGURAÇÃO DO SOCKET
// ============================================================================

/**
 * Cria e configura o socket de conexão com o WhatsApp
 *
 * Processo:
 * 1. Carrega as credenciais e chaves da sessão do banco de dados (useSession)
 * 2. Cria o socket do WhatsApp com:
 *    - Browser fingerprint (Ubuntu Chrome) para identificação
 *    - Sistema de autenticação usando credenciais e chaves criptografadas
 *    - Logger para debug
 *    - Filtro para ignorar JIDs de broadcast
 *    - Função para recuperar mensagens do banco quando necessário
 * 3. Configura o listener para atualização de credenciais (salva automaticamente)
 *
 * @returns Socket configurado e pronto para uso
 */
async function createWhatsAppSocket(sessionId: string, socketConfig?: SocketConfig) {
  const { state, saveCreds } = await useSession(sessionId);

  const socket = makeWASocket({
    browser: Browsers.ubuntu('Chrome'),
    generateHighQualityLinkPreview: true,
    ...socketConfig,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    logger,
    shouldIgnoreJid: (jid) => isJidBroadcast(jid),
    getMessage: (key) => getMessageFromDatabase(sessionId, key),
  });

  socket.ev.on('creds.update', saveCreds);

  return socket;
}

async function getMessageFromDatabase(sessionId: string, key: proto.IMessageKey) {
  const messageRepository = getMessageRepository();
  const data = await messageRepository.findOne({
    where: {
      remoteJid: key.remoteJid!,
      id: key.id!,
      sessionId,
    },
  });
  return (data?.message || undefined) as proto.IMessage | undefined;
}

// ============================================================================
// EVENT HANDLERS
// ============================================================================

function setupSocketEventHandlers(params: {
  socket: WASocket;
  sessionId: string;
  connectionState: Partial<ConnectionState>;
  options: CreateSessionOptions;
  destroy: () => Promise<void>;
}) {
  const { socket, sessionId, connectionState, options, destroy } = params;
  const { res, SSE, readIncomingMessages } = options;

  socket.ev.on('connection.update', async (update) => {
    Object.assign(connectionState, update);

    await handleConnectionUpdate({
      connectionState,
      sessionId,
      res,
      SSE: SSE || false,
      destroy,
      options,
    });
  });

  if (readIncomingMessages) {
    socket.ev.on('messages.upsert', (m) => handleIncomingMessage(socket, m));
  }
}

/**
 * Gerencia as atualizações de estado da conexão do WhatsApp
 *
 * Lógica de decisão:
 * 1. Atualiza o estado da conexão com os novos dados
 * 2. Loga o status atual no console (conectando, aberto, fechado)
 * 3. Se conexão for 'open' (conectada com sucesso):
 *    - Limpa contadores de retry e gerações de QR
 *    - Finaliza o processo
 * 4. Se conexão for 'close' (fechada):
 *    - Analisa o motivo da desconexão
 *    - Decide se deve reconectar ou destruir a sessão
 * 5. Se houver QR code disponível:
 *    - Mostra no console
 *    - Envia via HTTP (normal ou SSE)
 */
async function handleConnectionUpdate(params: {
  connectionState: Partial<ConnectionState>;
  sessionId: string;
  res?: Response;
  SSE: boolean;
  destroy: () => Promise<void>;
  options: CreateSessionOptions;
}) {
  const { connectionState, sessionId, res, SSE, destroy, options } = params;
  const { connection, qr } = connectionState;

  logConnectionStatus(connection, qr);

  if (connection === 'open') {
    handleSuccessfulConnection(sessionId);
    return;
  }

  if (connection === 'close') {
    await handleConnectionClose(connectionState, sessionId, res, SSE, destroy, options);
    return;
  }

  if (qr) {
    await handleQRCode(qr, sessionId, res, SSE, destroy);
  }
}

function handleSuccessfulConnection(sessionId: string) {
  retries.delete(sessionId);
  SSEQRGenerations.delete(sessionId);
}

/**
 * Decide o que fazer quando a conexão é fechada
 *
 * Árvore de decisão:
 * 1. Identifica o código de desconexão (logout, restart required, etc)
 * 2. Verifica se deve tentar reconectar:
 *    a) Se for logout explícito → Destruir sessão
 *    b) Se excedeu máximo de tentativas → Destruir sessão
 *    c) Se for restart required → Reconectar imediatamente
 *    d) Caso contrário → Reconectar após intervalo configurado
 * 3. Se destruir: envia erro HTTP e limpa tudo do banco
 * 4. Se reconectar: agenda nova tentativa de conexão
 */
async function handleConnectionClose(
  connectionState: Partial<ConnectionState>,
  sessionId: string,
  res: Response | undefined,
  SSE: boolean,
  destroy: () => Promise<void>,
  options: CreateSessionOptions
) {
  const disconnectCode = (connectionState.lastDisconnect?.error as Boom)?.output?.statusCode;
  const isLoggedOut = disconnectCode === DisconnectReason.loggedOut;
  const shouldNotReconnect = !canReconnect(sessionId);
  const needsRestart = disconnectCode === DisconnectReason.restartRequired;

  if (isLoggedOut || shouldNotReconnect) {
    handleFinalDisconnect(res, SSE, destroy, shouldNotReconnect);
    return;
  }

  scheduleReconnection(sessionId, options, needsRestart);
}

function handleFinalDisconnect(
  res: Response | undefined,
  SSE: boolean,
  destroy: () => Promise<void>,
  shouldLogout: boolean
) {
  if (res && !res.headersSent) {
    if (!SSE) {
      res.status(500).json({ error: 'Unable to create session' });
    }
    res.end();
  }
  destroy();
}

function scheduleReconnection(
  sessionId: string,
  options: CreateSessionOptions,
  immediate: boolean
) {
  if (!immediate) {
    logger.info({ attempts: retries.get(sessionId) ?? 1, sessionId }, 'Reconnecting...');
  }
  setTimeout(() => createSession(options), immediate ? 0 : RECONNECT_INTERVAL);
}

// ============================================================================
// GERENCIAMENTO DE QR CODE
// ============================================================================

/**
 * Processa e distribui o QR code conforme o modo de operação
 *
 * Fluxo:
 * 1. Sempre mostra o QR code no console do servidor (para debug)
 * 2. Se modo SSE (Server-Sent Events):
 *    - Verifica se não excedeu limite de gerações
 *    - Envia como stream de eventos
 * 3. Se modo normal (requisição HTTP única):
 *    - Gera data URL do QR
 *    - Retorna na resposta JSON
 *
 * Importante: Em ambos os casos, se algo falhar, a sessão é destruída
 */
async function handleQRCode(
  qr: string,
  sessionId: string,
  res: Response | undefined,
  SSE: boolean,
  destroy: () => Promise<void>
) {
  displayQRCodeInConsole(qr);

  if (SSE) {
    await handleSSEQRCode(qr, sessionId, res, destroy);
  } else {
    await handleNormalQRCode(qr, res, destroy);
  }
}

function displayQRCodeInConsole(qr: string) {
  console.log('\n📡 QR Code recebido! Escaneie com seu WhatsApp:');

  const qrcode = require('qrcode-terminal');
  qrcode.generate(qr, { small: true }, (qrcodeStr: string) => {
    console.log(qrcodeStr);
  });
}

async function handleNormalQRCode(
  qr: string,
  res: Response | undefined,
  destroy: () => Promise<void>
) {
  if (!res || res.headersSent) {
    await destroy();
    return;
  }

  try {
    const qrDataURL = await toDataURL(qr);
    res.status(200).json({ qr: qrDataURL });
  } catch (error) {
    logger.error(error, 'An error occured during QR generation');
    res.status(500).json({ error: 'Unable to generate QR' });
  }
}

/**
 * Gerencia QR code em modo Server-Sent Events (conexão streaming)
 *
 * Proteções implementadas:
 * 1. Limita número máximo de gerações de QR (SSE_MAX_QR_GENERATION)
 *    - Previne loops infinitos de geração
 * 2. Verifica se a resposta HTTP ainda está aberta
 *    - Cliente pode ter desconectado
 * 3. Se qualquer limite for atingido ou erro ocorrer:
 *    - Fecha a conexão SSE
 *    - Destrói a sessão para liberar recursos
 * 4. Caso contrário:
 *    - Converte QR para data URL
 *    - Incrementa contador de gerações
 *    - Envia evento SSE com o QR
 */
async function handleSSEQRCode(
  qr: string,
  sessionId: string,
  res: Response | undefined,
  destroy: () => Promise<void>
) {
  const currentGenerations = SSEQRGenerations.get(sessionId) ?? 0;
  const maxGenerationsReached = currentGenerations >= SSE_MAX_QR_GENERATION;

  if (!res || res.writableEnded || maxGenerationsReached) {
    if (res && !res.writableEnded) {
      res.end();
    }
    await destroy();
    return;
  }

  try {
    const qrDataURL = await toDataURL(qr);
    SSEQRGenerations.set(sessionId, currentGenerations + 1);
    res.write(`data: ${JSON.stringify({ qr: qrDataURL })}\n\n`);
  } catch (error) {
    logger.error(error, 'An error occured during QR generation');
    await destroy();
  }
}

// ============================================================================
// MENSAGENS
// ============================================================================

async function handleIncomingMessage(socket: WASocket, m: any) {
  const message = m.messages[0];

  if (shouldIgnoreMessage(message, m.type)) {
    return;
  }

  await delay(1000);
  await socket.readMessages([message.key]);
}

function shouldIgnoreMessage(message: any, type: string): boolean {
  return message.key.fromMe || type !== 'notify';
}

// ============================================================================
// RECONEXÃO
// ============================================================================

/**
 * Controla tentativas de reconexão com sistema de limite
 *
 * Estratégia:
 * 1. Mantém contador de tentativas por sessão no Map 'retries'
 * 2. A cada tentativa, incrementa o contador
 * 3. Se contador < MAX_RECONNECT_RETRIES: permite reconexão
 * 4. Se contador >= MAX_RECONNECT_RETRIES: bloqueia reconexão
 *
 * Isso previne reconexões infinitas em caso de problemas persistentes
 * (ex: credenciais inválidas, problemas de rede permanentes)
 *
 * @returns true se pode reconectar, false se excedeu limite
 */
function canReconnect(sessionId: string): boolean {
  const attempts = retries.get(sessionId) ?? 0;

  if (attempts < MAX_RECONNECT_RETRIES) {
    retries.set(sessionId, attempts + 1);
    return true;
  }

  return false;
}

// ============================================================================
// PERSISTÊNCIA
// ============================================================================

async function saveSessionConfig(
  sessionId: string,
  readIncomingMessages: boolean | undefined,
  socketConfig: SocketConfig | undefined
) {
  const configID = `${SESSION_CONFIG_ID}-${sessionId}`;
  const sessionRepository = getSessionRepository();

  const existingSession = await sessionRepository.findOne({
    where: { sessionId, id: configID },
  });

  if (existingSession) {
    return; // Já existe, não precisa atualizar
  }

  const newSession = sessionRepository.create({
    id: configID,
    sessionId,
    data: JSON.stringify({ readIncomingMessages, ...socketConfig }),
  });

  await sessionRepository.save(newSession);
}

/**
 * Cria a função de destruição da sessão com cleanup completo
 *
 * Responsabilidades:
 * 1. Faz logout do WhatsApp (se solicitado)
 * 2. Remove TODOS os dados relacionados à sessão do banco:
 *    - Chats
 *    - Contatos
 *    - Mensagens
 *    - Configurações da sessão
 * 3. Remove a sessão do Map em memória
 *
 * Importante: Usa Promise.all para executar todas as deleções em paralelo,
 * melhorando performance. Se alguma operação falhar, loga o erro mas
 * garante que a sessão seja removida da memória no finally.
 *
 * @param logout - Se true, faz logout do WhatsApp antes de limpar
 */
function createDestroyFunction(sessionId: string, socket: WASocket) {
  return async (logout = true) => {
    try {
      await Promise.all([
        logout && socket.logout(),
        getChatRepository().delete({ sessionId }),
        getContactRepository().delete({ sessionId }),
        getMessageRepository().delete({ sessionId }),
        getSessionRepository().delete({ sessionId }),
      ]);
    } catch (error) {
      logger.error(error, 'An error occured during session destroy');
    } finally {
      sessions.delete(sessionId);
    }
  };
}

// ============================================================================
// VALIDAÇÃO
// ============================================================================

export async function jidExists(
  session: Session,
  jid: string,
  type: 'group' | 'number' = 'number'
) {
  try {
    if (type === 'number') {
      return await checkNumberExists(session, jid);
    }
    return await checkGroupExists(session, jid);
  } catch (error) {
    return Promise.reject(error);
  }
}

async function checkNumberExists(session: Session, jid: string): Promise<boolean> {
  const [result] = await session.onWhatsApp(jid);
  return !!result?.exists;
}

async function checkGroupExists(session: Session, jid: string): Promise<boolean> {
  const groupMeta = await session.groupMetadata(jid);
  return !!groupMeta.id;
}

// ============================================================================
// LOGGING
// ============================================================================

function logConnectionStatus(connection: string | undefined, qr: string | undefined) {
  if (qr) return; // O QR já tem seu próprio log

  if (connection === 'connecting') {
    console.log('🔄 Conectando...');
  } else if (connection === 'open') {
    console.log('✅ Conectado com sucesso!');
  } else if (connection === 'close') {
    console.log('❌ Conexão fechada');
  }
}
