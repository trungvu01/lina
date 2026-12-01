<template>
  <MyAccessRequests v-bind="$attrs" review-mode />
</template>

<script>
import MyAccessRequests from './MyAccessRequests.vue'

export default {
  name: 'ReviewAccessRequests',
  components: { MyAccessRequests }
}
</script>
