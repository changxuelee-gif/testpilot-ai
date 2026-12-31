import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { handle, ok, badRequest } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_SIZE = 200 * 1024 * 1024;

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw badRequest('上传内容格式不正确，请使用 multipart/form-data');
    }
    const file = form.get('file');
    if (!file || typeof file === 'string') throw badRequest('请选择要上传的安装包文件');
    const name = (file as File).name || 'unnamed';
    const size = (file as File).size;
    const mimeType = (file as File).type || 'application/octet-stream';
    if (size <= 0) throw badRequest('文件为空，无法上传');
    if (size > MAX_SIZE) throw badRequest('安装包大小超过 200MB 限制');

    const storedName = `${crypto.randomUUID()}${path.extname(name).slice(0, 16)}`;
    const uploadedAt = new Date().toISOString();
    const record = {
      name: name.slice(0, 200),
      size,
      mimeType: mimeType.slice(0, 120),
      storedName,
      uploadedAt,
      uploadedBy: auth.user.id,
      note: '仅保存安装包元数据（文件指纹与大小），不解析真实安装包内容',
    };
    try {
      const dir = path.join(process.cwd(), 'uploads', 'metadata');
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, `${storedName}.json`), JSON.stringify(record, null, 2), 'utf8');
    } catch (error) {
      console.error('[uploads] failed to store metadata', error);
    }
    return ok(
      {
        name: record.name,
        size: record.size,
        mimeType: record.mimeType,
        storedName: record.storedName,
        uploadedAt: record.uploadedAt,
        note: record.note,
      },
      201,
    );
  });
}
