/**
 * 备件主数据：优先读 WEB 同源 Storage，否则用演示清单
 */
const DATA_KEY = 'i_doms_equipment_spare_parts_data_v1'

const FALLBACK_PARTS = [
  {
    id: 'eq-sp-1',
    code: 'BJ001',
    name: '切削液',
    spec: '水溶性',
    material: '合成液',
    unit: 'L',
    status: '启用',
  },
  {
    id: 'eq-sp-2',
    code: 'BJ002',
    name: '导电嘴',
    spec: '1.0mm',
    material: '紫铜',
    unit: '个',
    status: '启用',
  },
  {
    id: 'eq-sp-3',
    code: 'BJ003',
    name: '锂基脂 EP2',
    spec: 'EP2',
    material: '锂基',
    unit: 'kg',
    status: '启用',
  },
  {
    id: 'eq-sp-4',
    code: 'BJ004',
    name: '轴承',
    spec: '6205-2RS',
    material: '轴承钢',
    unit: '套',
    status: '启用',
  },
  {
    id: 'eq-sp-5',
    code: 'BJ005',
    name: '液压油',
    spec: '46#',
    material: '矿物油',
    unit: 'L',
    status: '启用',
  },
  {
    id: 'eq-sp-6',
    code: 'BJ006',
    name: '密封圈',
    spec: '通用',
    material: '丁腈橡胶',
    unit: '个',
    status: '启用',
  },
]

function readStorageParts() {
  try {
    const raw = uni.getStorageSync(DATA_KEY)
    if (!raw) return null
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (Array.isArray(parsed) && parsed.length) return parsed
  } catch {
    /* ignore */
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(DATA_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length) return parsed
      }
    }
  } catch {
    /* ignore */
  }
  return null
}

export function formatSparePartLabel(part) {
  if (!part) return ''
  const code = part.code || ''
  const name = part.name || ''
  const spec = part.spec ? ` / ${part.spec}` : ''
  return `${code} ${name}${spec}`.trim()
}

/** 启用且未归档的备件（完工选择器用） */
export function listEnabledSparePartsForPick() {
  const stored = readStorageParts()
  const list = (stored && stored.length ? stored : FALLBACK_PARTS).filter(
    (p) => !p.archived && (p.status || '启用') !== '停用',
  )
  return list.map((p) => ({
    id: p.id,
    code: p.code || '',
    name: p.name || '',
    spec: p.spec || '',
    material: p.material || '',
    unit: p.unit || '个',
    label: formatSparePartLabel(p),
  }))
}

export function getSparePartById(id) {
  const pid = String(id || '').trim()
  if (!pid) return null
  return listEnabledSparePartsForPick().find((p) => p.id === pid) || null
}

export function buildSpareUsagesSnapshot(usages = []) {
  return (usages || [])
    .map((u) => {
      const name = u.name || u.sparePartId || '备件'
      return u.qty != null && u.qty !== '' ? `${name}×${u.qty}` : name
    })
    .filter(Boolean)
    .join('；')
}
