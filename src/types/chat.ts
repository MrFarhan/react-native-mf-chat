/**
 * Chat author identity.
 */
export interface MfUser {
  id: string;
  name?: string;
  avatarUrl?: string;
}

/**
 * Minimal, extensible message entity.
 * Keep flat for perf and easy serialization.
 */
export interface MfMessage {
  id: string;
  text?: string;
  createdAt: number; // epoch ms
  user: MfUser;
  status?: 'sending' | 'sent' | 'failed' | 'read';
}
