<template>
  <BasicTree
    :key="selectionKey"
    v-bind="{ ...$attrs, ...$props }"
    :tree="displayTree"
    :model-value="displayValue"
    @change="handleChange"
  />
</template>

<script>
import BasicTree from '@/components/Form/FormFields/BasicTree.vue'

// Asset visibility is implicit in existing rules; this node is for display only.
const VIEW_NODE = '__asset_permission_view__'

export default {
  components: { BasicTree },
  inheritAttrs: false,
  props: {
    ...BasicTree.props,
    // null preserves the native Authorization behavior.
    requestableValues: { type: Array, default: null },
    grantedValues: { type: Array, default: () => [] },
    scopeKey: { type: String, default: '' }
  },
  emits: ['change', 'input', 'update:modelValue', 'update:model-value'],
  computed: {
    requestMode() {
      return this.requestableValues !== null
    },
    selectionKey() {
      if (!this.requestMode) return 'authorization'
      return JSON.stringify([this.scopeKey, this.requestableValues, this.grantedValues])
    },
    displayTree() {
      const [root, ...rest] = this.tree
      if (!root) return []
      const tree = [
        {
          ...root,
          children: [
            {
              value: VIEW_NODE,
              label: `${this.$t('View')} (${this.$t('AssetPermissionViewHelp')})`,
              disabled: true
            },
            ...(root.children || [])
          ]
        },
        ...rest
      ]
      if (!this.requestMode) return tree
      const decorate = (node) => {
        if (node.children?.length) {
          const children = node.children.map(decorate)
          return { ...node, children, disabled: node.disabled || children.every(child => child.disabled) }
        }
        return {
          ...node,
          disabled: node.disabled || this.grantedValues.includes(node.value) ||
            !this.requestableValues.includes(node.value)
        }
      }
      return tree.map(decorate)
    },
    displayValue() {
      const value = this.modelValue !== undefined ? this.modelValue : this.value
      if (!this.requestMode) return [VIEW_NODE, ...(Array.isArray(value) ? value : [])]
      const selected = (Array.isArray(value) ? value : [])
        .map(item => item && typeof item === 'object' ? item.value : item)
        .filter(item => this.requestableValues.includes(item))
      return [...new Set([VIEW_NODE, ...this.grantedValues, ...selected])]
    }
  },
  methods: {
    handleChange(values) {
      const actions = values.filter((value) => value !== VIEW_NODE && (
        !this.requestMode || (this.requestableValues.includes(value) && !this.grantedValues.includes(value))
      ))
      this.$emit('input', actions)
      this.$emit('update:modelValue', actions)
      this.$emit('update:model-value', actions)
      this.$emit('change', actions)
    }
  }
}
</script>
