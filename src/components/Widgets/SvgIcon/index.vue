<template>
  <div
    v-bind="$attrs"
    v-if="isExternal"
    :style="styleExternalIcon"
    class="svg-external-icon svg-icon"
  />
  <svg v-bind="$attrs" v-else :class="[svgClass, {
    'svg-icon--asset-catalog': iconClass === 'asset-catalog'
  }]" aria-hidden="true">
    <use :href="iconName" />
  </svg>
</template>

<script>
// doc: https://panjiachen.github.io/vue-element-admin-site/feature/component/svg-icon.html#usage
import { isExternal } from '@/utils/secure'

export default {
  name: 'SvgIcon',
  props: {
    iconClass: {
      type: String,
      required: true
    },
    className: {
      type: String,
      default: ''
    }
  },
  computed: {
    isExternal() {
      return isExternal(this.iconClass)
    },
    iconName() {
      return `#icon-${this.iconClass}`
    },
    svgClass() {
      if (this.className) {
        return 'svg-icon ' + this.className
      } else {
        return 'svg-icon'
      }
    },
    styleExternalIcon() {
      return {
        mask: `url(${this.iconClass}) no-repeat 50% 50%`,
        '-webkit-mask': `url(${this.iconClass}) no-repeat 50% 50%`
      }
    }
  }
}
</script>

<style scoped>
.svg-icon {
  width: 1em;
  height: 1em;
  vertical-align: -0.15em;
  fill: currentColor;
  overflow: hidden;
}

.svg-external-icon {
  background-color: currentColor;
  mask-size: cover !important;
  display: inline-block;
}
:deep(path) {
  fill: inherit !important;
}

.svg-icon--asset-catalog {
  transform: scale(1.25);
  transform-origin: center;
}

.svg-icon:has(use[href="#icon-pam-my-requests"]),
.svg-icon:has(use[href="#icon-pam-review-requests"]) {
  transform: scale(1.18);
  transform-origin: center;
}

</style>
