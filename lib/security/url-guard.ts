import dns from 'dns/promises';
import net from 'net';
import { ApiError } from '@/lib/api/http';

const BLOCKED_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata',
  'instance-data',
  '169.254.169.254',
]);

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0', 'host.docker.internal']);

export function isPrivateIp(ip: string): boolean {
  const normalized = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(normalized)) {
    const [a, b] = normalized.split('.').map(Number);
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80')) return true;
    if (normalized.startsWith('::ffff:')) return isPrivateIp(normalized.slice(7));
    return false;
  }
  return false;
}

export interface SafeUrlOptions {
  /** 仅当用户显式开启"允许本地示例地址"时，才允许 localhost；云元数据地址永远禁止 */
  allowLocal?: boolean;
}

/** 同步校验 URL 协议与明显的内网/元数据主机，不发起任何网络请求 */
export function validateTargetUrl(rawUrl: string, options: SafeUrlOptions = {}): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ApiError(400, 'TARGET_INVALID', '测试目标不是合法的 URL');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new ApiError(400, 'TARGET_PROTOCOL_BLOCKED', '仅允许 HTTP/HTTPS 测试目标');
  }
  if (url.username || url.password) {
    throw new ApiError(400, 'TARGET_INVALID', '测试目标不允许包含用户名或密码');
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(host)) {
    throw new ApiError(400, 'TARGET_BLOCKED', '禁止访问云元数据或内部管理地址');
  }
  if (LOCAL_HOSTNAMES.has(host) || host.endsWith('.local') || isPrivateIp(host)) {
    if (!options.allowLocal) {
      throw new ApiError(
        400,
        'TARGET_BLOCKED',
        '默认阻止本地与内网地址。如为本地示例，请在应用配置中显式开启“允许本地示例地址”',
      );
    }
    if (BLOCKED_HOSTNAMES.has(host)) {
      throw new ApiError(400, 'TARGET_BLOCKED', '禁止访问云元数据或内部管理地址');
    }
  }
  return url;
}

/**
 * 在发起真实请求前解析 DNS，防止域名指向内网造成 SSRF。
 * allowLocal 为 true 时（用户显式授权本地示例）跳过私网判定。
 */
export async function assertSafeResolvedTarget(rawUrl: string, options: SafeUrlOptions = {}): Promise<URL> {
  const url = validateTargetUrl(rawUrl, options);
  if (options.allowLocal) return url;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new ApiError(400, 'TARGET_BLOCKED', '禁止访问内网 IP 地址');
    return url;
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (records.some((record) => isPrivateIp(record.address))) {
      throw new ApiError(400, 'TARGET_BLOCKED', '目标域名解析到内网地址，已阻止访问');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'TARGET_UNRESOLVABLE', `无法解析目标域名：${host}`);
  }
  return url;
}

export function resolveEndpoint(baseUrl: string, endpoint: string): string {
  if (/^https?:\/\//i.test(endpoint)) return endpoint;
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleaned = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  return new URL(cleaned, base).toString();
}
