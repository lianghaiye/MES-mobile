/**
 * 保养结论 / 异常处置（与 WEB equipmentSeed 对齐）
 */
export const MAINTAIN_CONCLUSION = {
  DONE: '保养完成',
  ABNORMAL_HANDLED: '异常-已现场处理',
  ABNORMAL_WATCH: '异常-观察跟进',
  ABNORMAL_REPAIR: '异常-转维修',
}

export const MAINTAIN_ABNORMAL_DISPOSITION = {
  HANDLED: 'handled',
  WATCH: 'watch',
  REPAIR: 'repair',
}

export const MAINTAIN_ABNORMAL_DISPOSITION_OPTIONS = [
  { label: MAINTAIN_CONCLUSION.ABNORMAL_HANDLED, value: MAINTAIN_ABNORMAL_DISPOSITION.HANDLED },
  { label: MAINTAIN_CONCLUSION.ABNORMAL_WATCH, value: MAINTAIN_ABNORMAL_DISPOSITION.WATCH },
  { label: MAINTAIN_CONCLUSION.ABNORMAL_REPAIR, value: MAINTAIN_ABNORMAL_DISPOSITION.REPAIR },
]

/** 由明细行解析保养结论文案 */
export function resolveMaintainLineConclusion(row = {}) {
  const st = row.status
  if (!st || st === '待执行' || st === '已作废') return ''
  if (st === '已完成') return MAINTAIN_CONCLUSION.DONE
  if (st === '异常') {
    const transferred =
      row.disposition === MAINTAIN_ABNORMAL_DISPOSITION.REPAIR ||
      !!row.repairOrderId ||
      !!String(row.repairOrderNo || '').trim()
    if (transferred) return MAINTAIN_CONCLUSION.ABNORMAL_REPAIR
    if (row.disposition === MAINTAIN_ABNORMAL_DISPOSITION.WATCH) {
      return MAINTAIN_CONCLUSION.ABNORMAL_WATCH
    }
    return MAINTAIN_CONCLUSION.ABNORMAL_HANDLED
  }
  return ''
}
