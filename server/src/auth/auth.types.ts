export const USER_ROLES = ['administrator', 'elder', 'deacon', 'ministry_leader', 'member'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type AuthenticatedUser = {
  id: string;
  email: string;
  role: UserRole;
  name: string;
  mustChangePassword: boolean;
  sessionId: string;
};