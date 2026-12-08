export type UserStatus = 'active' | 'disabled';

export interface UserFormValues {
  email: string;
  password: string;
  nickname: string;
  avatar: string;
  status: UserStatus;
  roleIds: number[];
}
