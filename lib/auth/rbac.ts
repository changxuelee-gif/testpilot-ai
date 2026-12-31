import type { Role } from '@/lib/constants';
import { ROLES } from '@/lib/constants';

export type Permission =
  | 'team.manage'
  | 'team.delete'
  | 'project.create'
  | 'project.delete'
  | 'asset.write'
  | 'asset.delete'
  | 'task.write'
  | 'defect.write'
  | 'comment.write'
  | 'integration.write'
  | 'token.manage'
  | 'audit.read';

const MATRIX: Record<Permission, Role[]> = {
  'team.manage': ['OWNER', 'ADMIN'],
  'team.delete': ['OWNER'],
  'project.create': ['OWNER', 'ADMIN', 'TESTER'],
  'project.delete': ['OWNER'],
  'asset.write': ['OWNER', 'ADMIN', 'TESTER'],
  'asset.delete': ['OWNER', 'ADMIN', 'TESTER'],
  'task.write': ['OWNER', 'ADMIN', 'TESTER'],
  'defect.write': ['OWNER', 'ADMIN', 'TESTER'],
  'comment.write': ['OWNER', 'ADMIN', 'TESTER'],
  'integration.write': ['OWNER', 'ADMIN'],
  'token.manage': ['OWNER', 'ADMIN'],
  'audit.read': ['OWNER', 'ADMIN'],
};

export function normalizeRole(value: string): Role {
  return (ROLES as readonly string[]).includes(value) ? (value as Role) : 'VIEWER';
}

export function hasPermission(role: string, permission: Permission): boolean {
  return MATRIX[permission].includes(normalizeRole(role));
}

export function canManageMembers(role: string): boolean {
  return hasPermission(role, 'team.manage');
}

export function isWriteRole(role: string): boolean {
  return hasPermission(role, 'asset.write');
}
