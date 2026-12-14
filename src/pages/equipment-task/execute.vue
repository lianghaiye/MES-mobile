<template>
  <view v-if="record" class="exec-page">
    <view class="card header-card">
      <view class="header-top">
        <text class="doc-no">{{ record.orderNo || '—' }}</text>
        <text class="biz-tag">{{ metaTitle }}</text>
      </view>
      <view v-for="row in headerRows" :key="row.label" class="header-row">
        <text class="header-label">{{ row.label }}</text>
        <text class="header-val">{{ row.value }}</text>
      </view>
    </view>

    <!-- 巡检本站：仅当前站点信息 + 扫码（路线总览在上一页） -->
    <view v-if="isPatrolRoute" class="card route-card">
      <view class="route-head">
        <text class="section-title no-margin">本站执行</text>
        <text class="route-progress-text">
          {{ record.routeStopSeq || '—' }}/{{ record.routeStopCount || '—' }}
        </text>
      </view>
      <view class="stop-now">
        <view class="stop-now-main">
          <text class="stop-now-name">{{ record.deviceCode }} {{ record.deviceName }}</text>
          <text class="stop-now-meta">
            {{ record.requireCheckItems ? '填表' : '打卡' }}
            <text v-if="record.routeName"> · {{ record.routeName }}</text>
          </text>
          <text v-if="needScan && scanVerified" class="scan-ok">已确认到站</text>
        </view>
        <button
          v-if="needScan && !scanVerified"
          class="btn-scan"
          size="mini"
          @tap.stop="onScanDevice"
        >
          扫一扫到站
        </button>
      </view>
    </view>

    <!-- 点检 / 巡检 -->
    <template v-if="isCheck">
      <!-- 打卡型：先选正常/异常，备注放下方 -->
      <template v-if="isQuickCheckin">
        <view class="card">
          <text class="section-title">本站结论</text>
          <text class="hint">本站为打卡型：正常可直接提交；异常请登记说明（不必填检查项）。</text>
          <view class="seg">
            <view
              class="seg-item"
              :class="{ active: quickConclusion === '正常' }"
              @tap="quickConclusion = '正常'"
            >
              标记正常
            </view>
            <view
              class="seg-item danger"
              :class="{ active: quickConclusion === '异常' }"
              @tap="quickConclusion = '异常'"
            >
              登记异常
            </view>
          </view>
          <view v-if="quickConclusion === '异常'" class="field" style="margin-top: 20rpx">
            <text class="field-label">异常说明</text>
            <textarea
              v-model="quickNote"
              class="field-textarea"
              placeholder="选填，可描述异常现象"
              :maxlength="200"
            />
            <view class="disposition-block">
              <text class="disposition-label">异常处置</text>
              <view class="radio-row" @tap="disposition = 'repair'">
                <view class="radio" :class="{ on: disposition === 'repair' }" />
                <text>生成维修工单</text>
              </view>
              <view class="radio-row" @tap="disposition = 'watch'">
                <view class="radio" :class="{ on: disposition === 'watch' }" />
                <text>待观察（不转维修）</text>
              </view>
            </view>
          </view>
        </view>
        <view class="card">
          <text class="section-title">填写{{ checkBizLabel }}结果</text>
          <view class="field">
            <text class="field-label">整体备注</text>
            <textarea v-model="remark" class="field-textarea" placeholder="选填" :maxlength="200" />
          </view>
        </view>
      </template>

      <template v-else>
        <view class="card">
        <text class="section-title">检验项目</text>
        <view
          v-for="item in formItems"
          :key="item.id"
          class="inspect-card"
          :class="itemCardClass(item)"
        >
          <view class="inspect-head">
            <view class="inspect-title-wrap">
              <text v-if="item.required" class="req">*</text>
              <text class="inspect-title">{{ item.name }}</text>
            </view>
            <text class="judge-tag" :class="conclusionTagClass(item.conclusion)">
              {{ item.conclusion || '待判定' }}
            </text>
          </view>
          <text class="inspect-std">
            合格标准：{{ item.standard || '未设置（仅记录实测值）' }}
          </text>

          <!-- 人工/选项：下拉选择（对齐 WEB a-select） -->
          <view v-if="item.judgeMode === 'manual' || item.judgeMode === 'option'" class="field">
            <picker
              :range="item.optionLabels"
              :value="optionIndex(item)"
              @change="(e) => onOptionPick(item, e)"
            >
              <view class="picker-box">
                <text :class="{ placeholder: !item.optionValue }">
                  {{ item.optionValue || `请选择${item.name}` }}
                </text>
                <text class="picker-arrow">▾</text>
              </view>
            </picker>
          </view>

          <!-- 数值区间：实测值（对齐 WEB a-input-number） -->
          <view v-else-if="item.judgeMode === 'range'" class="field value-row">
            <input
              v-model="item.value"
              class="field-input flex-1"
              type="digit"
              placeholder="请输入实测值"
              @input="() => syncItemConclusion(item)"
            />
            <text v-if="item.unit" class="unit">{{ item.unit }}</text>
          </view>

          <view v-else class="muted-record">仅记录说明</view>

          <view class="field">
            <text class="field-label">说明</text>
            <input
              v-model="item.note"
              class="field-input"
              :placeholder="notePlaceholder(item.conclusion)"
            />
          </view>
        </view>

        <view class="card conclusion-card" :class="sheetBoxClass">
          <view class="conclusion-head">
            <text class="section-title no-margin">整单结论</text>
            <text class="judge-tag" :class="sheetTagClass">{{ sheetConclusionLabel }}</text>
          </view>
          <text class="conclusion-hint">{{ sheetConclusion.reason }}</text>
          <text class="conclusion-sub">
            无需手选，系统根据检查项结论自动汇总为正常/待观察/异常；单项异常即可处置下游。
          </text>

          <view v-if="hasAbnormal" class="disposition-block">
            <text class="disposition-label">异常处置</text>
            <view class="radio-row" @tap="disposition = 'repair'">
              <view class="radio" :class="{ on: disposition === 'repair' }" />
              <text>生成维修工单</text>
            </view>
            <view class="radio-row" @tap="disposition = 'watch'">
              <view class="radio" :class="{ on: disposition === 'watch' }" />
              <text>待观察（不转维修）</text>
            </view>
            <template v-if="disposition === 'repair'">
              <view class="check-row" @tap="affectProduction = !affectProduction">
                <view class="checkbox" :class="{ on: affectProduction }" />
                <text>影响生产</text>
              </view>
              <view class="check-row" @tap="severeAbnormal = !severeAbnormal">
                <view class="checkbox" :class="{ on: severeAbnormal }" />
                <text>严重异常（设备改「故障」）</text>
              </view>
            </template>
            <text class="hint">
              「生成维修工单」与「待观察」互斥。选待观察：整单按待观察闭环，不转维修、不改设备状态。
            </text>
          </view>
        </view>
      </view>
        <view class="card">
          <text class="section-title">填写{{ checkBizLabel }}结果</text>
          <view class="field">
            <text class="field-label">整体备注</text>
            <textarea v-model="remark" class="field-textarea" placeholder="选填" :maxlength="200" />
          </view>
        </view>
      </template>
    </template>

    <!-- 保养（对齐 WEB：保养完成 / 发现异常 + 三种处置） -->
    <template v-else-if="isMaintain">
      <view class="card">
        <text class="section-title">保养项目</text>
        <view v-for="item in maintainItems" :key="item.id" class="switch-row">
          <text>{{ item.name }}</text>
          <switch
            :checked="item.done"
            color="#1677ff"
            @change="(e) => (item.done = !!e.detail.value)"
          />
        </view>
      </view>
      <view class="card">
        <text class="section-title">保养结果</text>
        <view class="seg">
          <view
            class="seg-item"
            :class="{ active: maintainResultMode === 'ok' }"
            @tap="maintainResultMode = 'ok'"
          >
            保养完成
          </view>
          <view
            class="seg-item danger"
            :class="{ active: maintainResultMode === 'abnormal' }"
            @tap="maintainResultMode = 'abnormal'"
          >
            发现异常
          </view>
        </view>
        <view v-if="maintainResultMode === 'abnormal'" class="disposition-block">
          <text class="disposition-label">请选择异常处置（可不转维修）</text>
          <view
            v-for="opt in MAINTAIN_ABNORMAL_DISPOSITION_OPTIONS"
            :key="opt.value"
            class="radio-row"
            @tap="maintainDisposition = opt.value"
          >
            <view class="radio" :class="{ on: maintainDisposition === opt.value }" />
            <text>{{ opt.label }}</text>
          </view>
          <view class="field" style="margin-top: 12rpx">
            <text class="field-label">
              <text
                v-if="maintainDisposition === MAINTAIN_ABNORMAL_DISPOSITION.REPAIR"
                class="req"
              >*</text>
              异常描述
            </text>
            <textarea
              v-model="faultDesc"
              class="field-textarea"
              :placeholder="
                maintainDisposition === MAINTAIN_ABNORMAL_DISPOSITION.REPAIR
                  ? '请描述异常现象（转维修必填）'
                  : '请描述异常现象（选填）'
              "
              :maxlength="200"
            />
          </view>
        </view>
      </view>
      <view class="card">
        <view class="field">
          <text class="field-label">备注</text>
          <textarea v-model="remark" class="field-textarea" placeholder="选填" :maxlength="200" />
        </view>
      </view>
    </template>

    <!-- 维修 -->
    <template v-else-if="isRepair">
      <view class="card">
        <text class="section-title">故障描述</text>
        <text class="val-block">{{ record.faultDesc || '—' }}</text>
      </view>
      <view v-if="record.status === '待派工'" class="card">
        <text class="hint">请先接单后再填写处理结果</text>
        <button class="btn-claim" @tap="onClaim">接单</button>
      </view>
      <view v-else class="card">
        <view class="field">
          <text class="field-label"><text class="req">*</text>处理结果</text>
          <view class="result-presets">
            <text
              v-for="item in REPAIR_RESULT_PRESETS"
              :key="item"
              class="result-preset"
              :class="{ on: isResultPresetActive(item) }"
              @tap="applyResultPreset(item)"
            >
              {{ item }}
            </text>
          </view>
          <textarea
            v-model="repairResult"
            class="field-textarea"
            placeholder="可点选上方常见情况，或自行填写"
            :maxlength="500"
          />
        </view>
        <view class="field">
          <text class="field-label">备件消耗</text>
          <view v-for="(row, idx) in spareUsageRows" :key="row.key" class="spare-card">
            <view class="spare-card-main">
              <view class="spare-card-info">
                <text class="spare-name">{{ row.name || row.label || '备件' }}</text>
                <text class="spare-meta">
                  规格型号：{{ row.spec || '—' }}　材质：{{ row.material || '—' }}
                </text>
              </view>
              <text class="spare-remove" @tap="removeSpareRow(idx)">删除</text>
            </view>
            <view class="spare-qty-row">
              <text class="spare-qty-label">用量</text>
              <input
                v-model="row.qtyText"
                class="field-input spare-qty"
                type="digit"
                placeholder="用量"
              />
              <text class="spare-unit">{{ row.unit || '—' }}</text>
            </view>
          </view>
          <button class="btn-add-spare" size="mini" @tap="openSparePicker">+ 添加备件</button>
        </view>
        <view class="field">
          <text class="field-label">备注</text>
          <textarea v-model="remark" class="field-textarea" placeholder="选填" :maxlength="200" />
        </view>
      </view>
    </template>

    <view class="footer">
      <button
        class="btn-primary"
        type="primary"
        :loading="submitting"
        :disabled="repairClaimOnly"
        @tap="onSubmit"
      >
        {{ submitText }}
      </button>
    </view>
  </view>
  <view v-else class="empty">
    <text>任务不存在、已执行或无权操作</text>
  </view>

  <SparePartPicker
    v-if="sparePickerOpen"
    :exclude-ids="spareSelectedIds"
    @close="sparePickerOpen = false"
    @select="onSparePartsPicked"
  />
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import SparePartPicker from '@/components/equipment/SparePartPicker.vue'
import {
  MAINTAIN_ABNORMAL_DISPOSITION,
  MAINTAIN_ABNORMAL_DISPOSITION_OPTIONS,
} from '@/constants/equipmentMaintain'
import { REPAIR_RESULT_PRESETS } from '@/constants/equipmentRepairPresets'
import {
  EQ_BIZ_TYPE,
  getEqBizTypeMeta,
  getEquipmentTaskById,
  listPatrolRouteProgress,
  submitCheckTask,
  submitMaintainTask,
  claimRepairOrder,
  finishRepairOrderMobile,
  isLinePending,
} from '@/mock/equipmentTask'
import {
  CHECK_ITEM_CONCLUSION,
  getCheckItemJudgeMeta,
  resolveCheckItemConclusion,
  emptyCheckItemDraft,
  isItemFilled,
  conclusionTagClass,
} from '@/utils/equipmentCheckJudge'
import { parseDeviceQrPayload } from '@/utils/equipmentDeviceQr'
import {
  getSparePartById,
  buildSpareUsagesSnapshot,
} from '@/utils/equipmentSpareParts'

const id = ref('')
const bizType = ref(EQ_BIZ_TYPE.INSPECTION)
const record = ref(null)
const submitting = ref(false)
const nextPendingId = ref('')
const scanVerified = ref(false)
/** 从路线总览进入：提交后回总览 / 进下一站 */
const fromRoute = ref(false)
const routeOrderId = ref('')

const formItems = ref([])
const maintainItems = ref([])
const disposition = ref('repair')
const affectProduction = ref(false)
const severeAbnormal = ref(false)
/** 保养：ok | abnormal（对齐 WEB） */
const maintainResultMode = ref('ok')
const maintainDisposition = ref(MAINTAIN_ABNORMAL_DISPOSITION.HANDLED)
const faultDesc = ref('')
const remark = ref('')
const repairResult = ref('')
const selectedResultPresets = ref([])
const spareUsageRows = ref([])
const sparePickerOpen = ref(false)
const quickConclusion = ref('正常')
const quickNote = ref('')

const spareSelectedIds = computed(() =>
  spareUsageRows.value.map((r) => r.sparePartId).filter(Boolean),
)

const repairPresetSet = new Set(REPAIR_RESULT_PRESETS)

function splitResultParts(text) {
  return String(text || '')
    .split(/[；;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function isResultPresetActive(item) {
  return selectedResultPresets.value.includes(item)
}

function applyResultPreset(item) {
  const list = selectedResultPresets.value.slice()
  const idx = list.indexOf(item)
  if (idx >= 0) list.splice(idx, 1)
  else list.push(item)
  selectedResultPresets.value = list
}

function hydrateResultPresets(row) {
  const saved = Array.isArray(row?.resultPresets)
    ? row.resultPresets.map((s) => String(s || '').trim()).filter((s) => repairPresetSet.has(s))
    : []
  if (saved.length) return saved
  return splitResultParts(row?.result).filter((p) => repairPresetSet.has(p))
}

function freeResultText(row, presets) {
  const raw = String(row?.result || '').trim()
  if (!raw) return ''
  if (Array.isArray(row?.resultPresets) && row.resultPresets.length) return raw
  const hit = new Set(presets)
  return splitResultParts(raw)
    .filter((p) => !hit.has(p))
    .join('；')
}

function newSpareRow(partial = {}) {
  const part = partial.sparePartId ? getSparePartById(partial.sparePartId) : null
  return {
    key: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sparePartId: part?.id || partial.sparePartId || '',
    label: part?.label || '',
    unit: part?.unit || partial.unit || '',
    name: part?.name || partial.name || '',
    code: part?.code || partial.code || '',
    spec: part?.spec || partial.spec || '',
    material: part?.material || partial.material || '',
    qtyText: partial.qty != null ? String(partial.qty) : '1',
  }
}

function openSparePicker() {
  sparePickerOpen.value = true
}

function onSparePartsPicked(parts = []) {
  const exist = new Set(spareSelectedIds.value)
  ;(parts || []).forEach((p) => {
    if (!p?.id || exist.has(p.id)) return
    spareUsageRows.value.push(
      newSpareRow({
        sparePartId: p.id,
        name: p.name,
        code: p.code,
        spec: p.spec,
        material: p.material,
        unit: p.unit,
        qty: 1,
      }),
    )
    exist.add(p.id)
  })
  sparePickerOpen.value = false
}

function removeSpareRow(idx) {
  spareUsageRows.value.splice(idx, 1)
}

function buildSpareUsagesPayload() {
  const usages = []
  for (const row of spareUsageRows.value) {
    if (!row.sparePartId) continue
    const qty = Number(row.qtyText)
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, message: '请填写有效的备件用量' }
    }
    usages.push({
      sparePartId: row.sparePartId,
      name: row.name || row.label,
      code: row.code || '',
      spec: row.spec || '',
      material: row.material || '',
      unit: row.unit || '',
      qty,
    })
  }
  return {
    ok: true,
    spareUsages: usages,
    spareParts: buildSpareUsagesSnapshot(usages),
  }
}

const isCheck = computed(
  () => bizType.value === EQ_BIZ_TYPE.INSPECTION || bizType.value === EQ_BIZ_TYPE.PATROL,
)
const isMaintain = computed(() => bizType.value === EQ_BIZ_TYPE.MAINTAIN)
const isRepair = computed(() => bizType.value === EQ_BIZ_TYPE.REPAIR)
const isPatrolRoute = computed(
  () => bizType.value === EQ_BIZ_TYPE.PATROL && !!record.value?.routeId,
)
/** 巡检路线打卡站 */
const isQuickCheckin = computed(
  () => isPatrolRoute.value && record.value?.requireCheckItems !== true,
)
const needScan = computed(
  () => isPatrolRoute.value && record.value?.requireScan !== false,
)

const metaTitle = computed(() => getEqBizTypeMeta(bizType.value)?.title || '设备任务')
const checkBizLabel = computed(() =>
  bizType.value === EQ_BIZ_TYPE.PATROL ? '巡检' : '点检',
)

const hasAbnormal = computed(() =>
  formItems.value.some((i) => i.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL),
)

const sheetConclusion = computed(() => {
  const list = formItems.value
  if (!list.length) return { status: 'pending', reason: '暂无检查项，结论待判定' }
  const incomplete = list.filter((it) => it.required !== false && !isItemFilled(it, it))
  if (incomplete.length) {
    return {
      status: 'pending',
      reason: `检查项尚未全部录入完成，结论待自动判定（缺 ${incomplete.length} 项）`,
    }
  }
  if (list.some((i) => i.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL)) {
    return {
      status: 'abnormal',
      reason: '存在异常项，整单自动判定为「异常」；可在下方选择异常处置',
    }
  }
  if (list.some((i) => i.conclusion === CHECK_ITEM_CONCLUSION.WATCH)) {
    return {
      status: 'watch',
      reason: '存在待观察项，整单自动判定为「待观察」',
    }
  }
  return {
    status: 'ok',
    reason: '检查项均正常，整单自动判定为「正常」',
  }
})

const sheetConclusionLabel = computed(() => {
  const s = sheetConclusion.value.status
  if (s === 'ok') return '正常'
  if (s === 'abnormal') return '异常'
  if (s === 'watch') return '待观察'
  return '待判定'
})

const sheetTagClass = computed(() => conclusionTagClass(sheetConclusionLabel.value === '待判定' ? '' : sheetConclusionLabel.value))

const sheetBoxClass = computed(() => {
  const s = sheetConclusion.value.status
  if (s === 'ok') return 'is-pass'
  if (s === 'abnormal') return 'is-fail'
  if (s === 'watch') return 'is-watch'
  return 'is-pending'
})

const repairClaimOnly = computed(
  () => isRepair.value && record.value?.status === '待派工',
)

const submitText = computed(() => {
  if (isRepair.value) {
    if (record.value?.status === '待派工') return '请先接单'
    return '提交完工'
  }
  if (isMaintain.value) return '提交保养'
  if (isQuickCheckin.value) return '确认并返回'
  if (bizType.value === EQ_BIZ_TYPE.PATROL) return '确认并返回'
  return '提交点检'
})

const headerRows = computed(() => {
  const r = record.value
  if (!r) return []
  if (isRepair.value) {
    return [
      { label: '设备', value: `${r.deviceCode || ''} ${r.deviceName || ''}`.trim() || '—' },
      { label: '来源', value: r.source || '—' },
      { label: '状态', value: r.status || '—' },
    ]
  }
  const rows = [
    { label: '设备', value: `${r.deviceCode || ''} ${r.deviceName || ''}`.trim() || '—' },
    { label: '计划日期', value: r.planDate || '—' },
  ]
  if (isPatrolRoute.value) {
    rows.push({ label: '路线', value: r.routeName || '—' })
    rows.push({
      label: '本站',
      value: `${r.routeStopSeq || '—'}/${r.routeStopCount || '—'} · ${
        r.requireCheckItems ? '填表' : '打卡'
      }`,
    })
  } else {
    rows.push({ label: '方案', value: r.planName || r.standardName || '—' })
  }
  if (!isPatrolRoute.value && isCheck.value) {
    rows.push({ label: '执行状态', value: r.status || '—' })
  }
  if (isPatrolRoute.value && r.requireCheckItems) {
    rows.push({ label: '方案', value: r.planName || r.standardName || '—' })
  }
  return rows
})

watch(hasAbnormal, (v) => {
  if (!v) {
    disposition.value = 'repair'
    affectProduction.value = false
    severeAbnormal.value = false
  }
})

watch(disposition, (v) => {
  if (v !== 'repair') {
    affectProduction.value = false
    severeAbnormal.value = false
  }
})

function itemCardClass(item) {
  if (item.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL) return 'is-fail'
  if (item.conclusion === CHECK_ITEM_CONCLUSION.WATCH) return 'is-watch'
  if (item.conclusion === CHECK_ITEM_CONCLUSION.OK && isItemFilled(item, item)) return 'is-pass'
  return ''
}

function notePlaceholder(conclusion) {
  if (conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL) return '异常现象说明（必填）'
  if (conclusion === CHECK_ITEM_CONCLUSION.WATCH) return '待观察说明（必填）'
  return '备注'
}

function optionIndex(item) {
  const idx = (item.optionLabels || []).indexOf(item.optionValue)
  return idx >= 0 ? idx : 0
}

function syncItemConclusion(item) {
  item.conclusion = resolveCheckItemConclusion(item, item)
}

function onOptionPick(item, e) {
  const idx = Number(e.detail.value)
  const label = item.optionLabels[idx]
  item.optionValue = label || ''
  syncItemConclusion(item)
}

function refreshRouteProgress(orderId, lineId) {
  if (!orderId || bizType.value !== EQ_BIZ_TYPE.PATROL) {
    nextPendingId.value = ''
    return
  }
  const prog = listPatrolRouteProgress(orderId, lineId)
  nextPendingId.value = prog.nextPendingId || ''
}

function openRouteOverview() {
  const oid = routeOrderId.value || record.value?.orderId
  if (!oid) {
    uni.navigateBack({ delta: 1 })
    return
  }
  uni.redirectTo({
    url: `/pages/equipment-task/patrol-route?orderId=${oid}`,
  })
}

function onScanDevice() {
  uni.scanCode({
    onlyFromCamera: false,
    scanType: ['qrCode', 'barCode'],
    success: (res) => {
      const parsed = parseDeviceQrPayload(res?.result)
      if (!parsed.ok) {
        uni.showToast({ title: parsed.message || '无法识别', icon: 'none' })
        return
      }
      const expect = String(record.value?.deviceCode || '')
        .trim()
        .toLowerCase()
      if (String(parsed.code).trim().toLowerCase() !== expect) {
        uni.showToast({
          title: `设备不匹配，应为 ${record.value?.deviceCode || ''}`,
          icon: 'none',
          duration: 2500,
        })
        return
      }
      scanVerified.value = true
      uni.showToast({ title: '到站确认成功', icon: 'success' })
    },
    fail: (err) => {
      if (/cancel/i.test(err?.errMsg || '')) return
      uni.showModal({
        title: '请输入本站设备编码',
        editable: true,
        placeholderText: record.value?.deviceCode || '设备编码',
        success: (r) => {
          if (!r.confirm) return
          const parsed = parseDeviceQrPayload(r.content || '')
          const expect = String(record.value?.deviceCode || '')
            .trim()
            .toLowerCase()
          if (!parsed.ok || String(parsed.code).trim().toLowerCase() !== expect) {
            uni.showToast({ title: '设备编码不匹配', icon: 'none' })
            return
          }
          scanVerified.value = true
          uni.showToast({ title: '到站确认成功', icon: 'success' })
        },
      })
    },
  })
}

function backToRouteOverview() {
  // 从总览进入：返回上一页；否则（如扫码直达）redirect 到总览，避免栈里缺总览页
  if (fromRoute.value) {
    uni.navigateBack({ delta: 1 })
    return
  }
  openRouteOverview()
}

function goNextStopOrBack() {
  const nextId = nextPendingId.value
  const oid = routeOrderId.value || record.value?.orderId
  const useRouteFlow =
    bizType.value === EQ_BIZ_TYPE.PATROL && (fromRoute.value || !!record.value?.routeId) && oid

  if (useRouteFlow && nextId) {
    uni.showModal({
      title: '本站已完成',
      content: '是否继续下一站？',
      confirmText: '下一站',
      cancelText: '返回路线',
      success: (r) => {
        if (r.confirm) {
          uni.redirectTo({
            url: `/pages/equipment-task/execute?id=${nextId}&bizType=${encodeURIComponent(
              EQ_BIZ_TYPE.PATROL,
            )}&from=${fromRoute.value ? 'route' : ''}&orderId=${oid}`,
          })
          return
        }
        backToRouteOverview()
      },
    })
    return
  }
  if (useRouteFlow) {
    setTimeout(() => backToRouteOverview(), 400)
    return
  }
  setTimeout(() => {
    uni.navigateBack({ delta: 1 })
  }, 400)
}

function load() {
  const row = getEquipmentTaskById(bizType.value, id.value)
  if (!row || !isLinePending(row, bizType.value)) {
    record.value = null
    return
  }
  record.value = row
  scanVerified.value = false
  quickConclusion.value = '正常'
  quickNote.value = ''
  refreshRouteProgress(row.orderId, row.id)
  const meta = getEqBizTypeMeta(bizType.value)
  const titleMap = {
    [EQ_BIZ_TYPE.INSPECTION]: '执行点检',
    [EQ_BIZ_TYPE.PATROL]: row.routeStopSeq
      ? `巡检站点 ${row.routeStopSeq}/${row.routeStopCount || '—'}`
      : '执行巡检',
    [EQ_BIZ_TYPE.MAINTAIN]: '执行保养',
    [EQ_BIZ_TYPE.REPAIR]: '处理维修',
  }
  uni.setNavigationBarTitle({
    title: titleMap[bizType.value] || meta?.title || '执行任务',
  })

  if (isCheck.value) {
    disposition.value = 'repair'
    affectProduction.value = false
    severeAbnormal.value = false
    remark.value = ''
    formItems.value = (row.items || []).map((it) => {
      const metaJ = getCheckItemJudgeMeta(it)
      const draft = emptyCheckItemDraft(it)
      return {
        ...it,
        judgeMode: metaJ.mode,
        optionLabels: metaJ.options.map((o) => o.label),
        optionValue: draft.optionValue,
        conclusion: draft.conclusion,
        value: draft.value,
        note: draft.note,
      }
    })
  }
  if (isMaintain.value) {
    maintainItems.value = (row.items || []).map((it) => ({
      id: it.id,
      name: it.name,
      done: it.done !== false,
    }))
    remark.value = row.remark || ''
    if (row.status === '异常') {
      maintainResultMode.value = 'abnormal'
      maintainDisposition.value = row.disposition || MAINTAIN_ABNORMAL_DISPOSITION.HANDLED
      faultDesc.value = row.abnormalDesc || ''
    } else {
      maintainResultMode.value = 'ok'
      maintainDisposition.value = MAINTAIN_ABNORMAL_DISPOSITION.HANDLED
      faultDesc.value = ''
    }
  }
  if (isRepair.value) {
    const presets = hydrateResultPresets(row)
    selectedResultPresets.value = presets
    repairResult.value = freeResultText(row, presets)
    remark.value = row.remark || ''
    const usages = Array.isArray(row.spareUsages) ? row.spareUsages : []
    spareUsageRows.value = usages.length
      ? usages.map((u) =>
          newSpareRow({
            sparePartId: u.sparePartId,
            qty: u.qty,
            name: u.name,
            code: u.code,
            spec: u.spec,
            material: u.material,
            unit: u.unit,
          }),
        )
      : []
  }
}

async function onClaim() {
  const res = claimRepairOrder(id.value)
  if (!res.ok) {
    uni.showToast({ title: res.message || '接单失败', icon: 'none' })
    return
  }
  uni.showToast({ title: '已接单', icon: 'success' })
  load()
}

async function onSubmit() {
  if (submitting.value || repairClaimOnly.value) return
  if (needScan.value && !scanVerified.value) {
    uni.showToast({ title: '请先扫码确认到站', icon: 'none' })
    return
  }
  submitting.value = true
  try {
    let res
    if (isCheck.value) {
      if (isQuickCheckin.value) {
        const isAbn = quickConclusion.value === '异常'
        res = submitCheckTask(id.value, {
          quickMode: true,
          quickConclusion: quickConclusion.value,
          quickNote: quickNote.value,
          markAsWatch: isAbn && disposition.value === 'watch',
          createRepair: isAbn && disposition.value === 'repair',
          affectProduction: false,
          severeAbnormal: false,
          remark: remark.value,
        })
      } else {
        for (const item of formItems.value) {
          syncItemConclusion(item)
          const metaJ = getCheckItemJudgeMeta(item)
          if (metaJ.mode === 'range' && !String(item.value ?? '').trim()) {
            uni.showToast({ title: `请填写「${item.name}」实测值`, icon: 'none' })
            return
          }
          if (
            (metaJ.mode === 'manual' || metaJ.mode === 'option') &&
            !String(item.optionValue || '').trim()
          ) {
            uni.showToast({ title: `请选择「${item.name}」结论`, icon: 'none' })
            return
          }
          if (
            (item.conclusion === CHECK_ITEM_CONCLUSION.ABNORMAL ||
              item.conclusion === CHECK_ITEM_CONCLUSION.WATCH) &&
            !String(item.note || '').trim()
          ) {
            uni.showToast({ title: `请填写「${item.name}」说明`, icon: 'none' })
            return
          }
        }
        const results = {}
        formItems.value.forEach((it) => {
          results[it.id] = {
            conclusion: it.conclusion,
            optionValue: it.optionValue,
            value: it.value,
            note: it.note,
            ok: it.conclusion === CHECK_ITEM_CONCLUSION.OK,
          }
        })
        const markAsWatch = hasAbnormal.value && disposition.value === 'watch'
        const doRepair = hasAbnormal.value && disposition.value === 'repair'
        res = submitCheckTask(id.value, {
          results,
          markAsWatch,
          createRepair: doRepair,
          affectProduction: doRepair ? affectProduction.value : false,
          severeAbnormal: doRepair ? severeAbnormal.value : false,
          remark: remark.value,
        })
      }
    } else if (isMaintain.value) {
      const hasAbnormal = maintainResultMode.value === 'abnormal'
      if (hasAbnormal && !maintainDisposition.value) {
        uni.showToast({ title: '请选择异常处置方式', icon: 'none' })
        return
      }
      if (
        hasAbnormal &&
        maintainDisposition.value === MAINTAIN_ABNORMAL_DISPOSITION.REPAIR &&
        !String(faultDesc.value || '').trim()
      ) {
        uni.showToast({ title: '转维修时请填写异常描述', icon: 'none' })
        return
      }
      const doneMap = {}
      maintainItems.value.forEach((it) => {
        doneMap[it.id] = !!it.done
      })
      res = submitMaintainTask(id.value, {
        doneMap,
        hasAbnormal,
        abnormalDisposition: hasAbnormal ? maintainDisposition.value : '',
        faultDesc: faultDesc.value,
        remark: remark.value,
      })
    } else if (isRepair.value) {
      const presets = (selectedResultPresets.value || [])
        .map((s) => String(s || '').trim())
        .filter((s) => repairPresetSet.has(s))
      const resultText = String(repairResult.value || '').trim()
      if (!presets.length && !resultText) {
        uni.showToast({ title: '请点选处理结果项或填写处理结果', icon: 'none' })
        return
      }
      const sparePayload = buildSpareUsagesPayload()
      if (!sparePayload.ok) {
        uni.showToast({ title: sparePayload.message, icon: 'none' })
        return
      }
      res = finishRepairOrderMobile(id.value, {
        resultPresets: presets,
        result: resultText,
        spareUsages: sparePayload.spareUsages,
        spareParts: sparePayload.spareParts,
        remark: remark.value,
      })
    }
    if (!res?.ok) {
      uni.showToast({ title: res?.message || '提交失败', icon: 'none' })
      return
    }
    // 刷新进度以便「下一站」
    if (record.value?.orderId) {
      refreshRouteProgress(record.value.orderId, id.value)
    }
    const okTitle =
      isMaintain.value && res.repair?.orderNo
        ? `已提交，维修单 ${res.repair.orderNo}`
        : '提交成功'
    uni.showToast({ title: okTitle, icon: 'success' })
    goNextStopOrBack()
  } finally {
    submitting.value = false
  }
}

onLoad((query) => {
  id.value = query.id || ''
  const t = decodeURIComponent(query.bizType || '')
  bizType.value = getEqBizTypeMeta(t) ? t : EQ_BIZ_TYPE.INSPECTION
  fromRoute.value = query.from === 'route'
  routeOrderId.value = query.orderId || ''
  load()
})
</script>

<style lang="scss" scoped>
.exec-page {
  padding: 20rpx 24rpx 160rpx;
}

.card {
  background: $bg-card;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 16rpx;
}

.header-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12rpx;
}

.doc-no {
  font-size: 32rpx;
  font-weight: 600;
}

.biz-tag {
  font-size: 22rpx;
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
  background: #e6f4ff;
  color: #1677ff;
}

.header-row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8rpx;
  font-size: 26rpx;
}

.header-label {
  color: rgba(0, 0, 0, 0.45);
}

.header-val {
  color: rgba(0, 0, 0, 0.88);
}

.section-title {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 16rpx;
}

.section-title.no-margin {
  margin-bottom: 0;
}

.inspect-card {
  padding: 20rpx;
  margin-bottom: 16rpx;
  border: 1rpx solid #e5e6eb;
  border-radius: 12rpx;
  background: #fafafa;
}

.inspect-card.is-pass {
  border-color: #b7eb8f;
  background: #f6ffed;
}

.inspect-card.is-fail {
  border-color: #ffa39e;
  background: #fff1f0;
}

.inspect-card.is-watch {
  border-color: #ffe58f;
  background: #fffbe6;
}

.inspect-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8rpx;
}

.inspect-title-wrap {
  display: flex;
  align-items: center;
  gap: 6rpx;
  flex: 1;
  min-width: 0;
}

.inspect-title {
  font-size: 28rpx;
  font-weight: 600;
}

.inspect-std {
  display: block;
  font-size: 22rpx;
  color: rgba(0, 0, 0, 0.45);
  margin-bottom: 12rpx;
}

.judge-tag {
  flex-shrink: 0;
  font-size: 22rpx;
  padding: 4rpx 12rpx;
  border-radius: 6rpx;
  background: #f5f5f5;
  color: rgba(0, 0, 0, 0.45);
}

.judge-tag.tag-ok {
  background: #f6ffed;
  color: #389e0d;
}

.judge-tag.tag-fail {
  background: #fff1f0;
  color: #cf1322;
}

.judge-tag.tag-watch {
  background: #fffbe6;
  color: #d48806;
}

.judge-tag.tag-pending {
  background: #f5f5f5;
  color: rgba(0, 0, 0, 0.45);
}

.req {
  color: #ff4d4f;
  font-size: 22rpx;
}

.picker-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 72rpx;
  padding: 0 20rpx;
  background: #fff;
  border: 1rpx solid #e5e6eb;
  border-radius: 8rpx;
  font-size: 26rpx;
}

.picker-box .placeholder {
  color: rgba(0, 0, 0, 0.25);
}

.picker-arrow {
  color: rgba(0, 0, 0, 0.25);
  font-size: 22rpx;
}

.value-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.flex-1 {
  flex: 1;
}

.unit {
  font-size: 26rpx;
  color: rgba(0, 0, 0, 0.65);
}

.muted-record {
  font-size: 24rpx;
  color: rgba(0, 0, 0, 0.45);
  margin-bottom: 8rpx;
}

.field {
  margin-top: 12rpx;
}

.spare-card {
  margin-top: 12rpx;
  padding: 16rpx;
  background: #fafafa;
  border: 1rpx solid #f0f0f0;
  border-radius: 12rpx;
}

.spare-card-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}

.spare-card-info {
  flex: 1;
  min-width: 0;
}

.spare-name {
  display: block;
  font-size: 28rpx;
  color: #262626;
  font-weight: 500;
}

.spare-meta {
  display: block;
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #8c8c8c;
  line-height: 1.4;
}

.spare-qty-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-top: 12rpx;
}

.spare-qty-label {
  font-size: 24rpx;
  color: rgba(0, 0, 0, 0.65);
  flex-shrink: 0;
}

.spare-qty {
  width: 180rpx;
  flex-shrink: 0;
}

.spare-unit {
  font-size: 24rpx;
  color: rgba(0, 0, 0, 0.45);
  flex-shrink: 0;
  min-width: 40rpx;
}

.spare-remove {
  font-size: 24rpx;
  color: #cf1322;
  flex-shrink: 0;
  padding: 4rpx 0;
}

.btn-add-spare {
  margin-top: 16rpx;
  background: #fff;
  color: #1677ff;
  border: 1rpx dashed #91caff;
  border-radius: 8rpx;
  font-size: 24rpx;
}

.field-label {
  display: block;
  font-size: 24rpx;
  color: rgba(0, 0, 0, 0.65);
  margin-bottom: 8rpx;
}

.result-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  margin-bottom: 12rpx;
}

.result-preset {
  padding: 8rpx 16rpx;
  font-size: 22rpx;
  color: rgba(0, 0, 0, 0.88);
  background: #fff;
  border: 1rpx dashed #d9d9d9;
  border-radius: 8rpx;
  line-height: 1.4;
}

.result-preset.on {
  color: #fff;
  background: #1677ff;
  border: 1rpx solid #1677ff;
}

.field-input {
  height: 72rpx;
  padding: 0 20rpx;
  background: #fff;
  border: 1rpx solid #e5e6eb;
  border-radius: 8rpx;
  font-size: 26rpx;
  box-sizing: border-box;
}

.field-textarea {
  width: 100%;
  min-height: 140rpx;
  padding: 16rpx 20rpx;
  background: #f5f6f8;
  border-radius: 8rpx;
  font-size: 26rpx;
  box-sizing: border-box;
}

.conclusion-card.is-pass {
  border: 1rpx solid #b7eb8f;
}

.conclusion-card.is-fail {
  border: 1rpx solid #ffa39e;
}

.conclusion-card.is-watch {
  border: 1rpx solid #ffe58f;
}

.conclusion-card.is-pending {
  border: 1rpx solid #e5e6eb;
}

.conclusion-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8rpx;
}

.conclusion-hint {
  display: block;
  font-size: 26rpx;
  color: rgba(0, 0, 0, 0.88);
  margin-bottom: 8rpx;
}

.conclusion-sub {
  display: block;
  font-size: 22rpx;
  color: rgba(0, 0, 0, 0.45);
  line-height: 1.5;
}

.seg {
  display: flex;
  gap: 12rpx;
  margin-top: 8rpx;
}

.seg-item {
  flex: 1;
  height: 64rpx;
  line-height: 60rpx;
  text-align: center;
  font-size: 26rpx;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.65);
  border-radius: 8rpx;
  border: 2rpx solid #d9d9d9;
  background: #fff;
  box-sizing: border-box;
}

.seg-item.active {
  border-color: #1677ff;
  background: #e6f4ff;
  color: #1677ff;
}

.seg-item.danger.active {
  border-color: #ff4d4f;
  background: #fff1f0;
  color: #cf1322;
}

.disposition-block {
  margin-top: 20rpx;
  padding-top: 16rpx;
  border-top: 1rpx dashed #e5e6eb;
}

.disposition-label {
  display: block;
  font-size: 26rpx;
  font-weight: 600;
  margin-bottom: 12rpx;
}

.radio-row,
.check-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 12rpx 0;
  font-size: 28rpx;
}

.radio,
.checkbox {
  width: 32rpx;
  height: 32rpx;
  border: 2rpx solid #d9d9d9;
  border-radius: 50%;
  box-sizing: border-box;
}

.checkbox {
  border-radius: 6rpx;
}

.radio.on,
.checkbox.on {
  border-color: #1677ff;
  background: #1677ff;
  box-shadow: inset 0 0 0 6rpx #fff;
}

.checkbox.on {
  box-shadow: none;
  position: relative;
}

.checkbox.on::after {
  content: '';
  position: absolute;
  left: 8rpx;
  top: 3rpx;
  width: 10rpx;
  height: 16rpx;
  border: 3rpx solid #fff;
  border-top: 0;
  border-left: 0;
  transform: rotate(45deg);
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12rpx 0;
  font-size: 28rpx;
}

.hint {
  display: block;
  font-size: 22rpx;
  color: rgba(0, 0, 0, 0.45);
  margin: 8rpx 0 12rpx;
  line-height: 1.5;
}

.route-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16rpx;
}

.route-progress-text {
  font-size: 26rpx;
  font-weight: 600;
  color: #1677ff;
}

.stop-now {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: #e6f4ff;
  border: 1rpx solid #91caff;
}

.stop-now-main {
  flex: 1;
  min-width: 0;
}

.stop-now-name {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.stop-now-meta {
  display: block;
  margin-top: 6rpx;
  font-size: 22rpx;
  color: rgba(0, 0, 0, 0.45);
}

.scan-ok {
  display: block;
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #52c41a;
}

.btn-scan {
  flex-shrink: 0;
  margin: 0;
  padding: 0 20rpx;
  height: 56rpx;
  line-height: 56rpx;
  font-size: 24rpx;
  background: #1677ff;
  color: #fff;
  border-radius: 8rpx;
}

.val-block {
  display: block;
  font-size: 26rpx;
  line-height: 1.5;
  color: rgba(0, 0, 0, 0.88);
}

.btn-claim {
  margin-top: 16rpx;
  background: #1677ff;
  color: #fff;
  border-radius: 12rpx;
}

.footer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
  background: #fff;
  box-shadow: 0 -4rpx 16rpx rgba(0, 0, 0, 0.06);
}

.btn-primary {
  background: #1677ff;
  color: #fff;
  border-radius: 12rpx;
}

.btn-primary[disabled] {
  opacity: 0.5;
}

.empty {
  padding: 120rpx 40rpx;
  text-align: center;
  color: rgba(0, 0, 0, 0.45);
}
</style>
