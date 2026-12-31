export const DATA_REQUEST_TYPE_LABELS: Record<string, string> = {
  EXPORT: '数据导出',
  DELETE: '数据删除',
  DELETE_ACCOUNT: '账号注销',
  CORRECT: '数据更正',
};

export const DATA_REQUEST_STATUS_LABELS: Record<string, string> = {
  PENDING: '待处理',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  REJECTED: '已驳回',
};

export function serializeDataRequest(request: {
  id: string;
  requestNo: string;
  teamId: string | null;
  userId: string;
  type: string;
  status: string;
  note: string | null;
  resultJson: string | null;
  handledBy: string | null;
  handledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  let result: unknown = null;
  if (request.resultJson) {
    try {
      result = JSON.parse(request.resultJson);
    } catch {
      result = request.resultJson;
    }
  }
  return {
    id: request.id,
    requestNo: request.requestNo,
    teamId: request.teamId,
    userId: request.userId,
    type: request.type,
    typeLabel: DATA_REQUEST_TYPE_LABELS[request.type] || request.type,
    status: request.status,
    statusLabel: DATA_REQUEST_STATUS_LABELS[request.status] || request.status,
    note: request.note,
    result,
    handledBy: request.handledBy,
    handledAt: request.handledAt?.toISOString() ?? null,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}
