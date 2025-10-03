import { Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('contacts')
@Unique('unique_id_per_session_id_contact', ['sessionId', 'id'])
export class Contact {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  pkId!: number;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  sessionId!: string;

  @Column({ type: 'varchar', length: 255 })
  id!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  name?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  notify?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  verifiedName?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  imgUrl?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  status?: string;
}
