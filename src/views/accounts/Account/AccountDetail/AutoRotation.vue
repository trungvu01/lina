<template>
  <IBox title="PAMAutoRotationTitle">
    <div v-loading="loading" class="pam-rotation-info">
      <el-alert
        v-if="loadError"
        :title="$t('PAMAutoRotationLoadError')"
        type="error"
        :closable="false"
      />

      <template v-if="schedule">
        <div class="rotation-row">
          <span>{{ $t('PAMAutoRotationEnabledLabel') }}</span>
          <span>{{ $t(schedule.enabled
            ? 'PAMAutoRotationEnabled'
            : 'PAMAutoRotationDisabled') }}</span>
        </div>

        <div class="rotation-row">
          <span>{{ $t('Status') }}</span>
          <el-tag :type="statusType" size="small">
            {{ $t(statusLabel) }}
          </el-tag>
        </div>

        <div v-if="schedule.enabled" class="rotation-row">
          <span>{{ $t('PAMAutoRotationInterval') }}</span>
          <span>{{ $t(intervalLabel) }}</span>
        </div>

        <div class="rotation-row">
          <span>{{ $t('PAMAutoRotationLast') }}</span>
          <span>{{ formatDate(schedule.last_at) }}</span>
        </div>

        <div class="rotation-row">
          <span>{{ $t('PAMAutoRotationNext') }}</span>
          <span>{{ formatDate(schedule.next_at) }}</span>
        </div>

        <el-alert
          v-if="schedule.status === 'needs_review'"
          :title="$t('PAMAutoRotationReviewWarning')"
          type="warning"
          :closable="false"
          show-icon
        />
      </template>
    </div>
  </IBox>
</template>

<script>
import IBox from '@/components/Common/IBox'

export default {
  name: 'AutoRotation',

  components: { IBox },

  props: {
    account: {
      type: Object,
      required: true
    }
  },

  data: () => ({
    schedule: null,
    loading: false,
    loadError: false,
    timer: null
  }),

  computed: {
    statusLabel() {
      const s = this.schedule
      if (!s) return 'PAMAutoRotationUnknown'

      if (s.status === 'idle') {
        if (!s.enabled) return 'PAMAutoRotationDisabled'

        return s.next_at
          ? 'PAMAutoRotationIdle'
          : 'PAMAutoRotationPending'
      }

      return {
        queued: 'PAMAutoRotationQueued',
        running: 'PAMAutoRotationRunning',
        failed: 'PAMAutoRotationFailed',
        needs_review: 'PAMAutoRotationNeedsReview'
      }[s.status] || 'PAMAutoRotationUnknown'
    },

    statusType() {
      const s = this.schedule
      if (!s) return 'info'
      if (s.status === 'failed') return 'danger'
      if (s.status === 'needs_review') return 'warning'
      if (s.status === 'queued') return 'warning'
      if (s.status === 'running') return 'primary'
      if (s.enabled) return 'success'
      return 'info'
    },

    intervalLabel() {
      return {
        30: 'PAMAutoRotation30Minutes',
        60: 'PAMAutoRotation1Hour',
        480: 'PAMAutoRotation8Hours',
        1440: 'PAMAutoRotation24Hours'
      }[this.schedule?.interval_minutes] || 'PAMAutoRotationUnknown'
    }
  },

  mounted() {
    this.startPolling()
  },

  activated() {
    this.startPolling()
  },

  deactivated() {
    this.stopPolling()
  },

  beforeUnmount() {
    this.stopPolling()
  },

  methods: {
    async load() {
      if (this.loading || !this.account.id) return

      this.loading = true

      try {
        this.schedule = await this.$axios.get(
          `/api/v1/accounts/accounts/${this.account.id}/auto-rotation/`
        )
        this.loadError = false
      } catch {
        this.loadError = true
      } finally {
        this.loading = false
      }
    },

    startPolling() {
      if (this.timer !== null) return

      this.load()

      this.timer = setInterval(() => {
        if (!document.hidden && !this.loadError) this.load()
      }, 15000)
    },

    stopPolling() {
      if (this.timer !== null) {
        clearInterval(this.timer)
        this.timer = null
      }
    },

    formatDate(value) {
      if (!value) return '—'

      const normalized = String(value).replace(
        /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/,
        '$1-$2-$3T$4$5:$6'
      )

      const date = new Date(normalized)

      if (Number.isNaN(date.getTime())) return value

      return date.toLocaleString('en-GB', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      })
    }
  }
}
</script>

<style scoped>
.pam-rotation-info {
  font-size: 13px;
}

.rotation-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 0;
}

.rotation-row > span:first-child {
  color: var(--el-text-color-secondary);
}
</style>
