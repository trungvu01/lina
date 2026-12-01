<template>
  <Page v-bind="$attrs">
    <el-alert
      v-if="currentOrgIsRoot || !orgId"
      :title="$t('AssetRequestSelectOrg')"
      type="warning"
      :closable="false"
      show-icon
    />

    <div v-else class="my-access-requests">
      <TableAction
        :key="`${orgId}:${reviewMode}`"
        class="request-toolbar"
        :table-url="requestUrl"
        :has-left-actions="false"
        :has-right-actions="false"
        :has-search="true"
        :search-config="requestSearchConfig"
        :search-table="searchChanged"
      >
        <template #search-after>
          <el-button
            text
            :loading="loading"
            :title="$t('Refresh')"
            @click="loadRequests"
          >
            <svg-icon icon-class="refresh" />
          </el-button>
        </template>
      </TableAction>

      <el-alert
        v-if="loadError"
        class="request-load-error"
        :title="$t('AssetRequestHistoryLoadError')"
        type="error"
        :closable="false"
        show-icon
      />

      <el-card shadow="never" :body-style="{ padding: '0' }">
        <el-table
          v-loading="loading"
          :data="visibleRequestRows"
          row-key="id"
          :row-class-name="requestRowClass"
          @row-click="openDetail"
          style="width: 100%"
        >
          <el-table-column
            prop="asset_display_name"
            :label="$t('Asset')"
            min-width="240"
            class-name="request-asset-column"
          >
            <template #default="{ row }">
              <div class="request-tree-name" :class="{ 'request-tree-child': row.parent_request_id }">
                <span v-if="row.parent_request_id" class="request-tree-branch" aria-hidden="true" />
                <el-link type="primary" underline="never" class="request-asset-link"
                  :title="row.asset_display_name" @click.stop="openDetail(row)">
                  {{ row.asset_display_name }}
                </el-link>
              </div>
            </template>
          </el-table-column>

          <el-table-column
            v-if="reviewMode"
            prop="requester_display_name"
            :label="$t('AssetRequestRequester')"
            min-width="125"
          />

          <el-table-column
            :label="$t('Account')"
            min-width="110"
          >
            <template #default="{ row }">
              {{ accountLabel(row) }}
            </template>
          </el-table-column>

          <el-table-column
            :label="$t('Protocol')"
            width="85"
          >
            <template #default="{ row }">
              {{ row.protocol?.toUpperCase() }}
            </template>
          </el-table-column>

          <el-table-column
            :label="$t('AssetRequestActions')"
            min-width="135"
          >
            <template #default="{ row }">
              {{ formatActions(row.actions) }}
            </template>
          </el-table-column>

          <el-table-column width="100"
            prop="duration_minutes"
            :label="$t('AssetRequestDurationShort')"
          />

          <el-table-column
            :label="$t('Status')"
            width="105"
          >
            <template #default="{ row }">
              <el-tag
                :type="statusType(row.status)"
                :class="`pam-status-${row.status}`"
              >
                {{ statusLabel(row.status) }}
              </el-tag>
            </template>
          </el-table-column>

          <el-table-column
            prop="reason"
            :label="$t('AssetRequestReason')"
            min-width="135"
            show-overflow-tooltip
          />

          <el-table-column
            :label="$t('DateCreated')"
            min-width="155"
          >
            <template #default="{ row }">
              {{ formatDate(row.date_created) }}
            </template>
          </el-table-column>

          <el-table-column
            :label="$t('Actions')"
            :width="reviewMode ? 105 : 135"
            fixed="right"
          >
            <template #default="{ row }">
              <template v-if="reviewMode && row.status === 'pending'">
                <el-button
                  type="primary"
                  plain
                  size="small"
                  class="request-table-action"
                  :title="$t('AssetRequestApprove')"
                  :aria-label="$t('AssetRequestApprove')"
                  :disabled="!row.approval_enabled || Boolean(cancelId)"
                  @click.stop="reviewDecision(row, 'approve')"
                >
                  <el-icon><CircleCheck /></el-icon>
                </el-button>

                <el-button
                  type="danger"
                  plain
                  size="small"
                  class="request-table-action"
                  :title="$t('AssetRequestReject')"
                  :aria-label="$t('AssetRequestReject')"
                  :disabled="Boolean(cancelId)"
                  @click.stop="reviewDecision(row, 'reject')"
                >
                  <el-icon><CircleClose /></el-icon>
                </el-button>
              </template>

              <el-button
                v-else-if="!reviewMode && row.status === 'pending'"
                type="danger"
                plain
                size="small"
                class="request-cancel-button request-table-action"
                :title="$t('Cancel')"
                :aria-label="$t('Cancel')"
                :disabled="Boolean(cancelId)"
                @click.stop="cancelRequest(row)"
              >
                <svg-icon icon-class="pam-cancel-request" />
              </el-button>

              <template v-else-if="!reviewMode && row.can_rerequest">
                <el-button type="primary" plain size="small" class="request-table-action"
                  :title="$t('AssetRequestRetry')" :aria-label="$t('AssetRequestRetry')"
                  :disabled="Boolean(cancelId)" @click.stop="rerequest(row)">
                  <el-icon><Promotion /></el-icon>
                </el-button>
                <el-button type="danger" plain size="small" class="request-table-action"
                  :title="$t('AssetRequestCancelRetry')" :aria-label="$t('AssetRequestCancelRetry')"
                  :disabled="Boolean(cancelId)" @click.stop="cancelRerequest(row)">
                  <el-icon><Close /></el-icon>
                </el-button>
              </template>
              <span v-else>—</span>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="request-pagination"
          :current-page="page"
          :page-size="pageSize"
          :page-sizes="[15, 30, 50, 100]"
          :total="total"
          layout="total, ->, sizes, prev, pager, next"
          background
          @current-change="changePage"
          @size-change="changeSize"
        />
      </el-card>

      <Drawer
        v-model:visible="detailOpen"
        :title="$t('AssetRequestDetailTitle')"
        :has-footer="false"
        :close-on-click-modal="true"
        @closed="clearDetail"
      >
        <div v-loading="detailLoading" class="request-detail-body">
          <el-alert
            v-if="detailError"
            :title="$t('AssetRequestHistoryLoadError')"
            type="error"
            :closable="false"
            show-icon
          />

          <template v-if="detail">
            <div class="request-detail-toolbar">
              <el-tag
                :type="statusType(detail.status)"
                :class="`pam-status-${detail.status}`"
              >
                {{ statusLabel(detail.status) }}
              </el-tag>

              <div
                v-if="detail.status === 'pending'"
                class="request-detail-actions"
              >
                <template v-if="reviewMode">
                  <el-button
                    type="primary"
                    :disabled="!detail.approval_enabled || Boolean(cancelId)"
                    @click="reviewDecision(detail, 'approve')"
                  >
                    <el-icon><CircleCheck /></el-icon>
                    <span>{{ $t('AssetRequestApprove') }}</span>
                  </el-button>

                  <el-button
                    type="danger"
                    plain
                    :disabled="Boolean(cancelId)"
                    @click="reviewDecision(detail, 'reject')"
                  >
                    <el-icon><CircleClose /></el-icon>
                    <span>{{ $t('AssetRequestReject') }}</span>
                  </el-button>
                </template>

                <el-button
                  v-else
                  type="danger"
                  plain
                  :disabled="Boolean(cancelId)"
                  @click="cancelRequest(detail)"
                >
                  <svg-icon icon-class="pam-cancel-request" />
                  <span>{{ $t('Cancel') }}</span>
                </el-button>
              </div>
            </div>

            <el-alert v-if="detail.parent_request_id" :title="$t('AssetRequestRetryChild')"
              type="info" :closable="false" show-icon class="request-review-card" />
            <DetailCard
              :title="$t('Basic')"
              :items="nativeDetailItems"
            />

            <div
              v-if="detail.decided_at"
              class="request-review-card"
            >
              <DetailCard
                :title="$t('AssetRequestReviewInfo')"
                :items="nativeReviewItems"
              />
            </div>

            <el-alert
              v-if="detail.status === 'approved' && detail.revoked_at"
              class="request-review-card"
              :title="$t('AssetRequestGrantRevoked')"
              :description="formatDate(detail.revoked_at)"
              type="warning"
              :closable="false"
              show-icon
            />
            <el-alert
              v-else-if="detail.status === 'approved' && !detail.granted_authorization_id"
              class="request-review-card"
              :title="$t('AssetRequestApprovedNotGranted')"
              type="info"
              :closable="false"
              show-icon
            />
            <div v-if="!reviewMode && detail.can_rerequest" class="retry-detail-footer">
              <el-button plain :disabled="Boolean(cancelId)" @click="cancelRerequest(detail)">
                <el-icon><Close /></el-icon><span>{{ $t('AssetRequestCancelRetry') }}</span>
              </el-button>
              <el-button type="primary" :disabled="Boolean(cancelId)" @click="rerequest(detail)">
                <el-icon><Promotion /></el-icon><span>{{ $t('AssetRequestRetry') }}</span>
              </el-button>
            </div>
          </template>
        </div>
      </Drawer>

      <el-dialog
        v-model="rejectOpen"
        :title="$t('AssetRequestRejectDialogTitle')"
        width="600px"
        class="pam-reject-dialog"
        append-to-body
        destroy-on-close
        :close-on-click-modal="false"
        :close-on-press-escape="!cancelId"
        :show-close="!cancelId"
        @closed="clearReject"
      >
        <div v-if="rejectTarget" class="reject-request-summary">
          <div class="reject-request-icon">
            <svg-icon icon-class="pam-cancel-request" />
          </div>

          <div>
            <div class="reject-request-name">
              {{ rejectTarget.asset_display_name }}
            </div>

            <div class="reject-request-subtitle">
              {{ accountLabel(rejectTarget) }}
              ·
              {{ rejectTarget.protocol?.toUpperCase() }}
            </div>
          </div>
        </div>

        <p class="reject-request-help">
          {{ $t('AssetRequestRejectHelp') }}
        </p>

        <el-form label-position="top">
          <el-form-item
            :label="$t('AssetRequestRejectReason')"
            required
          >
            <el-input
              v-model="rejectReason"
              type="textarea"
              :rows="5"
              maxlength="1000"
              resize="vertical"
              show-word-limit
              :disabled="Boolean(cancelId)"
              :placeholder="$t('AssetRequestRejectPlaceholder')"
            />
          </el-form-item>
          <el-form-item v-if="rejectTiming" :label="$t('AssetRequestRetry')">
            <el-switch v-model="allowRetry" :disabled="Boolean(cancelId)" />
            <div class="retry-help">{{ $t('AssetRequestRetryHelp') }}</div>
          </el-form-item>
        </el-form>

        <template #footer>
          <el-button
            :disabled="Boolean(cancelId)"
            @click="rejectOpen = false"
          >
            {{ $t('Cancel') }}
          </el-button>

          <el-button
            type="danger"
            :loading="Boolean(cancelId)"
            :disabled="!canSubmitReject || Boolean(cancelId)"
            @click="submitReject"
          >
            <el-icon><CircleClose /></el-icon>
            <span>{{ $t('AssetRequestReject') }}</span>
          </el-button>
        </template>
      </el-dialog>
    </div>
  </Page>
</template>

<script>
import Page from '@/layout/components/Page'
import TableAction from '@/components/Table/ListTable/TableAction/index.vue'
import Drawer from '@/components/Drawer/index.vue'
import DetailCard from '@/components/Cards/DetailCard/index.vue'
import { formatGreenTags, formatBlueTags } from '@/utils/pamDetailTags'
import { CircleCheck, CircleClose, Promotion, Close } from '@element-plus/icons-vue'
import { mapGetters } from 'vuex'
import { toSafeLocalDateStr } from '@/composables/useDateTime'

const API_URL = '/api/v1/perms/asset-catalog/my-requests/'

const ACTIONS = [
  [1, 'AssetRequestConnect'],
  [2, 'AssetRequestUpload'],
  [4, 'AssetRequestDownload'],
  [8, 'AssetRequestCopy'],
  [16, 'AssetRequestPaste'],
  [32, 'AssetRequestDelete'],
  [64, 'AssetRequestShare']
]

export default {
  name: 'MyAccessRequests',

  components: {
    Page,
    TableAction,
    Drawer,
    DetailCard,
    CircleCheck,
    CircleClose,
    Promotion,
    Close
  },

  props: {
    reviewMode: {
      type: Boolean,
      default: false
    }
  },

  data() {
    return {
      rows: [],
      total: 0,
      page: 1,
      pageSize: 15,
      searchQuery: {},
      loading: false,
      loadError: false,
      requestSeq: 0,
      cancelId: '',
      inactive: false,
      disposed: false,
      detailOpen: false,
      linkedRequestKey: '',
      detailLoading: false,
      detailError: false,
      detail: null,
      detailSeq: 0,
      rejectOpen: false,
      rejectTarget: null,
      rejectReason: '',
      rejectTiming: false,
      allowRetry: false,
      rejectOrgId: ''
    }
  },

  computed: {
    visibleRequestRows() {
      // Keep the server's root-group pagination and filtered children. Render
      // flat copies, so el-table does not add a collapsible tree expander.
      const output = []
      for (const row of this.rows) {
        const { children, ...parent } = row
        output.push(parent)
        for (const child of (Array.isArray(children) ? children : [])) {
          const { children: nested, ...record } = child
          output.push(record)
        }
      }
      return output
    },
    ...mapGetters(['currentOrg', 'currentOrgIsRoot']),

    requestUrl() {
      return this.reviewMode
        ? '/api/v1/perms/asset-catalog/review-requests/'
        : API_URL
    },

    requestSearchConfig() {
      const statuses = ['pending', 'approved', 'rejected', 'cancelled']
      const protocols = ['ssh', 'sftp', 'rdp', 'vnc']
      return {
        getUrlQuery: false,
        fieldMenuClass: 'pam-asset-request-search',
        fieldOptions: [
          { value: 'asset_name', label: this.$t('Asset'), type: 'string' },
          { value: 'user', label: this.$t('User'), type: 'string' },
          {
            value: 'status', label: this.$t('Status'), type: 'choice',
            children: statuses.map(value => ({ value, label: this.statusLabel(value) }))
          },
          {
            value: 'protocol', label: this.$t('Protocol'), type: 'choice',
            children: protocols.map(value => ({ value, label: value.toUpperCase() }))
          }
        ]
      }
    },

    canSubmitReject() {
      const reason = this.rejectReason.trim()

      return Boolean(
        this.rejectTarget &&
        this.rejectOrgId === this.orgId &&
        reason.length > 0 &&
        reason.length <= 1000
      )
    },

    nativeDetailItems() {
      return this.detailFields.map(([key, value], index) => ({
        name: `field_${index}`,
        key,
        formatter:
          key === this.$t('AssetRequestActions')
            ? formatBlueTags
            : key === this.$t('Protocol')
              ? formatGreenTags
              : undefined,
        value: value == null || value === ''
          ? '—'
          : String(value)
      }))
    },

    nativeReviewItems() {
      if (!this.detail) return []

      return [
        {
          name: 'decided_at',
          key: this.$t('AssetRequestDecisionDate'),
          value: this.formatDate(this.detail.decided_at)
        },
        {
          name: 'decision_reason',
          key: this.$t(
            this.detail.status === 'rejected'
              ? 'AssetRequestRejectReason'
              : 'AssetRequestDecisionReason'
          ),
          value: this.detail.decision_reason || '—'
        }
      ]
    },

    detailFields() {
      const row = this.detail

      if (!row) return []

      return [
        [this.$t('Asset'), row.asset_display_name],
        ...(this.reviewMode ? [
          [this.$t('AssetRequestRequester'), row.requester_display_name]
        ] : []),
        [this.$t('Account'), this.accountLabel(row)],
        [this.$t('Protocol'), row.protocol?.toUpperCase()],
        [this.$t('AssetRequestActions'), this.formatActions(row.actions)],
        [this.$t('AssetRequestDuration'), row.duration_minutes],
        [this.$t('AssetRequestReason'), row.reason],
        [this.$t('DateCreated'), this.formatDate(row.date_created)]
      ]
    },

    orgId() {
      const org = this.currentOrg
      return typeof org === 'string' ? org : org?.id || ''
    }
  },

  watch: {
    '$route.fullPath'() {
      this.openLinkedRequest()
    },
    orgId: {
      immediate: true,

      handler() {
        this.requestSeq++
        this.detailOpen = false
        this.clearDetail()
        this.closeReject()
        this.rows = []
        this.total = 0
        this.page = 1
        this.searchQuery = {}

        this.linkedRequestKey = ''
        if (!this.inactive) {
          this.loadRequests()
          this.openLinkedRequest()
        }
      }
    }
  },

  mounted() {
    this.openLinkedRequest()
  },

  activated() {
    if (this.inactive) {
      this.inactive = false
      this.loadRequests()
    }
    this.openLinkedRequest()
  },

  deactivated() {
    this.linkedRequestKey = ''
    this.inactive = true
    this.detailOpen = false
    this.clearDetail()
    this.closeReject()
    this.requestSeq++
    this.loading = false
    this.rows = []
    this.total = 0
  },

  beforeUnmount() {
    this.disposed = true
    this.detailOpen = false
    this.clearDetail()
    this.closeReject()
    this.requestSeq++
  },

  methods: {
    openLinkedRequest() {
      if (this.reviewMode || this.disposed || this.inactive || this.currentOrgIsRoot || !this.orgId) return
      if (this.$route.name !== 'MyAccessRequests') return
      const { request_id: id, request_org_id: org } = this.$route.query
      if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return
      if (org !== String(this.orgId)) return
      const key = `${org}:${id}`
      if (key === this.linkedRequestKey) return
      this.linkedRequestKey = key
      this.openDetail({ id })
    },
    clearDetail() {
      if (this.detailOpen) return

      this.detailSeq++
      this.detail = null
      this.detailLoading = false
      this.detailError = false
    },

    async openDetail(row) {
      if (!row?.id || this.disposed || this.inactive) return

      const seq = ++this.detailSeq
      const orgId = this.orgId

      this.detail = null
      this.detailOpen = true
      this.detailLoading = true
      this.detailError = false

      try {
        const data = await this.$axios.get(
          `${this.requestUrl}${encodeURIComponent(row.id)}/`,
          { disableFlashErrorMsg: true }
        )

        if (
          this.disposed || this.inactive ||
          seq !== this.detailSeq ||
          orgId !== this.orgId ||
          !this.detailOpen
        ) return

        if (String(data?.id) !== String(row.id)) {
          throw new Error('Invalid request detail')
        }

        this.detail = data
      } catch {
        if (seq === this.detailSeq && !this.disposed) {
          this.detailError = true
        }
      } finally {
        if (seq === this.detailSeq && !this.disposed) {
          this.detailLoading = false
        }
      }
    },

    accountLabel(row) {
      if (row.account_display_name) return row.account_display_name
      if (!row.account_id) return '—'

      return `${this.$t('Account')} #${String(row.account_id).slice(0, 8)}`
    },

    formatActions(mask) {
      return ACTIONS
        .filter(([bit]) => (Number(mask) & bit) === bit)
        .map(([, key]) => this.$t(key))
        .join(', ')
    },

    formatDate(value) {
      return value ? toSafeLocalDateStr(value) : '—'
    },

    statusType(status) {
      return {
        pending: 'warning',
        approved: 'success',
        rejected: 'danger',
        cancelled: 'danger'
      }[status] || 'info'
    },

    statusLabel(status) {
      const keys = {
        pending: 'AssetRequestStatusPending',
        cancelled: 'AssetRequestStatusCancelled',
        approved: 'AssetRequestStatusApproved',
        rejected: 'AssetRequestStatusRejected'
      }

      return keys[status] ? this.$t(keys[status]) : status
    },

    searchChanged(query) {
      const next = query || {}
      if (_.isEqual(next, this.searchQuery)) return
      this.searchQuery = { ...next }
      this.page = 1
      this.loadRequests()
    },

    changePage(page) {
      if (this.page === page) return

      this.page = page
      this.loadRequests()
    },

    changeSize(size) {
      if (this.pageSize === size) return

      this.pageSize = size
      this.page = 1
      this.loadRequests()
    },

    async loadRequests() {
      const seq = ++this.requestSeq
      const orgId = this.orgId

      if (
        this.disposed ||
        this.inactive ||
        !orgId ||
        this.currentOrgIsRoot
      ) {
        this.rows = []
        this.total = 0
        this.loading = false
        return
      }

      this.loading = true
      this.loadError = false

      try {
        const params = {
          limit: this.pageSize,
          offset: (this.page - 1) * this.pageSize,
          ...this.searchQuery,
          tree: 1
        }

        const data = await this.$axios.get(this.requestUrl, {
          params,
          disableFlashErrorMsg: true
        })

        if (
          this.disposed ||
          this.inactive ||
          seq !== this.requestSeq ||
          orgId !== this.orgId
        ) return

        if (
          !Array.isArray(data?.results) ||
          !Number.isInteger(data?.count)
        ) {
          throw new Error('Invalid request history response')
        }

        this.rows = data.results
        this.total = data.count

        // A cancelled request may remove the last item
        // from the current filtered page.
        const lastPage = Math.max(
          1,
          Math.ceil(this.total / this.pageSize)
        )

        if (this.page > lastPage) {
          this.page = lastPage
          this.loadRequests()
        }

      } catch {
        if (seq === this.requestSeq && !this.disposed) {
          this.rows = []
          this.total = 0
          this.loadError = true
        }
      } finally {
        if (seq === this.requestSeq && !this.disposed) {
          this.loading = false
        }
      }
    },

    clearReject() {
      if (this.rejectOpen) return

      this.rejectTarget = null
      this.rejectReason = ''
      this.rejectTiming = false
      this.allowRetry = false
      this.rejectOrgId = ''
    },

    closeReject() {
      this.rejectOpen = false
      this.clearReject()
    },

    submitReject() {
      if (!this.canSubmitReject || this.cancelId) return

      return this.reviewDecision(
        this.rejectTarget,
        'reject',
        this.rejectReason.trim()
      )
    },

    async refreshOpenDetail(id, orgId) {
      if (
        this.disposed ||
        this.inactive ||
        orgId !== this.orgId ||
        !this.detailOpen ||
        String(this.detail?.id) !== String(id)
      ) return

      await this.openDetail({ id })
    },

    async reviewDecision(row, decision, rejectionReason = null) {
      if (
        !this.reviewMode ||
        !this.$hasPerm('perms.review_assetaccessrequest') ||
        this.cancelId ||
        !row?.id ||
        row.status !== 'pending' ||
        !['approve', 'reject'].includes(decision)
      ) return

      if (decision === 'reject' && rejectionReason === null) {
        this.rejectTarget = { ...row }
        this.rejectOrgId = this.orgId
        this.rejectReason = ''
        this.rejectTiming = false
        this.allowRetry = false
        this.rejectOpen = true
        return
      }

      const id = String(row.id)
      const orgId = this.orgId

      const reason = decision === 'reject'
        ? String(rejectionReason || '').trim()
        : ''

      if (decision === 'reject' && (
        !reason ||
        reason.length > 1000 ||
        !this.rejectOpen ||
        this.rejectOrgId !== orgId ||
        String(this.rejectTarget?.id) !== id
      )) return

      this.cancelId = id

      try {
        if (decision === 'approve') {
          try {
            await this.$confirm(
              this.$t('AssetRequestApproveConfirm'),
              this.$t('AssetRequestApprove'),
              { type: 'warning' }
            )
          } catch {
            return
          }
        }

        if (
          this.disposed ||
          this.inactive ||
          orgId !== this.orgId
        ) return

        await this.$axios.post(
          `${this.requestUrl}${encodeURIComponent(id)}/decision/`,
          { decision, reason, rerequest: decision === 'reject' && this.rejectTiming && this.allowRetry },
          { disableFlashErrorMsg: true }
        )

        if (
          this.disposed ||
          this.inactive ||
          orgId !== this.orgId
        ) return

        this.closeReject()

        this.$message.success(
          this.$t('AssetRequestDecisionSuccess')
        )

        await this.loadRequests()
        await this.refreshOpenDetail(id, orgId)

      } catch (error) {
        if (
          !this.disposed &&
          !this.inactive &&
          orgId === this.orgId
        ) {
          const body = error.response?.data
          const code = Array.isArray(body?.code) ? body.code[0] : body?.code
          const remaining = Number(Array.isArray(body?.remaining_minutes) ? body.remaining_minutes[0] : body?.remaining_minutes)
          if (decision === 'approve' && code === 'connect_window' && Number.isFinite(remaining)) {
            const explanation = this.$t('AssetRequestConnectWindowApprove', { minutes: remaining, duration: row.duration_minutes })
            this.$message.error(explanation)
            this.rejectTarget = { ...row }
            this.rejectOrgId = orgId
            this.rejectReason = explanation
            this.rejectTiming = !row.parent_request_id && !(Number(row.actions) & 1)
            this.allowRetry = false
            this.rejectOpen = true
          } else {
            // Keep the rejection form open on a validation failure.
            if (decision === 'approve') this.closeReject()
            this.$message.error(code === 'source_window' && Number.isFinite(remaining)
              ? this.$t('AssetRequestSourceWindow', { minutes: remaining })
              : this.$t('AssetRequestDecisionError'))
          }

          await this.loadRequests()
          await this.refreshOpenDetail(id, orgId)
        }
      } finally {
        if (this.cancelId === id) {
          this.cancelId = ''
        }
      }
    },

    requestRowClass({ row }) {
      return row.parent_request_id ? 'request-child-row' : ''
    },

    async cancelRerequest(row) {
      if (this.reviewMode || !row?.can_rerequest || this.cancelId || !this.orgId) return
      const orgId = this.orgId
      const id = String(row.id)
      this.cancelId = id
      try {
        try {
          await this.$confirm(this.$t('AssetRequestCancelRetryConfirm'), this.$t('AssetRequestCancelRetry'), { type: 'warning' })
        } catch { return }
        if (this.disposed || this.inactive || this.orgId !== orgId) return
        await this.$axios.post(`${this.requestUrl}${encodeURIComponent(id)}/cancel-re-request/`, {}, { disableFlashErrorMsg: true })
        if (this.disposed || this.inactive || this.orgId !== orgId) return
        this.$message.success(this.$t('AssetRequestCancelRetrySuccess'))
        await this.loadRequests()
        await this.refreshOpenDetail(id, orgId)
      } catch {
        if (this.disposed || this.inactive || this.orgId !== orgId) return
        this.$message.error(this.$t('AssetRequestCancelRetryError'))
        await this.loadRequests()
        await this.refreshOpenDetail(id, orgId)
      } finally {
        if (this.cancelId === id) this.cancelId = ''
      }
    },

    async rerequest(row) {
      if (this.reviewMode || !row?.can_rerequest || this.cancelId || !this.orgId) return
      const orgId = this.orgId
      const id = String(row.id)
      this.cancelId = id
      try {
        try {
          await this.$confirm(this.$t('AssetRequestRetryConfirm', { actions: this.formatActions(Number(row.actions) | 1), duration: row.duration_minutes }),
            this.$t('AssetRequestRetry'), { type: 'info' })
        } catch { return }
        if (this.disposed || this.inactive || this.orgId !== orgId) return
        const child = await this.$axios.post(`${this.requestUrl}${encodeURIComponent(id)}/re-request/`, {}, { disableFlashErrorMsg: true })
        if (this.disposed || this.inactive || this.orgId !== orgId) return
        this.$message.success(this.$t('AssetRequestPending'))
        await this.loadRequests()
        if (child?.id) await this.openDetail({ id: child.id })
      } catch (error) {
        if (this.disposed || this.inactive || this.orgId !== orgId) return
        const body = error.response?.data
        const code = Array.isArray(body?.code) ? body.code[0] : body?.code
        const remaining = Number(Array.isArray(body?.remaining_minutes) ? body.remaining_minutes[0] : body?.remaining_minutes)
        this.$message.error(code === 'source_window' && Number.isFinite(remaining)
          ? this.$t('AssetRequestSourceWindow', { minutes: remaining }) : this.$t('AssetRequestRetryUnavailable'))
        await this.loadRequests()
        await this.refreshOpenDetail(id, orgId)
      } finally {
        if (this.cancelId === id) this.cancelId = ''
      }
    },

    async cancelRequest(row) {
      if (
        this.reviewMode ||
        this.cancelId ||
        !row?.id ||
        row.status !== 'pending'
      ) return

      const id = String(row.id)
      const orgId = this.orgId

      this.cancelId = id

      try {
        try {
          await this.$confirm(
            this.$t('AssetRequestCancelConfirm'),
            this.$t('Info'),
            {
              lockScroll: false, type: 'warning' }
          )
        } catch {
          return
        }

        if (
          this.disposed ||
          this.inactive ||
          orgId !== this.orgId
        ) return

        await this.$axios.post(
          `${API_URL}${encodeURIComponent(id)}/cancel/`,
          {},
          { disableFlashErrorMsg: true }
        )

        if (
          this.disposed ||
          this.inactive ||
          orgId !== this.orgId
        ) return

        this.$message.success(
          this.$t('AssetRequestCancelSuccess')
        )

        await this.loadRequests()
        await this.refreshOpenDetail(id, orgId)

      } catch {
        if (!this.disposed && !this.inactive && orgId === this.orgId) {
          this.$message.error(
            this.$t('AssetRequestCancelError')
          )

          await this.loadRequests()
          await this.refreshOpenDetail(id, orgId)
        }
      } finally {
        if (this.cancelId === id) {
          this.cancelId = ''
        }
      }
    }
  }
}
</script>

<style scoped>
.request-toolbar {
  margin-bottom: 12px;
}

.request-load-error {
  margin-bottom: 12px;
}

.request-pagination {
  padding: 16px 20px;
}

.my-access-requests :deep(.el-table th:first-child .cell),
.my-access-requests :deep(.el-table td:first-child .cell) {
  padding-left: 20px;
}

.request-cancel-button {
  min-width: 34px;
  height: 30px;
  padding: 5px 8px;
}

.request-cancel-button :deep(.svg-icon) {
  width: 16px;
  height: 16px;
}

.pam-status-approved {
  color: #15ad94;
  background-color: #15ad9412;
  border-color: #15ad9435;
}

.pam-status-rejected,
.pam-status-cancelled {
  color: #f05663;
  background-color: #f0566312;
  border-color: #f0566335;
}


.request-detail-body {
  min-height: 150px;
  padding: 16px 20px;
  font-size: 13px;
}

.request-detail-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 32px;
  margin-bottom: 12px;
}

.request-detail-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.request-detail-actions .el-button {
  font-size: 13px;
}

.request-detail-actions :deep(.svg-icon),
.request-detail-actions :deep(.el-icon) {
  width: 16px;
  height: 16px;
  margin-right: 6px;
}

.request-review-card {
  margin-top: 16px;
}

.my-access-requests :deep(.el-table__row) {
  cursor: pointer;
}


/* Match native Lina table typography. */
.my-access-requests :deep(.el-table) {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.my-access-requests :deep(.el-table th.el-table__cell) {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.my-access-requests :deep(.el-table td.el-table__cell) {
  font-size: 13px;
}

.my-access-requests :deep(.el-table .el-tag),
.my-access-requests :deep(.el-pagination) {
  font-size: 13px;
}

/* Align Asset link with the column header. */
.reject-request-summary {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.reject-request-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 4px;
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
}

.reject-request-icon :deep(.svg-icon) {
  width: 22px;
  height: 22px;
}

.reject-request-name {
  font-size: 15px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.reject-request-subtitle {
  margin-top: 5px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.reject-request-help {
  margin: 18px 0;
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.6;
}


/* PAM REQUEST UI FIX 3 */

.my-access-requests :deep(.el-table .cell) {
  font-size: 13px;
  line-height: 22px;
}

.my-access-requests :deep(.el-table th.el-table__cell) {
  font-size: 13px;
  font-weight: 500;
}

.my-access-requests :deep(.request-table-action) {
  width: 29px;
  min-width: 29px;
  height: 28px;
  padding: 0;
  border-radius: 3px;
}

.my-access-requests :deep(
  .request-table-action + .request-table-action
) {
  margin-left: 5px;
}

.my-access-requests :deep(.request-table-action .svg-icon),
.my-access-requests :deep(.request-table-action .el-icon) {
  width: 15px;
  height: 15px;
  font-size: 15px;
}

/* Native-style primary and danger action buttons. */
.my-access-requests :deep(.request-table-action.el-button--primary) {
  border-color: var(--el-color-primary-light-5);
}

.my-access-requests :deep(.request-table-action.el-button--danger) {
  border-color: var(--el-color-danger-light-5);
}

/* Detail toolbar, matching the native detail layout. */
.request-detail-toolbar {
  background: var(--el-bg-color);
  margin: -16px -20px 16px;
  padding: 8px 20px;
  min-height: 40px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.request-detail-toolbar :deep(.el-tag) {
  font-size: 13px;
}

.request-detail-actions :deep(.el-button) {
  height: 30px;
  min-height: 30px;
  padding: 0 12px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 500;
}

.request-detail-actions :deep(.el-button--danger.is-plain) {
  border-color: var(--el-color-danger-light-5);
}

.request-detail-actions :deep(.svg-icon),
.request-detail-actions :deep(.el-icon) {
  width: 14px;
  height: 14px;
  font-size: 14px;
  margin-right: 5px;
}

.request-detail-actions :deep(.el-button + .el-button) {
  margin-left: 8px;
}


/* PAM REQUEST UI FIX 4 */

/* Increase text line-height without increasing font size. */
.my-access-requests :deep(
  .el-table td.el-table__cell > .cell
) {
  line-height: 24px;
}

/* Reserve enough vertical space for action buttons. */
.my-access-requests :deep(
  .el-table td.el-table__cell > .cell:has(.request-table-action)
) {
  display: flex;
  align-items: center;
  min-height: 30px;
  box-sizing: border-box;
  padding-top: 1px;
  padding-bottom: 1px;
  line-height: normal;
}

/* Keep icons centered inside buttons. */
.my-access-requests :deep(.request-table-action) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  vertical-align: middle;
}

.my-access-requests :deep(.el-table .el-tag) {
  vertical-align: middle;
}

/* Reserve space below the last record for the scrollbar. */
.my-access-requests :deep(
  .el-table__body-wrapper .el-scrollbar__view
) {
  padding-bottom: 12px;
  box-sizing: border-box;
}


/* PAM REQUEST UI FIX 5 */

.my-access-requests :deep(.el-table .request-asset-link) {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  max-width: 100%;
  height: auto;
  min-height: 24px;
  padding: 0;
  margin: 0;
  font-size: 13px;
  font-weight: 400;
  line-height: 24px;
  vertical-align: middle;
  overflow: visible;
}

.my-access-requests :deep(
  .el-table .request-asset-link .el-link__inner
) {
  display: block;
  min-width: 0;
  max-width: 100%;
  height: auto;
  line-height: 24px;
  padding-bottom: 2px;
  box-sizing: border-box;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.my-access-requests :deep(
  .el-table td.el-table__cell > .cell
) {
  line-height: 24px;
  min-height: 26px;
  box-sizing: border-box;
}


/* RC8: always-visible child rows, no Element Plus tree placeholder. */
.my-access-requests :deep(.request-asset-column .cell) {
  white-space: normal; overflow: visible; text-overflow: clip;
}
.request-tree-name { display: flex; align-items: center; min-width: 0; width: 100%; position: relative; }
.request-tree-child { padding-left: 19px; box-sizing: border-box; }
.request-tree-branch { position: absolute; left: 0; top: -9px; width: 13px; height: calc(50% + 9px); border-left: 1px solid var(--el-border-color-darker); border-bottom: 1px solid var(--el-border-color-darker); border-bottom-left-radius: 2px; }
.my-access-requests :deep(.request-tree-name .request-asset-link) { min-width: 0; max-width: 100%; white-space: normal; }
.my-access-requests :deep(.request-tree-name .request-asset-link .el-link__inner) { white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; }
.my-access-requests :deep(.request-child-row) { --el-table-tr-bg-color: var(--el-fill-color-light); }
.my-access-requests :deep(.request-child-row td.el-table__cell) { background-color: var(--el-fill-color-light); }
.my-access-requests :deep(.request-child-row:hover td.el-table__cell) { background-color: var(--el-table-row-hover-bg-color); }
.my-access-requests :deep(.request-child-row td.el-table__cell:not(:first-child):not(:last-child) > .cell) { padding-left: 22px; }
.my-access-requests :deep(.request-child-row td.el-table__cell:last-child > .cell) { padding-left: 12px; }
.retry-detail-footer { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--el-border-color-lighter); }
.retry-detail-footer .el-button { margin-left: 0; min-height: 32px; border-radius: 5px; padding-inline: 14px; }
.retry-detail-footer :deep(.el-icon) { margin-right: 5px; font-size: 15px; }

.retry-help { color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.5; margin-left: 10px; }
</style>


<style>
/* Keep the native TagSearch handler on the full option row. */
.tag-search-field-popper.pam-asset-request-search .el-cascader-node:has(.field-menu-option.has-checkbox) {
  width: 100%;
  min-width: 100%;
  padding: 0;
}
.tag-search-field-popper.pam-asset-request-search .el-cascader-node:has(.field-menu-option.has-checkbox) > .el-cascader-node__label {
  width: auto;
  min-width: 0;
  flex: 1 1 auto;
  padding: 0;
  height: 100%;
}
.tag-search-field-popper.pam-asset-request-search .field-menu-option.has-checkbox {
  width: 100%;
  min-width: 100%;
  height: 100%;
  padding: 0 14px;
  cursor: pointer;
}
.tag-search-field-popper.pam-asset-request-search .field-menu-option.has-checkbox > .choice-value-checkbox {
  order: 2;
  margin-left: auto;
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  border: 0;
  background-color: transparent;
  visibility: hidden;
  pointer-events: none;
}
.tag-search-field-popper.pam-asset-request-search .field-menu-option.has-checkbox > .choice-value-checkbox.is-checked {
  background-color: transparent;
  visibility: visible;
}
.tag-search-field-popper.pam-asset-request-search .choice-value-checkbox.is-checked::after {
  top: 2px;
  left: 6px;
  width: 5px;
  height: 10px;
  border-color: var(--el-color-primary);
  border-width: 0 2px 2px 0;
}
</style>

<style>
/* PAM RC6: local dialog presentation, native Element Plus states retained. */
.el-dialog.pam-reject-dialog {
  --el-dialog-border-radius: 8px;
  border-radius: 8px;
}
.el-dialog.pam-reject-dialog .el-dialog__footer .el-button {
  min-height: 32px;
  min-width: 88px;
  padding-inline: 16px;
  border-radius: 5px;
  font-weight: 500;
}
.el-dialog.pam-reject-dialog .el-dialog__footer .el-button + .el-button {
  margin-left: 10px;
}
.el-dialog.pam-reject-dialog .el-dialog__footer .el-button .el-icon {
  margin-right: 4px;
  font-size: 14px;
}
.el-dialog.pam-reject-dialog .el-input__wrapper,
.el-dialog.pam-reject-dialog .el-select__wrapper,
.el-dialog.pam-reject-dialog .el-textarea__inner {
  border-radius: 4px;
}
</style>
