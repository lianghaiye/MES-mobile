/**
 * 小程序执行质检的数量处置。
 * 与 WEB 录入页一致：四个数量桶，上限是收货/排产数量，处理方案由数量自动汇总。
 * 合格可不填（提交时默认全量合格）；不合格/部分/让步必须至少填一桶。
 */
import { QC_TASK_RESULT, needTreatment, resolveLineResult } from '@/utils/qcTaskBridge'
import {
  getDispositionFieldLabels,
  isMultiBucketDisposition,
  isProductionDispositionScope,
  buildTreatmentPlanSummary,
} from '@/utils/qcTreatmentPlan'

function fieldRaw(line, code) {
  const hit = (line?.fieldValues || []).find((v) => v.fieldCode === code)
  if (!hit) return undefined
  return hit.value
}

/** 整单结论文案（模板结论字段） */
export function conclusionLabelOf(line) {
  const fields = line?.templateFields || []
  const field = fields.find(
    (item) => item.isConclusion || item.code === 'QC_CONCLUSION' || item.name === '质检结果',
  )
  if (!field) return ''
  const hit = (line.fieldValues || []).find((item) => item.fieldCode === field.code)
  return String(hit?.value ?? '').trim()
}

/** 处置上限：过程/成品看排产数量，来料/外协看收货数量；都没有才回落质检数量 */
export function lineDispositionCap(line, task) {
  const scope = task?.bizScope
  if (isProductionDispositionScope(scope)) {
    const raw =
      line?.scheduleQty ??
      line?.receiptQty ??
      task?.scheduleQty ??
      fieldRaw(line, 'QC_RECEIPT_QTY') ??
      line?.inspectQty ??
      fieldRaw(line, 'QC_INSPECT_QTY') ??
      0
    return Number(raw) || 0
  }
  const raw =
    line?.receiptQty ??
    line?.shipQty ??
    fieldRaw(line, 'QC_RECEIPT_QTY') ??
    line?.inspectQty ??
    fieldRaw(line, 'QC_INSPECT_QTY') ??
    0
  return Number(raw) || 0
}

/** 来料 / 外协 / 过程 / 成品才展示数量处置 */
export function showDisposition(bizScope) {
  return isMultiBucketDisposition(bizScope)
}

/** 不合格、部分通过、让步：处置必填；合格可选 */
export function requireDispositionQty(line, bizScope) {
  if (!showDisposition(bizScope)) return false
  return needTreatment(conclusionLabelOf(line), resolveLineResult(line))
}

function clampQty(n) {
  const value = Number(n)
  if (!Number.isFinite(value) || value < 0) return 0
  return value
}

function fmtQty(n) {
  return String(Math.round(Number(n) * 1e4) / 1e4)
}

export function hasAnyDispositionQty(line) {
  return [line?.acceptInboundQty, line?.concessionQty, line?.returnQty, line?.exchangeQty].some(
    (value) => value != null && value !== '' && Number(value) > 0,
  )
}

/** 非多桶业务（如出厂质检）不保留数量桶 */
export function clearDispositionQty(line) {
  if (!line) return
  line.acceptInboundQty = undefined
  line.concessionQty = undefined
  line.returnQty = undefined
  line.exchangeQty = undefined
}

/** 把四桶数量写成处理方案文案，例如「合格20/退货5」 */
export function syncTreatmentPlanSummary(line, bizScope) {
  if (!isMultiBucketDisposition(bizScope)) return
  line.treatmentPlan = buildTreatmentPlanSummary(bizScope, line, fmtQty)
}

/**
 * 按整单结论预填数量（上限为收货/排产数量）：
 * 合格→全量合格；不合格→全量退货或返工；让步→全量让步；部分通过不预填。
 */
export function suggestDispositionQty(line, task) {
  const scope = task?.bizScope
  if (!showDisposition(scope)) {
    clearDispositionQty(line)
    line.treatmentPlan = ''
    return
  }
  const base = lineDispositionCap(line, task)
  const mapped = resolveLineResult(line)
  const raw = conclusionLabelOf(line)
  line.acceptInboundQty = 0
  line.concessionQty = 0
  line.returnQty = 0
  line.exchangeQty = 0
  if (raw.includes('让步')) {
    line.concessionQty = base
  } else if (mapped === QC_TASK_RESULT.PARTIAL) {
    // 部分通过由质检员自己拆分，不预填
  } else if (mapped === QC_TASK_RESULT.PASS) {
    line.acceptInboundQty = base
  } else if (mapped === QC_TASK_RESULT.FAIL) {
    // 次要桶：来料是退货，外协/过程/成品是返工
    line.returnQty = base
  }
  syncTreatmentPlanSummary(line, scope)
}

/** 改某一桶时，四项合计不得超过上限，超出从当前桶扣回 */
export function applyDispositionQtyChange(line, task, which) {
  const scope = task?.bizScope
  if (!showDisposition(scope)) return
  const base = lineDispositionCap(line, task)
  line.acceptInboundQty = clampQty(line.acceptInboundQty)
  line.concessionQty = clampQty(line.concessionQty)
  line.returnQty = clampQty(line.returnQty)
  line.exchangeQty = clampQty(line.exchangeQty)
  const current = {
    accept: line.acceptInboundQty,
    concession: line.concessionQty,
    return: line.returnQty,
    exchange: line.exchangeQty,
  }
  const sum = current.accept + current.concession + current.return + current.exchange
  if (sum > base + 1e-9) {
    const others = sum - (current[which] || 0)
    const maxCurrent = Math.max(0, base - others)
    if (which === 'accept') line.acceptInboundQty = maxCurrent
    else if (which === 'concession') line.concessionQty = maxCurrent
    else if (which === 'return') line.returnQty = maxCurrent
    else line.exchangeQty = maxCurrent
  }
  syncTreatmentPlanSummary(line, scope)
}

/** 混合处置、不合格仍有可入库数量时的说明 */
export function dispositionHint(line, task) {
  const scope = task?.bizScope
  if (!showDisposition(scope)) return ''
  const labels = getDispositionFieldLabels(scope)
  const mapped = resolveLineResult(line)
  const accept = clampQty(line.acceptInboundQty)
  const concession = clampQty(line.concessionQty)
  const secondary = clampQty(line.returnQty)
  const tertiary = clampQty(line.exchangeQty)
  const inbound = accept + concession
  const reject = secondary + tertiary
  const buckets = [accept > 0, concession > 0, secondary > 0, tertiary > 0].filter(Boolean).length
  if (buckets >= 2 && inbound > 0 && reject > 0) {
    return '当前为混合处置（部分可入库、部分退换/返工报废）。整单结论由检验项判定；数量按实物拆分，二者含义不同。'
  }
  const capLabel = labels.qtyCapLabel || '收货'
  if (mapped === QC_TASK_RESULT.FAIL && inbound > 0) {
    return isProductionDispositionScope(scope)
      ? '检验项未全达标故整单为不合格，仍可将部分数量记为让步合格，其余返工/报废。'
      : '检验项未全达标故整单为不合格，仍可将部分数量记为让步入库，其余退货/换货或返工/报废。'
  }
  if (mapped === QC_TASK_RESULT.PARTIAL) {
    return `部分通过：请按${capLabel}数量拆分${labels.accept}、${labels.concession}及次要处置数量。`
  }
  if (mapped === QC_TASK_RESULT.PASS && !hasAnyDispositionQty(line)) {
    return `抽检合格时可不填；提交默认按${capLabel}数量全量${labels.accept}。若需部分处置/让步，请在此拆分。`
  }
  return ''
}

/** 校验四桶为非负数字，合计不超过上限；必填时至少一项大于 0 */
export function validateDispositionQty(line, task) {
  const scope = task?.bizScope
  if (!showDisposition(scope)) return { ok: true }
  const labels = getDispositionFieldLabels(scope)
  const base = lineDispositionCap(line, task)
  const parseOne = (raw, label) => {
    if (raw == null || raw === '') return { ok: true, n: 0 }
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0) {
      return { ok: false, message: `${label}须为不小于 0 的数字` }
    }
    return { ok: true, n }
  }
  const accept = parseOne(line.acceptInboundQty, `${labels.accept}数量`)
  if (!accept.ok) return accept
  const concession = parseOne(line.concessionQty, `${labels.concession}数量`)
  if (!concession.ok) return concession
  const secondary = parseOne(line.returnQty, `${labels.secondary}数量`)
  if (!secondary.ok) return secondary
  const tertiary = parseOne(line.exchangeQty, `${labels.tertiary}数量`)
  if (!tertiary.ok) return tertiary
  const sum = accept.n + concession.n + secondary.n + tertiary.n
  if (sum > base + 1e-9) {
    return {
      ok: false,
      message: `${labels.accept}+${labels.concession}+${labels.secondary}+${labels.tertiary}（${fmtQty(sum)}）不可超过${labels.qtyCapLabel || '收货'}数量（${fmtQty(base)}）`,
    }
  }
  if (requireDispositionQty(line, scope) && sum <= 0) {
    return {
      ok: false,
      message: `请至少填写一项处置数量（${labels.accept}/${labels.concession}/${labels.secondary}/${labels.tertiary}）`,
    }
  }
  return { ok: true }
}

/** 合格且四个桶都没填：提交前默认全量合格入库 */
export function ensurePassDispositionDefault(line, task) {
  const scope = task?.bizScope
  if (!showDisposition(scope)) return
  if (requireDispositionQty(line, scope)) {
    syncTreatmentPlanSummary(line, scope)
    return
  }
  if (hasAnyDispositionQty(line)) {
    syncTreatmentPlanSummary(line, scope)
    return
  }
  const base = lineDispositionCap(line, task)
  line.acceptInboundQty = base
  line.concessionQty = 0
  line.returnQty = 0
  line.exchangeQty = 0
  syncTreatmentPlanSummary(line, scope)
}
