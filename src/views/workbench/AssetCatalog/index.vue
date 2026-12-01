<template>
  <Page v-bind="$attrs" class="asset-catalog-page">
    <el-alert
      class="asset-catalog-help"
      :title="$t('AssetCatalogHelp')"
      type="info"
      :closable="false"
      show-icon
    />

    <GenericListTable
      :key="`${orgKey}:${tableGeneration}`"
      :table-config="tableConfig"
      :header-actions="headerActions"
    />

    <Drawer
      v-if="selectedAssetId"
      v-model:visible="detailVisible"
      :title="$t('AssetCatalogDetailBase')"
      :close-on-click-modal="true"
      :component="detailComponent"
      :component-key="detailGeneration"
      :component-props="{
        assetId: selectedAssetId
      }"
      :has-footer="false"
    />
  </Page>
</template>

<script>
import { markRaw } from 'vue'
import { mapGetters } from 'vuex'

import Page from '@/layout/components/Page'
import GenericListTable from '@/layout/components/GenericListTable'
import Drawer from '@/components/Drawer/index.vue'
import { DetailFormatter } from '@/components/Table/TableFormatters'

import AssetCatalogDetail from './AssetCatalogDetail.vue'

const API_URL = '/api/v1/perms/asset-catalog/'

export default {
  name: 'AssetCatalog',

  components: {
    Page,
    GenericListTable,
    Drawer
  },

  data() {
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

    return {
      selectedAssetId: '',
      detailVisible: false,
      detailGeneration: 0,
      tableGeneration: 0,
      refreshOnActivate: false,
      detailComponent: markRaw(AssetCatalogDetail),

      tableConfig: {
        name: 'asset-requests-columns-v7',
        url: API_URL,

        strictColumns: true,

        permissions: {
          app: 'perms',
          resource: 'myassets'
        },

        hasSelection: false,
        hasTree: false,
        hasActions: false,

        columnsExclude: [
          'id',
          'name',
          'can_request',
          'actions'
        ],

        columns: [
          'display_name',
          'address',
          'platform',
          'protocols'
        ],

        columnsShow: {
          min: ['display_name'],
          default: [
            'display_name',
            'address',
            'platform',
            'protocols'
          ]
        },

        columnsMeta: {
          display_name: {
            label: this.$t('Name'),
            minWidth: '260px',
            sortable: false,
            showOverflowTooltip: true,

            formatter: DetailFormatter,

            formatterArgs: {
              route: {
                name: 'AssetCatalog'
              },

              drawer: false,

              getTitle: ({ row }) =>
                displayValue(row.display_name),

              onClick: ({ row }) =>
                this.openDetail(row)
            }
          },

          address: {
            label: this.$t('Address'),
            minWidth: '180px',
            sortable: false,
            showOverflowTooltip: true,

            formatter: row =>
              displayValue(row.address)
          },

          platform: {
            label: this.$t('Platform'),
            minWidth: '140px',
            sortable: false,

            formatter: row =>
              displayValue(row.platform)
          },

          protocols: {
            label: this.$t('Protocols'),
            minWidth: '160px',
            sortable: false,

            formatter: row =>
              displayValue(row.protocols)
          },

          actions: {
            has: false,

            formatterArgs: {
              hasUpdate: false,
              hasDelete: false,
              hasClone: false
            }
          }
        }
      },

      headerActions: {
        hasLeftActions: false,
        hasRightActions: true,

        hasCreate: false,
        hasImport: false,
        hasExport: false,
        hasBulkDelete: false,
        hasBulkUpdate: false,
        hasMoreActions: false,
        hasLabelSearch: false,

        hasSearch: true,
        searchConfig: {
          getUrlQuery: false,
          fieldOptions: [
            { value: 'name', label: this.$t('Name'), type: 'string' },
            { value: 'address', label: this.$t('Address'), type: 'string' },
            { value: 'platform', label: this.$t('Platform'), type: 'string' },
            { value: 'protocol', label: this.$t('Protocol'), type: 'string' }
          ]
        },
        hasRefresh: true,

        canCreate: () => false
      }
    }
  },

  computed: {
    ...mapGetters(['currentOrg']),

    orgKey() {
      const org = this.currentOrg

      return typeof org === 'string'
        ? org
        : org?.id || ''
    }
  },

  watch: {
    orgKey() {
      this.closeDetail()
    },

    '$route.name'(to, from) {
      if (
        from === 'AssetCatalog' &&
        to !== 'AssetCatalog'
      ) {
        this.refreshOnActivate = true
        this.closeDetail()
      }

      if (
        to === 'AssetCatalog' &&
        from !== 'AssetCatalog'
      ) {
        this.refreshCatalogOnReturn()
      }
    }
  },

  activated() {
    this.refreshCatalogOnReturn()
  },

  deactivated() {
    this.refreshOnActivate = true
    this.closeDetail()
  },

  methods: {
    refreshCatalogOnReturn() {
      if (!this.refreshOnActivate) {
        return
      }

      this.refreshOnActivate = false
      this.tableGeneration++
    },

    openDetail(row) {
      if (!row?.id) {
        return
      }

      this.selectedAssetId = String(row.id)
      this.detailGeneration++
      this.detailVisible = true
    },

    closeDetail() {
      this.detailVisible = false
      this.selectedAssetId = ''
    }
  }
}
</script>

<style scoped>
.asset-catalog-page :deep(.page-content) {
  padding-top: 16px;
}

.asset-catalog-help {
  margin-bottom: 8px;
}

.asset-catalog-page :deep(.el-alert__content) {
  line-height: 1.5;
}

.asset-catalog-page :deep(.el-table th:first-child .cell),
.asset-catalog-page :deep(.el-table td:first-child .cell) {
  padding-left: 20px;
}
</style>
