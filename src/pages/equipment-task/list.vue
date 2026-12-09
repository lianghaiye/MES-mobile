<template>
  <view class="eq-list-page">
    <view class="search-bar">
      <input
        v-model="keyword"
        class="search-input"
        :placeholder="searchPlaceholder"
        confirm-type="search"
      />
    </view>

    <scroll-view scroll-x class="tabs">
      <view
        v-for="tab in statusTabs"
        :key="String(tab.value)"
        class="tab"
        :class="{ active: statusFilter === tab.value }"
        @tap="statusFilter = tab.value"
      >
        {{ tab.label }}
        <text v-if="tab.count > 0" class="tab-count">({{ tab.count }})</text>
      </view>
    </scroll-view>

    <view v-if="!list.length" class="empty">
      <text class="empty-title">暂无{{ currentMeta?.title || '设备' }}任务</text>
      <text class="empty-tip">请先在 WEB 端生成并派工；H5 同域可与 WEB 数据互通</text>
    </view>

    <view v-for="item in list" :key="item.id" class="card" @tap="goDetail(item)">
      <view class="card-head">
        <text class="doc-no">{{ primaryNo(item) }}</text>
        <StatusTag :text="displayStatus(item)" />
      </view>
      <view v-for="row in summaryRows(item)" :key="row.label" class="row">
        <text class="label">{{ row.label }}</text>
        <text class="val">{{ row.value }}</text>
      </view>
      <view v-if="canExecute(item)" class="card-foot">
        <button class="btn-sm" size="mini" @tap.stop="goExecute(item)">
          {{ executeBtnText }}
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { onLoad, onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import StatusTag from '@/components/StatusTag.vue'
import {
  EQ_BIZ_TYPE,
  ensureEquipmentDemoSeed,
  getEqBizTypeMeta,
  getEquipmentTaskList,
  getEquipmentTaskTabCounts,
  isLinePending,
} from '@/mock/equipmentTask'

const keyword = ref('')
const bizType = ref(EQ_BIZ_TYPE.INSPECTION)
const statusFilter = ref('pending')
const tick = ref(0)

const currentMeta = computed(() => getEqBizTypeMeta(bizType.value))

const counts = computed(() => {
  void tick.value
  void keyword.value
  return getEquipmentTaskTabCounts(bizType.value)
})

const statusTabs = computed(() => [
  { label: '全部', value: '', count: counts.value.all },
  {
    label: bizType.value === EQ_BIZ_TYPE.REPAIR ? '待处理' : '待执行',
    value: 'pending',
    count: counts.value.pending,
  },
  { label: '已完成', value: 'done', count: counts.value.done },
])

const list = computed(() => {
  void tick.value
  return getEquipmentTaskList({
    bizType: bizType.value,
    statusTab: statusFilter.value,
    keyword: keyword.value.trim(),
  })
})

const searchPlaceholder = computed(() => {
  if (bizType.value === EQ_BIZ_TYPE.REPAIR) return '搜索单号 / 设备 / 故障'
  return '搜索工单号 / 设备编码 / 名称'
})

const executeBtnText = computed(() => {
  if (bizType.value === EQ_BIZ_TYPE.REPAIR) return '去处理'
  if (bizType.value === EQ_BIZ_TYPE.MAINTAIN) return '去保养'
  if (bizType.value === EQ_BIZ_TYPE.PATROL) return '去巡检'
  return '去点检'
})

function primaryNo(item) {
  if (bizType.value === EQ_BIZ_TYPE.REPAIR) return item.orderNo || '—'
  return item.orderNo || '—'
}

function displayStatus(item) {
  return item.status || '—'
}

function summaryRows(item) {
  if (bizType.value === EQ_BIZ_TYPE.REPAIR) {
    return [
      { label: '设备', value: `${item.deviceCode || ''} ${item.deviceName || ''}`.trim() || '—' },
      { label: '来源', value: item.source || '—' },
      { label: '故障', value: item.faultDesc || '—' },
      { label: '维修人', value: item.handler || '待接单' },
    ]
  }
  const rows = [
    { label: '设备', value: `${item.deviceCode || ''} ${item.deviceName || ''}`.trim() || '—' },
    { label: '计划日期', value: item.planDate || '—' },
  ]
  if (bizType.value === EQ_BIZ_TYPE.MAINTAIN) {
    rows.push({ label: '保养类型', value: item.maintainType || '—' })
    rows.push({ label: '方案', value: item.planName || '—' })
  } else {
    rows.push({ label: '方案', value: item.standardName || item.planName || '—' })
  }
  if (item.sheetConclusion) {
    rows.push({ label: '结论', value: item.sheetConclusion })
  }
  return rows
}

function canExecute(item) {
  return isLinePending(item, bizType.value)
}

function syncNavTitle() {
  uni.setNavigationBarTitle({ title: currentMeta.value?.title || '设备任务' })
}

function loadList() {
  ensureEquipmentDemoSeed()
  tick.value += 1
}

function goDetail(item) {
  uni.navigateTo({
    url: `/pages/equipment-task/detail?id=${item.id}&bizType=${encodeURIComponent(bizType.value)}`,
  })
}

function goExecute(item) {
  uni.navigateTo({
    url: `/pages/equipment-task/execute?id=${item.id}&bizType=${encodeURIComponent(bizType.value)}`,
  })
}

watch(bizType, () => syncNavTitle())

onLoad((query) => {
  const t = decodeURIComponent(query.bizType || '')
  if (getEqBizTypeMeta(t)) {
    bizType.value = t
  } else {
    bizType.value = EQ_BIZ_TYPE.INSPECTION
  }
  syncNavTitle()
})

onShow(() => loadList())

onPullDownRefresh(() => {
  loadList()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.eq-list-page {
  padding: 20rpx 24rpx 48rpx;
}

.search-bar {
  margin-bottom: 16rpx;
}

.search-input {
  height: 72rpx;
  padding: 0 24rpx;
  background: $bg-card;
  border-radius: 12rpx;
  font-size: 28rpx;
}

.tabs {
  white-space: nowrap;
  margin-bottom: 20rpx;
}

.tab {
  display: inline-block;
  padding: 12rpx 28rpx;
  margin-right: 16rpx;
  font-size: 26rpx;
  color: $text-secondary;
  background: $bg-card;
  border-radius: 999rpx;
}

.tab.active {
  color: #1677ff;
  background: #e6f4ff;
  font-weight: 600;
}

.tab-count {
  margin-left: 4rpx;
  font-size: 22rpx;
}

.empty {
  padding: 80rpx 32rpx;
  text-align: center;
}

.empty-title {
  display: block;
  font-size: 30rpx;
  color: rgba(0, 0, 0, 0.65);
  margin-bottom: 12rpx;
}

.empty-tip {
  display: block;
  font-size: 24rpx;
  color: rgba(0, 0, 0, 0.35);
  line-height: 1.5;
}

.card {
  background: $bg-card;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 16rpx;
  box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.04);
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16rpx;
}

.doc-no {
  font-size: 30rpx;
  font-weight: 600;
  color: rgba(0, 0, 0, 0.88);
}

.row {
  display: flex;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 10rpx;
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
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-foot {
  margin-top: 16rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid #f0f0f0;
  display: flex;
  justify-content: flex-end;
}

.btn-sm {
  margin: 0;
  background: #1677ff;
  color: #fff;
  border-radius: 8rpx;
  font-size: 24rpx;
}
</style>
