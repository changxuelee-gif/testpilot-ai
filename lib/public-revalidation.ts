import { revalidatePath } from 'next/cache';

/**
 * 站点设置、套餐或法务内容变更后，刷新使用根布局的全部公开页面。
 * 根布局中的站名、备案号、统计脚本和公告因此无需重新构建即可生效。
 */
export function revalidatePublicSite() {
  revalidatePath('/', 'layout');
}
