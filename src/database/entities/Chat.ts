import { Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('chats')
@Unique('unique_id_per_session_id_chat', ['sessionId', 'id'])
export class Chat {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  pkId!: number;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  sessionId!: string;

  @Column({ type: 'varchar', length: 255 })
  id!: string;

  @Column({ type: 'boolean', nullable: true })
  archived?: boolean;

  @Column({ type: 'bytea', nullable: true })
  contactPrimaryIdentityKey?: Buffer;

  @Column({ type: 'bigint', nullable: true })
  conversationTimestamp?: number;

  @Column({ type: 'bigint', nullable: true })
  createdAt?: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  createdBy?: string;

  @Column({ type: 'json', nullable: true })
  disappearingMode?: any;

  @Column({ type: 'varchar', length: 255, nullable: true })
  displayName?: string;

  @Column({ type: 'boolean', nullable: true })
  endOfHistoryTransfer?: boolean;

  @Column({ type: 'bigint', nullable: true })
  endOfHistoryTransferType?: number;

  @Column({ type: 'bigint', nullable: true })
  ephemeralExpiration?: number;

  @Column({ type: 'bigint', nullable: true })
  ephemeralSettingTimestamp?: number;

  @Column({ type: 'boolean', nullable: true })
  isDefaultSubgroup?: boolean;

  @Column({ type: 'boolean', nullable: true })
  isParentGroup?: boolean;

  @Column({ type: 'bigint', nullable: true })
  lastMsgTimestamp?: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  lidJid?: string;

  @Column({ type: 'boolean', nullable: true })
  markedAsUnread?: boolean;

  @Column({ type: 'bigint', nullable: true })
  mediaVisibility?: number;

  @Column({ type: 'json', nullable: true })
  messages?: any;

  @Column({ type: 'bigint', nullable: true })
  muteEndTime?: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  newJid?: string;

  @Column({ type: 'boolean', nullable: true })
  notSpam?: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  oldJid?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  pHash?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  parentGroupId?: string;

  @Column({ type: 'json', nullable: true })
  participant?: any;

  @Column({ type: 'bigint', nullable: true })
  pinned?: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  pnJid?: string;

  @Column({ type: 'boolean', nullable: true })
  pnhDuplicateLidThread?: boolean;

  @Column({ type: 'boolean', nullable: true })
  readOnly?: boolean;

  @Column({ type: 'boolean', nullable: true })
  shareOwnPn?: boolean;

  @Column({ type: 'boolean', nullable: true })
  support?: boolean;

  @Column({ type: 'boolean', nullable: true })
  suspended?: boolean;

  @Column({ type: 'bytea', nullable: true })
  tcToken?: Buffer;

  @Column({ type: 'bigint', nullable: true })
  tcTokenSenderTimestamp?: number;

  @Column({ type: 'bigint', nullable: true })
  tcTokenTimestamp?: number;

  @Column({ type: 'boolean', nullable: true })
  terminated?: boolean;

  @Column({ type: 'bigint', nullable: true })
  unreadCount?: number;

  @Column({ type: 'bigint', nullable: true })
  unreadMentionCount?: number;

  @Column({ type: 'json', nullable: true })
  wallpaper?: any;

  @Column({ type: 'bigint', nullable: true })
  lastMessageRecvTimestamp?: number;
}
