import type { AuthenticationCreds, SignalDataTypeMap } from 'baileys';
import { BufferJSON, initAuthCreds, proto } from 'baileys';
import { getSessionRepository, useLogger } from './shared';

const fixId = (id: string) => id.replace(/\//g, '__').replace(/:/g, '-');

export async function useSession(sessionId: string) {
  const sessionRepository = getSessionRepository();
  const logger = useLogger();

  const write = async (data: any, id: string) => {
    try {
      data = JSON.stringify(data, BufferJSON.replacer);
      id = fixId(id);

      const sessionData = await sessionRepository.findOne({
        where: { id, sessionId },
      });

      if (sessionData) {
        await sessionRepository.update({ id, sessionId }, { data });
      } else {
        await sessionRepository.save({
          data,
          id,
          sessionId,
        });
      }
    } catch (e) {
      logger.error(e, 'An error occured during session write');
    }
  };

  const read = async (id: string) => {
    try {
      const sessionData = await sessionRepository.findOne({
        where: { id: fixId(id), sessionId },
      });

      if (!sessionData) {
        logger.info({ id }, 'Trying to read non existent session data');
        return null;
      }

      return JSON.parse(sessionData.data, BufferJSON.reviver);
    } catch (e) {
      logger.error(e, 'An error occured during session read');
      return null;
    }
  };

  const del = async (id: string) => {
    try {
      await sessionRepository.delete({
        id: fixId(id),
        sessionId,
      });
    } catch (e) {
      logger.error(e, 'An error occured during session delete');
    }
  };

  const creds: AuthenticationCreds = (await read('creds')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async <T extends keyof SignalDataTypeMap>(
          type: T,
          ids: string[]
        ): Promise<{ [id: string]: SignalDataTypeMap[T] }> => {
          const data: { [id: string]: SignalDataTypeMap[T] } = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await read(`${type}-${id}`);
              if (type === 'app-state-sync-key' && value) {
                value = proto.Message.AppStateSyncKeyData.create(value);
              }
              if (value) {
                data[id] = value;
              }
            })
          );
          return data;
        },
        set: async (data: any) => {
          const tasks: Promise<void>[] = [];
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id];
              const sId = `${category}-${id}`;
              tasks.push(value ? write(value, sId) : del(sId));
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: () => write(creds, 'creds'),
  };
}
