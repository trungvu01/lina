<template>
  <el-dialog
    :model-value="modelValue"
    :title="$t('AssetRequestTitle')"
    width="640px"
    class="pam-permission-request-dialog"
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
    :close-on-press-escape="!submitting"
    :show-close="!submitting"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-form
      label-position="left"
      label-width="150px"
      :disabled="submitting"
    >
      <el-form-item :label="$t('Asset')">
        <el-input :model-value="assetName" disabled />
      </el-form-item>

      <el-form-item :label="$t('Account')" required>
        <el-select v-model="accountId" style="width: 100%" @change="resetAccount">
          <el-option v-for="option in accounts" :key="option.account_id"
            :value="option.account_id" :label="option.account_username" :disabled="option.disabled" />
        </el-select>
      </el-form-item>
      <el-form-item :label="$t('Protocol')" required>
        <el-select v-model="protocol" style="width: 100%" @change="resetProtocol">
          <el-option v-for="option in protocols" :key="option.value" :value="option.value"
            :label="option.value.toUpperCase()" :disabled="option.disabled" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="sources.length > 1" :label="$t('AssetRequestSourceAuthorization')" required>
        <el-select v-model="sourceId" style="width: 100%" @change="resetScope">
          <el-option v-for="option in sources" :key="option.source_authorization_id"
            :value="option.source_authorization_id"
            :label="`${option.source_authorization_name} · ${option.approver_display_name}`" />
        </el-select>
      </el-form-item>
      <template v-if="selectedScope">
        <el-form-item :label="$t('AssetRequestActions')" required>
          <PermissionActions
            v-model="selectedActions"
            :tree="actionTree"
            :granted-values="grantedValues"
            :requestable-values="requestableValues"
            :scope-key="`${accountId}:${protocol}:${sourceId}`"
          />
        </el-form-item>

        <el-form-item
          :label="$t('AssetRequestDuration')"
          required
        >
          <div>
            <el-input-number
              v-model="duration"
              :min="1"
              :max="selectedScope.max_duration_minutes"
              :precision="0"
              controls-position="right"
            />

            <div class="request-field-help">
              {{ $t('AssetRequestMaxDuration') }}:
              {{ formatMaxDuration(selectedScope.max_duration_minutes) }}
            </div>
            <div v-if="selectedScope.connect_max_duration_minutes != null" class="request-field-help">
              {{ $t('AssetRequestConnectBuffer', { minutes: 5 }) }}
            </div>
          </div>
        </el-form-item>

        <el-form-item
          :label="$t('AssetRequestReason')"
          required
        >
          <el-input
            v-model="reason"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
          />
        </el-form-item>
      </template>
    </el-form>

    <el-alert
      v-if="submitError"
      :title="submitError"
      type="error"
      :closable="false"
      show-icon
    />

    <template #footer>
      <el-button
        :disabled="submitting"
        @click="$emit('update:modelValue', false)"
      >
        {{ $t('Cancel') }}
      </el-button>

      <el-button
        type="primary"
        :disabled="!canSubmit"
        :loading="submitting"
        @click="submit"
      >
        {{ $t('Submit') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script>
import PermissionActions from '@/views/perms/AssetPermission/components/PermissionActions.vue'

const BITS = { connect: 1, upload: 2, download: 4, copy: 8, paste: 16, delete: 32, share: 64 }
const namesForMask = mask => Object.keys(BITS).filter(name => (mask & BITS[name]) === BITS[name])

export default {
  name: 'AssetAccessRequestDialog',
  components: { PermissionActions },

  props: {
    modelValue: Boolean,
    assetId: {
      type: String,
      required: true
    },
    assetName: {
      type: String,
      required: true
    },
    actionTree: { type: Array, default: () => [] },
    options: {
      type: Array,
      default: () => []
    }
  },

  emits: ['update:modelValue', 'submitted'],

  data() {
    return {
      accountId: '',
      protocol: '',
      sourceId: '',
      selectedActions: [],
      duration: 30,
      reason: '',
      submitting: false,
      submitError: '',
      clientRequestId: '',
      lastPayload: '',
      disposed: false
    }
  },

  computed: {
    accounts() {
      const accounts = new Map()
      for (const item of this.options) {
        const previous = accounts.get(item.account_id)
        accounts.set(item.account_id, {
          account_id: item.account_id,
          account_username: item.account_username,
          disabled: !item.requestable_actions && (previous?.disabled ?? true)
        })
      }
      return [...accounts.values()]
    },
    protocols() {
      const protocols = new Map()
      for (const item of this.options.filter(item => item.account_id === this.accountId)) {
        protocols.set(item.protocol, {
          value: item.protocol,
          disabled: !item.requestable_actions && (protocols.get(item.protocol)?.disabled ?? true)
        })
      }
      return [...protocols.values()]
    },
    sources() {
      return this.options.filter(item => item.account_id === this.accountId && item.protocol === this.protocol && item.requestable_actions)
    },
    selectedScope() {
      return this.sources.find(item => item.source_authorization_id === this.sourceId) || null
    },
    grantedValues() {
      return namesForMask(this.selectedScope?.current_actions || 0)
    },
    requestableValues() {
      return namesForMask(this.selectedScope?.requestable_actions || 0)
    },
    actionMask() {
      return this.selectedActions.reduce((mask, name) => mask | (BITS[name] || 0), 0)
    },

    canSubmit() {
      const scope = this.selectedScope

      return Boolean(
        scope &&
        !this.submitting &&
        this.reason.trim() &&
        Number.isInteger(this.duration) &&
        this.duration > 0 &&
        this.duration <= scope.max_duration_minutes &&
        this.actionMask > 0 &&
        ((scope.current_actions | this.actionMask) & BITS.connect) !== 0 &&
        (this.actionMask & ~scope.requestable_actions) === 0
      )
    }
  },

  watch: {
    modelValue(open) {
      if (!open) return

      this.accountId = this.accounts.find(item => !item.disabled)?.account_id || ''
      this.reason = ''
      this.submitError = ''
      this.clientRequestId = ''
      this.lastPayload = ''
      this.resetAccount()
    }
  },

  beforeUnmount() {
    this.disposed = true
  },

  methods: {
    formatMaxDuration(value) {
      const minutes = Number(value)
      if (!Number.isSafeInteger(minutes) || minutes < 0) return '—'
      const format = new Intl.NumberFormat(this.$i18n.locale)
      return this.$t('AssetRequestDurationEquivalent', {
        minutes: format.format(minutes),
        hours: format.format(Math.floor(minutes / 60)),
        remainder: format.format(minutes % 60)
      })
    },
    resetAccount() {
      this.protocol = this.protocols.find(item => !item.disabled)?.value || ''
      this.resetProtocol()
    },
    resetProtocol() {
      this.sourceId = this.sources.length === 1 ? this.sources[0].source_authorization_id : ''
      this.resetScope()
    },
    resetScope() {
      this.selectedActions = []
      this.duration = Math.min(30, this.selectedScope?.max_duration_minutes || 1)
      this.submitError = ''
    },

    async submit() {
      if (!this.canSubmit) return

      const scope = this.selectedScope

      const payload = {
        account_id: scope.account_id,
        source_authorization_id: scope.source_authorization_id,
        protocol: scope.protocol,
        actions: this.actionMask,
        duration_minutes: this.duration,
        reason: this.reason.trim()
      }

      this.submitting = true
      this.submitError = ''

      try {
        const fingerprint = JSON.stringify(payload)

        if (
          !this.clientRequestId ||
          fingerprint !== this.lastPayload
        ) {
          this.clientRequestId = crypto.randomUUID()
          this.lastPayload = fingerprint
        }

        const response = await this.$axios.post(
          `/api/v1/perms/asset-catalog/${encodeURIComponent(this.assetId)}/access-requests/`,
          {
            ...payload,
            client_request_id: this.clientRequestId
          },
          { disableFlashErrorMsg: true }
        )

        if (this.disposed) return

        if (!response?.id || response.status !== 'pending') {
          throw new Error('Unexpected request response')
        }

        this.$emit('submitted', response)
        this.$emit('update:modelValue', false)

      } catch (error) {
        if (this.disposed) return

        const status = error.response?.status

        const body = error.response?.data
        const code = Array.isArray(body?.code) ? body.code[0] : body?.code
        const remaining = Number(Array.isArray(body?.remaining_minutes) ? body.remaining_minutes[0] : body?.remaining_minutes)
        if (['connect_window', 'source_window'].includes(code) && Number.isFinite(remaining)) {
          this.submitError = this.$t(code === 'connect_window' ? 'AssetRequestConnectWindowSubmit' : 'AssetRequestSourceWindow', { minutes: remaining })
        } else {
          this.submitError = this.$t([400, 403, 404, 409].includes(status)
            ? 'AssetRequestScopeChanged' : 'AssetRequestSubmitError')
        }
      } finally {
        if (!this.disposed) {
          this.submitting = false
        }
      }
    }
  }
}
</script>

<style scoped>
.request-field-help {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
  margin-top: 6px;
}
</style>

<style>
/* PAM RC6: local dialog presentation, native Element Plus states retained. */
.el-dialog.pam-permission-request-dialog {
  --el-dialog-border-radius: 8px;
  border-radius: 8px;
}
.el-dialog.pam-permission-request-dialog .el-dialog__footer .el-button {
  min-height: 32px;
  min-width: 88px;
  padding-inline: 16px;
  border-radius: 5px;
  font-weight: 500;
}
.el-dialog.pam-permission-request-dialog .el-dialog__footer .el-button + .el-button {
  margin-left: 10px;
}
.el-dialog.pam-permission-request-dialog .el-dialog__footer .el-button .el-icon {
  margin-right: 4px;
  font-size: 14px;
}
.el-dialog.pam-permission-request-dialog .el-input__wrapper,
.el-dialog.pam-permission-request-dialog .el-select__wrapper,
.el-dialog.pam-permission-request-dialog .el-textarea__inner {
  border-radius: 4px;
}
</style>
