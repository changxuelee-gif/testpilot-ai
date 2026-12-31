'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { FileUp, Sparkles } from 'lucide-react';
import { apiFetch, apiSend, errorMessage } from '@/lib/client';
import { PLATFORMS, PLATFORM_LABELS } from '@/lib/constants';
import { formatBytes } from './app-utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

export interface AppFormProject {
  id: string;
  name: string;
  key: string;
}

export interface AppFormInitial {
  id?: string;
  projectId: string;
  name?: string;
  platform?: string;
  baseUrl?: string | null;
  packageUrl?: string | null;
  packageName?: string | null;
  packageSize?: number | null;
  repository?: string | null;
  requirementText?: string | null;
  allowLocal?: boolean;
  openapi?: { title?: string; version?: string; operationCount?: number } | null;
}

export function AppFormDialog({
  open,
  onOpenChange,
  projects,
  initialProjectId,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: AppFormProject[];
  initialProjectId?: string;
  editing?: AppFormInitial | null;
  onSaved: (app: { id: string; name: string; openapi?: { operationCount?: number } | null }) => void;
}) {
  const isEdit = Boolean(editing?.id);
  const [form, setForm] = useState({
    projectId: editing?.projectId || initialProjectId || projects[0]?.id || '',
    name: editing?.name || '',
    platform: editing?.platform || 'WEB',
    baseUrl: editing?.baseUrl || '',
    allowLocal: Boolean(editing?.allowLocal),
    packageUrl: editing?.packageUrl || '',
    packageName: editing?.packageName || '',
    packageSize: editing?.packageSize ? String(editing.packageSize) : '',
    repository: editing?.repository || '',
    requirementText: editing?.requirementText || '',
    openapiUrl: '',
    openapiContent: '',
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openapiSummary, setOpenapiSummary] = useState<string | null>(
    editing?.openapi?.operationCount ? `已解析：${editing.openapi.title || 'OpenAPI'}（v${editing.openapi.version || '1.0'}，${editing.openapi.operationCount} 个操作）` : null,
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm({
      projectId: editing?.projectId || initialProjectId || projects[0]?.id || '',
      name: editing?.name || '',
      platform: editing?.platform || 'WEB',
      baseUrl: editing?.baseUrl || '',
      allowLocal: Boolean(editing?.allowLocal),
      packageUrl: editing?.packageUrl || '',
      packageName: editing?.packageName || '',
      packageSize: editing?.packageSize ? String(editing.packageSize) : '',
      repository: editing?.repository || '',
      requirementText: editing?.requirementText || '',
      openapiUrl: '',
      openapiContent: '',
    });
    setUploadNote(null);
    setOpenapiSummary(
      editing?.openapi?.operationCount ? `已解析：${editing.openapi.title || 'OpenAPI'}（v${editing.openapi.version || '1.0'}，${editing.openapi.operationCount} 个操作）` : null,
    );
  }, [open, editing, initialProjectId, projects]);

  const isApi = form.platform === 'API';
  const needsBaseUrl = form.platform === 'WEB';
  const showPackageFields = form.platform !== 'WEB' && form.platform !== 'API';

  const payload = useMemo(
    () => ({
      ...(isEdit ? {} : { projectId: form.projectId }),
      name: form.name.trim(),
      platform: form.platform,
      baseUrl: form.baseUrl.trim() || null,
      allowLocal: form.allowLocal,
      packageUrl: form.packageUrl.trim() || null,
      packageName: form.packageName.trim() || null,
      packageSize: form.packageSize.trim() === '' ? null : Number(form.packageSize),
      repository: form.repository.trim() || null,
      requirementText: form.requirementText.trim() || null,
      ...(form.openapiUrl.trim() ? { openapiUrl: form.openapiUrl.trim() } : {}),
      ...(form.openapiContent.trim() ? { openapiContent: form.openapiContent } : {}),
    }),
    [form, isEdit],
  );

  async function onUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 200 * 1024 * 1024) {
      setError('安装包大小超过 200MB 限制，请压缩或拆分后重试');
      setUploadNote(null);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const data = new FormData();
      data.append('file', file);
      const result = await apiFetch<{ name: string; size: number; storedName: string; note: string }>('/api/uploads', {
        method: 'POST',
        body: data,
      });
      setForm((prev) => ({
        ...prev,
        packageName: result.name,
        packageSize: String(result.size),
        packageUrl: prev.packageUrl || `local-metadata://${result.storedName}`,
      }));
      setUploadNote(`已上传元数据：${result.name}（${formatBytes(result.size)}）。${result.note}`);
      toast.success('安装包元数据已保存');
    } catch (err) {
      setError(errorMessage(err, '上传安装包元数据失败'));
    } finally {
      setUploading(false);
    }
  }

  function fillDemoOpenApi() {
    setForm((prev) => ({
      ...prev,
      allowLocal: true,
      openapiUrl: `${window.location.origin}/api/demo/openapi`,
    }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (needsBaseUrl && !form.baseUrl.trim()) {
      setError('Web 应用需要填写目标 URL');
      return;
    }
    if (form.platform !== 'WEB' && form.baseUrl.trim() && !/^https?:\/\//i.test(form.baseUrl.trim())) {
      setError('目标地址需以 http:// 或 https:// 开头');
      return;
    }
    setBusy(true);
    try {
      const saved = isEdit
        ? await apiSend<{ id: string; name: string; openapi?: { title?: string; version?: string; operationCount?: number } | null }>(
            `/api/apps/${editing?.id}`,
            'PATCH',
            payload,
          )
        : await apiSend<{ id: string; name: string; openapi?: { title?: string; version?: string; operationCount?: number } | null }>('/api/apps', 'POST', payload);
      toast.success(
        saved.openapi?.operationCount
          ? `应用已保存，OpenAPI 已解析 ${saved.openapi.operationCount} 个操作`
          : isEdit
            ? '应用已更新'
            : '应用已创建',
      );
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, '保存应用失败'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? '编辑应用' : '创建应用'}</DialogTitle>
          <DialogDescription>
            配置被测应用的基础信息。Web 与 API 可执行真实检查；APP / 小程序 / 快应用当前使用模拟适配器并明确标注。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            {!isEdit ? (
              <div>
                <Label htmlFor="app-project">所属项目</Label>
                <Select id="app-project" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })} required>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}（{project.key}）
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <div>
              <Label htmlFor="app-platform">平台</Label>
              <Select id="app-platform" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
                {PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>
                    {PLATFORM_LABELS[platform]}
                  </option>
                ))}
              </Select>
            </div>
            <div className={isEdit ? 'sm:col-span-2' : ''}>
              <Label htmlFor="app-name">应用名称</Label>
              <Input
                id="app-name"
                required
                minLength={2}
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="例如：云享商城 Web"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="app-base-url">
              目标 URL {needsBaseUrl ? <span className="text-red-300">*</span> : <span className="text-slate-500">（可选，API / Web 执行器使用）</span>}
            </Label>
            <Input
              id="app-base-url"
              value={form.baseUrl}
              onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
              placeholder="https://staging.example.com"
              inputMode="url"
            />
            <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12px] text-muted">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-blue-500"
                checked={form.allowLocal}
                onChange={(e) => setForm({ ...form, allowLocal: e.target.checked })}
              />
              允许本地/内网演示目标（仅对你明确授权的本地示例放开，生产目标请勿勾选）
            </label>
          </div>

          {form.platform !== 'WEB' ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <Label htmlFor="app-package-name">{showPackageFields ? '包名 / AppID' : '接口服务标识'}</Label>
                <Input
                  id="app-package-name"
                  value={form.packageName}
                  onChange={(e) => setForm({ ...form, packageName: e.target.value })}
                  placeholder={form.platform === 'API' ? 'order-api' : 'com.example.app'}
                />
              </div>
              <div>
                <Label htmlFor="app-package-size">安装包大小（字节）</Label>
                <Input
                  id="app-package-size"
                  type="number"
                  min={0}
                  max={200 * 1024 * 1024}
                  value={form.packageSize}
                  onChange={(e) => setForm({ ...form, packageSize: e.target.value })}
                  placeholder="上传后自动填充"
                />
              </div>
              <div>
                <Label htmlFor="app-package-url">安装包地址</Label>
                <Input
                  id="app-package-url"
                  value={form.packageUrl}
                  onChange={(e) => setForm({ ...form, packageUrl: e.target.value })}
                  placeholder="https://.../app.apk"
                />
              </div>
              {showPackageFields ? (
                <div className="sm:col-span-3">
                  <Label htmlFor="app-package-file">上传安装包元数据（≤200MB，仅保存文件信息，不解析真实包体）</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="app-package-file"
                      className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-control border border-line bg-hover px-3.5 text-[13px] font-medium text-ink transition-colors hover:border-slate-500/70"
                    >
                      <FileUp className="h-4 w-4" /> {uploading ? '上传中…' : '选择安装包文件'}
                    </label>
                    <input id="app-package-file" type="file" accept=".apk,.ipa,.zip,.rpk,.hap,.tar.gz,.tgz" className="sr-only" onChange={onUpload} disabled={uploading} />
                    <span className="text-[12px] text-muted">{form.packageName ? `当前：${form.packageName}` : '未选择文件'}</span>
                  </div>
                  {uploadNote ? <p className="mt-1.5 text-[12px] text-emerald-300">{uploadNote}</p> : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <div>
            <Label htmlFor="app-repo">代码仓库 / 需求来源</Label>
            <Input
              id="app-repo"
              value={form.repository}
              onChange={(e) => setForm({ ...form, repository: e.target.value })}
              placeholder="https://github.com/org/repo"
            />
          </div>

          <div>
            <Label htmlFor="app-requirement">需求说明（用于 AI 生成测试用例）</Label>
            <Textarea
              id="app-requirement"
              value={form.requirementText}
              onChange={(e) => setForm({ ...form, requirementText: e.target.value })}
              placeholder="描述核心业务链路、性能目标、兼容性要求等，AI 将据此生成结构化用例"
              className="min-h-[100px]"
            />
          </div>

          {isApi || form.platform === 'WEB' ? (
            <details className="rounded-control border border-line bg-canvas/60 p-3" open={isApi}>
              <summary className="cursor-pointer text-[13px] font-medium text-ink">OpenAPI 文档解析（可选）</summary>
              <div className="mt-3 space-y-3">
                <div>
                  <Label htmlFor="app-openapi-url">OpenAPI 文档 URL</Label>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      id="app-openapi-url"
                      value={form.openapiUrl}
                      onChange={(e) => setForm({ ...form, openapiUrl: e.target.value })}
                      placeholder="https://api.example.com/openapi.json"
                      className="min-w-[220px] flex-1"
                    />
                    <Button variant="ai" size="md" onClick={fillDemoOpenApi}>
                      <Sparkles /> 使用内置示例 OpenAPI
                    </Button>
                  </div>
                </div>
                <div>
                  <Label htmlFor="app-openapi-content">或粘贴 OpenAPI JSON / YAML 内容</Label>
                  <Textarea
                    id="app-openapi-content"
                    value={form.openapiContent}
                    onChange={(e) => setForm({ ...form, openapiContent: e.target.value })}
                    placeholder='{"openapi":"3.0.1","info":{"title":"Order API"},"paths":{...}}'
                    className="min-h-[110px] font-mono text-[12px]"
                  />
                </div>
                {openapiSummary ? (
                  <p className="rounded-control border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">{openapiSummary}</p>
                ) : (
                  <p className="text-[12px] text-muted">保存应用时将拉取或解析文档，并存储操作摘要（接口路径、方法），供 API 用例生成与接口测试使用。</p>
                )}
              </div>
            </details>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={busy || uploading}>
              {busy ? '保存中…' : isEdit ? '保存修改' : '创建应用'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
