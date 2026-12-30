<script setup lang="ts">
import { checkRequest } from '~/utils/request-check'

/** «✓ М12 · ✓ 60 мм · ✕ класс 10.9»: чем найденный крепёж отличается от запроса. */
const props = defineProps<{ request: string, name: string }>()
const checks = computed(() => checkRequest(props.request, props.name))
const MARK = { ok: '✓', differs: '✕', unknown: '?' }
const SPOKEN = { ok: 'совпадает', differs: 'отличается', unknown: 'уточните' }
</script>

<template>
  <ul v-if="checks.length" class="request-check" aria-label="Сверка с запросом">
    <li v-for="check in checks" :key="check.label" :class="`is-${check.state}`">
      <span aria-hidden="true">{{ MARK[check.state] }}</span>
      {{ check.label }}<span class="sr-only"> — {{ SPOKEN[check.state] }}</span>
    </li>
  </ul>
</template>

<style scoped>
.request-check {
  display: flex;
  flex-wrap: wrap;
  padding: 0;
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-xs);
  gap: var(--space-1) var(--space-2);
  list-style: none;
}

.is-ok > span:first-child {
  color: var(--success);
}

.is-differs {
  color: var(--danger);
  font-weight: 600;
}

.sr-only {
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
