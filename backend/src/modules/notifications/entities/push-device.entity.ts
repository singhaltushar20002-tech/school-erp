import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';
import { User } from '~/modules/users/entities/user.entity';

/**
 * A phone signed in to this school's app, by its Expo push token. A token
 * belongs to whoever registered it last (a shared family phone moves with
 * the sign-in); the app forgets it on sign-out, and Expo's
 * `DeviceNotRegistered` answer removes it too.
 */
@Entity('push_devices')
@Index('uq_push_devices_token', ['orgId', 'token'], { unique: true })
@Index('idx_push_devices_user', ['orgId', 'userId'])
export class PushDevice extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 200 })
  token: string;

  /** `ios` or `android`. */
  @Column({ type: 'varchar', length: 10 })
  platform: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz', default: () => 'now()' })
  lastSeenAt: Date;
}
