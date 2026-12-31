import { describe, expect, it } from 'vitest';
import { validateTargetUrl } from '@/lib/security/url-guard';
import { decryptJson, encryptJson, maskSecret, signWebhookPayload, timingSafeEqualString } from '@/lib/security/crypto';
import { sanitizeIntegrationConfig } from '@/lib/integrations/config';

describe('测试目标 URL 安全策略', () => {
  it('仅允许 HTTP/HTTPS 协议', () => {
    expect(() => validateTargetUrl('file:///etc/passwd')).toThrow();
    expect(() => validateTargetUrl('ftp://example.com/file')).toThrow();
    expect(() => validateTargetUrl('javascript:alert(1)')).toThrow();
    expect(() => validateTargetUrl('not-a-url')).toThrow();
  });

  it('默认阻止 localhost 与内网地址', () => {
    expect(() => validateTargetUrl('http://localhost:3000')).toThrow();
    expect(() => validateTargetUrl('http://127.0.0.1:8080/api')).toThrow();
    expect(() => validateTargetUrl('http://192.168.1.20/admin')).toThrow();
    expect(() => validateTargetUrl('http://10.0.0.5/')).toThrow();
    expect(() => validateTargetUrl('http://172.16.0.1/')).toThrow();
  });

  it('显式允许本地示例时可访问 localhost，但仍禁止云元数据地址', () => {
    const local = validateTargetUrl('http://localhost:3000/demo', { allowLocal: true });
    expect(local.toString()).toBe('http://localhost:3000/demo');
    expect(() => validateTargetUrl('http://169.254.169.254/latest/meta-data/', { allowLocal: true })).toThrow();
    expect(() => validateTargetUrl('http://metadata.google.internal/computeMetadata/v1/', { allowLocal: true })).toThrow();
  });

  it('允许公网 HTTPS 地址并规范化', () => {
    const url = validateTargetUrl('https://example.com/path?x=1');
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('example.com');
  });
});

describe('集成凭据加密与脱敏', () => {
  it('AES-256-GCM 加解密可还原 JSON，错误上下文或篡改返回空对象', () => {
    const payload = { url: 'https://example.com/hook', secret: 'super-secret-token' };
    const token = encryptJson(payload, 'integrations');
    expect(token.startsWith('v1.')).toBe(true);
    expect(token).not.toContain('super-secret-token');
    expect(decryptJson(token, 'integrations')).toEqual(payload);
    expect(decryptJson(token, 'other-context')).toEqual({});
    expect(decryptJson(`${token}x`, 'integrations')).toEqual({});
    expect(decryptJson('', 'integrations')).toEqual({});
  });

  it('maskSecret 保留首尾并隐藏中间内容', () => {
    expect(maskSecret('tp_live_demo_mall_7f4a9c2e')).toBe('tp_l••••••9c2e');
    expect(maskSecret('short')).toBe('••••••');
    expect(maskSecret(undefined)).toBe('');
  });

  it('Webhook 签名稳定且常量时间比较正确', () => {
    const signature = signWebhookPayload('{"event":"task.completed"}', 'demo-secret');
    expect(signature).toMatch(/^[a-f0-9]{64}$/);
    expect(timingSafeEqualString(signature, signature)).toBe(true);
    expect(timingSafeEqualString(signature, `${signature.slice(0, -1)}0`)).toBe(false);
  });
});

describe('集成配置白名单与脱敏', () => {
  it('Webhook 配置仅保留白名单字段并校验协议', () => {
    const config = sanitizeIntegrationConfig('WEBHOOK', {
      url: 'https://hooks.example.com/test',
      secret: 'abc123456',
      events: ['task.completed', 'defect.created'],
      syncDefects: true,
      allowLocal: false,
      unknownField: 'should-be-dropped',
      customHeaders: { 'X-Trace': '1', 'bad header': 'x' },
    });
    expect(config.url).toBe('https://hooks.example.com/test');
    expect(config.secret).toBe('abc123456');
    expect(config.events).toEqual(['task.completed', 'defect.created']);
    expect(config.unknownField).toBeUndefined();
    expect(config.customHeaders).toEqual({ 'X-Trace': '1' });
    expect(() => sanitizeIntegrationConfig('WEBHOOK', { url: 'file:///etc/passwd' })).toThrow();
    expect(() => sanitizeIntegrationConfig('WEBHOOK', { url: 'https://example.com', events: ['bad.event'] })).toThrow();
  });

  it('更新时省略 secret 沿用已有凭据，显式传空则清除', () => {
    const existing = { url: 'https://hooks.example.com/test', secret: 'old-secret', events: ['task.failed'] };
    const kept = sanitizeIntegrationConfig('WEBHOOK', { name: 'rename' }, existing);
    expect(kept.secret).toBe('old-secret');
    const cleared = sanitizeIntegrationConfig('WEBHOOK', { secret: '' }, existing);
    expect(cleared.secret).toBeUndefined();
  });

  it('Jira 与 Linear 要求必填凭据', () => {
    expect(() => sanitizeIntegrationConfig('JIRA', { baseUrl: 'https://demo.atlassian.net' })).toThrow();
    const jira = sanitizeIntegrationConfig('JIRA', {
      baseUrl: 'https://demo.atlassian.net/',
      projectKey: 'mall',
      email: 'qa@example.com',
      apiToken: 'jira-token-123456',
    });
    expect(jira.projectKey).toBe('MALL');
    expect(jira.baseUrl).toBe('https://demo.atlassian.net');
    expect(() => sanitizeIntegrationConfig('LINEAR', { apiToken: 'lin_abcdef123456' })).toThrow();
    const linear = sanitizeIntegrationConfig('LINEAR', { apiToken: 'lin_abcdef123456', teamId: 'team-1' });
    expect(linear.teamId).toBe('team-1');
  });
});
