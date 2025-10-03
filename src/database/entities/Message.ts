import { Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('messages')
@Unique('unique_message_key_per_session_id', ['sessionId', 'remoteJid', 'id'])
export class Message {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  pkId!: number;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  sessionId!: string;

  @Column({ type: 'varchar', length: 255 })
  remoteJid!: string;

  @Column({ type: 'varchar', length: 255 })
  id!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  agentId?: string;

  @Column({ type: 'bigint', nullable: true })
  bizPrivacyStatus?: number;

  @Column({ type: 'boolean', nullable: true })
  broadcast?: boolean;

  @Column({ type: 'boolean', nullable: true })
  clearMedia?: boolean;

  @Column({ type: 'bigint', nullable: true })
  duration?: number;

  @Column({ type: 'bigint', nullable: true })
  ephemeralDuration?: number;

  @Column({ type: 'boolean', nullable: true })
  ephemeralOffToOn?: boolean;

  @Column({ type: 'boolean', nullable: true })
  ephemeralOutOfSync?: boolean;

  @Column({ type: 'bigint', nullable: true })
  ephemeralStartTimestamp?: number;

  @Column({ type: 'json', nullable: true })
  finalLiveLocation?: any;

  @Column({ type: 'bytea', nullable: true })
  futureproofData?: Buffer;

  @Column({ type: 'boolean', nullable: true })
  ignore?: boolean;

  @Column({ type: 'json', nullable: true })
  keepInChat?: any;

  @Column({ type: 'json' })
  key: any;

  @Column({ type: 'json', nullable: true })
  labels?: any;

  @Column({ type: 'bytea', nullable: true })
  mediaCiphertextSha256?: Buffer;

  @Column({ type: 'json', nullable: true })
  mediaData?: any;

  @Column({ type: 'json', nullable: true })
  message?: any;

  @Column({ type: 'bigint', nullable: true })
  messageC2STimestamp?: number;

  @Column({ type: 'bytea', nullable: true })
  messageSecret?: Buffer;

  @Column({ type: 'json', nullable: true })
  messageStubParameters?: any;

  @Column({ type: 'bigint', nullable: true })
  messageStubType?: number;

  @Column({ type: 'bigint', nullable: true })
  messageTimestamp?: number;

  @Column({ type: 'boolean', nullable: true })
  multicast?: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  originalSelfAuthorUserJidString?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  participant?: string;

  @Column({ type: 'json', nullable: true })
  paymentInfo?: any;

  @Column({ type: 'json', nullable: true })
  photoChange?: any;

  @Column({ type: 'json', nullable: true })
  pollAdditionalMetadata?: any;

  @Column({ type: 'json', nullable: true })
  pollUpdates?: any;

  @Column({ type: 'varchar', length: 255, nullable: true })
  pushName?: string;

  @Column({ type: 'json', nullable: true })
  quotedPaymentInfo?: any;

  @Column({ type: 'json', nullable: true })
  quotedStickerData?: any;

  @Column({ type: 'json', nullable: true })
  reactions?: any;

  @Column({ type: 'bigint', nullable: true })
  revokeMessageTimestamp?: number;

  @Column({ type: 'boolean', nullable: true })
  starred?: boolean;

  @Column({ type: 'bigint', nullable: true })
  status?: number;

  @Column({type: 'boolean',nullable: true })
  statusAlreadyViewed?: boolean;

  @Column({ type: 'json', nullable: true })
  statusPsa?: any;

  @Column({type: 'boolean', nullable: true })
  urlNumber?: boolean;

  @Column({ type: 'boolean', nullable: true })
  urlText?: boolean;

  @Column({ type: 'json', nullable: true })
  userReceipt?: any;

  @Column({ type: 'varchar', length: 255, nullable: true })
  verifiedBizName?: string;
}
