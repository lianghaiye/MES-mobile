/**
 * 小程序设备任务演示种子：覆盖点检/巡检/保养/维修多种状态
 * 派工以「张三」为主（未登录/admin 默认可视），另含班组与李四样例
 */

export const MOBILE_EQUIPMENT_SEED_KEY = 'i_doms_mobile_equipment_demo_v'
export const MOBILE_EQUIPMENT_SEED_VERSION = '20261209-1'

function nowText() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function todayOffset(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const DEVICES = [
  {
    id: 'eq-d-1',
    code: 'EQ-CNC-001',
    name: '数控车床 #1',
    category: '机加工设备',
    status: '在用',
    responsible: '张三',
    workshop: '机加车间',
  },
  {
    id: 'eq-d-2',
    code: 'EQ-WELD-002',
    name: '氩弧焊机 #2',
    category: '焊接设备',
    status: '在用',
    responsible: '李四',
    workshop: '焊接车间',
  },
  {
    id: 'eq-d-3',
    code: 'EQ-CRANE-003',
    name: '5T 行车',
    category: '起重设备',
    status: '维修中',
    responsible: '王五',
    workshop: '装配车间',
  },
]

const CHECK_ITEMS = [
  { id: 'ci-1', name: '急停按钮有效', checkType: '勾选', standard: '按下立即停机', required: true },
  { id: 'ci-2', name: '润滑油位', checkType: '勾选', standard: '介于上下限', required: true },
  { id: 'ci-3', name: '主轴温升', checkType: '数值', standard: '≤60℃', required: true },
]

const MAINTAIN_ITEMS_SNAP = [
  {
    id: 'mi-1',
    name: '清理导轨及防护罩',
    maintainType: '一级保养',
    hours: 0.5,
    spare: '无',
    standardText: '清除积屑',
    done: false,
  },
  {
    id: 'mi-2',
    name: '检查液压油/切削液',
    maintainType: '一级保养',
    hours: 0.3,
    spare: '切削液',
    standardText: '目视液位',
    done: false,
  },
]

function checkOrder({
  id,
  bizScope,
  planDate,
  device,
  status,
  lineStatus,
  executor = '张三',
  assignType = 'person',
  groupId = '',
  groupName = '',
  sheetConclusion = '',
  results = [],
}) {
  const lineId = `${id}-line-1`
  const doneish = ['已完成', '异常', '待观察', '作废'].includes(lineStatus)
  return {
    id,
    orderNo: `${bizScope === '巡检' ? 'XJ' : 'DJ'}${planDate.replace(/-/g, '')}${id.slice(-2)}`,
    taskNo: `${bizScope === '巡检' ? 'XJ' : 'DJ'}${planDate.replace(/-/g, '')}${id.slice(-2)}`,
    bizScope,
    planDate,
    assignType,
    executor: assignType === 'group' ? '' : executor,
    groupId,
    groupName,
    status,
    lineCount: 1,
    doneCount: doneish ? 1 : 0,
    scheduleId: '',
    taskSource: '演示种子',
    lines: [
      {
        id: lineId,
        orderId: id,
        deviceId: device.id,
        deviceCode: device.code,
        deviceName: device.name,
        standardId: 'eq-std-demo',
        standardName: bizScope === '巡检' ? '巡检日方案' : '点检日方案',
        status: lineStatus,
        executor: doneish ? executor || '张三' : '',
        executedAt: doneish ? `${planDate} 10:30:00` : '',
        results,
        sheetConclusion,
        remark: '',
        affectProduction: false,
        severeAbnormal: false,
        markAsWatch: lineStatus === '待观察',
        disposition: lineStatus === '异常' ? 'none' : lineStatus === '待观察' ? 'watch' : '',
        repairOrderId: '',
        repairOrderNo: '',
      },
    ],
    remark: '小程序演示',
    createdAt: nowText(),
    creator: '系统管理员',
  }
}

function maintainOrder({
  id,
  planDate,
  device,
  status,
  lineStatus,
  executor = '张三',
  items,
}) {
  const lineId = `${id}-line-1`
  const doneish = lineStatus === '已完成' || lineStatus === '异常'
  return {
    id,
    orderNo: `BY${planDate.replace(/-/g, '')}${id.slice(-2)}`,
    bizScope: '保养',
    planDate,
    assignType: 'person',
    executor,
    groupId: '',
    groupName: '',
    status,
    maintainType: '一级保养',
    planName: '数控设备月度一级保养',
    lineCount: 1,
    doneCount: doneish ? 1 : 0,
    scheduleId: '',
    lines: [
      {
        id: lineId,
        orderId: id,
        deviceId: device.id,
        deviceCode: device.code,
        deviceName: device.name,
        planId: 'eq-mp-demo',
        planName: '数控设备月度一级保养',
        maintainType: '一级保养',
        status: lineStatus,
        items: (items || MAINTAIN_ITEMS_SNAP).map((it) => ({ ...it })),
        executor: doneish ? executor : '',
        executedAt: doneish ? `${planDate} 11:00:00` : '',
        remark: '',
        disposition: lineStatus === '异常' ? 'repair' : '',
        repairOrderId: '',
        repairOrderNo: '',
      },
    ],
    remark: '小程序演示',
    createdAt: nowText(),
    creator: '系统管理员',
  }
}

function repairOrder({
  id,
  orderNo,
  device,
  status,
  handler = '',
  source = '点检异常',
  faultDesc,
  result = '',
  reportedAt,
}) {
  const t = nowText()
  return {
    id,
    orderNo,
    deviceId: device.id,
    deviceCode: device.code,
    deviceName: device.name,
    source,
    sourceOrderNo: '',
    faultDesc: faultDesc || `${source}：${device.code} 异响`,
    status,
    reporter: '张三',
    handler,
    result,
    spareParts: status === '待验收' || status === '已完成' ? '轴承×1' : '',
    spareUsages: [],
    sparePartsExtra: '',
    reportedAt: reportedAt || t,
    finishedAt: status === '待验收' || status === '已完成' ? t : '',
    closedAt: status === '已完成' ? t : '',
    remark: '小程序演示',
    checkLineId: '',
    checkOrderId: '',
    createdAt: t,
    updatedAt: t,
  }
}

/** 生成完整演示 state（覆盖各业务状态） */
export function createMobileEquipmentDemoState() {
  const d0 = DEVICES[0]
  const d1 = DEVICES[1]
  const d2 = DEVICES[2]
  const d0Date = todayOffset(0)
  const d1Date = todayOffset(-1)
  const d2Date = todayOffset(-2)
  const d3Date = todayOffset(-3)

  const inspectionTasks = [
    // 点检 · 待执行（人员张三）
    checkOrder({
      id: 'm-insp-pending',
      bizScope: '点检',
      planDate: d0Date,
      device: d0,
      status: '待执行',
      lineStatus: '待执行',
      executor: '张三',
    }),
    // 点检 · 部分完成（头部分完成，一行待执行）
    {
      ...checkOrder({
        id: 'm-insp-partial',
        bizScope: '点检',
        planDate: d1Date,
        device: d0,
        status: '部分完成',
        lineStatus: '待执行',
        executor: '张三',
      }),
      lineCount: 2,
      doneCount: 1,
      lines: [
        {
          id: 'm-insp-partial-line-1',
          orderId: 'm-insp-partial',
          deviceId: d0.id,
          deviceCode: d0.code,
          deviceName: d0.name,
          standardId: 'eq-std-demo',
          standardName: '点检日方案',
          status: '已完成',
          executor: '张三',
          executedAt: `${d1Date} 09:00:00`,
          results: [
            { itemId: 'ci-1', name: '急停按钮有效', conclusion: '正常', ok: true, value: '', note: '' },
          ],
          sheetConclusion: '正常',
          remark: '',
          disposition: '',
          repairOrderId: '',
          repairOrderNo: '',
        },
        {
          id: 'm-insp-partial-line-2',
          orderId: 'm-insp-partial',
          deviceId: d1.id,
          deviceCode: d1.code,
          deviceName: d1.name,
          standardId: 'eq-std-demo',
          standardName: '点检日方案',
          status: '待执行',
          executor: '',
          executedAt: '',
          results: [],
          sheetConclusion: '',
          remark: '',
          disposition: '',
          repairOrderId: '',
          repairOrderNo: '',
        },
      ],
    },
    // 点检 · 已完成正常
    checkOrder({
      id: 'm-insp-done',
      bizScope: '点检',
      planDate: d2Date,
      device: d0,
      status: '已完成',
      lineStatus: '已完成',
      executor: '张三',
      sheetConclusion: '正常',
      results: CHECK_ITEMS.map((it) => ({
        itemId: it.id,
        name: it.name,
        conclusion: '正常',
        ok: true,
        value: it.checkType === '数值' ? '42' : '',
        note: '',
      })),
    }),
    // 点检 · 异常
    checkOrder({
      id: 'm-insp-abnormal',
      bizScope: '点检',
      planDate: d3Date,
      device: d0,
      status: '已完成',
      lineStatus: '异常',
      executor: '张三',
      sheetConclusion: '异常',
      results: [
        { itemId: 'ci-1', name: '急停按钮有效', conclusion: '正常', ok: true, value: '', note: '' },
        {
          itemId: 'ci-2',
          name: '润滑油位',
          conclusion: '异常',
          ok: false,
          value: '',
          note: '油位偏低',
        },
      ],
    }),
    // 点检 · 待观察
    checkOrder({
      id: 'm-insp-watch',
      bizScope: '点检',
      planDate: d3Date,
      device: d1,
      status: '已完成',
      lineStatus: '待观察',
      executor: '张三',
      sheetConclusion: '待观察',
      results: [
        {
          itemId: 'ci-3',
          name: '主轴温升',
          conclusion: '待观察',
          ok: false,
          value: '58',
          note: '接近上限，继续观察',
        },
      ],
    }),
    // 点检 · 作废
    checkOrder({
      id: 'm-insp-void',
      bizScope: '点检',
      planDate: todayOffset(-4),
      device: d0,
      status: '已作废',
      lineStatus: '作废',
      executor: '张三',
    }),
    // 巡检 · 待执行（班组：加工小组，张三/李四可见）
    checkOrder({
      id: 'm-pat-pending',
      bizScope: '巡检',
      planDate: d0Date,
      device: d1,
      status: '待执行',
      lineStatus: '待执行',
      assignType: 'group',
      groupId: 'eg-1',
      groupName: '加工小组',
      executor: '',
    }),
    // 巡检 · 已完成
    checkOrder({
      id: 'm-pat-done',
      bizScope: '巡检',
      planDate: d2Date,
      device: d1,
      status: '已完成',
      lineStatus: '已完成',
      assignType: 'group',
      groupId: 'eg-1',
      groupName: '加工小组',
      executor: '张三',
      sheetConclusion: '正常',
      results: CHECK_ITEMS.map((it) => ({
        itemId: it.id,
        name: it.name,
        conclusion: '正常',
        ok: true,
        value: '',
        note: '',
      })),
    }),
    // 巡检 · 异常
    checkOrder({
      id: 'm-pat-abnormal',
      bizScope: '巡检',
      planDate: d3Date,
      device: d2,
      status: '已完成',
      lineStatus: '异常',
      assignType: 'group',
      groupId: 'eg-1',
      groupName: '加工小组',
      executor: '张三',
      sheetConclusion: '维修',
      results: [
        {
          itemId: 'ci-1',
          name: '急停按钮有效',
          conclusion: '异常',
          ok: false,
          value: '',
          note: '急停失效',
        },
      ],
    }),
  ]

  const maintainOrders = [
    maintainOrder({
      id: 'm-main-pending',
      planDate: d0Date,
      device: d0,
      status: '待执行',
      lineStatus: '待执行',
      executor: '张三',
      items: MAINTAIN_ITEMS_SNAP.map((it) => ({ ...it, done: false })),
    }),
    maintainOrder({
      id: 'm-main-done',
      planDate: d2Date,
      device: d0,
      status: '已完成',
      lineStatus: '已完成',
      executor: '张三',
      items: MAINTAIN_ITEMS_SNAP.map((it) => ({ ...it, done: true })),
    }),
    maintainOrder({
      id: 'm-main-abnormal',
      planDate: d3Date,
      device: d0,
      status: '已完成',
      lineStatus: '异常',
      executor: '张三',
      items: MAINTAIN_ITEMS_SNAP.map((it) => ({ ...it, done: true })),
    }),
    maintainOrder({
      id: 'm-main-void',
      planDate: todayOffset(-5),
      device: d1,
      status: '已作废',
      lineStatus: '作废',
      executor: '张三',
      items: MAINTAIN_ITEMS_SNAP.map((it) => ({ ...it, done: false })),
    }),
  ]

  const repairOrders = [
    repairOrder({
      id: 'm-rep-pending',
      orderNo: `WX${d0Date.replace(/-/g, '')}01`,
      device: d0,
      status: '待派工',
      handler: '',
      source: '点检异常',
      faultDesc: '主轴异响，待接单处理',
      reportedAt: `${d0Date} 08:20:00`,
    }),
    repairOrder({
      id: 'm-rep-doing',
      orderNo: `WX${d1Date.replace(/-/g, '')}02`,
      device: d2,
      status: '维修中',
      handler: '张三',
      source: '人工报修',
      faultDesc: '行车限位开关失灵',
      reportedAt: `${d1Date} 14:00:00`,
    }),
    repairOrder({
      id: 'm-rep-accept',
      orderNo: `WX${d2Date.replace(/-/g, '')}03`,
      device: d1,
      status: '待验收',
      handler: '张三',
      source: '保养异常',
      faultDesc: '液压油渗漏已更换密封圈',
      result: '已更换密封并试机正常',
      reportedAt: `${d2Date} 09:00:00`,
    }),
    repairOrder({
      id: 'm-rep-closed',
      orderNo: `WX${d3Date.replace(/-/g, '')}04`,
      device: d0,
      status: '已完成',
      handler: '李四',
      source: '巡检异常',
      faultDesc: '防护罩松动已紧固',
      result: '紧固完毕，验收通过',
      reportedAt: `${d3Date} 16:00:00`,
    }),
  ]

  return {
    categories: [
      { id: 'eq-cat-1', code: 'C01', name: '生产设备', parentId: null, level: 1 },
      { id: 'eq-cat-2', code: 'C0101', name: '机加工设备', parentId: 'eq-cat-1', level: 2 },
    ],
    devices: DEVICES,
    inspectionItems: CHECK_ITEMS.map((it, i) => ({
      ...it,
      code: `JC-0${i + 1}`,
      part: '',
      method: '目视',
    })),
    standards: [
      {
        id: 'eq-std-demo',
        code: 'IS-DEMO',
        name: '点检日方案',
        category: '机加工设备',
        enabled: true,
        items: CHECK_ITEMS,
        itemIds: CHECK_ITEMS.map((i) => i.id),
      },
    ],
    inspectionTasks,
    maintainItems: MAINTAIN_ITEMS_SNAP.map((it) => ({
      id: it.id,
      code: it.id.toUpperCase(),
      name: it.name,
      maintainType: it.maintainType,
      content: it.standardText,
      hours: it.hours,
      spare: it.spare,
    })),
    maintainPlans: [],
    maintainOrders,
    repairOrders,
    schedules: [],
    scheduleLogs: [],
    calendarDays: {},
    calendarPolicy: null,
  }
}
