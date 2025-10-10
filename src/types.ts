import type { BaileysEventMap } from 'baileys';

export type BaileysEventHandler<T extends keyof BaileysEventMap> = (
  args: BaileysEventMap[T]
) => void;

type Transform<T, TransformObject> = T extends Long
  ? number
  : T extends Uint8Array
  ? Buffer
  : T extends null
  ? never
  : T extends object
  ? TransformObject extends true
    ? object
    : T
  : T;

/** Transform unsupported types into supported Prisma types */
export type MakeTransformed<
  T extends Record<string, any>,
  TransformObject extends boolean = true
> = {
  [K in keyof T]: Transform<T[K], TransformObject>;
};

type Serialize<T> = T extends Buffer
  ? {
      type: 'Buffer';
      data: number[];
    }
  : T extends bigint
  ? string
  : T extends null
  ? never
  : T;

export type MakeSerialized<T extends Record<string, any>> = {
  [K in keyof T]: Serialize<T[K]>;
};
