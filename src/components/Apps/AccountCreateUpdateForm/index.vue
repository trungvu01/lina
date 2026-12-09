<template>
  <AutoDataForm
    v-bind="$data"
    v-if="!loading"
    ref="AutoDataForm"
    :class="addTemplate ? '' : 'account-add'"
    :submit-btn-text="submitBtnText"
    @submit="confirm"
  />
</template>

<script>
import AutoDataForm from '@/components/Form/AutoDataForm/index.vue'
import { encryptPassword } from '@/utils/session-encrypt'
import {
  accountFieldsMeta,
  getSecretTypeOptions
} from '@/components/Apps/AccountCreateUpdateForm/const'

export default {
  name: 'AccountCreateForm',
  components: {
    AutoDataForm
  },
  props: {
    asset: {
      type: Object,
      default: null
    },
    platform: {
      type: Object,
      default: null
    },
    account: {
      type: Object,
      default: () => ({})
    },
    // 默认组件密码加密
    encryptPassword: {
      type: Boolean,
      default: true
    },
    rotationEdit: {
      type: Boolean,
      default: false
    },
    addTemplate: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      loading: true,
      pamRotationManaged: false,
      pamRotationSchedule: null,
      isDisabled: false,
      usernameChanged: false,
      followingTemplate: this.account?.follow_template ?? this.addTemplate,
      submitBtnText: this.$t('Confirm'),
      iPlatform: {
        automation: {},
        su_enabled: false,
        protocols: [
          {
            name: 'ssh',
            secret_types: [
              'password',
              'ssh_key',
              'ssh_certificate',
              'token',
              'access_key',
              'api_key'
            ]
          }
        ]
      },
      url: '/api/v1/accounts/accounts/',
      form: Object.assign(
        { on_invalid: 'error', ...(this.addTemplate ? { follow_template: true } : {}) },
        this.account || {}
      ),
      encryptedFields: ['secret'],
      fields: [
        [
          this.$t('Basic'),
          ['name', 'username', 'privileged', 'su_from', 'su_from_username', 'template']
        ],
        [this.$t('Asset'), ['nodes', 'assets']],
        [
          this.$t('Credentials'),
          [
            'follow_template',
            'secret_type',
            'password',
            'ssh_key',
            'token',
            'access_key',
            'passphrase',
            'api_key',
            'secret_reset',
            'pam_rotation_interval'
          ]
        ],
        [this.$t('Other'), ['push_now', 'params', 'on_invalid', 'is_active', 'comment']]
      ],
      fieldsMeta: accountFieldsMeta(this),
      hasSaveContinue: false
    }
  },
  watch: {
    '$route.query': {
      handler(nv, ov) {
        if (nv && (nv.flag === 'move' || nv.flag === 'copy')) {
          this.isDisabled = true
        }
      },
      immediate: true
    }
  },
  async mounted() {
    try {
      await this.getPlatform()
      this.setSecretTypeOptions()
      await this.loadRotationSettings()
      this.getDefaultAssets()
    } finally {
      this.loading = false
    }
  },
  methods: {
    async loadRotationSettings() {
      const platformType =
        this.iPlatform?.type?.value || this.iPlatform?.type

      const secretType =
        this.account?.secret_type?.value || this.account?.secret_type

      this.pamRotationManaged = Boolean(
        this.rotationEdit &&
        this.account?.id &&
        this.account?.payload !== 'pam_account_clone' &&
        !this.addTemplate &&
        !this.isDisabled &&
        !this.$store.getters.currentOrgIsRoot &&
        this.$hasPerm('accounts.change_account') &&
        ['linux', 'windows'].includes(platformType) &&
        secretType === 'password'
      )

      if (!this.pamRotationManaged) return

      this.fieldsMeta.secret_reset.helpText =
        this.$t('PAMAutoRotationEditHelp')

      try {
        const result = await this.$axios.get(
          `/api/v1/accounts/accounts/${this.account.id}/auto-rotation/`
        )

        this.pamRotationSchedule = result

        // Do not activate legacy accounts merely by opening Edit.
        this.form.secret_reset = result.enabled

        this.form.pam_rotation_interval = result.enabled
          ? result.interval_minutes
          : 30

      } catch {
        this.$message.error(this.$t('PAMAutoRotationLoadError'))
      }
    },

    prepareRotationPayload(form) {
      const rawInterval = form.pam_rotation_interval
      delete form.pam_rotation_interval

      if (!this.pamRotationManaged) return true

      const original = this.pamRotationSchedule

      if (!original) {
        this.$message.error(this.$t('PAMAutoRotationLoadError'))
        return false
      }

      const secretType = form.secret_type?.value || form.secret_type

      const enabled = secretType === 'password' &&
        Boolean(form.secret_reset ?? original.enabled)

      const interval = Number(
        rawInterval ?? (original.enabled
          ? original.interval_minutes
          : 30)
      )

      // Preserve the legacy permission on unrelated edits.
      delete form.secret_reset

      const changed =
        enabled !== original.enabled ||
        (enabled && interval !== original.interval_minutes)

      if (!changed) return true

      if (enabled && ![30, 60, 480, 1440].includes(interval)) {
        this.$message.error(this.$t('PAMAutoRotationSaveError'))
        return false
      }

      if (enabled && (form.push_now || form.is_active === false)) {
        this.$message.error(this.$t('PAMAutoRotationConflict'))
        return false
      }

      if (
        enabled &&
        !original.enabled &&
        form[secretType]
      ) {
        this.$message.error(this.$t('PAMAutoRotationPasswordConflict'))
        return false
      }

      form.pam_auto_rotation = { enabled }

      if (enabled) {
        form.pam_auto_rotation.interval_minutes = interval
      }

      return true
    },

    async getDefaultAssets() {
      const assetId = this.$route.query.asset_id
      if (assetId && !this.form.name) {
        this.form.assets = [assetId]
      }
    },
    async getPlatform() {
      if (this.platform) {
        this.iPlatform = this.platform
      }
      if (!this.asset || !this.asset.platform) {
        return
      }
      const platformId = this.asset.platform.id
      this.iPlatform = await this.$axios.get(`/api/v1/assets/platforms/${platformId}/`)
    },
    setSecretTypeOptions() {
      const choices = getSecretTypeOptions(this)
      const secretTypes = []
      this.iPlatform.protocols?.forEach((p) => {
        secretTypes.push(...p['secret_types'])
      })
      if (!this.form?.secret_type) {
        this.form.secret_type = secretTypes[0]
      }
      this.fieldsMeta.secret_type.options = choices.filter((item) => {
        return secretTypes.indexOf(item.value) > -1
      })
    },
    confirm(form) {
      form = { ...form }

      if (!this.prepareRotationPayload(form)) return

      const secretType = form.secret_type || 'password'
      form.secret = form[secretType]
      form.secret = this.encryptPassword ? encryptPassword(form.secret) : form.secret

      // 如果不删除会明文显示
      delete form[secretType]

      if (!form.secret) {
        delete form['secret']
      }
      if (this.account?.name) {
        if (this.account.payload && this.account.payload === 'pam_account_clone') {
          this.$emit('add', form)
        } else {
          this.$emit('edit', form)
        }
      } else {
        this.$emit('add', form)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.account-add {
  :deep(.el-form-item) {
    //margin-bottom: 5px;

    .help-block {
      //margin-bottom: 5px;
    }
  }

  :deep(.form-group-header) {
    .hr-line-dashed {
      //margin: 5px 0;
    }

    h3 {
      margin-bottom: 10px;
    }
  }
}
</style>
