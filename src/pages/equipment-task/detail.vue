<template>
  <view v-if="record" class="detail-page">
    <view class="card">
      <view class="card-head">
        <text class="doc-no">{{ record.orderNo || '—' }}</text>
        <StatusTag :text="record.status || '—'" />
      </view>
      <view v-for="row in headerRows" :key="row.label" class="row">
        <text class="label">{{ row.label }}</text>
        <text class="val">{{ row.value }}</text>
      </view>
    </view>

    <view v-if="isCheck || isMaintain" class="card">
      <text class="section-title">{{ isMaintain ? '保养项目' : '检查项目' }}</text>
      <view v-if="!(record.items || []).length" class="empty-inline">暂无项目</view>
      <view v-for="it in record.items || []" :key="it.id" class="item-row">
        <view class="item-main">
          <text class="item-name">{{ it.name }}</text>
          <text v-if="it.standard" class="item-std">{{ it.standard }}</text>
        </view>
        <text class="item-result">{{ itemResultText(it) }}</text>
      </view>
      <view v-if="record.sheetConclusion" class="row" style="margin-top: 16rpx">
        <text class="label">点巡结论</text>
        <text class="val">{{ record.sheetConclusion }}</text>
      </view>
      <view v-if="record.repairOrderNo" class="row">
        <text class="label">维修单</text>
        <text class="val">{{ record.repairOrderNo }}</text>
      </view>
    </view>

    <view v-if="isRepair" class="card">
      <text class="section-title">故障与处理</text>
      <view class="block-text">
        <text class="label">故障描述</text>
        <text class="val-block">{{ record.faultDesc || '—' }}</text>
      </view>
      <view class="block-text">
        <text class="label">处理结果</text>
        <text class="val-block">{{ record.result || '—' }}</text>
      </view>
      <view v-if="record.spareParts" class="block-text">
        <text class="label">备件</text>
        <text class="val-block">{{ record.spareParts }}</text>
      </view>
      <view v-if="record.remark" class="block-text">
        <text class="label">备注</text>
        <text class="val-block">{{ record.remark }}</text>
      </view>
    </view>

    <view v-if="canExecute" class="footer">
      <button class="btn-primary" type="primary" @tap="goExecute">
        {{ executeBtnText }}
      </button>
    </view>
  </view>
  <view v-else class="empty">
    <text>任务不存在或无权查看</text>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import StatusTag from '@/components/StatusTag.vue'
import {
  EQ_BIZ_TYPE,
  getEqBizTypeMeta,
  getEquipmentTaskById,
  isLinePending,
} from '@/mock/equipmentTask'

const id = ref('')
const bizType = ref(EQ_BIZ_TYPE.INSPECTION)
const record = ref(null)

const isCheck =
  computed(() => bizType.value === EQ_BIZ_TYPE.INSPECTION || bizType.value === EQ_BIZ_TYPE.PATROL)
const isMaintain = computed(() => bizType.value === EQ_BIZ_TYPE.MAINTAIN)
const isRepair = computed(() => bizType.value === EQ_BIZ_TYPE.REPAIR)

const canExecute = computed(() => record.value && isLinePending(record.value, bizType.value))

const executeBtnText = computed(() => {
  if (isRepair.value) return '去处理'
  if (isMaintain.value) return '去保养'
  if (bizType.value === EQ_BIZ_TYPE.PATROL) return '去巡检'
  return '去点检'
})

const headerRows = computed(() => {
  const r = record.value
  if (!r) return []
  if (isRepair.value) {
    return [
      { label: '设备', value: `${r.deviceCode || ''} ${r.deviceName || ''}`.trim() || '—' },
      { label: '来源', value: r.source || '—' },
      { label: '来源单号', value: r.sourceOrderNo || '—' },
      { label: '报修人', value: r.reporter || '—' },
      { label: '维修人', value: r.handler || '待接单' },
      { label: '报修时间', value: r.reportedAt || '—' },
    ]
  }
  const rows = [
    { label: '设备', value: `${r.deviceCode || ''} ${r.deviceName || ''}`.trim() || '—' },
    { label: '计划日期', value: r.planDate || '—' },
    { label: '执行人', value: r.executor || r.orderExecutor || '—' },
  ]
  if (isMaintain.value) {
    rows.push({ label: '保养类型', value: r.maintainType || '—' })
    rows.push({ label: '方案', value: r.planName || '—' })
  } else {
    rows.push({ label: '方案', value: r.standardName || '—' })
  }
  if (r.executedAt) rows.push({ label: '执行时间', value: r.executedAt })
  if (r.remark) rows.push({ label: '备注', value: r.remark })
  return rows
})

function itemResultText(it) {
  if (isMaintain.value) return it.done ? '已完成' : '—'
  const hit = (record.value?.results || []).find((x) => x.itemId === it.id)
  if (!hit) return '—'
  const bits = [hit.conclusion]
  if (hit.value) bits.push(String(hit.value))
  return bits.join(' · ')
}

function load() {
  record.value = getEquipmentTaskById(bizType.value, id.value)
  const meta = getEqBizTypeMeta(bizType.value)
  uni.setNavigationBarTitle({
    title: meta ? `${meta.title}详情` : '任务详情',
  })
}

function goExecute() {
  uni.navigateTo({
    url: `/pages/equipment-task/execute?id=${id.value}&bizType=${encodeURIComponent(bizType.value)}`,
  })
}

onLoad((query) => {
  id.value = query.id || ''
  const t = decodeURIComponent(query.bizType || '')
  bizType.value = getEqBizTypeMeta(t) ? t : EQ_BIZ_TYPE.INSPECTION
})

onShow(() => load())
</script>

<style lang="scss" scoped>
.detail-page {
  padding: 20rpx 24rpx 140rpx;
}

.card {
  background: $bg-card;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 16rpx;
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16rpx;
}

.doc-no {
  font-size: 32rpx;
  font-weight: 600;
}

.section-title {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 16rpx;
}

.row {
  display: flex;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 12rpx;
  font-size: 26rpx;
}

.label {
  color: rgba(0, 0, 0, 0.45);
  flex-shrink: 0;
}

.val {
  color: rgba(0, 0, 0, 0.88);
  text-align: right;
  flex: 1;
}

.item-row {
  display: flex;
  justify-content: space-between;
  gap: 16rpx;
  padding: 16rpx 0;
  border-bottom: 1rpx solid #f0f0f0;
}

.item-name {
  display: block;
  font-size: 28rpx;
  color: rgba(0, 0, 0, 0.88);
}

.item-std {
  display: block;
  font-size: 22rpx;
  color: rgba(0, 0, 0, 0.45);
  margin-top: 4rpx;
}

.item-result {
  font-size: 24rpx;
  color: #1677ff;
  flex-shrink: 0;
}

.block-text {
  margin-bottom: 16rpx;
}

.val-block {
  display: block;
  margin-top: 8rpx;
  font-size: 26rpx;
  color: rgba(0, 0, 0, 0.88);
  line-height: 1.5;
}

.empty-inline {
  font-size: 24rpx;
  color: rgba(0, 0, 0, 0.35);
}

.empty {
  padding: 120rpx 40rpx;
  text-align: center;
  color: rgba(0, 0, 0, 0.45);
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
</style>
