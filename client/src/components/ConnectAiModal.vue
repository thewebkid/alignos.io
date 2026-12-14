<script setup>
// "Connect your AI" modal: wraps the shared AI-first onboarding content.
import { ref, watch } from 'vue'
import { BModal } from 'bootstrap-vue-next'
import ConnectAiContent from './ConnectAiContent.vue'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  source: {
    type: String,
    default: 'footer'
  }
})

const emit = defineEmits(['update:modelValue'])

const contentRef = ref(null)

watch(() => props.modelValue, (open) => {
  if (open) contentRef.value?.reset()
})
</script>

<template>
  <BModal
    :model-value="modelValue"
    title="Connect your AI"
    size="lg"
    centered
    no-footer
    content-class="connect-ai-modal"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <ConnectAiContent
      v-if="modelValue"
      ref="contentRef"
      :source="source"
      @navigate="emit('update:modelValue', false)"
    />
  </BModal>
</template>

<style lang="scss">
.connect-ai-modal {
  background: var(--cl-bg-elevated);
  color: var(--cl-text);
  border: 1px solid var(--cl-border);

  .modal-header {
    border-bottom-color: var(--cl-border-light);
  }

  .modal-title {
    font-family: var(--bs-font-serif);
    font-size-adjust: none;
    font-weight: 500;
    color: var(--cl-text-heading);
  }
}
</style>
