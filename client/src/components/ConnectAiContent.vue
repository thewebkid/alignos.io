<script setup>
// Shared AI-first onboarding content for ConnectAiModal and the standalone /connect page.
// Primary view avoids "MCP" jargon; manual connector details live inside a native <details>.
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  CONNECTOR_NAME,
  MCP_URL,
  STARTER_PROMPTS,
  buildAiWalkthroughPrompt
} from '../lib/connect-copy.js'
import { track } from '../lib/tracker.js'

const props = defineProps({
  source: {
    type: String,
    default: 'footer'
  },
  isPage: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['navigate'])

const walkthroughPrompt = buildAiWalkthroughPrompt()

const copiedKey = ref('')
const promptTextarea = ref(null)
const urlInput = ref(null)
const nameInput = ref(null)

const reset = () => {
  copiedKey.value = ''
}

defineExpose({ reset })

async function copyText(text, key, fallbackEl = null) {
  let ok = false
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      ok = true
    }
  } catch {
    ok = false
  }

  if (!ok) {
    if (fallbackEl && typeof fallbackEl.select === 'function') {
      fallbackEl.focus()
      fallbackEl.select()
      try {
        ok = Boolean(document.execCommand?.('copy'))
      } catch {
        ok = false
      }
    } else if (typeof document !== 'undefined') {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      try {
        ok = Boolean(document.execCommand?.('copy'))
      } catch {
        ok = false
      }
      area.remove()
    }
  }

  if (ok || !navigator?.clipboard) {
    copiedKey.value = key
  }
}

const copyWalkthrough = async () => {
  await copyText(walkthroughPrompt, 'prompt', promptTextarea.value)
  track('copyConnectPrompt', { source: props.source })
}

const copyStarter = async (item) => {
  await copyText(item.text, `starter-${item.id}`)
  track('copyStarterPrompt', { source: props.source, promptId: item.id })
}

const copyUrl = async () => {
  await copyText(MCP_URL, 'url', urlInput.value)
  track('copyMcpUrl', { source: props.source })
}

const copyName = async () => {
  await copyText(CONNECTOR_NAME, 'name', nameInput.value)
}
</script>

<template>
  <div class="connect-ai-body">
    <p class="connect-ai-lead">
      Connect your AI assistant to Alignos so it can search the Codex Lattice, look up definitions,
      and read codices with you—no downloading or pasting files. Public and read-only; no account or login is needed.
    </p>

    <!-- Primary path: ask your AI to walk you through it -->
    <section class="connect-ai-primary" aria-labelledby="connect-ai-guide-heading">
      <h3 id="connect-ai-guide-heading" class="connect-ai-section-title">
        Easiest way: let your AI walk you through it
      </h3>
      <ol class="connect-ai-quick-steps">
        <li>Copy the message below and paste it into your normal AI chat (ChatGPT, Claude, Grok, etc.).</li>
        <li>Follow its lead—it will either connect itself or guide you one step at a time.</li>
        <li>If a menu on your screen looks different, tell it what you see or paste a screenshot.</li>
      </ol>

      <label for="connect-ai-prompt" class="visually-hidden">Message to paste into your AI chat</label>
      <textarea
        id="connect-ai-prompt"
        ref="promptTextarea"
        class="connect-ai-prompt"
        :value="walkthroughPrompt"
        rows="4"
        readonly
        @focus="$event.target.select()"
      ></textarea>

      <div class="connect-ai-primary-actions">
        <button type="button" class="connect-ai-btn connect-ai-btn--primary" @click="copyWalkthrough">
          {{ copiedKey === 'prompt' ? 'Copied — paste into your AI chat' : 'Copy message for your AI' }}
        </button>
      </div>
    </section>

    <!-- Post-connect path: immediate first prompts -->
    <section class="connect-ai-starters" aria-labelledby="connect-ai-starters-heading">
      <h3 id="connect-ai-starters-heading" class="connect-ai-section-title">
        Once connected, try asking…
      </h3>
      <p class="connect-ai-hint">
        In ChatGPT, if Alignos doesn’t answer right away, turn it on from the chat box’s <strong>+</strong> menu or start with “Use Alignos”.
      </p>
      <ul class="connect-ai-starter-list">
        <li v-for="item in STARTER_PROMPTS" :key="item.id" class="connect-ai-starter-item">
          <div class="connect-ai-starter-copy">
            <span class="connect-ai-starter-label">{{ item.label }}</span>
            <span class="connect-ai-starter-text">“{{ item.text }}”</span>
          </div>
          <button
            type="button"
            class="connect-ai-btn connect-ai-btn--subtle"
            :aria-label="`Copy starter prompt: ${item.label}`"
            @click="copyStarter(item)"
          >
            {{ copiedKey === `starter-${item.id}` ? 'Copied' : 'Copy' }}
          </button>
        </li>
      </ul>
    </section>

    <!-- Secondary collapsed disclosure: manual connector setup -->
    <details class="connect-ai-manual">
      <summary class="connect-ai-manual-summary">Prefer to set it up yourself?</summary>
      <div class="connect-ai-manual-body">
        <div class="connect-ai-auth-callout" role="note">
          <strong>Authentication: No authentication</strong>
          <p>
            Leave authentication blank in Claude. In ChatGPT’s <em>Custom MCP Server</em> form,
            Authentication defaults to <strong>OAuth</strong>—switch it to <strong>No authentication</strong>
            before clicking Create (if ChatGPT says “Couldn’t…”, that dropdown is almost always why).
          </p>
        </div>

        <div class="connect-ai-field">
          <label for="connect-ai-name" class="connect-ai-field-label">Name</label>
          <div class="connect-ai-url-row">
            <input
              id="connect-ai-name"
              ref="nameInput"
              class="connect-ai-url"
              :value="CONNECTOR_NAME"
              readonly
              @focus="$event.target.select()"
            />
            <button type="button" class="connect-ai-btn connect-ai-btn--subtle" @click="copyName">
              {{ copiedKey === 'name' ? 'Copied' : 'Copy' }}
            </button>
          </div>
        </div>

        <div class="connect-ai-field">
          <label for="connect-ai-url" class="connect-ai-field-label">Connection address (MCP Server URL)</label>
          <div class="connect-ai-url-row">
            <input
              id="connect-ai-url"
              ref="urlInput"
              class="connect-ai-url"
              :value="MCP_URL"
              readonly
              @focus="$event.target.select()"
            />
            <button type="button" class="connect-ai-btn connect-ai-btn--primary" @click="copyUrl">
              {{ copiedKey === 'url' ? 'Copied' : 'Copy URL' }}
            </button>
          </div>
        </div>

        <p class="connect-ai-manual-notes">
          <strong>ChatGPT:</strong> Look for <strong>Plugins → Add → Custom MCP Server</strong> (or
          <strong>Settings → Connectors / Apps</strong>), enter the name and address above, set
          Authentication to <strong>No authentication</strong>, check the confirmation box, and create.
        </p>
        <p class="connect-ai-manual-notes">
          <strong>Claude:</strong> Open <strong>Settings → Connectors → Add custom connector</strong>,
          paste the address above, and leave authentication blank.
        </p>
      </div>
    </details>

    <!-- Quiet device + no-connector fallback -->
    <div class="connect-ai-fallback">
      <p>
        On a phone? Custom connectors are usually easiest to add on a computer browser<template v-if="!isPage">
          at <RouterLink to="/connect" @click="emit('navigate')">alignos.io/connect</RouterLink></template>.
      </p>
      <p>
        Prefer plain files or an AI without connectors? Point it to
        <a href="/llms.txt">llms.txt</a> or download a reading bundle from the
        <RouterLink to="/return-room" @click="emit('navigate')">Return Room</RouterLink>.
      </p>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.connect-ai-body {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.connect-ai-lead {
  line-height: 1.65;
  margin: 0;
  color: var(--cl-text);
}

.connect-ai-section-title {
  font-family: var(--bs-font-serif);
  font-size-adjust: none;
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--cl-text-heading);
  margin: 0 0 0.5rem;
}

.connect-ai-primary {
  padding: 1rem;
  background: var(--cl-surface);
  border: 1px solid var(--cl-border-light);
  border-radius: var(--bs-border-radius-lg);
}

.connect-ai-quick-steps {
  margin: 0 0 0.75rem;
  padding-left: 1.25rem;
  font-size: 0.9rem;
  line-height: 1.55;
  color: var(--cl-text-muted);

  li + li {
    margin-top: 0.25rem;
  }
}

.connect-ai-prompt {
  display: block;
  width: 100%;
  padding: 0.625rem 0.75rem;
  margin-bottom: 0.75rem;
  background: var(--cl-bg-elevated);
  color: var(--cl-text);
  border: 1px solid var(--cl-border-light);
  border-radius: var(--bs-border-radius);
  font-size: 0.875rem;
  line-height: 1.5;
  resize: none;
}

.connect-ai-primary-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.connect-ai-btn {
  flex: none;
  padding: 0.5rem 1.05rem;
  border-radius: var(--bs-border-radius);
  font-weight: 500;
  font-size: 0.9rem;
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;

  &--primary {
    border: 0;
    background: var(--cl-primary);
    color: white;

    &:hover {
      background: var(--cl-primary-hover);
    }
  }

  &--subtle {
    border: 1px solid var(--cl-border);
    background: var(--cl-bg-elevated);
    color: var(--cl-text);
    padding: 0.375rem 0.8rem;
    font-size: 0.8125rem;

    &:hover {
      background: var(--cl-surface-hover);
      border-color: var(--cl-primary);
      color: var(--cl-primary);
    }
  }
}

.connect-ai-starters {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.connect-ai-hint {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.5;
  color: var(--cl-text-muted);

  strong {
    color: var(--cl-text);
    font-weight: 600;
  }
}

.connect-ai-starter-list {
  list-style: none;
  margin: 0.25rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.connect-ai-starter-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.625rem 0.75rem;
  background: var(--cl-surface);
  border: 1px solid var(--cl-border-light);
  border-radius: var(--bs-border-radius);
}

.connect-ai-starter-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.connect-ai-starter-label {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--cl-text-muted);
}

.connect-ai-starter-text {
  font-size: 0.875rem;
  line-height: 1.45;
  color: var(--cl-text);
}

.connect-ai-manual {
  border: 1px solid var(--cl-border-light);
  border-radius: var(--bs-border-radius-lg);
  background: var(--cl-surface);
  padding: 0.75rem 1rem;
}

.connect-ai-manual-summary {
  cursor: pointer;
  font-weight: 500;
  font-size: 0.9375rem;
  color: var(--cl-text-heading);
  list-style-position: outside;
  margin-left: 1rem;

  &:hover {
    color: var(--cl-primary);
  }
}

.connect-ai-manual-body {
  margin-top: 0.875rem;
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.connect-ai-auth-callout {
  padding: 0.75rem 0.875rem;
  background: var(--cl-bg-elevated);
  border-left: 3px solid var(--cl-accent);
  border-radius: var(--bs-border-radius-sm);
  font-size: 0.875rem;
  line-height: 1.55;
  color: var(--cl-text);

  strong {
    color: var(--cl-text-heading);
  }

  p {
    margin: 0.25rem 0 0;
    color: var(--cl-text-muted);
  }
}

.connect-ai-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.connect-ai-field-label {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--cl-text-muted);
}

.connect-ai-url-row {
  display: flex;
  gap: 0.5rem;
  align-items: stretch;
}

.connect-ai-url {
  flex: 1;
  min-width: 0;
  padding: 0.5rem 0.75rem;
  background: var(--cl-bg-elevated);
  color: var(--cl-text);
  border: 1px solid var(--cl-border-light);
  border-radius: var(--bs-border-radius);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.875rem;
}

.connect-ai-manual-notes {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.55;
  color: var(--cl-text-muted);

  strong {
    color: var(--cl-text);
    font-weight: 500;
  }
}

.connect-ai-fallback {
  padding-top: 0.875rem;
  border-top: 1px solid var(--cl-border-light);
  font-size: 0.8125rem;
  line-height: 1.55;
  color: var(--cl-text-muted);
  display: flex;
  flex-direction: column;
  gap: 0.35rem;

  p {
    margin: 0;
  }

  a {
    color: var(--cl-primary);
  }
}
</style>
