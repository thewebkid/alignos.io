<script setup>
// Standalone shareable page at /connect ("go to alignos.io/connect")
import ConnectAiContent from '../components/ConnectAiContent.vue'
</script>

<template>
  <article class="connect-view">
    <div class="container">
      <div class="connect-column">
        <h1 class="connect-title">Connect your AI</h1>
        <ConnectAiContent source="connect-page" is-page />
      </div>
    </div>
  </article>
</template>

<style lang="scss" scoped>
.connect-view {
  padding: 3rem 0 5rem;
}

.connect-column {
  max-width: 42rem;
  margin: 0 auto;
}

.connect-title {
  font-family: var(--bs-font-serif);
  font-size-adjust: none;
  font-size: clamp(2rem, 5vw, 2.5rem);
  font-weight: 500;
  color: var(--cl-text-heading);
  margin: 0 0 1.25rem;
}
</style>
