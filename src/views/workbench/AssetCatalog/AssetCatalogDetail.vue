<template>
  <div class="asset-catalog-detail">
    <el-skeleton
      v-if="loading"
      :rows="5"
      animated
    />

    <el-alert
      v-else-if="loadError"
      :title="loadError"
      type="warning"
      :closable="false"
      show-icon
    />

    <template v-else-if="asset">
      <DetailCard
        :title="$t('Basic')"
        :items="detailItems"
      />

      <el-card v-loading="optionsLoading" shadow="never" class="current-permissions-card">
        <template #header>
          <div class="request-card-header">
            <span class="request-card-title">{{ $t('AssetRequestCurrentPermissions') }}</span>
            <el-button text :disabled="optionsLoading || requestOpen" :title="$t('Refresh')"
              :aria-label="$t('Refresh')" @click="loadRequestOptions()">
              <svg-icon icon-class="refresh" />
            </el-button>
          </div>
        </template>
        <el-alert v-if="optionsError" :title="$t('AssetCatalogLoadError')" type="warning" :closable="false" />
        <template v-else>
          <p v-if="!currentPermissions.length && !optionsLoading" class="request-options-note">{{ $t('AssetRequestNoCurrentPermissions') }}</p>
          <div v-for="item in currentPermissions" :key="`${item.account_id}:${item.protocol}`" class="permission-snapshot-row">
            <div class="permission-snapshot-account">{{ item.account_username }}</div>
            <div class="permission-snapshot-tags" :class="`permission-tone-${item.protocol}`">
              <el-tag class="permission-protocol" effect="dark">{{ item.protocol.toUpperCase() }}</el-tag>
              <el-tag v-for="action in permissionTags(item)" :key="action.bit" effect="plain"
                :class="action.granted ? 'permission-granted' : 'permission-missing'"
                :title="$t(action.granted ? 'AssetRequestPermissionGranted' : 'AssetRequestPermissionMissing')">
                {{ action.label }}
              </el-tag>
            </div>
          </div>
        </template>
      </el-card>

      <el-card
        v-loading="optionsLoading"
        shadow="never"
        class="request-options-card"
      >
        <template #header>
          <div class="request-card-header">
            <span class="request-card-title">{{ $t('AssetRequestConfiguration') }}</span>

            <el-button
              class="request-more-button"
              type="primary"
              size="default"
              :loading="optionsLoading"
              :disabled="optionsLoading || optionsError || !submissionEnabled || !requestOptions.length"
              @click="openRequest"
            >
              <el-icon v-if="!optionsLoading"><Plus /></el-icon>
              <span>{{ $t('AssetRequestMoreAccess') }}</span>
            </el-button>
          </div>
        </template>

        <el-alert
          v-if="optionsError"
          :title="$t('AssetCatalogLoadError')"
          type="warning"
          :closable="false"
          show-icon
        />

        <template v-else>
          <p v-if="!optionsLoading && (!submissionEnabled || !requestOptions.length)" class="request-options-note">
            {{ $t('AssetRequestNoOptions') }}
          </p>

          <p v-else-if="!optionsLoading" class="request-options-note">
            {{ $t('AssetRequestAvailable') }}
          </p>
        </template>

        <section class="request-submitted" v-loading="pendingLoading">
          <div class="request-card-header">
            <span class="request-card-title">{{ $t('AssetRequestPendingCount', { count: pendingRequestCount ?? '—' }) }}</span>
            <el-button text :title="$t('Refresh')" :aria-label="$t('Refresh')"
              :disabled="pendingLoading" @click="loadPendingRequests()">
              <svg-icon icon-class="refresh" />
            </el-button>
          </div>
          <el-table v-if="pendingRows.length" :data="pendingRows" row-key="id"
            style="width: 100%" @row-click="openPendingDetail">
            <el-table-column :label="$t('Account')" min-width="120" show-overflow-tooltip>
              <template #default="{ row }">
                <el-link type="primary" underline="never" @click.stop="openPendingDetail(row)">
                  {{ row.account_display_name || `${$t('Account')} #${String(row.account_id).slice(0, 8)}` }}
                </el-link>
              </template>
            </el-table-column>
            <el-table-column :label="$t('Protocol')" width="90">
              <template #default="{ row }">{{ row.protocol?.toUpperCase() }}</template>
            </el-table-column>
            <el-table-column :label="$t('AssetRequestActions')" min-width="155" show-overflow-tooltip>
              <template #default="{ row }">{{ formatActions(row.actions) }}</template>
            </el-table-column>
            <el-table-column prop="duration_minutes" :label="$t('AssetRequestDurationShort')" width="110" />
            <el-table-column prop="reason" :label="$t('AssetRequestReason')" min-width="140" show-overflow-tooltip />
            <el-table-column :label="$t('DateCreated')" min-width="155">
              <template #default="{ row }">{{ formatPendingDate(row.date_created) }}</template>
            </el-table-column>
            <el-table-column :label="$t('Status')" width="110">
              <template #default><el-tag type="warning">{{ $t('AssetRequestStatusPending') }}</el-tag></template>
            </el-table-column>
          </el-table>
          <el-pagination v-if="pendingRequestCount > pendingPageSize"
            class="pending-pagination" small background layout="prev, pager, next"
            :current-page="pendingPage" :page-size="pendingPageSize" :total="pendingRequestCount"
            @current-change="changePendingPage" />
        </section>

        <el-alert
          v-if="pendingRequestError"
          class="request-submitted"
          :title="$t('AssetRequestHistoryLoadError')"
          type="warning"
          :closable="false"
          show-icon
        />

        <AssetAccessRequestDialog
          v-model="requestOpen"
          :asset-id="assetId"
          :asset-name="asset.display_name"
          :options="requestOptions"
          :action-tree="actionTree"
          @submitted="handleSubmitted"
        />
      </el-card>

    </template>
  </div>
</template>

<script>
import { Plus } from '@element-plus/icons-vue'
import DetailCard from '@/components/Cards/DetailCard/index.vue'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { formatGreenTags } from '@/utils/pamDetailTags'

import AssetAccessRequestDialog from './AssetAccessRequestDialog.vue'

const API_URL = '/api/v1/perms/asset-catalog/'

export default {
  name: 'AssetCatalogDetail',

  components: {
    DetailCard,
    Plus,
    AssetAccessRequestDialog
  },

  props: {
    assetId: {
      type: String,
      required: true
    }
  },

  data() {
    return {
      asset: null,
      loading: true,
      loadError: '',
      disposed: false,
      requestOptions: [],
      currentPermissions: [],
      actionTree: [],
      optionsLoading: false,
      optionsError: false,
      submissionEnabled: false,
      requestOpen: false,
      pendingRequestCount: null,
      pendingRows: [],
      pendingPage: 1,
      pendingPageSize: 5,
      pendingLoading: false,
      pendingRequestError: false,
      pendingRequestSeq: 0
    }
  },

  computed: {
    detailItems() {
      const asset = this.asset || {}

      const displayValue = value => {
        if (Array.isArray(value)) {
          return value.length
            ? value.join(', ')
            : '—'
        }

        return value == null || value === ''
          ? '—'
          : String(value)
      }

      return [
        {
          name: 'display_name',
          key: this.$t('Name'),
          value: displayValue(asset.display_name)
        },
        {
          name: 'address',
          key: this.$t('Address'),
          value: displayValue(asset.address)
        },
        {
          name: 'platform',
          key: this.$t('Platform'),
          value: displayValue(asset.platform)
        },
        {
          name: 'protocols',
          key: this.$t('Protocols'),
          value: displayValue(asset.protocols),
          formatter: formatGreenTags
        }
      ]
    }
  },

  mounted() {
    this.loadAsset()
  },

  beforeUnmount() {
    this.disposed = true
  },

  methods: {
    permissionTags(item) {
      const bits = [
        [1, 'AssetRequestConnect'], [2, 'AssetRequestUpload'], [4, 'AssetRequestDownload'],
        [8, 'AssetRequestCopy'], [16, 'AssetRequestPaste'], [32, 'AssetRequestDelete'], [64, 'AssetRequestShare']
      ]
      return [{ bit: 0, label: this.$t('AssetRequestViewLabel'), granted: true },
        ...bits.filter(([bit]) => Number(item.supported_actions) & bit)
          .map(([bit, key]) => ({ bit, label: this.$t(key), granted: Boolean(Number(item.current_actions) & bit) }))]
    },
    formatActions(mask) {
      return [
        [1, 'AssetRequestConnect'],
        [2, 'AssetRequestUpload'],
        [4, 'AssetRequestDownload'],
        [8, 'AssetRequestCopy'],
        [16, 'AssetRequestPaste'],
        [32, 'AssetRequestDelete'],
        [64, 'AssetRequestShare']
      ]
        .filter(([bit]) => (Number(mask) & bit) === bit)
        .map(([, label]) => this.$t(label))
        .join(', ')
    },

    async openRequest() {
      await this.loadRequestOptions()

      if (
        !this.disposed &&
        this.asset &&
        this.submissionEnabled &&
        this.requestOptions.length
      ) {
        this.requestOpen = true
      }
    },

    handleSubmitted() {
      this.$message.success(this.$t('AssetRequestPending'))
      this.pendingPage = 1
      this.loadPendingRequests()
      this.loadRequestOptions()
    },

    formatPendingDate(value) {
      return value ? toSafeLocalDateStr(value) : '—'
    },

    changePendingPage(page) {
      this.pendingPage = page
      this.loadPendingRequests()
    },

    openPendingDetail(row) {
      if (!row?.id || this.disposed) return
      const org = this.$store.getters.currentOrg
      const orgId = typeof org === 'string' ? org : org?.id
      if (!orgId) return
      this.$router.push({
        name: 'MyAccessRequests',
        query: { request_id: String(row.id), request_org_id: String(orgId) }
      })
    },

    async loadPendingRequests() {
      const seq = ++this.pendingRequestSeq

      this.pendingRequestError = false
      this.pendingLoading = true
      this.pendingRows = []
      try {
        const data = await this.$axios.get(
          `${API_URL}my-requests/`,
          {
            params: {
              asset_id: this.assetId,
              status: 'pending',
              limit: this.pendingPageSize,
              offset: (this.pendingPage - 1) * this.pendingPageSize
            },
            disableFlashErrorMsg: true
          }
        )

        if (
          this.disposed ||
          seq !== this.pendingRequestSeq
        ) {
          return
        }

        if (
          !Number.isInteger(data?.count) ||
          data.count < 0 || !Array.isArray(data.results)
        ) {
          throw new Error('Invalid request history response')
        }

        this.pendingRequestCount = data.count
        const lastPage = Math.max(1, Math.ceil(data.count / this.pendingPageSize))
        if (this.pendingPage > lastPage) {
          this.pendingPage = lastPage
          return this.loadPendingRequests()
        }
        this.pendingRows = data.results
      } catch {
        if (
          !this.disposed &&
          seq === this.pendingRequestSeq
        ) {
          this.pendingRequestCount = null
          this.pendingRequestError = true
          this.pendingRows = []
        }
      } finally {
        if (!this.disposed && seq === this.pendingRequestSeq) this.pendingLoading = false
      }
    },

    async loadRequestOptions() {
      this.submissionEnabled = false
      this.requestOptions = []
      this.currentPermissions = []
      this.actionTree = []
      this.optionsLoading = true
      this.optionsError = false

      try {
        const data = await this.$axios.get(
          `${API_URL}${encodeURIComponent(this.assetId)}/request-options/`,
          { disableFlashErrorMsg: true }
        )

        if (this.disposed) return

        this.submissionEnabled =
          data.submission_enabled === true

        this.currentPermissions = Array.isArray(data.current_permissions) ? data.current_permissions : []
        this.actionTree = Array.isArray(data.action_tree) ? data.action_tree : []
        this.requestOptions = Array.isArray(data.options)
          ? data.options
          : []
      } catch (error) {
        if (this.disposed) return

        const status = error.response?.status

        if (status === 403 || status === 404) {
          this.asset = null
          this.loadError = this.$t('AssetCatalogUnavailable')
        } else {
          this.optionsError = true
        }
      } finally {
        if (!this.disposed) {
          this.optionsLoading = false
        }
      }
    },

    async loadAsset() {
      this.loading = true
      this.loadError = ''
      this.asset = null

      try {
        const data = await this.$axios.get(
          `${API_URL}${encodeURIComponent(this.assetId)}/`,
          {
            disableFlashErrorMsg: true
          }
        )

        if (this.disposed) {
          return
        }

        if (
          String(data?.id) !== this.assetId ||
          typeof data?.display_name !== 'string'
        ) {
          throw new Error('Invalid catalog response')
        }

        // Keep only the Catalog display fields.
        this.asset = {
          display_name: data.display_name,
          address: data.address,
          platform: data.platform,
          protocols: data.protocols
        }

        this.loadRequestOptions()
        this.loadPendingRequests()

      } catch (error) {
        if (this.disposed) {
          return
        }

        const status = error.response?.status

        this.loadError = this.$t(
          status === 403 || status === 404
            ? 'AssetCatalogUnavailable'
            : 'AssetCatalogLoadError'
        )

      } finally {
        if (!this.disposed) {
          this.loading = false
        }
      }
    }
  }
}
</script>

<style scoped>
.asset-catalog-detail {
  padding: 16px 20px;
}

.request-options-card {
  margin-top: 16px;
}

.request-options-card :deep(.el-card__header) {
  padding: 12px 16px;
}

.request-options-card :deep(.el-card__body) {
  padding: 16px;
}

.request-options-note {
  color: var(--el-text-color-secondary);
  margin: 0;
  line-height: 1.5;
}

.request-card-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.request-card-title {
  font-weight: 500;
}

.request-more-button {
  min-height: 32px;
  padding-inline: 14px;
  border-radius: var(--list-corner-radius, 4px);
  margin-left: auto;
}

.request-more-button :deep(.el-icon) {
  margin-right: 6px;
  font-size: 14px;
}

.request-submitted {
  margin-top: 12px;
}
.pending-pagination {
  justify-content: flex-end;
  margin-top: 12px;
}

.current-permissions-card { margin-top: 16px; }
.current-permissions-card :deep(.el-card__header) { padding: 12px 16px; }
.current-permissions-card :deep(.el-card__body) { padding: 8px 16px; }
.permission-snapshot-row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 12px; padding: 10px 0; }
.permission-snapshot-row + .permission-snapshot-row { border-top: 1px solid var(--el-border-color-lighter); }
.permission-snapshot-account { flex: 0 1 110px; min-width: 0; font-weight: 500; overflow-wrap: anywhere; padding-top: 3px; }
.permission-snapshot-tags { display: flex; flex: 1 1 240px; min-width: 0; flex-wrap: wrap; align-items: center; gap: 6px; --permission-tone: #5277a7; --permission-light: #edf2f8; --permission-border: #b9cbe1; }
.permission-tone-ssh { --permission-tone: #167b83; --permission-light: #e2f3f4; --permission-border: #96c8cd; }
.permission-tone-sftp { --permission-tone: #3567b1; --permission-light: #eaf1fb; --permission-border: #a9c1e7; }
.permission-tone-rdp { --permission-tone: #387c50; --permission-light: #e8f4eb; --permission-border: #a8cfb2; }
.permission-tone-vnc { --permission-tone: #7654a3; --permission-light: #f0eaf8; --permission-border: #c7b4df; }
.permission-snapshot-tags .el-tag.permission-protocol {
  --el-tag-bg-color: var(--permission-tone); --el-tag-border-color: var(--permission-tone); --el-tag-text-color: #fff;
  background-color: var(--permission-tone) !important; border-color: var(--permission-tone) !important; color: #fff !important; font-weight: 600;
}
.permission-snapshot-tags .el-tag.permission-granted {
  --el-tag-bg-color: var(--permission-light); --el-tag-border-color: var(--permission-border); --el-tag-text-color: var(--permission-tone);
  background-color: var(--permission-light) !important; border-color: var(--permission-border) !important; color: var(--permission-tone) !important;
}
.permission-snapshot-tags .el-tag.permission-missing {
  --el-tag-bg-color: var(--el-fill-color-light); --el-tag-border-color: var(--el-border-color-lighter); --el-tag-text-color: var(--el-text-color-secondary);
  background-color: var(--el-fill-color-light) !important; border-color: var(--el-border-color-lighter) !important; color: var(--el-text-color-secondary) !important;
}
</style>
