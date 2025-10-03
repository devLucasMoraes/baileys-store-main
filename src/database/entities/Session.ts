import { Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('sessions')
@Unique('unique_id_per_session_id_session', ['sessionId', 'id'])
export class Session {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  pkId!: number;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  sessionId!: string;

  @Column({ type: 'varchar', length: 255 })
  id!: string;

  @Column({ type: 'text' })
  data!: string;
}
