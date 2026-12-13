<script setup>
// "Connect your AI": copyable public MCP endpoint + plain-English setup steps
import { ref, watch } from 'vue'
import { BModal } from 'bootstrap-vue-next'
import { track } from '../lib/tracker.js'

const MCP_URL = 'https://alignos.io/mcp'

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

const copied = ref(false)
const urlInput = ref(null)

watch(() => props.modelValue, (open) => {
  if (open) copied.value = false
})

const copy = async () => {
  try {
    await navigator.clipboard.writeText(MCP_URL)
  } catch {
    urlInput.value?.select()
    document.execCommand?.('copy')
  }
  copied.value = true
  track('copyMcpUrl', { source: props.source })
}
</script>

<template>
  <BModal
    :model-value="modelValue"
    title="Connect your AI"
    centered
    no-footer
    content-class="connect-ai-modal"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p class="connect-ai-lead">
      Connect your AI assistant directly to Alignos so it can search, browse, look up definitions,
      and read codices with you—no downloading or pasting files. Public and read-only; no account or login is needed.
    </p>

    <div class="connect-ai-url-row">
      <label for="connect-ai-url" class="visually-hidden">Alignos MCP URL</label>
      <input
        id="connect-ai-url"
        ref="urlInput"
        class="connect-ai-url"
        :value="MCP_URL"
        readonly
        @focus="$event.target.select()"
      />
      <button type="button" class="connect-ai-copy" @click="copy">
        {{ copied ? 'Copied' : 'Copy URL' }}
      </button>
    </div>

    <div class="connect-ai-steps">
      <div class="connect-ai-client">
        <h3>Claude</h3>
        <p>
          Open <strong>Settings → Connectors → Add custom connector</strong>, paste the URL above,
          and leave authentication blank.
        </p>
      </div>

      <div class="connect-ai-client">
        <h3>ChatGPT</h3>
        <p>
          Open <strong>Settings → Connectors</strong> (or Apps), add a custom MCP connector with
          the URL above, and choose no authentication.
        </p>
      </div>
    </div>

    <p class="connect-ai-fallback">
      Prefer plain files or an AI without connectors? Point it to
      <a href="/llms.txt">llms.txt</a> or download a reading bundle instead.
    </p>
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

  .connect-ai-lead {
    line-height: 1.65;
    margin-bottom: 1rem;
  }

  .connect-ai-url-row {
    display: flex;
    gap: 0.5rem;
    align-items: stretch;
    margin-bottom: 1.25rem;
  }

  .connect-ai-url {
    flex: 1;
    min-width: 0;
    padding: 0.5rem 0.75rem;
    background: var(--cl-surface);
    color: var(--cl-text);
    border: 1px solid var(--cl-border-light);
    border-radius: var(--bs-border-radius);
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.875rem;
  }

  .connect-ai-copy {
    flex: none;
    padding: 0.5rem 1.125rem;
    border: 0;
    border-radius: var(--bs-border-radius);
    background: var(--cl-primary);
    color: white;
    font-weight: 500;
    cursor: pointer;

    &:hover {
      background: var(--cl-primary-hover);
    }
  }

  .connect-ai-steps {
    display: grid;
    gap: 0.875rem;
    margin-bottom: 1.25rem;
  }

  .connect-ai-client {
    padding: 0.75rem 0.875rem;
    background: var(--cl-surface);
    border: 1px solid var(--cl-border-light);
    border-radius: var(--bs-border-radius);

    h3 {
      font-family: var(--bs-font-serif);
      font-size-adjust: none;
      font-size: 1rem;
      font-weight: 600;
      color: var(--cl-text-heading);
      margin: 0 0 0.25rem;
    }

    p {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.55;
      color: var(--cl-text-muted);

      strong {
        color: var(--cl-text);
        font-weight: 500;
      }
    }
  }

  .connect-ai-fallback {
    margin: 0;
    padding-top: 0.875rem;
    border-top: 1px solid var(--cl-border-light);
    font-size: 0.8125rem;
    line-height: 1.55;
    color: var(--cl-text-muted);

    a {
      color: var(--cl-primary);
    }
  }
}
</style>
