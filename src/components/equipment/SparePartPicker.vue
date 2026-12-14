<template>
  <view class="picker-mask" @tap="$emit('close')">
    <view class="picker-panel" @tap.stop>
      <view class="picker-head">
        <text class="picker-title">选择备件</text>
        <text class="picker-close" @tap="$emit('close')">×</text>
      </view>
      <input
        v-model="keyword"
        class="search-input"
        placeholder="搜索编码 / 名称 / 规格 / 材质"
        confirm-type="search"
      />
      <scroll-view scroll-y class="picker-list">
        <view
          v-for="item in filtered"
          :key="item.id"
          class="picker-row"
          :class="{ on: isSelected(item) }"
          @tap="toggleItem(item)"
        >
          <view class="check-box" :class="{ on: isSelected(item) }">
            {{ isSelected(item) ? '✓' : '' }}
          </view>
          <view class="picker-info">
            <text class="picker-name">{{ item.name }}</text>
            <text class="picker-meta">
              {{ item.code || '—' }} · {{ item.spec || '—'
              }}{{ item.material ? ` · ${item.material}` : '' }}
            </text>
          </view>
        </view>
        <view v-if="!filtered.length" class="empty">暂无匹配备件</view>
      </scroll-view>
      <view class="picker-foot">
        <text class="picked-count">已选 {{ selected.length }} 项</text>
        <button class="confirm-btn" @tap="confirmSelect">确定添加</button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { listEnabledSparePartsForPick } from '@/utils/equipmentSpareParts'

const props = defineProps({
  /** 已在明细中的备件 id，确认时跳过重复 */
  excludeIds: { type: Array, default: () => [] },
})

const emit = defineEmits(['select', 'close'])

const keyword = ref('')
const selected = ref([])

const allParts = computed(() => listEnabledSparePartsForPick())

const filtered = computed(() => {
  const kw = String(keyword.value || '')
    .trim()
    .toLowerCase()
  const exclude = new Set((props.excludeIds || []).filter(Boolean))
  let list = allParts.value.filter((p) => !exclude.has(p.id))
  if (kw) {
    list = list.filter((p) => {
      const hay = `${p.code || ''} ${p.name || ''} ${p.spec || ''} ${p.material || ''}`.toLowerCase()
      return hay.includes(kw)
    })
  }
  return list.slice(0, 80)
})

function isSelected(item) {
  return selected.value.some((row) => row.id === item.id)
}

function toggleItem(item) {
  const index = selected.value.findIndex((row) => row.id === item.id)
  if (index >= 0) selected.value.splice(index, 1)
  else selected.value.push(item)
}

function confirmSelect() {
  if (!selected.value.length) {
    uni.showToast({ title: '请选择备件', icon: 'none' })
    return
  }
  emit('select', selected.value.slice())
}
</script>

<style lang="scss" scoped>
$primary: #1677ff;

.picker-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 1000;
  display: flex;
  align-items: flex-end;
}

.picker-panel {
  width: 100%;
  height: 75vh;
  background: #fff;
  border-radius: 24rpx 24rpx 0 0;
  padding: 24rpx;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}

.picker-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20rpx;
  flex-shrink: 0;
}

.picker-title {
  font-size: 32rpx;
  font-weight: 600;
}

.picker-close {
  font-size: 44rpx;
  color: #8c8c8c;
  line-height: 1;
}

.search-input {
  background: #f5f6f8;
  border-radius: 12rpx;
  padding: 18rpx 24rpx;
  font-size: 28rpx;
  margin-bottom: 16rpx;
  flex-shrink: 0;
}

.picker-list {
  flex: 1;
  height: 0;
}

.picker-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 24rpx 0;
  border-bottom: 1rpx solid #f0f0f0;
}

.picker-row.on {
  background: #f7fbff;
}

.check-box {
  flex-shrink: 0;
  width: 36rpx;
  height: 36rpx;
  border: 2rpx solid #c9cdd4;
  border-radius: 6rpx;
  text-align: center;
  line-height: 32rpx;
  font-size: 24rpx;
  color: #fff;
}

.check-box.on {
  background: $primary;
  border-color: $primary;
}

.picker-info {
  flex: 1;
  min-width: 0;
}

.picker-name {
  display: block;
  font-size: 28rpx;
  color: #262626;
}

.picker-meta {
  display: block;
  font-size: 24rpx;
  color: #8c8c8c;
  margin-top: 6rpx;
}

.picker-foot {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid #f0f0f0;
}

.picked-count {
  font-size: 26rpx;
  color: #595959;
}

.confirm-btn {
  margin: 0;
  min-width: 220rpx;
  height: 72rpx;
  line-height: 72rpx;
  padding: 0 28rpx;
  font-size: 28rpx;
  color: #fff;
  background: $primary;
  border-radius: 12rpx;
  border: none;
}

.empty {
  text-align: center;
  color: #8c8c8c;
  padding: 40rpx 0;
  font-size: 26rpx;
}
</style>
