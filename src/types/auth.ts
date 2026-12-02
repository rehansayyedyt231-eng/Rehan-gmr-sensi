export type UserRole = 'user' | 'admin';

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  role: UserRole;
  photoURL: string | null;
  createdAt?: string;
}
