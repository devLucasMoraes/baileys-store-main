import { toNumber } from 'baileys';

import type { MakeSerialized, MakeTransformed } from './types';

/**
 * Transforma propriedades de um objeto em tipos suportados pelo TypeORM
 *
 * Esta função percorre todas as propriedades do objeto e realiza conversões:
 * - Uint8Array → Buffer (formato usado pelo TypeORM para dados binários)
 * - number → conversão via toNumber() do baileys
 * - undefined/null → remove a propriedade (opcional)
 *
 * @param data - Objeto a ser transformado
 * @param removeNullable - Se true, remove propriedades nulas ou indefinidas
 * @returns Objeto transformado com tipos compatíveis com TypeORM
 */
export function transform<T extends Record<string, any>>(
  data: T,
  removeNullable = true
): MakeTransformed<T> {
  // Cria uma cópia rasa do objeto para não modificar o original
  const obj = { ...data } as any;

  // Itera sobre cada propriedade do objeto
  for (const [key, val] of Object.entries(obj)) {
    // Se o valor é um Uint8Array, converte para Buffer
    if (val instanceof Uint8Array) {
      obj[key] = Buffer.from(val);
    }
    // Se o valor é um número, aplica a conversão do baileys
    else if (typeof val === 'number') {
      obj[key] = toNumber(val);
    }
    // Se removeNullable está ativo e o valor é nulo ou indefinido, remove a propriedade
    else if (removeNullable && (typeof val === 'undefined' || val === null)) {
      delete obj[key];
    }
  }

  // Retorna o objeto transformado
  return obj;
}

/**
 * Transforma resultado do TypeORM em tipos serializáveis para JSON
 *
 * Esta função prepara os dados do banco para serem enviados via API/JSON:
 * - Buffer → objeto JSON (com type e data)
 * - bigint/BigInt → string (JSON não suporta bigint nativamente)
 * - undefined/null → remove a propriedade (opcional)
 *
 * @param data - Objeto retornado do TypeORM
 * @param removeNullable - Se true, remove propriedades nulas ou indefinidas
 * @returns Objeto serializado pronto para JSON
 */
export function serialize<T extends Record<string, any>>(
  data: T,
  removeNullable = true
): MakeSerialized<T> {
  // Cria uma cópia rasa do objeto para não modificar o original
  const obj = { ...data } as any;

  // Itera sobre cada propriedade do objeto
  for (const [key, val] of Object.entries(obj)) {
    // Se o valor é um Buffer, converte para formato JSON
    if (val instanceof Buffer) {
      obj[key] = val.toJSON();
    }
    // Se o valor é bigint, converte para string (JSON não aceita bigint)
    else if (typeof val === 'bigint' || val instanceof BigInt) {
      obj[key] = val.toString();
    }
    // Se removeNullable está ativo e o valor é nulo ou indefinido, remove a propriedade
    else if (removeNullable && (typeof val === 'undefined' || val === null)) {
      delete obj[key];
    }
  }

  // Retorna o objeto serializado
  return obj;
}

export function delay(ms: number) {
  // Retorna uma Promise que resolve após 'ms' milissegundos
  return new Promise((resolve) => setTimeout(resolve, ms));
}
