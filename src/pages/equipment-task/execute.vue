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

    <!-- 点检 / 巡检 -->
    <template v-if="isCheck">
      <view v-for="item in formItems" :key="item.id" class="card item-card">
        <view class="item-head">
          <text class="item-name">{{ item.name }}</text>
          <text v-if="item.required" class="req">必填</text>
        </view>
        <text v-if="item.standard" class="item-std">标准：{{ item.standard }}</text>
        <view class="seg">
          <view
            v-for="opt in conclusionOpts"
            :key="opt"
            class="seg-item"
            :class="{ active: item.conclusion === opt, danger: opt === '异常' && item.conclusion === opt }"
            @tap="item.conclusion = opt"
          >
            {{ opt }}
          </view>
        </view>
        <view v-if="item.checkType === '数值'" class="field">
          <text class="field-label">实测值</text>
          <input v-model="item.value" class="field-input" type="digit" placeholder="请输入" />
        </view>
        <view v-if="item.conclusion === '异常' || item.conclusion === '待观察'" class="field">
          <text class="field-label"><text class="req">*</text>现象说明</text>
          <textarea
            v-model="item.note"
            class="field-textarea"
            :placeholder="item.conclusion === '异常' ? '异常现象说明' : '待观察说明'"
            :maxlength="200"
          />
        </view>
      </view>

      <view v-if="hasAbnormal" class="card">
        <text class="section-title">异常处置</text>
        <view class="switch-row">
          <text>待观察闭环（不转维修）</text>
          <switch :checked="markAsWatch" color="#1677ff" @change="onWatchChange" />
        </view>
        <template v-if="!markAsWatch">
          <view class="hint">默认转维修工单</view>
          <view class="switch-row">
            <text>影响生产</text>
            <switch
              :checked="affectProduction"
              color="#1677ff"
              @change="(e) => (affectProduction = !!e.detail.value)"
            />
          </view>
          <view class="switch-row">
            <text>严重故障</text>
            <switch
              :checked="severeAbnormal"
              color="#1677ff"
              @change="(e) => (severeAbnormal = !!e.detail.value)"
            />
          </view>
        </template>
      </view>
    </template>

    <!-- 保养 -->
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
        <view class="switch-row">
          <text>发现故障，转维修</text>
          <switch
            :checked="createRepair"
            color="#1677ff"
            @change="(e) => (createRepair = !!e.detail.value)"
          />
        </view>
        <view v-if="createRepair" class="field">
          <text class="field-label"><text class="req">*</text>故障描述</text>
          <textarea v-model="faultDesc" class="field-textarea" placeholder="请描述故障现象" :maxlength="200" />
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
          <textarea v-model="repairResult" class="field-textarea" placeholder="请填写处理结果" :maxlength="500" />
        </view>
        <view class="field">
          <text class="field-label">备件说明</text>
          <input v-model="spareParts" class="field-input" placeholder="选填，如更换轴承×1" />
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
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import {
  EQ_BIZ_TYPE,
  getEqBizTypeMeta,
  getEquipmentTaskById,
  submitCheckTask,
  submitMaintainTask,
  claimRepairOrder,
  finishRepairOrderMobile,
  isLinePending,
} from '@/mock/equipmentTask'

const id = ref('')
const bizType = ref(EQ_BIZ_TYPE.INSPECTION)
const record = ref(null)
const submitting = ref(false)

const formItems = ref([])
const maintainItems = ref([])
const conclusionOpts = ['正常', '异常', '待观察']
const markAsWatch = ref(false)
const affectProduction = ref(false)
const severeAbnormal = ref(false)
const createRepair = ref(false)
const faultDesc = ref('')
const remark = ref('')
const repairResult = ref('')
const spareParts = ref('')

const isCheck = computed(
  () => bizType.value === EQ_BIZ_TYPE.INSPECTION || bizType.value === EQ_BIZ_TYPE.PATROL,
)
const isMaintain = computed(() => bizType.value === EQ_BIZ_TYPE.MAINTAIN)
const isRepair = computed(() => bizType.value === EQ_BIZ_TYPE.REPAIR)

const metaTitle = computed(() => getEqBizTypeMeta(bizType.value)?.title || '设备任务')

const hasAbnormal = computed(() => formItems.value.some((i) => i.conclusion === '异常'))

const repairClaimOnly = computed(
  () => isRepair.value && record.value?.status === '待派工',
)

const submitText = computed(() => {
  if (isRepair.value) {
    if (record.value?.status === '待派工') return '请先接单'
    return '提交完工'
  }
  if (isMaintain.value) return '提交保养'
  if (bizType.value === EQ_BIZ_TYPE.PATROL) return '提交巡检'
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
  return [
    { label: '设备', value: `${r.deviceCode || ''} ${r.deviceName || ''}`.trim() || '—' },
    { label: '计划日期', value: r.planDate || '—' },
    {
      label: isMaintain.value ? '方案' : '方案',
      value: r.planName || r.standardName || '—',
    },
  ]
})

function onWatchChange(e) {
  markAsWatch.value = !!e.detail.value
}

function load() {
  const row = getEquipmentTaskById(bizType.value, id.value)
  if (!row || !isLinePending(row, bizType.value)) {
    record.value = null
    return
  }
  record.value = row
  const meta = getEqBizTypeMeta(bizType.value)
  const titleMap = {
    [EQ_BIZ_TYPE.INSPECTION]: '执行点检',
    [EQ_BIZ_TYPE.PATROL]: '执行巡检',
    [EQ_BIZ_TYPE.MAINTAIN]: '执行保养',
    [EQ_BIZ_TYPE.REPAIR]: '处理维修',
  }
  uni.setNavigationBarTitle({
    title: titleMap[bizType.value] || meta?.title || '执行任务',
  })

  if (isCheck.value) {
    const prev = Object.fromEntries((row.results || []).map((x) => [x.itemId, x]))
    formItems.value = (row.items || []).map((it) => ({
      id: it.id,
      name: it.name,
      checkType: it.checkType || '勾选',
      standard: it.standard || '',
      required: it.required !== false,
      conclusion: prev[it.id]?.conclusion || '正常',
      value: prev[it.id]?.value || '',
      note: prev[it.id]?.note || '',
    }))
  }
  if (isMaintain.value) {
    maintainItems.value = (row.items || []).map((it) => ({
      id: it.id,
      name: it.name,
      done: it.done !== false,
    }))
  }
  if (isRepair.value) {
    repairResult.value = row.result || ''
    spareParts.value = row.spareParts || ''
    remark.value = row.remark || ''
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
  submitting.value = true
  try {
    let res
    if (isCheck.value) {
      const results = {}
      formItems.value.forEach((it) => {
        results[it.id] = {
          conclusion: it.conclusion,
          value: it.value,
          note: it.note,
        }
      })
      res = submitCheckTask(id.value, {
        results,
        markAsWatch: markAsWatch.value,
        createRepair: !markAsWatch.value,
        affectProduction: affectProduction.value,
        severeAbnormal: severeAbnormal.value,
        remark: remark.value,
      })
    } else if (isMaintain.value) {
      const doneMap = {}
      maintainItems.value.forEach((it) => {
        doneMap[it.id] = !!it.done
      })
      res = submitMaintainTask(id.value, {
        doneMap,
        createRepair: createRepair.value,
        faultDesc: faultDesc.value,
        remark: remark.value,
      })
    } else if (isRepair.value) {
      res = finishRepairOrderMobile(id.value, {
        result: repairResult.value,
        spareParts: spareParts.value,
        remark: remark.value,
      })
    }
    if (!res?.ok) {
      uni.showToast({ title: res?.message || '提交失败', icon: 'none' })
      return
    }
    uni.showToast({ title: '提交成功', icon: 'success' })
    setTimeout(() => {
      uni.navigateBack({ delta: 1 })
    }, 500)
  } finally {
    submitting.value = false
  }
}

onLoad((query) => {
  id.value = query.id || ''
  const t = decodeURIComponent(query.bizType || '')
  bizType.value = getEqBizTypeMeta(t) ? t : EQ_BIZ_TYPE.INSPECTION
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

.item-head {
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-bottom: 8rpx;
}

.item-name {
  font-size: 28rpx;
  font-weight: 600;
}

.item-std {
  display: block;
  font-size: 22rpx;
  color: rgba(0, 0, 0, 0.45);
  margin-bottom: 12rpx;
}

.req {
  color: #ff4d4f;
  font-size: 22rpx;
}

.seg {
  display: flex;
  gap: 12rpx;
  margin-bottom: 12rpx;
}

.seg-item {
  flex: 1;
  text-align: center;
  padding: 12rpx 0;
  border-radius: 8rpx;
  background: #f5f5f5;
  font-size: 24rpx;
  color: rgba(0, 0, 0, 0.65);
}

.seg-item.active {
  background: #e6f4ff;
  color: #1677ff;
  font-weight: 600;
}

.seg-item.danger {
  background: #fff1f0;
  color: #cf1322;
}

.field {
  margin-top: 12rpx;
}

.field-label {
  display: block;
  font-size: 24rpx;
  color: rgba(0, 0, 0, 0.65);
  margin-bottom: 8rpx;
}

.field-input {
  height: 72rpx;
  padding: 0 20rpx;
  background: #f5f6f8;
  border-radius: 8rpx;
  font-size: 26rpx;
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
