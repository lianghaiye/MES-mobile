/**
 * 质检提交成功后的后续单据。
 * 勾选「完成后生成入库单 / 返工单」时调用，规则对齐 WEB 录入页：
 * - 入库数量 = 合格入库 + 让步入库；为 0 或已关联则不生成
 * - 返工数量 = 返工数（returnQty）；仅过程检、成品检
 */
import { QC_TASK_RESULT, QC_TASK_STATUS, attachQcTaskInboundOrder, attachQcTaskReworkOrder } from '@/utils/qcTaskBridge'
import { isMultiBucketDisposition, isProductionDispositionScope, resolveInboundableQty } from '@/utils/qcTreatmentPlan'
import { appendInboundFromQcTask } from '@/utils/inboundBridge'
import { createReworkFromProductionQc } from '@/store/reworkOrderStore'

/** 与 WEB evaluateQcInboundGate 相同：不通过且无可入库数量、部分通过未填可入库数量时拦截 */
function evaluateInboundGate(task) {
  if (!task || task.qcStatus !== QC_TASK_STATUS.COMPLETED) {
    return { ok: false, message: '质检未完成，不可生成入库单' }
  }
  const hasInboundable = (task.lineItems || []).some((line) => resolveInboundableQty(line) > 0)
  if (task.qcResult === QC_TASK_RESULT.FAIL && !hasInboundable) {
    return {
      ok: false,
      message: '质检不通过且无可入库数量（合格入库/让步入库），不可生成入库单',
    }
  }
  if (task.qcResult === QC_TASK_RESULT.PARTIAL && !hasInboundable) {
    return { ok: false, message: '部分通过单据需填写合格入库或让步入库数量后方可生成入库单' }
  }
  if (!hasInboundable) {
    return { ok: false, message: '合格入库与让步入库数量均为 0，未生成入库单' }
  }
  return { ok: true }
}

function defaultWarehouse(task, line) {
  if (line.receivingWarehouse) return line.receivingWarehouse
  if (task.bizScope === '成品检') return '成品仓'
  if (task.bizScope === '生产过程检') return '半成品仓'
  return '原材料仓'
}

/**
 * 按质检明细的可入库数量生成待入库单，并回写质检单的入库单号。
 * @returns {{ ok: boolean, skipped?: boolean, message?: string, order?: object }}
 */
export function createInboundFromQc(task) {
  if (!task) return { ok: false, skipped: true, message: '质检单不存在' }
  if (!isMultiBucketDisposition(task.bizScope)) {
    return { ok: false, skipped: true, message: '当前质检类型不生成入库单' }
  }
  if (String(task.inboundOrderNo || '').trim()) {
    return { ok: false, skipped: true, message: `已关联入库单「${task.inboundOrderNo}」` }
  }
  const gate = evaluateInboundGate(task)
  if (!gate.ok) return { ok: false, skipped: false, message: gate.message }

  const lineItems = (task.lineItems || [])
    .map((line) => {
      const qty = resolveInboundableQty(line)
      if (!(qty > 0)) return null
      return {
        lineId: line.id,
        itemCode: line.itemCode || task.itemCode || '',
        itemName: line.itemName || task.itemName || '',
        specModel: line.specModel || task.specModel || '',
        material: line.material || task.material || '',
        drawingNo: line.drawingNo || '',
        unit: line.unit || task.unit || '件',
        qty,
        warehouse: defaultWarehouse(task, line),
      }
    })
    .filter(Boolean)

  const created = appendInboundFromQcTask(task, lineItems)
  if (!created.ok) return { ok: false, skipped: false, message: created.message }
  attachQcTaskInboundOrder(task.id, {
    inboundOrderNo: created.order?.docNo,
    inboundOrderId: created.order?.id,
  })
  return {
    ok: true,
    order: created.order,
    message: created.message,
  }
}

/**
 * 过程检/成品检按返工数生成返工单，并回写质检单的返工单号。
 * 返工数为 0 时 skipped，提交成功提示里不报错。
 */
export function createReworkFromQc(task) {
  if (!isProductionDispositionScope(task?.bizScope)) {
    return { ok: false, skipped: true, message: '仅生产过程检/成品检生成返工单' }
  }
  const result = createReworkFromProductionQc(task)
  if (result.ok && result.order) {
    attachQcTaskReworkOrder(task.id, {
      reworkOrderNo: result.order.reworkNo,
      reworkOrderId: result.order.id,
    })
  }
  return result
}
