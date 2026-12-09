/**
 * 设备任务 Storage 桥：与 WEB 同源 i_doms_equipment_v1
 */
import { getUser } from '@/utils/auth'
import {
  getVisibilityContext,
  isOrderVisibleToUser,
  isRepairVisibleToUser,
  isRepairActionable,
  resolveOperatorName,
} from '@/utils/equipmentTaskVisibility'

export const EQUIPMENT_STORAGE_KEY = 'i_doms_equipment_v1'

export const EQ_BIZ_TYPE = {
  INSPECTION: 'inspection',
  PATROL: 'patrol',
  MAINTAIN: 'maintain',
  REPAIR: 'repair',
}

export const EQ_BIZ_TYPE_META = [
  {
    type: EQ_BIZ_TYPE.INSPECTION,
    title: '点检任务',
    desc: '按方案逐项确认设备状态',
    icon: '🔍',
    tone: 'blue',
    pendingLabel: '待执行',
  },
  {
    type: EQ_BIZ_TYPE.PATROL,
    title: '巡检任务',
    desc: '巡线路由设备检查',
    icon: '🚶',
    tone: 'cyan',
    pendingLabel: '待执行',
  },
  {
    type: EQ_BIZ_TYPE.MAINTAIN,
    title: '保养工单',
    desc: '日常/定保项目执行',
    icon: '🛠',
    tone: 'orange',
    pendingLabel: '待执行',
  },
  {
    type: EQ_BIZ_TYPE.REPAIR,
    title: '维修工单',
    desc: '接单处理与完工提交',
    icon: '🔧',
    tone: 'purple',
    pendingLabel: '待处理',
  },
]

export function getEqBizTypeMeta(type) {
  return EQ_BIZ_TYPE_META.find((m) => m.type === type) || null
}

const LINE_PENDING = '待执行'
const LINE_DONE = '已完成'
const LINE_ABNORMAL = '异常'
const LINE_WATCH = '待观察'
const LINE_VOIDED = '作废'

const REPAIR_PENDING = '待派工'
const REPAIR_DOING = '维修中'
const REPAIR_ACCEPT = '待验收'
const REPAIR_CLOSED = '已完成'

function nowText() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function emptyState() {
  return {
    categories: [],
    devices: [],
    inspectionItems: [],
    standards: [],
    inspectionTasks: [],
    maintainItems: [],
    maintainPlans: [],
    maintainOrders: [],
    repairOrders: [],
    schedules: [],
    scheduleLogs: [],
    calendarDays: {},
    calendarPolicy: null,
  }
}

function readRawStorage(key) {
  try {
    const fromUni = uni.getStorageSync(key)
    if (fromUni) return fromUni
  } catch {
    /* ignore */
  }
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key)
    }
  } catch {
    /* ignore */
  }
  return null
}

function writeRawStorage(key, text) {
  try {
    uni.setStorageSync(key, text)
  } catch {
    /* ignore */
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, text)
    }
  } catch {
    /* ignore */
  }
}

export function loadEquipmentState() {
  try {
    const raw = readRawStorage(EQUIPMENT_STORAGE_KEY)
    if (!raw) return emptyState()
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    return { ...emptyState(), ...parsed }
  } catch {
    return emptyState()
  }
}

export function saveEquipmentState(state) {
  writeRawStorage(EQUIPMENT_STORAGE_KEY, JSON.stringify(state))
}

/**
 * 将 WEB 同源 JSON 写入小程序存储（H5 跨端口导入用）
 * @param {object|string} payload equipment state 或整包 { equipment, employeeGroups }
 */
export function importEquipmentStateFromWeb(payload) {
  let data = payload
  if (typeof payload === 'string') {
    try {
      data = JSON.parse(payload)
    } catch {
      return { ok: false, message: 'JSON 解析失败' }
    }
  }
  if (!data || typeof data !== 'object') return { ok: false, message: '数据为空' }

  const equipment =
    data.equipment ||
    (Array.isArray(data.inspectionTasks) || Array.isArray(data.maintainOrders) ? data : null) ||
    data.data
  if (!equipment || typeof equipment !== 'object') {
    return { ok: false, message: '缺少设备数据（i_doms_equipment_v1）' }
  }
  const merged = { ...emptyState(), ...equipment }
  saveEquipmentState(merged)

  if (data.employeeGroups != null) {
    const groupsText =
      typeof data.employeeGroups === 'string'
        ? data.employeeGroups
        : JSON.stringify(
            Array.isArray(data.employeeGroups)
              ? { groups: data.employeeGroups }
              : data.employeeGroups,
          )
    writeRawStorage('i_doms_employee_groups', groupsText)
  }

  const insp = (merged.inspectionTasks || []).length
  const main = (merged.maintainOrders || []).length
  const repair = (merged.repairOrders || []).length
  return {
    ok: true,
    message: `已导入：点巡检工单 ${insp}、保养 ${main}、维修 ${repair}`,
    counts: { insp, main, repair },
  }
}

function isCheckLineExecuted(status) {
  return (
    status === LINE_DONE ||
    status === LINE_ABNORMAL ||
    status === LINE_WATCH ||
    status === LINE_VOIDED
  )
}

function rollupOrderStatusFromLines(lines = []) {
  const list = Array.isArray(lines) ? lines : []
  if (!list.length) return LINE_PENDING
  const pending = list.filter((l) => l.status === LINE_PENDING || !l.status).length
  const voided = list.filter((l) => String(l.status || '') === LINE_VOIDED).length
  if (voided === list.length) return '已作废'
  if (pending === list.length) return LINE_PENDING
  if (pending > 0) return '部分完成'
  return LINE_DONE
}

function syncCheckOrderHeader(order) {
  if (!order) return
  const lines = order.lines || []
  order.lineCount = lines.length
  order.doneCount = lines.filter((l) => isCheckLineExecuted(l.status)).length
  order.status = rollupOrderStatusFromLines(lines)
  order.taskNo = order.orderNo || order.taskNo
}

function syncMaintainOrderHeader(order) {
  if (!order) return
  const lines = order.lines || []
  order.lineCount = lines.length
  order.doneCount = lines.filter(
    (l) =>
      l.status === LINE_DONE ||
      l.status === LINE_ABNORMAL ||
      l.status === LINE_VOIDED,
  ).length
  order.status = rollupOrderStatusFromLines(lines)
}

function deviceMap(state) {
  return new Map((state.devices || []).map((d) => [d.id, d]))
}

function resolveCheckSheetConclusion({
  hasAbnormal = false,
  hasWatch = false,
  markAsWatch = false,
  createRepair = false,
  affectProduction = false,
  severeAbnormal = false,
} = {}) {
  if (createRepair) {
    if (affectProduction) return '维修（影响生产）'
    if (severeAbnormal) return '维修（严重故障）'
    return '维修'
  }
  if (markAsWatch) return '待观察'
  if (hasAbnormal) return '异常'
  if (hasWatch) return '待观察'
  return '正常'
}

function nextRepairNo(state) {
  const n = (state.repairOrders || []).length + 1
  const d = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `WX${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${String(n).padStart(3, '0')}`
}

function resolveStandardItems(state, standardId, line) {
  if (Array.isArray(line?.items) && line.items.length) {
    return line.items.map((it, i) => ({
      id: it.id || `item-${i + 1}`,
      name: it.name || `项目${i + 1}`,
      checkType: it.checkType || (it.type === 'number' ? '数值' : '勾选'),
      standard: it.standard || it.standardText || '',
      required: it.required !== false,
    }))
  }
  const std = (state.standards || []).find((s) => s.id === standardId)
  if (std?.items?.length) {
    return std.items.map((it, i) => ({
      id: it.id || `item-${i + 1}`,
      name: it.name || `项目${i + 1}`,
      checkType: it.checkType || '勾选',
      standard: it.standard || '',
      required: it.required !== false,
    }))
  }
  if (std?.itemIds?.length) {
    const fromLegacy = std.itemIds
      .map((id) => (state.inspectionItems || []).find((i) => i.id === id))
      .filter(Boolean)
      .map((i) => ({
        id: i.id,
        name: i.name,
        checkType: i.checkType || '勾选',
        standard: i.standard || '',
        required: true,
      }))
    if (fromLegacy.length) return fromLegacy
  }
  return [
    {
      id: 'default-1',
      name: '常规检查',
      checkType: '勾选',
      standard: '目视合格',
      required: true,
    },
  ]
}

function flattenCheckLines(state, bizScope) {
  const devices = deviceMap(state)
  const out = []
  for (const order of state.inspectionTasks || []) {
    const scope = order.bizScope === '巡检' ? '巡检' : '点检'
    if (bizScope && scope !== bizScope) continue
    const deviceForOwner = null
    for (const line of order.lines || []) {
      const device = devices.get(line.deviceId) || devices.get(order.deviceId)
      out.push({
        ...line,
        bizType: scope === '巡检' ? EQ_BIZ_TYPE.PATROL : EQ_BIZ_TYPE.INSPECTION,
        bizScope: scope,
        orderId: order.id,
        orderNo: order.orderNo || order.taskNo || '',
        planDate: order.planDate || '',
        orderStatus: order.status || '',
        assignType: order.assignType,
        executor: order.executor,
        assigneeName: order.assigneeName,
        groupId: order.groupId,
        groupName: order.groupName,
        taskSource: order.taskSource || '',
        creator: order.creator || '',
        createdAt: order.createdAt || '',
        _order: order,
        _device: device || deviceForOwner,
      })
    }
  }
  return out
}

function flattenMaintainLines(state) {
  const devices = deviceMap(state)
  const out = []
  for (const order of state.maintainOrders || []) {
    for (const line of order.lines || []) {
      const device = devices.get(line.deviceId)
      out.push({
        ...line,
        bizType: EQ_BIZ_TYPE.MAINTAIN,
        bizScope: '保养',
        orderId: order.id,
        orderNo: order.orderNo || '',
        planDate: order.planDate || '',
        orderStatus: order.status || '',
        maintainType: order.maintainType || line.maintainType || '',
        planName: line.planName || order.planName || '',
        assignType: order.assignType,
        executor: order.executor,
        assigneeName: order.assigneeName,
        groupId: order.groupId,
        groupName: order.groupName,
        creator: order.creator || '',
        createdAt: order.createdAt || '',
        _order: order,
        _device: device,
      })
    }
  }
  return out
}

function listBucketStatus(row, bizType) {
  if (bizType === EQ_BIZ_TYPE.REPAIR) {
    const s = row.status
    if (s === REPAIR_CLOSED || s === '已关闭') return 'done'
    if (s === REPAIR_ACCEPT) return 'done'
    if (s === REPAIR_PENDING || s === REPAIR_DOING) return 'pending'
    return 'other'
  }
  const s = row.status
  if (s === LINE_PENDING || !s) return 'pending'
  if (s === LINE_VOIDED) return 'other'
  return 'done'
}

/**
 * @param {{ bizType: string, statusTab?: ''|'pending'|'done', keyword?: string }} filters
 */
export function getEquipmentTaskList(filters = {}) {
  const { names, myGroupNames } = getVisibilityContext()
  const state = loadEquipmentState()
  const bizType = filters.bizType || EQ_BIZ_TYPE.INSPECTION
  const keyword = String(filters.keyword || '')
    .trim()
    .toLowerCase()
  const statusTab = filters.statusTab // '' | pending | done

  let rows = []
  if (bizType === EQ_BIZ_TYPE.INSPECTION) {
    rows = flattenCheckLines(state, '点检').filter((r) =>
      isOrderVisibleToUser(r._order, r._device, names, myGroupNames),
    )
  } else if (bizType === EQ_BIZ_TYPE.PATROL) {
    rows = flattenCheckLines(state, '巡检').filter((r) =>
      isOrderVisibleToUser(r._order, r._device, names, myGroupNames),
    )
  } else if (bizType === EQ_BIZ_TYPE.MAINTAIN) {
    rows = flattenMaintainLines(state).filter((r) =>
      isOrderVisibleToUser(r._order, r._device, names, myGroupNames),
    )
  } else if (bizType === EQ_BIZ_TYPE.REPAIR) {
    rows = (state.repairOrders || [])
      .filter((r) => isRepairVisibleToUser(r, names))
      .map((r) => ({
        ...r,
        bizType: EQ_BIZ_TYPE.REPAIR,
        bizScope: '维修',
        actionable: isRepairActionable(r, names),
      }))
  }

  if (statusTab === 'pending') {
    rows = rows.filter((r) => listBucketStatus(r, bizType) === 'pending')
  } else if (statusTab === 'done') {
    rows = rows.filter((r) => listBucketStatus(r, bizType) === 'done')
  }

  if (keyword) {
    rows = rows.filter((r) => {
      const hay = [
        r.orderNo,
        r.deviceCode,
        r.deviceName,
        r.faultDesc,
        r.planName,
        r.standardName,
        r.handler,
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(keyword)
    })
  }

  // 待执行优先，再按计划日/报修日倒序
  rows.sort((a, b) => {
    const pa = listBucketStatus(a, bizType) === 'pending' ? 0 : 1
    const pb = listBucketStatus(b, bizType) === 'pending' ? 0 : 1
    if (pa !== pb) return pa - pb
    const da = String(a.planDate || a.reportedAt || a.createdAt || '')
    const db = String(b.planDate || b.reportedAt || b.createdAt || '')
    return db.localeCompare(da)
  })

  return rows.map(({ _order, _device, ...rest }) => rest)
}

export function getEquipmentTaskTabCounts(bizType) {
  const all = getEquipmentTaskList({ bizType, statusTab: '' })
  return {
    all: all.length,
    pending: all.filter((r) => listBucketStatus(r, bizType) === 'pending').length,
    done: all.filter((r) => listBucketStatus(r, bizType) === 'done').length,
  }
}

export function getEquipmentPendingCounts() {
  const map = {}
  let total = 0
  for (const m of EQ_BIZ_TYPE_META) {
    const n = getEquipmentTaskList({ bizType: m.type, statusTab: 'pending' }).length
    map[m.type] = n
    total += n
  }
  return { map, total }
}

export function getEquipmentTaskById(bizType, id) {
  const state = loadEquipmentState()
  const { names, myGroupNames } = getVisibilityContext()

  if (bizType === EQ_BIZ_TYPE.REPAIR) {
    const row = (state.repairOrders || []).find((r) => r.id === id)
    if (!row || !isRepairVisibleToUser(row, names)) return null
    return {
      ...row,
      bizType,
      bizScope: '维修',
      actionable: isRepairActionable(row, names),
      items: [],
    }
  }

  if (bizType === EQ_BIZ_TYPE.MAINTAIN) {
    for (const order of state.maintainOrders || []) {
      const line = (order.lines || []).find((l) => l.id === id)
      if (!line) continue
      const device = deviceMap(state).get(line.deviceId)
      if (!isOrderVisibleToUser(order, device, names, myGroupNames)) return null
      const items = (line.items || []).map((it, i) => ({
        id: it.id || `mi-${i + 1}`,
        name: it.name || `保养项${i + 1}`,
        done: !!it.done,
        standard: it.standard || '',
      }))
      return {
        ...line,
        bizType,
        bizScope: '保养',
        orderId: order.id,
        orderNo: order.orderNo || '',
        planDate: order.planDate || '',
        orderStatus: order.status || '',
        maintainType: order.maintainType || line.maintainType || '',
        planName: line.planName || order.planName || '',
        assignType: order.assignType,
        groupName: order.groupName,
        orderExecutor: order.executor,
        items: items.length
          ? items
          : [{ id: 'default-1', name: '保养作业', done: false, standard: '' }],
      }
    }
    return null
  }

  const scope = bizType === EQ_BIZ_TYPE.PATROL ? '巡检' : '点检'
  for (const order of state.inspectionTasks || []) {
    const orderScope = order.bizScope === '巡检' ? '巡检' : '点检'
    if (orderScope !== scope) continue
    const line = (order.lines || []).find((l) => l.id === id)
    if (!line) continue
    const device = deviceMap(state).get(line.deviceId)
    if (!isOrderVisibleToUser(order, device, names, myGroupNames)) return null
    const items = resolveStandardItems(state, line.standardId, line)
    return {
      ...line,
      bizType,
      bizScope: scope,
      orderId: order.id,
      orderNo: order.orderNo || order.taskNo || '',
      planDate: order.planDate || '',
      orderStatus: order.status || '',
      assignType: order.assignType,
      groupName: order.groupName,
      orderExecutor: order.executor,
      items,
      results: line.results || [],
    }
  }
  return null
}

function normalizeItemConclusion(raw) {
  if (raw === '异常' || raw === false || raw === 'fail') return '异常'
  if (raw === '待观察' || raw === 'watch') return '待观察'
  return '正常'
}

/** 执行点检/巡检 */
export function submitCheckTask(lineId, payload = {}) {
  const state = loadEquipmentState()
  const operator = resolveOperatorName(getUser())
  let order = null
  let line = null
  for (const o of state.inspectionTasks || []) {
    const found = (o.lines || []).find((l) => l.id === lineId)
    if (found) {
      order = o
      line = found
      break
    }
  }
  if (!line || !order) return { ok: false, message: '明细不存在' }
  if (line.status !== LINE_PENDING) return { ok: false, message: '明细已执行，不可重复提交' }

  const isPatrol = order.bizScope === '巡检'
  const items = resolveStandardItems(state, line.standardId, line)
  const resultMap = payload.results || {}
  const results = items.map((item) => {
    const r = resultMap[item.id] || {}
    const conclusion = normalizeItemConclusion(r.conclusion != null ? r.conclusion : r)
    return {
      itemId: item.id,
      name: item.name,
      checkType: item.checkType,
      standard: item.standard,
      conclusion,
      optionValue: r.optionValue || '',
      ok: conclusion === '正常',
      value: r.value ?? '',
      note: String(r.note || '').trim(),
    }
  })
  const hasAbnormal = results.some((r) => r.conclusion === '异常')
  const hasWatch = results.some((r) => r.conclusion === '待观察')
  const missingNote = results.find(
    (r) => (r.conclusion === '异常' || r.conclusion === '待观察') && !r.note,
  )
  if (missingNote) {
    return { ok: false, message: `「${missingNote.name}」为${missingNote.conclusion}，请填写现象说明` }
  }

  const markAsWatch = hasAbnormal && !!payload.markAsWatch
  const createRepair = hasAbnormal && !markAsWatch && payload.createRepair !== false
  const affectProduction = createRepair && !!payload.affectProduction
  const severeAbnormal = createRepair && !!payload.severeAbnormal

  line.results = results
  line.executor = payload.executor || operator
  line.executedAt = nowText()
  line.remark = payload.remark || ''
  line.affectProduction = affectProduction
  line.severeAbnormal = severeAbnormal
  line.markAsWatch = markAsWatch
  line.sheetConclusion = resolveCheckSheetConclusion({
    hasAbnormal,
    hasWatch,
    markAsWatch,
    createRepair,
    affectProduction,
    severeAbnormal,
  })
  line.disposition = markAsWatch ? 'watch' : createRepair ? 'repair' : hasAbnormal ? 'none' : ''

  if (hasAbnormal && markAsWatch) line.status = LINE_WATCH
  else if (hasAbnormal) line.status = LINE_ABNORMAL
  else if (hasWatch) line.status = LINE_WATCH
  else line.status = LINE_DONE

  syncCheckOrderHeader(order)

  let repair = null
  if (createRepair) {
    const abnormalNames = results
      .filter((r) => r.conclusion === '异常')
      .map((r) => r.name)
      .join('、')
    const device = (state.devices || []).find((d) => d.id === line.deviceId)
    const row = {
      id: `eq-ro-${Date.now()}`,
      orderNo: nextRepairNo(state),
      deviceId: line.deviceId,
      deviceCode: line.deviceCode || device?.code || '',
      deviceName: line.deviceName || device?.name || '',
      source: isPatrol ? '巡检异常' : '点检异常',
      sourceOrderNo: order.orderNo || order.taskNo || '',
      faultDesc: `${isPatrol ? '巡检' : '点检'} ${order.orderNo || order.taskNo} / ${line.deviceCode} 异常项：${abnormalNames}${affectProduction ? '（影响生产）' : ''}`,
      status: REPAIR_PENDING,
      reporter: line.executor,
      handler: '',
      result: '',
      sparePartIds: [],
      spareUsages: [],
      sparePartsExtra: '',
      spareParts: '',
      reportedAt: nowText(),
      finishedAt: '',
      closedAt: '',
      remark: severeAbnormal ? '严重异常' : '',
      checkLineId: line.id,
      checkOrderId: order.id,
      createdAt: nowText(),
      updatedAt: nowText(),
    }
    state.repairOrders = state.repairOrders || []
    state.repairOrders.unshift(row)
    line.repairOrderId = row.id
    line.repairOrderNo = row.orderNo
    repair = row
    if (
      device &&
      (device.status === '在用' || device.status === '闲置' || device.status === '故障')
    ) {
      device.status = '维修中'
      device.updatedAt = nowText()
    }
  }

  saveEquipmentState(state)
  return { ok: true, repair, line }
}

/** 执行保养 */
export function submitMaintainTask(lineId, payload = {}) {
  const state = loadEquipmentState()
  const operator = resolveOperatorName(getUser())
  let order = null
  let line = null
  for (const o of state.maintainOrders || []) {
    const found = (o.lines || []).find((l) => l.id === lineId)
    if (found) {
      order = o
      line = found
      break
    }
  }
  if (!line || !order) return { ok: false, message: '保养明细不存在' }
  if (line.status === LINE_DONE || line.status === LINE_ABNORMAL) {
    return { ok: false, message: '明细已执行' }
  }

  const doneMap = payload.doneMap || {}
  line.items = (line.items || []).map((it) => ({
    ...it,
    done: doneMap[it.id] != null ? Boolean(doneMap[it.id]) : true,
  }))
  if (!line.items.length) {
    line.items = [{ id: 'default-1', name: '保养作业', done: true }]
  }
  line.executor = payload.executor || operator
  line.executedAt = nowText()
  line.remark = payload.remark || line.remark || ''

  const createRepair = !!payload.createRepair
  const faultDesc = String(payload.faultDesc || '').trim()
  let repair = null
  if (createRepair) {
    if (!faultDesc) return { ok: false, message: '转维修时请填写故障描述' }
    const device = (state.devices || []).find((d) => d.id === line.deviceId)
    const row = {
      id: `eq-ro-${Date.now()}`,
      orderNo: nextRepairNo(state),
      deviceId: line.deviceId,
      deviceCode: line.deviceCode || device?.code || '',
      deviceName: line.deviceName || device?.name || '',
      source: '保养异常',
      sourceOrderNo: order.orderNo || '',
      faultDesc: `保养 ${order.orderNo || ''} / ${line.deviceCode || ''}：${faultDesc}`,
      status: REPAIR_PENDING,
      reporter: line.executor,
      handler: '',
      result: '',
      sparePartIds: [],
      spareUsages: [],
      sparePartsExtra: '',
      spareParts: '',
      reportedAt: nowText(),
      finishedAt: '',
      closedAt: '',
      remark: '',
      checkLineId: line.id,
      checkOrderId: order.id,
      createdAt: nowText(),
      updatedAt: nowText(),
    }
    state.repairOrders = state.repairOrders || []
    state.repairOrders.unshift(row)
    repair = row
    line.status = LINE_ABNORMAL
    line.disposition = 'repair'
    line.repairOrderId = row.id
    line.repairOrderNo = row.orderNo
    if (
      device &&
      (device.status === '在用' || device.status === '闲置' || device.status === '故障')
    ) {
      device.status = '维修中'
      device.updatedAt = nowText()
    }
  } else {
    line.status = LINE_DONE
    line.disposition = ''
  }
  syncMaintainOrderHeader(order)
  saveEquipmentState(state)
  return { ok: true, repair, line }
}

/** 维修接单 */
export function claimRepairOrder(id) {
  const state = loadEquipmentState()
  const operator = resolveOperatorName(getUser())
  const { names } = getVisibilityContext()
  const order = (state.repairOrders || []).find((r) => r.id === id)
  if (!order) return { ok: false, message: '维修工单不存在' }
  if (!isRepairVisibleToUser(order, names)) return { ok: false, message: '无权操作该工单' }
  if (order.status !== REPAIR_PENDING) return { ok: false, message: '当前状态不可接单' }
  order.handler = operator
  order.status = REPAIR_DOING
  order.updatedAt = nowText()
  order.updater = operator
  const device = (state.devices || []).find((d) => d.id === order.deviceId)
  if (device && (device.status === '在用' || device.status === '闲置')) {
    device.status = '维修中'
    device.updatedAt = nowText()
  }
  saveEquipmentState(state)
  return { ok: true, order }
}

/** 维修完工 → 待验收 */
export function finishRepairOrderMobile(id, payload = {}) {
  const state = loadEquipmentState()
  const operator = resolveOperatorName(getUser())
  const { names } = getVisibilityContext()
  const order = (state.repairOrders || []).find((r) => r.id === id)
  if (!order) return { ok: false, message: '维修工单不存在' }
  if (!isRepairVisibleToUser(order, names)) return { ok: false, message: '无权操作该工单' }
  if (order.status !== REPAIR_DOING && order.status !== REPAIR_PENDING) {
    return { ok: false, message: '当前状态不可完工' }
  }
  const result = String(payload.result || '').trim()
  if (!result) return { ok: false, message: '请填写处理结果' }
  if (order.status === REPAIR_PENDING) {
    order.handler = operator
  }
  order.result = result
  order.remark = payload.remark != null ? String(payload.remark) : order.remark
  order.spareParts = String(payload.spareParts || order.spareParts || '').trim()
  order.sparePartsExtra = String(payload.sparePartsExtra || order.sparePartsExtra || '').trim()
  order.finishedAt = nowText()
  order.status = REPAIR_ACCEPT
  order.updatedAt = nowText()
  order.updater = operator
  saveEquipmentState(state)
  return { ok: true, order }
}

export function isLinePending(row, bizType) {
  return listBucketStatus(row, bizType) === 'pending'
}
