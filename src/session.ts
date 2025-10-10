import type { AuthenticationCreds, SignalDataTypeMap } from 'baileys';
import { BufferJSON, initAuthCreds, proto } from 'baileys';
import { getSessionRepository, useLogger } from './shared';

/**
 * Corrige o ID removendo caracteres especiais incompatíveis com o banco de dados
 *
 * Substitui caracteres que podem causar problemas:
 * - "/" → "__" (barra para underscore duplo)
 * - ":" → "-" (dois pontos para hífen)
 *
 * @example
 * fixId("user/123:456") → "user__123-456"
 * fixId("app-state-sync-key/AAAAAA") → "app-state-sync-key__AAAAAA"
 */
const fixId = (id: string) => id.replace(/\//g, '__').replace(/:/g, '-');

/**
 * Gerencia o armazenamento persistente de uma sessão do WhatsApp
 *
 * Esta função cria um sistema de autenticação e armazenamento para o Baileys,
 * salvando credenciais e chaves criptográficas no banco de dados TypeORM.
 *
 * Fluxo de funcionamento:
 * 1. Cria funções para ler/escrever/deletar dados da sessão
 * 2. Carrega ou inicializa as credenciais de autenticação
 * 3. Retorna um objeto compatível com o Baileys para gerenciar o estado
 *
 * @param sessionId - Identificador único da sessão (ex: "user_12345")
 * @returns Objeto com estado da sessão e função para salvar credenciais
 *
 * @example
 * const session = await useSession("whatsapp_bot_001");
 * // session.state contém as credenciais e chaves
 * // session.saveCreds() salva as credenciais atualizadas
 */
export async function useSession(sessionId: string) {
  // Obtém o repositório do banco de dados para gerenciar sessões
  const sessionRepository = getSessionRepository();
  // Obtém o logger para registrar erros e informações
  const logger = useLogger();

  /**
   * Escreve dados da sessão no banco de dados
   *
   * Processo:
   * 1. Serializa os dados para JSON (com suporte a Buffer via BufferJSON)
   * 2. Corrige o ID para formato seguro
   * 3. Busca se já existe um registro com esse ID
   * 4. Se existe: atualiza | Se não existe: cria novo registro
   *
   * @param data - Dados a serem salvos (credenciais, chaves, etc)
   * @param id - Identificador do dado (ex: "creds", "pre-key-1", "sender-key-123")
   *
   * @example
   * await write({ publicKey: "...", privateKey: "..." }, "creds")
   * await write(keyData, "pre-key-5")
   */
  const write = async (data: any, id: string) => {
    try {
      // Converte o objeto para string JSON, tratando Buffers corretamente
      data = JSON.stringify(data, BufferJSON.replacer);
      // Remove caracteres especiais do ID
      id = fixId(id);

      // Busca se já existe um registro com este ID e sessionId
      const sessionData = await sessionRepository.findOne({
        where: { id, sessionId },
      });

      // Se encontrou, atualiza o registro existente
      if (sessionData) {
        await sessionRepository.update({ id, sessionId }, { data });
      }
      // Se não encontrou, cria um novo registro
      else {
        await sessionRepository.save({
          data,
          id,
          sessionId,
        });
      }
    } catch (e) {
      // Registra erro caso algo dê errado
      logger.error(e, 'An error occured during session write');
    }
  };

  /**
   * Lê dados da sessão do banco de dados
   *
   * Processo:
   * 1. Busca o registro no banco pelo ID corrigido
   * 2. Se não encontrar, retorna null
   * 3. Se encontrar, deserializa o JSON (reconstruindo Buffers)
   *
   * @param id - Identificador do dado a ser lido
   * @returns Dados deserializados ou null se não encontrado
   *
   * @example
   * const creds = await read("creds") // Retorna as credenciais
   * const preKey = await read("pre-key-1") // Retorna uma chave específica
   */
  const read = async (id: string) => {
    try {
      // Busca o registro no banco
      const sessionData = await sessionRepository.findOne({
        where: { id: fixId(id), sessionId },
      });

      // Se não encontrou, loga e retorna null
      if (!sessionData) {
        logger.info({ id }, 'Trying to read non existent session data');
        return null;
      }

      // Converte a string JSON de volta para objeto, reconstruindo Buffers
      return JSON.parse(sessionData.data, BufferJSON.reviver);
    } catch (e) {
      // Registra erro caso algo dê errado
      logger.error(e, 'An error occured during session read');
      return null;
    }
  };

  /**
   * Deleta dados da sessão do banco de dados
   *
   * @param id - Identificador do dado a ser deletado
   *
   * @example
   * await del("pre-key-1") // Remove uma chave específica
   */
  const del = async (id: string) => {
    try {
      // Remove o registro do banco
      await sessionRepository.delete({
        id: fixId(id),
        sessionId,
      });
    } catch (e) {
      // Registra erro caso algo dê errado
      logger.error(e, 'An error occured during session delete');
    }
  };

  /**
   * Carrega ou inicializa as credenciais de autenticação
   *
   * Se existir credenciais salvas, carrega do banco.
   * Caso contrário, cria novas credenciais iniciais.
   *
   * @example
   * // Primeira execução: cria novas credenciais
   * // Execuções seguintes: carrega do banco
   */
  const creds: AuthenticationCreds = (await read('creds')) || initAuthCreds();

  // Retorna o objeto de sessão compatível com Baileys
  return {
    state: {
      // Credenciais de autenticação
      creds,
      keys: {
        /**
         * Busca múltiplas chaves do banco de dados
         *
         * Usado pelo Baileys para carregar chaves criptográficas (pre-keys,
         * sender-keys, app-state-sync-keys, etc)
         *
         * Processo:
         * 1. Para cada ID solicitado, busca no banco
         * 2. Se for chave de sincronização de estado, converte para protobuf
         * 3. Retorna um objeto mapeando IDs → valores
         *
         * @param type - Tipo de chave (ex: "pre-key", "sender-key")
         * @param ids - Lista de IDs a buscar
         * @returns Objeto com as chaves encontradas
         *
         * @example
         * await get("pre-key", ["1", "2", "3"])
         * // Retorna: { "1": keyData1, "2": keyData2, "3": keyData3 }
         */
        get: async <T extends keyof SignalDataTypeMap>(
          type: T,
          ids: string[]
        ): Promise<{ [id: string]: SignalDataTypeMap[T] }> => {
          // Objeto para armazenar os resultados
          const data: { [id: string]: SignalDataTypeMap[T] } = {};

          // Busca todas as chaves em paralelo
          await Promise.all(
            ids.map(async (id) => {
              // Lê a chave do banco (formato: "tipo-id")
              let value = await read(`${type}-${id}`);

              // Se for chave de sincronização de estado do app, converte para protobuf
              if (type === 'app-state-sync-key' && value) {
                value = proto.Message.AppStateSyncKeyData.create(value);
              }

              // Se encontrou valor, adiciona ao objeto de resultado
              if (value) {
                data[id] = value;
              }
            })
          );

          return data;
        },

        /**
         * Salva ou deleta múltiplas chaves no banco de dados
         *
         * Usado pelo Baileys para persistir chaves criptográficas.
         *
         * Processo:
         * 1. Itera sobre todas as categorias (tipos de chave)
         * 2. Para cada ID dentro da categoria:
         *    - Se tem valor: salva no banco
         *    - Se valor é null/undefined: deleta do banco
         * 3. Executa todas operações em paralelo
         *
         * @param data - Objeto estruturado: { categoria: { id: valor } }
         *
         * @example
         * await set({
         *   "pre-key": {
         *     "1": keyData1,
         *     "2": null  // Este será deletado
         *   },
         *   "sender-key": {
         *     "user123": senderKeyData
         *   }
         * })
         */
        set: async (data: any) => {
          // Array para coletar todas as operações assíncronas
          const tasks: Promise<void>[] = [];

          // Itera sobre cada categoria (tipo de chave)
          for (const category in data) {
            // Itera sobre cada ID dentro da categoria
            for (const id in data[category]) {
              const value = data[category][id];
              // Cria o ID completo: "categoria-id"
              const sId = `${category}-${id}`;
              // Se tem valor: salva | Se não: deleta
              tasks.push(value ? write(value, sId) : del(sId));
            }
          }

          // Aguarda todas as operações serem concluídas
          await Promise.all(tasks);
        },
      },
    },

    /**
     * Função auxiliar para salvar as credenciais atualizadas
     *
     * O Baileys atualiza o objeto 'creds' durante a conexão,
     * e esta função permite persistir essas mudanças.
     *
     * @example
     * // Após conectar ou reautenticar:
     * await saveCreds()
     */
    saveCreds: () => write(creds, 'creds'),
  };
}
